#!/usr/bin/env node
/* The results feed (netlify/functions/session.mjs) must never show a race that is not over, or the wrong race of the day. Stand-in answers, no network.
   Run: node tools/test_session_feed.mjs   (exit 0 = all passed) */
import assert from "node:assert";
import session from "../netlify/functions/session.mjs";
let web = {}; globalThis.fetch = async (u) => { const k = Object.keys(web).find((x) => String(u).includes(x)); return k ? new Response(JSON.stringify(web[k])) : new Response("", { status: 404 }); };
const ask = async (q) => (await session(new Request("https://x/api/session?" + q))).json();
const cars = (n, first) => Array.from({ length: n }, (_, i) => ({ finishing_position: i + 1, car_number: String(first + i), driver_fullname: "D" + i, driver_name: "D" + i, team_name: "T", laps_completed: 200, diff_time: i * 314, finishing_status: "Running" }));

/* NASCAR: lap counts are filled in before the race is run, so only a race time and a winning margin mean it is over */
const run = (o) => ({ weekend_race: [{ actual_laps: 200, total_race_time: "0:00:00", margin_of_victory: "", results: cars(40, 1), ...o }], weekend_runs: [{ run_type: 2, run_name: "Round 1", results: cars(40, 1) }, { run_type: 2, run_name: "Final Round", results: cars(10, 5) }] });
web = { race_list_basic: { series_1: [{ race_id: 1, race_date: "2027-02-14T14:30:00", race_name: "500" }] }, "/1/1/weekend-feed": run({}) };
let d = await ask("s=nascar&date=2027-02-14&name=Race"); assert.equal(d.result, null, "a race still running has no result");
assert.equal(d.qualifying[0].num, "5", "the final round decides the front"); assert.equal(d.qualifying.length, 40, "and nobody is listed twice or lost");
web["/1/1/weekend-feed"] = run({ total_race_time: "3:20:00", margin_of_victory: ".3" }); d = await ask("s=nascar&date=2027-02-14&name=Race"); assert.equal(d.result.length, 40); assert.equal(d.result[1].time, "+0.314"); assert.equal(d.resultOfficial, false, "unofficial until inspection is complete");
web["/1/1/weekend-feed"] = run({ total_race_time: "3:20:00", margin_of_victory: "Under Caution", inspection_complete: true }); assert.equal((await ask("s=nascar&date=2027-02-14&name=Race")).resultOfficial, true);
/* two Duels on one evening */
web = { race_list_basic: { series_1: [{ race_id: 7, race_date: "2027-02-11T19:00:00", race_name: "A" }, { race_id: 8, race_date: "2027-02-11T21:00:00", race_name: "B" }] }, "/7/weekend-feed": run({}), "/8/weekend-feed": run({}) };
assert.equal((await ask("s=nascar&date=2027-02-11&name=Duel%202%20-%20NASCAR")).race, "B"); assert.ok((await ask("s=nascar&date=2027-02-11&name=Race%20-%20NASCAR")).error, "no number: no guess");

/* MotoGP: Sprint and Grand Prix are different races; Q2 first, then who went out in Q1 */
const rider = (n, p) => ({ position: p, rider: { number: n, full_name: "R" + n }, team: { name: "T" }, gap: { first: "1.0", lap: "0" }, best_lap: { time: "01:27.844" } }), list = (a) => ({ classification: a.map((n, i) => rider(n, i + 1)) });
const race = Array.from({ length: 20 }, (_, i) => i + 1);
web = { "results/seasons": [{ id: "s", year: 2027 }], "results/events": [{ id: "e", name: "GRAND PRIX OF THAILAND", date_start: "2027-03-05", date_end: "2027-03-07" }],
  "results/sessions": [{ id: "q1", type: "Q", number: 1 }, { id: "q2", type: "Q", number: 2 }, { id: "sp", type: "SPR" }, { id: "ra", type: "RAC" }].map((x) => ({ ...x, status: x.id === "ra" ? "NOT-STARTED" : "FINISHED" })),
  "session/q1/": list([3, 4, 5]), "session/q2/": list([9, 3, 4]), "session/sp/": list(race), "session/ra/": list([...race].reverse()) };
d = await ask("s=motogp&date=2027-03-06&name=Sprint%20-%20MotoGP"); assert.equal(d.result[0].num, "1"); assert.deepEqual(d.qualifying.map((x) => x.num), ["9", "3", "4", "5"]); assert.equal(d.race, "Grand Prix of Thailand");
assert.equal((await ask("s=motogp&date=2027-03-07&name=Race%20-%20MotoGP")).result, null, "a race that has not finished has no result");
console.log("session feed: all passed");
