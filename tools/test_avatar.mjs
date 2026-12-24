#!/usr/bin/env node
/* The bottom bar must wear your own photo from the first moment, never your old colours (js/avatar.js). No browser, no network.
   Run: node tools/test_avatar.mjs   (exit 0 = all passed) */
import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert";
const src = fs.readFileSync(new URL("../js/avatar.js", import.meta.url), "utf8");

function phone({ profile = null, hint = null, kept = null, ok = true, uid = "u1" }) {
  const store = new Map(kept ? [["photo", JSON.stringify(kept)]] : []), cls = () => ({ add() {}, remove() {} });
  const ini = { hidden: true, innerHTML: "", classList: cls() }, icon = { style: {} }, tab = { querySelector: s => s === ".acIni" ? ini : icon };
  const ctx = { K: { myPhoto: "photo" }, acct: { profile }, hintGet: () => hint, sbSession: () => uid ? { uid } : null, sbToken: async () => "t", SB: { url: "https://x", key: "k" }, loads: 0,
    localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }, MutationObserver: class { observe() {} }, clearTimeout() {}, setTimeout() {},
    document: { documentElement: {}, addEventListener() {}, getElementById: id => id === "acctTab" ? tab : null, querySelectorAll: () => [], createElement: () => ({ getContext: () => ({ drawImage() {} }), toDataURL: () => "data:small" }) },
    createImageBitmap: async () => ({}), URL: { createObjectURL: () => "blob:full" }, fetch: async () => { ctx.loads++; return { ok, blob: async () => ({}) }; } };
  vm.createContext(ctx); vm.runInContext(src, ctx); ctx.avBar(); return { ctx, ini, store };
}
const wait = () => new Promise(r => setImmediate(r)), me = { display_name: "Dee", avatar: "livery:chequer", photo_v: 7 };

let p = phone({ hint: me, kept: { key: "u1|7", url: "data:kept" } });
assert.match(p.ini.innerHTML, /data:kept/, "the kept photo shows at once, before the profile has loaded"); assert.equal(p.ctx.loads, 0);

p = phone({ hint: me });
assert.match(p.ini.innerHTML, /avL/, "while the photo is on its way: the letter"); assert.doesNotMatch(p.ini.innerHTML, /<svg/, "never the old colours");
await wait(); await wait(); assert.match(p.ini.innerHTML, /blob:full/, "then the photo, without opening Account"); assert.equal(JSON.parse(p.store.get("photo")).key, "u1|7", "and it is kept for next time");

p = phone({ hint: me, kept: { key: "u1|6", url: "data:old" } }); assert.doesNotMatch(p.ini.innerHTML, /data:old/, "a photo that was changed on another phone is not shown");
p = phone({ hint: me, kept: { key: "u2|7", url: "data:other" } }); assert.doesNotMatch(p.ini.innerHTML, /data:other/, "someone else's photo is not shown");
p = phone({ hint: me, ok: false }); await wait(); await wait(); assert.match(p.ini.innerHTML, /avL/); assert.equal(p.ctx.loads, 1, "a failed download is not repeated in a loop");
p = phone({ hint: { ...me, photo_v: null } }); assert.match(p.ini.innerHTML, /<svg/, "no photo: the colours you chose");
p = phone({ hint: me, uid: null }); assert.equal(p.ini.innerHTML, "", "signed out: nothing");
console.log("avatar: ok");
