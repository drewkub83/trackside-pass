/* ---- Accounts, friends and leaderboards (Supabase) ----
   Optional and local-first: the app works exactly as before without an account. Signing in (email + a one-time code, no password) backs up your
   Pick-your-podium picks to the server, which then locks them at the start of the race, banks the win chance and timing bonus itself, scores them
   from the official result and ranks you against your friends and everyone else (schema and rules: supabase/schema.sql; tested in tools/sync_games.mjs's
   sibling tests). Plain fetch to Supabase's REST endpoints, no library. Loaded after js/app.js, shares its globals (K, picksAll, gameKey, ENTRIES, esc, toast ...).
   Everything is off until SB.url and SB.key (the project URL and its public "anon" key: safe to ship, the database rules decide what anyone can do) are set. */
const SB = { url: "https://hspehgxhksctfegcfgyv.supabase.co", key: "sb_publishable_wWDezKw6jjcELQ3Mvjz5qQ_9CA5rF_l" };   // both public by design: the database rules decide what anyone can do
const sbOn = () => !!(SB.url && SB.key);
const sbEsc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* ---- session ---- */
function sbSession() { try { return JSON.parse(localStorage.getItem(K.session) || "null"); } catch (e) { return null; } }
function sbStore(s) { try { if (s) localStorage.setItem(K.session, JSON.stringify(s)); else localStorage.removeItem(K.session); } catch (e) {} }
function sbShape(j) { return { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Math.floor(Date.now() / 1000) + (j.expires_in || 3600), uid: j.user && j.user.id, email: j.user && j.user.email }; }
async function sbJson(path, opts) {
  const [r, j] = await late(fetch(SB.url + path, opts).then(async r => [r, await r.json().catch(() => null)]), 20000).catch(() => { throw new Error("No connection. Try again when you have signal."); });   // 20 s: longer than the garage's own 15 s limit
  if (!r.ok) { const err = new Error((j && (j.message || j.msg || j.error_description || j.error)) || ("Error " + r.status)); err.status = r.status; err.code = j && j.code; throw err; }
  return j;
}
let sbRefreshing = null;
async function sbToken() {
  let s = sbSession(); if (!s) return null;
  if (s.expires_at - 60 > Date.now() / 1000) return s.access_token;
  if (!sbRefreshing) sbRefreshing = sbJson("/auth/v1/token?grant_type=refresh_token", { method: "POST", headers: { apikey: SB.key, "Content-Type": "application/json" }, body: JSON.stringify({ refresh_token: s.refresh_token }) })
    .then(j => { s = sbShape(j); sbStore(s); return s.access_token; })
    .catch(e => { if (e.status === 400 || e.status === 401) sbStore(null); throw e; })   // an expired or revoked sign-in: back to signed out
    .finally(() => { sbRefreshing = null; });
  return sbRefreshing;
}
async function sbRpc(name, args) {
  const t = await sbToken(); if (!t) throw new Error("Sign in first");
  return sbJson("/rest/v1/rpc/" + name, { method: "POST", headers: { apikey: SB.key, Authorization: "Bearer " + t, "Content-Type": "application/json" }, body: JSON.stringify(args || {}) });
}
const sbSendCode = email => sbJson("/auth/v1/otp", { method: "POST", headers: { apikey: SB.key, "Content-Type": "application/json" }, body: JSON.stringify({ email, create_user: true }) });
async function sbVerify(email, token) { const j = await sbJson("/auth/v1/verify", { method: "POST", headers: { apikey: SB.key, "Content-Type": "application/json" }, body: JSON.stringify({ type: "email", email, token }) }); sbStore(sbShape(j)); return j; }
/* Sign in with Apple (iPhone app only): the AppleSignIn plugin returns Apple's ID token and the raw nonce, Supabase checks both (plan 2026-12-17) */
const asPlugin = () => (window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.AppleSignIn) || null;
async function sbApple(idToken, nonce) { const j = await sbJson("/auth/v1/token?grant_type=id_token", { method: "POST", headers: { apikey: SB.key, "Content-Type": "application/json" }, body: JSON.stringify({ provider: "apple", id_token: idToken, nonce }) }); sbStore(sbShape(j)); return j; }
async function sbSignOut() { const s = sbSession(); try { const t = localStorage.getItem(K.pushToken); if (t && s) await sbRpc("unregister_push_token", { p_token: t }); } catch (e) {}   // this phone stops getting this account's pushes
  sbStore(null); try { localStorage.removeItem(K.acctHint); localStorage.removeItem(K.myPhoto); trialDrop(); } catch (e) {} if (s) fetch(SB.url + "/auth/v1/logout", { method: "POST", headers: { apikey: SB.key, Authorization: "Bearer " + s.access_token } }).catch(() => {}); }

/* ---- the profile (display name, invite code) kept for offline display ---- */
let acct = { profile: null, friends: [], req: { incoming: [], outgoing: [], notifications: [], unread: 0 }, msg: "", busy: false, step: "email", email: "", loaded: false };
function hintGet() { try { return JSON.parse(localStorage.getItem(K.acctHint) || "null"); } catch (e) { return null; } }
function hintSet(p) { try { if (p) localStorage.setItem(K.acctHint, JSON.stringify(p)); else localStorage.removeItem(K.acctHint); } catch (e) {} }
async function acctLoad() {
  if (!sbOn() || !sbSession()) { acct.profile = null; acct.friends = []; acct.loaded = true; return; }
  acct.profile = hintGet(); acct.loaded = true; acct.off = false;
  try { acct.profile = await sbRpc("my_profile"); hintSet(acct.profile); acct.friends = acct.profile ? await sbRpc("my_friends") : []; acct.got = true; if (acct.profile) await acctRequests(); if (acct.profile) setTimeout(acctFirstSeen, 0); if (acct.profile && typeof lgTryJoin === "function") setTimeout(lgTryJoin, 0); if (acct.profile && typeof sgTryFriend === "function") setTimeout(sgTryFriend, 0); }
  catch (e) { acct.off = !e.status; acct.msg = e.status ? e.message : "Offline: showing what was saved on this phone."; }
}

/* ---- picks: local first, then to the server ---- */
const pendingGet = () => { try { return JSON.parse(localStorage.getItem(K.unsynced) || "[]"); } catch (e) { return []; } };
const pendingSet = a => { try { localStorage.setItem(K.unsynced, JSON.stringify([...new Set(a)])); } catch (e) {} };
const pushTimers = {};
function acctAfterPick(g, cls) {                       // called by the game screen after every change of a pick
  if (!sbOn() || !sbSession()) return;
  const k = gameKey(g) + "~" + cls; pendingSet(pendingGet().concat(k)); clearTimeout(pushTimers[k]); pushTimers[k] = setTimeout(() => acctPush(g, cls), 700);
}
async function acctPush(g, cls) {
  const k = gameKey(g) + "~" + cls;
  try {
    const rows = await sbRpc("save_picks", { p_game: gameKey(g), p_cls: cls, p_cars: picksOf(g)[cls] || [] });
    acctApply(g, cls, rows); pendingSet(pendingGet().filter(x => x !== k));
  } catch (e) {
    if (e.status && e.status < 500 && !/Sign in/i.test(e.message)) { pendingSet(pendingGet().filter(x => x !== k)); if (typeof toast === "function") toast(/locked/i.test(e.message) ? "The race has started: the server kept your earlier picks." : e.message); acctPull(); }
    /* offline or a server hiccup: stays in the pending list and goes next time */
  }
}
/* make the local copy match what the server banked: the chance and timing bonus are the server's, so the phone and the leaderboard agree */
function acctApply(g, cls, rows) {
  const all = picksAll(), k = gameKey(g); all[k] = Object.assign({}, all[k]);
  const list = rows.slice().sort((a, b) => a.slot - b.slot).map(r => String(r.car));
  const P = Object.assign({}, all[k]._p), M = Object.assign({}, all[k]._m);
  Object.keys(P).filter(x => x.startsWith(cls + "|")).forEach(x => delete P[x]); Object.keys(M).filter(x => x.startsWith(cls + "|")).forEach(x => delete M[x]);
  rows.forEach(r => { P[cls + "|" + r.car] = r.p; M[cls + "|" + r.car] = r.m; });
  if (list.length) all[k][cls] = list; else delete all[k][cls];
  all[k]._p = P; all[k]._m = M;
  try { localStorage.setItem(K.picks, JSON.stringify(all)); } catch (e) {}
}
async function acctPull() {
  if (!sbOn() || !sbSession() || typeof ENTRIES === "undefined") return;
  let rows; try { rows = await sbRpc("my_picks"); } catch (e) { return; }
  const by = {}; rows.forEach(r => { (by[r.game_key + "~" + r.cls] = by[r.game_key + "~" + r.cls] || []).push(r); });
  const pend = pendingGet(); let changed = false;
  ENTRIES.forEach(g => g.classes.forEach(c => {
    const k = gameKey(g) + "~" + c.h, srv = by[k], local = (picksOf(g)[c.h] || []);
    if (pend.includes(k)) { acctPush(g, c.h); return; }                                   // a change made offline goes up first
    if (srv) { const ser = srv.sort((a, b) => a.slot - b.slot).map(r => String(r.car)).join(","); if (ser !== local.join(",") || pickM(g, c.h, srv[0].car) !== srv[0].m) { acctApply(g, c.h, srv); changed = true; } }
    else if (local.length && !gameLocked(g)) acctPush(g, c.h);                              // picks made before signing in
  }));
  if (changed && typeof hubMode !== "undefined" && hubMode) renderHub();
}
window.addEventListener("online", () => { if (sbOn() && sbSession()) { acctPull(); acctPassportSync(); } });

