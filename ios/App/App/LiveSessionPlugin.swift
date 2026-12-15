import Foundation
import UIKit
import Capacitor
import ActivityKit
import CoreLocation
import UserNotifications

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
        CAPPluginMethod(name: "setServer", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "configure", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestAuto", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "autoStatus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "arrived", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "departed", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "testPlace", returnType: CAPPluginReturnPromise)
    ]

    /// The web app hands over what the phone needs to work on its own: server, tracks with events, weekends marked "I'm going", the on/off switch.
    @objc func configure(_ call: CAPPluginCall) {
        let url = call.getString("url"), key = call.getString("key"), on = call.getBool("on") ?? true
        let places = (call.getArray("places") ?? []).compactMap { LivePlace($0 as? JSObject) }
        var going: [String: [Double]] = [:]
        for case let g as JSObject in call.getArray("going") ?? [] {
            if let id = g["id"] as? String, let a = LivePlace.num(g["from"]), let b = LivePlace.num(g["until"]) { going[id] = [a, b] }
        }
        DispatchQueue.main.async {
            let d = UserDefaults.standard
            if let u = url, let k = key { d.set(u, forKey: "liveSbUrl"); d.set(k, forKey: "liveSbKey") }
            LiveArrival.shared.configure(on: on, places: places, going: going)
            call.resolve()
        }
    }
    /// Asks for location (While Using, then Always) and notifications.
    @objc func requestAuto(_ call: CAPPluginCall) { DispatchQueue.main.async { LiveArrival.shared.ask(); call.resolve() } }
    @objc func autoStatus(_ call: CAPPluginCall) { DispatchQueue.main.async { call.resolve(LiveArrival.shared.status()) } }
    /// The app itself saw that the phone is at a track (also how a tap on the arrival notification ends up).
    @objc func arrived(_ call: CAPPluginCall) {
        let id = call.getString("trackId") ?? "", until = call.getDouble("until") ?? 0
        DispatchQueue.main.async { LiveArrival.shared.appArrived(id, until: until / 1000); call.resolve() }
    }
    @objc func departed(_ call: CAPPluginCall) { DispatchQueue.main.async { LiveArrival.shared.appDeparted(); call.resolve() } }
    /// Developer test: a small circle round a spot (default: where you are) that counts as a track.
    @objc func testPlace(_ call: CAPPluginCall) {
        let id = call.getString("trackId"), lat = call.getDouble("lat"), lon = call.getDouble("lon")
        DispatchQueue.main.async { LiveArrival.shared.setTest(id: id, lat: lat, lon: lon); call.resolve() }
    }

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
        if #available(iOS 16.2, *) { call.resolve(["ok": ActivityAuthorizationInfo().areActivitiesEnabled, "push": true, "pushStart": pushStart, "auto": pushStart]) } else { call.resolve(["ok": false]) }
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
                LiveStartWatcher.shared.linkCard(token, track: trackId)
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
                    await MainActor.run { LiveArrival.shared.sync() }
                }
            }
        }
        if #available(iOS 16.2, *) {
            Task {
                for await activity in Activity<LiveSessionAttributes>.activityUpdates {
                    if let p = self.plugin { await p.watch(activity) }
                    else { Task { for await data in activity.pushTokenUpdates { self.linkCard(LiveSessionPlugin.hex(data), track: activity.attributes.trackId) } } }
                }
            }
        }
    }

    /// Ties a card's update token to this phone's push-to-start token on the server (a no-op until both are known).
    func linkCard(_ token: String, track: String) {
        guard let start = UserDefaults.standard.string(forKey: Self.startKey), !start.isEmpty else { return }
        LiveServer.call("register_live_pushed", ["p_start": start, "p_token": token, "p_track": track])
    }
}

