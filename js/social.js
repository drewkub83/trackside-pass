/* ---- Who's going, reactions and friend invite links (Dec 8 2026; supabase/social.sql) ----
   Everything needs an account and fails quietly without one, offline, or before the SQL is run. Loaded after js/account.js and js/leagues.js. */
const sg = { share: true, rows: [], ok: false, mine: [], timer: 0, at: 0 };
const SG_EMOJI = ["👏", "🔥", "😂", "😮", "👀"];
const sgSigned = () => typeof sbOn === "function" && sbOn() && !!sbSession();

/* ---- who's going ---- */
function sgCache() { try { return JSON.parse(localStorage.getItem(K.friendsGoing) || "[]"); } catch (e) { return []; } }
function sgMyList() {
  const lo = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
  return goingList().map(k => { const [t, d] = k.split("|"); return { t, d }; }).filter(x => x.d >= lo).slice(0, 100);
}
async function sgSync() {
  if (!sgSigned()) return;
  try { await sbRpc("sync_going", { p_list: sgMyList() }); } catch (e) {}
}
function sgChanged() { clearTimeout(sg.timer); sg.timer = setTimeout(sgSync, 1500); }   // setGoing() calls this
async function sgLoad(force) {
  if (!sgSigned()) { sg.rows = []; sg.ok = false; return; }
  if (!force && Date.now() - sg.at < 10 * 60000) return;
  sg.at = Date.now();
  try {
    const r = await sbRpc("friends_going"); sg.share = !!r.share; sg.rows = r.rows || []; sg.ok = true;
    try { localStorage.setItem(K.friendsGoing, JSON.stringify(sg.rows)); } catch (e) {}
    if (typeof renderHero === "function") renderHero(); if (typeof hubMode !== "undefined" && hubMode && typeof renderHub === "function") renderHub();
  } catch (e) { sg.at = 0; }
}
function sgGoers(t, e) { if (!sgSigned()) return []; const rows = sg.ok ? sg.rows : sgCache(); return rows.filter(r => r.t === t.id && r.d === e.d); }
function sgLine(t, e) {
  const g = sgGoers(t, e); if (!g.length) return "";
  const n = g.map(x => x.n);
  return n.length === 1 ? `${n[0]} is going` : n.length === 2 ? `${n[0]} and ${n[1]} are going` : `${n[0]} and ${n.length - 1} others are going`;
}
function sgHubCard(t, events) {   // every coming event at this track that a friend marked (the next one here may be a test, with the big race after it)
  const groups = (events || []).map(e => ({ e, g: sgGoers(t, e) })).filter(x => x.g.length);
  if (!groups.length) return "";
  return `<div class="hubCard"><h4>Friends going</h4>${groups.map(x => `<p class="plRules fine">${sbEsc(x.e.e)}</p>${x.g.map(f => `<div class="acFriend"><button class="lbBtn avRow" aria-label="Open ${sbEsc(f.n)}'s passport" onclick="openPassportOf('${f.id}','')">${typeof avatarHtml === "function" ? avatarHtml(f.id, f.n, 28) : ""}<span>${sbEsc(f.n)}</span></button></div>`).join("")}`).join("")}</div>`;
}
async function sgShare(on) { try { await sbRpc("set_share_going", { p_on: on }); sg.share = on; toast(on ? "Friends can see the weekends you're going to" : "Your weekends are hidden from friends"); } catch (e) { toast(e.message); } }

/* ---- reactions: a row of counts under a friend's picks or stamp, tap to add or take back yours ---- */
const sgRx = {};   // "kind|ref" -> rows
async function sgRxLoad(kind, ref) {
  try { sgRx[kind + "|" + ref] = await sbRpc("reactions_on", { p_kind: kind, p_ref: ref }); } catch (e) { delete sgRx[kind + "|" + ref]; }
  sgRxPaint(kind, ref);
}
function sgRxInner(to, kind, ref, mineBlock) {
  const rows = (sgRx[kind + "|" + ref] || []).filter(r => r.to === to);
  if (!sgRx[kind + "|" + ref]) return "";
  const by = {}; rows.forEach(r => { const b = by[r.e] = by[r.e] || { n: [], mine: false }; b.n.push(r.n); if (r.mine) b.mine = true; });
  if (mineBlock) return Object.entries(by).map(([e, b]) => `<span class="rxChip" title="${sbEsc(b.n.join(", "))}">${e} ${sbEsc(b.n.length > 2 ? b.n.length : b.n.join(", "))}</span>`).join("");
  return SG_EMOJI.map(e => { const b = by[e]; return `<button class="rxChip${b && b.mine ? " on" : ""}${b ? "" : " empty"}" aria-pressed="${!!(b && b.mine)}" onclick="sgReact(this,'${e}')">${e}${b ? " " + b.n.length : ""}</button>`; }).join("");
}
/* the holder carries what it is about, so one painter serves the league screen, the friends' picks card and a friend's passport */
function sgRxHtml(to, kind, ref) {
  const mine = sbSession() && to === sbSession().uid;
  return `<div class="rxRow" data-to="${sbEsc(to)}" data-kind="${kind}" data-ref="${sbEsc(ref)}">${sgRxInner(to, kind, ref, mine)}</div>`;
}
function sgRxPaint(kind, ref) {
  document.querySelectorAll(".rxRow").forEach(el => { if (el.dataset.kind === kind && el.dataset.ref === ref) el.innerHTML = sgRxInner(el.dataset.to, kind, ref, sbSession() && el.dataset.to === sbSession().uid); });
}
async function sgReact(btn, emoji) {
  const row = btn.closest(".rxRow"); if (!row) return; const { to, kind, ref } = row.dataset;
  try { await sbRpc("react", { p_to: to, p_kind: kind, p_ref: ref, p_emoji: btn.classList.contains("on") ? "" : emoji }); await sgRxLoad(kind, ref); } catch (e) { toast(e.message); }
}
function sgRefName(r) {
  if (r.kind === "stamp") { const [t, d] = r.ref.split("|"), tr = TRACKS.find(x => x.id === t), e = tr && tr.events.find(x => x.d === d); return `your stamp from ${e ? e.e : tr ? tr.short : "a race weekend"}`; }
  const g = (typeof ENTRIES === "undefined" ? [] : ENTRIES).find(x => gameKey(x) === r.ref); return `your picks${g ? " for " + (typeof lgGameName === "function" ? lgGameName(g) : g.t) : ""}`;
}

