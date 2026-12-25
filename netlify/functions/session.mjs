/* Qualifying order and race classification for a race weekend, read from the series' own published results and returned as small JSON:
   Formula 1 from the Jolpica F1 API (api.jolpi.ca, an Ergast-compatible mirror of the FIA's published results), IndyCar from INDYCAR's results service
   (www.indycar.com/api/results, the one tools/indycar_update.py uses), F1 Academy from the series' own results pages (their embedded page data says whether a result is
   official), Porsche Carrera Cup North America from the series' results page (porschecarreracup.us/results), FIA Formula 2 and Formula 3 from their race pages, the FIA World Endurance Championship from fiawec.com's session results pages (one list per class),
   NASCAR (Cup, O'Reilly, Trucks) from the weekend files nascar.com's race pages use, MotoGP from its results service, INDY NXT from INDYCAR's service. The app uses it for the Race Day hub's "Starting grid" card and for "Unofficial results" in the minutes
   before our own data/results.js entry (written by tools/f1_update.py) exists. It only fetches that one host; the answer is cached for 30 s so many
   phones cost one request. GET /api/session?s=f1&date=2026-10-25 (the race day in the track's own time zone; the race is matched within one day,
   because Jolpica dates a night race by its UTC day). Nothing is stored. */
const JOLPICA = "https://api.jolpi.ca/ergast/f1/";
const UA = { "user-agent": "Mozilla/5.0 (Trackside Pass results reader)" };
let why = "";   // the last failure, so an unreachable feed says why instead of "no race"
const get = async (path) => { try { const r = await fetch(JOLPICA + path, { headers: UA }); if (!r.ok) { why = `feed answered ${r.status}`; return null; } return await r.json(); } catch (e) { why = "feed unreachable: " + String(e).slice(0, 80); return null; } };
const day = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 864e5;
/* the same short names and team names as tools/f1_update.py (and formula1.com), so the cards read like our own results */
const TEAMS = { "Red Bull": "Red Bull Racing", "RB F1 Team": "Racing Bulls", "Alpine F1 Team": "Alpine", "Haas F1 Team": "Haas", "Cadillac F1 Team": "Cadillac" }, NAMES = { "Andrea Kimi Antonelli": "Kimi Antonelli" };
const team = (n) => TEAMS[n] || n, who = (d) => { const n = `${d.givenName} ${d.familyName}`; return NAMES[n] || n; };

/* the items on `date`, else on the nearest day within one */
const near = (list, dateOf, date) => { const gap = (x) => Math.abs(day(dateOf(x)) - day(date)), best = Math.min(...list.map(gap)); return best <= 1 ? list.filter((x) => gap(x) === best) : []; };

const HEAD = { "content-type": "application/json", "access-control-allow-origin": "*", "cache-control": "public, max-age=20", "netlify-cdn-cache-control": "public, max-age=30, stale-while-revalidate=60" };
const reply = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: HEAD });

async function f1(date) {
  const year = date.slice(0, 4), sched = await get(`${year}.json`), races = (sched && sched.MRData.RaceTable.Races) || [];
  const race = races.find((r) => Math.abs(day(r.date) - day(date)) <= 1);
  if (!race) return reply({ error: why || "no race on that day" }, why ? 502 : 404);
  /* a sprint weekend: asking for the Sprint's own day returns the Sprint classification as the "result" (the Sprint game and the hub's results card use that key) */
  if (race.Sprint && race.Sprint.date === date) {
    const sp = await get(`${year}/${race.round}/sprint.json`), sr = sp && sp.MRData.RaceTable.Races[0] && sp.MRData.RaceTable.Races[0].SprintResults;
    return reply({ s: "f1", season: year, round: +race.round, race: race.raceName + " (Sprint)", date, fetchedAt: new Date().toISOString(), qualifying: null,
      result: sr && sr.length ? sr.map((x) => ({ pos: x.positionText, num: x.number, name: who(x.Driver), team: team(x.Constructor.name), grid: x.grid, time: (x.Time && x.Time.time) || "", status: x.status, laps: x.laps })) : null });
  }
  const [q, r] = await Promise.all([get(`${year}/${race.round}/qualifying.json`), get(`${year}/${race.round}/results.json`)]);
  const qr = q && q.MRData.RaceTable.Races[0] && q.MRData.RaceTable.Races[0].QualifyingResults, rr = r && r.MRData.RaceTable.Races[0] && r.MRData.RaceTable.Races[0].Results;
  return reply({
    s: "f1", season: year, round: +race.round, race: race.raceName, date: race.date, fetchedAt: new Date().toISOString(),
    qualifying: qr && qr.length ? qr.map((x) => ({ pos: +x.position, num: x.number, name: who(x.Driver), team: team(x.Constructor.name), time: x.Q3 || x.Q2 || x.Q1 || "", seg: x.Q3 ? "Q3" : x.Q2 ? "Q2" : "Q1" })) : null,
    result: rr && rr.length ? rr.map((x) => ({ pos: x.positionText, num: x.number, name: who(x.Driver), team: team(x.Constructor.name), grid: x.grid, time: (x.Time && x.Time.time) || "", status: x.status, laps: x.laps })) : null,
  });
}

