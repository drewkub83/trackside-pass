# Uploading an iPhone build

# Rules
1. Raise `CURRENT_PROJECT_VERSION` in all four places in `ios/App/App.xcodeproj/project.pbxproj` (last uploaded: **19**, version 1.2). `MARKETING_VERSION` changes only for a new store version.
2. Run a simulator Release build before handing over.
3. Add a "Build N" note at the end of this file: what is in it, what was checked and where, what to test on the phone.
4. The owner archives and uploads in Xcode (section 2) and submits for review. Never tell him a build is tested on a phone until he says so.
5. Keep the App Privacy answers equal to `ios/App/App/PrivacyInfo.xcprivacy` and `privacy.html`.

**Build 18 on the owner's iPhone (his report, Dec 24 2026):** walking, Sign in with Apple, season video with clip sound, photo check-in and the Photo tab all work. Not reported: deleting a Hide My Email test account; check-in with a video.

# Setup and build history

Status: the iPhone project was checked for TestFlight. Already in place: Apple team `7L7SG5VT23`, bundle ids `com.tracksidepass.app` (app) and `com.tracksidepass.app.TracksideLive` (Live Activity), automatic signing, push entitlement, `ITSAppUsesNonExemptEncryption = false` (no export-compliance question), privacy manifest, account deletion in the app, a report-player option, a privacy policy at https://tracksidepass.com/privacy.html. Done in this pass: the privacy manifest now also declares the anonymous usage counts and feedback; build number raised from 6 to 7 (every upload needs a higher number than the last: raise `CURRENT_PROJECT_VERSION` in all four places in `ios/App/App.xcodeproj/project.pbxproj`, or in Xcode, General > Build).

## 1. Make the app record (App Store Connect, once)
1. appstoreconnect.apple.com > Apps > + > New App. Platform iOS. Name "Trackside Pass" (if Apple says the name is taken, add a subtitle word, e.g. "Trackside Pass: Race Day"). Language English (US). Bundle ID `com.tracksidepass.app` (if it is not in the list, add it at developer.apple.com > Identifiers). SKU `tracksidepass`.

## 2. Upload a build (Xcode, on your Mac)
1. Open `ios/App/App.xcodeproj`. Pick the scheme **App** and the destination **Any iOS Device (arm64)**.
2. For both targets (App and TracksideLive) > Signing & Capabilities: Automatic signing, team set. The app needs Push Notifications and the Live Activities setting on; they already are.
3. Product > Archive. When it finishes, the Organizer opens: **Distribute App > App Store Connect > Distribute** (Upload), keep automatic signing. The first time, Xcode creates the Apple Distribution certificate for you.
4. Wait 10 to 30 minutes for "processing" to finish; App Store Connect emails you.

## 3. TestFlight page (App Store Connect > your app > TestFlight)
- **Test Information** (needed before outside testers): Beta App Description (one paragraph: what the app does), Feedback Email, your contact details, Privacy Policy URL `https://tracksidepass.com/privacy.html`, and "What to test": *Open a track page, try walking directions, pick a podium, mark a race you are going to, then use Settings > Send feedback to tell me what was confusing.*
- **App Review Information / notes** (a reviewer reads this): *Trackside Pass is a race-weekend companion: maps and walking directions for race tracks, schedules, weather and a Pick your podium game. An account is optional (email code, no password), so no demo login is needed. Native features: local and push notifications (race reminders, rain alerts), a lock screen Live Activity for the session at the track, device location for walking directions, and an in-app browser for live timing. Account deletion is in Settings > Your data.*
- **App Privacy** (App Store Connect > App Privacy) must match `ios/App/App/PrivacyInfo.xcprivacy`: Contact info (email, name), Identifiers (user ID, device ID), User content (gameplay content, other user content), Usage data (product interaction, not linked to identity, analytics). Coarse location is collected (the track a phone is at, for check-ins and the lock screen card; linked to the account when signed in); precise location stays on the phone. Nothing is used for tracking.

