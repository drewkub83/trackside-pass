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
  const els = { account: { classList: { contains: c => c === "on" } }, acBody: { innerHTML: "" } };
  const ctx = {
    K: new Proxy({}, { get: (_, k) => "paddock:" + String(k) }),
    localStorage: { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
    document: { addEventListener() {}, getElementById: id => els[id] || null, querySelector: () => null, querySelectorAll: () => [] },
    window: {}, addEventListener() {}, navigator: {}, location: { search: "", hash: "", hostname: "localhost" },
    console,
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    fetch: async (url, opts) => { calls.push({ url, opts }); return fetchImpl(url, opts); },
    els, late: (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error("no answer")), ms / 1000))]),   // the time limit from js/app.js, 1000 times as fast
  };
  ctx.window = ctx;
  if (plugin) ctx.Capacitor = { Plugins: { AppleSignIn: plugin } };
  vm.createContext(ctx);
  vm.runInContext(src, ctx, { filename: "account.js" });
  // app-wide helpers outside this feature: no-ops here
  ctx.confirm = () => true; ctx.toast = () => {}; ctx.acctSettingsRender = () => {};
  vm.runInContext(`avDeleteMine = async function(){}`, ctx);
  for (const f of ["acctHubHtml", "acctHomeRefresh", "acctBlockedLoad", "acctPull", "acctPassportSync", "acctStartPolling", "acctRequests", "acctFirstSeen", "acctTopHtml", "acctLit", "isClassic"]) vm.runInContext(`${f} = function(){ return ""; }`, ctx);
  return { ctx, calls, store, html: () => els.acBody.innerHTML };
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

/* ---- Task 3: the button and the sign-in flow ---- */
const APPLE_OK = { signIn: async () => ({ idToken: "t", code: "c", nonce: "n" }) };
const route = (map) => async (url) => { for (const [k, v] of Object.entries(map)) if (url.includes(k)) return typeof v === "function" ? v() : v; return ok(null); };
await test("the Apple button shows above the email field in the iPhone app", async () => {
  const sb = sandbox({ plugin: APPLE_OK, fetchImpl: route({}) });
  vm.runInContext(`acctRender()`, sb.ctx);
  const h = sb.html(), a = h.indexOf("Sign in with Apple"), e = h.indexOf('id="acEmail"');
  if (a < 0) throw new Error("no Apple button");
  if (!(a < e)) throw new Error("Apple button is not above the email field");
  if (!h.includes("or use your email")) throw new Error("no divider text");
  if (!h.includes("Already have an account with your email? Use your email below to reach it.")) throw new Error("no existing-account hint");
});
await test("no Apple button on the website", async () => {
  const sb = sandbox({ fetchImpl: route({}) });
  vm.runInContext(`acctRender()`, sb.ctx);
  if (sb.html().includes("Sign in with Apple")) throw new Error("button shown without the plugin");
});
await test("a new Apple user is signed in and asked to choose a name", async () => {
  const sb = sandbox({ plugin: APPLE_OK, fetchImpl: route({ "/auth/v1/token": ok(SESSION), "my_profile": ok(null) }) });
  await vm.runInContext(`acctApple()`, sb.ctx);
  eq(vm.runInContext(`sbSession().uid`, sb.ctx), "u1", "uid");
  if (!sb.html().includes("Choose your name")) throw new Error("no name step");
});
await test("closing Apple's sheet changes nothing and says nothing", async () => {
  const p = { signIn: async () => { const e = new Error("canceled"); e.code = "canceled"; throw e; } };
  const sb = sandbox({ plugin: p, fetchImpl: route({}) });
  await vm.runInContext(`acctApple()`, sb.ctx);
  eq(vm.runInContext(`sbSession()`, sb.ctx), null, "session");
  eq(vm.runInContext(`acct.msg`, sb.ctx), "", "message");
});
await test("no signal after Apple's sheet: a clear message and no session", async () => {
  const sb = sandbox({ plugin: APPLE_OK, fetchImpl: route({ "/auth/v1/token": fail(500) }) });
  await vm.runInContext(`acctApple()`, sb.ctx);
  eq(vm.runInContext(`sbSession()`, sb.ctx), null, "session");
  eq(vm.runInContext(`acct.msg`, sb.ctx), "Apple sign-in did not work. Try again, or use your email.", "message");
});

