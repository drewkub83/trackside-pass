#!/usr/bin/env node
/* Tests for when the app asks for a store rating (rateDue / rateNoteDay / rateHeld in js/native.js). Run: node tools/test_rate.mjs */
import fs from "node:fs"; import vm from "node:vm"; import path from "node:path"; import { fileURLToPath } from "node:url";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const ctx = { window: {}, navigator: {}, console, Date, JSON, Math }; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(root, "js/native.js"), "utf8"), ctx);
let failed = 0; const t = (n, f) => { try { f(); console.log("ok   " + n); } catch (e) { failed++; console.log("FAIL " + n + "\n     " + e.message); } };
const eq = (a, b, w) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${w}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };
t("not on the first day", () => eq(ctx.rateDue({ days: ["2026-12-20"] }, "2026-12-20", "2026-12-20"), false, "day 1"));
t("not after one day even on a second day of use", () => eq(ctx.rateDue({ days: ["2026-12-20", "2026-12-21"] }, "2026-12-21", "2026-12-20"), false, "1 day"));
t("yes once 2 days have passed and it was used on 2 days", () => eq(ctx.rateDue({ days: ["2026-12-20", "2026-12-22"] }, "2026-12-22", "2026-12-20"), true, "due"));
t("not if only used on one day, however long ago installed", () => eq(ctx.rateDue({ days: ["2026-12-25"] }, "2026-12-25", "2026-12-01"), false, "one day"));
t("not again within 120 days", () => eq(ctx.rateDue({ days: ["2026-12-20", "2026-12-22"], at: "2026-12-22" }, "2027-04-10", "2026-12-20"), false, "recent"));
t("again after 120 days", () => eq(ctx.rateDue({ days: ["2026-12-20", "2026-12-22"], at: "2026-12-22" }, "2027-04-22", "2026-12-20"), true, "120 days"));
t("noting days keeps distinct days, newest 5", () => {
  let st = {}; for (const d of ["2026-12-20", "2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25"]) st = ctx.rateNoteDay(st, d);
  eq(st.days, ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25"], "days");
});
const ROLEX = [{ d: "2027-01-28", end: "2027-01-31" }], held = (there, today, evs = ROLEX) => ctx.rateHeld(evs, there, today);
t("not going to the Rolex 24: nothing changes", () => eq(held(undefined, "2027-01-16", []), false, "not going"));
t("going: not before or during the race, even when at the track", () => { eq(held(undefined, "2027-01-16"), true, "before"); eq(held("2027-01-30", "2027-01-31"), true, "last day"); });
t("going and was there: from the day after the race", () => eq(held("2027-01-28", "2027-02-01"), false, "after"));
t("going but never found there: not after the race either, until 120 days later", () => { eq(held(undefined, "2027-02-01"), true, "never there"); eq(held("2026-12-29", "2027-02-01"), true, "there before the event only"); eq(held(undefined, "2027-06-01"), false, "120 days"); });
t("the going list, the location note and the hold work together", () => {
  const box = {}; Object.assign(ctx, { K: { rate: "r" }, localStorage: { getItem: k => box[k] ?? null, setItem: (k, v) => { box[k] = v; } }, localToday: () => "2027-01-29",
    TRACKS: [{ id: "daytona", events: [{ d: "2027-01-28", e: "Rolex 24 At Daytona" }, { d: "2027-02-21", e: "Daytona 500" }] }], isGoing: () => true, eventEnd: () => "2027-01-31" });
  box.r = '{"days":["2027-01-29"]}'; ctx.rateNoteThere();
  eq(ctx.rateLoad(), { days: ["2027-01-29"], there: "2027-01-29" }, "note keeps the days"); eq(ctx.rateGoing(), ROLEX, "Rolex 24 only");
});
if (failed) { console.log(failed + " failed"); process.exit(1); } else console.log("all passed");