/// A call to one of the database functions, also while the app is in the background.
enum LiveServer {
    static func call(_ fn: String, _ body: [String: Any], done: ((Bool) -> Void)? = nil) {
        let d = UserDefaults.standard
        guard let base = d.string(forKey: "liveSbUrl"), let key = d.string(forKey: "liveSbKey"), let url = URL(string: base + "/rest/v1/rpc/" + fn) else { return }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue(key, forHTTPHeaderField: "apikey")
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try? JSONSerialization.data(withJSONObject: body)
        DispatchQueue.main.async {
            let app = UIApplication.shared
            var bg: UIBackgroundTaskIdentifier = .invalid
            let finish = { if bg != .invalid { app.endBackgroundTask(bg); bg = .invalid } }
            bg = app.beginBackgroundTask { finish() }
            URLSession.shared.dataTask(with: req) { _, r, _ in
                DispatchQueue.main.async { done?((200..<300).contains((r as? HTTPURLResponse)?.statusCode ?? 0)); finish() }
            }.resume()
        }
    }
}

/// A track with events coming up. windows = [from, until] in seconds since 1970.
struct LivePlace: Codable {
    var id: String, name: String, lat: Double, lon: Double, radius: Double
    var windows: [[Double]]
    static func num(_ v: Any?) -> Double? { (v as? NSNumber).map { $0.doubleValue / 1000 } }
    init(id: String, name: String, lat: Double, lon: Double, radius: Double, windows: [[Double]]) {
        self.id = id; self.name = name; self.lat = lat; self.lon = lon; self.radius = radius; self.windows = windows
    }
    init?(_ o: JSObject?) {
        guard let o = o, let id = o["id"] as? String, let lat = (o["lat"] as? NSNumber)?.doubleValue, let lon = (o["lon"] as? NSNumber)?.doubleValue,
              let w = o["windows"] as? [Any] else { return nil }
        let windows = w.compactMap { x -> [Double]? in guard let p = x as? [Any], p.count == 2, let a = Self.num(p[0]), let b = Self.num(p[1]) else { return nil }; return [a, b] }
        guard !windows.isEmpty else { return nil }
        self.init(id: id, name: o["name"] as? String ?? id, lat: lat, lon: lon, radius: 4000, windows: windows)
    }
    func window(at t: Double) -> [Double]? { windows.first { t >= $0[0] && t <= $0[1] } }
}

/// The lock screen card without opening the app (Dec 5 2026, owner). Three ways a phone gets registered for a track's cards:
///   1. "Always" location: iOS watches circles round the nearest tracks with events and wakes the app on arrival, also when it is closed.
///   2. "While Using" only: iOS shows a notification on arrival; opening it registers the track for the event.
///   3. "I'm going": registered ahead, no location needed.
/// The server then starts, moves and ends the cards from the track's timetable. Location never leaves the phone; only the track's id does.
final class LiveArrival: NSObject, CLLocationManagerDelegate {
    static let shared = LiveArrival()
    private lazy var manager: CLLocationManager = { let m = CLLocationManager(); m.delegate = self; return m }()
    private let d = UserDefaults.standard
    private var wantAlways = false

    private var on: Bool { d.object(forKey: "liveOn") as? Bool ?? false }
    private var places: [LivePlace] { (d.data(forKey: "livePlaces")).flatMap { try? JSONDecoder().decode([LivePlace].self, from: $0) } ?? [] }
    private var test: LivePlace? { (d.data(forKey: "liveTest")).flatMap { try? JSONDecoder().decode(LivePlace.self, from: $0) } }
    private var allPlaces: [LivePlace] { if let t = test { return [t] + places.filter { $0.id != t.id } }; return places }
    private func map(_ k: String) -> [String: [Double]] { d.dictionary(forKey: k) as? [String: [Double]] ?? [:] }

    /// From AppDelegate, so a launch iOS makes for an arrival has its delegate in place.
    func begin() { guard on else { return }; _ = manager; watch(); sync() }

    func configure(on: Bool, places: [LivePlace], going: [String: [Double]]) {
        d.set(on, forKey: "liveOn")
        d.set(try? JSONEncoder().encode(places), forKey: "livePlaces")
        d.set(going, forKey: "liveGoing")
        if !on { d.removeObject(forKey: "liveGeo"); d.removeObject(forKey: "liveApp") }
        watch(); sync()
    }

    func ask() {
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { _, _ in DispatchQueue.main.async { self.watch() } }
        switch manager.authorizationStatus {
        case .notDetermined: wantAlways = true; manager.requestWhenInUseAuthorization()
        case .authorizedWhenInUse: manager.requestAlwaysAuthorization()
        default: watch()
        }
    }

