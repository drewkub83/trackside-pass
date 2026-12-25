# Adding a new series: checklist

Work through every box in order. A box is done when it is checked, or marked "does not apply" with the reason. Tell the owner which ones are left. The PDF copy lives on the owner's Desktop (`Trackside-Pass-new-series-checklist.pdf`).

## 1. Decide and research first (nothing is written until a published source says so)
- [ ] Main series or support series? Main = its own weekends (`CHAMPS` without `viaSupport`); support = rides along (`viaSupport:true`, `parent`, `optIn:true` so it is off until a fan follows it).
- [ ] Series' own site, calendar, results and standings pages found. Cross-check numbers across two sources; never Wikipedia for standings (lap records are the one exception). Never IMSA/Alkamel, Porsche or other live-timing data. _(Accuracy rule in CLAUDE.md)_
- [ ] Does the series have its own automatic data (JSON feed, results API)? That decides whether it gets a reader script (step 5) or the hourly Results routine writes its results.
- [ ] Free on YouTube? Note the channel (UC id, 24 characters) and how the series names its videos (live titles, highlights titles). Paid or login-only streams (Kayo, Peacock, F1 TV) never count.
- [ ] Do its sessions share a word with another series (the 'NASCAR Classic' mistake: HSR sessions made the NASCAR guide attach)? Rename before it ships.