## 4. Testers
- **You and anyone you add as an App Store Connect user (internal):** available straight after processing, no review.
- **Everyone else (external):** TestFlight > + next to External Testing > make a group (e.g. "Public beta") > add the build > Submit for Beta App Review (usually 1 to 2 days the first time; later builds of the same version are usually quicker). When approved, open the group > **Enable Public Link**, set a tester limit (say 100), copy the link. Put that link on the landing page (`welcome/index.html`, a "Join the iPhone beta" button next to Open the app).
- Testers need the free TestFlight app from the App Store, then tap your link.

## 5. Things that could slow it down
- **Guideline 4.2 (minimum functionality):** the app shows the live website in a native shell, which reviewers sometimes question. The native features above are the answer; keep them listed in the review notes. A beta review is usually more lenient than a full App Store review, but expect a question.
- The first upload can ask about Live Activity push or push capability: the app uses the standard capabilities; answer from the checklist above.
- Name already taken: pick the subtitle variant.
- A build that does not appear after an hour: check the email from App Store Connect for the reason (usually a missing icon or an old build number).

## Updating the beta
The app loads the live site, so ordinary changes reach TestFlight testers the same way as everyone else (git push). A new TestFlight build is only needed when something in `ios/` changes (plugin, permission, icon, version).

## Public link (Nov 19 2026)
https://testflight.apple.com/join/mgJnx3AH — on the landing page (`welcome/index.html`): hero button, the iPhone install card and the "Help me test it" box. If the link is ever replaced in App Store Connect, change all three.

Build 9 (Nov 27 2026): the first build with the native video card plugin (`VideoCardPlugin.swift`, `VideoCardExport.swift`); CURRENT_PROJECT_VERSION is 9 for both targets. The next upload needs 10 or more.

Build 10 (Dec 1 2026): adds the native season video (`SlideshowExport` in `VideoCardExport.swift`, `makeSlideshow` in `VideoCardPlugin.swift`): Passport > My races > season cards > Story or Reel size > Make season video makes the video in seconds instead of a 25-second live recording. CURRENT_PROJECT_VERSION is 10 for both targets; the next upload needs 11 or more. Tested on a Mac (25 s of video in 4.5 s, frames checked) and the app builds for the simulator; NOT yet run on a real iPhone. What to test on the phone: make the season video, watch the demo under the button, tap Share video (the share sheet), and note the "Made in N s" line.


Build 11 (Dec 4 2026): Watch opens the broadcaster's own app; the season video uses your clips; the Dynamic Island shows a countdown only while a session is on track; the lock screen card moves on while the phone is locked (needs `supabase/live_activity.sql` and the redeployed `push` function). The next upload needs 12 or more. What to test: at a track (or with the test location), lock the phone across a session start and end; tap a TV button on Watch.

Build 12 (Dec 4 2026): fixes the season video being killed for memory on a real iPhone (EXC_RESOURCE at 14% while reading a clip): clips are decoded 4:2:0 and no bigger than needed, Core Image keeps no intermediates, each frame's memory is freed as it is written (`ios/App/App/VideoCardExport.swift`). The next upload needs 13 or more.

