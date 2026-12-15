import Foundation
import Capacitor
import CoreLocation
import HealthKit

/// Walking at the track (Dec 15 2026). JavaScript side: window.Capacitor.Plugins.Walk (js/walk.js).
/// Reads steps, walking distance and flights climbed from Apple Health (which already merges the phone and an Apple Watch), and only for the
/// times the phone was at a track. It writes nothing to Health, and nothing read here is sent anywhere.
@objc(WalkPlugin)
public class WalkPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "WalkPlugin"
    public let jsName = "Walk"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestHealth", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestLocation", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "configure", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "visits", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "totals", returnType: CAPPluginReturnPromise)
    ]
    private let health = HKHealthStore()
    private var types: [HKQuantityType] {
        [HKQuantityTypeIdentifier.stepCount, .distanceWalkingRunning, .flightsClimbed].compactMap { HKObjectType.quantityType(forIdentifier: $0) }
    }

    @objc func status(_ call: CAPPluginCall) {
        DispatchQueue.main.async { call.resolve(["health": HKHealthStore.isHealthDataAvailable(), "location": WalkLog.shared.locationName()]) }
    }

    /// iOS never says whether reading was allowed (that would itself reveal something), only that the question was asked.
    @objc func requestHealth(_ call: CAPPluginCall) {
        guard HKHealthStore.isHealthDataAvailable() else { call.resolve(["asked": false]); return }
        health.requestAuthorization(toShare: nil, read: Set(types)) { ok, error in
            if let e = error { call.reject(e.localizedDescription) } else { call.resolve(["asked": ok]) }
        }
    }

    @objc func requestLocation(_ call: CAPPluginCall) { DispatchQueue.main.async { WalkLog.shared.ask(); call.resolve() } }

    /// The switch, and the circles round tracks with events coming up.
    @objc func configure(_ call: CAPPluginCall) {
        let on = call.getBool("on") ?? false
        let places = (call.getArray("places") ?? []).compactMap { WalkPlace($0 as? JSObject) }
        DispatchQueue.main.async { WalkLog.shared.configure(on: on, places: places); call.resolve() }
    }

    /// Times at tracks: {t: track id, a: arrived, b: left or 0 while still there}, in milliseconds.
    @objc func visits(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            WalkLog.shared.check()
            call.resolve(["visits": WalkLog.shared.visits.map { ["t": $0.t, "a": $0.a * 1000, "b": $0.b * 1000] as JSObject }])
        }
    }

    /// Adds up steps, metres and floors over the given [from, to] millisecond intervals. Health combines phone and watch without counting twice.
    @objc func totals(_ call: CAPPluginCall) {
        let spans: [(Date, Date)] = (call.getArray("intervals") ?? []).compactMap { x in
            guard let p = x as? [Any], p.count == 2, let a = (p[0] as? NSNumber)?.doubleValue, let b = (p[1] as? NSNumber)?.doubleValue, b > a else { return nil }
            return (Date(timeIntervalSince1970: a / 1000), Date(timeIntervalSince1970: b / 1000))
        }
        let wanted: [(String, HKQuantityTypeIdentifier, HKUnit)] = [("steps", .stepCount, .count()), ("meters", .distanceWalkingRunning, .meter()), ("floors", .flightsClimbed, .count())]
        var sums: [String: Double] = ["steps": 0, "meters": 0, "floors": 0]
        var failed = false
        let group = DispatchGroup(), lock = NSLock()
        for (a, b) in spans {
            for (name, id, unit) in wanted {
                guard let type = HKObjectType.quantityType(forIdentifier: id) else { continue }
                group.enter()
                let q = HKStatisticsQuery(quantityType: type, quantitySamplePredicate: HKQuery.predicateForSamples(withStart: a, end: b, options: .strictStartDate),
                                          options: .cumulativeSum) { _, stats, error in
                    lock.lock()
                    if let v = stats?.sumQuantity()?.doubleValue(for: unit) { sums[name, default: 0] += v }
                    // "no data" is a normal answer; anything else (a locked phone) means these numbers cannot be trusted
                    else if let e = error as? HKError, e.code != .errorNoData { failed = true }
                    lock.unlock()
                    group.leave()
                }
                health.execute(q)
            }
        }
        group.notify(queue: .main) {
            if failed { call.reject("Health could not be read just now") }
            else { call.resolve(["steps": sums["steps"] ?? 0, "meters": sums["meters"] ?? 0, "floors": sums["floors"] ?? 0]) }
        }
    }
}

struct WalkPlace: Codable {
    var id: String, lat: Double, lon: Double, radius: Double
    var windows: [[Double]]   // [from, until] in seconds
    init?(_ o: JSObject?) {
        guard let o = o, let id = o["id"] as? String, let lat = (o["lat"] as? NSNumber)?.doubleValue, let lon = (o["lng"] as? NSNumber)?.doubleValue,
              let r = (o["radius"] as? NSNumber)?.doubleValue, let w = o["windows"] as? [Any] else { return nil }
        let windows = w.compactMap { x -> [Double]? in
            guard let p = x as? [Any], p.count == 2, let a = (p[0] as? NSNumber)?.doubleValue, let b = (p[1] as? NSNumber)?.doubleValue else { return nil }
            return [a / 1000, b / 1000]
        }
        guard !windows.isEmpty else { return nil }
        self.id = id; self.lat = lat; self.lon = lon; self.radius = r; self.windows = windows
    }
    /// True from two days before an event (campers arrive early) to its end.
    func active(_ t: Double) -> Bool { windows.contains { t >= $0[0] - 2 * 86400 && t <= $0[1] } }
}

