# Leagues: design (Dec 7 2026; core built Dec 8 2026 and opened to everyone Dec 15 2026: see "Leagues" in docs/accounts-and-push.md. Decided: 30 members, 5 leagues, private only, push on every scored race with an off switch, champion stamp marked with the year)

Goal: give people a reason to come back every race weekend, and solve the cold start (every social feature today needs a friend who already has the app). A **league** is a small private group (a group chat, a race club, a family) with its own Pick your podium table, a push when a race is scored, and picks revealed to each other when the race locks.

## What already exists (build on it, do not duplicate)
- `profiles` (display name, avatar), `friendships`, `invites` (one personal code per user), `friend_requests`, `notifications`, `push_tokens`.
- `picks` + the view `pick_scores` (per user, per weekend, per series: points, possible, `won_class`), `leaderboard(p_scope, p_year, p_series, p_game)` for `friends` and `global`.
- RLS `picks_friends`: a friend's picks are readable once `now() >= games.race_start`. **Reveal at lock already exists for friends**; leagues extend the same rule to league members.
- Push pipeline: `private.notify_push()` trigger plus the `push` edge function with cron-driven jobs (`picks`, `rain`, `live`). A scored-race job slots in as one more branch.
- App: `js/account.js` (`lb` leaderboard screen, `acctRender`), the bottom "Leaders" tab, `rcVersus` (you against friends).

## Rules (v1)
- **Private, invite only.** No public league list or search in v1 (nothing to moderate, nothing to scrape).
- A league has a name (3 to 24 chars, same character rules and `name_blocklist` check as display names), an owner, and a join code (8 characters, same generator as `invites.code`).
- Up to **30 members** per league, a person can be in up to **5** leagues, 3 new leagues a day per person.
- Joining does **not** make you friends. League members see each other's display name, avatar, points and (after lock) picks, and nothing else (no passport, no email, no location).
- Owner: rename, remove a member, reset the join code, delete the league. Anyone: leave. If the owner leaves, the longest-standing member becomes owner; an empty league is deleted.
- Needs an account (a display name). The join link asks you to sign in first and then joins you automatically.

## Data model (new, all in `supabase/schema.sql` and a paste-able `supabase/leagues.sql`, idempotent)
```
leagues(id uuid pk, name text, code text unique, owner uuid, created_at, series text null)   -- series: v2 filter, null = all
league_members(league_id, user_id, joined_at, primary key (league_id, user_id))
league_game_notified(league_id, game_key, sent_at, primary key (league_id, game_key))         -- one push per league per race
```
RLS: a member reads their leagues, their members and the board; nothing is written directly, only through functions (same pattern as `picks`, `race_tags`).
- `create_league(p_name)`, `join_league(p_code)`, `leave_league(p_league)`, `remove_member(p_league, p_user)`, `rename_league`, `reset_league_code`, `delete_league`, `my_leagues()` (id, name, members, my rank, my points this year).
- `league_board(p_league, p_year, p_game default null)`: same columns as `leaderboard()` (rank, name, points, possible, weekends, winners, is_me), computed from `pick_scores` over the members; `p_game` gives one weekend.
- `league_picks(p_league, p_game)`: each member's podium after `race_start` (RLS policy `picks_league`, same shape as `picks_friends` but through `league_members`).
- `league_last_race(p_league)`: the most recently scored weekend: order, points per member, who called the winner.

## App (v1)
- "Leaders" tab gets three segments: **Friends | Everyone | My leagues**.
- My leagues: a list (name, members, "you are 2nd, 4 behind Sam"), "Create a league", "Join with a code".
- League screen: standings with a **This weekend / Season** switch, "Last race" card (each member's podium picks revealed, who called the winner), members list, **Invite** (share sheet text: "Join my Trackside Pass league <name>: https://tracksidepass.com/join/<CODE>" plus the code), owner menu (rename, remove, reset code, delete), Leave.
- Join link `https://tracksidepass.com/join/<CODE>`: served by the Worker as the app with the code in the URL; the app keeps the code in localStorage, asks the person to sign in or make a name, calls `join_league`, and opens the league. The `/welcome` page explains it for people without the app. Phone apps: until universal links exist (see v3) the invite text also carries the code to paste into "Join with a code".
- Cache/offline: the list and the last standings are kept on the phone like other account screens; every call fails quietly when offline.

## Push and nudges (v2)
- **Race scored** (the hook): a `leagues` job in the `push` function (cron every 10 minutes Fri to Mon, only while an unnotified scored game exists) sends each member one notification per scored game: "Daytona is scored. You are 2nd in <League>, 4 points behind Sam." One push per person per game even if they share several leagues (pick the league where the rank changed most, otherwise the first). Reuses `push_tokens`, honors the same opt-out as other pushes, never sends overnight local time.
- **Picks lock soon** (peer pressure, opt-in): "3 of 8 in <League> have picked. Picks lock in 2 hours." Only to members who have not picked.
- "Sam joined <League>" to the owner (the existing `notifications` table type `league_joined`).

## Later (owner asked to keep on the list, Dec 8 2026)
- **Weekly head-to-head inside a league:** each race weekend pair members off (rotating schedule), the higher score wins the matchup, and the league keeps a win-loss record next to the points table.

## v3
- Universal links and app links so the invite opens the phone app (needs `apple-app-site-association`, an Android assetlinks file and a native build).
- Series-filtered leagues (an IMSA-only league), league season recap in the year recap, and a **league champion stamp** (one of the owner's stamp-art items) awarded at year end to the winner of any league with 3+ members (this is also the "finish first among friends" stamp idea).
- Reactions on a pick or result; a weekly league head-to-head.

## Abuse and privacy
- Names go through the same blocklist; a league name or member can be reported through the existing `reports` path (add a `league` kind). The owner can remove anyone; removed people are not told why.
- No email, no location and no passport data is shared through a league. `privacy.html` must say: league membership, name and picks are visible to other members.
- Rate limits live in the functions (as `request_friend` does), not the app.

## Decisions for the owner
1. League size cap (30 proposed) and leagues per person (5 proposed).
2. Private-only for v1 (proposed) or allow a public "browse leagues" list later.
3. Push on every scored race (proposed, with an off switch in Settings) or only when the rank changes.
4. Whether the champion stamp comes in v2 (needs the owner's art).

## Build order
1. SQL (tables, RLS, functions, `picks_league`) and its tests against a stand-in server in the preview, as race tags were done. The owner runs `supabase/leagues.sql` once.
2. `js/leagues.js` (new, in `sw.js` SHELL and the validate syntax list): list, create, join, standings, last race, invite, owner menu; Leaders-tab segments; join link handling in `worker/index.js` and `js/app.js`.
3. Scored-race push (edge function branch plus a cron job).
4. Check on two real accounts (owner plus a friend) before telling anyone.