/* ---- screens: Account and Leaderboard are full pages (#account, #board) like Passport and Settings; small popups use the shared #infoModal ---- */
const acBox = () => document.getElementById("acBody"), lbBox = () => document.getElementById("lbBody");
const acctOn = id => { const e = document.getElementById(id); return !!(e && (e.classList.contains("on") || e.classList.contains("on2"))); };
function acctScreen(id, html) { try { closeInfo(); } catch (e) {} (id === "account" ? acBox() : lbBox()).innerHTML = html; if (!acctOn(id)) showScreen(id); }
function acctModal(html) { document.getElementById("infoBody").innerHTML = html; openInfo(); }
const acctWrap = h => h;
const acctNews = n => n.type === "friend_accepted" || n.type === "league_joined";   // one-time notices on the Account tab
const acctBtn = (label, on, cls) => `<button class="btn ${cls || "primary"} acBtn" onclick="${on}">${label}</button>`;
function acctMsg() { return acct.msg ? `<p class="plRules acMsg" role="alert">${sbEsc(acct.msg)}</p>` : ""; }
const acctSaved = () => !!sbSession() && !!(acct.profile = acct.profile || hintGet());
async function openAccount() {
  if (!sbOn()) return;
  acct.msg = ""; acctLit(); acctScreen("account", `<h3 class="acH">Account</h3><p class="plRules">Loading…</p>`);
  if (acctSaved()) acctRender();   // what the phone knows first: a weak signal must not hide it
  await acctLoad(); acct.push = await pushState(); { const f = document.getElementById("acFind"); if (!(f && f.value)) acctRender(); }   // not while you are typing a search if (typeof sgAccountLoad === "function") sgAccountLoad();
  if (acct.req && acct.req.notifications.some(n => !n.read && acctNews(n))) sbRpc("mark_notifications_read").then(() => { acct.req.notifications.forEach(n => { if (acctNews(n)) n.read = true; }); acctBadge(); }).catch(() => {});   // shown once, then cleared
}
/* the You hub at the top of the Account tab: your podium points, passport, friends and the races you are going to, all on this one page. Works signed out too (podium, passport and going live on this phone). */
function acctHubHtml(signed) {
  const yr = new Date().getFullYear(), gs = typeof gameSeason === "function" ? gameSeason(yr) : { rows: [], pts: 0 };
  let pp = { stamps: [], unlocked: {} }, st = { tracks: 0, total: 0 }; try { pp = ppLoad(); st = ppStats(pp); } catch (e) {}
  const badges = Object.keys(pp.unlocked).filter(k => !k.startsWith("t:")).length, today = localToday(), going = [];
  TRACKS.forEach(t => (t.events || []).forEach(e => { if (eventEnd(e) >= today && isGoing(t, e)) going.push({ t, e }); }));
  going.sort((a, b) => a.e.d.localeCompare(b.e.d));
  const fr = (acct.friends || []).length, rq = (acct.req && acct.req.incoming.length) || 0;
  const tile = (on, big, lab, sub) => `<button class="youTile" onclick="${on}"><b>${big}</b><span>${lab}</span><small>${sub}</small></button>`;
  const lt = typeof recapLatest === "function" ? recapLatest(14) : null;
  return `<div class="youHub"><div class="youTiles">
      ${tile("playFrom('account')", gs.pts, "Podium points", `${gs.rows.length} weekend${gs.rows.length === 1 ? "" : "s"} played in ${yr}`)}
      ${tile("openPassport()", st.tracks, st.tracks === 1 ? "Track stamped" : "Tracks stamped", `${badges} badge${badges === 1 ? "" : "s"}${st.total ? " · " + st.total + " tracks to collect" : ""}`)}
      ${tile(signed ? "document.getElementById('acFriends').scrollIntoView({behavior:'smooth',block:'start'})" : "document.getElementById('acBody').scrollTo({top:0,behavior:'smooth'})", signed ? fr : "–", "Friends", signed ? (rq ? rq + " request" + (rq === 1 ? "" : "s") + " waiting" : "see who is playing") : "sign in to add friends")}
      ${tile("document.getElementById('youGoing').scrollIntoView({behavior:'smooth',block:'start'})", going.length, "Going to", going.length ? "next: " + sbEsc(going[0].t.short) : "mark one with I'm going")}
    </div>
    ${lt ? `<button class="youRow" onclick="openWkRecap('${lt.sun}')"><span><b>Your weekend recap</b><small>Results, your picks and points</small></span><i>&rsaquo;</i></button>` : ""}
    <h4 class="ptH" id="youGoing">Races you are going to</h4>
    ${going.length ? going.map(x => `<button class="youRow" onclick="openTrack('${x.t.id}','account')"><span><b>${sbEsc(x.t.short)}</b><small>${sbEsc(x.e.e)} · ${sbEsc(fmtRange(x.e))}</small></span><i>&rsaquo;</i></button>`).join("") : `<p class="plRules fine">None yet. Open a race weekend and tap I'm going: it saves the maps for offline and reminds you.</p>`}
  </div>`;
}
/* Classic's Account page: the four tracks stamped last, drawn on the page's colour (a signed-out person sees only the colour, behind the form) */
function acctLatest() { let p = { stamps: [] }; try { p = ppLoad(); } catch (e) {} return [...new Set(p.stamps.slice().sort((a, b) => b.day.localeCompare(a.day)).map(s => s.t))].map(id => TRACKS.find(t => t.id === id)).filter(Boolean); }
function acctLit() {
  const el = document.getElementById("account"), bar = document.getElementById("homeTabs"), all = sbSession() && acct.profile ? acctLatest().slice(0, 4) : [];
  if (!all.length) return litPage(el, bar, litBase(), { from: 90, to: 420 });
  const box = all.length === 1 ? [[67, 140, 240, 118]] : [[26, 152, 140, 88], [209, 152, 140, 88], [26, 280, 140, 82], [209, 280, 140, 82]], low = acctLow(all.length);
  litPage(el, bar, litBase(), { lines: all.map((t, i) => litFit(t, ...box[i])), from: low - 74, to: low + 136, glow: .55, w: 3.6,
    text: all.map((t, i) => { const [x, y, w, h] = box[i]; return `<text x="${x + w / 2}" y="${y + h + 20}" text-anchor="middle" font-size="14">${sbEsc(t.short.replace(/ \(.*/, ""))}</text>`; }).join("") });
}
const acctLow = n => n > 2 ? 404 : n ? 312 - 14 * n : 0;   // where the rows start, under the outlines
/* the page itself: name, outlines, then one box of rows. What the rows do not cover (requests, friends, privacy) follows as before */
function acctTopHtml(signed) {
  const yr = new Date().getFullYear(), gs = gameSeason(yr), tracks = acctLatest(), today = localToday(), going = [], n = (k, w) => `${k} ${w}${k === 1 ? "" : "s"}`;
  let pp = { unlocked: {} }; try { pp = ppLoad(); } catch (e) {}
  TRACKS.forEach(t => (t.events || []).forEach(e => { if (eventEnd(e) >= today && isGoing(t, e)) going.push({ t, e }); })); going.sort((a, b) => a.e.d.localeCompare(b.e.d));
  const fr = (acct.friends || []).length, rq = (acct.req && acct.req.incoming.length) || 0, lt = recapLatest(14), rs = recapState(), badges = Object.keys(pp.unlocked).filter(k => !k.startsWith("t:")).length;
  const row = (on, a, b) => `<button class="litRow" onclick="${on}"><span>${a}<small>${b}</small></span>${LIT_CHEV}</button>`;
  return `${signed ? `<div class="litHero acTop"><div><h3>${sbEsc(acct.profile.display_name)}</h3><p>${tracks.length ? n(tracks.length, "track") + " stamped" : "No tracks stamped yet"}</p></div><button class="avBtn" aria-label="Change your picture" onclick="openAvatarPicker()">${avatarHtml("me", acct.profile.display_name, 56)}</button></div>` : ""}
    <div class="acRoom" style="${signed && tracks.length ? litTop(acctLow(tracks.length), 154) : "padding-top:18px"}"></div>
    <div class="litBox">${row("openPassport()", "Passport", tracks.length ? `${n(tracks.length, "track")} and ${n(badges, "badge")}` : "Your first stamp is waiting at a track")}
      ${row("playFrom('account')", "Pick your podium", gs.rows.length ? `${gs.pts} points from ${n(gs.rows.length, "weekend")}` : "Call the top three before each race")}
      ${signed ? row("document.getElementById('acFriends').scrollIntoView({behavior:'smooth',block:'start'})", "Friends", (fr ? n(fr, "friend") : "See who is playing") + (rq ? `, ${n(rq, "request")} waiting` : "")) : ""}
      ${going.map(x => row(`openTrack('${x.t.id}','account')`, sbEsc(x.e.e), `You're going, ${sbEsc(longRange(x.e))}`)).join("")}
      ${lt ? row(`openWkRecap('${lt.sun}')`, "Your weekend recap", "Results, your picks and points") : ""}
      ${signed && rs ? row("openRecap()", `Your ${rs.year}${rs.done ? " recap" : " so far"}`, "Tracks, weekends and points") : ""}</div>`;
}
function acctRender() {
  const s = sbSession(); if (!acctOn("account")) return;
  let h;
  if (!s) {
    h = acct.step === "code"
      ? `<h3 class="acH">Check your email</h3><p class="plRules">We sent a code to <b>${sbEsc(acct.email)}</b>. Type it here. It can take a minute.</p>
         <input class="acIn" id="acCode" inputmode="numeric" autocomplete="one-time-code" maxlength="10" placeholder="Code" value="${sbEsc(acct.code || "")}" onkeydown="if(event.key==='Enter')acctCode()">
         ${acctMsg()}${acctBtn("Sign in", "acctCode()")}${acctBtn("Use a different email", "acct.step='email';acct.msg='';acctRender()", "quiet")}`
      : `<h3 class="acH">Play against your friends</h3><p class="plRules">An account keeps your picks and points safe, scores them from the official results, and puts you on the leaderboards. No password: we email you a code. Your email is never shown to anyone.</p>
         ${earlyOn() ? `<p class="plRules earlyNote"><b>Early supporters:</b> ${EARLY_LINE}</p>` : ""}
         ${asPlugin() ? `<button class="acApple" onclick="acctApple()"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16.37 12.6c-.02-2.2 1.8-3.26 1.88-3.31-1.03-1.5-2.62-1.7-3.18-1.73-1.35-.14-2.64.8-3.33.8-.69 0-1.74-.78-2.87-.76-1.47.02-2.83.86-3.59 2.18-1.53 2.66-.39 6.6 1.1 8.75.73 1.05 1.6 2.24 2.73 2.2 1.1-.04 1.51-.71 2.84-.71 1.32 0 1.7.71 2.86.69 1.18-.02 1.93-1.07 2.65-2.13.84-1.22 1.18-2.4 1.2-2.46-.03-.01-2.3-.88-2.32-3.5zM14.2 6.13c.6-.73 1.01-1.75.9-2.76-.87.04-1.92.58-2.54 1.31-.56.65-1.05 1.68-.92 2.67.97.08 1.96-.49 2.56-1.22z"/></svg>Sign in with Apple</button>
         <p class="plRules fine acAppleHint">Already have an account with your email? Use your email below to reach it.</p>
         <p class="acOr"><span>or use your email</span></p>` : ""}
         <input class="acIn" id="acEmail" type="email" inputmode="email" autocomplete="email" placeholder="you@example.com" value="${sbEsc(acct.email)}" onkeydown="if(event.key==='Enter')acctEmail()">
         ${acctMsg()}${acctBtn("Email me a code", "acctEmail()")}<p class="plRules fine">By signing in you accept the <a href="privacy.html" target="_blank" rel="noopener">privacy policy and terms</a>. The game works without an account too.</p>`;
  } else if (!acct.profile) {
    h = acct.off ? `<h3 class="acH">You are signed in</h3><p class="plRules" role="alert">Your name and friends did not load: no connection. Try again when you have signal.</p>${acctBtn("Try again", "openAccount()")}${acctBtn("Sign out", "acctOut()", "quiet")}`   // signed in, but the signal went before the profile came: never ask an existing player for a new name
      : `<h3 class="acH">Choose your name</h3><p class="plRules">This is what friends and the leaderboard show: 3 to 20 letters, numbers, spaces, dots, dashes or underscores. Not your email.</p>
         <input class="acIn" id="acName" maxlength="20" autocomplete="nickname" placeholder="Display name" value="${sbEsc(acct.name || "")}" onkeydown="if(event.key==='Enter')acctName()"><label class="acCheck"><input type="checkbox" id="acPub" checked> Public account: anyone can find me, see me on the Everyone leaderboard and open my passport. Untick for friends only; you can change it any time.</label>${acctMsg()}${acctBtn("Create my profile", "acctName()")}${acctBtn("Sign out", "acctOut()", "quiet")}`;
  } else {
    const p = acct.profile, fr = acct.friends || [];
    const rq = acct.req || { incoming: [], outgoing: [], notifications: [] };
    const news = rq.notifications.filter(n => acctNews(n) && !n.read);
    const lit = isClassic();
    h = `${lit ? acctTopHtml(true) : `<div class="acHead"><button class="avBtn" aria-label="Change your picture" onclick="openAvatarPicker()">${avatarHtml("me", p.display_name, 64)}<small>Change</small></button><div><h3 class="acH">${sbEsc(p.display_name)}</h3><p class="plRules">Signed in as ${sbEsc(s.email || "")}</p></div></div>`}${acctMsg()}
         ${news.map(n => `<div class="acNote">${sbEsc(n.name)} ${n.type === "league_joined" ? "joined your league" : "accepted your friend request"}.</div>`).join("")}
         ${lit ? "" : acctHubHtml(true)}
         ${rq.incoming.length ? `<h4 class="ptH">Friend requests (${rq.incoming.length})</h4>${rq.incoming.map(r => `<div class="acFriend"><span><b>${sbEsc(r.name)}</b> wants to be friends</span><span><button class="btn primary acMini" onclick="acctRespond('${r.id}',true)">Accept</button><button class="acX" onclick="acctRespond('${r.id}',false)">Decline</button><button class="acX" onclick="acctBlock('${r.id}')">Block</button></span></div>`).join("")}` : ""}
         ${!lit && recapState() ? acctBtn("Your " + recapState().year + (recapState().done ? " recap" : " so far"), "openRecap()") : ""}
         ${typeof sgAccountHtml === "function" ? sgAccountHtml() : ""}
         <h4 class="ptH">Add a friend</h4>
         <input class="acIn" id="acFind" autocomplete="off" autocapitalize="none" placeholder="Search by name" oninput="acctFind(this.value)">
         <div id="acResults" class="acResults"></div>
         <details class="acCodeBox"><summary>Use a friend code instead</summary>
           <p class="plRules">Your code, for friends who prefer to type it:</p><div class="acCode sel">${sbEsc(p.invite_code || "")}</div>
           <div class="acRow"><input class="acIn" id="acFriend" maxlength="12" autocapitalize="characters" placeholder="Their code" onkeydown="if(event.key==='Enter')acctAdd()">${acctBtn("Send request", "acctAdd()")}</div>
         </details>
         ${rq.outgoing.length ? `<h4 class="ptH">Waiting for an answer</h4>${rq.outgoing.map(r => `<div class="acFriend"><span>${sbEsc(r.name)}</span><button class="acX" onclick="acctCancel('${r.id}')">Cancel</button></div>`).join("")}` : ""}
         <h4 class="ptH" id="acFriends">Friends${acct.got ? ` (${fr.length})` : ""}</h4>
         ${fr.length ? fr.map(f => `<div class="acFriend"><button class="lbBtn avRow" aria-label="Open ${sbEsc(f.display_name)}'s passport" onclick="openPassportOf('${f.id}','')">${avatarHtml(f.id, f.display_name, 30)}<span>${sbEsc(f.display_name)}</span></button><button class="acX" aria-label="Remove ${sbEsc(f.display_name)}" onclick="acctRemove('${f.id}')">Remove</button></div>`).join("") : `<p class="plRules">${acct.got ? "No friends yet." : "Your friends show here once there is signal."}</p>`}
         <h4 class="ptH">Friend not on Trackside Pass yet?</h4>
         <div class="acRow">${acctBtn("Send them the app", "acctShare()", "quiet")}</div>
         <div id="acBlocked"></div>
         <h4 class="ptH">Privacy</h4>
         <label class="acCheck"><input type="checkbox" ${p.show_global ? "checked" : ""} onchange="acctGlobal(this.checked)"> Public account: anyone can find me, see me on the Everyone leaderboard and open my passport</label>
         <label class="acCheck"><input type="checkbox" ${p.allow_tags !== false ? "checked" : ""} onchange="acctAllowTags(this.checked)"> Friends can tag me in their Race Log</label>
         <p class="plRules fine">A tag only appears in the app for you to add to your log or ignore. No notification is sent.</p>
         <p class="plRules fine">Switched off, only friends can find you, see your score and open your passport. Friends can also see your picks once a race has started, and that you are at a track on a race weekend. Nobody sees your email.</p>
         <h4 class="ptH">Your account</h4>
         ${lit ? `<p class="plRules fine">Signed in as ${sbEsc(s.email || "")}</p>` : ""}
         ${acctBtn("Sign out", "acctOut()", "quiet")}
         <p class="plRules fine">To delete your account, go to Settings, Your data. <a href="privacy.html" target="_blank" rel="noopener">Privacy policy</a></p>`;
  }
  acBox().innerHTML = acctWrap(s && acct.profile ? h : h + (isClassic() ? acctTopHtml(false) : acctHubHtml(false)));   // signed out: the sign-in form comes first, not under the hub
  acctLit(); acctHomeRefresh(); acctBlockedLoad();
}
async function acctEmail() {
  const v = (document.getElementById("acEmail").value || "").trim(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) { acct.msg = "That does not look like an email address."; return acctRender(); }
  acct.email = v; acct.msg = "Sending…"; acctRender();
  try { await sbSendCode(v); acct.step = "code"; acct.msg = acct.code = ""; } catch (e) { acct.msg = e.status === 429 ? "Too many tries: wait a minute and try again." : e.message; }
  acctRender();
}
const APPLE_FAIL = "Apple sign-in did not work. Try again, or use your email.";
async function acctApple() {   // the iPhone app's Sign in with Apple: Apple's sheet, then Supabase; afterwards exactly as after an email code
  const p = asPlugin(); if (!p) return;
  let r; try { r = await p.signIn(); } catch (e) { acct.msg = e && (e.code === "canceled" || e.message === "canceled") ? "" : APPLE_FAIL; return acctRender(); }
  acct.msg = "Checking…"; acctRender();
  try { await sbApple(r.idToken, r.nonce); await acctAppleStore(r.code); acct.msg = ""; acct.step = "email"; await acctLoad(); acctPull(); acctPassportSync(); acctStartPolling(); }
  catch (e) { acct.msg = e.status ? APPLE_FAIL : e.message; }
  acctRender();
}
async function acctCode() {
  const t = (document.getElementById("acCode").value || "").replace(/\s/g, ""); if (!/^\d{6,10}$/.test(t)) { acct.msg = "Type the numbers from the email."; return acctRender(); }
  acct.code = t; acct.msg = "Checking…"; acctRender();
  try { await sbVerify(acct.email, t); acct.msg = acct.code = ""; acct.step = "email"; await acctLoad(); acctPull(); acctPassportSync(); acctStartPolling(); }
  catch (e) { acct.msg = /expired|invalid/i.test(e.message) ? "That code is wrong or has expired. Ask for a new one." : e.message; }
  acctRender();
}
async function acctName() {
  const v = (document.getElementById("acName").value || "").trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9 _.-]{1,18}[A-Za-z0-9]$/.test(v)) { acct.msg = "3 to 20 characters: letters, numbers, spaces, dots, dashes or underscores."; return acctRender(); }
  acct.name = v; const pub = !document.getElementById("acPub") || document.getElementById("acPub").checked;
  try { acct.profile = await sbRpc("create_profile", { p_name: v }); hintSet(acct.profile); acct.msg = ""; acct.friends = []; } catch (e) { acct.msg = e.message; }
  if (acct.profile && !pub) await acctGlobal(false);
  acctRender(); if (acct.profile) { setTimeout(acctOfferPush, 600); acctPassportSync(); }
}
async function acctAdd() {
  const v = (document.getElementById("acFriend").value || "").trim(); if (!v) return;
  try {
    const r = await sbRpc("add_friend", { p_code: v });
    acct.msg = r.status === "sent" ? `Request sent to ${r.name}. They will be asked to accept.` : r.status === "friends" ? `You and ${r.name} are now friends.` : r.status === "already_sent" ? `You already asked ${r.name}: waiting for an answer.` : `You and ${r.name} are already friends.`;
    acct.friends = await sbRpc("my_friends"); await acctRequests();
  } catch (e) { acct.msg = e.message; }
  acctRender();
}
let findTimer = null, findSeq = 0;
function acctFind(v) {
  clearTimeout(findTimer); const box = document.getElementById("acResults"); if (!box) return;
  v = (v || "").trim(); if (v.length < 3) { box.innerHTML = v ? `<p class="plRules fine">Type at least 3 letters.</p>` : ""; return; }
  box.innerHTML = `<p class="plRules fine">Searching…</p>`;
  findTimer = setTimeout(async () => {
    const my = ++findSeq; let rows;
    try { rows = await sbRpc("search_players", { p_q: v }); } catch (e) { if (my === findSeq && box) box.innerHTML = `<p class="plRules fine">${sbEsc(e.status ? e.message : "Offline: searching needs a signal.")}</p>`; return; }
    if (my !== findSeq) return;
    const btn = r => r.relation === "friend" ? `<span class="acTag">Friends</span>` : r.relation === "sent" ? `<span class="acTag">Requested</span>` : r.relation === "incoming" ? `<button class="btn primary acMini" onclick="acctRespond('${r.id}',true)">Accept</button>` : `<button class="btn primary acMini" onclick="acctAsk('${r.id}')">Add</button>`;
    box.innerHTML = rows.length ? rows.map(r => `<div class="acFriend"><span>${sbEsc(r.display_name)}</span>${btn(r)}</div>`).join("") : `<p class="plRules fine">No one found. They may have a different spelling, or have chosen not to be found. You can send them the app below.</p>`;
  }, 350);
}
async function acctAsk(id) {
  try { const r = await sbRpc("request_friend", { p_to: id }); acct.msg = r.status === "sent" ? `Request sent to ${r.name}.` : r.status === "friends" ? `You and ${r.name} are now friends.` : r.status === "already_sent" ? `Waiting for ${r.name} to answer.` : `You and ${r.name} are already friends.`; acct.friends = await sbRpc("my_friends"); await acctRequests(); }
  catch (e) { acct.msg = e.message; }
  const q = (document.getElementById("acFind") || {}).value; acctRender(); const f = document.getElementById("acFind"); if (f && q) { f.value = q; acctFind(q); }
}
async function acctRespond(id, yes) {
  try { const r = await sbRpc("respond_request", { p_from: id, p_accept: !!yes }); acct.msg = yes ? `You and ${r.name} are now friends.` : "Request declined. They are not told."; acct.friends = await sbRpc("my_friends"); await acctRequests(); } catch (e) { acct.msg = e.message; }
  const q = (document.getElementById("acFind") || {}).value; acctRender(); const f = document.getElementById("acFind"); if (f && q) { f.value = q; acctFind(q); }
}
async function acctCancel(id) { try { await sbRpc("cancel_request", { p_to: id }); acct.msg = "Request cancelled."; await acctRequests(); } catch (e) { acct.msg = e.message; } acctRender(); }
/* friend requests and the notices that go with them: loaded when you open the account, and polled while the app is open */
async function acctRequests() {
  const r = await sbRpc("my_requests"); acct.req = r; acctBadge(); return r;
}
function acctBadge() {
  const n = (acct.req && (acct.req.incoming.length + acct.req.notifications.filter(x => acctNews(x) && !x.read).length)) || 0;
  const tab = document.getElementById("acctTab"); if (tab) tab.classList.toggle("dot", n > 0);
}
let acctPolling = null;
async function acctPoll(announce) {
  if (!sbOn() || !sbSession() || document.hidden) return;
  let r; try { r = await acctRequests(); } catch (e) { return; }
  let seen = 0; try { seen = +localStorage.getItem(K.notifSeen) || 0; } catch (e) {}
  const fresh = r.notifications.filter(n => n.id > seen && !n.read).sort((a, b) => a.id - b.id);
  if (fresh.length) {
    try { localStorage.setItem(K.notifSeen, String(fresh[fresh.length - 1].id)); } catch (e) {}
    if (announce !== false && typeof toast === "function") fresh.forEach(n => toast(n.type === "league_joined" ? `${n.name} joined your league` : n.type === "friend_request" ? `${n.name} sent you a friend request` : n.type === "friend_checkin" ? `${n.name} checked in at ${(TRACKS.find(t => t.id === n.track) || {}).short || "a track"}` : `${n.name} accepted your friend request`));
    if (typeof gaJoined === "function" && fresh.some(n => n.type === "league_joined")) gaJoined();
  }
  if (acctOn("account")) { const f = document.getElementById("acFind"); if (!(f && f.value)) { acct.friends = await sbRpc("my_friends").catch(() => acct.friends); acctRender(); } }   // new requests show up without leaving the page (not while you are typing a search)
}
function acctStartPolling() { if (acctPolling || !sbOn()) return; acctPolling = setInterval(acctPoll, 60000); document.addEventListener("visibilitychange", () => { if (!document.hidden) acctPoll(); }); }
async function acctRemove(id) { if (!confirm("Remove this friend?")) return; try { await sbRpc("remove_friend", { p_friend: id }); acct.friends = await sbRpc("my_friends"); acct.msg = ""; } catch (e) { acct.msg = e.message; } acctRender(); }
async function acctAllowTags(on) { try { await sbRpc("set_allow_tags", { p_on: !!on }); if (acct.profile) acct.profile.allow_tags = !!on; } catch (e) { acct.msg = e.message; acctRender(); } }
async function acctGlobal(on) { try { const t = await sbToken(); await sbJson("/rest/v1/profiles?id=eq." + sbSession().uid, { method: "PATCH", headers: { apikey: SB.key, Authorization: "Bearer " + t, "Content-Type": "application/json", Prefer: "return=minimal" }, body: JSON.stringify({ show_global: !!on }) }); acct.profile.show_global = !!on; hintSet(acct.profile); acct.msg = on ? "Your account is public: anyone can find you, see you on the Everyone leaderboard and open your passport." : "Friends only: nobody else can find you or open your passport."; } catch (e) { acct.msg = e.message; } acctRender(); }
function acctShare() {
  const nm = acct.profile && acct.profile.display_name;
  shareText("Trackside Pass", `Join me on Trackside Pass and pick the podium each race weekend. Search for "${nm}" to add me as a friend.`);
}
async function acctOut() { await sbSignOut(); acct = { profile: null, friends: [], req: { incoming: [], outgoing: [], notifications: [], unread: 0 }, msg: "You are signed out. Your picks stay on this phone.", busy: false, step: "email", email: "", loaded: true }; acctBadge(); acctHomeRefresh(); acctRender(); }
/* Apple requires that deleting the account also cancels Sign in with Apple. The Apple step happens once, at sign-in: the edge function apple-revoke
   swaps Apple's one-time code for Apple's token and keeps it in a locked table (supabase/apple_tokens.sql); at deletion it takes it back out and
   revokes it, so deleting needs no second Apple sheet. Both are best effort and never block signing in or deleting. */
const appleFn = (t, body) => sbJson("/functions/v1/apple-revoke", { method: "POST", headers: { apikey: SB.key, Authorization: "Bearer " + t, "Content-Type": "application/json" }, body: JSON.stringify(body) });
async function acctAppleStore(code) { try { const t = await sbToken(); if (t && code) await appleFn(t, { action: "store", code }); } catch (e) {} }
async function acctAppleRevoke() {
  try {
    const t = await sbToken(); if (!t) return;
    const u = await sbJson("/auth/v1/user", { headers: { apikey: SB.key, Authorization: "Bearer " + t } });
    if (!(u && u.identities || []).some(i => i.provider === "apple")) return;
    await appleFn(t, { action: "revoke" });
  } catch (e) {}
}
async function acctDelete() {
  if (!confirm("Delete your account? Your profile, picks and friendships are removed from the server for good. Picks on this phone stay.")) return;
  if (!confirm("This cannot be undone. Delete it?")) return;
  await acctAppleRevoke();
  await avDeleteMine(); try { await sbRpc("delete_my_account"); } catch (e) { acct.msg = e.message; return acctRender(); }
  await sbSignOut(); acct = { profile: null, friends: [], msg: "Your account was deleted.", busy: false, step: "email", email: "", loaded: true }; acctRender(); acctSettingsRender(); acctHomeRefresh(); if (typeof toast === "function") toast("Your account was deleted.");
}

/* ---- phone notifications (iPhone and Android app only: APNs / Firebase, sent by the `push` edge function when a notification row is created) ---- */
const pushPlugin = () => { const C = window.Capacitor; return (C && C.isNativePlatform && C.isNativePlatform() && C.Plugins && C.Plugins.PushNotifications) || null; };
let pushWired = false;
function pushWire(P) {
  if (pushWired) return; pushWired = true;
  P.addListener("registration", async t => { try { await sbRpc("register_push_token", { p_token: t.value, p_platform: window.Capacitor.getPlatform() }); localStorage.setItem(K.pushToken, t.value); } catch (e) {} });
  P.addListener("registrationError", e => console.log("push registration failed", e && e.error));
  /* the app is open, so the phone shows nothing itself: the inbox announces its own notices, any other push (rain, league result, picks) is shown here */
  P.addListener("pushNotificationReceived", n => { acctPoll(); if (n && n.body && !/^(friend_|league_joined)/.test((n.data || {}).type || "")) toast(n.body); });
  P.addListener("pushNotificationActionPerformed", a => { const d = (a && a.notification && a.notification.data) || {}; if (d.type === "pick_reminder" && typeof playFrom === "function") playFrom("home"); else if ((d.type === "league_result" || d.type === "league_joined") && typeof lgFromPush === "function") lgFromPush(d.game); else if ((d.type === "rain_alert" || d.type === "friend_checkin") && d.track && typeof openTrack === "function") openTrack(d.track, "home"); else { acctPoll(false); openAccount(); } });   // tapped from the lock screen: the picks, or the requests
}
/* returns "on" | "off" (not asked yet or switched off) | "denied" (blocked in the phone's settings) | "unavailable" (web, or not signed in) */
async function pushOn(ask) {
  const P = pushPlugin(); if (!P || !sbSession()) return "unavailable"; pushWire(P);
  try {
    let p = await P.checkPermissions();
    if (p.receive !== "granted") { if (p.receive === "denied") return "denied"; if (!ask) return "off"; p = await P.requestPermissions(); }
    if (p.receive !== "granted") return "denied";
    try { localStorage.removeItem(K.pushOff); } catch (e) {}
    await P.register(); return "on";
  } catch (e) { return "off"; }
}
async function pushState() {
  const P = pushPlugin(); if (!P) return "unavailable"; if (!sbSession()) return "off";
  try { const p = await P.checkPermissions(); if (p.receive === "denied") return "denied"; return (p.receive === "granted" && !localStorage.getItem(K.pushOff)) ? "on" : "off"; } catch (e) { return "off"; }
}
async function acctPushToggle(on) {
  if (on) { acct.push = await pushOn(true); acct.msg = acct.push === "on" ? "Notifications are on." : acct.push === "denied" ? "" : "Could not turn notifications on."; }
  else { try { localStorage.setItem(K.pushOff, "1"); const t = localStorage.getItem(K.pushToken); if (t) await sbRpc("unregister_push_token", { p_token: t }); } catch (e) {} acct.push = "off"; acct.msg = "Notifications are off. You will still see requests inside the app."; }
  acctRender();
}
async function acctOfferPush() {                       // once, after the profile is created
  if (!pushPlugin() || localStorage.getItem(K.pushAsked)) return;
  try { localStorage.setItem(K.pushAsked, "1"); } catch (e) {}
  if (confirm("Get a notification when someone sends you a friend request, or accepts yours?")) { acct.push = await pushOn(true); acctRender(); }
}

/* ---- passport: the phone keeps it and sends a copy, so friends (and Everyone-board players) can open it ---- */
let ppSyncing = false, ppAgain = false;
async function acctPassportSync() {
  if (!sbOn() || !sbSession() || typeof ppLoad !== "function") return;
  if (ppSyncing) { ppAgain = true; return; } ppSyncing = true;
  try {
    const p = ppLoad(), r = await sbRpc("sync_passport", { p_stamps: p.stamps, p_unlocked: p.unlocked });
    const q = ppLoad(), seen = new Set(q.stamps.map(s => s.t + "|" + s.day)); let ch = false;      // a stamp or badge earned on another device comes down too
    (r.stamps || []).forEach(s => { if (!seen.has(s.t + "|" + s.day)) { q.stamps.push(s); ch = true; } });
    Object.keys(r.unlocked || {}).forEach(k => { if (!(k in q.unlocked)) { q.unlocked[k] = r.unlocked[k]; ch = true; } });
    if (ch) { if (typeof ppEvaluate === "function") ppEvaluate(q); ppSave(q); renderPassportCard(); const sc = document.getElementById("passport"); if (sc && sc.classList.contains("on")) renderPassport(); }
    if (typeof ppAward === "function" && !ppLoad().unlocked.pitcrew && q.stamps.length) {      // Pit Crew: a friend checked in at the same weekend as you, this year or last
      const y = new Date().getFullYear(); let any = false;
      for (const yy of [y, y - 1]) { try { const rows = await sbRpc("friends_shared", { p_year: yy }); if (rows && rows.length) { any = true; break; } } catch (e) { /* offline */ } }
      if (any) ppAward("pitcrew");
    }
    if (typeof pickSeriesSync === "function") pickSeriesSync();      // the followed series for the server's Thursday pick reminder (only sent when it changed)
  } catch (e) { /* offline or no profile yet: it goes next time */ }
  finally { ppSyncing = false; if (ppAgain) { ppAgain = false; setTimeout(acctPassportSync, 500); } }
}
/* friends checked in at the track the hub is showing, today (track time): cached, refreshed in the background at most every 2 minutes */
let fh = { key: "", rows: [], at: 0, busy: false };
function acctFriendsHere() {
  if (!sbOn() || !sbSession() || typeof cur === "undefined" || !cur || typeof activeEvent !== "function" || !activeEvent(cur) || !(acct.friends || []).length) return [];
  const day = trackToday(cur), key = cur.id + "|" + day;
  if (fh.key !== key) fh = { key, rows: [], at: 0, busy: false };
  if (!fh.busy && Date.now() - fh.at > 120000) {
    fh.busy = true; fh.at = Date.now();
    sbRpc("friends_at", { p_track: cur.id, p_day: day }).then(rows => {
      const same = JSON.stringify(rows.map(r => r.user_id)) === JSON.stringify(fh.rows.map(r => r.user_id)); fh.rows = rows; fh.busy = false;
      if (!same && typeof hubMode !== "undefined" && hubMode && fh.key === key) renderHub();
    }).catch(() => { fh.busy = false; });
  }
  return fh.rows;
}
/* ---- recap: your year, and who you shared race weekends with ---- */
function recapStats(p, y) {
  const yr = String(y), mine = p.stamps.filter(s => String(s.day).startsWith(yr)), before = new Set(p.stamps.filter(s => String(s.day) < yr + "-01-01").map(s => s.t));
  const tracks = [...new Set(mine.map(s => s.t))], wk = {}; mine.forEach(s => { (wk[s.t] = wk[s.t] || new Set()).add(ppTrip(TRACKS.find(t => t.id === s.t), s.ev)); });
  const top = Object.entries(wk).sort((a, b) => b[1].size - a[1].size)[0];
  const lo = new Date(y, 0, 1).getTime(), hi = new Date(y + 1, 0, 1).getTime();
  return { tracks, weekends: Object.values(wk).reduce((n, s) => n + s.size, 0), days: new Set(mine.map(s => s.t + "|" + s.day)).size,
    newT: tracks.filter(t => !before.has(t)), fresh: tracks.filter(t => !before.has(t)).length, badges: Object.entries(p.unlocked).filter(([k, v]) => !k.startsWith("t:") && v >= lo && v < hi).length, top: top ? { t: top[0], n: top[1].size } : null };
}
function recapWeekend(t, ev) {
  const tr = TRACKS.find(x => x.id === t), e = tr && tr.events.find(x => x.d === ev), d = new Date(ev + "T12:00:00");
  return `${sbEsc(tr ? tr.short : t)} · ${sbEsc(e ? e.e : "race weekend")} <small>${d.toLocaleDateString(undefined, { month: "short", day: "numeric" })}</small>`;
}
/* the recap only comes up in late December, just before the new year, and for a few days into January (then it is last year's) */
function recapYear(now) {
  const d = now || new Date(), m = d.getMonth(), day = d.getDate();
  return m === 11 && day >= 20 ? d.getFullYear() : m === 0 && day <= 7 ? d.getFullYear() - 1 : 0;
}
/* the Home banner starts on Dec 1 as "your year so far" (the recap itself says "so far" until the 20th), then becomes the finished recap until Jan 7 */
function recapState(now) {
  const d = now || new Date(), done = recapYear(d);
  return done ? { year: done, done: true } : d.getMonth() === 11 ? { year: d.getFullYear(), done: false } : null;
}
let rcFrom = "account";   // the screen the recap was opened from (Home's "Your year so far" card or the Account screen): Back returns there, not always to Account
function rcBack() { pageBack("recap", rcFrom || "account"); }
async function openRecap(year) {
  if (!sbOn()) return;
  { const on = document.querySelector(".screen.on"); if (on && on.id !== "recap") rcFrom = on.id; } const y = year || (recapState() || {}).year || new Date().getFullYear(), box = document.getElementById("rcBody");
  box.innerHTML = `<h3 class="acH">${y}</h3><p class="plRules">Loading…</p>`; if (isClassic()) litPage(document.getElementById("recap"), null, litBase(), { from: 90, to: 430 }); showScreen("recap");
  await acctPassportSync();                                   // so your friends see this weekend's check-ins and you see theirs
  let shared = null, rows = null; try { [shared, rows] = await Promise.all([sbRpc("friends_shared", { p_year: y }), sbRpc("leaderboard", { p_scope: "friends", p_year: y, p_series: null, p_game: null })]); } catch (e) {}
  if (shared) { const seen = new Set(); shared = shared.filter(r => { const k = [r.user_id, r.t, ppTrip(TRACKS.find(t => t.id === r.t), r.ev)].join("|"); return !seen.has(k) && seen.add(k); }); }   // overlapping events are one weekend together
  const st = recapStats(ppLoad(), y), me = (rows || []).find(r => r.is_me), done = !(recapState() && recapState().year === y && !recapState().done);   // "so far" only while the year is still running
  const tile = (n, l) => `<div class="rcT"><b>${n}</b><span>${l}</span></div>`;
  const by = {}; (shared || []).forEach(r => { (by[r.display_name] = by[r.display_name] || []).push(r); });
  const pals = Object.entries(by).sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  const pt = st.top ? TRACKS.find(x => x.id === st.top.t) : null;
  const text = `My ${y} on Trackside Pass: ${st.tracks.length} track${st.tracks.length === 1 ? "" : "s"}, ${st.weekends} race weekend${st.weekends === 1 ? "" : "s"}, ${st.badges} badge${st.badges === 1 ? "" : "s"}${me && Number(me.points) ? `, ${me.points} podium points` : ""}.`;
  window.rcText = text; if (isClassic()) { litSeason(y, done, st, ppLoad().stamps, shared, rows); return; }
  litPage(document.getElementById("recap"), null, null);
  box.innerHTML = `<h3 class="acH">${y} ${done ? "recap" : "so far"}</h3><p class="plRules">${done ? "Your season at the track." : "Your season so far. It updates as you check in and make picks."}</p>
    ${st.weekends ? `<div class="rcGrid">${tile(st.tracks.length, "track" + (st.tracks.length === 1 ? "" : "s"))}${tile(st.weekends, "race weekend" + (st.weekends === 1 ? "" : "s"))}${tile(st.days, "day" + (st.days === 1 ? "" : "s") + " checked in")}${tile(st.fresh, "new track" + (st.fresh === 1 ? "" : "s"))}${tile(st.badges, "badge" + (st.badges === 1 ? "" : "s") + " earned")}${me ? tile(me.points, "podium points") : ""}</div>
      ${pt ? `<p class="plRules">Most visited: <b>${sbEsc(pt.short)}</b>, ${st.top.n} weekend${st.top.n === 1 ? "" : "s"}.</p>` : ""}` : `<p class="plRules">No check-ins yet this year. Stamps are earned at a track during a race weekend.</p>${me ? `<div class="rcGrid">${tile(me.points, "podium points")}</div>` : ""}`}
    <h4 class="ptH">With friends</h4>
    ${shared === null ? `<p class="plRules">${sbSession() ? "Offline: friends need a signal." : "Sign in to see friends here."}</p>` : pals.length ? pals.map(([n, rs]) => `<div class="rcPal"><b>${sbEsc(n)}</b><span>${rs.length} weekend${rs.length === 1 ? "" : "s"} together</span>${rs.map(r => `<div class="rcWk">${recapWeekend(r.t, r.ev)}</div>`).join("")}</div>`).join("") : `<p class="plRules">No shared weekends yet. When you and a friend both check in at the same race weekend, it shows up here.</p>`}
    ${rcVersus(rows)}
    <div class="acRow">${acctBtn("Share my " + y, "rcShare()", "quiet")}</div>`;
}

/* the recap's "how you matched up": you against each friend on Pick your podium points, winners called and weekends played, as bars */
function rcVersus(rows) {
  if (!rows || !rows.some(r => Number(r.points) > 0)) return "";
  const me = rows.find(r => r.is_me), pals = rows.filter(r => !r.is_me);
  if (!me || !pals.length) return `<h4 class="ptH">Pick your podium</h4><p class="plRules">${Number(me && me.points) || 0} points so far. Add friends from your account to compare.</p>`;
  const mx = Math.max(1, ...rows.map(r => Number(r.points) || 0)), lead = rows[0], n = rows.length;
  const gap = Number(lead.points) - Number(me.points);
  const line = me.rank === 1 ? `You are first of ${n}, ${Number(me.points) - Number((rows[1] || {}).points || 0)} point${Number(me.points) - Number((rows[1] || {}).points || 0) === 1 ? "" : "s"} clear of ${sbEsc((rows[1] || {}).display_name || "the field")}.` : `You are ${me.rank}${["th", "st", "nd", "rd"][me.rank % 10 > 3 || [11, 12, 13].includes(me.rank % 100) ? 0 : me.rank % 10]} of ${n}, ${gap} point${gap === 1 ? "" : "s"} behind ${sbEsc(lead.display_name)}.`;
  const bar = r => { const d = Number(r.points) - Number(me.points), w = Math.max(3, Math.round((Number(r.points) || 0) / mx * 100));
    return `<div class="vsRow${r.is_me ? " me" : ""}"><div class="vsTop"><span>${sbEsc(r.display_name)}${r.is_me ? " (you)" : ""}</span><b>${r.points}</b></div><div class="vsBar"><i style="width:${w}%"></i></div><small>${r.winners} winner${Number(r.winners) === 1 ? "" : "s"} called · ${r.weekends} weekend${Number(r.weekends) === 1 ? "" : "s"}${r.is_me ? "" : ` · ${d === 0 ? "level with you" : d > 0 ? d + " ahead of you" : -d + " behind you"}`}</small></div>`; };
  return `<h4 class="ptH">You against your friends</h4><p class="plRules">${line}</p><div class="vsList">${rows.slice(0, 8).map(bar).join("")}${me.rank > 8 ? bar(me) : ""}</div>`;
}
function rcShare() { shareText("Trackside Pass", window.rcText || ""); }
let fpBack = "board", fpUser = null;
function fpTab(t) {
  document.getElementById("fpPassport").hidden = t !== "passport"; document.getElementById("fpPicks").hidden = t !== "picks";
  document.querySelectorAll("#fpTabs .gmTab").forEach((b, i) => b.classList.toggle("on", (i === 0) === (t === "picks")));
  if (t === "picks") fpPicksLoad();
}
/* a friend's picks and how they scored, newest weekend first (the server only returns weekends whose race has started, and only for friends) */
async function fpPicksLoad() {
  const box = document.getElementById("fpPicks"); if (!fpUser) return; const y = new Date().getFullYear();
  box.innerHTML = `<p class="plRules">Loading…</p>`;
  let rows; try { rows = await sbRpc("friend_season", { p_user: fpUser.id, p_year: y }); }
  catch (e) { box.innerHTML = `<p class="plRules">${sbEsc(e.status ? (/friends only/i.test(e.message) ? "Picks are only shared with friends." : e.message) : "Offline: picks need a signal.")}</p>`; return; }
  if (!rows.length) { box.innerHTML = `<h3 class="acH">Pick your podium · ${y}</h3><p class="plRules">No picks to show yet. A friend's picks appear once the race has started.</p>`; return; }
  const by = {}, order = []; rows.forEach(r => { if (!by[r.game_key]) { by[r.game_key] = []; order.push(r.game_key); } by[r.game_key].push(r); });
  const season = rows.reduce((n, r) => n + (r.pts || 0), 0), hits = rows.filter(r => r.hit).length;
  box.innerHTML = `<div class="fpTotal"><b>${season}</b><span>points in ${y}<small>${hits} pick${hits === 1 ? "" : "s"} in the right place · ${order.length} weekend${order.length === 1 ? "" : "s"} played</small></span></div>` + order.map(gk => {
    const [t, d, s] = gk.split("|"), tr = TRACKS.find(x => x.id === t), g = (typeof ENTRIES === "undefined" ? [] : ENTRIES).find(x => gameKey(x) === gk), rs = by[gk];
    const car = (cls, n) => { const c = g && g.classes.find(x => x.h === cls), r = c && c.cars.find(x => String(x[0]) === String(n)); return `#${sbEsc(n)}${r ? " " + sbEsc(r[1]) : ""}`; };
    const scored = rs.every(r => r.pts !== null), tot = rs.reduce((n, r) => n + (r.pts || 0), 0), classes = [...new Set(rs.map(r => r.cls))];
    return `<div class="fpGame"><div class="fpHead"><b>${sbEsc(tr ? tr.short : t)} · ${sbEsc(typeof watchSeriesName === "function" ? watchSeriesName({ s }) : s)}</b><span>${scored ? tot + " pts" : "Scoring after the race"}</span></div><small>${sbEsc(typeof fmtSpan === "function" ? fmtSpan({ d, t: 3 }) : d)}</small>
      ${classes.map(cl => `${classes.length > 1 ? `<div class="fpCls">${sbEsc(cl)}</div>` : ""}${rs.filter(r => r.cls === cl).map(r => `<div class="fpPick"><span>${r.slot}. ${car(r.cls, r.car)}</span><span class="${r.hit ? "hit" : ""}">${r.pts === null ? "" : (r.hit ? "✓ " : "") + "+" + r.pts}</span></div>`).join("")}`).join("")}</div>`;
  }).join("");
}
async function openPassportOf(id, name) {
  if (!sbOn()) return;
  const on = document.querySelector(".screen.on"); if (on && on.id !== "friendPass") fpBack = on.id;
  fpUser = { id, name }; fpTab("picks");
  try {
    const d = await sbRpc("passport_of", { p_user: id }); renderPassportFor(d); fpReactions(id, d);
  } catch (e) { if (typeof toast === "function") toast(e.status ? e.message : "Offline: a passport needs a signal."); }
}
function fpClose() { pageBack("friendPass", fpBack || "board"); }
/* a friend's latest weekends, each with a reaction row (js/social.js) */
function fpReactions(id, d) {
  const host = document.getElementById("fpPassport"); if (!host || typeof sgRxHtml !== "function") return;
  let box = document.getElementById("fpRx"); if (!box) { box = document.createElement("div"); box.id = "fpRx"; host.prepend(box); }
  const seen = new Set(), recent = ((d && d.stamps) || []).filter(s => s.t && s.ev).sort((a, b) => b.ev.localeCompare(a.ev)).filter(s => { const k = s.t + "|" + s.ev; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 3);
  box.innerHTML = !sbSession() || id === sbSession().uid || !recent.length ? "" : `<div class="sect">Recent weekends</div>${recent.map(s => `<div class="lgPicks"><b>${recapWeekend(s.t, s.ev)}</b>${sgRxHtml(id, "stamp", s.t + "|" + s.ev)}</div>`).join("")}`;
  if (box.innerHTML) recent.forEach(s => sgRxLoad("stamp", s.t + "|" + s.ev));
}

/* ---- leaderboard ---- */
let lb = { scope: "friends", series: "", game: "", rows: null, err: "", all: false, runs: {} };
function boardGames() { return (typeof ENTRIES === "undefined" ? [] : ENTRIES).filter(g => typeof gameResult === "function" && gameResult(g) && g.d.slice(0, 4) === String(new Date().getFullYear())).sort((a, b) => b.d.localeCompare(a.d)); }
async function openBoard() {
  if (!sbOn()) return; boardLit(false); acctScreen("board", `<h3 class="acH">Leaderboard</h3><p class="plRules">Loading…</p>`); { const load = acctLoad(); if (!acctSaved()) await load; }
  if (!sbSession() || !acct.profile) { acctScreen("board", `<h3 class="acH">${isClassic() ? "Play against your friends" : "Leaderboard"}</h3><p class="plRules">Sign in and choose a name to join the leaderboards.</p>${acctBtn("Sign in", "openAccount()")}`); return; }
  lb.rows = null; lb.err = ""; lb.runs = {}; boardRender(); boardLoad();
  if (typeof lgRefresh === "function") lgRefresh().then(() => { if (!lg.enabled && lb.scope === "leagues") { lb.scope = "friends"; boardLoad(); } boardRender(); });   // adds the Leagues segment only if the server says so
}
async function boardLoad() {
  if (lb.scope === "leagues") return;
  try { lb.rows = await sbRpc("leaderboard", { p_scope: lb.scope, p_year: new Date().getFullYear(), p_series: lb.series || null, p_game: lb.game || null }); lb.err = ""; }
  catch (e) { lb.rows = null; lb.err = e.status ? e.message : "Offline: the leaderboard needs a signal."; }
  boardRender(); boardLines();
}
/* the season race by race for you and the friends at the top: the server's own scores (friend_season), so each line ends on the points in the list */
async function boardLines() {
  const who = lb.scope === "friends" && !lb.game && isClassic() ? boardPeople() : []; if (who.length < 2) return;
  const need = who.filter(r => !lb.runs[r.user_id]); if (!need.length) return;
  await Promise.all(need.map(async r => { try { lb.runs[r.user_id] = await sbRpc("friend_season", { p_user: r.user_id, p_year: new Date().getFullYear() }); } catch (e) {} }));   // offline: only your own line, from this phone
  boardRender();
}
const LB_LINES = 5;   /* you and up to four friends: more lines than that cannot be told apart */
function boardPeople() { const all = lb.rows || [], me = all.filter(r => r.is_me); return me.concat(all.filter(r => !r.is_me && Number(r.points) > 0).slice(0, LB_LINES - me.length)); }
/* running totals over every race any of them scored in, oldest first: [{row, pts:[0, ...]}] */
function boardRuns(people, runs, series) {
  const by = people.map(r => { const g = {}; (runs[r.user_id] || []).forEach(x => { if (x.pts !== null && (!series || x.game_key.split("|")[2] === series)) g[x.game_key] = (g[x.game_key] || 0) + x.pts; }); return g; });
  const day = k => k.split("|")[1], games = [...new Set(by.flatMap(Object.keys))].sort((a, b) => day(a).localeCompare(day(b)) || a.localeCompare(b));
  return people.map((row, i) => ({ row, pts: games.reduce((p, k) => p.concat(p[p.length - 1] + (by[i][k] || 0)), [0]) }));
}
/* Classic's Leaderboard: your place, large, and the season's points as lines, yours bold, each friend's named at its end. Returns where the rest of the page starts */
function boardLit(on) {
  const el = document.getElementById("board"), bar = document.getElementById("homeTabs"), me = on && (lb.rows || []).find(r => r.is_me && r.points > 0), people = on && !lb.game && lb.scope === "friends" ? boardPeople() : [];
  let runs = people.length > 1 && people.every(r => lb.runs[r.user_id]) ? boardRuns(people, lb.runs, lb.series) : null;
  if (!runs) { const pts = [0]; if (on && !lb.game) gameSeason(new Date().getFullYear()).rows.slice().reverse().forEach(r => { if (!lb.series || r.g.s === lb.series) pts.push(pts[pts.length - 1] + r.sc.pts); }); runs = [{ row: { is_me: true }, pts }]; }
  const n = runs[0].pts.length - 1, top = Math.max(...runs.map(r => r.pts[n])), has = n > 1 && top > 0; if (!me && !has) { litPage(el, bar, litBase(), { from: 90, to: 420 }); return 0; }
  const many = runs.length > 1, R = many ? 284 : 350, base = 312, X = i => 24 + i * (R - 24) / n, over = Math.max(.01, ...runs.flatMap(r => r.pts.filter((v, i) => X(i) < 215).map(v => v / top))), rise = Math.min(176, 72 / over);   // the lines stay under the words on the left
  const path = pts => { const q = pts.map((v, i) => [X(i), base - v / top * rise]); let d = `M${q[0]}`;
    for (let i = 1; i < q.length; i++) { const a = q[i - 1], b = q[i], m = (b[0] - a[0]) / 2; d += `C${[a[0] + m, a[1], b[0] - m, b[1], b[0], b[1]].map(v => v.toFixed(1))}`; } return d; };   // never dips below a total it has reached
  const dark = isDark(), ink = tileColors(litBase())[0], hues = ["indycar", "gtwce", "wec", "gtwcasia", "motogp"].filter(x => x !== litBase()), hue = i => mixHex(tileColors(hues[i])[1], dark ? "#FFFFFF" : ink, dark ? .25 : .3);
  let ends = has && many ? runs.map((r, i) => ({ r, c: r.row.is_me ? "" : hue(i - 1), at: base - r.pts[n] / top * rise })).sort((a, b) => a.at - b.at) : [];
  ends.forEach((e, i) => { e.y = i ? Math.max(e.at, ends[i - 1].y + 19) : e.at; }); { const low = ends.length ? ends[ends.length - 1].y - base - 6 : 0; if (low > 0) for (let i = ends.length - 1, y = base + 6; i >= 0; i--, y -= 19) ends[i].y = Math.min(ends[i].y, y); }   // names never overlap
  const name = s => s.length > 9 ? s.slice(0, 8).trim() + "…" : s, rank = me && `${me.rank}${["th", "st", "nd", "rd"][me.rank % 10 > 3 || [11, 12, 13].includes(me.rank % 100) ? 0 : me.rank % 10]}`;
  litPage(el, bar, litBase(), { lines: has ? [{ d: path((runs.find(r => r.row.is_me) || runs[0]).pts) }] : [], field: "M30 300L345 180", from: has ? 290 : 190, to: 480,
    back: ends.filter(e => e.c).map(e => `<path d="${path(e.r.pts)}" fill="none" stroke="${e.c}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>`).join(""),
    text: (me ? `<text x="20" y="196" font-size="${rank.length > 4 || el.offsetWidth < 350 ? 60 : 78}" class="artNum">${rank}</text><text x="22" y="222" font-size="16">${lb.scope === "friends" && lb.rows.length > 1 ? `of ${lb.rows.length}, ` : ""}${me.points} point${Number(me.points) === 1 ? "" : "s"}</text>` : "")
      + ends.map(e => `<path d="M${R} ${e.at.toFixed(1)}L${R + 9} ${e.y.toFixed(1)}" fill="none" stroke="${e.c || (dark ? mixHex(tileColors(litBase())[1], "#FFFFFF", .3) : ink)}" stroke-width="${e.c ? 2.6 : 4}" stroke-linecap="round"/><text x="${R + 15}" y="${(e.y + 5).toFixed(1)}" font-size="14"${e.c ? "" : ' font-weight="700"'}>${e.c ? sbEsc(name(e.r.row.display_name)) : "You"}</text>`).join("")
      + (has ? `<text x="22" y="${base + 26}" font-size="14">${many ? "Points" : "Your points"} this season, race by race</text>` : "") });
  return has ? 358 : 244;
}
function boardRender() {
  if (!acctOn("board")) return; const lit = isClassic(), head = lit ? "" : `<h3 class="acH">Leaderboard · ${new Date().getFullYear()}</h3>`, low = boardLit(lb.scope !== "leagues");
  const seg = (items, cur, on) => `<div class="gmTabs lbTabs">${items.map(([v, l]) => `<button class="gmTab${v === cur ? " on" : ""}" onclick="${on}('${v}')">${sbEsc(l)}</button>`).join("")}</div>`;
  const ser = [...new Set((typeof ENTRIES === "undefined" ? [] : ENTRIES).map(g => g.s))].map(s => [s, typeof watchSeriesName === "function" ? watchSeriesName({ s }) : s]);
  const gm = boardGames();
  const rowHtml = r => `<div class="lbRow${r.is_me ? " me" : ""}"><span class="lbRank">${r.rank}</span>${avatarHtml(r.is_me ? "me" : r.user_id, r.display_name, 32)}<button class="lbName lbBtn" aria-label="Open ${sbEsc(r.display_name)}'s passport" onclick="${r.is_me ? "openPassport()" : `openPassportOf('${r.user_id}','')`}"><span class="lbN">${sbEsc(r.display_name)}${r.is_me ? " (you)" : ""}</span><small>${r.weekends} weekend${Number(r.weekends) === 1 ? "" : "s"}${isClassic() ? "," : " ·"} ${r.winners} winner${Number(r.winners) === 1 ? "" : "s"}</small></button><b>${r.points}</b></div>`;
  const LB_TOP = 10, all = lb.rows || [], me = all.find(r => r.is_me), more = all.length > LB_TOP;
  const shown = lb.all || !more ? all : all.slice(0, LB_TOP);
  const pinned = !lb.all && more && me && me.rank > LB_TOP ? `<div class="lbGap">· · ·</div>${rowHtml(me)}` : "";
  const toggle = more ? `<button class="lbMore" onclick="boardAll(${lb.all ? "false" : "true"})">${lb.all ? "Show the top " + LB_TOP : "Show everyone (" + all.length + ")"}</button>` : "";
  const scopes = [["friends", "Friends"], ["global", "Everyone"]].concat(typeof lg !== "undefined" && lg.enabled ? [["leagues", "Leagues"]] : []);
  if (lb.scope === "leagues") { lgRender(`${head}${seg(scopes, lb.scope, "boardScope")}`); return; }
  const rows = lb.rows ? (lb.rows.length ? shown.map(rowHtml).join("") + pinned + toggle : `<p class="plRules">${lb.scope === "friends" ? "No scores yet. Add friends from your account, then make picks." : "Nobody has scored yet this season."}</p>`) : `<p class="plRules">${sbEsc(lb.err || "Loading…")}</p>`;
  lbBox().innerHTML = acctWrap(`${head}
    ${seg(scopes, lb.scope, "boardScope")}
    <div class="acRow"${lit && low ? ` style="${litTop(low, 126)}"` : ""}><select class="acIn acSel" onchange="boardSeries(this.value)"><option value="">All series</option>${ser.map(([v, l]) => `<option value="${sbEsc(v)}"${v === lb.series ? " selected" : ""}>${sbEsc(l)}</option>`).join("")}</select>
    <select class="acIn acSel" onchange="boardGame(this.value)"><option value="">Whole season</option>${(() => { const g = {}; gm.forEach(x => (g[x.s] = g[x.s] || []).push(x)); return Object.keys(g).map(s => `<optgroup label="${sbEsc(typeof watchSeriesName === "function" ? watchSeriesName({ s }) : s)}">${g[s].map(x => { const tk = TRACKS.find(y => y.id === x.t); return `<option value="${sbEsc(gameKey(x))}"${gameKey(x) === lb.game ? " selected" : ""}>${sbEsc(tk ? tk.short : x.t)}</option>`; }).join("")}</optgroup>`).join(""); })()}</select></div>
    <div class="lbList">${rows}</div>
    <p class="plRules fine">Points are scored on the server from the official results. <a href="#" onclick="openPoints();return false">How points work</a></p>`);
}
function boardAll(v) { lb.all = v; boardRender(); }
function boardScope(v) { lb.scope = v; lb.all = false; lb.rows = null; if (typeof lg !== "undefined") lg.id = null; boardRender(); boardLoad(); }
function boardSeries(v) { lb.series = v; lb.all = false; lb.rows = null; boardRender(); boardLoad(); }
function boardGame(v) { lb.game = v; lb.all = false; lb.rows = null; boardRender(); boardLoad(); }

/* block a player (supabase/blocks.sql): neither of you sees the other; they are not told. Undo on the Account tab. */
async function acctBlock(id, name) {
  if (!sbSession() || id === sbSession().uid) return;
  const who = name || ((acct.req && acct.req.incoming.find(r => r.id === id)) || {}).name || "this player";
  if (!confirm(`Block ${who}? You will not see each other, and you will no longer be friends. They are not told.`)) return;
  try { await sbRpc("block_user", { p_user: id }); } catch (e) { if (typeof toast === "function") toast(e.status === 404 ? "Blocking is not set up yet." : e.message); return; }
  if (typeof toast === "function") toast(`Blocked. You can undo this on the Account tab.`);
  if (acctOn("friendPass")) fpClose();
  await acctLoad(); if (acctOn("account")) { acctRender(); if (typeof sgAccountLoad === "function") sgAccountLoad(); } else if (acctOn("board")) openBoard();
}
async function acctUnblock(id) { try { await sbRpc("unblock_user", { p_user: id }); } catch (e) { if (typeof toast === "function") toast(e.message); return; } acctBlockedLoad(); }
async function acctBlockedLoad() {
  const box = document.getElementById("acBlocked"); if (!box || !sbSession()) return;
  let rows = []; try { rows = await sbRpc("my_blocks"); } catch (e) { return; }
  box.innerHTML = rows.length ? `<h4 class="ptH">Blocked players (${rows.length})</h4>${rows.map(r => `<div class="acFriend"><span><b>${sbEsc(r.display_name)}</b></span><span><button class="acX" onclick="acctUnblock('${r.id}')">Unblock</button></span></div>`).join("")}` : "";
}
async function acctReport(id) {
  const why = prompt("Why are you reporting this player? (an offensive name, cheating ...)"); if (!why) return;
  try { await sbRpc("report_user", { p_user: id, p_reason: why }); if (typeof toast === "function") toast("Thanks: we will look at it."); } catch (e) { if (typeof toast === "function") toast(e.message); }
}

/* a friend's picks for a weekend that has started (the Game sheet's "Friends' picks" button) */
async function openFriendPicks(gk) {
  try {
    const rows = await sbRpc("friend_picks", { p_game: gk }); const by = {}; if (typeof sgRxLoad === "function") setTimeout(() => sgRxLoad("picks", gk), 0);
    rows.forEach(r => { (by[r.display_name] = by[r.display_name] || []).push(r); });
    const g = (typeof ENTRIES === "undefined" ? [] : ENTRIES).find(x => gameKey(x) === gk);
    const car = (cls, n) => { const c = g && g.classes.find(x => x.h === cls), r = c && c.cars.find(x => String(x[0]) === String(n)); return `#${sbEsc(n)}${r ? " " + sbEsc(r[1]) : ""}`; };
    acctModal(`<div class="mkick">Friends</div><h3 id="infoTitle">Friends' picks</h3>${Object.keys(by).length ? Object.entries(by).map(([n, rs]) => `<h4 class="ptH">${sbEsc(n)}</h4>${typeof sgRxHtml === "function" ? sgRxHtml(rs[0].user_id, "picks", gk) : ""}${rs.map(r => `<div class="acFriend"><span>${sbEsc(r.cls)} · ${r.slot}</span><span>${car(r.cls, r.car)}</span></div>`).join("")}`).join("") : `<p class="plRules">No friend has picks here, or the race has not started yet.</p>`}`);
  } catch (e) { if (typeof toast === "function") toast(e.message); }
}

/* ---- the home bar's Account tab (your initial, a red dot for requests) and the Settings switch for friend notifications ---- */
function acctHomeRefresh() {
  const rc = document.getElementById("recapCard"), rs = sbOn() ? recapState() : null;
  if (rc) {
    let line = "";
    if (rs) { const st = recapStats(ppLoad(), rs.year), n = (k, w) => `${k} ${w}${k === 1 ? "" : "s"}`; line = st.weekends ? `${n(st.tracks.length, "track")} · ${n(st.weekends, "race weekend")} · ${n(st.badges, "badge")}` : ""; }
    const empty = rs && !recapStats(ppLoad(), rs.year).weekends;   /* no recap card, finished or "so far", without a check-in that year */
    rc.innerHTML = rs && !empty ? `<button class="rcBanner" onclick="openRecap()"><span class="rcYr">${rs.year}</span><span class="rcTx"><i>${rs.done ? "Your year is in" : "Your year so far"}</i><b>${rs.done ? "Your " + rs.year + " recap" : "Your " + rs.year + " at the track"}</b><small>${sbEsc(line)}</small></span><span class="rcGo">${rs.done ? "See it" : "Peek"}</span></button>` : "";
  }
  earlyRender();
  const signed = sbOn() && !!sbSession(), t = document.getElementById("acctTab");
  if (typeof syncHomeTabs === "function") { const on = document.querySelector(".screen.on"); syncHomeTabs(on ? on.id : "home"); }
  if (!t) return;
  const nm = (hintGet() || {}).display_name, ini = t.querySelector(".acIni"), ic = t.querySelector(".acIcon"), show = !!(signed && nm);
  if (ini && ic) { ini.classList.remove("avIni"); ini.hidden = !show; ic.style.display = show ? "none" : ""; ini.textContent = nm ? nm[0].toUpperCase() : ""; }
  if (typeof avBar === "function") avBar();
  t.setAttribute("aria-label", show ? `Account: ${nm}` : "Account");
}
async function acctSettingsRender() {
  if (typeof lgSettingsRender === "function") lgSettingsRender();
  const del = document.getElementById("setDelete");
  if (del) { const on = sbOn() && !!sbSession(); del.hidden = !on; if (on) del.innerHTML = `<div class="setBlk"><b>Delete my account</b><small>Removes your profile, picks, friendships and passport copy from the server for good. Your stamps and picks on this phone stay.</small><button class="btn quiet acDanger" onclick="acctDelete()">Delete my account</button></div>`; }
  const box = document.getElementById("setPush"); if (!box) return;
  if (!sbOn() || !pushPlugin()) { box.hidden = true; return; }
  const signed = !!sbSession(); box.hidden = false; const st = signed ? await pushState() : "off";
  box.innerHTML = `<span><b>Friend requests</b><small>${signed ? "When someone sends you one or accepts yours." : "Sign in from the Account tab to get notifications about friend requests."}${st === "denied" ? " They are blocked: allow notifications for Trackside Pass in your phone's Settings." : ""}</small></span>${signed ? `<button class="sw${st === "on" ? " on" : ""}" role="switch" aria-checked="${st === "on"}" aria-label="Friend requests" onclick="acctSettingsPush(${st !== "on"})"><i></i></button>` : ""}`;
}
async function acctSettingsPush(on) { await acctPushToggle(on); acctSettingsRender(); }

/* ---- the free-year sign-in nudge (Dec 17 2026): until EARLY_UNTIL, a signed-out person sees a Home card and a line on the sign-in form.
   The app becomes a subscription after the Rolex 24; whoever used it before gets the first year free, and an account is how
   Android and the website remember that (iPhone also has Apple's record). Closing the card hides it for 10 days. */
const EARLY_UNTIL = "2027-02-01";
const earlyOn = () => sbOn() && !sbSession() && new Date().toLocaleDateString("en-CA") < EARLY_UNTIL;
const EARLY_LINE = "Trackside Pass becomes a subscription after the Rolex 24. Sign in before then and your first year is free.";
function earlyRender() {
  const el = document.getElementById("earlyCard"); if (!el) return;
  let shut = 0; try { shut = +localStorage.getItem(K.earlyNudge) || 0; } catch (e) {}
  if (!earlyOn() || Date.now() - shut < 10 * 864e5) { el.innerHTML = ""; return; }
  el.innerHTML = `<div class="earlyWrap earlySlim"><button class="rcBanner earlyBtn" onclick="homeTab('account')"><span class="earlyIc" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 8.5a2 2 0 0 0 0 7V19h18v-3.5a2 2 0 0 0 0-7V5H3z"/><path d="M14 5v2.5M14 10.8v2.4M14 16.5V19"/></svg></span><span class="earlyTx"><b>${isClassic() ? "Your first year is free" : "Your first year free."}</b> Sign in before the Rolex 24.</span><span class="rcGo">Sign in</span></button><button class="earlyX" aria-label="Not now" onclick="earlyClose()"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`;
}
function earlyClose() { try { localStorage.setItem(K.earlyNudge, String(Date.now())); } catch (e) {} earlyRender(); }

/* ---- early users (Dec 17 2026): the first day this phone opened the app goes to the account, which keeps the earliest of all the person's phones.
   The server also keeps the date it first heard of it, which a person cannot backdate. Used later to give early users the first paid year free. */
async function acctFirstSeen() {
  if (!sbOn() || !sbSession()) return;
  let day = ""; try { day = localStorage.getItem(K.firstSeen) || ""; } catch (e) {} if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
  const s = sbSession(), uid = (s && s.uid) || "", key = uid + "|" + day;
  try { if (localStorage.getItem(K.firstSeenSent) === key) return; } catch (e) {}
  try {
    const kept = await sbRpc("note_first_seen", { p_day: day });
    if (typeof kept === "string" && /^\d{4}-\d{2}-\d{2}$/.test(kept) && kept < day) { day = kept; localStorage.setItem(K.firstSeen, kept); }   // an earlier phone of the same person wins
    localStorage.setItem(K.firstSeenSent, uid + "|" + day);
  } catch (e) {}   // offline, or the SQL not run yet: tried again at the next start
}

/* the app calls these from its own screens */
/* a phone that already said yes to notifications keeps its token fresh at every start */
document.addEventListener("DOMContentLoaded", () => { acctHomeRefresh(); if (sbOn() && sbSession()) { setTimeout(acctFirstSeen, 6000); setTimeout(acctPull, 1500); setTimeout(acctPassportSync, 4500); setTimeout(() => acctPoll(true), 2500); acctStartPolling(); if (!localStorage.getItem(K.pushOff)) setTimeout(() => pushOn(false), 3500); } });
