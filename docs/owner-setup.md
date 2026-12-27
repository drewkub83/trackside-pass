# Owner setup: stats that run by themselves (Dec 21 2026)

What runs without you once this is done:
- **Every morning** (12:30 UTC, GitHub Actions "Owner report", `tools/owner_report.mjs`): yesterday's App Store downloads and the Meta ad spend go into the database, so https://tracksidepass.com/stats/ is current.
- **Every Monday**: one email, "Trackside Pass weekly check-in": a "Needs you" list at the top (or "Nothing needs you this week"), the week's numbers, the ads.
- **Any day a feed breaks** (a key revoked, a token expired): an email that day, every day until it is fixed, and a red run in GitHub.
- Feedback notes and player reports still come in the daily feedback email as before.

Keys never go in this repository. They live only in GitHub's encrypted secrets (repo **Settings > Secrets and variables > Actions > New repository secret**: https://github.com/drewkub83/trackside-pass/settings/secrets/actions).

## Part 1: App Store downloads (about 5 minutes)

1. Open https://appstoreconnect.apple.com > **Users and Access** > the **Integrations** tab > **App Store Connect API** > **Team Keys**. If it asks you to request access first, do that (it is instant for the account holder).
2. Click **+** (Generate API Key). Name: `Trackside stats`. Access: **Sales**. That role can read sales and download reports and nothing else: it cannot change the app, prices or users.
3. Click **Download API Key**. Apple lets you download it only once: keep the `.p8` file somewhere safe (a password manager), not in the project folder.
4. On the same page note the **Key ID** (in the key's row) and the **Issuer ID** (above the list).
5. Your **vendor number**: App Store Connect > **Payments and Financial Reports**; it is shown at the top left under your name (8 digits, starts with 8 or 9).
6. Add four GitHub secrets (link above):
   - `ASC_KEY_ID`: the Key ID
   - `ASC_ISSUER_ID`: the Issuer ID
   - `ASC_VENDOR`: the vendor number
   - `ASC_PRIVATE_KEY`: open the `.p8` in TextEdit and paste all of it, including the `-----BEGIN PRIVATE KEY-----` and `-----END PRIVATE KEY-----` lines
7. Test: https://github.com/drewkub83/trackside-pass/actions/workflows/owner-report.yml > **Run workflow**. A green run that says "App Store: N day(s) read" means it works. Apple's numbers arrive about a day late.

## Part 2 (optional): Meta ad spend, so you never type it in (about 10 minutes)

Without this, type "Spent so far" on the stats page now and then; Monday's email reminds you when it is more than a week old.

1. https://business.facebook.com/settings > **Users** > **System users** > **Add**. Name `Stats reader`, role **Employee**.
2. On that system user: **Assign assets** > **Ad accounts** > your ad account > only **View performance**.
3. **Generate new token** > app **Trackside Pass** > expiry **Never** > permission **ads_read** only > Generate > copy it. If `ads_read` is not offered, open the app at https://developers.facebook.com/apps/4206308446334475/ > **Use cases** > add the Marketing API use case ("Measure ad performance data"), then try again.
4. Your ad account number: in Ads Manager the address bar shows `act=` followed by digits.
5. GitHub secrets: `META_TOKEN` (the token), `META_AD_ACCOUNT` (the digits).
6. Keep the campaign's name on the stats page the same as in Ads Manager ("Rolex 24"), so the feed finds it. A new campaign gets its own row automatically. Delete a campaign that is not about Trackside Pass (the ad account also runs other ads): Delete hides the row (`ad_spend.ignored`) rather than removing it, because the feed adds any campaign it does not find. "Deleted" under the table brings one back.

## Not set up (and why)
- **Google Play numbers**: needs a Google Cloud service account linked to the Play Console; worth it once Android is public.
- **Paid subscribers and revenue**: nothing to count until the subscription exists; the same job will read Apple's proceeds then.