## Build 13 (Dec 5 2026): the lock screen card by itself
Before uploading: `supabase/live_start.sql` run, then the `push` function redeployed (in that order). What to test: *Allow the lock screen card when the app asks, and choose Always for location. Close the app and lock your phone. When a session goes on track at a track you are at (or a weekend marked I'm going), the card should appear by itself and disappear when the session ends.*
App Review note to add: *"Always" location is used only to notice arrival at a race track and show the session Live Activity; the position stays on the device.* Revisit the App Privacy answers before an App Store release: the server learns which track a phone (identified only by a push token) is at.

Build 16, version 1.1 (set Dec 18 2026; Release build checked unsigned, not yet archived): Sign in with Apple (`AppleSignInPlugin.swift`, the `com.apple.developer.applesignin` entitlement) together with walking at the track. Before archiving: the App ID `com.tracksidepass.app` needs the Sign in with Apple capability in the developer portal (Xcode's automatic signing then refreshes the profile), and the Supabase Apple provider and the `apple-revoke` secrets must be set (plan `docs/superpowers/plans/2026-12-17-sign-in-with-apple.md`, "Owner steps"). What to test on the phone: a new account with Apple (Choose your name follows), sign out and back in with Apple (same account), Hide My Email, closing Apple's sheet (nothing happens), and deleting the account (Settings > Apple ID > Sign in with Apple no longer lists Trackside Pass). Also the season video sound: Passport > My races > season cards (Story size) > Make season video with a race clip that has sound; the clip's sound should play under its card and fade at each card change.

Build 16 also carries the store rating prompt (`RatePlugin.swift`, committed Dec 20 2026 after the build number was set); a Release build with it compiled cleanly on Dec 20 2026 (unsigned). TestFlight never shows Apple's rating card, so it can only be seen in the App Store release (or an Xcode debug run).

Build 17, version 1.1 (Dec 20 2026): fixes the season video hanging at 95% on a real iPhone when clips have sound (build 16). The writer keeps sound a little ahead of the pictures, so in the last second it waited for sound that did not exist; the sound input is now marked finished as soon as every sample is in, and any wait over 15 s gives up (the app then falls back to the web recorder and shows the reason under the video). Checked on the Mac with HDR/HEVC, 4-channel, rotated mono and short clips; not yet on the phone.

Build 18, version 1.1 (Dec 21 2026): Race Log check-in by photo. The picker (`VideoCard.pickMedia`) now also returns `meta` = {lat, lon, taken} read from the picked file itself (`MediaMeta` in `VideoCardExport.swift`: EXIF GPS and DateTimeOriginal for photos, QuickTime ISO 6709 location and creation date for videos; no photo library permission). For a race that is only "Added later" or "Marked going", a photo or video taken within the track's map area (2 to 8 km) on a day of that weekend adds a real passport stamp (`passportPhotoProof` in js/passport.js, stamp marked `photo:1`). Checked: the reader on a Mac (geotagged JPEG, plain JPEG, geotagged MOV), the JavaScript with a stand-in picker in the preview (far, wrong date, no data, match), and a simulator Release build. Worked on the owner's iPhone on Dec 21 2026 (a Mitty photo checked him in at Road Atlanta). Not checked: a video, a photo with location turned off (it has none to read), Live Photos. To test: Passport > My races > Add a race I went to > pick a race you were at > Add photo or video > a photo you took there.
Build 19, version 1.2 (Dec 26 2026; on his phone since Dec 31 2026, where he saw our icon when sharing a recap): the share sheet for invites, recaps and "send them the app" is opened by the app and shows our icon (`ShareTextPlugin.swift`). Checked Dec 31 2026: unsigned Release build for a device (minimum iOS 17.0) and a Release run in the simulator, which starts to the welcome screens; the share sheet itself was not opened in that run. Test on the phone: share a race recap and look for our icon.

Build 20, version 1.2 (Dec 31 2026; not uploaded yet): build 19 plus `FirstInstallPlugin.swift`, which reads when this Apple Account first got the app, for recognising early users later (`docs/accounts-and-push.md`, "Apple's first-install date"). Nothing new is visible. Checked: the "any doubt means early" rule (`tools/test_install.mjs`) and an unsigned simulator Release build, run against the live site: the plugin answered `none`, as it should without a store receipt, and no sign-in window appeared. Not checked on a phone. Test on the phone: open the app, leave it open for half a minute, and no Apple sign-in window may appear; then share a recap and look for our icon. TestFlight cannot show the real date; that can only be checked once 1.2 is in the App Store. The next upload needs 21 or more.
