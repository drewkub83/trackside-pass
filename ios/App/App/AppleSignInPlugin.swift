import Foundation
import Capacitor
import AuthenticationServices
import CryptoKit

/// Sign in with Apple (Dec 2026, plan docs/superpowers/plans/2026-12-17-sign-in-with-apple.md). JavaScript side: window.Capacitor.Plugins.AppleSignIn (js/account.js).
/// signIn: Apple's sheet; returns Apple's ID token, a one-time authorization code and the RAW nonce (Apple gets its SHA-256, Supabase hashes the raw one and compares).
/// authorize: the same sheet, used only before deleting an account, so the server can cancel the Apple sign-in with a fresh code.
/// Only the email scope is asked for: the app never uses the person's real name (they choose a display name).
@objc(AppleSignInPlugin)
public class AppleSignInPlugin: CAPPlugin, CAPBridgedPlugin, ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding {
    public let identifier = "AppleSignInPlugin"
    public let jsName = "AppleSignIn"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "signIn", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "authorize", returnType: CAPPluginReturnPromise)
    ]
    private var pending: CAPPluginCall?
    private var rawNonce = ""

    @objc func signIn(_ call: CAPPluginCall) { start(call) }
    @objc func authorize(_ call: CAPPluginCall) { start(call) }

    private func start(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if self.pending != nil { call.reject("busy", "busy"); return }
            guard let nonce = Self.randomHex(32) else { call.reject("nonce", "nonce"); return }
            self.pending = call
            self.rawNonce = nonce
            let request = ASAuthorizationAppleIDProvider().createRequest()
            request.requestedScopes = [.email]
            request.nonce = Self.sha256Hex(nonce)
            let controller = ASAuthorizationController(authorizationRequests: [request])
            controller.delegate = self
            controller.presentationContextProvider = self
            controller.performRequests()
        }
    }

    public func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
        bridge?.webView?.window ?? ASPresentationAnchor()
    }

    public func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
        guard let call = pending else { return }
        pending = nil
        guard let cred = authorization.credential as? ASAuthorizationAppleIDCredential,
              let tokenData = cred.identityToken, let token = String(data: tokenData, encoding: .utf8),
              let codeData = cred.authorizationCode, let code = String(data: codeData, encoding: .utf8) else {
            call.reject("no-token", "no-token"); return
        }
        var out: JSObject = ["idToken": token, "code": code, "nonce": rawNonce]
        if let email = cred.email { out["email"] = email }   // only on the very first sign-in with this Apple ID
        call.resolve(out)
    }

    public func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        guard let call = pending else { return }
        pending = nil
        if let e = error as? ASAuthorizationError, e.code == .canceled { call.reject("canceled", "canceled"); return }
        call.reject(error.localizedDescription, "failed")
    }

    private static func randomHex(_ count: Int) -> String? {
        var bytes = [UInt8](repeating: 0, count: count)
        guard SecRandomCopyBytes(kSecRandomDefault, count, &bytes) == errSecSuccess else { return nil }
        return bytes.map { String(format: "%02x", $0) }.joined()
    }

    private static func sha256Hex(_ s: String) -> String {
        SHA256.hash(data: Data(s.utf8)).map { String(format: "%02x", $0) }.joined()
    }
}
