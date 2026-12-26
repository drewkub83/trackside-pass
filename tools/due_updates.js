#!/usr/bin/env node
/* Lists the "What to watch" updates that are due right now, for every series in the app (the schedule is the only input).
   Run by the recurring cloud routine (see CLAUDE.md "What to watch, every week"); prints JSON and exits 0, with {"due":[]} when nothing is due.
     node tools/due_updates.js [--now 2026-10-23T20:00:00Z] [--hours 48] [--ahead 8] [--text] [--results]
   Without --results it lists preview/after items (the "What to watch" routine); with --results only the "results", "headlines" and "unofficial" items
   (the "Results" routine, see CLAUDE.md).
   A due item is one (track, event, series) with the reason:
     "preview"     the series races at this track within --ahead days and has no entry at all for the event
     "after"       sessions of the series have ended (practice, qualifying, or a race that is not the last of the event) since the
                   newest entry for the event was written; listed in `sessions`
   An entry's age is its `at` stamp (ISO UTC, write it when you add the entry), else its `from` day, else its event start day.
   A session counts as ended 20 minutes after its end (results are published by then) and stays due for --hours hours (default 48).
   `suggestedFrom` (after items) is the `from` day to write: 14 hours before the newest session ended, so the entry shows for every time zone straight away.
   The last race of an event is not "due" for What to watch: results, standings and the podium game come from elsewhere.
     "entries"     a series with `gameManual` in data/series.js (IMSA) whose weekend starts within --ahead days and has no entry in data/entries.js yet: the routine
                   writes the "Pick your podium" entry list from the published entry list, then runs tools/game_odds.py for the chances
     "headlines"   a race whose result is in data/results.js without a row in HEADLINES (data/results.js), 2 to 72 hours after the series' last race of the weekend:
                   the routine appends a row of 2-4 short lines from a published race report (listed with --results, like "results")
     "refresh"     the series' NEXT event already has a preview entry, but the series raced somewhere else after that entry was written (e.g. the
                   Mexico City preview was written before the Austin race) and the race's results are in data/results.js and it ended 6 hours to 7 days
                   ago: the entry still talks about the old standings and stories, so write a NEW preview for the next event (see the routine's prompt)
     "results"     a race of a series WITHOUT automatic results (no `autoResults` in data/series.js: IMSA, Carrera Cup, F1 Academy ...)
                   ended at least 20 minutes ago (up to --hours) and data/results.js has no entry for it yet. An entry covers a race
                   when its `race` is the session's name; an older entry without `race` covers the series' last race of that event.
                   Write it from a published race report (never from live timing), with race:"<session name>". `want`: something extra this race needs. */
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..");
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };
const HL_WAIT_H = 2, HL_HOURS = 72;
const RESULTS_ONLY = process.argv.includes("--results");
const NOW = new Date(arg("--now", new Date().toISOString())), HOURS = +arg("--hours", 48), AHEAD = +arg("--ahead", 8);
const load = (f, name, pre = "") => new Function(pre + fs.readFileSync(path.join(ROOT, f), "utf8") + `;return ${name}`)();
const SERIES = load("data/series.js", "SERIES"), WATCH = load("data/watch.js", "WATCH"), RESULTS = load("data/results.js", "RESULTS"), HEADLINES = load("data/results.js", "HEADLINES");
const CHAMPS = load("data/champs.js", "CHAMPS"), MAIN = new Set(CHAMPS.filter(c => !c.viaSupport).map(c => c.guide || c.id));   // main series only get headlines (support series would cost usage for little)
const NON = ["champs.js", "series.js", "results.js", "standings.js", "watch.js", "entries.js", "news.js"];
const tracks = fs.readdirSync(path.join(ROOT, "data")).filter(f => f.endsWith(".js") && !NON.includes(f)).map(f => { const T = []; new Function("TRACKS", fs.readFileSync(path.join(ROOT, "data", f), "utf8"))(T); return T[0]; });
const kindOf = n => /qualifying/i.test(n) ? "qualifying" : /practice/i.test(n) ? "practice" : "race";
const seriesFor = n => { const s = SERIES.find(x => x.match.test(n)); return s && !s.noWatch ? s : null; };   // noWatch = guide-only series (data/series.js): never due
const addDays = (d, n) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
/* a wall-clock time in a time zone -> the UTC instant */
function at(d, hm, tz) {
  const [y, m, dd] = d.split("-").map(Number), [h, mi] = hm.split(":").map(Number), guess = Date.UTC(y, m - 1, dd, h, mi);
  const off = z => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(new Date(z)).map(x => [x.type, +x.value])); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - z; };
  let t = guess - off(guess); t = guess - off(t); return new Date(t);
}
const stamp = w => w.at ? new Date(w.at) : w.from ? new Date(w.from + "T00:00:00Z") : new Date(w.d + "T00:00:00Z");
/* two events of a track can overlap (Rolex 24 week: HSR and IMSA list the same days): a session belongs to the one that names its series and no other ("HSR Classic at the Rolex 24" names both), else one that names or supports it, else the first. Same rule in js/app.js eventOfSession */
const homeOf = (t, s, sr) => { const rank = e => sr.match.test(`${e.s} ${e.e}`) ? (SERIES.some(x => x !== sr && x.match.test(`${e.s} ${e.e}`)) ? 1 : 2) : (e.support || []).some(x => sr.match.test(x)) ? 1 : 0; return (t.events || []).filter(e => s.d >= e.d && s.d <= addDays(e.d, (e.t || 1) - 1)).sort((a, b) => rank(b) - rank(a))[0]; };
/* the series' most recent finished event: its last race and when it ended (for "refresh") */
const REFRESH_WAIT_H = 6, REFRESH_DAYS = 7, prevEvent = {};
for (const t of tracks) for (const ev of t.events || []) {
  const end = addDays(ev.d, (ev.t || 1) - 1), races = {};
  for (const s of (t.sessions || []).filter(x => !x.fan && x.d >= ev.d && x.d <= end)) { const sr = seriesFor(s.n); if (!sr || kindOf(s.n) !== "race" || homeOf(t, s, sr) !== ev) continue; const st = at(s.d, s.s, t.tz), en = s.e ? at(s.d, s.e, t.tz) : new Date(st.getTime() + 3600e3); if (!races[sr.id] || en > races[sr.id].end) races[sr.id] = { end: en, t: t.id, d: ev.d, event: ev.e }; }
  for (const [id, r] of Object.entries(races)) if (r.end < NOW && (!prevEvent[id] || r.end > prevEvent[id].end)) prevEvent[id] = r;
}
const UNOFFICIAL = JSON.parse(fs.readFileSync(path.join(ROOT, "data/unofficial.json"), "utf8"));
/* instructions carried by an "unofficial" item: the hub's "Unofficial results" and "Qualifying order" for the series whose own feed is late (F1) or absent (IMSA) */
const UNOFFICIAL_HOWTO = (key, imsa) => `Fans at the track are waiting for this order; it is shown as unofficial until the official one replaces it. `
  + (imsa ? "" : `First WebFetch https://tracksidepass.com/api/session?s=f1&date=${key.split("|")[1]} : if its "${key.split("|")[2]}" is already a list, write nothing for this item. `)
  + `Find TWO independent published reports of THIS session (right year, track, session), for example racer.com, ${imsa ? "sportscar365.com, imsa.com news, motorsportweek.com, racingnews365.com, the-race.com" : "the-race.com, crash.net, racingnews365.com, autosport.com, espn.com"}, motorsport.com. NEVER use live timing (IMSA/Alkamel scoring, Formula 1 timing), formula1.com, FIA documents, Wikipedia, social media or forums. `
  + `Write only the positions, from 1 without a gap, that BOTH reports give the same way${imsa ? ", per class (GTP, LMP2, GTD PRO, GTD; positions count from 1 inside each class; the overall order is not needed; name = the driver who set the time, or the drivers the reports name)" : " (fewer than 3: write nothing)"}. If they differ only because the newer one states a penalty or disqualification, use the newer order as far as a second report confirms it. Never guess or fill in. Take ${imsa ? "car number and team from the reports" : "car number and team from this season's newest f1 entry in data/results.js or data/entries.js; leave num out when it is not there"}. `
  + `Add ONE entry to the JSON object in data/unofficial.json: "${key}": {"race":"<short event name>","at":"<UTC now from date -u, like 2027-03-07T07:12:00Z>","sources":["<site: article title>","<second site: article title>"],"rows":[{"pos":1,"num":"<car>","name":"<driver>","team":"<team>","time":"<lap time or gap, only if both reports agree>"${imsa ? ',"cls":"<class>"' : ""}}, ...]}. `
  + `Remove entries whose date is more than 14 days old. Run node tools/validate.js, commit data/unofficial.json with the message "Unofficial: ${key} (recurring routine)", pull --rebase, push. If two reports are not out yet, write NOTHING: another run is started later. Touch nothing in data/results.js for this item.`;
