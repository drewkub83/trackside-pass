// Supabase Edge Function "push": sends a phone notification for one row of `notifications`.
// Called by the database trigger private.notify_push() with {id} and the header x-push-secret. Deploy it with "Verify JWT" OFF (the secret is the check).
// Secrets (Edge Functions > Secrets): PUSH_SECRET, APNS_KEY (the .p8 file's text), APNS_KEY_ID, APNS_TEAM_ID, APNS_TOPIC (the bundle id),
// FCM_SERVICE_ACCOUNT (the Firebase service-account JSON). SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided automatically.
// Free tiers: APNs and FCM cost nothing. Dead tokens are deleted when a service says they are gone.
const URL_ = Deno.env.get("SUPABASE_URL")!, SVC = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const rest = (path: string, init: RequestInit = {}) => fetch(`${URL_}/rest/v1/${path}`, { ...init, headers: { apikey: SVC, Authorization: `Bearer ${SVC}`, "Content-Type": "application/json", ...(init.headers || {}) } });
const b64u = (b: ArrayBuffer | Uint8Array | string) => { const bytes = typeof b === "string" ? new TextEncoder().encode(b) : b instanceof Uint8Array ? b : new Uint8Array(b); let s = ""; bytes.forEach((x) => (s += String.fromCharCode(x))); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const pem = (p: string) => Uint8Array.from(atob(p.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "")), (c) => c.charCodeAt(0));

