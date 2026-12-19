# Sign in with Apple Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In the iPhone app, a "Sign in with Apple" button signs a person in with one tap (no emailed code), and deleting an account also cancels their Apple sign-in, as Apple requires.

**Architecture:** A small Capacitor plugin of our own (`AppleSignIn`, Swift, AuthenticationServices) shows Apple's sheet and returns Apple's ID token, a one-time authorization code and the raw nonce. `js/account.js` hands the token to Supabase's existing token endpoint (`grant_type=id_token`, provider `apple`), so the rest of sign-in (session storage, "Choose your name", first-seen date, passport sync) is unchanged. A Supabase edge function `apple-revoke` turns a fresh authorization code into a token and revokes it with Apple during account deletion; no Apple token is ever stored.

**Tech Stack:** Swift / AuthenticationServices / CryptoKit (all available on the app's iOS 15+ targets), Capacitor 8 plugin registered by hand like `WalkPlugin`, plain JS in `js/account.js`, Supabase Auth REST, Supabase edge function (Deno, TypeScript) using `jose` for the ES256 client secret.

**Spec:** this conversation's decision (Dec 17 2026): Sign in with Apple in the next iPhone build (1.1, together with walking); Apple first, Google later; reasons: one tap at a track with poor signal, sign-in codes count against Resend's free 100 emails a day, more sign-ups now that signing in keeps the early-user free year. Background in `CLAUDE.md` ("Early users and the coming subscription", "Block a player, App Store 1.0").

## Global Constraints

- iPhone app only. The website, home-screen app and Android keep the email code exactly as today; the Apple button appears only when `window.Capacitor?.Plugins?.AppleSignIn` exists.
- Bundle id (Apple audience): `com.tracksidepass.app`. Supabase Apple provider "Client IDs" must contain exactly this.
- Email codes stay available in the iPhone app too (below the Apple button), so existing accounts keep working.
- Nonce: 32 random bytes, hex; the SHA-256 hex of it goes to Apple (`request.nonce`), the RAW value goes to Supabase (`nonce`). Supabase hashes and compares (checked in supabase/auth `token_oidc.go`, Dec 17 2026).
- No secret in the repo (CLAUDE.md rule). The Apple key (.p8), Team ID and Key ID live only in Supabase edge-function secrets, entered by the owner: `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY`.
- Button follows Apple's rules: Apple's own `ASAuthorizationAppleIDButton` look is not available inside the web page, so draw it in HTML per Apple's HIG: black (white in dark themes), Apple logo, "Sign in with Apple", same height as the other buttons, at least 44 px, shown ABOVE the email option.
- Copy: button "Sign in with Apple"; under it a quiet divider "or use your email". Errors: canceled = no message; anything else = "Apple sign-in did not work. Try again, or use your email."
- Version: this ships in iPhone 1.1 (`MARKETING_VERSION = 1.1`, build 16 or later in `ios/App/App.xcodeproj/project.pbxproj`); the bump itself belongs to the 1.1 release, not this plan.

## Review Focus

1. **Same person, two accounts.** Someone who already has an email-code account taps Apple. Supabase links identities only when the emails match; with "Hide My Email" Apple gives a relay address and a NEW empty account is created. Expected: they are told, before tapping, that the email option reaches an existing account (a one-line hint under the button for people who have signed in on this phone before: `K.acctHint` set). Test in Task 3.
2. **Canceled sheet.** Closing Apple's sheet must leave the form as it was, no error text, no half-signed-in state. Test in Task 3.
3. **No signal at the track.** Apple's sheet succeeds but the Supabase call fails. Expected: "Apple sign-in did not work. Try again, or use your email." and nothing stored. Test in Task 3.
4. **Deleting an Apple account when the person cancels the second Apple sheet, or the revoke call fails.** Expected: the account is still deleted (the person asked for it); the revoke is best effort and the failure is logged by the function. Test in Task 4.
5. **New Apple user.** First sign-in has no profile: the existing "Choose your name" step must appear, and Apple's real name is never used as the display name. Test in Task 3.

---

## Owner steps (cannot be done from here; do before Task 5)

1. developer.apple.com > Certificates, Identifiers & Profiles > Identifiers > `com.tracksidepass.app`: tick **Sign in with Apple** (Enable as a primary App ID), Save. Xcode then needs the profile refreshed (automatic signing does it).
2. Keys > + > name "Trackside Sign in with Apple", tick **Sign in with Apple**, configure with the primary App ID above, Continue, Register, **download the .p8 once** (it cannot be downloaded again). Note the Key ID and your Team ID (top right of the portal).
3. Supabase dashboard > Authentication > Sign In / Providers > Apple: Enable, **Client IDs** = `com.tracksidepass.app`. Leave "Secret Key (for OAuth)" empty (only the web flow needs it). Save.
4. Supabase dashboard > Edge Functions > Secrets: add `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` (the whole .p8 text, including the BEGIN/END lines).

---

### Task 1: The native plugin `AppleSignIn`

**Files:**
- Create: `ios/App/App/AppleSignInPlugin.swift`
- Modify: `ios/App/App/MainViewController.swift` (register the instance next to `WalkPlugin()`)
- Modify: `ios/App/App.xcodeproj/project.pbxproj` (add the file to the App target by hand, the same four entries `WalkPlugin.swift` has: PBXBuildFile, PBXFileReference, group child, Sources phase)
- Modify: `ios/App/App/App.entitlements` (add `com.apple.developer.applesignin` = array with `Default`)

**Interfaces:**
- Produces (JS): `Capacitor.Plugins.AppleSignIn.signIn() -> Promise<{ idToken: string, code: string, nonce: string, email?: string }>`; rejects with code `"canceled"` when the person closes the sheet, any other code otherwise.
- Produces (JS): `Capacitor.Plugins.AppleSignIn.authorize() -> Promise<{ code: string }>`: same sheet, used only before deleting an account.

- [ ] **Step 1: Write `AppleSignInPlugin.swift`**: `@objc(AppleSignInPlugin) public class AppleSignInPlugin: CAPPlugin, CAPBridgedPlugin, ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding` with `jsName = "AppleSignIn"` and methods `signIn` and `authorize` (both `CAPPluginReturnPromise`). One pending `CAPPluginCall` at a time (reject a second call with `"busy"`). Request scopes `[.email]` (never `.fullName`). Nonce from `SecRandomCopyBytes` (32 bytes, hex), `request.nonce = SHA256 hex` via CryptoKit. Resolve with `identityToken` and `authorizationCode` decoded as UTF-8. Map `ASAuthorizationError.canceled` to `call.reject("canceled", "canceled")`. Presentation anchor: `bridge?.webView?.window`.
- [ ] **Step 2: Register and add to the project** (MainViewController, pbxproj, entitlements as listed above).
- [ ] **Step 3: Build for the simulator**

Run: the `mcp__Claude_Code_iOS_Simulator__build` tool on `ios/App/App.xcworkspace`, scheme `App` (attach the simulator first).
Expected: BUILD SUCCEEDED. Then in Safari Web Inspector or the app's developer tools: `typeof Capacitor.Plugins.AppleSignIn.signIn === "function"` is `true`.

- [ ] **Step 4: Commit** `git commit -m "iPhone: AppleSignIn plugin (Sign in with Apple sheet, nonce, code)"`

### Task 2: Supabase hand-over in `js/account.js`

**Files:**
- Modify: `js/account.js` (next to `sbVerify`)

**Interfaces:**
- Consumes: Task 1 `AppleSignIn.signIn()`.
- Produces: `asPlugin() -> object|null` (the plugin when present); `async sbApple(idToken: string, nonce: string) -> object` which POSTs `SB.url + "/auth/v1/token?grant_type=id_token"` with headers `apikey`, `Content-Type: application/json` and body `{ provider: "apple", id_token, nonce }`, then `sbStore(sbShape(j))` and returns `j`, exactly like `sbVerify`.

- [ ] **Step 1: Write the check** (preview, stand-in plugin and stand-in fetch, the project's usual way of testing JS that needs a native side): in the browser console, replace `fetch` for `/auth/v1/token` with a stub returning `{access_token:"a",refresh_token:"r",expires_in:3600,user:{id:"u1",email:"x@privaterelay.appleid.com"}}`; call `await sbApple("tok","n1")`. Assert: the stub saw `grant_type=id_token` in the URL and body `{"provider":"apple","id_token":"tok","nonce":"n1"}`; `sbSession().uid === "u1"`.
- [ ] **Step 2: Run it** (fails: `sbApple is not defined`).
- [ ] **Step 3: Implement `asPlugin` and `sbApple`.**
- [ ] **Step 4: Run it** (passes). Then `node tools/validate.js` prints `validate: ok`.
- [ ] **Step 5: Commit** `git commit -m "Account: hand an Apple ID token to Supabase (id_token grant)"`

### Task 3: The button and the sign-in flow

**Files:**
- Modify: `js/account.js` (`acctRender` signed-out branch; new `acctApple()`)
- Modify: `css/styles.css` (append `.acApple`, `.acOr` at the end, with a comment)

**Interfaces:**
- Consumes: `asPlugin()`, `sbApple()` (Task 2); existing `acctLoad`, `acctPull`, `acctPassportSync`, `acctStartPolling` (as `acctCode` calls them after a code).
- Produces: `async acctApple() -> void`.

- [ ] **Step 1: Write the checks** (preview, stand-in plugin `window.Capacitor={Plugins:{AppleSignIn:{signIn:async()=>({idToken:"t",code:"c",nonce:"n"})}}}` plus the Task 2 fetch stub, then `openAccount()`):
  - the form shows a button with text "Sign in with Apple" ABOVE `#acEmail`, and the text "or use your email";
  - without the stand-in plugin the button is absent;
  - `await acctApple()` leaves `sbSession().uid === "u1"` and, with `my_profile` stubbed to return null, the "Choose your name" heading shows (Review Focus 5);
  - plugin rejecting `{code:"canceled"}`: `sbSession()` stays null and `acct.msg === ""` (Review Focus 2);
  - fetch stub returning 500: `acct.msg === "Apple sign-in did not work. Try again, or use your email."` and `sbSession()` null (Review Focus 3);
  - with `K.acctHint` set (someone signed in here before), the hint "Signed in with your email before? Use your email to reach that account." shows under the button (Review Focus 1).
- [ ] **Step 2: Run them** (fail: no button).
- [ ] **Step 3: Implement.** `acctApple`: set `acct.msg="Checking…"`, call `asPlugin().signIn()`, then `sbApple(r.idToken, r.nonce)`, then the same follow-up calls as `acctCode`. Button markup: `<button class="acApple" onclick="acctApple()">` with an inline Apple-logo SVG and the label; dark ink on light themes, light on dark (`:root[data-theme="dark"]` and Pit Board night). Height matches `.btn`, min 44 px.
- [ ] **Step 4: Run them** (pass) in Classic light, Classic dark and Pit Board; screenshot each at 375x812.
- [ ] **Step 5: Commit** `git commit -m "Account: Sign in with Apple button in the iPhone app"`

### Task 4: Revoke on account deletion

**Files:**
- Create: `supabase/functions/apple-revoke/index.ts`
- Modify: `js/account.js` (`acctDelete`)
- Modify: `privacy.html` (sign-in section: Apple sign-in option, what Apple shares (an email address, possibly a private relay address), that deleting the account also cancels the Apple sign-in; update "Last updated")

**Interfaces:**
- Consumes: Task 1 `AppleSignIn.authorize()`; the person's access token (`sbToken()`).
- Produces: edge function `POST /functions/v1/apple-revoke` with `Authorization: Bearer <user access token>` and body `{ code: string }` -> `200 {revoked: true}` or `200 {revoked: false, reason}` (never blocks deletion). It verifies the caller with `GET /auth/v1/user`, builds the client secret JWT (ES256, header `kid=APPLE_KEY_ID`, claims `iss=APPLE_TEAM_ID`, `iat`, `exp=iat+300`, `aud="https://appleid.apple.com"`, `sub="com.tracksidepass.app"`), POSTs `https://appleid.apple.com/auth/token` (`grant_type=authorization_code`, `code`, `client_id`, `client_secret`) and then `https://appleid.apple.com/auth/revoke` (`token=<refresh_token>`, `token_type_hint=refresh_token`, `client_id`, `client_secret`). Deployed with Verify JWT OFF (it checks the caller itself).
- Produces (JS): `async acctAppleRevoke() -> void`, called by `acctDelete` after the two confirms and before `delete_my_account`, only when `asPlugin()` exists AND `GET /auth/v1/user` lists an identity with `provider === "apple"`.

- [ ] **Step 1: Write the checks.** Function: run locally with `deno test` against a stubbed `fetch` (`supabase/functions/apple-revoke/index_test.ts`): missing Authorization -> 401; Apple token call returns `{refresh_token:"rt"}` -> revoke called with `token=rt` and response `{revoked:true}`; Apple returns 400 -> `{revoked:false}` with status 200. App (preview, stand-ins): with an apple identity, `acctDelete()` calls `authorize()` then the function then `delete_my_account`, in that order; `authorize()` rejecting `canceled` still calls `delete_my_account` (Review Focus 4); with no apple identity, `authorize()` is never called.
- [ ] **Step 2: Run them** (fail).
- [ ] **Step 3: Implement** the function (`jose` from esm.sh for `SignJWT`/`importPKCS8`) and `acctAppleRevoke`.
- [ ] **Step 4: Run them** (pass); `node tools/validate.js` ok.
- [ ] **Step 5: Deploy** the function (Supabase connector `deploy_edge_function`, name `apple-revoke`, verify JWT on) once the owner's secrets exist (Owner step 4).
- [ ] **Step 6: Commit** `git commit -m "Account deletion cancels Sign in with Apple (apple-revoke function)"`

### Task 5: End-to-end on the phone, docs

**Files:**
- Modify: `CLAUDE.md` (a short "Sign in with Apple (date)" section: plugin, `sbApple`, `apple-revoke`, owner settings, what is not built: web/Android Apple sign-in, Google, linking an Apple identity to an existing email account)
- Modify: `docs/accounts-and-push.md` (one paragraph under sign-in)
- Modify: `docs/testflight.md` (release notes line for 1.1)

- [ ] **Step 1: Simulator.** Build, launch, attach. Tap "Sign in with Apple" (the simulator must be signed in to an Apple ID in Settings). Expected: Apple's sheet, then "Choose your name" for a new account. If the simulator's sheet will not complete (it is known to be unreliable), move on to Step 2 and say so.
- [ ] **Step 2: Real iPhone through TestFlight** (owner): new account with Apple; sign out and back in with Apple (same account, no name step); Hide My Email account; delete the account and confirm in iPhone Settings > Apple ID > Sign-In & Security > Sign in with Apple that Trackside Pass is gone.
- [ ] **Step 3: Check Supabase**: the new user exists with provider `apple`; after deletion it is gone; `early_access` got a row at sign-in (the first-seen date still flows).
- [ ] **Step 4: Docs** as listed; `node tools/validate.js`; commit and push (web changes go live at once and are invisible without the plugin; the native part ships with the 1.1 build).

---

## Not in this plan (decided)

- Apple sign-in on the website and Android (needs the OAuth web flow and the Secret Key; low value while most users are on iPhone).
- Google sign-in (later; once Google is offered in the iPhone app, Apple must be offered too, which this plan satisfies).
- Linking an Apple identity to an existing email account from Account settings (`link_identity`); revisit if Review Focus 1 causes real duplicates.
