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

/* data/unofficial.json fills only what the feed does not have */
const env = { ASSETS: { fetch: async () => new Response(JSON.stringify({ "weathertech|2027-01-30|qualifying": { race: "Rolex 24", at: "2027-01-28T21:00:00Z", rows: [{ pos: 1, name: "A", cls: "GTP" }] }, "f1|2027-03-07|result": { race: "Report", at: "2027-03-07T07:00:00Z", rows: [{ pos: 1, name: "B" }] }, "f1|2027-03-07|qualifying": { race: "Report", at: "2027-03-06T07:00:00Z", rows: [{ pos: 1, name: "wrong" }] } })) } };
const askE = async (q) => session(new Request("https://x/api/session?" + q), env); web = {};
let r2 = await askE("s=weathertech&date=2027-01-30"); d = await r2.json(); assert.equal(r2.status, 200); assert.equal(d.qualifying[0].name, "A"); assert.equal(d.result, null); assert.ok(d.qualifyingAt);
assert.equal((await askE("s=weathertech&date=2027-03-20")).status, 404, "nothing written: still no answer");
const F = { MRData: { RaceTable: { Races: [{ round: "1", raceName: "Feed GP", date: "2027-03-07" }] } } }, Q = { MRData: { RaceTable: { Races: [{ QualifyingResults: [{ position: "1", number: "81", Driver: { givenName: "O", familyName: "P" }, Constructor: { name: "McLaren" }, Q3: "1:15" }] }] } } };
web = { "2027.json": F, "1/qualifying.json": Q, "1/results.json": { MRData: { RaceTable: { Races: [] } } } };
d = await (await askE("s=f1&date=2027-03-07")).json(); assert.equal(d.race, "Feed GP"); assert.equal(d.qualifying[0].name, "O P", "the feed wins"); assert.equal(d.qualifyingAt, undefined); assert.equal(d.result[0].name, "B", "the report fills the gap");
console.log("session feed: all passed");