/* IndyCar: the season's events and their sessions come from SeasonDropDown, each session's classification from EventsSessionDetails. A session's date is only in its
   details, so the date -> event map is built once (all race sessions of the year, in parallel) and kept for 30 minutes. Qualifying: "Combined Qualifying" when it exists,
   else the qualifying session with the most cars (an oval's single session, the Indy 500's days). */
const INDY = "https://www.indycar.com/api/results/", INDY_SID = { indycar: "b856a4f1-e85c-4fac-8c36-fd58d962227a", indynxt: "09341e09-3216-4f89-a45f-db697d72ee13" };
const iget = async (path) => { try { const r = await fetch(INDY + path, { headers: UA }); return r.ok ? await r.json() : null; } catch (_) { return null; } };
const mdy = (v) => { const [m, d, y] = String(v).split("/").map(Number); return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`; };
const lap = (v) => (v ? String(v).replace(/^0+(?=\d:)/, "").replace(/^00:/, "").replace(/^0(?=\d:)/, "").replace(/(\.\d{3})\d+$/, "$1") : "");
const clock = (v) => (v ? String(v).replace(/^0(?=\d:)/, "").replace(/^00:/, "").replace(/(\.\d{3})\d+$/, "$1") : "");
async function indycarEvents(s, year) {
  const c = (globalThis.__indy ||= {}), ck = s + year;
  if (c[ck] && Date.now() - c[ck].t < 30 * 60000) return c[ck].list;
  const seasons = await iget(`SeasonDropDown?id=${INDY_SID[s]}`), yr = seasons && seasons.find((x) => x.Year === year);
  if (!yr) return null;
  const list = (await Promise.all(yr.Events.map(async (ev) => { const race = ev.Sessions.find((x) => x.SessionName === "Race"); if (!race) return null; const d = await iget(`EventsSessionDetails?id=${race.EventsSessionID}`); return d && d.SessionDate ? { ev, raceId: race.EventsSessionID, date: mdy(d.SessionDate) } : null; }))).filter(Boolean);
  c[ck] = { t: Date.now(), list }; return list;
}
async function indycar(s, date) {
  const list = await indycarEvents(s, date.slice(0, 4));
  if (!list) return reply({ error: "INDYCAR results unreachable" }, 502);
  const hit = near(list, (x) => x.date, date)[0];   // the nearest day: INDY NXT races on Saturday and Sunday as two events
  if (!hit) return reply({ error: "no race on that day" }, 404);
  const qs = hit.ev.Sessions.filter((x) => /qualif/i.test(x.SessionName));
  const qd = await Promise.all(qs.map(async (x) => ({ x, d: await iget(`EventsSessionDetails?id=${x.EventsSessionID}`) })));
  const qBest = qd.filter((y) => y.d && y.d.records && y.d.records.length).sort((a, b) => (b.x.SessionName === "Combined Qualifying") - (a.x.SessionName === "Combined Qualifying") || b.d.records.length - a.d.records.length || +b.x.EventsSessionID - +a.x.EventsSessionID)[0];
  const rd = await iget(`EventsSessionDetails?id=${hit.raceId}`), rrec = rd && rd.records && rd.records.filter((x) => x.PositionFinish);
  const who2 = (x) => x.DriverName || `${x.FirstName} ${x.LastName}`;
  return reply({
    s, season: date.slice(0, 4), race: hit.ev.EventName, date: hit.date, fetchedAt: new Date().toISOString(),
    qualifying: qBest ? qBest.d.records.filter((x) => x.PositionFinish).sort((a, b) => a.PositionFinish - b.PositionFinish).map((x) => ({ pos: x.PositionFinish, num: x.CarNumber, name: who2(x), team: x.TeamName, time: lap(x.BestLapTime) || (x.SpeedAvgFormatted ? `${x.SpeedAvgFormatted} mph` : "") })) : null,
    result: rrec && rrec.length ? rrec.sort((a, b) => a.PositionFinish - b.PositionFinish).map((x) => {
      const diff = /^\d/.test(x.Difference || "") ? "+" + String(x.Difference).replace(/^0(?=\d:)/, "").replace(/^00:/, "").replace(/(\.\d{3})\d+$/, "$1") : x.LapsDown > 0 && x.LapsComplete > 0 ? `+${x.LapsDown} lap${x.LapsDown > 1 ? "s" : ""}` : "";
      return { pos: String(x.PositionFinish), num: x.CarNumber, name: who2(x), team: x.TeamName, grid: x.PositionStart ? String(x.PositionStart) : "", time: x.PositionFinish === 1 ? clock(x.ElapsedTime) : diff, status: x.Status || "", laps: String(x.LapsComplete ?? "") };
    }) : null,
  });
}


/* NASCAR: the weekend file of the race page (practice and qualifying runs, and the race classification), never the live feed. The race counts as finished only when the file has a total race
   time and a margin of victory: NASCAR fills in lap counts before a race is run. `inspection_complete` is NASCAR's own word that the result stands. */
const NAS = "https://cf.nascar.com/cacher/", NAS_SERIES = { nascar: 1, oreilly: 2, trucks: 3 };
const jget = async (url) => { try { const r = await fetch(url, { headers: UA }); return r.ok ? await r.json() : null; } catch (_) { return null; } };
async function nascar(s, date, name) {
  const n = NAS_SERIES[s], year = date.slice(0, 4), cal = await jget(`${NAS}${year}/race_list_basic.json`);
  if (!cal) return reply({ error: "NASCAR race list unreachable" }, 502);
  const same = near(cal[`series_${n}`] || [], (r) => r.race_date, date).sort((a, b) => a.race_id - b.race_id), no = +(/\b([1-9])\b/.exec(name) || [])[1];
  const race = same.length > 1 ? same[no - 1] : same[0];   // two races on one day (the Daytona Duels): by number, or not at all
  if (!race) return reply({ error: "no race on that day" }, 404);
  const f = await jget(`${NAS}${year}/${n}/${race.race_id}/weekend-feed.json`), w = f && f.weekend_race && f.weekend_race[0];
  if (!w) return reply({ error: "not published yet" }, 404);
  const pos = (rows) => (rows || []).filter((x) => x.finishing_position > 0).sort((a, b) => a.finishing_position - b.finishing_position);
  const rows = pos(w.results), done = /[1-9]/.test(w.total_race_time || "") && !!w.margin_of_victory && rows.length >= 20, teams = new Map((w.results || []).map((x) => [x.car_number, x.team_name]));
  /* qualifying in rounds (Daytona): the final round's order first, then whoever only ran round 1 */
  const seen = new Set(), q = (f.weekend_runs || []).filter((x) => x.run_type === 2).sort((a, b) => /final/i.test(b.run_name) - /final/i.test(a.run_name)).flatMap((x) => pos(x.results)).filter((x) => !seen.has(x.car_number) && seen.add(x.car_number));
  const gap = (x) => (x.finishing_position === 1 ? w.total_race_time : x.finishing_status && x.finishing_status !== "Running" ? x.finishing_status : x.diff_laps ? `+${Math.abs(x.diff_laps)} lap${Math.abs(x.diff_laps) > 1 ? "s" : ""}` : x.diff_time ? `+${(Math.abs(x.diff_time) / 1000).toFixed(3)}` : "");   // diff_time is in thousandths
  return reply({
    s, season: year, race: sp(race.race_name), date, fetchedAt: new Date().toISOString(),
    qualifying: q.length ? q.map((x, i) => ({ pos: i + 1, num: x.car_number, name: x.driver_name, team: teams.get(x.car_number) || "", time: x.best_lap_time > 0 ? x.best_lap_time.toFixed(3) : "" })) : null,
    result: done ? rows.map((x) => ({ pos: String(x.finishing_position), num: x.car_number, name: x.driver_fullname, team: x.team_name, grid: x.starting_position ? String(x.starting_position) : "", time: gap(x), status: "", laps: String(x.laps_completed ?? "") })) : null, resultOfficial: done ? !!w.inspection_complete : undefined,
  });
}

/* MotoGP: the results service motogp.com is drawn from. The order for the grid is Qualifying 2, then whoever went out in Qualifying 1; the Sprint and the Grand Prix are told apart by the session's name. */
const MOTO = "https://api.pulselive.motogp.com/motogp/v1/results/", MOTO_CAT = "e8c110ad-64aa-4e8e-8a86-f2f152f6a942";
async function motogp(date, name) {
  const year = +date.slice(0, 4), season = ((await jget(MOTO + "seasons")) || []).find((x) => x.year === year);
  const evs = season && (await jget(`${MOTO}events?seasonUuid=${season.id}&isFinished=true`)); if (!evs) return reply({ error: "MotoGP results unreachable" }, 502);
  const ev = evs.find((e) => !e.test && e.date_start <= date && date <= e.date_end); if (!ev) return reply({ error: "no round on that day" }, 404);
  const ss = ((await jget(`${MOTO}sessions?eventUuid=${ev.id}&categoryUuid=${MOTO_CAT}`)) || []).filter((x) => x.status === "FINISHED");
  const order = async (x) => ((x && ((await jget(`${MOTO}session/${x.id}/classification?test=false`)) || {}).classification) || []).slice().sort((a, b) => (a.position || 99) - (b.position || 99));
  const [r, q2, q1] = await Promise.all([ss.find((x) => x.type === (/^sprint/i.test(name) ? "SPR" : "RAC")), ss.find((x) => x.type === "Q" && x.number === 2), ss.find((x) => x.type === "Q" && x.number === 1)].map(order));
  const who = (x) => ({ num: String(x.rider.number), name: x.rider.full_name, team: x.team.name }), top = new Set(q2.map((x) => x.rider.number)), lapT = (v) => String(v || "").replace(/^0/, "");
  const g = (x) => (x.position === 1 ? x.time || "" : !x.position ? "Not classified" : +(x.gap && x.gap.lap) ? `+${x.gap.lap} lap${+x.gap.lap > 1 ? "s" : ""}` : x.gap && x.gap.first ? "+" + x.gap.first : "");
  return reply({
    s: "motogp", season: String(year), race: sp(ev.name).toLowerCase().replace(/(^|\s)(?!of |the |and |de )\S/g, (c) => c.toUpperCase()), date, fetchedAt: new Date().toISOString(),
    qualifying: q2.length ? [...q2, ...q1.filter((x) => !top.has(x.rider.number))].map((x, i) => ({ pos: i + 1, ...who(x), time: lapT(x.best_lap && x.best_lap.time) })) : null,
    result: r.filter((x) => x.position).length >= 10 ? r.map((x) => ({ pos: x.position ? String(x.position) : "", ...who(x), grid: "", time: g(x), status: "", laps: String(x.total_laps ?? "") })) : null,
  });
}

/* F1 Academy: every results page (/Racing-Series/Results?raceid=N) carries the whole season's race list and that round's sessions as page data, with a flag for official results.
   The race is found by date; the race session by name ("Opening Race", "Reverse Grid Race", "Feature Race") or, failing that, by day; the qualifying order is "Qualifying 1"
   (the Feature Race grid is the final classification of the qualifying session; "Qualifying 2" ranks second-fastest laps and sets the Opening Race grid). */
const FA = "https://www.f1academy.com/Racing-Series/";
const page = async (url) => { try { const r = await fetch(url, { headers: UA }); return r.ok ? await r.text() : ""; } catch (_) { return ""; } };
const nextData = (h) => { const m = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(h); try { return m ? JSON.parse(m[1]).props.pageProps.pageData : null; } catch (_) { return null; } };
const sp = (v) => String(v || "").replace(/\s+/g, " ").trim();
/* the series' own pages mix "janne stiak", "tyler MAXSON" and "Tyler Maxson": capitalise only words that are all lower or all upper case, so "McCann" and "van Berlo" survive */
const cap = (v) => sp(v).split(" ").map((w) => (w === w.toLowerCase() || w === w.toUpperCase() ? w.toLowerCase().replace(/(^|[-'])([a-z])/g, (_, a, b) => a + b.toUpperCase()) : w)).join(" ");
async function f1academy(date, name) {
  const cal = await page(FA + "Calendar"), ids = [...cal.matchAll(/Results\?raceid=(\d+)/g)].map((m) => m[1]);
  if (!ids.length) return reply({ error: "F1 Academy calendar unreachable" }, 502);
  let d = nextData(await page(`${FA}Results?raceid=${ids[0]}`)); if (!d) return reply({ error: "F1 Academy results unreachable" }, 502);
  const race = (d.SeasonRaces || []).find((r) => Math.abs(day(r.RaceStartDate) - day(date)) <= 3 && date >= r.RaceStartDate.slice(0, 10) && date <= r.RaceEndDate.slice(0, 10)) || (d.SeasonRaces || []).find((r) => date >= r.RaceStartDate && date <= r.RaceEndDate);
  if (!race) return reply({ error: "no round on that day" }, 404);
  if (String(d.RaceId) !== String(race.RaceId)) { d = nextData(await page(`${FA}Results?raceid=${race.RaceId}`)); if (!d) return reply({ error: "F1 Academy results unreachable" }, 502); }
  const sess = d.SessionResults || [], rows = (x) => (x.Results || []).filter((r) => r.FinishPosition || r.DisplayFinishPosition);
  const raceSess = sess.filter((x) => x.SessionType === "RESULT");
  const nm = String(name || "").toLowerCase(), pick = raceSess.find((x) => nm && nm.includes(x.SessionName.toLowerCase())) || raceSess.filter((x) => String(x.SessionStartTime).slice(0, 10) === date).pop();
  const q = sess.find((x) => x.SessionName === "Qualifying 1") || sess.find((x) => x.SessionType === "QUALIFYING");
  const one = (r) => ({ num: String(r.CarNumber), name: sp(`${r.DriverForename} ${r.DriverSurname}`), team: r.TeamName });
  return reply({
    s: "f1academy", season: String(d.SeasonName || date.slice(0, 4)), race: pick ? pick.SessionName : "Race", date, fetchedAt: new Date().toISOString(),
    qualifying: q && rows(q).length ? rows(q).map((r) => ({ pos: r.FinishPosition, ...one(r), time: sp(r.TimeOrFinishReason) })) : null, qualifyingOfficial: q ? !!q.ResultsAreOfficial : undefined,
    result: pick && rows(pick).length ? rows(pick).map((r) => ({ pos: String(r.DisplayFinishPosition || r.FinishPosition), ...one(r), grid: "", time: r.FinishPosition === 1 ? sp(r.TimeOrFinishReason) : (/^\d/.test(r.Gap || "") ? "+" + sp(r.Gap) : sp(r.ResultStatus || r.TimeOrFinishReason)), status: sp(r.ResultStatus), laps: String(r.LapsCompleted ?? "") })) : null, resultOfficial: pick ? !!pick.ResultsAreOfficial : undefined,
  });
}

/* Porsche Carrera Cup North America: one WordPress page holds every round of every season, each with Practice / Qualifying / Race tables whose columns vary a little from round to round
   (names are matched case-insensitively). The round is found by track and year, the race by the number in the session name ("Race 1 of 2" -> "Race 1"). */
const PCC_TRACKS = { daytona: "daytona", sebring: "sebring", "long-beach": "long-beach", miami: "miami", "watkins-glen": "watkins", "road-america": "road-america", indianapolis: "indianapolis", "road-atlanta": "road-atlanta", cota: "americas" };
async function carrera(date, name, track) {
  const key = PCC_TRACKS[track]; if (!key) return reply({ error: "unknown track" }, 400);
  const h = await page("https://porschecarreracup.us/results/"); if (!h) return reply({ error: "Carrera Cup results unreachable" }, 502);
  const year = date.slice(0, 4), start = [...h.matchAll(/<div class="result-content" data-season="(\d+)" data-name="([^"]+)">/g)].find((m) => m[1] === year && m[2].includes(key));
  if (!start) return reply({ error: "no round there that year" }, 404);
  const from = start.index, next = h.indexOf('<div class="result-content"', from + 10), blk = h.slice(from, next > 0 ? next : h.length);
  const clean = (v) => String(v).replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#0?39;|&rsquo;/g, "'").replace(/&[a-z]+;/g, " ").replace(/\s+/g, " ").trim();
  const parts = [...blk.matchAll(/<li class="part-link[^"]*" data-target-part="([^"]+)">([^<]+)<\/li>/g)].map((m) => {
    const c = new RegExp(`<div class="content[^"]*" id="${m[1]}">([\\s\\S]*?)(?=<div class="content[^"]*" id=|$)`).exec(blk), tb = c ? c[1] : "", hdr = [...tb.matchAll(/<th class="column-\d+">([\s\S]*?)<\/th>/g)].map((x) => clean(x[1]).toLowerCase());
    const rows = [...tb.matchAll(/<tr class="row-\d+">([\s\S]*?)<\/tr>/g)].map((r) => { const cells = [...r[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((x) => clean(x[1])); const o = {}; hdr.forEach((k, i) => { o[k] = cells[i]; }); return o; }).filter((o) => /^\d+$/.test(o.pos || o.position || ""));
    return { name: clean(m[2]), rows };
  });
  const rn = /race\s*(\d)/i.exec(name || ""), racePart = (rn && parts.find((p) => new RegExp(`^race\\s*${rn[1]}\\b`, "i").test(p.name))) || null, qPart = parts.find((p) => /^qualifying/i.test(p.name));
  const get = (o, ...ks) => { for (const k of ks) if (o[k] !== undefined && o[k] !== "") return o[k]; return ""; };
  const map = (o) => ({ pos: get(o, "pos", "position"), num: get(o, "number", "no", "car"), name: cap(`${get(o, "first name")} ${get(o, "last name")}`) || cap(get(o, "driver")), team: sp(get(o, "team")), cls: cap(get(o, "class")) });
  return reply({
    s: "carrera", season: year, race: `Porsche Carrera Cup North America${racePart ? ": " + racePart.name : ""}`, date, fetchedAt: new Date().toISOString(),
    qualifying: qPart && qPart.rows.length ? qPart.rows.map((o) => ({ ...map(o), time: get(o, "time") })) : null,
    result: racePart && racePart.rows.length ? racePart.rows.map((o, i) => { const g = get(o, "gap_first", "gap"); return { ...map(o), grid: "", time: i === 0 ? "" : /^[+\d]/.test(g) ? (g.startsWith("+") ? g : "+" + g) : g, status: "", laps: "" }; }) : null,
  });
}

/* FIA Formula 2 / Formula 3: a round's page (fiaformula2.com/en/racing/<year>/<venue>) embeds every session's start time and, for the LATEST completed session only, its results
   (Next.js page data, `"results":[...]` inside the session object, each row with a `version`). So the answer for an earlier session comes from a small memory kept in the edge cache
   for 4 days each time the page is read (the app reads it while the hub is open); a session nobody saw while it was the latest has no results here. F3 qualifies in two groups
   ("Qualifying 1" / "Qualifying 2"): the order combines the groups that were seen, fastest first. The venue slug comes from the app's track id. */
const FIA_SLUG = { bahrain: "sakhir", jeddah: "jeddah", melbourne: "melbourne", montreal: "montreal", monaco: "monte-carlo", "red-bull-ring": "spielberg", silverstone: "silverstone", monza: "monza", madrid: "madrid", baku: "baku", istanbul: "istanbul", "mexico-city": "mexico-city", lusail: "lusail", "yas-marina": "yas-marina", "spa-francorchamps": "spa-francorchamps", hungaroring: "budapest", "barcelona-catalunya": "barcelona", miami: "miami-gardens" };
const jsonAt = (t, i) => { let d = 0, str = false, esc = false; for (let k = i; k < t.length; k++) { const c = t[k]; if (str) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === '"') str = false; continue; } if (c === '"') str = true; else if (c === "{") d++; else if (c === "}" && --d === 0) return t.slice(i, k + 1); } return ""; };
const rscText = (h) => [...h.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)].map((m) => { try { return JSON.parse(m[1]); } catch (_) { return ""; } }).join("");
const memoUrl = (k) => new Request("https://tracksidepass.com/__memo/" + encodeURIComponent(k));
const memoPut = async (k, v) => { try { await caches.default.put(memoUrl(k), new Response(JSON.stringify(v), { headers: { "cache-control": "public, max-age=345600" } })); } catch (_) {} };
const memoGet = async (k) => { try { const r = await caches.default.match(memoUrl(k)); return r ? await r.json() : null; } catch (_) { return null; } };
const fiaTime = (x) => x.lapTime || x.bestLapTime || x.qualifyingTime || x.time || x.raceTime || "";
async function fia(kind, date, name, track) {
  const slug = FIA_SLUG[track]; if (!slug) return reply({ error: "unknown venue" }, 400);
  const host = kind === "f2" ? "https://www.fiaformula2.com" : "https://www.fiaformula3.com", year = date.slice(0, 4);
  const h = await page(`${host}/en/racing/${year}/${slug}`); if (!h) return reply({ error: "results page unreachable" }, 502);
  const p = rscText(h), sessions = [];
  for (const m of p.matchAll(/\{"session":"/g)) { try { const o = JSON.parse(jsonAt(p, m.index)); if (o && o.sessionType) sessions.push(o); } catch (_) {} }
  if (!sessions.length) return reply({ error: "no sessions on that page" }, 404);
  const rowOf = (x) => ({ pos: String(x.positionValue || x.positionNumber || ""), num: String(x.racingNumber || ""), name: sp(`${x.driverFirstName} ${x.driverLastName}`), team: sp(x.teamName), time: fiaTime(x), gap: x.gapToLeader, status: x.completionStatusCode, laps: String(x.lapsCompleted ?? ""), final: x.version === "Final" });
  for (const o of sessions) {   // remember each session's results the moment it is the one the page carries
    const k = `fia|${kind}|${year}|${o.meetingSessionKey}`;
    if (Array.isArray(o.results) && o.results.length) { o.rows = o.results.map(rowOf); await memoPut(k, o.rows); } else { o.rows = await memoGet(k); }
  }
  const dayOf = (o) => String(o.startTime).slice(0, 10), nm = String(name || "").toLowerCase();
  const races = sessions.filter((o) => o.sessionType === "Race"), race = races.find((o) => nm && nm.includes(String(o.shortName).toLowerCase())) || races.filter((o) => dayOf(o) === date).pop();
  const qs = sessions.filter((o) => o.sessionType === "Qualifying" && o.rows && o.rows.length);
  let qrows = null; if (qs.length) { qrows = qs.flatMap((o) => o.rows); if (qs.length > 1 || qrows.some((r, i) => i && r.pos === "1")) qrows.sort((a, b) => String(a.time).localeCompare(String(b.time), undefined, { numeric: true })); qrows = qrows.map((r, i) => ({ ...r, pos: qs.length > 1 ? i + 1 : r.pos })); }
  const rr = race && race.rows;
  return reply({
    s: kind, season: year, race: race ? race.shortName : "Race", date, fetchedAt: new Date().toISOString(),
    qualifying: qrows && qrows.map((r) => ({ pos: r.pos, num: r.num, name: r.name, team: r.team, time: r.time })), qualifyingOfficial: qs.length ? qs.every((o) => o.rows.every((r) => r.final)) : undefined,
    result: rr && rr.length ? rr.map((r, i) => ({ pos: r.pos, num: r.num, name: r.name, team: r.team, grid: "", time: i === 0 ? r.time : (r.gap && r.gap !== "0" ? "+" + r.gap : r.status && r.status !== "OK" ? r.status : r.time), status: r.status === "OK" ? "" : r.status, laps: r.laps })) : null, resultOfficial: rr && rr.length ? rr.every((r) => r.final) : undefined,
  });
}

/* FIA World Endurance Championship: the race page (fiawec.com/en/race/<event>-<year>) links every session's results page (/en/page/resultats-1?raceId=N&sessionId=M), a plain table
   for ONE class (the page header says "Hypercar - Final" or "LMGT3 - Provisional"-style). The qualifying order of a class is its Hyperpole result for the top places, then the rest of
   its Qualifying result; the race result comes from the race summary page (/en/race/summary/<id>, both classes) once it exists, else the race session page (the class it shows).
   Rows carry `cls`. The event page is found from the track and the year. */
const WEC = "https://www.fiawec.com";
const WEC_KEY = { monza: "monza", lusail: "qatar", imola: "imola", silverstone: "silverstone", "spa-francorchamps": "spa", interlagos: "sao-paulo", cota: "lone-star", bahrain: "bahrain", fuji: "fuji", "le-mans": "le-mans", "barcelona-catalunya": "barcelona" };
const cell = (c) => sp(String(c).replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#0?39;/g, "'").replace(/&[a-z]+;/g, " "));
const wecTables = (h) => [...h.matchAll(/<table[\s\S]*?<\/table>/g)].map((m) => {
  const rows = [...m[0].matchAll(/<tr[\s\S]*?<\/tr>/g)].map((tr) => [...tr[0].matchAll(/<t[dh][\s\S]*?<\/t[dh]>/g)].map((c) => cell(c[0])));
  const hd = [...h.slice(Math.max(0, m.index - 600), m.index).matchAll(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/g)].pop();
  return { head: hd ? cell(hd[1]) : "", rows };
});
const wecRows = (rows, cls) => { const h = rows[0] || [], ip = h.indexOf("Pos."), inn = h.indexOf("N°"), it = h.findIndex((x) => /^Team/.test(x)), ib = h.indexOf("Best lap"), ig = h.indexOf("Gap"); if (ip < 0 || inn < 0 || it < 0) return [];
  return rows.slice(1).filter((r) => /^\d+$/.test(r[ip] || "")).map((r) => ({ pos: r[ip], num: String(r[inn]).replace("#", ""), name: titleCase(r[it]), team: "", cls, time: ib >= 0 ? r[ib] || "" : "", gap: ig >= 0 ? r[ig] : "" })); };
const KEEP = new Set(["BMW", "WRT", "TF", "AF", "DK", "ASP", "AMG", "GMR", "USA", "HRT", "M"]);
const titleCase = (n) => sp(n).split(" ").map((w) => (KEEP.has(w) ? w : w === "TOTALENERGIES" ? "TotalEnergies" : w === w.toUpperCase() || w === w.toLowerCase() ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w)).join(" ");
async function wec(date, name, track) {
  const key = WEC_KEY[track]; if (!key) return reply({ error: "unknown venue" }, 400);
  const year = date.slice(0, 4), home = await page(`${WEC}/en/`), slug = [...home.matchAll(/\/en\/race\/([a-z0-9-]+)/g)].map((m) => m[1]).find((x) => x.endsWith("-" + year) && x.includes(key) && !/prologue/.test(x));
  if (!slug) return reply({ error: "no WEC round there that year" }, 404);
  const rp = await page(`${WEC}/en/race/${slug}`), sessions = [];
  for (const m of rp.matchAll(/resultats-1\?raceId=(\d+)&amp;sessionId=(\d+)/g)) { const pre = rp.slice(Math.max(0, m.index - 4000), m.index), lab = /((?:Free Practice \d|Qualifying - [A-Z0-9]+|Hyperpole - [A-Z0-9]+|Race))\s+\d{1,2}:\d{2}\s*[AP]M\s*$/i.exec(cell(pre.slice(0, pre.lastIndexOf("<a")))); if (lab) sessions.push({ label: lab[1], race: m[1], id: m[2] }); }
  const grab = async (label) => { const x = sessions.find((y) => y.label.toLowerCase() === label.toLowerCase()); if (!x) return null; const h = await page(`${WEC}/en/page/resultats-1?raceId=${x.race}&sessionId=${x.id}`), t = wecTables(h)[0]; if (!t) return null; const cls = /LMGT3/i.test(h.slice(h.indexOf("text-uppercase"), h.indexOf("text-uppercase") + 400)) || /LMGT3/.test(label) ? "LMGT3" : "Hypercar"; return { rows: wecRows(t.rows, /HYPERCAR/i.test(label) ? "Hypercar" : /LMGT3/i.test(label) ? "LMGT3" : cls), final: /-\s*Final\b/.test(cell(h)) }; };
  const order = async (cls, tag) => { const [hp, q] = await Promise.all([grab(`Hyperpole - ${tag}`), grab(`Qualifying - ${tag}`)]); if (!q && !hp) return null; const seen = new Set((hp ? hp.rows : []).map((r) => r.num)), rows = [...(hp ? hp.rows : []), ...((q ? q.rows : []).filter((r) => !seen.has(r.num)))].map((r, i) => ({ ...r, pos: String(i + 1) })); return { rows, final: !!((hp && hp.final) || (q && q.final)) && (!hp || hp.final) && (!q || q.final) }; };
  const [qh, ql] = await Promise.all([order("Hypercar", "HYPERCAR"), order("LMGT3", "LMGT3")]);
  const qual = [...(qh ? qh.rows : []), ...(ql ? ql.rows : [])];
  let result = null, resultOfficial; const rid = (/raceId=(\d+)/.exec(rp) || [])[1], sm = rid && rp.includes("/en/race/summary/" + rid) ? [null, rid] : null;   // the round's OWN summary: the page also links every other round's
  if (sm) { const tabs = wecTables(await page(`${WEC}/en/race/summary/${sm[1]}`)); result = []; for (const t of tabs) { const c = /^(Hypercar|LMGT3) results/.exec(t.head); if (c) result.push(...wecRows(t.rows, c[1])); } if (!result.length) result = null; else resultOfficial = true; }
  if (!result && /^race/i.test(String(name).replace(/\s*-.*$/, "")) ) { const r = await grab("Race"); if (r && r.rows.length) { result = r.rows; resultOfficial = r.final; } }
  return reply({
    s: "wec", season: year, race: slug.replace(/-\d{4}$/, "").split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" "), date, fetchedAt: new Date().toISOString(),
    qualifying: qual.length ? qual : null, qualifyingOfficial: qual.length ? !!(qh && qh.final) && (!ql || ql.final) : undefined,
    result: result && result.length ? result.map((r) => ({ pos: r.pos, num: r.num, name: r.name, team: "", cls: r.cls, grid: "", time: r.gap && r.gap !== "-" ? "+" + String(r.gap).replace(/^\+/, "") : "", status: "", laps: "" })) : null, resultOfficial,
  });
}

export default async (req) => {
  const u = new URL(req.url), s = (u.searchParams.get("s") || "").toLowerCase(), date = u.searchParams.get("date") || "";
  if (!/^20\d\d-\d\d-\d\d$/.test(date)) return reply({ error: "bad date" }, 400);
  if (s === "f1") return f1(date);
  if (s === "indycar" || s === "indynxt") return indycar(s, date);
  const name = u.searchParams.get("name") || "", track = (u.searchParams.get("track") || "").toLowerCase();
  if (NAS_SERIES[s]) return nascar(s, date, name);
  if (s === "motogp") return motogp(date, name);
  if (s === "f1academy") return f1academy(date, name);
  if (s === "carrera") return carrera(date, name, track);
  if (s === "f2" || s === "f3") return fia(s, date, name, track);
  if (s === "wec") return wec(date, name, track);
  return reply({ error: "unknown series" }, 400);
};
