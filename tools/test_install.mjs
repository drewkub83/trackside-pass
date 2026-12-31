#!/usr/bin/env node
/* Tests for Apple's first-install date (installIsNew / installRead in js/native.js): any doubt means "early". Run: node tools/test_install.mjs */
import fs from "node:fs"; import vm from "node:vm"; import path from "node:path"; import assert from "node:assert"; import { fileURLToPath } from "node:url";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), DAY = 864e5, NOW = Date.UTC(2027, 5, 1), CUT = Date.UTC(2027, 3, 1);
function phone({ read, platform = "ios", plugin = true, onLine = true, stored } = {}) {
  const box = stored === undefined ? {} : { i: stored }, p = { box, asked: 0, now: NOW }, timers = [];
  class Clock extends Date { static now() { return p.now; } }
  const ctx = { navigator: { onLine }, console, JSON, Math, Date: Clock, K: { install: "i" }, setTimeout: f => timers.push(f),
    localStorage: { getItem: k => box[k] ?? null, setItem: (k, v) => { box[k] = v; } },
    Capacitor: { isNativePlatform: () => true, getPlatform: () => platform, Plugins: plugin ? { FirstInstall: { read: () => { p.asked++; return read(); } } } : {} } };
  ctx.window = ctx; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(root, "js/native.js"), "utf8"), ctx);
  p.start = async () => { ctx.installRead(); const before = p.asked; for (const f of timers.splice(0)) await Promise.race([f(), new Promise(r => setImmediate(r))]); return before; };
  p.rec = () => ctx.installLoad(); p.isNew = (cut = CUT) => ctx.installIsNew(ctx.installLoad(), cut, NOW); p.rule = ctx.installIsNew; return p;
}
let failed = 0; const t = async (n, f) => { try { await f(); console.log("ok   " + n); } catch (e) { failed++; console.log("FAIL " + n + "\n     " + e.message); } };
const store = at => async () => ({ env: "production", at });

await t("new only from the cutoff on, and only in the App Store", () => {
  const { rule } = phone(), r = (at, env = "production") => rule({ env, at }, CUT, NOW);
  assert.equal(r(CUT), true); assert.equal(r(CUT + DAY), true); assert.equal(r(CUT - 1), false);
  for (const env of ["test", "none", "unknown", "sandbox", undefined]) assert.equal(r(CUT + DAY, env === undefined ? null : env), false, String(env));
});
await t("an unreadable date, a date in the future or a missing cutoff is early", () => {
  const { rule } = phone();
  for (const at of [undefined, null, NaN, Infinity, 0, -1, "", "2027-05-01", String(CUT + DAY), NOW + DAY]) assert.equal(rule({ env: "production", at }, CUT, NOW), false, String(at));
  for (const rec of [null, undefined, {}, "x"]) assert.equal(rule(rec, CUT, NOW), false);
  for (const cut of [undefined, null, NaN, 0, "2027-04-01"]) assert.equal(rule({ env: "production", at: CUT + DAY }, cut, NOW), false, String(cut));
});
await t("a store answer is kept and never asked for again", async () => {
  const p = phone({ read: store(CUT + DAY) }); assert.equal(await p.start(), 0, "nothing is asked during the start itself");
  assert.deepEqual({ ...p.rec() }, { env: "production", at: CUT + DAY, tried: NOW }); assert.equal(p.isNew(), true);
  p.now += 60 * DAY; await p.start(); assert.equal(p.asked, 1);
});
await t("error, no answer, TestFlight and rubbish are early, and asked again only after a week", async () => {
  for (const read of [async () => { throw new Error("offline"); }, () => new Promise(() => {}), async () => ({ env: "none" }), async () => ({ env: "test", at: CUT + DAY }), async () => ({ env: "production" }), store("soon"), async () => null]) {
    const p = phone({ read }); await p.start(); assert.equal(p.isNew(), false); assert.notEqual(p.rec().env, "production");
    p.now += DAY; await p.start(); assert.equal(p.asked, 1); p.now += 7 * DAY; await p.start(); assert.equal(p.asked, 2);
  }
});
await t("offline, Android, older versions: not asked, early", async () => {
  for (const o of [{ onLine: false }, { platform: "android" }, { plugin: false }]) { const p = phone({ read: store(CUT + DAY), ...o }); await p.start(); assert.equal(p.asked, 0); assert.equal(p.isNew(), false); }
});
await t("a damaged record on the phone is early and read again", async () => {
  for (const stored of ["{", "null", "5"]) { const p = phone({ read: store(CUT - DAY), stored }); assert.equal(p.isNew(), false); await p.start(); assert.equal(p.rec().at, CUT - DAY); assert.equal(p.isNew(), false); }
});
if (failed) { console.log(failed + " failed"); process.exit(1); } else console.log("all passed");
