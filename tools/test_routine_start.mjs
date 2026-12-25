#!/usr/bin/env node
/* When the Claude routines are started (tools/start_routines.mjs) and what counts as due (tools/due_updates.js). No network.
   Run: node tools/test_routine_start.mjs   (exit 0 = all passed) */
import assert from "node:assert";
import { execFileSync } from "node:child_process";
import { crossed, MARKS } from "./start_routines.mjs";
const due = (now) => JSON.parse(execFileSync(process.execPath, ["tools/due_updates.js", "--results", "--now", now], { encoding: "utf8" })).due;
const T = Date.parse, end = "2027-01-28T20:25:00Z", item = [{ why: "unofficial", sessions: [{ ended: end }] }];

/* a whole day of 5 minute checks starts the routine once per mark, however the checks fall */
let n = 0; for (let t = T(end) - 36e5; t < T(end) + 864e5; t += 3e5 + 7) if (crossed(item, t - 3e5 - 7, t).length) n++;
assert.equal(n, MARKS.unofficial.length);

/* Rolex 24: qualifying is due once its last class is over; the race is one race, not two halves, and autographs and fan walks are never races */
const rolex = (now) => due(now).filter((x) => x.t === "daytona" && x.s === "weathertech");
assert.equal(rolex("2027-01-28T20:20:00Z").length, 0, "GTP qualifying still running");
const q = rolex("2027-01-28T20:40:00Z"); assert.deepEqual(q.map((x) => x.key), ["weathertech|2027-01-30|qualifying"]); assert.match(q[0].howto, /TWO independent/);
assert.equal(rolex("2027-01-29T21:00:00Z").length, 0, "the autograph session is not a race");
assert.equal(rolex("2027-01-31T06:00:00Z").length, 0, "midnight is not the end of the race");
assert.deepEqual(rolex("2027-01-31T19:10:00Z").map((x) => [x.why, x.sessions[0].n]), [["results", "Rolex 24 At Daytona"]]);

/* the HSR event of the same days does not double the work */
const watch = JSON.parse(execFileSync(process.execPath, ["tools/due_updates.js", "--now", "2027-01-24T19:10:00Z"], { encoding: "utf8" })).due.filter((x) => x.t === "daytona" && x.s === "weathertech" && x.d > "2027-01-25" && x.why === "entries");
assert.deepEqual(watch.map((x) => x.d), ["2027-01-28"]);

/* Formula 1, final 2026 round: the result is in, so nothing is asked for */
assert.equal(due("2026-12-06T15:30:00Z").filter((x) => x.s === "f1" && /result$/.test(x.key || "")).length, 0);

/* What to watch: two sessions ending minutes apart never start it twice within a quarter of an hour, and each still gets its first try within 35 minutes */
const pair = [{ why: "after", sessions: [{ ended: "2027-01-29T15:00:00Z" }] }, { why: "after", sessions: [{ ended: "2027-01-29T15:06:00Z" }] }], starts = [], first = [];
for (let t = T("2027-01-29T15:00:00Z"); t < T("2027-01-29T15:58:00Z"); t += 3e5) { const c = crossed(pair, t - 3e5, t, 15); if (c.length) starts.push(t); c.forEach((x) => { first[pair.indexOf(x)] ??= t; }); }
starts.slice(1).forEach((t, i) => assert.ok(t - starts[i] >= 15 * 6e4, "two starts too close"));
first.forEach((t, i) => assert.ok(t - T(pair[i].sessions[0].ended) <= 35 * 6e4)); assert.equal(first.length, 2);

/* previews become due while the timer sleeps (Tuesday 06:00 to Thursday): the first check afterwards starts them */
const pv = [{ why: "preview", d: "2027-01-28", sessions: [] }];
assert.equal(crossed(pv, T("2027-01-19T05:55:00Z"), T("2027-01-21T00:03:00Z"), 15).length, 1);
assert.equal(crossed([{ why: "refresh", previous: { ended: end }, sessions: [] }], T(end) + 355 * 6e4, T(end) + 380 * 6e4, 15).length, 1);
console.log("routine start: all passed");
