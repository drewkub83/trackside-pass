#!/usr/bin/env node
/* Tests for the "make video" buttons of the Race Log and the season cards (js/racelog.js). Run: node tools/test_race_video.mjs */
import fs from "node:fs"; import vm from "node:vm"; import path from "node:path"; import { fileURLToPath } from "node:url";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), code = fs.readFileSync(path.join(root, "js/racelog.js"), "utf8");
let failed = 0; const t = async (n, f) => { try { await f(); console.log("ok   " + n); } catch (e) { failed++; console.log("FAIL " + n + "\n     " + e.message); } };
const eq = (a, b, w) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${w}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };
const cut = (a, b) => { const i = code.indexOf(a), j = code.indexOf(b, i); if (i < 0 || j < 0) throw new Error("not found: " + a); return code.slice(i, j); };
const src = cut("async function rlMakeOnce", "/* an optional video clip per race");
function sheet() {
  const btn = { hidden: false, dataset: {} }, box = { hidden: true, innerHTML: "", querySelector() { return this.innerHTML.includes("<video") ? {} : null; } }, toasts = [], c = { toast: m => toasts.push(m), document: { getElementById: id => id === "rlMake" ? btn : box } };
  vm.createContext(c); vm.runInContext(src, c); let runs = 0, end;
  const make = () => c.rlMakeOnce(btn, "rlProg", () => { runs++; return new Promise((ok, no) => { end = (html, err) => { box.hidden = false; box.innerHTML = html; err ? no(err) : ok(); }; }); });
  return { btn, box, toasts, make, changed: () => c.rlCardChanged(), end: (h, e) => end(h, e), runs: () => runs };
}
await t("a second tap while it is being made starts nothing", async () => { const s = sheet(), p = s.make(); s.make(); eq([s.runs(), s.btn.hidden], [1, true], "taps"); s.end("<video>"); await p; });
await t("once the video is there the button is gone", async () => { const s = sheet(), p = s.make(); s.end("<video>"); await p; s.make(); eq([s.btn.hidden, s.runs()], [true, 1], "made"); });
await t("when making fails the button comes back", async () => { const s = sheet(); let p = s.make(); s.end("Could not make the video"); await p; eq([s.btn.hidden, s.box.innerHTML], [false, "Could not make the video"], "failed"); p = s.make(); s.end("", new Error("x")); await p.catch(() => {}); eq(s.btn.hidden, false, "threw"); });
await t("a change after it was made takes the old video away", async () => { const s = sheet(), p = s.make(); s.end("<video>"); await p; s.changed(); eq([s.btn.hidden, s.box.hidden, s.box.innerHTML], [false, true, ""], "changed"); });
await t("a change while it is being made: not offered to share", async () => { const s = sheet(), p = s.make(); s.changed(); eq(s.btn.hidden, true, "still busy"); s.end("<video>"); await p; eq([s.btn.hidden, s.box.innerHTML, s.toasts.length], [false, "", 1], "stale"); });
if (failed) { console.log(failed + " failed"); process.exit(1); } else console.log("all passed");
