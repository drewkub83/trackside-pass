import Foundation
import UIKit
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
        CAPPluginMethod(name: "end", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "startToken", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setServer", returnType: CAPPluginReturnPromise)
    ]

    override public func load() {
        LiveStartWatcher.shared.plugin = self
        LiveStartWatcher.shared.begin()
    }

    /// The phone's push-to-start token (iOS 17.2+), or "" before iOS has given one.
    @objc func startToken(_ call: CAPPluginCall) { call.resolve(["token": UserDefaults.standard.string(forKey: LiveStartWatcher.startKey) ?? ""]) }

    /// Where the phone sends the token of a card Apple started (the app may be closed then): the Supabase address and its public key.
    @objc func setServer(_ call: CAPPluginCall) {
        if let u = call.getString("url"), let k = call.getString("key") { UserDefaults.standard.set(u, forKey: "liveSbUrl"); UserDefaults.standard.set(k, forKey: "liveSbKey") }
        call.resolve()
    }

    @objc func supported(_ call: CAPPluginCall) {
        // "push" tells the web app this build can be updated while the phone is locked
        var pushStart = false
        if #available(iOS 17.2, *) { pushStart = true }
        if #available(iOS 16.2, *) { call.resolve(["ok": ActivityAuthorizationInfo().areActivitiesEnabled, "push": true, "pushStart": pushStart]) } else { call.resolve(["ok": false]) }
    }

    private var watched = Set<String>()

    /// Hands each activity's push token (and any new one) to JavaScript as a "liveToken" event.
    @available(iOS 16.2, *)
    @MainActor func watch(_ activity: Activity<LiveSessionAttributes>) {
        guard watched.insert(activity.id).inserted else { return }
        let trackId = activity.attributes.trackId
        Task { [weak self] in
            for await data in activity.pushTokenUpdates {
                let token = Self.hex(data)
                self?.notifyListeners("liveToken", data: ["token": token, "trackId": trackId])
                LiveStartWatcher.shared.linkCard(token)
            }
        }
    }

    static func hex(_ data: Data) -> String { data.map { String(format: "%02x", $0) }.joined() }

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

/// Push-to-start (iOS 17.2+, Dec 5 2026). Started from AppDelegate, so it also runs when iOS wakes the app in the background for a card Apple started.
/// It keeps the phone's push-to-start token (the web app registers it with the day's sessions while you are at a track), and sends every card's update
/// token to `register_live_pushed`, which ties the card to this phone so the server can move it along and end it, with no web page running.
final class LiveStartWatcher {
    static let shared = LiveStartWatcher()
    static let startKey = "liveStartToken"
    weak var plugin: LiveSessionPlugin?
    private var begun = false

    func begin() {
        guard !begun else { return }
        begun = true
        if #available(iOS 17.2, *) {
            Task {
                for await data in Activity<LiveSessionAttributes>.pushToStartTokenUpdates {
                    let token = LiveSessionPlugin.hex(data)
                    UserDefaults.standard.set(token, forKey: Self.startKey)
                    self.plugin?.notifyListeners("liveStartToken", data: ["token": token])
                }
            }
        }
        if #available(iOS 16.2, *) {
            Task {
                for await activity in Activity<LiveSessionAttributes>.activityUpdates {
                    if let p = self.plugin { await p.watch(activity) }
                    else { Task { for await data in activity.pushTokenUpdates { self.linkCard(LiveSessionPlugin.hex(data)) } } }
                }
            }
        }
    }

    /// Ties a card's update token to this phone's push-to-start row on the server (a no-op until both are known).
    func linkCard(_ token: String) {
        let d = UserDefaults.standard
        guard let start = d.string(forKey: Self.startKey), !start.isEmpty, let base = d.string(forKey: "liveSbUrl"), let key = d.string(forKey: "liveSbKey"),
              let url = URL(string: base + "/rest/v1/rpc/register_live_pushed") else { return }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue(key, forHTTPHeaderField: "apikey")
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try? JSONSerialization.data(withJSONObject: ["p_start": start, "p_token": token])
        let app = UIApplication.shared
        var bg: UIBackgroundTaskIdentifier = .invalid
        DispatchQueue.main.async { bg = app.beginBackgroundTask { app.endBackgroundTask(bg) } }
        URLSession.shared.dataTask(with: req) { _, _, _ in DispatchQueue.main.async { if bg != .invalid { app.endBackgroundTask(bg) } } }.resume()
    }
}