## 2. Data files (all in `data/`)
- [ ] `data/champs.js`: one CHAMPS entry: id, cat, region, name, tile, full, `match` (regex on the event's series text), `guide`, `viaSupport` / `parent` / `optIn` if support, `stops` (venues with no map yet, with real dates). _(champs.js header explains each field)_
- [ ] `js/hometile.js`: a row in `TILE_COLORS` (deep, main, light, edge) for a main series, or its parent in `TILE_PARENT` for a support series.
- [ ] `data/series.js`: the series guide: id, name, tag, blurb, cars, fine print, `match`, `timing` URL, `rq` (title filter for recap videos), `rc` (recap channel) and `yt` (live channel), `autoResults`, `noWatch` for guide-only series, `gameManual:true` if Pick your podium entries are written by hand, `noEmbed` if the channel forbids other sites. _(Fields explained at the top of series.js)_
- [ ] Events in each track's `data/<track>.js`: the event's series name, `support` list, `t` (days) and `d` (first day). A second series at a weekend is added to that event's `support`.
- [ ] `sessions` on every event: practice, qualifying and races, named '<Session> - <Series>' so the name matches the series' `match`; a practice name contains 'Practice', a qualifying name 'Qualifying'. Fan events carry `fan:true`. _(Full schedule rule in CLAUDE.md)_
- [ ] `streams` on an event for a one-weekend support series that streams free (`m` regex on the session name, `ch` channel, `name`, optional `q` title filter).
- [ ] `data/standings.js`, `data/results.js` (+ `HEADLINES` rows for main series), `data/watch.js` (What to watch), `data/entries.js` (Pick your podium): empty at first; the readers and routines fill them. Check each shape against the file's header comment.
- [ ] A NEW file under `data/`? Add it to every NON_TRACK list (`node tools/validate.js` names each tool that misses it).

## 3. Tracks and maps (only for venues the app does not have)
- [ ] Circuit built with the track builder (`tools/track-data/`); crossings checked (`find_cross.py`), walking grid built (`build_route.py`), elevation if there is relief, lap record added. _(docs/new-tracks-and-lap-records.md)_
- [ ] Map covers every screen shape: `python3 tools/track-data/extend_cover.py <id>`; track and road widths set so the line is about 6.5 px and a main road about 5.5 px at the opening zoom (`tw` and `lw`). _(Nov 29 2026 map pass)_
- [ ] Venues without a map yet stay in `stops` as 'Map coming soon' with real dates; they disappear on their own once the track exists.

## 4. Automation (what runs by itself)
- [ ] If the series has data of its own: one `tools/<series>_update.py` (calendar, sessions, results, standings) plus one line in `tools/auto_update.py` (runs every few minutes Thu-Mon from `race-weekend.yml`). Add it to `netlify/functions/session.mjs` too and set `sess` in `data/series.js`, so the hub shows unofficial results and qualifying at once.
- [ ] `<series>_game.py` for Pick your podium ONLY after a backtest; otherwise `gameManual:true` and entries by hand.
- [ ] No reader? It is covered by the cloud routines: What to watch dispatcher and Results (both started when something is due, `tools/start_routines.mjs`), Sunday standings refresh (its series list in the routine prompt), Schedule check (3 weeks out; also finds free streams). Check each routine's prompt names the series if it lists them. _(claude.ai/code/routines)_
- [ ] `tools/due_updates.js` / `due_schedules.js` list the new series correctly (run both; no crash, no false 'due' rows).
- [ ] Add a row to the "What runs by itself" table in CLAUDE.md for anything automatic that was added.

## 5. Pick your podium
- [ ] Entries in `data/entries.js` (one per race; `lockRace` regex when the lock is not the weekend's first race; a second entry per race for doubleheaders). `tools/sync_games.mjs` reads the same fields.
- [ ] Series with no entry list yet (GT Asia) is flagged `gameManual` and waits; note the date the entry list is expected.

## 6. Passport (stamps and badges)
- [ ] Series stamp: `PP_GLOBAL` entry, `PP_SERIES` ring (kind, art, colours, top and bottom text), a place in `PP_BADGE_GROUPS`. One check-in earns it (`s.series.has(id)`). _(js/passport.js)_
- [ ] Art: the owner sends an SVG; convert to `js/<name>.js` (`PP_X={vb,p}`), register in `PP_ART_FILES` and `PP_ART_GET`, send the picture, push after he picks. _(docs/passport-stamps.md)_
- [ ] Headline-series lists: `PP_HEAD` (Series Trifecta), `PP_IGTC_SERIES` / `PP_IGTC_NO_HEAD` if it is a GT World series, `NAME` map for the Trifecta labels.
- [ ] Regions or collections the new venues create (Down Under, Asia Run style): `PP_GLOBAL` + `PP_SERIES` (`kind:"sunart"`, `dots`) + `PP_LISTS` (n of m) + group.
- [ ] Load the page and check the console: validate.js does not run passport.js.

## 7. Home, hub and sharing
- [ ] Recap video: `rc` (else `yt`) channel and `rq` title filter; test `/api/recap?ch=<id>&since=<race day>&q=<rq>` against a past weekend.
- [ ] Live stream card: `yt` on the series (races and qualifying) or `streams` on the event; check `/api/ytlive?ch=<id>` answers and the live title matches `q`.
- [ ] (Skip while Pit Board is switched off) Pit Board colours: a `--wk` and a `.heroRecap[data-s]` `--rc` line in `css/styles.css` for the series (otherwise it falls back to grey).
- [ ] Series colour in `css/styles.css` (`--s-<id>`) and the series mark in `seriesMark()` (`js/passport.js`) if it needs its own.
- [ ] Race recap tiles and headlines: a main series gets both; check `HEADLINES` key format `<t>|<d>|<s>|<race>`.
- [ ] Landing page `welcome/index.html` mentions the new series if it is a headline one.

## 8. Verify before every push
- [ ] `node tools/validate.js` says ok (it also checks sessions are inside events, channels, regexes, cross-references).
- [ ] Preview at 375 px: Home tile and 'This week' card, series page, Settings 'Series I follow', the track's hub (sessions, What to watch, standings), the map, Passport stamp.
- [ ] `node tools/due_updates.js` and `node tools/due_schedules.js` run clean.
- [ ] The service worker: new `js` files in `sw.js` SHELL if the app needs them at start (lazy stamp art is not); unregister the service worker and clear caches when previewing.
- [ ] Commit (message ends with the Co-Authored-By line), pull --rebase (routines push too), push. Cloudflare builds in about a minute; close and reopen the app to pick it up.
- [ ] Add the notes to the matching file in `docs/` (CLAUDE.md only for a rule every session needs); leave `ALERTS.md` with no OPEN entries.

## Things that have bitten before
- [ ] A new file in `data/` crashed the hourly routine (every tool lists track files by scanning `data/`).
- [ ] A session name containing another series' word made that series' guide attach (HSR 'NASCAR Classic').
- [ ] Nine dots do not fit a stamp ring: keep progress dots to seven or fewer.
- [ ] Results rows for crew series show team and car as the winner; check how a new series reads on the recap tile.
- [ ] Old files stay in the browser cache: unregister the service worker and re-fetch with `cache:'reload'` when a preview looks unchanged.
