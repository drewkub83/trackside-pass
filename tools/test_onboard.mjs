#!/usr/bin/env node
/* Tests for the lock screen card's switch in the welcome screens (js/onboard.js). Run: node tools/test_onboard.mjs */
import fs from "node:fs"; import vm from "node:vm"; import path from "node:path"; import { fileURLToPath } from "node:url";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), code = fs.readFileSync(path.join(root, "js/onboard.js"), "utf8");
let failed = 0; const t = async (n, f) => { try { await f(); console.log("ok   " + n); } catch (e) { failed++; console.log("FAIL " + n + "\n     " + e.message); } };
const eq = (a, b, w) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${w}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };
/* a phone: where its location permission stands, and what the person answers when asked (one entry per look) */
async function phone(loc, answers = [], plugin = true) {
  const box = {}, toasts = [], P = { asked: 0, supported: async () => ({ auto: true }), autoStatus: async () => ({ location: P.asked && answers.length ? (loc = answers.shift()) : loc }), requestAuto: async () => { P.asked++; } };
  const c = { window: {}, SB: { url: "x" }, console, K: { liveAuto: "auto", liveAct: "act", onboarded: "ob" }, LSset: (k, v) => { box[k] = v; }, LSget: (k, d) => box[k] ?? d, toast: m => toasts.push(m), renderSettingsMore() {},
    document: { getElementById: id => id === "obv" ? {} : null, querySelector: () => null }, setTimeout: f => f(), autoOn: () => false, alertsOn: () => false,
    liveSessionPlugin: () => plugin ? P : null, liveActOn: () => box.act !== "0", toggleLiveAct: () => { box.act = box.act === "0" ? "1" : "0"; }, liveAutoAccept: async () => { box.auto = "1"; await P.requestAuto(); } };
  vm.createContext(c); vm.runInContext(code + "\nobRender = () => {};", c); const run = s => vm.runInContext(s, c);
  await run("obLiveRead()"); return { box, toasts, P, run, on: () => run("obLive"), html: () => run('obHtml("track")') };
}
await t("no switch where the phone cannot do it, and going on answers nothing", async () => { const p = await phone("ask", [], false); eq([p.on(), p.html().includes("Lock screen card"), p.html().includes("only while the app is open")], [null, false, true], "page"); p.run("obStep = 3; obGo(1)"); eq(p.box.auto, undefined, "answer"); });
await t("off on a new iPhone, and the page no longer says only while open", async () => { const p = await phone("ask"); eq([p.on(), p.html().includes("Lock screen card"), p.html().includes("only while the app is open")], [false, true, false], "page"); });
await t("it follows the phone's question, then turns on", async () => { const p = await phone("ask", ["ask", "ask", "inuse"]); await p.run("obLiveTap()"); eq([p.P.asked, p.on(), p.box.auto], [1, true, "1"], "on"); await p.run("obLiveTap()"); eq([p.on(), p.box.act], [false, "0"], "off again"); await p.run("obLiveTap()"); eq([p.on(), p.box.act], [true, "1"], "and on"); });
await t("a no to the phone's question leaves it off and says why", async () => { const p = await phone("ask", ["ask", "off"]); await p.run("obLiveTap()"); eq([p.on(), p.toasts.length], [false, 1], "refused"); });
await t("blocked before: no question, a line that says so", async () => { const p = await phone("off"); await p.run("obLiveTap()"); eq([p.P.asked, p.on(), p.toasts.length], [0, false, 1], "blocked"); });
await t("While Using given to another switch does not turn this one on", async () => { const p = await phone("inuse"); eq(p.on(), false, "in use"); });
await t("going on answers the question; going back does not", async () => { const p = await phone("ask"); p.run("obStep = 3; obGo(-1)"); eq(p.box.auto, undefined, "back"); p.run("obStep = 3; obGo(1)"); eq(p.box.auto, "1", "on"); });
if (failed) { console.log(failed + " failed"); process.exit(1); } else console.log("all passed");