/* ---- a weak signal: requests that never answer ---- */
const hang = () => new Promise(() => {});
await test("a code sent into silence: says so, and the typed code stays", async () => {
  const sb = sandbox({ fetchImpl: hang }); sb.ctx.els.acCode = { value: "12345678" };
  await vm.runInContext(`acct.step = "code"; acct.email = "x@example.test"; acctCode()`, sb.ctx);
  eq(vm.runInContext(`acct.msg`, sb.ctx), "No connection. Try again when you have signal.", "message");
  if (!sb.html().includes('value="12345678"')) throw new Error("the code is gone");
});
await test("Apple sign-in with no answer names the connection", async () => {
  const sb = sandbox({ plugin: APPLE_OK, fetchImpl: hang }); await vm.runInContext(`acctApple()`, sb.ctx);
  eq(vm.runInContext(`acct.msg`, sb.ctx), "No connection. Try again when you have signal.", "message");
});
await test("signed in, then the signal goes: not asked for a new name", async () => {
  const sb = sandbox({ fetchImpl: async url => url.includes("/auth/v1/verify") ? ok(SESSION) : hang() }); sb.ctx.els.acCode = { value: "12345678" };
  await vm.runInContext(`acctCode()`, sb.ctx);
  if (!/You are signed in/.test(sb.html()) || /Choose your name/.test(sb.html())) throw new Error(sb.html().slice(0, 120));
});

/* ---- the Apple step happens once, at sign-in; deleting needs no second Apple sheet ---- */
await test("signing in with Apple sends Apple's code to be kept for the account", async () => {
  const sent = [];
  const sb = sandbox({ plugin: APPLE_OK, fetchImpl: async (url, o) => {
    if (url.includes("/auth/v1/token")) return ok(SESSION);
    if (url.includes("/functions/v1/apple-revoke")) { sent.push({ body: JSON.parse(o.body), auth: o.headers.Authorization }); return ok({ stored: true }); }
    return ok(null);
  } });
  await vm.runInContext(`acctApple()`, sb.ctx);
  eq(sent.length, 1, "store calls"); eq(sent[0].body, { action: "store", code: "c" }, "body"); eq(sent[0].auth, "Bearer a", "signed in as the new user");
});
await test("if keeping the code fails, the sign-in still goes through", async () => {
  const sb = sandbox({ plugin: APPLE_OK, fetchImpl: async (url) => url.includes("/auth/v1/token") ? ok(SESSION) : url.includes("apple-revoke") ? fail(500) : url.includes("my_profile") ? ok(null) : ok(null) });
  await vm.runInContext(`acctApple()`, sb.ctx);
  eq(vm.runInContext(`sbSession().uid`, sb.ctx), "u1", "uid");
  if (!sb.html().includes("Choose your name")) throw new Error("no name step");
});
function deleting({ provider = "apple", revoke = () => ok({ revoked: true }) } = {}) {
  const order = [];
  const p = { signIn: async () => ({}), authorize: async () => { order.push("authorize"); return { code: "x" }; } };
  const sb = sandbox({ plugin: p, fetchImpl: async (url, o) => {
    if (url.endsWith("/auth/v1/user")) return ok({ id: "u1", identities: [{ provider }] });
    if (url.includes("/functions/v1/apple-revoke")) { order.push("revoke:" + JSON.parse(o.body).action); return revoke(); }
    if (url.includes("/rpc/delete_my_account")) { order.push("delete"); return ok(null); }
    return ok(null);
  } });
  sb.store.set("paddock:session", JSON.stringify({ access_token: "a", refresh_token: "r", expires_at: 9999999999, uid: "u1" }));
  return { sb, order };
}
await test("deleting an Apple account cancels the Apple sign-in, then deletes, with no Apple sheet", async () => {
  const { sb, order } = deleting();
  await vm.runInContext(`acctDelete()`, sb.ctx);
  eq(order, ["revoke:revoke", "delete"], "order");
});
await test("if the cancel fails, the account is still deleted", async () => {
  const { sb, order } = deleting({ revoke: () => fail(500) });
  await vm.runInContext(`acctDelete()`, sb.ctx);
  eq(order, ["revoke:revoke", "delete"], "order");
});
await test("an email account is deleted without any Apple step", async () => {
  const { sb, order } = deleting({ provider: "email" });
  await vm.runInContext(`acctDelete()`, sb.ctx);
  eq(order, ["delete"], "order");
});

if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log("all passed");
