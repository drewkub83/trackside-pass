#!/usr/bin/env node
/* Tests for the Supabase edge function supabase/functions/apple-revoke (cancels a person's Sign in with Apple when they delete their account).
   Node 24 runs the TypeScript directly; Apple and Supabase are stand-ins, the signing key is made up here. No network.
   Run: node tools/test_apple_revoke.mjs   (exit 0 = all passed) */
import { webcrypto as wc } from "node:crypto";
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url";
// the repo's package.json makes .ts load as CommonJS, so load a copy as an ES module (.mts); the function file itself is what Supabase deploys
const fnSrc = path.join(path.dirname(fileURLToPath(import.meta.url)), "../supabase/functions/apple-revoke/index.ts");
const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "apple-revoke-")), "index.mts"); fs.copyFileSync(fnSrc, tmp);
const { handle } = await import(pathToFileURL(tmp).href);

const kp = await wc.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const der = Buffer.from(await wc.subtle.exportKey("pkcs8", kp.privateKey)).toString("base64");
const ENV = { SUPABASE_URL: "https://sb.test", SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "svc", APPLE_TEAM_ID: "TEAM123", APPLE_KEY_ID: "KEY456",
  APPLE_PRIVATE_KEY: `-----BEGIN PRIVATE KEY-----\n${der.match(/.{1,64}/g).join("\n")}\n-----END PRIVATE KEY-----` };

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
function apple({ user = json(200, { id: "u1" }), token = json(200, { refresh_token: "rt" }), revoke = new Response("", { status: 200 }), stored = {} } = {}) {
  const seen = [];
  const f = async (url, init = {}) => {
    let form = null; try { form = init.body ? Object.fromEntries(new URLSearchParams(String(init.body))) : null; } catch (e) {}
    seen.push({ url: String(url), init, form });
    if (String(url).endsWith("/auth/v1/user")) return user.clone();
    // stand-in for the locked table (supabase/apple_tokens.sql), reachable only with the service role key
    if (String(url).includes("/rest/v1/rpc/apple_token_")) {
      if (new Headers(init.headers).get("apikey") !== "svc") return json(401, {});
      const b = JSON.parse(init.body);
      if (String(url).endsWith("apple_token_put")) { stored[b.p_user] = b.p_token; return new Response(null, { status: 204 }); }
      const t = stored[b.p_user] ?? null; delete stored[b.p_user]; return json(200, t);
    }
    if (String(url) === "https://appleid.apple.com/auth/token") return token.clone();
    if (String(url) === "https://appleid.apple.com/auth/revoke") return revoke.clone();
    return json(404, {});
  };
  return { f, seen };
}
const req = (body, auth = "Bearer usertoken") => new Request("https://fn.test/apple-revoke", { method: "POST", headers: auth ? { Authorization: auth, "Content-Type": "application/json" } : { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const b64d = s => JSON.parse(Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString());

let failed = 0;
async function test(name, fn) { try { await fn(); console.log("ok   " + name); } catch (e) { failed++; console.log("FAIL " + name + "\n     " + (e && e.message)); } }
function eq(a, b, what) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); }

await test("no Authorization header: 401, Apple never called", async () => {
  const a = apple(); const r = await handle(req({ code: "c" }, null), ENV, a.f);
  eq(r.status, 401, "status"); eq(a.seen.filter(x => x.url.includes("apple.com")).length, 0, "apple calls");
});
await test("a token Supabase does not accept: 401", async () => {
  const a = apple({ user: json(401, { msg: "bad jwt" }) }); const r = await handle(req({ code: "c" }), ENV, a.f);
  eq(r.status, 401, "status");
});
await test("exchanges the code and revokes the refresh token", async () => {
  const a = apple(); const r = await handle(req({ code: "c1" }), ENV, a.f);
  eq(r.status, 200, "status"); eq(await r.json(), { revoked: true }, "body");
  const t = a.seen.find(x => x.url === "https://appleid.apple.com/auth/token"), v = a.seen.find(x => x.url === "https://appleid.apple.com/auth/revoke");
  eq([t.form.grant_type, t.form.code, t.form.client_id], ["authorization_code", "c1", "com.tracksidepass.app"], "token form");
  eq([v.form.token, v.form.token_type_hint, v.form.client_id], ["rt", "refresh_token", "com.tracksidepass.app"], "revoke form");
  const [h, c, sig] = t.form.client_secret.split(".");
  eq([b64d(h).alg, b64d(h).kid], ["ES256", "KEY456"], "secret header");
  const cl = b64d(c); eq([cl.iss, cl.sub, cl.aud], ["TEAM123", "com.tracksidepass.app", "https://appleid.apple.com"], "secret claims");
  if (!(cl.exp > cl.iat && cl.exp - cl.iat <= 300)) throw new Error("exp not within 5 minutes");
  const good = await wc.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, kp.publicKey, Buffer.from(sig.replace(/-/g, "+").replace(/_/g, "/"), "base64"), new TextEncoder().encode(`${h}.${c}`));
  eq(good, true, "signature");
});
await test("Apple refuses the code: 200 with revoked false, never an error", async () => {
  const a = apple({ token: json(400, { error: "invalid_grant" }) }); const r = await handle(req({ code: "old" }), ENV, a.f);
  eq(r.status, 200, "status"); const j = await r.json(); eq(j.revoked, false, "revoked"); if (!j.reason) throw new Error("no reason");
  eq(a.seen.some(x => x.url === "https://appleid.apple.com/auth/revoke"), false, "revoke not called");
});
await test("no code in the body: 200 with revoked false", async () => {
  const a = apple(); const r = await handle(req({}), ENV, a.f);
  eq(r.status, 200, "status"); eq((await r.json()).revoked, false, "revoked");
});