/* ---- the Account screen: invite a friend, what people sent you, and the sharing switch ---- */
function sgAccountHtml() { return `<div id="sgAcct">${sgAccountInner()}</div>`; }
function sgAccountInner() {
  const rx = sg.mine.length ? `<h4 class="ptH">Reactions</h4>${sg.mine.slice(0, 6).map(r => `<div class="acFriend"><span>${r.e} <b>${sbEsc(r.n)}</b> on ${sbEsc(sgRefName(r))}</span></div>`).join("")}` : "";
  return `${acctBtn("Invite a friend", "sgInvite()")}${rx}${sg.ok ? `<label class="acCheck"><input type="checkbox" ${sg.share ? "checked" : ""} onchange="sgShare(this.checked)"> Friends can see which weekends I'm going to</label>` : ""}`;
}
async function sgAccountLoad() {
  if (!sgSigned()) return;
  await sgLoad(true); try { sg.mine = await sbRpc("my_reactions"); } catch (e) { sg.mine = []; }
  const el = document.getElementById("sgAcct"); if (el) el.innerHTML = sgAccountInner();
}
function sgShareText(text) {
  if (navigator.share) navigator.share({ title: "Trackside Pass", text }).catch(() => {});
  else if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => toast("Copied. Paste it into a message.")).catch(() => {});
}
function sgInvite() {
  const code = (acct.profile && acct.profile.invite_code) || ""; if (!code) return;
  sgShareText(`Add me on Trackside Pass: https://tracksidepass.com/invite/?friend=${code} (friend code ${code})`);
}

/* ---- invite links: /invite/?friend=CODE or ?join=CODE (the web page forwards to the app; the phone apps get the link directly) ---- */
function sgPendingFriend() { try { return localStorage.getItem(K.friendInvite) || ""; } catch (e) { return ""; } }
async function sgTryFriend() {
  const code = sgPendingFriend(); if (!code || !sgSigned() || !acct.profile) return;
  try { localStorage.removeItem(K.friendInvite); } catch (e) {}
  if (code === (acct.profile.invite_code || "")) return;
  try { const r = await sbRpc("add_friend", { p_code: code }); toast(r.status === "friends" || r.status === "already_friends" ? `You and ${r.name} are friends` : `Friend request sent to ${r.name}`); }
  catch (e) { toast(e.message); }
}
function sgTakeLink(url) {
  let q; try { q = new URL(url, location.href).searchParams; } catch (e) { return false; }
  const friend = (q.get("friend") || "").toUpperCase(), join = (q.get("join") || "").toUpperCase(); let took = false;
  try {
    if (/^[0-9A-F]{8}$/.test(friend)) { localStorage.setItem(K.friendInvite, friend); took = true; }
    if (/^[0-9A-F]{8}$/.test(join)) { localStorage.setItem(K.leagueJoin, join); took = true; }
  } catch (e) {}
  return took;
}
function sgRunPending(delay) {
  if (!sgPendingFriend() && !(typeof lgPending === "function" && lgPending())) return;
  setTimeout(() => {
    if (!sbOn()) return;
    if (!sbSession()) { toast(sgPendingFriend() ? "Sign in to add your friend" : "Sign in to join the league"); openAccount(); return; }
    acctLoad().then(async () => { await sgTryFriend(); if (typeof lgTryJoin === "function") await lgTryJoin(); });
  }, delay);
}

(function () {
  if (sgTakeLink(location.href)) { try { history.replaceState(null, "", location.pathname + location.hash); } catch (e) {} }
  sgRunPending(1900);
  /* the phone apps: a tapped invite link opens the app (universal links / app links) */
  const A = window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform() && Capacitor.Plugins && Capacitor.Plugins.App;
  if (A && A.addListener) {
    A.addListener("appUrlOpen", ev => { if (ev && sgTakeLink(ev.url)) sgRunPending(200); });
    if (A.getLaunchUrl) A.getLaunchUrl().then(r => { if (r && r.url && !sessionStorage.getItem("tsp_link") && sgTakeLink(r.url)) { sessionStorage.setItem("tsp_link", "1"); sgRunPending(1900); } }).catch(() => {});
  }
  setTimeout(() => { sgSync(); sgLoad(); }, 3000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) sgLoad(); });
})();
