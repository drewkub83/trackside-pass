#!/usr/bin/env node
/* What the Repair routine may push (tools/repair_check.mjs) and when a problem is reported again (tools/health_check.mjs). No network.
   Run: node tools/test_repair.mjs   (exit 0 = all passed) */
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { refusals } from "./repair_check.mjs";
import { fresh, note } from "./health_check.mjs";
const ok = (f, a = 3, d = 1, s = "M", patch) => refusals([["9", "0", "ALERTS.md", "M"], [String(a), String(d), f, s]], patch).length === 0;
assert(ok("tools/due_updates.js")); assert(ok("data/sebring.js")); assert(ok("css/styles.css")); assert(ok("data/entries.js"));
for (const f of ["supabase/schema.sql", "js/account.js", "js/leagues.js", "ios/App/App/AppDelegate.swift", ".github/workflows/validate.yml", "tools/validate.js", "tools/test_rate.mjs", "tools/repair_check.mjs", "CLAUDE.md"]) assert(!ok(f), f);
assert(!ok("data/sebring.js", 0, 5, "D")); assert(!ok("js/app.js", 100, 100)); assert(!ok("icons/x.png", "-", "-")); assert(!ok("data/entries.js", 0, 4));
assert(!ok("js/app.js", 1, 1, "M", "@@ -1480 +1480 @@ function gameScore(g){\n-  a\n+  b")); assert(ok("js/app.js", 1, 1, "M", "@@ -9 +9 @@ function gameNow(){\n-  a\n+  b"));

const md = readFileSync("ALERTS.md", "utf8"), t = new Date("2030-01-28T12:00:00Z"), later = (h) => +t + h * 36e5, p = { key: "site", text: "The site answered HTTP 500 $& instead" };
assert(fresh(md, "site", +t));
const open = note(md, p, t); assert(open.includes("$& instead")); assert(open.indexOf("HTTP 500") < open.indexOf("## NEEDS OWNER"));
assert(!fresh(open, "site", later(20))); assert(fresh(open, "site", later(25))); assert(fresh(open, "timer", later(1)));
const line = open.match(/^- 2030.*$/m)[0], done = open.replace(line + "\n", "").replace("## RESOLVED\n", "## RESOLVED\n\n" + line + "\n");
assert(!fresh(done, "site", later(5))); assert(fresh(done, "site", later(7)));
const own = note(md, { ...p, owner: true }, t); assert(own.indexOf("HTTP 500") > own.indexOf("## NEEDS OWNER") && own.indexOf("HTTP 500") < own.indexOf("## RESOLVED"));
console.log("ok");
