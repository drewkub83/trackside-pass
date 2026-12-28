#!/usr/bin/env node
/* Lists the points tables that Claude has to refresh: series no script writes, that finished a race since their table was last looked at.
   Run by the cloud routine "Trackside Pass: Sunday standings refresh" (tools/routines/standings.md); prints JSON and exits 0.
     node tools/due_standings.js [--now 2027-02-01T00:00:00Z] [--text]
     node tools/due_standings.js --done <series id> ...   after a table was refreshed, or found current: remembers it in standings_checks.json
   A series is due from 2 hours after the last race of a weekend until --done, for 21 days. */
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, ".."), A = process.argv, read = f => fs.readFileSync(path.join(ROOT, f), "utf8");
const NOW = new Date(A.includes("--now") ? A[A.indexOf("--now") + 1] : Date.now()), FILE = process.env.ROUTINE_CHECKS || path.join(ROOT, "tools/standings_checks.json"), done = JSON.parse(fs.readFileSync(FILE, "utf8"));
const HAND = ["weathertech", "pilot", "vp", "mx5", "lambo", "carrera", "f1academy", "gt4a", "gta", "tca", "grcup"];   // ids in data/series.js; every other table has a reader (tools/auto_update.py, standings.yml)
if (A.includes("--done")) {
  const ids = A.slice(A.indexOf("--done") + 1), bad = ids.filter(i => !HAND.includes(i)); if (!ids.length || bad.length) { console.error("not a hand-kept series: " + bad); process.exit(1); }
  ids.forEach(i => { done[i] = NOW.toISOString(); }); fs.writeFileSync(FILE, JSON.stringify(done, null, 1) + "\n"); console.log("done: " + ids.join(", ")); process.exit(0);
}
const SERIES = new Function(read("data/series.js") + ";return SERIES")(), STANDINGS = new Function(read("data/standings.js") + ";return STANDINGS")();
const NON = ["champs.js", "series.js", "results.js", "standings.js", "watch.js", "entries.js", "news.js"];
const tracks = fs.readdirSync(path.join(ROOT, "data")).filter(f => f.endsWith(".js") && !NON.includes(f)).map(f => { const T = []; new Function("TRACKS", read("data/" + f))(T); return T[0]; });
/* local time at the track -> UTC */
const utc = (d, hm, tz) => { const t = Date.parse(`${d}T${hm}:00Z`), p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(t).map(x => [x.type, x.value])); return 2 * t - Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`); };
const due = [];
for (const id of HAND) {
  const g = SERIES.find(s => s.id === id), races = [];
  for (const t of tracks) for (const s of t.sessions || []) if (!s.fan && g.match.test(s.n) && !/practice|qualifying|warm-?up|test/i.test(s.n)) races.push({ t: t.id, d: s.d, n: s.n, end: utc(s.d, s.e || s.s, t.tz) + (s.e ? 0 : 3 * 36e5) });
  const over = races.filter(r => NOW - r.end > 2 * 36e5 && NOW - r.end < 21 * 864e5 && r.end > Date.parse(done[id] || 0) - 2 * 36e5).sort((a, b) => a.end - b.end);
  if (over.length) due.push({ s: id, name: g.name || g.rq, races: over.map(r => `${r.d} ${r.t}: ${r.n}`), asOf: (STANDINGS.find(x => x.s === id) || {}).asOf || "no table yet" });
}
if (A.includes("--text")) { console.log(`now ${NOW.toISOString()}: ${due.length} due`); due.forEach(x => console.log(`- ${x.s}: ${x.races.join("; ")}`)); }
else console.log(JSON.stringify({ now: NOW.toISOString(), due }, null, 1));
