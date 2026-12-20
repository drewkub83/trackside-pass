import Foundation
import Capacitor
import StoreKit
import UIKit

/// Ask for an App Store rating (Dec 20 2026). JavaScript side: window.Capacitor.Plugins.Rate (rateMaybe in js/native.js decides WHEN).
/// iOS decides whether the sheet really appears (at most 3 times a year per person; never in TestFlight builds, always in Xcode debug builds).
@objc(RatePlugin)
public class RatePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "RatePlugin"
    public let jsName = "Rate"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "ask", returnType: CAPPluginReturnPromise)
    ]

    @objc func ask(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let scene = UIApplication.shared.connectedScenes
                .first(where: { $0.activationState == .foregroundActive }) as? UIWindowScene else {
                call.resolve(["asked": false]); return
            }
            if #available(iOS 16.0, *) { AppStore.requestReview(in: scene) } else { SKStoreReviewController.requestReview(in: scene) }
            call.resolve(["asked": true])
        }
    }
}
