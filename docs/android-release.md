# Android public release checklist (written Dec 20 2026)

**Upload key:** since Dec 24 2026, 6:45 PM New York time, Google takes only bundles signed with `~/.trackside/upload-2026.jks` (alias `upload`); `~/.trackside/keystore.properties` points at it. The old key's settings are in `keystore-old.properties` beside it, for reference only.

Today: Android 1.9 (versionCode 10) is on the Google Play **closed test**; 1.9.1 (versionCode 11) is built and waits for the owner to upload it. The web version closed on Dec 19 2026, so Android people outside the test have no way in until this is done.

## 1. Production access (owner, Play Console)
- New personal developer accounts must run a closed test with **at least 12 opted-in testers for 14 days in a row** before Google allows production. Play Console > Dashboard shows the counter and, once met, **Apply for production** (a short questionnaire: how testers were found, what feedback changed, why it is ready). Google answers in about a week.
- If fewer than 12 testers are opted in, recruit now (friends, the Reddit / Facebook posts): each needs a Google account added to the tester list and must accept the opt-in link.

## 2. Play Console forms to check before sending the release
- **Store listing:** short description (80) and full description from `docs/store-listing.md`. Remove anything Android does not have: the lock screen live card, walking at the track (Apple Health), Sign in with Apple and the photo-plan nudges are iPhone only.
- **Graphics:** `~/Downloads/play-store-assets/` (icon 512, feature graphic 1024x500, phone screenshots). Re-take them with the new screenshots planned for the App Store.
- **Data safety:** must match `privacy.html`: email (sign-in), name / display name, user ID, photos the person picks for their profile, gameplay (picks), approximate and precise location (used on the phone; only the track is sent for rain alerts and the hub), anonymous usage counts, crash data none. Data is encrypted in transit; people can delete their account in the app (Settings > Delete my account) and at https://tracksidepass.com/support/.
- **Account deletion URL** (required for apps with accounts): https://tracksidepass.com/support/ (section "Delete your account").
- **App access:** no login needed to review; sign-in is optional.
- **Content rating** questionnaire (no violence, user-generated content: display names, profile photos and reactions between friends; block and report exist), **Target audience** 13+ (not for children), **Ads:** none.
- **Privacy policy:** https://tracksidepass.com/privacy.html

## 3. The build to release (versionCode 11, versionName 1.9.1: the same app as 1.9, signed with the new key)
- In it: AppLauncher, season video with the person's clips **and their sound** (`SlideSound.java`, never run on a real phone), the store rating prompt (`RatePlugin.java`, Play In-App Review 2.0.2; compiles, not run).
- Before uploading: install the debug APK on a real Android phone and check the season video (cards with clips, sound) and that the app opens past the browser gate (`index.html` lets Android's web view in through `window.Capacitor`, or a `; wv)` user agent re-checked at page load).
- `./gradlew bundleRelease` (signed) in the copy outside iCloud (`docs/native-apps.md`, top), upload the .aab to the closed test first, then promote the same release to Production once access is granted. Start with a staged rollout (20%), then 100% after a day or two without crashes (Play Console > Android vitals).

## 4. After it is public
- Change the Android links from the test URL to the store page `https://play.google.com/store/apps/details?id=com.tracksidepass.app`: `welcome/index.html` (three places), `docs/store-listing.md`, the Instagram bio.
- Remove "Android is in beta" from the welcome page.
- The in-app rating card only appears for copies installed from Google Play (not a sideloaded APK), and Google limits how often a person sees it.