    func status() -> JSObject {
        let s = manager.authorizationStatus
        let name = s == .authorizedAlways ? "always" : s == .authorizedWhenInUse ? "inuse" : s == .notDetermined ? "ask" : "off"
        var want: [String] = []
        for (k, _) in desired() { want.append(k) }
        return ["location": name, "watching": manager.monitoredRegions.count, "tracks": want.sorted().joined(separator: ", "),
                "token": !(d.string(forKey: LiveStartWatcher.startKey) ?? "").isEmpty, "registered": map("liveSent").keys.sorted().joined(separator: ", "),
                "test": test?.id ?? ""]
    }

    func setTest(id: String?, lat: Double?, lon: Double?) {
        if let id = id, !id.isEmpty, let here = lat.flatMap({ a in lon.map { CLLocation(latitude: a, longitude: $0) } }) ?? manager.location {
            let now = Date().timeIntervalSince1970
            let p = LivePlace(id: id, name: "the test circle", lat: here.coordinate.latitude, lon: here.coordinate.longitude, radius: 200, windows: [[now - 3600, now + 2 * 86400]])
            d.set(try? JSONEncoder().encode(p), forKey: "liveTest")
        } else {
            d.removeObject(forKey: "liveTest")
            var geo = map("liveGeo"); geo.removeAll(); d.set(geo, forKey: "liveGeo")
        }
        watch(); sync()
    }

    /// iOS watches at most 20 circles: the nearest tracks with an event now or in the next 30 days (soonest first when the position is unknown).
    private func chosen() -> [LivePlace] {
        let now = Date().timeIntervalSince1970
        let soon = allPlaces.filter { p in p.windows.contains { $0[1] > now && $0[0] < now + 30 * 86400 } }
        let t = test?.id
        let sorted: [LivePlace]
        if let here = manager.location {
            sorted = soon.sorted { here.distance(from: CLLocation(latitude: $0.lat, longitude: $0.lon)) < here.distance(from: CLLocation(latitude: $1.lat, longitude: $1.lon)) }
        } else {
            sorted = soon.sorted { ($0.windows.first?[0] ?? 0) < ($1.windows.first?[0] ?? 0) }
        }
        return Array((sorted.filter { $0.id == t } + sorted.filter { $0.id != t }).prefix(18))
    }

    private func watch() {
        let center = UNUserNotificationCenter.current()
        center.getPendingNotificationRequests { list in
            center.removePendingNotificationRequests(withIdentifiers: list.map(\.identifier).filter { $0.hasPrefix("liveArrive.") })
            DispatchQueue.main.async { self.watchNow() }
        }
    }

