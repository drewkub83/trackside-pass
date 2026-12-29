#!/usr/bin/env node
/* The page on trial (js/trial.js) opens for testers only, and data/trial.bin gives nothing away. No browser, no network.
   Run: node tools/test_trial.mjs   (exit 0 = all passed) */
import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert";
import { webcrypto } from "node:crypto";
const at = p => new URL("../" + p, import.meta.url), src = fs.readFileSync(at("js/trial.js"), "utf8");
const key = Buffer.alloc(32, 7).toString("base64"), iv = new Uint8Array(12).fill(3);
const ck = await webcrypto.subtle.importKey("raw", Buffer.from(key, "base64"), "AES-GCM", false, ["encrypt"]);
const file = Buffer.concat([iv, Buffer.from(await webcrypto.subtle.encrypt({ name: "AES-GCM", iv }, ck, Buffer.from(JSON.stringify({ js: "root.innerHTML = data.word", data: { word: "opened" } }))))]);
const buf = file.buffer.slice(file.byteOffset, file.byteOffset + file.length);

async function phone({ rpc, session = true, kept = null, net = true, saved = false }) {
  const store = new Map(kept ? [["k", kept]] : []), box = { innerHTML: "" }, page = saved ? { arrayBuffer: async () => buf } : null, out = { shown: null, said: "", dropped: false };
  const ctx = { K: { trial: "k" }, sbRpc: rpc, sbSession: () => session ? {} : null, toast: t => { out.said = t; }, showScreen: s => { out.shown = s; }, crypto: webcrypto, TextDecoder, Uint8Array, JSON, atob,
    localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) }, document: { getElementById: () => box },
    caches: { open: async () => ({ put() {}, match: async () => page }), delete: () => { out.dropped = true; } }, fetch: async () => { if (!net) throw new Error("offline"); return { ok: true, clone() {}, arrayBuffer: async () => buf }; } };
  ctx.window = ctx; vm.createContext(ctx); vm.runInContext(src, ctx); await ctx.trialOpen(); return { ...out, box, store };
}
let p = await phone({ rpc: async () => key }); assert.equal(p.shown, "trial"); assert.equal(p.box.innerHTML, "opened"); assert.equal(p.store.get("k"), key, "a tester's phone keeps the key for no signal");
p = await phone({ rpc: async () => null, kept: key }); assert.equal(p.shown, null, "not a tester: stays shut"); assert.equal(p.store.size, 0, "and a key from before is dropped"); assert.ok(p.dropped);
p = await phone({ rpc: async () => { throw new Error("Sign in first"); }, session: false, kept: key }); assert.equal(p.shown, null, "signed out: stays shut"); assert.equal(p.store.size, 0);
p = await phone({ rpc: async () => { throw new Error("no signal"); }, kept: key, net: false, saved: true }); assert.equal(p.shown, "trial", "a tester without a signal");
p = await phone({ rpc: async () => { throw Object.assign(new Error("refused"), { status: 403 }); }, kept: key }); assert.equal(p.shown, null, "the server refused");
p = await phone({ rpc: async () => Buffer.alloc(32, 8).toString("base64") }); assert.equal(p.shown, null, "a wrong key opens nothing");

/* the file in the repository must be scrambled: every byte value about equally often (plain text or json is far from that) */
const real = fs.readFileSync(at("data/trial.bin")), n = new Array(256).fill(0); for (const b of real) n[b]++;
const bits = -n.reduce((a, c) => a + (c ? c / real.length * Math.log2(c / real.length) : 0), 0); assert.ok(bits > 7.99, "data/trial.bin is not encrypted: " + bits);
const sql = fs.readFileSync(at("supabase/trial.sql"), "utf8"); assert.match(sql, /league_testers where user_id = auth\.uid\(\)/); assert.match(sql, /revoke all on function public\.trial_key\(\) from public, anon/); assert.ok(fs.readFileSync(at("supabase/schema.sql"), "utf8").includes(sql.trim()), "schema.sql holds the same copy");
console.log("trial page: ok");
