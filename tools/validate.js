#!/usr/bin/env node
/* Checks the app's files for the mistakes that would break it on a phone: syntax errors, data that does not load or points at
   something that does not exist, tracks missing from the service worker or index.html, sessions outside their event.
   Run by build.sh on every Netlify deploy (a failure stops the deploy, so the site keeps serving the last good version) and by
   the GitHub jobs before they push. Errors exit 1; warnings only print.
   Usage: node tools/validate.js        Skip in an emergency with SKIP_VALIDATE=1 (build.sh honours it). */
const fs = require("fs"), path = require("path"), vm = require("vm"), cp = require("child_process");
const ROOT = path.join(__dirname, "..");
const errors = [], warns = [];
const err = (m) => errors.push(m), warn = (m) => warns.push(m);
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const exists = (f) => fs.existsSync(path.join(ROOT, f));

/* 1. syntax of every script the app runs */
for (const f of ["js/app.js", "js/passport.js", "js/cards.js", "js/racelog.js", "js/walk.js", "js/watchscreen.js", "js/native.js", "js/trial.js", "js/account.js", "js/usage.js", "js/avatar.js", "js/leagues.js", "js/rolex.js", "js/garage.js", "js/social.js", "js/photo.js", "js/spotphotos.js", "js/worldland.js", "js/openwheel.js", "js/protocar.js", "js/hopper.js", "js/cherries.js", "js/bus.js", "js/tour.js", "js/moto.js", "js/sign.js", "js/gt.js", "js/gte.js", "js/gtasia.js", "js/gtaus.js", "js/gmtwatch.js", "js/clock24.js", "js/shifter.js", "js/iglobe.js", "js/supercup.js", "js/feeder.js", "js/kangaroo.js", "js/dragon.js", "js/cyclist.js", "js/cablecar.js", "js/windmill.js", "js/wec.js", "js/old.js", "js/sun.js", "js/hat.js", "js/bear.js", "js/ship.js", "js/cheese.js", "js/angle.js", "js/leaf.js", "js/chapel.js", "js/concorde.js", "js/brick.js", "js/roulette.js", "js/crown.js", "js/minis.js", "js/fuji.js", "js/torero.js", "js/llama.js", "js/r24.js", "js/b2b.js", "js/called.js", "js/perfect.js", "js/pit.js", "js/camel.js", "js/goblin.js", "js/lamp.js", "js/runner.js", "js/americas.js", "js/wrap.js", "js/hat2.js", "js/mile.js", "js/send.js", "js/three.js", "js/belt.js", "js/vcar.js", "js/manhole.js", "js/cone.js", "js/dolls.js", "js/speedcar.js", "js/globe.js", "sw.js"]) {
  try { new vm.Script(read(f), { filename: f }); } catch (e) { err(`${f}: syntax error: ${e.message}`); }
}
for (const f of ["gtwce", "ytlive", "session", "recap"]) { try { cp.execFileSync(process.execPath, ["--check", path.join(ROOT, `netlify/functions/${f}.mjs`)], { stdio: "pipe" }); } catch (e) { err(`netlify/functions/${f}.mjs: syntax error`); } }

/* 1b. every MAIN series carries everything the new-series checklist asks for (tools/series_audit.js, docs/new-series-checklist.md) */
try { cp.execFileSync(process.execPath, [path.join(ROOT, "tools/series_audit.js"), "--strict"], { stdio: "pipe" }); }
catch (e) { err("series audit: " + String(e.stdout || e.message).split("\n").filter(l => /^MISSING/.test(l)).join(" | ")); }

