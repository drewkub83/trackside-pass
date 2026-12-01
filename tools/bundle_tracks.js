#!/usr/bin/env node
/* Build step (build.sh, after dist/ is copied): one file instead of ~104 (Dec 1 2026).
   The page used to load every track's light file (data/<id>.js, 2.2 MB raw) with its own <script> tag: 104 requests on a first visit. This writes
   dist/data/tracks.js (the same files, joined in the order of the tags in index.html), puts ONE <script src="data/tracks.js"> in dist/index.html
   where those tags were, and lists data/tracks.js (instead of the 104 files) in dist/sw.js SHELL. The source files, index.html and sw.js in the repo
   are NOT touched: tools and routines keep editing data/<id>.js, and `tools/sync_tracks.js` keeps the source tags in sync.
   The individual files stay in dist, so a phone still holding an older index.html keeps working.
   Fails the build (exit 1) when anything does not line up, so a bad bundle is never published; the bundle is evaluated and its tracks compared with
   the separate files before it is accepted.
   Usage: node tools/bundle_tracks.js [distDir]   (default: dist) */
const fs = require("fs"), path = require("path"), vm = require("vm");
const dist = path.resolve(process.argv[2] || path.join(__dirname, "..", "dist"));
const fail = (m) => { console.error("bundle_tracks: " + m); process.exit(1); };
const read = (f) => fs.readFileSync(path.join(dist, f), "utf8");

const html = read("index.html"), sw = read("sw.js");
const OPEN = "const TRACKS = [], TRACK_MAPS = {};</script>", CLOSE = '<script src="data/series.js"></script>';
const a = html.indexOf(OPEN); if (a < 0) fail("cannot find the TRACKS declaration in dist/index.html");
const start = html.indexOf("\n", a) + 1, end = html.indexOf(CLOSE);
if (end < start) fail("cannot find the end of the track <script> region in dist/index.html");
const region = html.slice(start, end), tags = [...region.matchAll(/<script src="data\/([a-z0-9-]+)\.js"><\/script>\n/g)];
const ids = tags.map((m) => m[1]);
if (!ids.length) fail("no track <script> tags found");
if (region.replace(/<script src="data\/[a-z0-9-]+\.js"><\/script>\n/g, "").trim() !== "") fail("the track region holds something other than track <script> tags");

/* the bundle: each file as it is, one after the other */
const parts = ids.map((id) => { const f = path.join(dist, "data", id + ".js"); if (!fs.existsSync(f)) fail("missing dist/data/" + id + ".js"); return fs.readFileSync(f, "utf8").replace(/\s+$/, ""); });
const bundle = parts.join("\n") + "\n";

/* proof: running the bundle gives exactly the tracks the separate files give, in the same order */
const run = (code) => { const TRACKS = []; vm.runInNewContext(code, { TRACKS }, { timeout: 20000 }); return TRACKS; };
let one, many;
try { one = run(bundle); many = ids.flatMap((id, i) => run(parts[i])); } catch (e) { fail("the bundle does not run: " + e.message); }
if (one.length !== ids.length || many.length !== ids.length) fail("expected " + ids.length + " tracks, the bundle gives " + one.length);
if (JSON.stringify(one) !== JSON.stringify(many)) fail("the bundle's tracks differ from the separate files");
if (one.some((t, i) => t.id !== ids[i])) fail("the bundle's track order differs from the <script> tags");

fs.writeFileSync(path.join(dist, "data", "tracks.js"), bundle);
fs.writeFileSync(path.join(dist, "index.html"), html.slice(0, start) + '<script src="data/tracks.js"></script>\n' + html.slice(end));
const SHELL_ITEM = '...TRACKS.map(t => "data/" + t + ".js")';
if (!sw.includes(SHELL_ITEM)) fail("cannot find the track files in dist/sw.js SHELL");
fs.writeFileSync(path.join(dist, "sw.js"), sw.replace(SHELL_ITEM, '"data/tracks.js"'));
console.log("bundle_tracks: " + ids.length + " track files -> data/tracks.js (" + (bundle.length / 1048576).toFixed(2) + " MB), 1 script tag and 1 service worker entry instead of " + ids.length);
