import Foundation
import Capacitor
import ActivityKit

/// JavaScript side: window.Capacitor.Plugins.LiveSession  (sync / end / supported)
/// The web app only calls sync() when the phone's location puts it at a track, so there is never an activity for a track you are not at.
@objc(LiveSessionPlugin)
public class LiveSessionPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "LiveSessionPlugin"
    public let jsName = "LiveSession"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "supported", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "sync", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "end", returnType: CAPPluginReturnPromise)
    ]

    @objc func supported(_ call: CAPPluginCall) {
        // "push" tells the web app this build can be updated while the phone is locked
        if #available(iOS 16.2, *) { call.resolve(["ok": ActivityAuthorizationInfo().areActivitiesEnabled, "push": true]) } else { call.resolve(["ok": false]) }
    }

    private var watched = Set<String>()

    /// Hands each activity's push token (and any new one) to JavaScript as a "liveToken" event.
    @available(iOS 16.2, *)
    @MainActor private func watch(_ activity: Activity<LiveSessionAttributes>) {
        guard watched.insert(activity.id).inserted else { return }
        let trackId = activity.attributes.trackId
        Task { [weak self] in
            for await data in activity.pushTokenUpdates { self?.notifyListeners("liveToken", data: ["token": Self.hex(data), "trackId": trackId]) }
        }
    }

    private static func hex(_ data: Data) -> String { data.map { String(format: "%02x", $0) }.joined() }

    @available(iOS 16.2, *)
    private func answer(_ call: CAPPluginCall, _ state: String, _ activity: Activity<LiveSessionAttributes>) async {
        await watch(activity)
        var out: JSObject = ["state": state]
        if let token = activity.pushToken { out["token"] = Self.hex(token) }
        call.resolve(out)
    }

    @objc func sync(_ call: CAPPluginCall) {
        guard #available(iOS 16.2, *) else { call.resolve(["state": "unsupported"]); return }
        guard ActivityAuthorizationInfo().areActivitiesEnabled else { call.resolve(["state": "disabled"]); return }
        guard let trackId = call.getString("trackId"), let track = call.getString("track"), let name = call.getString("sessionName"),
              let startMs = call.getDouble("startMs"), let endMs = call.getDouble("endMs") else { call.reject("missing fields"); return }
        let start = Date(timeIntervalSince1970: startMs / 1000), end = Date(timeIntervalSince1970: endMs / 1000)
        let nextStart = call.getDouble("nextStartMs").map { Date(timeIntervalSince1970: $0 / 1000) }
        let state = LiveSessionAttributes.ContentState(sessionName: name, series: call.getString("series") ?? "", kind: call.getString("kind") ?? "other",
                                                       start: start, end: end, nextName: call.getString("nextName") ?? "", nextStart: nextStart, live: call.getBool("live") ?? false)
        // Stale at the start time (a session still to come) or at its end (one on track): iOS may then show the "on track now" / finished wording by itself.
        let content = ActivityContent(state: state, staleDate: state.live ? end : start)
        Task {
            // an activity for any other track is ended: only the track you are at is shown
            for a in Activity<LiveSessionAttributes>.activities where a.attributes.trackId != trackId { await a.end(nil, dismissalPolicy: .immediate) }
            if let existing = Activity<LiveSessionAttributes>.activities.first(where: { $0.attributes.trackId == trackId }) {
                await existing.update(content)
                await answer(call, "updated", existing)
            } else if call.getBool("onlyUpdate") ?? false {
                // nothing on or about to be: keep a card that is already up, but do not start one
                call.resolve(["state": "none"])
            } else {
                let attributes = LiveSessionAttributes(trackId: trackId, track: track)
                do {
                    await answer(call, "started", try Activity.request(attributes: attributes, content: content, pushType: .token))
                } catch {
                    // if iOS will not give a push token, the card still works while the app is open
                    do { _ = try Activity.request(attributes: attributes, content: content, pushType: nil); call.resolve(["state": "started"]) }
                    catch { call.resolve(["state": "error", "message": "\(error)"]) }
                }
            }
        }
    }

    @objc func end(_ call: CAPPluginCall) {
        guard #available(iOS 16.2, *) else { call.resolve(); return }
        Task {
            for a in Activity<LiveSessionAttributes>.activities { await a.end(nil, dismissalPolicy: .immediate) }
            call.resolve()
        }
    }
}