/* 2. data files load */
const NON_TRACK = ["champs.js", "series.js", "results.js", "standings.js", "watch.js", "entries.js", "news.js"];
/* every tool that lists the non-track files must list all of them: one that misses a file reads it as a track and crashes */
for (const f of fs.readdirSync(path.join(ROOT, "tools")).filter((f) => /\.(js|mjs|py)$/.test(f)))
  for (const [list] of read("tools/" + f).matchAll(/\[\s*["']champs\.js["'][^\]]*\]/g)) {
    const miss = NON_TRACK.filter((n) => !list.includes(n)); if (miss.length) err(`tools/${f}: its list of non-track files misses ${miss.join(", ")}`);
  }
const loadGlobal = (file, name, prelude = "") => {
  try { return new Function(prelude + read(file) + `;return typeof ${name}!=="undefined"?${name}:undefined`)(); }
  catch (e) { err(`${file}: does not load: ${e.message}`); return undefined; }
};
const SERIES = loadGlobal("data/series.js", "SERIES") || [];
const CHAMPS = loadGlobal("data/champs.js", "CHAMPS") || [];
const CATS = loadGlobal("data/champs.js", "CATS") || [];
const WATCH = loadGlobal("data/watch.js", "WATCH") || [];
const RESULTS = loadGlobal("data/results.js", "RESULTS", "const SERIES=[];") || [];
const STANDINGS = loadGlobal("data/standings.js", "STANDINGS") || [];
const ENTRIES = loadGlobal("data/entries.js", "ENTRIES") || [];
const trackFiles = fs.readdirSync(path.join(ROOT, "data")).filter((f) => f.endsWith(".js") && !NON_TRACK.includes(f));
const tracks = {};
for (const f of trackFiles) {
  const T = []; try { new Function("TRACKS", read("data/" + f))(T); } catch (e) { err(`data/${f}: does not load: ${e.message}`); continue; }
  const t = T[0]; if (!t) { err(`data/${f}: defines no track`); continue; }
  if (t.id !== f.slice(0, -3)) err(`data/${f}: track id "${t.id}" does not match the file name`);
  for (const k of ["id", "short", "path", "tz"]) if (!t[k]) err(`${t.id}: missing "${k}"`);
  if (!Array.isArray(t.events) || !t.events.length) err(`${t.id}: no events`);
  tracks[t.id] = t;
}

/* 3. tracks: maps exist, events and sessions are consistent, lap records complete */
const endDay = (e) => { const d = new Date(e.d + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + (e.t || 1) - 1); return d.toISOString().slice(0, 10); };
for (const t of Object.values(tracks)) {
  if (!exists(`data/maps/${t.id}.js`)) err(`${t.id}: data/maps/${t.id}.js is missing`);
  for (const e of t.events || []) for (const x of e.streams || []) { try { new RegExp(x.m); if (x.q) new RegExp(x.q); } catch (_) { err(`${t.id}: bad stream regex ${x.m}`); } if (!/^UC[\w-]{22}$/.test(x.ch || "")) err(`${t.id}: bad stream channel ${x.ch}`); }
  for (const e of t.events || []) if (!/^\d{4}-\d\d-\d\d$/.test(e.d || "") || !e.e) err(`${t.id}: bad event ${JSON.stringify(e).slice(0, 80)}`);
  for (const s of t.sessions || []) {
    if (!/^\d{4}-\d\d-\d\d$/.test(s.d || "") || !/^\d\d:\d\d$/.test(s.s || "") || !s.n) { err(`${t.id}: bad session ${JSON.stringify(s).slice(0, 80)}`); continue; }
    if (!(t.events || []).some((e) => s.d >= e.d && s.d <= endDay(e))) err(`${t.id}: session "${s.n}" on ${s.d} is outside every event`);
    if (s.e && s.e <= s.s && s.e !== "00:00") warn(`${t.id}: session "${s.n}" ends before it starts (${s.s}-${s.e})`);
  }
  for (const r of t.lapRecord || []) if (!r.series || !r.time || !r.who) err(`${t.id}: incomplete lapRecord ${JSON.stringify(r).slice(0, 80)}`);
}

/* 4. cross references between data files */
const seriesIds = new Set(SERIES.map((s) => s.id));
for (const w of WATCH) { if (!tracks[w.t]) err(`watch: unknown track "${w.t}"`); if (!seriesIds.has(w.s)) err(`watch: unknown series "${w.s}" (${w.t} ${w.d})`); if (!w.asOf || !w.groups || !w.groups.length) err(`watch: incomplete entry ${w.t} ${w.d} ${w.s}`); }
const HEADLINES = loadGlobal("data/results.js", "HEADLINES", "const SERIES=[];") || [];
for (const h of HEADLINES) { const [k, lines] = h; if (!RESULTS.some(r => [r.t, r.d, r.s, r.race || ""].join("|") === k)) err(`headlines: no result entry for key "${k}"`); if (!(Array.isArray(lines) && lines.length >= 1 && lines.length <= 4 && lines.every(x => typeof x === "string" && x.length >= 15 && x.length <= 200))) err(`headlines: "${k}" needs 1-4 lines of 15-200 characters`); }
for (const r of RESULTS) { if (!tracks[r.t]) err(`results: unknown track "${r.t}"`); if (!seriesIds.has(r.s)) err(`results: unknown series "${r.s}" (${r.t} ${r.d})`); if (!r.groups || !r.groups.length) err(`results: empty entry ${r.t} ${r.d} ${r.s}`); }
for (const s of STANDINGS) { if (!seriesIds.has(s.s)) err(`standings: unknown series "${s.s}"`); if (!s.asOf || !s.classes || !s.classes.length) err(`standings: incomplete entry for ${s.s}`); }
const NEWS = loadGlobal("data/news.js", "NEWS") || [];
{ const champIds = new Set((loadGlobal("data/champs.js", "CHAMPS", "const SERIES=[];") || []).map((c) => c.id)), seen = new Set();
  for (const n of NEWS) { const w = `news "${n.id}"`; if (!n.id || seen.has(n.id)) err(`${w}: missing or duplicate id`); seen.add(n.id);
    if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(n.at || "")) err(`${w}: "at" must be an ISO UTC time`);
    if (!champIds.has(n.s)) err(`${w}: unknown series "${n.s}"`);
    if (!(n.h && n.h.length >= 10 && n.h.length <= 90)) err(`${w}: headline must be 10-90 characters`);
    if (!(n.b && n.b.length >= 30 && n.b.length <= 240)) err(`${w}: text must be 30-240 characters`);
    if (!/^https:\/\/[^ ]+$/.test(n.u || "")) err(`${w}: link must be an https URL`); if (!n.src) err(`${w}: missing source name`); } }
for (const e of ENTRIES) {
  if (!tracks[e.t]) err(`entries: unknown track "${e.t}"`); if (!seriesIds.has(e.s)) err(`entries: unknown series "${e.s}"`);
  const nums = new Set();
  for (const c of e.classes || []) for (const r of c.cars || []) {
    if (!Array.isArray(r) || r.length < 4) { err(`entries: bad car row in ${e.t} ${c.h}`); continue; }
    if (nums.has(r[0])) err(`entries: car #${r[0]} appears twice in ${e.t} ${e.d}`); nums.add(r[0]);
  }
  if (!nums.size) warn(`entries: ${e.t} ${e.d} has no cars yet`);
}
for (const c of CHAMPS) if (!CATS.some((k) => k.id === c.cat)) err(`champs: "${c.id}" has no valid cat (Series tab category)`);
for (const c of CHAMPS) if (c.guide && !seriesIds.has(c.guide)) err(`champs: "${c.id}" points at unknown series guide "${c.guide}"`);

/* 5. service worker and index.html agree with the data folder */
const sw = read("sw.js"), html = read("index.html");
const swTracks = ((sw.match(/const TRACKS = \[(.*?)\];/s) || [])[1] || "").match(/"([a-z0-9-]+)"/g) || [];
const swSet = new Set(swTracks.map((x) => x.slice(1, -1)));
for (const id of Object.keys(tracks)) {
  if (!swSet.has(id)) err(`sw.js: TRACKS does not list "${id}", so it will not work offline (run: node tools/sync_tracks.js)`);
  if (!html.includes(`data/${id}.js`)) err(`index.html: no <script> for data/${id}.js (run: node tools/sync_tracks.js)`);
}
for (const id of swSet) if (!tracks[id]) err(`sw.js: TRACKS lists "${id}" but data/${id}.js does not exist (run: node tools/sync_tracks.js)`);
const shell = ((sw.match(/const SHELL = \[(.*?)\n\];/s) || [])[1] || "").match(/"([^"]+\.[a-z0-9]+)"/g) || [];
for (const q of shell) { const f = q.slice(1, -1); if (!f.startsWith("data/\" +") && !exists(f)) err(`sw.js: SHELL lists "${f}" which does not exist`); }
for (const m of html.matchAll(/<script src="([^"]+)"/g)) if (!exists(m[1])) err(`index.html: <script src="${m[1]}"> does not exist`);
for (const m of html.matchAll(/<(?:script src|link rel="stylesheet" href)="((?:js|css|data)\/[^"]+)"/g)) if (!sw.includes(`"${m[1]}"`) && !swSet.has(m[1].slice(5, -3))) err(`sw.js: SHELL does not cache ${m[1]}, which index.html loads: with no signal the app would ask to download it again`);
for (const m of ["data/entries.js", "data/standings.js", "data/results.js", "data/watch.js", "data/news.js"]) if (!sw.includes(`"${m}"`)) err(`sw.js: SHELL does not cache ${m}`);
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]); const dup = ids.filter((x, i) => ids.indexOf(x) !== i);
if (dup.length) err(`index.html: duplicate ids ${[...new Set(dup)].join(", ")}`);
const fontLink = ((html.match(/href="(https:\/\/fonts\.googleapis\.com\/css2[^"]+)"/) || [])[1] || "").replace(/&amp;/g, "&");
if (!fontLink || !sw.includes(fontLink)) err("fonts: the <link> in index.html and FONT_CSS in sw.js differ, so fonts will not work offline");

/* 6. every localStorage key lives in the K table at the top of js/app.js (index.html's tiny pre-paint script is the one allowed exception) */
{
  const appSrc = read("js/app.js"), kBlock = (appSrc.match(/const K=\{[\s\S]*?\n\};/) || [""])[0];
  if (!kBlock) err("js/app.js: the K storage-key table is missing");
  const rest = { "js/app.js": appSrc.replace(kBlock, "").replace(/const K_RETIRED=\[.*?\];/, ""), "js/passport.js": read("js/passport.js"), "js/native.js": read("js/native.js") };
  for (const [f, src] of Object.entries(rest)) {
    const hits = src.match(/["'`]paddock:[^"'`]*["'`]/g);
    if (hits) err(`${f}: storage key literal(s) ${[...new Set(hits)].join(", ")} outside the K table: add the key to K in js/app.js and use K.name`);
  }
}

/* data/unofficial.json (written by the Results routine from race reports): a wrong shape would show a broken card at the track */
try {
  for (const [k, x] of Object.entries(JSON.parse(read("data/unofficial.json")))) {
    const bad = (m) => err(`data/unofficial.json ${k}: ${m}`);
    if (!/^(f1|weathertech)\|20\d\d-\d\d-\d\d\|(qualifying|result)$/.test(k)) bad("bad key");
    if (!x.race || !/^20\d\d-\d\d-\d\dT\d\d:\d\d(:\d\d)?Z$/.test(x.at || "")) bad("needs race and at (UTC)");
    if (!Array.isArray(x.sources) || new Set(x.sources).size < 2) bad("needs two different sources");
    const next = {}, seen = new Set(); if (!Array.isArray(x.rows) || x.rows.length < 3) { bad("needs at least 3 rows"); continue; }
    for (const r of x.rows) { const c = r.cls || ""; next[c] = (next[c] || 0) + 1; if (+r.pos !== next[c]) bad(`${c} position ${r.pos} is not ${next[c]}`); if (!r.name || seen.has(r.name)) bad(`missing or repeated name at ${c} ${r.pos}`); seen.add(r.name); }
  }
} catch (e) { err("data/unofficial.json: " + e.message); }

/* a leftover merge marker is not an error to a browser, but it silently cancels the next CSS rule (it broke the Info page Oct 15 - Dec 22 2026) */
for (const f of ["css/styles.css", "index.html", "sw.js"]) if (/^(<{7}|={7}|>{7})( |$)/m.test(read(f))) err(`${f}: leftover merge marker (<<<<<<<, ======= or >>>>>>>)`);

for (const w of warns) console.log("warning: " + w);
if (errors.length) { console.error(`\nvalidate: ${errors.length} problem(s)`); errors.forEach((e) => console.error("  x " + e)); process.exit(1); }
console.log(`validate: ok (${Object.keys(tracks).length} tracks, ${WATCH.length} watch, ${RESULTS.length} results, ${STANDINGS.length} standings, ${ENTRIES.length} entries${warns.length ? ", " + warns.length + " warning(s)" : ""})`);
