# Your garage: design and build plan (Dec 23 2026; step 1 built; hidden beta in the app since Dec 24 2026)

A season-long fantasy game: eight drivers from any series, one garage per person, used in every league and in public (owner, again Dec 28 2026). The owner approved the screens and one garage per person on Dec 23 2026. Rules marked (proposed) are ours and still need his yes.

**Names on screen (owner, Dec 29 2026):** "Your garage" is the eight drivers for 2027, the same for everybody. "Season garage" is not used on screen; in this file and in the code the season garage is Your garage. The seven for the race are called "Rolex 24", its score page "Rolex 24 matchup".

# How it opens (owner, Dec 29 2026)
| When | What |
|---|---|
| Jan 21 2027, if he says go | The Garage tab is there for everyone. Your garage (eight for the season) and the Rolex 24 (seven) stand side by side on the first screen; either can be built first |
| Jan 30-31 | The Rolex 24 garage gives the first public points: the best five of the seven count, so 500 at most, like a matchup. Only on the public table, never in a league |
| February | The season garage can be changed freely, any number of times |
| Mar 1 | Season garages lock, the six swaps start counting, matchup 1 starts, leagues start with everybody at zero |

- If the 2027 prices are not good enough by Jan 21, the Rolex 24 garage opens alone and season picking follows right after the race.
- Season picking opens with the drivers whose 2027 seat is confirmed; the others are added as they are announced. A price does not change once it is shown.
- The public table is points per matchup played, so missing the Rolex 24 puts nobody behind.

# Rolex 24 garage (built Dec 26 2026, hidden)
One race before the season (owner, Dec 26 2026): it opens before the Rolex 24 of Jan 30-31 2027 if it is right; for the season garage see How it opens.

**Rules**
- $100, seven drivers from the entry list, **one per car** (owner). Any driver entered, whatever the home series. No starters, no swaps, no season.
- A crew shares its result, so a crew shares its price: otherwise the cheapest teammate would always be the right pick.
- Score of a driver: the share of the class beaten, as in the season (win 100, last 0); at most 700. Not in the finishing order: 0.
- Changed freely until the green flag (Jan 30, 13:40 in Daytona, 18:40 UTC). A driver who leaves the entry list before that is replaced for nothing; the app asks for it. If nobody acts he scores 0. The server decides the lock and hides everybody's seven until then.
- A league of two is a match, and after the race the garage page is that match: both scores and the drivers, best against best. The league's name above the score opens the league. With three or more garages one race ranks everybody, and a tap on a name puts two garages side by side. The average garage (300 random legal ones) is the opponent only when there is no match.

**Parts**
- `js/rolex.js`: screens. Building screen and leagues are those of `js/garage.js`; `ga.ev` says which garage is on screen.
- `data/rolex-garage.json`: field, prices, lock, finishing order. Made by `tools/garage_rolex.py` (commands in its header).
- Last block of `supabase/garage.sql`: `garage_events`, `garage_event_picks`, `event_*`. `tools/sync_games.mjs` copies the file into it. The app works the scores out from the file.
- Testers get it first in the Garage tab, now with the 2026 race to replay (its prices know the result: testing only). "The 2026 replay" and "Pick your podium" are lines under More; `playFrom()` opens the podium page from anywhere.
- `race-weekend.yml` (every 5 minutes on race weekends) and `garage-results.yml` (every 3 hours) run `--auto`: it follows entry list changes before the race and scores after it, once `--entries` has been run by hand the first time.
- The garage loads the account itself when it opens (`gaRender`) and syncs once per account (`ga.synced`). Until Dec 26 2026 it relied on the Account page: a signed-in player's seven stayed on the phone and Play friends loaded forever.
- Checked by `tools/test_garage.mjs` and `garage_rolex.py --test`. The SQL was checked on the real database inside a transaction that was undone.