let apnsJwt: { t: string; at: number } | null = null;
async function apnsToken() {
  if (apnsJwt && Date.now() - apnsJwt.at < 50 * 60 * 1000) return apnsJwt.t;
  const key = await crypto.subtle.importKey("pkcs8", pem(Deno.env.get("APNS_KEY")!), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const head = b64u(JSON.stringify({ alg: "ES256", kid: Deno.env.get("APNS_KEY_ID") })), body = b64u(JSON.stringify({ iss: Deno.env.get("APNS_TEAM_ID"), iat: Math.floor(Date.now() / 1000) }));
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(`${head}.${body}`));
  apnsJwt = { t: `${head}.${body}.${b64u(sig)}`, at: Date.now() }; return apnsJwt.t;
}
// returns "ok" | "dead" | "retry"
async function sendApns(token: string, title: string, body: string, data: Record<string, string>): Promise<string> {
  const jwt = await apnsToken(); let dead = 0;
  for (const host of ["api.push.apple.com", "api.sandbox.push.apple.com"]) {     // a build run from Xcode uses the sandbox, TestFlight and the App Store the production server
    const r = await fetch(`https://${host}/3/device/${token}`, { method: "POST", headers: { authorization: `bearer ${jwt}`, "apns-topic": Deno.env.get("APNS_TOPIC")!, "apns-push-type": "alert", "apns-priority": "10" }, body: JSON.stringify({ aps: { alert: { title, body }, sound: "default" }, ...data }) });
    if (r.ok) return "ok";
    const j = await r.json().catch(() => ({})); const why = j.reason || "";
    if (why === "BadDeviceToken" || why === "Unregistered" || r.status === 410) { dead++; continue; }
    console.log("apns", host, r.status, why); if (why === "TooManyRequests" || r.status >= 500) return "retry";
  }
  return dead === 2 ? "dead" : "retry";
}
let fcm: { t: string; at: number } | null = null;
async function fcmToken(sa: any) {
  if (fcm && Date.now() - fcm.at < 50 * 60 * 1000) return fcm.t;
  const key = await crypto.subtle.importKey("pkcs8", pem(sa.private_key), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const now = Math.floor(Date.now() / 1000), head = b64u(JSON.stringify({ alg: "RS256", typ: "JWT" })), body = b64u(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${head}.${body}`));
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${head}.${body}.${b64u(sig)}` });
  const j = await r.json(); if (!j.access_token) throw new Error("fcm oauth: " + JSON.stringify(j)); fcm = { t: j.access_token, at: Date.now() }; return fcm.t;
}
async function sendFcm(token: string, title: string, body: string, data: Record<string, string>): Promise<string> {
  const sa = JSON.parse(Deno.env.get("FCM_SERVICE_ACCOUNT")!), access = await fcmToken(sa);
  const r = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, { method: "POST", headers: { Authorization: `Bearer ${access}`, "Content-Type": "application/json" },
    body: JSON.stringify({ message: { token, notification: { title, body }, data, android: { priority: "high", notification: { icon: "ic_stat_icon", color: "#C97F5F" } } } }) });
  if (r.ok) return "ok";
  const j = await r.json().catch(() => ({})); const st = j.error?.details?.[0]?.errorCode || j.error?.status || "";
  if (st === "UNREGISTERED" || st === "NOT_FOUND" || st === "INVALID_ARGUMENT") return "dead";
  console.log("fcm", r.status, JSON.stringify(j).slice(0, 200)); return "retry";
}
// ---- lock screen cards (iPhone Live Activity): what each card should show now, by the same rule as liveActivitySync() in js/app.js ----
// plan = [{n, r, k, s, e, p}] (ms), including sessions that ended in the last 3 hours. On track leads (your series order, then the latest start); between sessions
// the card shows the next one only when it starts within LIVE_GAP_MIN of the last one ending (Dec 5 2026; it used to count down up to 8 hours); otherwise it ends.
// Dates inside content-state are Swift's own: seconds since 2001-01-01.
const LIVE_GAP_MIN = 10, LIVE_LEAD_MIN = 15;   // same as in js/app.js
export function liveState(plan: any, now: number): { sig: string; state: any; stale: number } | null {
  const ok = (Array.isArray(plan) ? plan : []).filter((x: any) => x && Number.isFinite(x.s) && Number.isFinite(x.e) && x.e > now && typeof x.n === "string").sort((a: any, b: any) => a.s - b.s);
  const live = ok.filter((x: any) => x.s <= now), nxt = ok.filter((x: any) => x.s > now)[0];
  const lastEnd = Math.max(0, ...(Array.isArray(plan) ? plan : []).filter((x: any) => x && Number.isFinite(x.e) && x.e <= now).map((x: any) => x.e));
  const bridge = !live.length && nxt && lastEnd && now - lastEnd < 3 * 3600000 && nxt.s - lastEnd <= LIVE_GAP_MIN * 60000 ? nxt : null;
  const lead = !live.length && !bridge && nxt && nxt.s - now <= LIVE_LEAD_MIN * 60000 && !(lastEnd > nxt.s - LIVE_LEAD_MIN * 60000) ? nxt : null;   // a "starts in" card the app put up
  const pick = live.length ? live.sort((a: any, b: any) => (a.p || 0) - (b.p || 0) || b.s - a.s)[0] : (bridge || lead);
  if (!pick) return null;
  const next = ok.filter((x: any) => x !== pick && x.s > pick.s).sort((a: any, b: any) => a.s - b.s)[0], on = pick.s <= now, apple = (ms: number) => ms / 1000 - 978307200;
  const state: any = { sessionName: pick.n.slice(0, 80), series: String(pick.r || "").slice(0, 60), kind: String(pick.k || "other"), start: apple(pick.s), end: apple(pick.e), nextName: next ? next.n.slice(0, 80) : "", live: on };
  if (next) state.nextStart = apple(next.s);
  return { sig: `${pick.s}|${state.sessionName}|${on}|${state.nextName}`, state, stale: Math.floor((on ? pick.e : pick.s) / 1000) };
}
// the card's last content, sent with an "end" (Dec 5 2026: an end without content-state was accepted by Apple but the phone kept the card up)
export function liveFinal(plan: any, now: number): any {
  const all = (Array.isArray(plan) ? plan : []).filter((x: any) => x && Number.isFinite(x.s) && Number.isFinite(x.e) && typeof x.n === "string").sort((a: any, b: any) => a.s - b.s);
  const done = all.filter((x: any) => x.e <= now), last = done[done.length - 1] || all[0], apple = (ms: number) => ms / 1000 - 978307200;
  if (!last) return { sessionName: "", series: "", kind: "other", start: apple(now), end: apple(now), nextName: "", live: false };
  const next = all.find((x: any) => x.s > now);
  const st: any = { sessionName: last.n.slice(0, 80), series: String(last.r || "").slice(0, 60), kind: String(last.k || "other"), start: apple(last.s), end: apple(last.e), nextName: next ? next.n.slice(0, 80) : "", live: false };
  if (next) st.nextStart = apple(next.s);
  return st;
}
// A track's timetable from the site, as a card plan (the same items the app makes). Used for phones that registered a track, so the app need not be open.
const zoneMs = (d: string, t: string, tz: string) => {   // "2026-12-06" + "17:00" in the track's zone -> ms since 1970
  const guess = Date.parse(`${d}T${t}:00Z`), fmt = new Intl.DateTimeFormat("en-CA", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
  const off = (ms: number) => { const p = Object.fromEntries(fmt.formatToParts(new Date(ms)).map((x) => [x.type, x.value])); return Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`) - ms; };
  return guess - off(guess - off(guess));
};
const MAIN_SERIES = /Formula 1|MotoGP$|WeatherTech|FIA WEC|NASCAR Cup|IndyCar|GT World Challenge/i;
export function trackPlan(text: string, now: number): { plan: any[]; short: string } | null {
  const tz = (/"tz":\s*"([^"]+)"/.exec(text) || [])[1], short = (/"short":\s*"([^"]+)"/.exec(text) || [])[1] || "", block = (/"sessions":\s*(\[[^\]]*\])/.exec(text) || [])[1];
  if (!tz || !block) return null;
  let list: any[]; try { list = JSON.parse(block); } catch (_) { return null; }
  // a 24 hour race listed in two halves split at midnight is one race (same rule as joinHalves in js/app.js)
  const part = /\s*[\u2014\u2013-]\s*hours? \d.*$/i, sessions: any[] = [];
  for (const x of list.filter((x) => x && !x.fan && x.d && x.s && typeof x.n === "string")) {
    const n = x.n.replace(part, ""), prev = n !== x.n && sessions.find((p) => p.half && p.n === n);
    if (prev) { prev.e = x.e; prev.ed = x.d; } else sessions.push(n !== x.n ? { ...x, n, half: true } : x);
  }
  const plan = sessions.map((x) => {
    const s = zoneMs(x.d, x.s, tz), guess = /Qualif|Shootout/i.test(x.n) ? 25 : /Race|8 Hour/i.test(x.n) ? 60 : /Practice|Test/i.test(x.n) ? 50 : 30;
    let e = x.e ? zoneMs(x.ed || x.d, x.e, tz) : s + (x.m || guess) * 60000; if (e <= s) e += 86400000;
    const cut = x.n.indexOf(" - "), name = x.n.replace("WeatherTech Championship", "WeatherTech").replace("Michelin Pilot Challenge", "Pilot Challenge").replace("VP Racing SportsCar Challenge", "VP Challenge").replace(" - ", " \u00b7 ");
    const series = cut < 0 ? "" : x.n.slice(cut + 3);
    return { n: name, r: series, k: /qualif|shootout|superpole|hyperpole/i.test(x.n) ? "qualifying" : /practice/i.test(x.n) ? "practice" : /\brace\b|sprint|feature|hours? of|rolex/i.test(x.n) ? "race" : "other", s, e, p: MAIN_SERIES.test(series) ? 0 : 1 };
  }).filter((x) => x.e > now - 3 * 3600000 && x.s < now + 36 * 3600000).sort((a, b) => a.s - b.s);
  return { plan, short };
}
const planCache = new Map<string, { at: number; text: string }>();
async function timetable(track: string, now: number) {
  let hit = planCache.get(track);
  if (!hit || now - hit.at > 5 * 60000) {
    try { const r = await fetch(`https://tracksidepass.com/data/${encodeURIComponent(track)}.js`); if (!r.ok) return null; hit = { at: now, text: await r.text() }; planCache.set(track, hit); } catch (_) { return null; }
  }
  return trackPlan(hit.text, now);
}
async function sendLive(token: string, aps: Record<string, unknown>): Promise<string> {
  const jwt = await apnsToken(); let dead = 0;
  for (const host of ["api.push.apple.com", "api.sandbox.push.apple.com"]) {
    const r = await fetch(`https://${host}/3/device/${token}`, { method: "POST", headers: { authorization: `bearer ${jwt}`, "apns-topic": `${Deno.env.get("APNS_TOPIC")}.push-type.liveactivity`, "apns-push-type": "liveactivity", "apns-priority": "10" }, body: JSON.stringify({ aps }) });
    if (r.ok) return "ok";
    const j = await r.json().catch(() => ({})); const why = j.reason || "";
    if (why === "BadDeviceToken" || why === "Unregistered" || r.status === 410) { dead++; continue; }
    console.log("apns live", host, r.status, why); return "retry";
  }
  return dead === 2 ? "dead" : "retry";
}
// ---- rain alerts: is rain about to start at a track? ----
// minutely = Open-Meteo-shaped minutely_15 ({time: local "YYYY-MM-DDTHH:MM" = END of each 15-minute bucket, precipitation: mm per bucket}); nowLocalMs = the track's wall clock read as UTC milliseconds.
// Returns minutes until the rain starts (0 to 20) and its strength when it is dry now and wet within 20 minutes, else null.
export function rainSoon(minutely: any, currentMm: number, nowLocalMs: number): { mins: number; level: string } | null {
  const THR = 0.15;      // mm per 15 minutes, about 0.6 mm/h: drizzle
  if (!minutely || !minutely.time || !minutely.precipitation) return null;
  const slots = minutely.time.map((t: string, i: number) => ({ s: Date.parse(t + ":00Z") - 15 * 60000, e: Date.parse(t + ":00Z"), p: minutely.precipitation[i] })).filter((x: any) => x.e > nowLocalMs && x.p !== null);
  if (!slots.length || (currentMm || 0) >= 0.1 || slots[0].p >= THR && slots[0].s <= nowLocalMs) return null;     // already raining: not news
  const k = slots.findIndex((x: any) => x.p >= THR);
  if (k < 0) return null;
  const mins = Math.max(0, Math.round((slots[k].s - nowLocalMs) / 60000)); if (mins > 20) return null;
  const peak = Math.max(...slots.slice(k, k + 4).map((x: any) => x.p)) * 4;      // mm/h
  return { mins, level: peak >= 7.6 ? "heavy" : peak >= 2.5 ? "moderate" : "light" };
}
const localNow = (tz: string) => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date()).map((x) => [x.type, x.value])); return Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`); };
const trackShort = async (id: string) => { try { return (/"short":"([^"]+)"/.exec(await (await fetch(`https://tracksidepass.com/data/${encodeURIComponent(id)}.js`)).text()) || [])[1] || id; } catch (_) { return id; } };
const text = (n: any, track = "") => n.type === "league_joined" ? ["New league member", `${n.data?.name || "Someone"} joined ${n.data?.league || "your league"}`] : n.type === "friend_request" ? ["Friend request", `${n.data?.name || "Someone"} wants to be friends`] : n.type === "friend_accepted" ? ["Friend request accepted", `${n.data?.name || "Someone"} accepted your friend request`] : n.type === "friend_checkin" ? [`${n.data?.name || "A friend"} checked in`, `${n.data?.name || "A friend"} is at ${track || "the track"}`] : ["Trackside Pass", "You have a new notification"];

