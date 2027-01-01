# Trackside Pass

A race-day companion for fans at the track: maps and walking directions, schedules, weather, a Race Day hub, Pick your podium, a Passport. Plain HTML/CSS/JS, no framework, no build step beyond `build.sh`. It runs **only inside the iPhone and Android apps** (Capacitor shells that load https://tracksidepass.com); a browser is sent to `/welcome/`. Judge every change by this: one hand, bright sun, poor signal, a phone.

This file holds the rules. The detail lives in `docs/` (table at the end): open the matching doc before you change that area.

## Every session
1. Read `ALERTS.md`. Fix each entry under OPEN and NEEDS OWNER, then move it to RESOLVED with a line saying what you did. (The "Repair" routine may be working on an OPEN one: pull first.)
2. `git pull --rebase` before editing: cloud routines and GitHub jobs push to `main` too.
3. Make the change, test it, ship it (below). Ship after every change unless the owner says "hold off".
4. Keep the owner's task list current: read it when you start with him, act on his answers, and before the last reply close what is done and add what needs him (`docs/task-list.md`). It is private; never copy tasks into this repo.
5. Update the matching doc in the same commit: edit its **Rules** block when behaviour changes, and correct or delete the sentence that is no longer true. Add here only what every session needs.

## Working with the owner
- Andrew works full time and wants the project to run itself. Prefer an automatic job over something to remember, and tell him only what needs him. Recurring needs go in the Monday check-in email (`tools/owner_report.mjs`), not in a new email or notification.
- Write to him in plain words: what changed on his phone, what he has to do, what was not checked.
- Decide the small things yourself. Ask before anything that costs money, sends a message, deletes data, changes accounts or submits to a store; those clicks are his.
- Say "checked on a phone" only when it was. The browser preview, the simulator and a stand-in server are not a phone.
- Test Sign in with Apple only with Hide My Email. (A test with his real address once deleted his real account.)
- Artwork (stamps, vehicles, logos) comes from him. Draw only geometric or data-driven shapes; never trace stock, search images or official logos.

## Shipping
- `node tools/validate.js` must say ok, then commit, `git pull --rebase`, push. Pushing to `main` deploys through Cloudflare in about a minute; a failed check keeps the last good version live.
- Touched sign-in, accounts, the owner report, the rating prompt or spot photos? Run the matching `tools/test_*.mjs`. All of them also run on every push.
- Put `[skip ci]` in the commit message when nothing the site serves changed (notes, tests). Batch tiny commits.
- **The GitHub repo is public.** Keep every key, token, password, keystore and backup out of it, in any form, zipped or encrypted included. Secrets live in GitHub Actions secrets, Cloudflare Worker secrets and Supabase. Run `git status` before `git add`, and add files by name.
- Changes to web files reach the phone apps by themselves. A new store build is needed only when `ios/` or `android/` changes.

## Accuracy rule
Never invent facts. Every result, standing, point, car, driver, date and session time comes from a published source (the series' own site first, then racer.com, sportscar365.com, motorsport.com and similar). Cross-check numbers against a second source. If something cannot be verified, leave it out and say so in the entry's `note`.
- Wikipedia: allowed for circuit lap records only, never for standings or results.
- Live timing: link to it, never read from it. IMSA/Alkamel, Formula 1 timing (OpenF1 included) and Porsche's live timing pages all forbid reuse. Results come from published reports or the series' own results service.

## Event schedules (`sessions` in `data/<track>.js`)
- List practice, qualifying and races of **every** series that races that weekend, including series the app does not track, from the organiser's official timetable. Name them `<Session> - <Series>` and add each series to the event's `support` list.
- A practice name contains "Practice", a qualifying name "Qualifying"; anything else counts as a race. The name must match the series' `match` in `data/champs.js` and no other series' (Trucks and O'Reilly sessions leave out the word NASCAR for this reason).
- Published fan events (grid walk, autographs, fireworks, concert) go in the same list with `"fan":true`.
- Leave out private tests, briefings, registration, tech inspection and paid test sessions.
- Times are the track's local time. Leave out `e` when no end time is published.

## "What to watch" data, every week (`data/watch.js`)
- One entry per series per weekend: `{t, d, s, from?, at, asOf, groups:[{h, items:[[car or driver, why]]}], note}`. `t` track id, `d` event start day, `s` series id, `at` the UTC time you wrote it (from `date -u`), `note` the sources.
- The app shows only the newest entry per series whose `from` has arrived; on a tie the later one in the array wins. An update is therefore a NEW entry **appended at the end** with a later `from`: a complete fresh preview, not an addendum. Leave old entries in place.
- `node tools/due_updates.js [--results] [--text]` lists what is due.

## Live streams on the hub
Only streams that are free on YouTube. A series has `yt` (channel id) in `data/series.js`; a one-weekend series gets `"streams":[{"m":"<regex on session name>","ch":"<UC id>","name":"<label>","q":"<regex on video title>"}]` on its event. Confirm the channel from a published source; never guess an id. The server answers only for channel ids written in `data/series.js`, a track's `streams` or `js/watchscreen.js`.

## What runs by itself
Keep this table current: add or change a row whenever something automatic changes.

| Where | What | When (UTC) |
|---|---|---|
| Cloudflare timer (`worker/index.js`) | starts `race-weekend.yml` on GitHub (secret `GH_DISPATCH_TOKEN`) | every 10 min Thu, every 5 min Fri-Mon, every 10 min Tue 00-06 |
| `/api/session` (Cloudflare, `netlify/functions/session.mjs`) | "Qualifying order" and "Unofficial results" on the hub, straight from the series: F1, F2, F3, F1 Academy, IndyCar, INDY NXT, NASCAR (three series), WEC, Carrera Cup | on demand, every 45 s while a hub is open |
| GitHub `race-weekend.yml` | `tools/auto_update.py`: every series reader, results, standings (NASCAR's three included), NASCAR, Formula 1 and MotoGP session times, Pick your podium entries; then `tools/garage_rolex.py --auto` (field and scores of the Rolex 24 garage). Keep it under 60 s | started by the timer; own schedule as backup |
| GitHub `garage-results.yml` | `tools/garage_results.py`: finishing orders with driver names for the planned garage game, into `tools/garage/<year>.json` (not served); the Rolex 24 garage's official order (`tools/garage_rolex.py --auto`) | every 3 h Fri-Wed |
| GitHub `standings.yml` | GT World Europe standings | Mon 09:17 |
| GitHub `sync-games.yml` | games, results, the Rolex 24 garage's field and the season garage's drivers to Supabase | every 6 h, and after data changes |
| GitHub `feedback-digest.yml` | feedback and player reports by email | 13:00 and 01:00 |
| GitHub `health.yml` | `tools/health_check.mjs`: site, timer and every timed job; a new problem goes to the owner by email and into `ALERTS.md` | hourly Thu-Mon, 13:07 Tue and Wed |
| GitHub `owner-report.yml` | App Store downloads, Meta ad spend, Monday check-in email | 12:30 daily |
| GitHub `validate.yml` | validate and all `tools/test_*.mjs` | every push |
| Supabase cron | pick reminders (Thu 16:00), rain alerts (5 min), lock screen cards (1 min), league results and the race garage's reminder and result (10 min), timer logs older than 7 days deleted (daily 09:40) | |
| Claude routine "What to watch dispatcher" | previews, IMSA and GT Australia/Asia entry lists, moved session times, breaking news | when something is due (started by `race-weekend.yml`, secret `WATCH_ROUTINE_TOKEN`); backup 01:08 and 13:08, Thu-Mon |
| Claude routine "Results" | results without a reader (IMSA mainly), unofficial F1 results and qualifying and IMSA qualifying (`data/unofficial.json`), headlines | when a session has ended (started by `race-weekend.yml`, secret `RESULTS_ROUTINE_TOKEN`); backup 00:57 and 12:57, Fri-Mon |
| Claude routine "Repair" | fixes OPEN entries in `ALERTS.md` within the limits of `tools/repair_check.mjs`, hands the rest over and adds a task for it to the owner's list | on every push that changes `ALERTS.md`; backup 14:52 Fri-Mon |
| Claude routine "Schedule check" | missing session times 3 weeks ahead; compares the written ones with the official timetable 10 days and 2 days before each weekend (`tools/due_schedules.js`) | Tue and Thu 03:00 |
| Claude routine "Sunday standings refresh" | IMSA and support, Carrera Cup, F1 Academy, SRO America support (`tools/due_standings.js`) | Mon 00:00 and 12:00 |

Routines send one notification only when they cannot do their job, and log it in `ALERTS.md`. "Repair" sends one when it has worked on an entry. News, results and schedules never trigger one. What each routine does is written in `tools/routines/` (`common.md` for all, one file each); its prompt on claude.ai only runs the check and points there, so edit the file, not the prompt ("Repair" alone keeps its text in its prompt, except `owner-task.md`). The routines read this file by section name ("Accuracy rule", "Event schedules", "What to watch, every week", "Live streams on the hub"): keep those headings.

## Code map
- `index.html`, `css/styles.css`, `js/app.js` (section index at its top). Also `js/passport.js`, `racelog.js`, `account.js`, `leagues.js`, `social.js`, `watchscreen.js`, `photo.js`, `spotphotos.js`, `cards.js` (every share card), `hometile.js` (Classic's colours and track picture on Home and the hub), `wide.js` (two pages side by side on an open iPhone Duo or a tablet), `walk.js`, `garage.js` (hidden fantasy garage beta), `rolex.js` (its one-race Rolex 24 version and picking the 2027 season garage, also hidden), `native.js`, `usage.js`. Other small files in `js/` are stamp art.
- `data/<track>.js`: one track's events, sessions, badges, facts (small, loaded at start). `data/maps/<track>.js`: its base map, walking grid, elevation (large, loaded on opening). On the phones a third one, `data/spots/<track>.js`, is made from the first by `build.sh`. Edit events and badges in the first; let `tools/track-data/build_route.py` load/save handle both. Keep `base`, `route` and `elev` out of the light file.
- `data/series.js` guides, `champs.js` calendars and series list, `standings.js`, `results.js` (+ `HEADLINES`), `entries.js` podium game, `watch.js`, `news.js`, `unofficial.json` (orders from race reports, shown on the hub only). Each file's header comment gives its shape.
- `worker/` and `netlify/functions/`: the server (`/api/*`). It runs on Cloudflare; "netlify" is only the folder's old name.
- `supabase/`: the database. `schema.sql` contains a copy of every other `.sql` file: change both.
- `ios/`, `android/`: the native shells and plugins.

## Traps
- A new file in `data/` that is not a track must be added to every NON_TRACK list (validate names the tools that miss it).
- Every localStorage key goes in the `K` table in `js/app.js`.
- A new `js/` file needed at start goes in `index.html` (in the list after `js/app.js`, unless Home needs it) and in `sw.js` SHELL.
- A sideways scroller never sits inside a pressable card (iPhone will not scroll it). Plain buttons fade when pressed; they do not shrink.
- Changing anything the hub renders: run `tools/hub_snapshot.js` before and after (instructions in its header).
- Preview looks old? Unregister the service worker and clear caches. The preview server is "trackside", localhost:8080.
- The garage's score rule exists twice, `grScore()` in `js/garage.js` and `_gr_score()` in `supabase/garage.sql`: change both.
- Podium scoring exists twice, `gameScore()` in `js/app.js` and SQL in `supabase/schema.sql`: change both. Never delete a `games` row; people's picks go with it.
- Never raise a track's `rev` casually: it wipes people's own badge edits.
- The lock screen card's rule exists twice, `liveActivitySync` in `js/app.js` and `liveState` in `supabase/functions/push/index.ts`: change both. So does the rule for a session inside two overlapping events (`eventOfSession` in `js/app.js`, `homeOf` in `tools/due_updates.js`), and the one that joins a 24 hour race split at midnight (`joinHalves` / `trackPlan`).
- Running a Gradle build inside this iCloud-synced folder can fail with "Duplicate resources": see `docs/native-apps.md`.

## Docs: open the one that matches the task
| Task | Doc |
|---|---|
| Home, Race Day hub, recaps, Watch screen, styles, wide screens | `docs/app-ui.md` |
| Readers, routines, results, Pick your podium, sprint weekends, news | `docs/automation-and-games.md` |
| Adding a series | `docs/new-series-checklist.md` |
| Building or fixing a track map, badges, crossings, lap records | `docs/new-tracks-and-lap-records.md` |
| What was done for one series or one track, and what is still open | `docs/series-and-track-notes.md` (search it by name) |
| Race Log, share cards, season cards, videos, photo check-in | `docs/race-log.md` |
| Your garage, the fantasy game (hidden beta) | `docs/garage-design.md` |
| Stamps and badges | `docs/passport-stamps.md` |
| Photographer tab, spot photos, walking | `docs/photo-and-walking.md` |
| Accounts, friends, leagues, push, rain alerts, weather, subscription | `docs/accounts-and-push.md`, `docs/leagues-design.md` |
| Deploys, caching, speed, server functions, the browser gate | `docs/hosting-and-performance.md` |
| iPhone and Android builds, lock screen card, rating prompt | `docs/native-apps.md` |
| Uploading: iPhone / Android release | `docs/testflight.md` / `docs/android-release.md` |
| Store text and screenshots | `docs/store-listing.md` |
| The owner's task list: where it is, fields, rules | `docs/task-list.md` |
| Usage counts, stats page, feedback emails | `docs/usage-counts.md`, `docs/owner-setup.md` |
| Broadcast rights research (US, 2026) | `docs/where-to-watch-research.md` |
