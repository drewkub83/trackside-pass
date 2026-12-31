import Foundation
import Capacitor
import StoreKit

/// When this Apple Account first got the app (Dec 31 2026), so a signed-out early iPhone user can be recognised after a reinstall or on a new phone.
/// JavaScript side: window.Capacitor.Plugins.FirstInstall (installRead in js/native.js). Answers {env, at?}; `at` (ms) only for a verified App Store install.
/// Never shows a sign-in: AppTransaction.refresh() always does, so it is not used, and `shared` can when no store receipt is on the phone, so then it is not asked.
@objc(FirstInstallPlugin)
public class FirstInstallPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "FirstInstallPlugin"
    public let jsName = "FirstInstall"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "read", returnType: CAPPluginReturnPromise)
    ]

    @objc func read(_ call: CAPPluginCall) {
        // TestFlight and Xcode installs have a "sandboxReceipt" (or none); Apple's date there is always Aug 1 2013
        guard let receipt = Bundle.main.appStoreReceiptURL, receipt.lastPathComponent == "receipt",
              FileManager.default.fileExists(atPath: receipt.path) else { call.resolve(["env": "none"]); return }
        Task {
            guard case .verified(let app)? = try? await AppTransaction.shared else { call.resolve(["env": "unknown"]); return }
            guard app.environment == .production else { call.resolve(["env": "test"]); return }
            call.resolve(["env": "production", "at": (app.originalPurchaseDate.timeIntervalSince1970 * 1000).rounded()])
        }
    }
}