    private func watchNow() {
        defer { WalkLog.shared.watch() }
        for r in manager.monitoredRegions where r.identifier.hasPrefix("live.") { manager.stopMonitoring(for: r) }
        manager.stopMonitoringSignificantLocationChanges()
        guard on, CLLocationManager.isMonitoringAvailable(for: CLCircularRegion.self) else { return }
        switch manager.authorizationStatus {
        case .authorizedAlways:
            for p in chosen() {
                let r = CLCircularRegion(center: CLLocationCoordinate2D(latitude: p.lat, longitude: p.lon), radius: min(p.radius, manager.maximumRegionMonitoringDistance), identifier: "live." + p.id)
                r.notifyOnEntry = true; r.notifyOnExit = true
                manager.startMonitoring(for: r)
            }
            manager.startMonitoringSignificantLocationChanges()   // a long journey: choose the nearest tracks again
        case .authorizedWhenInUse:
            let now = Date().timeIntervalSince1970
            for p in chosen().filter({ p in p.windows.contains { $0[1] > now && $0[0] < now + 7 * 86400 } }).prefix(8) {
                let r = CLCircularRegion(center: CLLocationCoordinate2D(latitude: p.lat, longitude: p.lon), radius: min(p.radius, 4000), identifier: "liveArrive." + p.id)
                r.notifyOnEntry = true; r.notifyOnExit = false
                let c = UNMutableNotificationContent()
                c.title = "You're at \(p.name)"
                c.body = "Tap to put the live session card on your lock screen."
                c.sound = .default
                UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: r.identifier, content: c, trigger: UNLocationNotificationTrigger(region: r, repeats: false)))
            }
        default: break
        }
    }

    // MARK: arrivals

    private func geo(_ region: CLRegion, inside: Bool) {
        guard region.identifier.hasPrefix("live.") else { return }
        let id = String(region.identifier.dropFirst(5)), now = Date().timeIntervalSince1970
        var g = map("liveGeo")
        if inside, let p = allPlaces.first(where: { $0.id == id }), let w = p.windows.first(where: { now >= $0[0] - 86400 && now <= $0[1] }) {
            g[id] = w
        } else if !inside, g[id] != nil {
            g[id] = nil
        } else { return }
        d.set(g, forKey: "liveGeo")
        sync()
        if !inside { endCards(keeping: Set(desired().keys)) }
    }

    func appArrived(_ id: String, until: Double) {
        guard !id.isEmpty else { return }
        let now = Date().timeIntervalSince1970
        d.set([id: [now - 3600, until > now ? until : now + 86400]], forKey: "liveApp")
        sync()
    }

    func appDeparted() {
        d.removeObject(forKey: "liveApp")
        sync()
        endCards(keeping: Set(desired().keys))
    }

    private func endCards(keeping: Set<String>) {
        guard #available(iOS 16.2, *) else { return }
        for a in Activity<LiveSessionAttributes>.activities where !keeping.contains(a.attributes.trackId) {
            if let t = a.pushToken { LiveServer.call("unregister_live", ["p_token": LiveSessionPlugin.hex(t)]) }
            Task { await a.end(nil, dismissalPolicy: .immediate) }
        }
    }

    // MARK: the server

    private func desired() -> [String: [Double]] {
        guard on else { return [:] }
        let now = Date().timeIntervalSince1970
        var out: [String: [Double]] = [:]
        for m in [map("liveGoing"), map("liveGeo"), map("liveApp")] {
            for (id, w) in m where w.count == 2 && w[1] > now {
                out[id] = out[id].map { [min($0[0], w[0]), max($0[1], w[1])] } ?? w
            }
        }
        return out
    }

    /// Makes the server match: register what is wanted (again after 6 hours), take back what is not.
    func sync() {
        guard let token = d.string(forKey: LiveStartWatcher.startKey), !token.isEmpty else { return }
        let want = desired(), sent = map("liveSent"), now = Date().timeIntervalSince1970
        for (id, w) in want {
            if let s = sent[id], s.count == 3, s[0] == w[0].rounded(), s[1] == w[1].rounded(), now - s[2] < 6 * 3600 { continue }
            LiveServer.call("register_live_start", ["p_token": token, "p_track": id, "p_from": Int64(w[0] * 1000), "p_until": Int64(w[1] * 1000)]) { ok in
                if ok { var m = self.map("liveSent"); m[id] = [w[0].rounded(), w[1].rounded(), now]; self.d.set(m, forKey: "liveSent") }
            }
        }
        for id in sent.keys where want[id] == nil {
            LiveServer.call("unregister_live_start", ["p_token": token, "p_track": id]) { ok in
                if ok { var m = self.map("liveSent"); m[id] = nil; self.d.set(m, forKey: "liveSent") }
            }
        }
    }

    // MARK: CLLocationManagerDelegate

    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        if wantAlways && manager.authorizationStatus == .authorizedWhenInUse { wantAlways = false; manager.requestAlwaysAuthorization() }
        if on { watch() }
    }
    func locationManager(_ manager: CLLocationManager, didStartMonitoringFor region: CLRegion) { manager.requestState(for: region) }
    func locationManager(_ manager: CLLocationManager, didDetermineState state: CLRegionState, for region: CLRegion) {
        if state != .unknown { geo(region, inside: state == .inside) }
    }
    func locationManager(_ manager: CLLocationManager, didEnterRegion region: CLRegion) { geo(region, inside: true) }
    func locationManager(_ manager: CLLocationManager, didExitRegion region: CLRegion) { geo(region, inside: false) }
    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        // starting the monitor delivers a position at once: choose again only after a real journey, or this would go round for ever
        guard let l = locations.last else { return }
        if let at = d.array(forKey: "liveAt") as? [Double], at.count == 2, l.distance(from: CLLocation(latitude: at[0], longitude: at[1])) < 50000 { return }
        d.set([l.coordinate.latitude, l.coordinate.longitude], forKey: "liveAt")
        watch()
    }
    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {}
}