struct WalkVisit: Codable { var t: String; var a: Double; var b: Double }

/// Notes arrivals at and departures from tracks. Needs "Always" location to work with the app closed; with less, the person types their hours in.
/// The lock screen card (LiveArrival) watches up to 18 circles of iOS's 20; this uses the other two.
final class WalkLog: NSObject, CLLocationManagerDelegate {
    static let shared = WalkLog()
    private lazy var manager: CLLocationManager = { let m = CLLocationManager(); m.delegate = self; return m }()
    private let d = UserDefaults.standard
    private var wantAlways = false

    private var on: Bool { d.bool(forKey: "walkOn") }
    private var places: [WalkPlace] { d.data(forKey: "walkPlaces").flatMap { try? JSONDecoder().decode([WalkPlace].self, from: $0) } ?? [] }
    var visits: [WalkVisit] {
        get { d.data(forKey: "walkVisits").flatMap { try? JSONDecoder().decode([WalkVisit].self, from: $0) } ?? [] }
        set { d.set(try? JSONEncoder().encode(Array(newValue.suffix(400))), forKey: "walkVisits") }
    }

    /// From AppDelegate, so a launch iOS makes for an arrival has its delegate in place.
    func begin() { guard on else { return }; _ = manager; watch() }

    func configure(on: Bool, places: [WalkPlace]) {
        d.set(on, forKey: "walkOn")
        d.set(try? JSONEncoder().encode(places), forKey: "walkPlaces")
        watch()
    }

    func locationName() -> String {
        let s = manager.authorizationStatus
        return s == .authorizedAlways ? "always" : s == .authorizedWhenInUse ? "inuse" : s == .notDetermined ? "ask" : "off"
    }

    func ask() {
        switch manager.authorizationStatus {
        case .notDetermined: wantAlways = true; manager.requestWhenInUseAuthorization()
        case .authorizedWhenInUse: manager.requestAlwaysAuthorization()
        default: watch()
        }
    }

    /// The two nearest tracks with an event now or in the next 30 days.
    private func chosen() -> [WalkPlace] {
        let now = Date().timeIntervalSince1970
        let soon = places.filter { p in p.windows.contains { $0[1] > now && $0[0] < now + 30 * 86400 } }
        if let here = manager.location {
            return Array(soon.sorted { here.distance(from: CLLocation(latitude: $0.lat, longitude: $0.lon)) < here.distance(from: CLLocation(latitude: $1.lat, longitude: $1.lon)) }.prefix(2))
        }
        return Array(soon.sorted { ($0.windows.first?[0] ?? 0) < ($1.windows.first?[0] ?? 0) }.prefix(2))
    }

    func watch() {
        let want = on && manager.authorizationStatus == .authorizedAlways ? chosen() : []
        let ids = Set(want.map { "walk." + $0.id })
        for r in manager.monitoredRegions where r.identifier.hasPrefix("walk.") && !ids.contains(r.identifier) { manager.stopMonitoring(for: r) }
        guard !want.isEmpty, CLLocationManager.isMonitoringAvailable(for: CLCircularRegion.self) else {
            if !d.bool(forKey: "liveOn") { manager.stopMonitoringSignificantLocationChanges() }   // the lock screen card still needs it when on
            return
        }
        for p in want {
            let r = CLCircularRegion(center: CLLocationCoordinate2D(latitude: p.lat, longitude: p.lon), radius: min(p.radius, manager.maximumRegionMonitoringDistance), identifier: "walk." + p.id)
            r.notifyOnEntry = true; r.notifyOnExit = true
            manager.startMonitoring(for: r)   // the same identifier replaces the circle already there
        }
        manager.startMonitoringSignificantLocationChanges()   // a long journey: choose the nearest tracks again
    }

    /// Asks where we are now, which catches an arrival or departure iOS did not report.
    func check() { for r in manager.monitoredRegions where r.identifier.hasPrefix("walk.") { manager.requestState(for: r) } }

    private func at(_ region: CLRegion, inside: Bool) {
        guard region.identifier.hasPrefix("walk.") else { return }
        let id = String(region.identifier.dropFirst(5)), now = Date().timeIntervalSince1970
        var v = visits
        let open = v.lastIndex { $0.t == id && $0.b == 0 }
        if inside, on, open == nil, places.first(where: { $0.id == id })?.active(now) == true { v.append(WalkVisit(t: id, a: now, b: 0)) }
        else if !inside, let i = open { v[i].b = now }
        else { return }
        visits = v
    }

    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        if wantAlways && manager.authorizationStatus == .authorizedWhenInUse { wantAlways = false; manager.requestAlwaysAuthorization() }
        if on { watch() }
    }
    func locationManager(_ manager: CLLocationManager, didStartMonitoringFor region: CLRegion) { if region.identifier.hasPrefix("walk.") { manager.requestState(for: region) } }
    func locationManager(_ manager: CLLocationManager, didDetermineState state: CLRegionState, for region: CLRegion) {
        if state != .unknown { at(region, inside: state == .inside) }
    }
    func locationManager(_ manager: CLLocationManager, didEnterRegion region: CLRegion) { at(region, inside: true) }
    func locationManager(_ manager: CLLocationManager, didExitRegion region: CLRegion) { at(region, inside: false) }
    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard let l = locations.last else { return }
        if let p = d.array(forKey: "walkAt") as? [Double], p.count == 2, l.distance(from: CLLocation(latitude: p[0], longitude: p[1])) < 20000 { check(); return }
        d.set([l.coordinate.latitude, l.coordinate.longitude], forKey: "walkAt")
        watch()
    }
    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {}
}