**Scores after the finish** (built Dec 26 2026, rehearsed with the 2026 result, not yet on a real race)
- The Results routine writes the race into `data/results.js` anyway; `--auto` reads the places from there, "#NN" by class, first to last without a gap. Reports often give only the first places of a class (2026: two or three), so a car scores as soon as its place is published, counted against the class's entry list, and the others say "place not reported yet". Shown as provisional, without the average garage.
- While that entry is not complete, `tools/due_updates.js` asks for the race once more as an "unofficial" item (36 hours): places two reports agree on, into `data/unofficial.json`. The deeper source per class counts.
- The points sheet fills in every place and makes it official; nothing provisional replaces it afterwards.
- A car number that is not on the entry list stops that class there. A sheet that does not fit leaves the file as it was and adds one line to `ALERTS.md`.

**Notifications** (owner, Dec 27 2026: these two only)
- `_garage_push_targets()` in `supabase/garage.sql`, called by `league_push_targets()`, so the `league-results` timer and the `push` function send them unchanged. Members of a league with someone else in it, once per lock time (`garage_push_sent`), same off switch as the league results.
- Reminder: from 3 hours before the lock, only to someone without seven drivers who are in the race. Result: once the order is official, never provisional, only to someone with a garage. The timer rests from 03:00 to 12:00 UTC.
- A practice round sends them too. The score rule is in that SQL as well as in `grScore()`: change both. A tap opens the garage, or the match for a result (`lgFromPush`).

