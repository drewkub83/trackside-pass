# Track Builder

Trace a circuit over OpenStreetMap, place badges, export a spec, and turn it into a Trackside Pass track.

1. Double-click `start.command` (it starts a small local server and opens Chrome; internet needed for the map). Do not open `builder.html` as a plain file: OpenStreetMap blocks map tiles for pages with no referrer.
2. Go to the venue, load the official map image, drag its three orange corners onto the streets.
3. Draw the circuit (Circuit tool, "Follow roads" on, after "Load roads for this view"), then Start/finish, Turns, Pit lane, Badges, Parking.
   Pedestrian bridges/crossings use the kind "Pedestrian bridge / crossing": walking routes only cross the circuit there.
4. Fill in Track details, run "Find roads the circuit doubles back on" and separate the pair.
5. "Download track file" gives `<id>.spec.json`.
6. Build it (needs internet the first time):

```
ruby tools/street-circuits/build_track.rb ~/Downloads/<id>.spec.json
./build.sh
```

`build_track.rb` writes `data/<id>.js` and registers it in `index.html` and `sw.js`. Then finish the list in `docs/new-tracks-and-lap-records.md` (Rules).
Use `--replace` to rebuild an existing track (a backup goes to `tools/street-circuits/backup/`), `--no-register` to skip the app registration.
Then run `node tools/validate.js`, commit and push.

## Editing a track that was built another way (Naval Base Coronado)
`naval-base-coronado.spec.json` is the San Diego lap, turns, start/finish and pit stand-in as a builder file. In the builder choose Import (the file picker next to "Download track file"), edit the circuit (drag, insert or delete points; load NASCAR's course map as the overlay to trace over it), then "Download track file" and give the file to Claude: its `circuit.path` replaces `tools/street-circuits/naval-base-coronado-lap.json` and the track is rebuilt with `ruby tools/street-circuits/build_permanent.rb tools/street-circuits/permanent/naval-base-coronado.rb` (not `build_track.rb`: this track's base map and badges are placed with the permanent-circuit builder). Turn markers and the pit line in the downloaded file are used as well.

## Editing the Nürburgring Nordschleife lap (Nov 16 2026)
`nurburgring-nordschleife.spec.json` is the current combined 24h lap (447 points, 25.1 km against the official 25.378 km; OSM gaps are joined by straight lines, those are the places to fix), the pit lane (12 points), the start/finish and the 116 badges, as a builder file (a copy is on the owner's Desktop). In the builder: Import, tidy the circuit (drag, insert or delete points; the Nordschleife forest tracks and the pink raceway pieces are on the map to trace against; nring.info/nurburgring-nordschleife-map is a good reference), then Download track file and give it to Claude. The returned `circuit.path`, `pit` and `sf` replace the lap in `tools/street-circuits/permanent/nurburgring-nordschleife.rb` flow (rebuild with `new_track.py`, see docs/series-and-track-notes.md, not `build_track.rb`).
