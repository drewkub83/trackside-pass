#!/usr/bin/env node
/* What the schedule and standings routines are asked to do (tools/due_schedules.js, tools/due_standings.js) and the session time reader. No network.
   Run: node tools/test_schedules.mjs   (exit 0 = all passed) */
import assert from "node:assert";
import { execFileSync } from "node:child_process";
import { writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const dir = mkdtempSync(join(tmpdir(), "ts-")), file = join(dir, "checks.json"), env = { ...process.env, ROUTINE_CHECKS: file };
const run = (tool, now, checks = {}) => { writeFileSync(file, JSON.stringify(checks)); return JSON.parse(execFileSync(process.execPath, ["tools/" + tool, "--now", now], { encoding: "utf8", env })).due; };
try {
  /* the Rolex 24: its sessions say "WeatherTech", the calendar says "IMSA": written is written, then looked at 10 and 2 days before */
  const rolex = (now, checks) => run("due_schedules.js", now, checks).filter((x) => x.t === "daytona" && x.d === "2027-01-28").map((x) => x.why), k = "daytona|2027-01-28";
  assert.deepEqual(rolex("2027-01-12T03:00:00Z"), []);
  assert.deepEqual(rolex("2027-01-19T03:00:00Z"), ["verify"]);
  assert.deepEqual(rolex("2027-01-21T03:00:00Z", { [k]: "2027-01-19T03:10:00Z" }), []);
  assert.deepEqual(rolex("2027-01-26T03:00:00Z", { [k]: "2027-01-19T03:10:00Z" }), ["verify"]);
  assert.deepEqual(rolex("2027-01-28T03:00:00Z", { [k]: "2027-01-26T03:10:00Z" }), []);
  /* standings: asked for after the race until done; NASCAR and Formula 1 have readers */
  const st = (checks) => run("due_standings.js", "2027-02-01T00:00:00Z", checks).map((x) => x.s);
  assert(st().includes("weathertech")); assert(!st({ weathertech: "2027-01-31T23:00:00Z" }).includes("weathertech")); assert(!st().includes("nascar"));
} finally { rmSync(dir, { recursive: true }); }
execFileSync("python3", ["tools/session_times.py", "--test"]);
console.log("ok");
