#!/usr/bin/env node
/* Tests for Sign in with Apple in js/account.js (plan docs/superpowers/plans/2026-12-17-sign-in-with-apple.md).
   Loads js/account.js in a sandbox with a stand-in localStorage, fetch and Capacitor plugin; no browser, no network.
   Run: node tools/test_account_apple.mjs   (exit 0 = all passed) */
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = fs.readFileSync(path.join(root, "js/account.js"), "utf8");

function sandbox({ plugin = null, fetchImpl } = {}) {
  const store = new Map();
  const calls = [];
  const ctx = {
    K: new Proxy({}, { get: (_, k) => "paddock:" + String(k) }),
    localStorage: { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
    document: { addEventListener() {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] },
    window: {}, addEventListener() {}, navigator: {}, location: { search: "", hash: "", hostname: "localhost" },
    console,
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    fetch: async (url, opts) => { calls.push({ url, opts }); return fetchImpl(url, opts); },
  };
  ctx.window = ctx;
  if (plugin) ctx.Capacitor = { Plugins: { AppleSignIn: plugin } };
  vm.createContext(ctx);
  vm.runInContext(src, ctx, { filename: "account.js" });
  return { ctx, calls, store };
}
const ok = body => ({ ok: true, status: 200, json: async () => body });
const fail = (status, body = {}) => ({ ok: false, status, json: async () => body });
const SESSION = { access_token: "a", refresh_token: "r", expires_in: 3600, user: { id: "u1", email: "x@privaterelay.appleid.com" } };

let failed = 0;
async function test(name, fn) {
  try { await fn(); console.log("ok   " + name); }
  catch (e) { failed++; console.log("FAIL " + name + "\n     " + (e && e.message)); }
}
function eq(a, b, what) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); }

/* ---- Task 2: hand an Apple ID token to Supabase ---- */
await test("sbApple posts the id_token grant and stores the session", async () => {
  const { ctx, calls } = sandbox({ fetchImpl: async () => ok(SESSION) });
  await vm.runInContext(`sbApple("tok","n1")`, ctx);
  eq(calls.length, 1, "fetch calls");
  if (!/\/auth\/v1\/token\?grant_type=id_token$/.test(calls[0].url)) throw new Error("url " + calls[0].url);
  eq(JSON.parse(calls[0].opts.body), { provider: "apple", id_token: "tok", nonce: "n1" }, "body");
  eq(calls[0].opts.method, "POST", "method");
  eq(vm.runInContext(`sbSession().uid`, ctx), "u1", "stored uid");
});
await test("sbApple stores nothing when Supabase refuses", async () => {
  const { ctx } = sandbox({ fetchImpl: async () => fail(400, { error_description: "Nonces mismatch" }) });
  let msg = ""; try { await vm.runInContext(`sbApple("tok","n1")`, ctx); } catch (e) { msg = e.message; }
  eq(msg, "Nonces mismatch", "error passed on");
  eq(vm.runInContext(`sbSession()`, ctx), null, "session");
});
await test("asPlugin is null on the website and the plugin in the iPhone app", async () => {
  eq(vm.runInContext(`asPlugin()`, sandbox({ fetchImpl: async () => ok({}) }).ctx), null, "website");
  const p = { signIn: async () => ({}) };
  eq(vm.runInContext(`asPlugin() !== null`, sandbox({ plugin: p, fetchImpl: async () => ok({}) }).ctx), true, "app");
});

if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log("all passed");
