# Adding circuits (quick way and full), lap-record rules and tools

# Rules
**A new track is finished when all of these hold**
1. The lap length is close to the official one and it is the layout the series races. Separate layouts are separate track ids.
2. `python3 tools/track-data/extend_cover.py <id>` has run (sets `cov`, the ground the map covers).
3. `tw = 6.5/s` and `lw = 5.5/(7*s)`, `s` being screen pixels per map unit with the circuit fitted on a 375x812 phone.
4. Crossings: walking routes cross the circuit only at `cross` badges, each within 60 m of the circuit path. Find real ones with `find_cross.py`, add with `add_cross.py --write`, never `access=private`.
5. Every badge is reachable: `walkMetresTo()` from a gate, restroom, food and parking badge reaches at least 98%.
6. Elevation is baked in only where there is relief.
7. The start line (`sf`, `sfArrow`) sits on the painted line, not on the end of the OpenStreetMap piece, and `pit` is the whole pit lane. Lay both over a satellite picture to check.
8. A grandstand badge sits on the stand: the centre of a curved stand's outline can fall on the track.
9. No "Parking 1, 2, 3" left from `build_permanent.rb`: it numbers unnamed OpenStreetMap car parks itself. Use the official lot name, or name badge and lot by place without a number.
9. A street circuit is in `STREET` (`js/app.js`): being there counts only in race week. `tools/test_street.mjs` fails when one is missing.
10. `node tools/track-data/verify_maps.mjs <id>` reports no problems, and `node tools/validate.js` says ok.

**Keep in mind**
- Place badges from an official or event map fitted to the circuit; check the fit with an overlay. Never guess a facility. Say in the track's `facts` when fan facilities are missing.
- Do not rebuild a hand-tuned walking grid (Nordschleife, St. Petersburg, VIR): use `connect_islands.py <id> --patch`.
- Do not raise `rev` for map work.
- Keep a map file light: a phone froze on one with 30,000 shapes. Prune streets far from the circuit.
- Map notes from fans arrive in the feedback email. Check each one, then edit the track file.

**Lap records:** the fastest lap ever, in any session, per top series (per class for IMSA and WEC), on the layout the map draws. If it cannot be found, leave it out.

# Details and history
What was built, why, and what was checked, by topic. Dates are when it was written: where two notes disagree, the later one is true, and the rules above beat both.

## Audit of all 105 maps against satellite pictures (Dec 23 2026)
Every lap, pit lane and start line was laid over Esri's satellite picture, and grandstand badges over it or against OpenStreetMap's stands. All laps follow the asphalt except those named here.
- **Fixed, layout:** Aragon used the car hairpin (5.33 km); it now takes the motorcycle link, OSM way "Variante FIM" (5.06 km against the official 5.077).
- **Fixed, start line:** Bristol, Charlotte, Darlington, Dover, Iowa, Kansas, Las Vegas oval, Martinsville, Milwaukee, North Wilkesboro (no painted line visible: placed at the flag stand), Pocono, Richmond, Texas, Watkins Glen (both).
- **Fixed, pit lane:** Charlotte, Daytona oval, Iowa, Kansas, Las Vegas oval, Lusail, Martinsville, Phoenix, Richmond (it had traced the grandstand), Talladega, Texas, Valencia (it had traced the garages), WWT.
- **Fixed, stands:** badges moved onto the stand at 12 tracks, among them Atlanta, Charlotte, Dover, Kansas, Pocono, Talladega and the Nürburgring.
- **Fixed, Nordschleife (owner's yes, same day):** the lap is now the 24 Hours one: OSM way "Variante 24h-Rennen" past the Mercedes-Arena (its mapper calls the link estimated; it follows the asphalt on the satellite picture) and the Grand Prix pieces round the Dunlop hairpin. 25.29 km against the official 25.378 (it was 24.28).
- **Open, street circuits:** nothing changed; Detroit, Long Beach, Markham, Las Vegas and Arlington draw only part of the pit lane, Adelaide and Beijing have no badges.
- **Open, walking grid:** three Mandalika stands and Tribuna Ascari Due at Monza sit 35 to 60 m from their stand, because the walking grid cannot reach the stand itself.
- **Open, no source:** Buenos Aires is drawn from a rendering, about 40 m off, until the rebuilt circuit is mapped. The start lines at Istanbul, Lime Rock and Mosport may be up to 80 m off.

## Lap records (`lapRecord` in `data/<track>.js`)
A list, one entry per series (per class for IMSA and WEC): the series' **track record on the layout the map draws** -- the fastest lap ever
in any session (race, qualifying, pole, even practice), whatever the year; the user does not care when it was set. Only top series that are
on that track's calendar in the app (IMSA, IndyCar, GT World Challenge America/Europe) plus F1/MotoGP/NASCAR where they appear there, and WEC
(not set up yet, but its venues Imola, Spa, COTA and Portimao already carry its Hypercar and LMGT3 records). No support series (Pilot Challenge,
Carrera Cup, MX-5, GT4, ELMS, Indy NXT...). Layouts stay apart (oval vs road course, chicane vs no chicane). `note` says whether the lap was a
race or qualifying lap. Wikipedia is fine for circuit lap records; IMSA's class "track records" (qualifying) come from IMSA's own reports.
Never guess a number: if a record cannot be found, leave the entry out. The Info tab shows series, time and driver (no year).
Repeatable tools (read each series' own results, fastest lap over every session, no guessing): `tools/indycar_laprecords.py` (INDYCAR's results API, lap times exist from 2010 on; ovals publish no single qualifying laps; run `scan` once, then `best`), `tools/gtwce_laprecords.py` (GT World Challenge Europe, 2014 on, practice, qualifying, race), `tools/gtwca_laprecords.py` (GT World Challenge America, practice and qualifying only: the site has no per-car race page). These pages name a car's crew, not who set the lap: Sprint qualifying N is driven by the Nth-listed driver (Endurance qualifying too when the crew list is complete), but confirm the driver in a series report before writing `who`; for a practice lap list the crew. Check the layout (Barcelona's final chicane was removed in 2023 and the map shows the current no-chicane layout, Zandvoort's 2020 layout, Phoenix's 2018 re-profile, the Nurburgring Sprint circuit in 2016 all change lap times).

