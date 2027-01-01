#!/bin/bash
# Packs just the files the live app needs into ./dist (no archive, no dev files). Cloudflare Workers Builds runs this on every push to main.
#  0. node tools/sync_tracks.js makes index.html and sw.js list exactly the tracks in data/ (a track file added without registering it still deploys).
#  1. node tools/validate.js must pass, otherwise the build fails and Cloudflare keeps serving the last good version
#     (SKIP_VALIDATE=1 skips it in an emergency).
#  1b. tools/bundle_tracks.js joins the ~104 track files into dist/data/tracks.js and points dist/index.html and dist/sw.js at it.
#  1c. tools/slim_watch.js drops the "What to watch" entries of weekends that started more than 21 days ago from dist/data/watch.js (the repo keeps them).
#  1d. tools/shrink.js (after step 2) takes comments and spaces out of dist's scripts and style sheet with esbuild; without esbuild the full files ship.
#  2. The service worker VERSION is set to the commit being built, so every deploy refreshes phones and nobody has to bump it by hand.
cd "$(dirname "$0")" || exit 1
if command -v node >/dev/null 2>&1; then node tools/sync_tracks.js || exit 1; fi   # the data folder is the source of truth for the track list
if [ -z "$SKIP_VALIDATE" ] && command -v node >/dev/null 2>&1; then
  node tools/validate.js || { echo "validate failed: not building" >&2; exit 1; }
fi
rm -rf dist && mkdir dist
cp -R index.html sw.js manifest.webmanifest css js data icons dist/
cp -R invite support .well-known dist/   # invite links (/invite/?join= or ?friend=) and the file that lets the iPhone app open them
cp -R welcome rolex24 stats dist/   # the landing page at /welcome/ (screenshots in welcome/img), the Rolex 24 ad page at /rolex24/ (one big App Store button) and the owner-only stats page at /stats/ (supabase/stats.sql)
cp _headers privacy.html dist/   # headers for the Android installer and the service worker (Cloudflare Pages and Netlify both read it)
# stats page: track id -> short name (the stats page shows ids without it; a failure here only leaves the ids)
node -e 'const fs=require("fs"),m={};for(const f of fs.readdirSync("data")){if(!f.endsWith(".js"))continue;const t=fs.readFileSync("data/"+f,"utf8");if(!t.startsWith("TRACKS.push"))continue;const id=t.match(/"id":"([^"]+)"/),n=t.match(/"short":"([^"]+)"/)||t.match(/"name":"([^"]+)"/);if(id&&n)m[id[1]]=n[1];}fs.writeFileSync("dist/stats/tracks.json",JSON.stringify(m))' 2>/dev/null || true
node tools/stats_weekends.js dist/stats/weekends.json 2>/dev/null || true   # race weekends for the stats page's "come back for the next race weekend" card
[ -d downloads ] && cp -R downloads dist/   # the sideloadable Android app (see docs/native-apps.md)
if command -v node >/dev/null 2>&1; then node tools/bundle_tracks.js dist || { echo "bundle_tracks failed: not building" >&2; exit 1; }; fi   # one data/tracks.js instead of ~104 track files (dist only; see the header of tools/bundle_tracks.js)
if command -v node >/dev/null 2>&1; then node tools/slim_watch.js dist || { echo "slim_watch failed: not building" >&2; exit 1; }; fi   # dist/data/watch.js without the entries of weekends that are long over (the repo file keeps them all; see tools/slim_watch.js)
V="${COMMIT_REF:-$(git rev-parse HEAD 2>/dev/null)}"; V="${V:0:8}"; [ -z "$V" ] && V="$(date +%y%m%d%H%M)"
sed -i.bak "s/^const VERSION = \"[^\"]*\"/const VERSION = \"$V\"/" dist/sw.js && rm -f dist/sw.js.bak
grep -q "^const VERSION = \"$V\"" dist/sw.js || { echo "could not set the service worker version" >&2; exit 1; }
if command -v node >/dev/null 2>&1; then node tools/shrink.js dist || echo "shrink failed: the full files ship" >&2; fi   # comments and spaces out of the scripts and the style sheet (dist only; see tools/shrink.js).
echo "dist ready: $(find dist -type f | wc -l | tr -d ' ') files, $(du -sh dist | cut -f1), version $V"