await test("the browser's preflight (OPTIONS) is answered with CORS headers", async () => {
  const a = apple(); const r = await handle(new Request("https://fn.test/apple-revoke", { method: "OPTIONS", headers: { Origin: "https://tracksidepass.com" } }), ENV, a.f);
  eq(r.status, 200, "status");
  if (!/authorization/i.test(r.headers.get("Access-Control-Allow-Headers") || "")) throw new Error("no Allow-Headers with authorization");
  if (!r.headers.get("Access-Control-Allow-Origin")) throw new Error("no Allow-Origin");
  eq(a.seen.length, 0, "no calls");
});
await test("every answer carries Access-Control-Allow-Origin", async () => {
  for (const [rq, f] of [[req({ code: "c1" }), apple().f], [req({ code: "c" }, null), apple().f], [req({ code: "old" }), apple({ token: json(400, { error: "invalid_grant" }) }).f]]) {
    const r = await handle(rq, ENV, f);
    if (!r.headers.get("Access-Control-Allow-Origin")) throw new Error(`status ${r.status} has no Allow-Origin`);
  }
});

await test("the sign-in check uses the caller's own apikey", async () => {
  const a = apple(); const r0 = new Request("https://fn.test/apple-revoke", { method: "POST", headers: { Authorization: "Bearer usertoken", apikey: "sb_publishable_x", "Content-Type": "application/json" }, body: JSON.stringify({ code: "c1" }) });
  await handle(r0, ENV, a.f);
  eq(new Headers(a.seen.find(x => x.url.endsWith("/auth/v1/user")).init.headers).get("apikey"), "sb_publishable_x", "apikey");
});

/* ---- the Apple step at sign-in: store the token, so deleting needs no second Apple sheet ---- */
await test("store: swaps the sign-in code and keeps the token for this user", async () => {
  const stored = {}; const a = apple({ stored }); const r = await handle(req({ action: "store", code: "c1" }), ENV, a.f);
  eq(await r.json(), { stored: true }, "body"); eq(stored, { u1: "rt" }, "stored");
  eq(a.seen.some(x => x.url === "https://appleid.apple.com/auth/revoke"), false, "nothing revoked");
});
await test("store: Apple refuses the code: stored false with Apple's reason, nothing kept", async () => {
  const stored = {}; const a = apple({ stored, token: json(400, { error: "invalid_client" }) }); const r = await handle(req({ action: "store", code: "c1" }), ENV, a.f);
  eq(r.status, 200, "status"); eq(await r.json(), { stored: false, reason: "invalid_client" }, "body"); eq(stored, {}, "stored");
});
await test("revoke: takes this user's kept token and revokes it at Apple, no code needed", async () => {
  const stored = { u1: "rt9", u2: "other" }; const a = apple({ stored }); const r = await handle(req({ action: "revoke" }), ENV, a.f);
  eq(await r.json(), { revoked: true }, "body");
  const v = a.seen.find(x => x.url === "https://appleid.apple.com/auth/revoke");
  eq([v.form.token, v.form.token_type_hint], ["rt9", "refresh_token"], "revoke form");
  eq(stored, { u2: "other" }, "only this user's token is gone");
  eq(a.seen.some(x => x.url === "https://appleid.apple.com/auth/token"), false, "no code swap");
});
await test("revoke: nothing kept for this user: revoked false, Apple never called", async () => {
  const a = apple({ stored: { u2: "other" } }); const r = await handle(req({ action: "revoke" }), ENV, a.f);
  eq(await r.json(), { revoked: false, reason: "no token" }, "body");
  eq(a.seen.some(x => x.url.includes("apple.com")), false, "apple calls");
});

if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log("all passed");