## Adding a new circuit: the quick way (Oct 2026)
When OpenStreetMap has the whole lap as `highway=raceway` pieces (most permanent circuits, and Miami, Montreal, Jeddah): add a dict to `SPECS` in `tools/track-data/make_config.py`, run `python3 tools/track-data/fetch_track_osm.py <id> <lat> <lon> [radius]`, find the lap with `chain_circuit.py <id> <official_km>` (or `chain_circuit2.py` when the pieces are drawn in mixed directions or do not share nodes: it prints signed ids, a minus means drive that piece backwards, and `build_permanent.rb` understands them; pass an exclude regex that does NOT drop real corner names), find the pit lane with `list_pits.py` / `pit_candidates.py` (a `pit_slice` on a lap piece stands in when none is mapped), then `python3 tools/track-data/new_track.py <id>` does config, build, split, crossings, walking grid and grandstands. Then check reach in the browser (every badge reachable from every gate/restroom/food/parking badge; remove isolated parking/paddock badges and false positives such as "Camp" matching "Camperio"), `elev_build.py`/`apply_elev.py` only where there is relief (add the id to `GLOBAL` for non-US tracks), and add the lap record with `python3 tools/track-data/add_laprecord.py` (fastest lap ever in any session; check pole laps on the race's own page, never trust a list). Street circuits that OpenStreetMap does not map as a lap (Melbourne, Monaco, Baku, Singapore) need an official map or a traced GeoJSON instead.

## Adding a new circuit (US or overseas)
1. `tools/track-data/fetch_track_osm.py <id> <lat> <lon> [radius]` downloads the OpenStreetMap data (it uses a working Overpass
   mirror; the main one is often down). `osm_raceways.py` lists raceway pieces; `chain_circuit.py <id> <official_km>` chains
   them into one closed lap and prints the way ids (compare the length with the official one; several layouts can share a site
   -- Barcelona has the chicane and no-chicane laps -- so pick the one whose turn count matches the series' published layout).
2. `make_config.py` (edit SPECS) writes `tools/street-circuits/permanent/<id>.rb`: official length / turns / lap record from the
   series' own event page, corner labels from OpenStreetMap's own piece names (never invented). Then
   `ruby tools/street-circuits/build_permanent.rb tools/street-circuits/permanent/<id>.rb` builds `data/<id>.js` and registers it
   in `index.html` and `sw.js`.
3. Run `python3 tools/track-data/split_tracks.py <id>` (the builder writes a whole file), then crossings, walking grid, elevation as in the section above. For new tracks build the grid with `build(tid, rle=True)`: the
   rows are run-length encoded (`route.rle`, decoded in `walkRows()`) to keep data files small.
4. Grandstands: OpenStreetMap often has them (`leisure=bleachers`, `building=grandstand`) even though the first build ignores them:
   run `python3 tools/track-data/osm_stands.py <id> --write` (named stands keep their name, unnamed ones are clustered and named after the
   nearest corner), then nudge any badge the walking grid cannot reach. Other fan facilities (gates, food stands, restrooms, event parking)
   are mostly NOT in OpenStreetMap and need the circuit's official fan map; say so in the track's `facts` rather than leaving the map looking complete.
Venues of a series that have no map yet go in that series' `stops` in `data/champs.js` as "Map coming soon" (with real dates);
a stop disappears by itself once a track with the same id exists.

## Fan-map placement helpers (Nov 2026)
- **First choice for a drawn facility map (Dec 2026, Bristol):** match 20 to 30 things visible on both the drawing and the satellite picture and join them with a thin-plate spline; see "Bristol fan spots" in `docs/series-and-track-notes.md`. A single fit to the oval drifts badly away from it. Draw a creek or river as `water` and open each bridge with a `links` entry, or routes walk through it.
- `tools/track-data/fit_silhouette.py <id> <image> <x0,y0,x1,y1> <B,G,R,tol> <out.json> [rot_lo rot_hi]`: fits the track lap to a drawn map by overlapping filled silhouettes. Use it when `fit_map.py` fails (an oval drawn as a pale band). An oval fits two ways (180 degrees apart): check an existing badge, such as the front-stretch grandstand or a tunnel, to pick the right one. Angled illustrations (Pocono, Las Vegas, Darlington) were matched by hand: three track corners, or the grandstands and tunnels already on the map.
- `tools/track-data/place_items.py`: `run(id, fit, items, source)` adds the badges (same-kind badges close to an existing one are skipped) and grows the track's frame (`vb` and `geo` together, so no existing coordinate moves) up to 520 units beyond the old frame. The walking grid does not grow: badges outside it show as reachable only at the grid edge, so Directions to them is rough.
- Only draw `cross` badges where a tunnel or bridge really crosses the circuit; a bridge over a road or creek is an `info` badge.


## Walkability check (Nov 6 2026)
Every badge on every track should be reachable by the walking grid (Rules, point 5). Method: open each track in the preview, set `walkOrigin` to a gate / restroom / food / parking badge, and count the badges for which `walkMetresTo` is not null (try several origins: an infield badge as the origin gives a false low). 90 of 94 tracks were at 100% after this pass.
- Growing a track's frame (`place_items.py`) does NOT grow its grid: rebuild it with `build_route.build(id, rle=True)` afterwards. Only rebuild grids that were generated: some carry hand edits (a rebuild changed 3-8% of St. Petersburg's and VIR's cells), so for those use `connect_islands.py <id> --patch`.
- `tools/track-data/connect_islands.py <id> [--patch] [--max-m N]` finds badges in a part of the grid that no route can reach and either carves a short walkable `link` (an island closed off by a building or fence; saved as `links` in the track's file and re-applied by `build_route.build`) or, where the gap is the circuit itself, adds a "Crossing (position assumed)" badge on the circuit line. The app re-closes the circuit line at run time and opens it only at `cross` badges, so a link carved across the circuit does nothing.
- A crossing badge must be within 60 m of the circuit line (the app and the builder ignore it otherwise): snap it onto the line.
- Still unreachable (far from any walkable ground, probably across water or a fence): St. Petersburg Yacht Parking, Nurburgring D9 / D10 / one restroom, Sepang "Car park by the C2 hillstand", two Michigan infield restrooms.

## Accuracy rule
Never invent facts. Race facts (results, standings, points, cars, drivers) must come from published sources (imsa.com, racer.com, sportscar365.com, series sites, Porsche, etc.). Cross-check numbers. Do not use Wikipedia for numbers (its standings were wrong) -- except circuit lap records, where Wikipedia is fine (the user OK'd it). If something cannot be verified, leave it out and say so in the entry's `note`. Do not use IMSA/Alkamel live timing data: it carries an explicit no-redistribution notice. The same goes for Porsche's live timing pages (racing.porsche.com/.../live-timing, Carrera Cup and Supercup): at Formula 1 weekends they carry "© Timing Data Formula One World Championship Limited. All rights reserved" (checked Oct 24 2026), so link out to them (the hub's Live timing card does) but never read results from them; Carrera Cup results come from published race reports (Porsche newsroom, IMSA, sportscar365).

## Track data: walking routes, crossings, elevation (`tools/track-data/`)
Every track has a walking grid (`route`). Three things make Directions actually work -- check all three for a new track:
- **Crossings.** A walking route crosses the circuit ONLY at badges of kind `cross`, and each must sit within 60 m of the
  circuit `path` or the app can't link it (a mis-placed crossing silently strands the infield -- Daytona's were 79 and 161 m
  off). `python3 tools/track-data/find_cross.py <id>` lists real bridges/tunnels over the circuit from OpenStreetMap;
  `add_cross.py <id> --write` adds the vetted ones (footway/path, named, or explicitly permissive; never `access=private`).
- **Walking grid.** `build_route.py <id>` regenerates `route` from the track's own `base` map data. Only use it for tracks
  with no grid; don't overwrite a hand-tuned one.
- **Elevation** (hill notes in Directions). `elev_build.py <id>` downloads a ~100 m grid (USGS in the US, Open-Meteo for
  Canada), `apply_elev.py <id>` bakes it in. Only worth it where the terrain has relief; flat tracks (Daytona, Sebring,
  Indianapolis road course and oval) are skipped on purpose.
- **Check:** in the browser console, from a gate / restroom / food / parking badge, `walkMetresTo()` should reach >= 98% of a
  track's badges. Don't bump a track's `rev` for this: it wipes the user's own badge edits. Badge edits made in the app live only on that phone: the owner sends them with Layers > Edit badges > Copy layout, and they go into the track's file by badge id. He placed 11 spots at Road Atlanta and The Kink at Daytona himself (Dec 24 2026): do not move them back to a fan guide's position.

**Map corrections (Nov 26 2026):** a badge's sheet has "Something wrong here?" and the Info tab has "Something wrong or missing on this map? Tell us" (`openCorrection`, `sendCorrection` in `js/usage.js`). They send through the same `send_feedback()` as the feedback form (kind `problem`, no schema change; shares its 5 notes a day limit) with `ctx.badge`/`ctx.track`/`ctx.fix`; `tools/feedback_digest.mjs` shows the badge in the daily email. Nothing on the map changes until a person checks the note and edits the track file. Your own added stands have no button.

## Map consistency pass (Nov 29 2026)
- **Line sizes:** every track's `tw` (track width) and `lw` (road width factor) in `data/<id>.js` are set so that, at the opening zoom on a 375x812 phone, the track line is about 6.5 px and a main road about 5.5 px (`tw = 6.5/s`, `lw = 5.5/(7*s)`, s = screen px per map unit when the circuit is fitted). Dirt tracks and the outlines of buildings and car parks now scale with `lw` (css), and the start/finish marker scales with `tw/7`. A NEW track must get its `tw`/`lw` the same way (formula above; `extend_frame.py` does not set them).
- **Edge of the map:** the base map is clipped to its rectangle (`mapClip` in `renderMap`), the ground beyond it is a flat neutral tone (`.map-wrap` background), and the screen can never show ground past the streets: `dataExtent()`/`computeLimits()` in `js/app.js` give the screen limit (streets + circuit + badges + 4%, inside `vb`), `clampView()` keeps the visible area inside it and the opening view goes through it; zoom-out stops where the screen would leave it.
- **Frames that fill a phone:** 45 tracks had a map rectangle smaller than the opening screen (a wide circuit on a tall phone). `python3 tools/track-data/extend_frame.py <id> [...]` grows `vb` and `geo` together until the opening screen is full and fills the new ground with OpenStreetMap streets (via `refresh_streets.py`; no woods or water in the new ground). Overpass rate-limits it to roughly 5-7 minutes a track; it prints nothing until a track finishes. Done so far: see `git log` for "extend map frames". To check a track: open it on a 375 px preview and measure the share of the screen outside `cur.vb` at the opening view (0 is the goal).
- **Series audit:** `tools/series_audit.js` (run by `tools/validate.js`, strict) fails the build if a MAIN series lacks a guide, blurb, passport entry or Pit Board colour; the checklist is `docs/new-series-checklist.md` (PDF copy `Trackside-Pass-new-series-checklist.pdf` on the owner's Desktop). Every series and guide id has `--wk`/`--rc` Pit Board colours; support series take their parent's.

**Map cover: any zoom, any turn, any screen shape (Dec 1 2026):** every track file carries `cov` (`[x0,y0,x1,y1]` in map units): the ground the map really covers. `tools/track-data/extend_cover.py <id> [...]` makes it: for each screen shape (phone 375x812, foldable inner 844x940, tablet portrait and landscape) it fits the opening view to the circuit like `viewFor()`, scales it by 1.5 (the furthest zoom-out) and takes the disc round it (its diagonal, so any turn angle fits); the union of those discs is the target. `vb` and `geo` grow to hold it, the streets of the NEW ground only are downloaded (thin strips, `refresh_streets.run(boxes=...)`, first mirror `maps.mail.ru`, about 0.5 to 3 minutes a track), and `cov` is saved. If the download fails the old frame is put back, so a track is never left with empty new ground. `dataExtent()` in `js/app.js` uses `cov` as the edge of the map and `computeLimits()` sets the zoom-out limit from the diagonal; the older "zoom in when turned" patch in `clampView` now only matters for a track without `cov`. **A NEW track must get `python3 tools/track-data/extend_cover.py <id>` after its map is built** (and its `tw`/`lw`, see the Map consistency pass above). New ground has streets only (no woods or water), so a rural circuit (Barber) shows plain ground with few roads around the edge; that is the OpenStreetMap data, not a gap. **Checking:** `node tools/track-data/verify_maps.mjs [id,id]` (needs the preview server on :8080, or `APP=<url>`; Chrome at the usual macOS path) runs every track on 4 screen shapes at 0/30/45/60/90 degrees and reports opening view outside the map, turned screen outside the map, zoom lost when turned, line widths (phone: track 6.7-7.0 px, road 5.6-5.9) and zoom-out range (1.25x to 2x the opening view). Dec 1 2026 result: 416 checks (104 tracks x 4 shapes), 0 problems. Foldables: the iOS Simulator's iPhone Duo runs the live site (outer screen: one pane; unfolded: the two-pane layout with the hub left and the map right); a real two-finger twist turned the map with no blank wedges. The Duo needed two resets before it booted (a first boot can show "Data Migration Failed"; boot it once from the Simulator app and leave it). Safari (a browser tab, not the home-screen app) can pinch-zoom the whole page despite `maximum-scale=1`; after rapid taps on the map's zoom buttons the page zoomed once in the Duo and a pinch reset it; the cause was not pinned down. Android foldables were not run (no foldable profile installed); they resize the window like the browser test does.

**Opening view (Dec 22 2026, version B chosen by the owner; `applyView`, `layoutNames`):** badge names appear as you zoom in from the OPENING view (tiers at 1.35x, 2x, 2.8x of `limits.fw`, never the size of the downloaded map). No name covers a badge, a "+N" bubble or another name; a corner name moves up to 34 px to a clear spot or waits for more zoom. When more than 40 badges (`BUSY_MAP`) show in the opening view, info, camping and merchandise wait until 1.3x zoom (`.minor`), unless fewer than 15 others would be left (Talladega). Finder modes, parking and badge editing hold nothing back. The owner's rule that badges merge only when 4 or more pile up (`CROWD_MIN`) stays.

**Map badges, Nordschleife clutter and stutter (Dec 1 2026):** (1) **Badge size** (`applyView` in `js/app.js`): badges were sized in map units, so the coloured circle came out only 5 to 13 px across at the opening zoom (Le Mans 4.5 px, Daytona 9 px), too small to make out, and grew little when zooming. Now `dv`, the on-screen diameter of the circle, is 20 px at the opening zoom, `20*zr^0.3` when zooming (`zr` = zoom relative to the fitted view, `limits.fw/v[2]`), capped at 32 px and never below 15 px, the same on every track and screen size (`limits.mw` is the map width, `HK` the holder scale). A badge's name is capped at about 12 px (`--lf`, set only when it changes) and the label collision boxes use the real size. (2) **Nordschleife clutter**: `data/maps/nurburgring-nordschleife.js` had 9,813 forest tracks (87,000 points); `prune_nord` (scratchpad) kept only forest tracks within 250 m of the circuit, footpaths within 350 m and service roads within 700 m (primary and residential roads, the raceway and everything else stay), and `.lt` roads (a `lightTracks` map) are drawn at 55% opacity (`.lt .l-primary...`) so the circuit and badges lead. The map's walking grid (`route`) was built earlier and is untouched; do NOT rebuild it with `build_route.py` from the pruned base. Nordschleife opens in about 0.2 s at 4x slower CPU (was 1.0 s). Le Mans (300 badges) still drops frames when zooming at 4x slower CPU; the remaining cost is repainting during the zoom, not script.

**Badge curve retuned (Dec 1 2026):** `dv = clamp(22*zr^0.2, 18, 26)` px (was 20*zr^0.3 within 15 to 32): a bit larger when fully zoomed out (about 19 px) and smaller when fully zoomed in (26 px, was 32).
