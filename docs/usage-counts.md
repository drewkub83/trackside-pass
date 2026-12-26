# Anonymous usage counts (Nov 18 2026)

# Rules
- Counts are anonymous: a random device number, no account, name, email, IP address or location. Keep `privacy.html` true when an event is added.
- The owner's phone is in `usage_exclude`; developer mode and localhost never count.
- Read numbers through https://tracksidepass.com/stats/ or `owner_stats()` / `owner_stats_more()` as the service role. With few users, show raw counts beside percentages.
- GitHub logs are public: scripts print counts only, never a note, name or email address.
- Anything that needs the owner goes in the Monday email's "Needs you" list.

# Details and history
What was built, why, and what was checked, by topic. Dates are when it was written: where two notes disagree, the later one is true, and the rules above beat both.

Why: to see whether people come back, which screens they use, and what is worth charging for (see the pricing plan).

**What is sent** (`js/usage.js`): a random device number kept on the phone (`paddock:usageId`, not linked to an account, name, email or location), the platform (`ios`, `android`, `pwa`, `web`) and an event: `open` (app start, or back after 30 minutes away), `screen` (home, play, account, settings, passport, detail ...), `track` (a track opened), `pick` (a podium pick saved, with the series), `going`, `directions`, `checkin` (a passport stamp). No IP address is stored in the table. Off in Settings > Your data > Share anonymous usage (`K.usageOff`); never sent from localhost or with developer tools on. `privacy.html` says so.

**One-time setup**: run `supabase/schema.sql` again in the Supabase SQL editor (the new section at the end creates `usage_events` and `track_events()`). Nobody can read the table through the API; read it in the SQL editor.

**Questions to ask the data** (paste into the SQL editor; `day` is UTC):
```sql
-- people per day and opens
select day, count(distinct did) as people, count(*) filter (where ev='open') as opens from usage_events group by day order by day desc limit 30;
-- weekly active people, and how many of last week's came back this week
with w as (select did, date_trunc('week', day) as wk from usage_events where ev='open' group by 1,2)
select a.wk, count(*) as people, count(b.did) as came_back_next_week from w a left join w b on b.did=a.did and b.wk=a.wk+interval '7 days' group by a.wk order by a.wk desc;
-- most used screens and tracks, last 30 days
select ev, arg, count(distinct did) as people, count(*) as times from usage_events where day>current_date-30 and ev in ('screen','track') group by 1,2 order by people desc limit 30;
-- picks and check-ins
select ev, arg, count(distinct did) as people, count(*) from usage_events where ev in ('pick','checkin','going','directions') group by 1,2 order by 3 desc;
-- how people use it: phone app, home-screen web app, or browser
select plat, count(distinct did) from usage_events group by 1;
```
To delete old rows: `delete from usage_events where day < current_date - 400;`

## Feedback button (Nov 18 2026)
Settings > Send feedback opens a form (Idea / Problem / Other, a message up to 1,000 characters, an optional email or name for a reply). It calls `send_feedback()` (`supabase/schema.sql`, same one-time re-run), which stores a row in `feedback` with the random device number, the screen, the platform, the screen size and a shortened browser string; at most 5 notes per device per day. Nobody can read the table through the API. Read it in the SQL editor:
```sql
select at, kind, msg, contact, ctx->>'screen' as screen, ctx->>'track' as track, ctx->>'plat' as plat from feedback order by at desc;
```
New notes are emailed twice a day (below).

## Daily feedback email (Nov 19 2026)
`.github/workflows/feedback-digest.yml` runs `tools/feedback_digest.mjs` every day at 13:00 and 01:00 UTC. It emails the notes not yet sent (`feedback.digested_at is null`) and new player reports, then marks them sent; with nothing new it sends nothing. The weekly totals moved to the Monday check-in email (`tools/owner_report.mjs`). The repository is public, so the script prints counts only: never a note, name or email address.

One-time setup (the first two steps once):
1. Re-run `supabase/schema.sql` in the Supabase SQL editor (adds `digested_at` and `daily_stats()`).
2. Make a free Resend account (resend.com) with the email address you want the digest sent to, and create an API key. The free sandbox sender (`onboarding@resend.dev`) can only send to that same address, which is what we want.
3. GitHub > the repository > Settings > Secrets and variables > Actions: add `RESEND_API_KEY` (the key) and `DIGEST_TO` (your email). `SUPABASE_URL` and `SUPABASE_SERVICE_KEY` already exist for the games sync.
4. Test: Actions tab > Feedback digest > Run workflow. Send a note from the app first; on a Tuesday to Sunday with no notes it correctly says "nothing new".
`node tools/feedback_digest.mjs --dry` prints a sample email locally.

## Owner stats page (Dec 21 2026)
https://tracksidepass.com/stats/ (`stats/index.html`, static, copied by build.sh): signs in with the app's email code; numbers come only from `owner_stats()` / `owner_stats_more()` / `owner_stats_path()` (`supabase/stats.sql`, copied at the end of schema.sql, applied to the live project), which answer only the account in `private.config` key `stats_owner` (the owner) or the service role (the daily job). Shows the ad payoff first (spend from `ad_spend`, ad-page opens and App Store taps from the `/rolex24/` page's `lp` events, new iPhone users against the 14 days before, App Store downloads, first-day use and comebacks of the ad's new people), then people, comebacks, permissions (`perm` events: alerts and location, once a day per phone, `uPerms` in js/usage.js), people at a track (`attrack`, from `scheduleSessionAlerts`), screens, tracks, feedback. `usage_exclude` lists devices never counted (the owner's phone). Dec 26 2026: "came back within a week" divided everyone's returns by only the people who had had a week (23% shown, 6% true); `_stats_cohort` now counts both over the same people. Two cards were added, fed by `owner_stats_path()`: **New iPhone users, step by step** (Apple's downloads, opened, did something real, I'm going, alerts allowed; starts Dec 21 2026 at the earliest and stops at Apple's last reported day, so every step is about the same people) and **Do people come back for the next race weekend?** (the last 8 race weekends; overlapping events are one weekend, from `tools/stats_weekends.js`, written to `dist/stats/weekends.json` by build.sh; phone apps only). A change to an event's dates reaches this card at the next deploy. The owner wants this to run by itself and to be told only what needs him (the Monday email's Needs-you list).