Deno.serve(async (req) => {
  if (!Deno.env.get("PUSH_SECRET") || req.headers.get("x-push-secret") !== Deno.env.get("PUSH_SECRET")) return new Response("no", { status: 401 });
  const input = await req.json().catch(() => ({}));
  if (input.ping) {   // a configuration check (needs the secret): which secrets exist and whether the keys can be read; sends nothing
    const have = (k: string) => !!Deno.env.get(k), res: Record<string, unknown> = { PUSH_SECRET: true, APNS_KEY: have("APNS_KEY"), APNS_KEY_ID: have("APNS_KEY_ID"), APNS_TEAM_ID: have("APNS_TEAM_ID"), APNS_TOPIC: have("APNS_TOPIC"), FCM_SERVICE_ACCOUNT: have("FCM_SERVICE_ACCOUNT") };
    try { await apnsToken(); res.apnsKeyReadable = true; } catch (e) { res.apnsKeyReadable = String(e).slice(0, 120); }
    try { if (have("FCM_SERVICE_ACCOUNT")) { await fcmToken(JSON.parse(Deno.env.get("FCM_SERVICE_ACCOUNT")!)); res.fcmLogin = true; } } catch (e) { res.fcmLogin = String(e).slice(0, 160); }
    return new Response(JSON.stringify(res), { headers: { "Content-Type": "application/json" } });
  }
  if (input.live) {     // lock screen cards (called every minute by pg_cron while any card is registered)
    const r = await rest(`live_tokens?expires_at=gt.${new Date().toISOString()}&select=token,plan,sig,track,start_token&limit=1000`);
    const rows: { token: string; plan: unknown; sig: string; track: string; start_token: string | null }[] = r.ok ? await r.json() : [];
    const count = { cards: rows.length, sent: 0, ended: 0, dead: 0 };
    for (const row of rows) {
      const now = Date.now(), at = `live_tokens?token=eq.${row.token}`;
      if (row.start_token) { const t = await timetable(row.track, now); if (!t) continue; row.plan = t.plan; }   // the site's timetable as it is now
      const s = liveState(row.plan, now);
      if (s && s.sig === row.sig) continue;
      let res = "retry";
      try { res = await sendLive(row.token, s ? { timestamp: Math.floor(now / 1000), event: "update", "content-state": s.state, "stale-date": s.stale } : { timestamp: Math.floor(now / 1000), event: "end", "content-state": liveFinal(row.plan, now), "dismissal-date": Math.floor(now / 1000) }); } catch (e) { console.log("live send failed", String(e)); }
      if (res === "dead") { count.dead++; await rest(at, { method: "DELETE" }); }
      else if (res === "ok" && s) { count.sent++; await rest(at, { method: "PATCH", body: JSON.stringify({ sig: s.sig }) }); }
      else if (res === "ok") { count.ended++; await rest(at, { method: "DELETE" }); }
    }
    // push-to-start (iPhone build 13+): a phone registered for a track (arrived there, or "I'm going") gets a card when a session goes on track,
    // once per session, and never while it has a card up
    const iso = new Date().toISOString(), sr = await rest(`live_start?expires_at=gt.${iso}&from_at=lte.${iso}&select=token,track,started&order=created_at.desc&limit=2000`);
    const starts: { token: string; track: string; started: number }[] = sr.ok ? await sr.json() : [];
    const st = { phones: starts.length, started: 0 };
    if (starts.length) {
      const ur = await rest(`live_tokens?expires_at=gt.${iso}&start_token=not.is.null&select=start_token&limit=2000`);
      const up = new Set<string>(ur.ok ? (await ur.json()).map((x: any) => x.start_token) : []);
      for (const row of ur.ok ? starts : []) {
        if (up.has(row.token)) continue;
        const now = Date.now(), t = await timetable(row.track, now), s = t && liveState(t.plan, now);
        if (!t || !s || !s.state.live) continue;
        const ps = Math.round((s.state.start + 978307200) * 1000);
        if (Number(row.started) >= ps) continue;
        const short = t.short || row.track, at = `live_start?token=eq.${row.token}&track=eq.${row.track}`;
        let res = "retry";
        try { res = await sendLive(row.token, { timestamp: Math.floor(now / 1000), event: "start", "attributes-type": "LiveSessionAttributes", attributes: { trackId: row.track, track: short },
          "content-state": s.state, "stale-date": s.stale, alert: { title: s.state.sessionName, body: `On track now at ${short}` } }); } catch (e) { console.log("live start failed", String(e)); }
        if (res === "ok") { st.started++; up.add(row.token); await rest(at, { method: "PATCH", body: JSON.stringify({ started: ps }) }); }
        else if (res === "dead") await rest(`live_start?token=eq.${row.token}`, { method: "DELETE" });
      }
    }
    return new Response(JSON.stringify({ live: count, start: st }), { headers: { "Content-Type": "application/json" } });
  }
  if (input.rain) {     // rain alerts (called every 5 minutes by pg_cron, see schema.sql)
    const r = await rest("rpc/rain_candidates", { method: "POST", body: "{}" });
    const rows: { user_id: string; token: string; platform: string; track: string }[] = r.ok ? await r.json() : [];
    const byTrack: Record<string, typeof rows> = {}; rows.forEach((w) => (byTrack[w.track] ||= []).push(w));
    const report: Record<string, string> = {};
    for (const [track, list] of Object.entries(byTrack)) {
      try {
        const txt = await (await fetch(`https://tracksidepass.com/data/${track}.js`)).text();
        const geo = JSON.parse((/"geo":(\{[^}]*\})/.exec(txt) || [])[1]), tz = (/"tz":"([^"]+)"/.exec(txt) || [])[1], short = (/"short":"([^"]+)"/.exec(txt) || [])[1] || track;
        const wr = await fetch(`https://tracksidepass.com/api/weather?lat=${((geo.n + geo.s) / 2).toFixed(3)}&lon=${((geo.w + geo.e) / 2).toFixed(3)}&tz=${encodeURIComponent(tz)}`);
        const w = await wr.json(), soon = rainSoon(w.minutely_15, w.current && w.current.precipitation, localNow(tz));
        if (!soon) { report[track] = "dry"; continue; }
        const body = soon.mins <= 2 ? `${soon.level[0].toUpperCase() + soon.level.slice(1)} rain is starting now.` : `${soon.level[0].toUpperCase() + soon.level.slice(1)} rain is expected in about ${soon.mins} minutes.`, data = { type: "rain_alert", track };
        let ok = 0; const done = new Set<string>();
        for (const t of list) {
          let res = "retry";
          try { res = t.platform === "ios" ? await sendApns(t.token, `Rain at ${short}`, body, data) : await sendFcm(t.token, `Rain at ${short}`, body, data); } catch (e) { console.log("send failed", t.platform, String(e)); }
          if (res === "ok") { ok++; done.add(t.user_id); } if (res === "dead") await rest(`push_tokens?token=eq.${encodeURIComponent(t.token)}`, { method: "DELETE" });
        }
        if (done.size) await rest("rpc/rain_mark", { method: "POST", body: JSON.stringify({ p_users: [...done], p_track: track }) });
        report[track] = `alert ${soon.mins} min ${soon.level}: sent ${ok}`;
      } catch (e) { report[track] = "error " + String(e).slice(0, 80); }
    }
    return new Response(JSON.stringify({ rain: { candidates: rows.length, tracks: report } }), { headers: { "Content-Type": "application/json" } });
  }
  if (input.picks) {   // the Thursday "lock in your picks" nudge (called by pg_cron, see schema.sql): one push per phone per game
    const r = await rest("rpc/pick_reminder_targets", { method: "POST", body: "{}" });
    const rows: { token: string; platform: string; game_key: string; title: string; quali_start: string | null }[] = r.ok ? await r.json() : [];
    let ok = 0, dead = 0;
    for (const w of rows) {
      const early = w.quali_start && new Date(w.quali_start).getTime() > Date.now();
      const body = `${w.title}: pick your podium ${early ? "before qualifying for the +25% early bonus." : "before the race starts."}`, data = { type: "pick_reminder", game: w.game_key };
      let res = "retry";
      try { res = w.platform === "ios" ? await sendApns(w.token, "Lock in your picks", body, data) : await sendFcm(w.token, "Lock in your picks", body, data); } catch (e) { console.log("send failed", w.platform, String(e)); }
      if (res === "ok") ok++; if (res === "dead") { dead++; await rest(`push_tokens?token=eq.${encodeURIComponent(w.token)}`, { method: "DELETE" }); }
    }
    return new Response(JSON.stringify({ picks: { targets: rows.length, sent: ok, dead } }), { headers: { "Content-Type": "application/json" } });
  }
  if (input.leagues) {   // "you are 2nd in <league>" after a race is scored (pg_cron, see supabase/leagues.sql): the database says who and what, and marks them told
    const r = await rest("rpc/league_push_targets", { method: "POST", body: "{}" });
    const rows: { token: string; platform: string; game_key: string; title: string; body: string }[] = r.ok ? await r.json() : [];
    let ok = 0, dead = 0;
    for (const w of rows) {
      const data = { type: "league_result", game: w.game_key };
      let res = "retry";
      try { res = w.platform === "ios" ? await sendApns(w.token, w.title, w.body, data) : await sendFcm(w.token, w.title, w.body, data); } catch (e) { console.log("send failed", w.platform, String(e)); }
      if (res === "ok") ok++; if (res === "dead") { dead++; await rest(`push_tokens?token=eq.${encodeURIComponent(w.token)}`, { method: "DELETE" }); }
    }
    return new Response(JSON.stringify({ leagues: { targets: rows.length, sent: ok, dead } }), { headers: { "Content-Type": "application/json" } });
  }
  const { id } = input;
  if (!Number.isInteger(id)) return new Response("bad request", { status: 400 });
  const n = (await (await rest(`notifications?id=eq.${id}&select=id,user_id,type,data`)).json())[0];
  if (!n) return new Response("gone", { status: 404 });
  const toks: { token: string; platform: string }[] = await (await rest(`push_tokens?user_id=eq.${n.user_id}&select=token,platform`)).json();
  const [title, body] = text(n, n.type === "friend_checkin" ? await trackShort(String(n.data?.track || "")) : ""), data: Record<string, string> = { type: String(n.type), name: String(n.data?.name || "") }; const out: Record<string, string> = {};
  if (n.type === "friend_checkin") data.track = String(n.data?.track || "");
  for (const t of toks) {
    let r = "retry";
    try { r = t.platform === "ios" ? await sendApns(t.token, title, body, data) : await sendFcm(t.token, title, body, data); } catch (e) { console.log("send failed", t.platform, String(e)); }
    out[t.token.slice(0, 8)] = r;
    if (r === "dead") await rest(`push_tokens?token=eq.${encodeURIComponent(t.token)}`, { method: "DELETE" });
  }
  return new Response(JSON.stringify({ sent: out }), { headers: { "Content-Type": "application/json" } });
});
