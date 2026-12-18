// Supabase Edge Function "apple-revoke": cancels a person's Sign in with Apple when they delete their account (Apple requires it).
// {action:"store", code}: right after Sign in with Apple the app sends Apple's one-time code; it is swapped for Apple's refresh token, kept in the
// locked table private.apple_tokens (supabase/apple_tokens.sql) for this user only. {action:"revoke"}: at account deletion the kept token is taken
// out and revoked at Apple, so deleting needs no second Apple sheet. Every call checks the caller's own sign-in first.
// Never blocks a deletion: a failure answers 200 {revoked:false, reason}. Deploy with "Verify JWT" OFF: the function checks the caller itself
// (/auth/v1/user with the app's own apikey), and the gateway's check would refuse the browser's CORS preflight.
// Secrets (Edge Functions > Secrets): APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY (the .p8 file's text). SUPABASE_URL is provided (SUPABASE_ANON_KEY is only a fallback).
// Apple's client secret must be ES256 (P-256): that is Apple's protocol, not a choice. Tests: tools/test_apple_revoke.mjs (Node 24 runs this file directly).
const CLIENT_ID = "com.tracksidepass.app";
type Env = Record<string, string | undefined>;
type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

const b64u = (b: ArrayBuffer | Uint8Array | string) => {
  const bytes = typeof b === "string" ? new TextEncoder().encode(b) : b instanceof Uint8Array ? b : new Uint8Array(b);
  let s = ""; for (const x of bytes) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const pem = (p: string) => Uint8Array.from(atob(p.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "")), (c) => c.charCodeAt(0));
// the app's page (tracksidepass.com) calls this from the browser, so every answer needs CORS headers and the preflight (OPTIONS) must be answered
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const out = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

async function clientSecret(env: Env): Promise<string> {
  const key = await crypto.subtle.importKey("pkcs8", pem(env.APPLE_PRIVATE_KEY || ""), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const iat = Math.floor(Date.now() / 1000);
  const head = b64u(JSON.stringify({ alg: "ES256", kid: env.APPLE_KEY_ID }));
  const body = b64u(JSON.stringify({ iss: env.APPLE_TEAM_ID, iat, exp: iat + 300, aud: "https://appleid.apple.com", sub: CLIENT_ID }));
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(`${head}.${body}`));
  return `${head}.${body}.${b64u(sig)}`;
}
const form = (o: Record<string, string>) => ({ method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(o).toString() });

export async function handle(req: Request, env: Env, f: Fetch): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { status: 200, headers: CORS });
  const auth = req.headers.get("Authorization") || "";
  if (!/^Bearer \S+$/.test(auth)) return out(401, { error: "Sign in first" });
  const who = await f(`${env.SUPABASE_URL}/auth/v1/user`, { headers: { apikey: req.headers.get("apikey") || env.SUPABASE_ANON_KEY || "", Authorization: auth } }).catch(() => null);
  if (!who || !who.ok) return out(401, { error: "Sign in first" });
  const uid = ((await who.json().catch(() => ({}))) as { id?: string }).id;
  if (!uid) return out(401, { error: "Sign in first" });
  const input = await req.json().catch(() => ({})) as { action?: unknown; code?: unknown };
  // the locked table (supabase/apple_tokens.sql), reached with the service role key that Supabase gives every function
  const rpc = (name: string, args: Record<string, unknown>) => f(`${env.SUPABASE_URL}/rest/v1/rpc/${name}`, { method: "POST", headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY || "", Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY || ""}`, "Content-Type": "application/json" }, body: JSON.stringify(args) });
  try {
    if (input.action === "revoke") {   // at account deletion: no Apple sheet, the token kept at sign-in is used and forgotten
      const t = await rpc("apple_token_take", { p_user: uid });
      const token = t.ok ? await t.json().catch(() => null) as string | null : null;
      if (!token) return out(200, { revoked: false, reason: "no token" });
      const v = await f("https://appleid.apple.com/auth/revoke", form({ token, token_type_hint: "refresh_token", client_id: CLIENT_ID, client_secret: await clientSecret(env) }));
      if (!v.ok) { console.log("apple revoke", v.status); return out(200, { revoked: false, reason: `revoke ${v.status}` }); }
      return out(200, { revoked: true });
    }
    if (typeof input.code !== "string" || !input.code) return out(200, input.action === "store" ? { stored: false, reason: "no code" } : { revoked: false, reason: "no code" });
    const secret = await clientSecret(env);
    const t = await f("https://appleid.apple.com/auth/token", form({ grant_type: "authorization_code", code: input.code, client_id: CLIENT_ID, client_secret: secret }));
    const tj = await t.json().catch(() => ({})) as { refresh_token?: string; error?: string };
    if (!t.ok || !tj.refresh_token) {
      console.log("apple token", t.status, tj.error || "");
      const reason = tj.error || `token ${t.status}`;
      return out(200, input.action === "store" ? { stored: false, reason } : { revoked: false, reason });
    }
    if (input.action === "store") {   // at sign-in: keep Apple's token for this user only
      const k = await rpc("apple_token_put", { p_user: uid, p_token: tj.refresh_token });
      if (!k.ok) { console.log("apple store", k.status); return out(200, { stored: false, reason: `store ${k.status}` }); }
      return out(200, { stored: true });
    }
    // older app pages: a fresh code at deletion, swapped and revoked at once
    const v = await f("https://appleid.apple.com/auth/revoke", form({ token: tj.refresh_token, token_type_hint: "refresh_token", client_id: CLIENT_ID, client_secret: secret }));
    if (!v.ok) { console.log("apple revoke", v.status); return out(200, { revoked: false, reason: `revoke ${v.status}` }); }
    return out(200, { revoked: true });
  } catch (e) {
    console.log("apple-revoke", String(e).slice(0, 200)); return out(200, input.action === "store" ? { stored: false, reason: "error" } : { revoked: false, reason: "error" });
  }
}

declare const Deno: { serve: (h: (r: Request) => Promise<Response>) => void; env: { toObject: () => Env } } | undefined;
if (typeof Deno !== "undefined") Deno.serve((r) => handle(r, Deno!.env.toObject(), fetch));
