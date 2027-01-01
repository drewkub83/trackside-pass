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

/* What only an opened track needs goes to data/spots/<id>.js, fetched together with its map (ensureMap in js/app.js), so a first opening on a weak signal
   does not download the spots of every track (Jan 1 2027: 560 KB of 1.2 MB). The start file keeps the outline of each circuit with fewer points, within
   1/1500 of its size (under a pixel on a phone); the exact one comes with the spots. The two files together must give back the whole track. */
const MORE = { pois: [], lots: [], labels: [], turns: [], facts: {}, blurb: "", lapRecord: undefined, pit: undefined };
const thin = (d) => d.split(/(?=M)/).map((part) => {
  const closed = /Z\s*$/.test(part), P = [...part.matchAll(/(-?[\d.]+)[ ,](-?[\d.]+)/g)].map((m) => [+m[1], +m[2]]);
  const keep = new Set([0, P.length - 1]), todo = [[0, P.length - 1]];
  while (todo.length) { const [a, b] = todo.pop(), [x, y] = P[a], dx = P[b][0] - x, dy = P[b][1] - y, l = Math.hypot(dx, dy); let far = 0, at = 0;
    for (let i = a + 1; i < b; i++) { const u = l ? Math.max(0, Math.min(1, ((P[i][0] - x) * dx + (P[i][1] - y) * dy) / l / l)) : 0, e = Math.hypot(P[i][0] - x - u * dx, P[i][1] - y - u * dy); if (e > far) { far = e; at = i; } }
    if (far > size / 1500) { keep.add(at); todo.push([a, at], [at, b]); } }
  return "M" + P.filter((_, i) => keep.has(i)).map((p) => p.join(",")).join("L") + (closed ? "Z" : "");
}).join("");
let size = 0;
fs.mkdirSync(path.join(dist, "data", "spots"), { recursive: true });
const light = one.map((t) => {
  if (/[^MLZ\d\s.,-]/.test(t.path)) fail(t.id + ": the outline uses more than M, L and Z");
  const n = t.path.match(/-?\d+\.?\d*/g).map(Number), X = n.filter((_, i) => i % 2 === 0), Y = n.filter((_, i) => i % 2); size = Math.max(Math.max(...X) - Math.min(...X), Math.max(...Y) - Math.min(...Y));
  const more = { path: t.path }, l = { ...t, path: thin(t.path), more: 1 };
  for (const k in MORE) if (k in t) { more[k] = t[k]; if (MORE[k] === undefined) delete l[k]; else l[k] = MORE[k]; }
  const file = 'TRACK_MAPS["' + t.id + '+"]=' + JSON.stringify(more) + ";\n", box = { TRACK_MAPS: {} }; vm.runInNewContext(file, box);
  const back = { ...l, ...box.TRACK_MAPS[t.id + "+"] }; delete back.more;
  if (Object.keys(t).some((k) => JSON.stringify(back[k]) !== JSON.stringify(t[k])) || Object.keys(back).length !== Object.keys(t).length) fail(t.id + ": the start file and its spots do not give back the whole track");
  fs.writeFileSync(path.join(dist, "data", "spots", t.id + ".js"), file);
  return l;
});
const light_js = "TRACKS.push(\n" + light.map((t) => JSON.stringify(t)).join(",\n") + ");\n";
if (JSON.stringify(run(light_js)) !== JSON.stringify(light)) fail("the start file does not run");
fs.writeFileSync(path.join(dist, "data", "tracks.js"), light_js);
fs.writeFileSync(path.join(dist, "index.html"), html.slice(0, start) + '<script src="data/tracks.js"></script>\n' + html.slice(end));
const SHELL_ITEM = '...TRACKS.map(t => "data/" + t + ".js")';
const SPOTS_ITEM = "const SPOTS = [];";
if (!sw.includes(SHELL_ITEM) || !sw.includes(SPOTS_ITEM)) fail("cannot find the track files in dist/sw.js SHELL");
fs.writeFileSync(path.join(dist, "sw.js"), sw.replace(SHELL_ITEM, '"data/tracks.js"').replace(SPOTS_ITEM, 'const SPOTS = TRACKS.map(t => "data/spots/" + t + ".js");'));
console.log("bundle_tracks: " + ids.length + " track files -> data/tracks.js (" + (light_js.length / 1024).toFixed(0) + " KB; the rest in data/spots/), 1 script tag and 1 service worker entry instead of " + ids.length);
