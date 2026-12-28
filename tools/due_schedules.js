#!/usr/bin/env node
/* Lists the race weekends whose session times need work. Run by the cloud routine "Trackside Pass: Schedule check" (tools/routines/schedule.md); prints
   JSON and exits 0, with {"due":[]} when there is nothing to do.
     node tools/due_schedules.js [--now 2026-10-28T14:00:00Z] [--ahead 21] [--text]
     node tools/due_schedules.js --checked <track> <event day>   after comparing a weekend with the official timetable: remembers it in schedule_checks.json
   A due item is one (track, event) that starts within --ahead days or is on now:
     why "missing"  a main series (a CHAMPS entry that is not viaSupport) or a support series named in the event's `support` has no session in data/<track>.js
     why "verify"   the times are there but may have changed since they were written: compared once within 10 days of the start and once more in the last 2 days
   Series a script writes and keeps current (AUTO) are left out, except that missing times are asked for from 6 days before the start.
   `late` is true from 3 days before the start with times missing: the routine then says so in its answer so the owner can look.
   Venues that are only a `stops` entry in data/champs.js ("Map coming soon") have no track file, so they are not listed here. */
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..");
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };
const NOW = new Date(arg("--now", new Date().toISOString())), AHEAD = +arg("--ahead", 21);
const CHECKS = process.env.ROUTINE_CHECKS || path.join(ROOT, "tools/schedule_checks.json"), checks = JSON.parse(fs.readFileSync(CHECKS, "utf8"));
const SERIES = new Function(fs.readFileSync(path.join(ROOT, "data/series.js"), "utf8") + ";return SERIES")();
const CHAMPS = new Function(fs.readFileSync(path.join(ROOT, "data/champs.js"), "utf8") + ";return CHAMPS")();
const NON = ["champs.js", "series.js", "results.js", "standings.js", "watch.js", "entries.js", "news.js"];
const tracks = fs.readdirSync(path.join(ROOT, "data")).filter(f => f.endsWith(".js") && !NON.includes(f)).map(f => { const T = []; new Function("TRACKS", fs.readFileSync(path.join(ROOT, "data", f), "utf8"))(T); return T[0]; });
const addDays = (d, n) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const inChamp = (c, e) => { const hay = c.viaSupport ? (e.support || []).join(" | ") : (e.s || ""); return c.match.test(hay) && !(c.skip && c.skip.test(hay)); };
const AUTO = new Set(["motogp", "moto2", "moto3", "nascar", "oreilly", "trucks", "f1"]);   // tools/motogp_update.py and tools/session_times.py write these
const guide = Object.fromEntries(CHAMPS.map(c => [c.id, (SERIES.find(s => s.id === c.guide) || {}).match || c.match]));   // what the app itself matches sessions with: IMSA's say "WeatherTech", never "IMSA"
if (process.argv.includes("--checked")) {
  const [t, d] = process.argv.slice(process.argv.indexOf("--checked") + 1), T = tracks.find(x => x.id === t);
  if (!T || !(T.events || []).some(e => e.d === d)) { console.error(`no event at ${t} on ${d}`); process.exit(1); }
  checks[`${t}|${d}`] = NOW.toISOString(); const old = new Date(NOW - 60 * 864e5).toISOString();
  fs.writeFileSync(CHECKS, JSON.stringify(Object.fromEntries(Object.entries(checks).filter(([, v]) => v > old).sort()), null, 1) + "\n"); console.log(`checked ${t} ${d}`); process.exit(0);
}
const due = [], today = NOW.toISOString().slice(0, 10);
for (const t of tracks) for (const ev of t.events || []) {
  const end = addDays(ev.d, (ev.t || 1) - 1), daysTo = Math.round((new Date(ev.d + "T00:00:00Z") - new Date(today + "T00:00:00Z")) / 864e5);
  if (daysTo > AHEAD || end < today) continue;
  const sess = (t.sessions || []).filter(s => s.d >= ev.d && s.d <= end);
  const has = c => sess.some(s => !s.fan && guide[c.id].test(s.n)), auto = c => AUTO.has(c.id) && daysTo > 6;
  const main = CHAMPS.filter(c => !c.viaSupport && inChamp(c, ev)), sup = CHAMPS.filter(c => c.viaSupport && inChamp(c, ev));
  const full = c => has(c) && sess.some(s => guide[c.id].test(s.n) && /practice|qualif/i.test(s.n));   // a race alone (its start is announced months ahead) is not a timetable
  const missMain = main.filter(c => !full(c) && !auto(c)), missSup = sup.filter(c => !has(c) && !auto(c));
  /* times somebody typed in; the two looks are 10 days and 2 days before the start */
  const typed = sess.filter(s => !CHAMPS.some(c => AUTO.has(c.id) && guide[c.id].test(s.n))), seen = Date.parse(checks[`${t.id}|${ev.d}`] || 0), look = n => Date.parse(ev.d + "T00:00:00Z") - n * 864e5 - 432e5;
  const missing = missMain.length || missSup.length, verify = typed.length && [10, 2].some(n => daysTo <= n && seen < look(n));
  if (!missing && !verify) continue;
  due.push({ why: missing ? "missing" : "verify", t: t.id, tz: t.tz, d: ev.d, end, event: ev.e, days: daysTo, series: missMain.map(c => ({ id: c.id, name: c.name, full: c.full })),
    support: missSup.map(c => ({ id: c.id, name: c.name, full: c.full })), late: !!missing && daysTo <= 3, sessions: typed.map(s => `${s.d} ${s.s}${s.e ? "-" + s.e : ""} ${s.n}`) });
}
due.sort((a, b) => a.d.localeCompare(b.d) || a.t.localeCompare(b.t));
if (process.argv.includes("--text")) { console.log(`now ${NOW.toISOString()}: ${due.length} due`); for (const x of due) console.log(`- ${x.t} ${x.d} (${x.days}d${x.late ? ", LATE" : ""}) ${x.event}: ${x.why === "verify" ? "compare " + x.sessions.length + " times" : x.series.length ? x.series.map(s => s.name).join(", ") : "(main series written)"}${x.support.length ? " + " + x.support.map(s => s.name).join(", ") : ""}`); }
else console.log(JSON.stringify({ now: NOW.toISOString(), due }, null, 1));