/* the Rolex 24 garage (tools/garage_rolex.py) scores a car as soon as reports give its place: until the points sheet is in, the race is asked for once more, deeper than data/results.js has it */
const GARAGE = JSON.parse(fs.readFileSync(path.join(ROOT, "data/rolex-garage.json"), "utf8")), GARAGE_CARS = {}; GARAGE.cars.forEach(c => { GARAGE_CARS[c[2].toUpperCase()] = (GARAGE_CARS[c[2].toUpperCase()] || 0) + 1; });
const garageWaits = (t, ev, last) => GARAGE.id === "rolex-2027" && GARAGE.state !== "official" && t.id === GARAGE.t && last && Math.abs(Date.parse(GARAGE.lock) - last.start) < 36e5;
const GARAGE_WANT = "Fans' fantasy garages are scored from this entry: give every class in full, first to last, as deep as a published classification goes, one line per car starting with its place and car number (\"7. #31 ...\"). Use `order` for every class, also when only the first places are known; never the winner shape.";
const HOURS_PART = /\s*[—–-]\s*hours? (\d+).*$/i;   // a 24 hour race is listed in two halves split at midnight: one race here, as in js/app.js joinHalves
const ENTRIES = load("data/entries.js", "ENTRIES"), gameSeen = new Set();
/* instructions carried by an "entries" item of a series that is NOT IMSA (the routine prompt's "entries" paragraph is written for IMSA's four classes): GT World Challenge Australia and Asia */
function GT_HOWTO(sr, games) {
  return `NOT IMSA: ignore the IMSA classes and the "one entry" wording in your prompt for this item. Write the Pick your podium entries for ${sr.name} exactly like the Adelaide GT World Challenge Australia pair already in data/entries.js (copy their shape, asOf, note). `
    + (games > 1 ? `This round has ${games} races, so write ${games} entries (one game each, in this one run): Race 1 with d = the item's d (the weekend's first day), label:"Race 1", lockRace:"^Race 1 -"; Race 2 with d = the weekend's LAST day, label:"Race 2", lockRace:"^Race 2 -" (and so on). The lockRace patterns must match the race session names in the track file. ` : `Write ONE entry (d = the item's d). `)
    + `Classes and cars: exactly as the series' published entry list prints them (GT World Challenge Australia: Pro-Am, Am, Trophy; GT World Challenge Asia: use the class names of the series' own entry list, and results lines later use the same names). Source: the series' own entry list (a PDF on the series site; gt-world-challenge-asia.com or gt-world-challenge-australia.com), else a reputable report (Speedcafe, sportscar365, series press release); open it, never guess a car or driver; if the full list is not published yet write NOTHING (a later run retries). After writing the entries run python3 tools/game_odds.py <t> <day> ${sr.id} once per entry day, then node tools/validate.js. Commit message: "Pick your podium: <track> ${sr.name} entry list (recurring routine)".`;
}
const due = [];
for (const t of tracks) {
  for (const ev of t.events || []) {
    const end = addDays(ev.d, (ev.t || 1) - 1), sess = (t.sessions || []).filter(s => !s.fan && s.d >= ev.d && s.d <= end);
    const bySeries = {};
    for (const s of sess) { const sr = seriesFor(s.n); if (!sr || homeOf(t, s, sr) !== ev) continue; const st = at(s.d, s.s, t.tz);
      const half = HOURS_PART.exec(s.n), name = s.n.replace(HOURS_PART, ""), first = half && half[1] !== "1" && ((bySeries[sr.id] || {}).list || []).find(x => x.n === name);
      if (first) { first.end = at(s.d, s.e, t.tz); continue; }
      (bySeries[sr.id] = bySeries[sr.id] || { sr, list: [] }).list.push({ n: name, d: s.d, kind: kindOf(s.n), start: st, end: s.e ? at(s.d, s.e, t.tz) : new Date(st.getTime() + 3600e3) }); if (s.e && s.e <= s.s) bySeries[sr.id].list.at(-1).end = new Date(bySeries[sr.id].list.at(-1).end.getTime() + 86400e3); }
    for (const { sr, list } of Object.values(bySeries)) {
      list.sort((a, b) => a.start - b.start);
      if (!sr.autoResults) {          // races whose result nobody has written yet
        const res = RESULTS.filter(r => r.t === t.id && r.d === ev.d && r.s === sr.id), races = list.filter(x => x.kind === "race");
        const missing = races.filter((x, i) => NOW - x.end >= 20 * 60e3 && NOW - x.end <= HOURS * 3600e3 &&
          !res.some(r => r.race ? r.race === x.n : i === races.length - 1));
        if (missing.length) due.push({ t: t.id, d: ev.d, event: ev.e, s: sr.id, series: sr.name, why: "results", ...(sr.id === "weathertech" && garageWaits(t, ev, races.at(-1)) ? { want: GARAGE_WANT } : {}), sessions: missing.map(x => ({ n: x.n, kind: x.kind, ended: x.end.toISOString() })) });
      }
      if (sr.id === "f1" || sr.id === "weathertech") {   // unofficial order from race reports, from 10 minutes after the session until 6 hours after it (qualifying: until the race starts)
        const imsa = sr.id === "weathertech", races = list.filter(x => x.kind === "race"), gp = races.at(-1), quali = list.filter(x => x.kind === "qualifying" && !/sprint/i.test(x.n)), lastQ = quali.sort((a, b) => a.end - b.end).at(-1);
        const add = (x, day, field) => { const key = [sr.id, day, field].join("|"); if (NOW - x.end >= 10 * 60e3 && NOW - x.end <= 6 * 3600e3 && !UNOFFICIAL[key] && !due.some(y => y.key === key)) due.push({ t: t.id, d: ev.d, event: ev.e, s: sr.id, series: sr.name, why: "unofficial", key, howto: UNOFFICIAL_HOWTO(key, imsa), sessions: [{ n: x.n, kind: x.kind, ended: x.end.toISOString() }] }); };
        if (gp && lastQ && gp.start > NOW) add(lastQ, gp.d, "qualifying");
        if (imsa && garageWaits(t, ev, gp)) {
          const have = RESULTS.find(r => r.t === t.id && r.s === sr.id && r.d === ev.d && (!r.race || r.race === gp.n)), key = [sr.id, gp.d, "result"].join("|");
          const full = have && Object.entries(GARAGE_CARS).every(([c, n]) => { const g = have.groups.find(x => x.h.toUpperCase() === c); return g && g.order && g.order.length >= n - 2; });
          if (have && !full && !UNOFFICIAL[key] && NOW - gp.end <= 36 * 3600e3) due.push({ t: t.id, d: ev.d, event: ev.e, s: sr.id, series: sr.name, why: "unofficial", key, howto: UNOFFICIAL_HOWTO(key, true) + " This is the RACE result: look for full classifications (every car of every class), because fans' garages are scored from it. Write it only if it goes deeper than the race's entry in data/results.js.", sessions: [{ n: gp.n, kind: gp.kind, ended: gp.end.toISOString() }] });
        }
        /* a sprint weekend has two results: the Sprint's under the first day, the Grand Prix's under the last */
        if (!imsa) races.forEach((x, i) => { const rd = races.length > 1 && i === races.length - 1 ? end : ev.d; if (!RESULTS.some(r => r.t === t.id && r.s === sr.id && r.d === rd)) add(x, x.d, "result"); });
      }
      /* headlines: the race's result is in data/results.js but has no `headlines` yet (2 to 72 hours after the last race of the series that weekend, so the race reports are out) */
      { const rEnds = list.filter(x => x.kind === "race").map(x => +x.end), lastEnd = rEnds.length ? Math.max(...rEnds) : 0;
        if (MAIN.has(sr.id) && lastEnd && NOW - lastEnd >= HL_WAIT_H * 3600e3 && NOW - lastEnd <= HL_HOURS * 3600e3) {
          const need = RESULTS.filter(r => r.t === t.id && r.s === sr.id && r.d >= ev.d && r.d <= end && !HEADLINES.some(h => h[0] === [r.t, r.d, r.s, r.race || ""].join("|")));
          if (need.length) due.push({ t: t.id, d: ev.d, event: ev.e, s: sr.id, series: sr.name, why: "headlines", sessions: need.map(r => ({ n: r.race || r.event, entry: { d: r.d, race: r.race || null }, key: [r.t, r.d, r.s, r.race || ""].join("|"), ended: new Date(lastEnd).toISOString() })) });
        } }
      /* "Pick your podium" entry list for a series whose list cannot be read by a script (sr.gameManual): due from 8 days before until the race starts */
      const firstRace0 = list.find(x => x.kind === "race"), gk = t.id + "|" + sr.id + "|" + (firstRace0 ? firstRace0.start.toISOString() : "");   // overlapping events at a track (Daytona lists two) share one entry
      const gamesNeeded = Math.max(1, list.filter(x => x.kind === "race" && /^Race \d\b/.test(x.n)).length);   // a round with Race 1 and Race 2 (GT World Australia, Asia) has two games: it stays due until both entries exist
      if (sr.gameManual && firstRace0 && !gameSeen.has(gk) && ENTRIES.filter(x => x.t === t.id && x.s === sr.id && x.d >= ev.d && x.d <= end).length < gamesNeeded) {
        gameSeen.add(gk); const firstRace = firstRace0;
        if ((new Date(ev.d + "T00:00:00Z") - NOW) / 864e5 <= AHEAD && NOW < firstRace.start) due.push({ t: t.id, d: ev.d, event: ev.e, s: sr.id, series: sr.name, why: "entries", ...(sr.id === "weathertech" ? {} : { notImsa: GT_HOWTO(sr, gamesNeeded) }), sessions: list.map(x => ({ n: x.n, start: x.start.toISOString() })) });
      }
      const entries = WATCH.filter(w => w.t === t.id && w.d === ev.d && w.s === sr.id), newest = entries.map(stamp).sort((a, b) => b - a)[0] || null;
      const daysTo = (new Date(ev.d + "T00:00:00Z") - NOW) / 864e5;
      if (!entries.length && daysTo <= AHEAD && NOW <= new Date(end + "T23:59:59Z")) { due.push({ t: t.id, d: ev.d, event: ev.e, s: sr.id, series: sr.name, why: "preview", sessions: list.map(x => ({ n: x.n, start: x.start.toISOString() })) }); continue; }
      if (!entries.length) continue;       // an older event of a series nobody wrote a preview for: not worth a late entry
      const pv = prevEvent[sr.id];
      if (pv && (pv.t !== t.id || pv.d !== ev.d) && list[0].start > NOW && pv.end > newest && NOW - pv.end >= REFRESH_WAIT_H * 3600e3 && NOW - pv.end <= REFRESH_DAYS * 864e5 && RESULTS.some(r => r.s === sr.id && r.t === pv.t && r.d === pv.d)) {
        due.push({ t: t.id, d: ev.d, event: ev.e, s: sr.id, series: sr.name, why: "refresh", previous: { t: pv.t, d: pv.d, event: pv.event, ended: pv.end.toISOString() }, lastEntry: { from: entries.at(-1).from || null, at: entries.at(-1).at || null, asOf: String(entries.at(-1).asOf).slice(0, 90) }, suggestedFrom: NOW.toISOString().slice(0, 10), sessions: list.map(x => ({ n: x.n, start: x.start.toISOString() })) });
        continue;
      }
      const lastRaceIdx = list.map(x => x.kind).lastIndexOf("race");
      const done = list.filter((x, i) => NOW - x.end >= 20 * 60e3 && NOW - x.end <= HOURS * 3600e3 && x.end > newest && !(x.kind === "race" && i === lastRaceIdx));
      if (done.length) due.push({ t: t.id, d: ev.d, event: ev.e, s: sr.id, series: sr.name, why: "after", lastEntry: { from: entries.at(-1).from || null, at: entries.at(-1).at || null, asOf: String(entries.at(-1).asOf).slice(0, 90) }, suggestedFrom: new Date(Math.max(...done.map(x => +x.end)) - 14 * 3600e3).toISOString().slice(0, 10), sessions: done.map(x => ({ n: x.n, kind: x.kind, ended: x.end.toISOString() })) });
    }
  }
}
{ const keep = due.filter(x => (x.why === "results" || x.why === "headlines" || x.why === "unofficial") === RESULTS_ONLY); due.length = 0; due.push(...keep); }
due.sort((a, b) => a.d.localeCompare(b.d) || a.s.localeCompare(b.s));
if (process.argv.includes("--text")) { console.log(`now ${NOW.toISOString()}: ${due.length} due`); for (const x of due) console.log(`- ${x.t} ${x.d} ${x.s} (${x.why}): ${x.sessions.map(s => s.n).join("; ")}`); }
else console.log(JSON.stringify({ now: NOW.toISOString(), ...(RESULTS_ONLY || !due.length ? {} : { usage: "Keep this run small, the owner's plan has a usage limit: at most 12 searches and page reads per item. If two searches show that a session's results or an entry list are not published yet, leave that item at once: another run is started later (that is what \"the next hourly run\" in your prompt means now)." }), due }, null, 1));