**Review before the opening** (Dec 31 2026, two fresh reviewers; each finding checked by running it)
- At the lock a draft that was never complete is no garage, and a garage that lost a driver goes back to its seven (he scores 0). Seven that never reached the account say so.
- The account is asked again at the lock, for another race, after a new sign-in, and 30 seconds after no answer. A league's copy from before the lock is asked again and names no winner ("Loading your league's scores").
- Two drivers whom a new entry list puts in one car: the app takes the second out and asks for a replacement, and the reminder goes to whoever has not opened the app. If nobody acts both score (owner, Dec 31 2026: nobody is punished for a team's change).
- A car whose whole crew is TBA stays out of the field until somebody is named. No error in `garage_rolex.py --auto` stops the race weekend job; it becomes a line in `ALERTS.md`.
- `test_garage.mjs` fails when `LOCK` and the start in `data/daytona.js` differ.
- The result notification timed out at 1,000 league players; rewritten (same texts) it takes under 4 seconds, 300 people a call, the next ones 10 minutes later. `event_public()` takes half a second with 10,000 garages.
- `data/rolex-garage.json` and the 2027 drivers are kept for offline use; the first is read fresh when the signal answers within 4 seconds.
- Known and left: a driver who changes car takes the new car's price, which the phone learns only when he is picked again, so the server can refuse a save as over $100.

**Until the race**
1. A rehearsal of the clock lock with the owner and his friend: done Sat Dec 26 2026; a second round Sun Dec 27 2026 (both garages cleared on Dec 29 at the owner's word); a third is set for Sat Jan 2 2027, 20:00 in Daytona (Jan 3 01:00 UTC), with the 2026 race, so scores and the Everyone table show at the lock. Another try: `python3 tools/garage_rolex.py --replay --lock <UTC time>`, push; a later time opens saved garages again. Back to the plain replay: the same without `--lock`.
2. When the IMSA entry list is in `data/entries.js`: `python3 tools/garage_rolex.py --entries`, read the prices with the owner, push. That ends the replay.
3. **Jan 21: go or no-go, the owner decides.** Go: `RX_OPEN = true` and `SN_OPEN = true` in `js/rolex.js`, and `event_open` = '1' and `season_open` = '1' in `private.config` (leagues are already open to everybody), within minutes of each other, app first. `data/rolex-garage.json` must be `rolex-2027` by then. Podium's two notifications stop with the same switches (section Pick your podium); what still says Podium is listed there. Not in the ads before that.
4. After the finish nothing by hand: see "Scores after the finish".
5. After the race week the tab stays Garage (Podium does not come back), with the season garage.

# Beta, hidden (built Dec 24 2026)
- `js/garage.js` with the approved screens: build, garage home, starters, results, swap; day, night, wide. Seen only with the developer tools on (tester accounts) AND "Garage beta" on in Settings, About, Developer (`gaOn()`, `K.garageBeta`); then the Podium tab becomes Garage. Everyone else keeps Podium and the data file is never loaded. The repo and the site's files are public, so hidden means not shown in the app, not secret.
- It replays four real matchups, Sep 14 to Nov 8 2026: `data/garage-beta.json`, written by `tools/garage_beta.py` from `tools/garage/2026.json` and the draft prices in `tools/garage/prices-draft.json`. Those prices already know the 2026 results: testing only.
- The opponent is "the average garage": 300 random legal garages of $90 to $100, each starting its five best drivers.
- Garage, starters and scores stay on the phone (`K.garage`) until the person taps "Play friends", "Play online with these eight". Then the garage lives in the account (`on` in `K.garage`): the replay starts again at matchup 1, every change goes to the server first and only then to the phone, and without a signal it says it was not saved.
- Play friends: leagues are the Pick your podium leagues (same create, code and invite). Two places (owner, Dec 27 2026: the first version was busy): the garage and the league. The garage opens on a first screen (`gaHome`, `rxHome`: where things stand, the leagues, More) with two buttons, Matchup and Your garage. Each opens a page of its own with the round back button at the top, and nothing of the one is on the other (owner, Dec 27 2026: buttons on top of the team and the match looked like two screens melted together). Matchup (`gaGamePage`, `rxGame`): who I face, starters, running the races, then the score. Your garage (`gaTeam`, `rxTeam`): all seven and changing them. `GA_UP` says where back leads; a tap on the Garage tab is always the first screen; the league is the matchup's matches, mine first, then the standings. Any other match opens from the league (`gaMatchPage`, `rxMatch`; `ga.vs` holds the two names). Say each fact once: the title gives the result, so no sentence or button repeats it. No progress chart (he did not like it). Swaps, leagues and the rest are rows under the match; what is rarely needed sits under More. `garage_league` sends every match as `games`. A player sees somebody's starters and scores only for matchups both have run; the table counts only matchups the viewer has run. Alone or odd one out: the average garage. An invite link opens the league in the garage for someone who has the garage on (after building seven drivers and going online, if that is still to do), and on the Leaders tab for everybody else.
- Choosing a driver (building and swapping) has a search by name. It looks in every series and ignores accents; a driver who does not fit is shown with the reason. While building, each driver shows how many races he has in the first matchup, in any series, and a full garage says how many of the eight race in it (Dec 26 2026).
- There is no lock by race start in a replay: a matchup locks when its player runs it.
- To let someone in: `league_testers` (how: top of `supabase/leagues.sql`), then developer tools, then the garage switch on their phone.
- Rules and data are checked by `tools/test_garage.mjs`.

# Rules
- **Garage:** eight drivers for $120, at most two from one home series (eight: owner, Dec 28 2026, it was seven; $120: owner, Dec 31 2026, after building one at $100, the sum that was set for seven). The Rolex 24 garage stays at $100. The app has both sums in `GR.money` and `GR.evMoney`, the server in `_garage_check()` and `event_save()` (`supabase/garage.sql`): change both. The 2026 replay has $120 too, against an average garage of $90 to $100, so it is a little easier than it was. On the 2026 races random legal garages of seven could start five in 50% of the matchups, eight in 60%, nine in 69%; leaving out drivers who rarely race, seven 56%, eight 65%. The Rolex 24 garage stays at seven: `GR.size`, `GR.evSize`. A garage from the time of seven goes back to building with its drivers and starts the replay over (`gaGrow`, `garage_save`). All eight places must be filled before the garage can play (owner, Dec 23 2026), so nobody leaves places empty to afford dearer drivers. A part-filled garage is kept as a draft on the phone and scores nothing. A swap is always one out, one in. Two people may own the same driver.
- **Same car (owner, Dec 31 2026):** in endurance racing a garage picks one driver per car. Drivers who come together after the season has started, for one race or for good, may both be kept, started and scored. The Rolex 24 garage goes by car number. The season garage goes by `crews` in `data/garage-2027.json` (40 IMSA and 17 WEC cars, from the two entry lists of Dec 2026; sources in `tools/garage/seats-2027.json`), full-season drivers only; a crew nobody has published blocks nobody. Checked in `grWhyNot()` and `season_save()`, never in `_garage_check()`. Before Mar 1 a saved garage with two from one car keeps counting, and the app asks for a replacement. New crews: into the seats file, then `--add`. A swap cannot bring in a co-driver of somebody already in the garage either (owner, Dec 31 2026): to build with the swaps (step 5), in the app and on the server, looking only at the driver who comes in, so two who came together later never block another swap.
- **Matchup:** two weeks, Monday to Sunday. Five starters, three benched; only the five score (owner, Dec 27 2026; it was four); a start is one driver in one race he is entered in. A driver starts once per matchup.
- **Score of a start:** the share of the class beaten, `100 * (cars - position) / (cars - 1)`, rounded. Win 100, last 0, in every series. A driver scores in whatever series or car the start names.
- **What counts:** Formula 1, MotoGP, NASCAR Cup, IndyCar, IMSA (all four classes), WEC (both), GT World Challenge Europe Pro Cup. A class needs eight cars. Amateur cups and GT World Challenge America stay out: small or weak fields pay easy wins.
- **Lock:** a start locks when its own race starts and is hidden from everybody else until then. The server decides, never the phone.
- **Starters are never set for anybody** (owner, Dec 28 2026: people should come back and use the app). Whoever forgets scores nothing in that matchup. Instead one reminder per matchup, before the first race one of their drivers is in, only to those who have not set their starters, with the same off switch as the league results. To build with the lock by race start (step 5), in time for Mar 1.
- **Swaps: six per season** (agreed by the owner to start with; the number can move after the February test); they count from Mar 1, before that changes are free. A swap drops a driver and signs any other who fits the budget and shares no car with the drivers who stay. It is not a trade between people: two people may own the same driver. Two per matchup, the first idea, was tested on the 2027 calendar: good garages gained 17% (222 to 259 a matchup), used 23 swaps, and the first garage hardly mattered. With six a season a badly picked garage recovers (177 to 206) and a good one stays ahead (222).
- **Prices** are fixed for the season; a swap uses the money left, counted at the price paid.
- **League:** the most points over the season wins it; the win-loss record breaks a tie and stands under the name (owner, Dec 28 2026: a quiet matchup or a lost one must not end anybody's chances). Each matchup still pairs members in a rotation. Tested on 4,000 simulated seasons of the 2026 races, league of six: the strongest garage wins 49% on points, 36% on the record; the lead changes as often either way; a 25 point bonus for a won matchup changed nothing, so there is none. With an odd number, the person left over plays the league's average.
- **Public:** a table for the matchup and the season (points per matchup played, so a late start is no handicap), and one rival with a similar record. Below 30 active garages the rival is "the average garage".
- **Edge cases (proposed):** entered but did not start scores 0; a cancelled race can be replaced until the matchup's last race starts, otherwise it scores 50; a matchup closes Wednesday 16:00 UTC and later corrections do not change it.
- No cash prizes. The page strangers see holds display name, picture, starters after lock, and scores. `show_global` off keeps a person out of the public side.

# Pick your podium
- The Podium tab becomes **Garage** with a garage icon (owner, Dec 23 2026).
- Podium stays as a quick call on the Race Day hub only, for that weekend's series: no tab, no place on the Leaders page and no league table (owner agreed, Dec 23 2026). It works without an account and its data already runs by itself. Past picks and `games` rows stay.
- Few people played it in December 2026, a month with few races (numbers: owner stats, not here, the repo is public). Look again on Jul 1 2027 and remove it if it is still quiet.
- **Game notifications are only about the garage** once it replaces Podium for everyone (owner, Dec 28 2026): on that day the Thursday pick reminder (`pick-reminders`, `pick_reminder_targets`, the "Lock in your picks" switch) and the Podium league result (`league_push_targets`) stop, for everybody. The "Lock in your picks" switch goes away; the garage's own follow the league results switch. "That day" is the first day any garage is open to everyone, so the Rolex 24 garage's go (Jan 21) if it is a go; not before. Notifications that are not about a game (race reminders, sessions, rain, friends) stay as they are. Until that day Podium keeps its two. Built Dec 31 2026: `RX_OPEN` stops the phone's own Thursday reminder and hides its switch (`podiumQuiet` in `js/app.js`); `event_open` stops the two the server sends (`pick_reminder_targets`, and the first part of `league_push_targets`; the garage's own go through the same function, so never remove it or its timer). A reminder already waiting on a phone goes at that phone's next start.
- **The garage takes Podium's other places too** (owner, Dec 31 2026; he sees the screens before they go live). One question decides it everywhere, `garageHere()` in `js/app.js`: testers have them as soon as they turn the garage on, everybody with `RX_OPEN`. The Leaders tab is `rxBoard` (`js/rolex.js`): Everyone (my place, the first ten, a tap compares two garages) and Leagues; before the race it says when garages lock. Also the two welcome screens, the Garage row in Account, the sign-in and friend invite texts and the Settings heading. Pick your podium under More has a back button to the garage, and a swipe back does the same. Podium's own leaderboard code stays for phones without the garage.
- The welcome page on the web has no switch: its new section is a draft outside this repo and is published on opening day.
- Nobody sees the change until the garage opens to everyone: testers get the Garage tab, all others keep Podium.

# Data the server needs
| Series | Finishing order with driver names | State |
|---|---|---|
| Formula 1, NASCAR, MotoGP, IndyCar | the services our readers already use | full orders fetched for 2025 and 2026 |
| WEC | fiawec.com race summary plus that race's entry list for the crews | works; a race whose list is gone falls back on the season's car page |
| GT World Challenge Europe | series site, names in the results | works |
| IMSA | race points in the championship sheet NBC Sports links after each race; points give the class position | the job finds it from nbcsports.com/imsa-on-nbc-sports (10 seconds between pages, as the site asks); the sheet says provisional and holds the whole season |

Never read IMSA/Alkamel timing, imsa.com (blocks tools), DriverDB (terms forbid bulk use) or racing-reference (blocks tools).

A driver has one id across series (`laurin-heinrich`) with an alias list: 899 names were matched for the draft and 25 needed an alias.

# Server (Supabase, `supabase/garage.sql`, copied into `schema.sql`)
**Built and live since Dec 24 2026 for the replay (season `replay-2026`):** that file is the truth. Still to come with the 2027 season: start times and the lock by race start, entries before a race is run, the sync job, `garage_public`, matchups that close by themselves, the league's own average. The list below is the plan for all of it.
- `garage_drivers` (id, name, home series, price, season), `garage_races` (id, series, class, track, start time, matchup), `garage_entries` (race, driver), `garage_results` (race, driver, position, cars, score): written only by the sync job.
- `garages` (user, season, swaps used), `garage_slots` (user, driver, price paid, from and to matchup), `garage_starts` (user, matchup, driver, race; primary key user, matchup, driver).
- `league_matchups` (league, matchup, a, b, score a, score b, closed). A null `b` is the league average.
- Row security on, no direct writes. Functions: `garage_view`, `garage_save` (first garage), `garage_swap`, `garage_starters`, `garage_league`, `garage_public`. Each checks eight drivers, budget, two per series, five starts, lock time and swaps on the server.
- Blocking and account deletion must cover the new tables (`blocks.sql`, cascade).
- Everything sits behind `garage_open` in `private.config` plus `league_testers`, as leagues did.

# App
- `js/garage.js` (new: `index.html`, `sw.js` SHELL, validate's list): the drawn screens: garage, starters, matchup, league, everyone, building a garage (empty and part filled), swapping a driver, a finished matchup. On a small phone the lists scroll under a fixed button bar. While building, a driver who would leave less than the cheapest price for each open place is greyed out with the reason, and so is a third one from the same series.
- A garage can be built without an account and is kept on the phone; competing needs a display name.
- Drivers and prices come from the server and are cached on the phone. Poor signal: the last view shows, and a starter that did not save says so.

# Build order
Each step is finished only when its check passes.

1. **Results feed** (built Dec 23 2026). `tools/garage_results.py` writes `tools/garage/<year>.json` in its own GitHub job, `garage-results.yml`. A race is read again for 10 days, then left alone. A race with no order after 3 days gets one line in `ALERTS.md`.
   Checked: 165 class races of 2026 rebuilt. Six series agree with the draft data in all 3,455 places; WEC in 272 of 288, the other 16 being crews that changed during the season, where the race's own entry list is right.
   Open: INDYCAR gives both Milwaukee races the same date; eight 2026 IMSA races have no date, because the app no longer holds those events.
2. **Drivers and 2027 prices** (built Dec 29 2026; the owner read the top 50 the same day and said the prices look right, so they are fixed). `tools/garage/seats-2027.json` holds the confirmed seats and their sources, `tools/garage_prices.py` turns them into `data/garage-2027.json` (commands and recipe in its header), `tools/garage/form.json` is every start of 2025 and 2026.
   - 248 drivers: Formula 1 22, MotoGP 22, IndyCar 25, NASCAR 36 (complete grids), IMSA 78, WEC 65. Only drivers with a full-season seat: somebody in the long races alone would sit on the bench most of the year.
   - Not in yet, because their team has not named them: all of GT World Europe, Ferrari's other Hypercar drivers, about half of LMGT3, a few IMSA cars (`waiting` in the seats file). Add them there, then `--add`: shown prices stay.
   - Tested on 2025 and 2026: a driver's new team predicts him better than his old one (average miss for drivers who moved 14 points, not 17). Newcomers start halfway between their team and 30; that rests on seven rookies only.
   - Two full seats: last year's home series stays.
   - Budget test at $120 (Dec 31 2026, a shorter search than `--budget`): anybody 306 points a matchup, only stars and cheap drivers 309, nobody under $8 292, nobody over $20 281. At $115: 298, 298, 284 and 276. At $100: six ways of spending it end between 259 and 277 points a matchup. Three stars and five cheap drivers is the best by a little, seldom more than 7%.
   - Before Jan 21: search for new seats once more, and read the IMSA entry list again.
3. **Season picking** (built Dec 29 2026, hidden; waits on the owner's phone). The first door on the first screen, "Your garage": eight drivers for 2027, saved and changed as often as wanted until Mar 1 2027, 10:00 UTC (the end of Feb 28 everywhere in the US).
   - `js/rolex.js` with `ga.sn` on: the Rolex garage's screens with the season's rules and texts, kept on the phone in `K.season`, in the account through `season_view` and `season_save`. `ga.ev` stays true in this mode; `gaMode(true, true)` opens it, Back leads to the first screen. That screen opens without any garage; only the Rolex 24 pages lead to building the seven.
   - A garage emptied in the account is emptied on the phone too (`rxSync`, `gaTake`), unless the phone holds a change that never got through.
   - Server: last block of `supabase/garage.sql`. The eight are in `garages` and `garage_slots` under season `2027`, where step 5 finds them. `tools/sync_games.mjs` hands `data/garage-2027.json` to `_season_load()`, which never changes a price or home series it already has.
   - A driver who loses his seat: out of `seats-2027.json`, then `--add` marks him gone; the app takes him out and asks for a replacement. Somebody who does not open the app still has him on Mar 1 (step 5 has to deal with that).
   - The 2026 replay with matchups is under More, "The 2026 replay", testers only.
   - Open to all: `SN_OPEN = true` in `js/rolex.js` and `season_open` = '1' in `private.config`, together with or after the Rolex 24 garage.
   Checked: `tools/test_garage.mjs`; the server's rules on the real database in a transaction that was undone; the preview, day and night, 375 and 320 px. On the owner's phone (Dec 31 2026): the $120 shows and his eight drivers are still there.
4. **Public table** (built Dec 29 2026, hidden). The row "Everyone" on the Rolex 24 garage's first screen, once the race is locked and has an order: everybody signed in with a public account (`show_global`), by the best five of their seven, 500 at most. A tap on a name compares the two garages, best five against best five, and leads to that player's passport, where they can be reported or blocked.
   - Server: `event_public()` in `supabase/garage.sql` ranks it and sends the first 100 and the 40 places either side of mine. The table opens with my own row in the middle of the screen, or at the top when I am near it (owner, Dec 29 2026: there may be many accounts), with 20 places either side, "See the top" and "Show more" (`rxAround`, `rxMid`). The season's public table must do the same. A friends-only account sees itself, nobody else sees it; blocked people never see each other. Equal points share a place. The score rule is `_gr_score()`, shared with the result notification.
   - App: `rxPublic` and `rxAllRow` in `js/rolex.js`; the table is the league `all`, so a comparison is an ordinary match. A garage kept only on the phone is not in it.
   - While the result is provisional the table counts the places known so far. The server has the order when "Sync games" has run, a few minutes after the app's file.
   - Opens to all with the Rolex 24 garage (`RX_OPEN`, `event_open`); no switch of its own. The season's points per matchup join it in step 5.
   Checked: the server's rules on the real database in a transaction that was undone, `tools/test_garage.mjs`, the preview. Open: the owner's phone, and the real race once its order is official.
5. **Server for the season** (February). Start times and the lock by race start, entries, the job that writes them, matchups that close by themselves, the lock of Mar 1 and the swaps from then on, the starters reminder (Rules).
   Check: a garage of seven refused, budget, two per series, a late start refused, hidden before lock, rotation with odd and even members, a cancelled race, ties, blocked people.
6. **Screens** (February). Day and night, 320 px and landscape. Check: preview and simulator, then the owner's phone.
7. **Test on real February races** by the owner and his friend, in a league nobody else sees; their points are thrown away before Mar 1.
   Check: a race locks at its start and a matchup closes by itself with no hand correction. If it does not, Mar 1 moves and everybody is told in the app.
8. **Leagues and matchups open to everyone** (Mar 1). One push when a matchup closes, one reminder before the first lock.
9. **The public rival** (when two matchups have run cleanly); the average garage as rival below 30 garages.

A step that fails its check moves the dates; the season can start later than Mar 1, because the public table uses points per matchup.

# What needs the owner
- A yes on the (proposed) rules above.
- Go or no-go on Jan 21. (The prices: read and agreed Dec 29 2026.)
- Trying the screens on his phone (steps 3 and 6) and playing the February test with his friend (step 7).
- A garage drawing only if he wants his own artwork; the tab icon is a simple geometric one.
- No store build and no new cost expected.

# Risks
- **IMSA sheet:** one publisher's link. If it is missing by Wednesday, the job writes to `ALERTS.md` and the matchup waits up to a week.
- **Few accounts** so far. Leagues of friends must carry the game at first; the public table opens with the Rolex 24 and may look empty at first.
- **Sports cars are hard to predict**, so their prices will be wrong more often. That is part of the game, not a bug.
