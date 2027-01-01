/* ---- Leagues (Dec 8 2026; docs/leagues-design.md, supabase/leagues.sql) ----
   Private Pick your podium leagues, shown on the Leaders tab. HIDDEN until launch: the server's my_leagues() says whether to show anything
   (testers, and people who joined with a tester's code). If the SQL is not in the database the call fails and nothing changes.
   Invite link: https://tracksidepass.com/invite/?join=CODE (links are taken in by js/social.js). Loaded after js/account.js and shares its globals. */
const lg = { enabled: false, canCreate: false, list: null, id: null, view: null, picks: null, game: "", err: "", manage: false, joining: false };
const lgYear = () => new Date().getFullYear();

async function lgRefresh() {
  if (!sbOn() || !sbSession()) { lg.enabled = false; lg.list = null; return; }
  try { const r = await sbRpc("my_leagues", { p_year: lgYear() }); lg.enabled = !!r.enabled; lg.canCreate = !!r.can_create; lg.list = r.leagues || []; lg.err = ""; }
  catch (e) { if (e.status) { lg.enabled = false; lg.list = null; } else lg.err = "Offline: leagues need a signal."; }
}

/* ---- the invite link: keep the code until the person is signed in and has a name ---- */
function lgPending() { try { return localStorage.getItem(K.leagueJoin) || ""; } catch (e) { return ""; } }
function lgForget() { try { localStorage.removeItem(K.leagueJoin); } catch (e) {} }
async function lgTryJoin() {
  const code = lgPending(); if (!code || lg.joining || !sbOn() || !sbSession() || !acct.profile) return;
  lg.joining = true;
  try { const r = await sbRpc("join_league", { p_code: code }); lgForget(); toast(r.status === "already" ? `You are already in ${r.name}` : `You joined ${r.name}`); if (typeof gaTabOn === "function" && gaTabOn()) gaInvited(r.id); else { await lgRefresh(); await openBoard(); boardScope("leagues"); lgOpen(r.id); } }
  catch (e) { if (e.status) { lgForget(); toast(e.message); } }
  lg.joining = false;
}
/* ---- screens (drawn into the Leaders tab) ---- */
function lgRender(head) {
  const box = lbBox(); if (!acctOn("board")) return;
  box.innerHTML = acctWrap(head + (lg.id ? lgOneHtml() : lgListHtml()));
}
function lgListHtml() {
  if (!lg.list) return `<p class="plRules">${sbEsc(lg.err || "Loading…")}</p>`;
  const ord = n => n + (["th", "st", "nd", "rd"][n % 10 > 3 || [11, 12, 13].includes(n % 100) ? 0 : n % 10]);
  const rows = lg.list.map(l => `<button class="lgRow" onclick="lgOpen('${l.id}')"><b>${sbEsc(l.name)}</b><small>${l.members} member${l.members === 1 ? "" : "s"} · ${Number(l.points) ? `you are ${ord(l.rank)} with ${l.points}${l.rank > 1 && l.leader ? `, ${l.leader_points - l.points} behind ${sbEsc(l.leader)}` : ""}` : "no points yet"}</small></button>`).join("");
  return `${rows || `<p class="plRules">A league is a private table for your group. Make picks as usual; the league keeps the score between you.</p>`}
    ${lg.canCreate ? acctBtn("Create a league", "lgCreate()") : ""}${acctBtn("Join with a code", "lgJoinCode()", "quiet")}`;
}
async function lgCreate() {
  const name = prompt("Name your league (3 to 24 characters)"); if (!name) return;
  try { const r = await sbRpc("create_league", { p_name: name }); await lgRefresh(); lgOpen(r.id); lgOfferPush(); } catch (e) { toast(e.message); }
}
async function lgJoinCode() {
  const code = prompt("Enter the 8 character league code"); if (!code) return;
  try { const r = await sbRpc("join_league", { p_code: code }); await lgRefresh(); lgOpen(r.id); } catch (e) { toast(e.message); }
}
function lgOpen(id) { lg.id = id; lg.view = null; lg.picks = null; lg.game = ""; lg.manage = false; boardRender(); lgLoad(); }
function lgBack() { lg.id = null; boardRender(); lgRefresh().then(boardRender); }
const lgShownGame = () => lg.game || (boardGames()[0] ? gameKey(boardGames()[0]) : "");   // the season table shows the last scored weekend's picks
async function lgLoad() {
  const id = lg.id, gk = lgShownGame();
  try {
    const [v, p] = await Promise.all([sbRpc("league_view", { p_league: id, p_year: lgYear(), p_game: lg.game || null }), gk ? sbRpc("league_picks", { p_league: id, p_game: gk }) : Promise.resolve([])]);
    if (lg.id !== id) return; lg.view = v; lg.picks = p; lg.err = ""; if (gk && typeof sgRxLoad === "function") sgRxLoad("picks", gk);
  } catch (e) { if (lg.id !== id) return; lg.view = null; lg.err = e.status ? e.message : "Offline: leagues need a signal."; }
  boardRender();
}
function lgGame(v) { lg.game = v; lg.view = null; boardRender(); lgLoad(); }
function lgManage() { lg.manage = !lg.manage; boardRender(); }
function lgGameName(g) { const t = TRACKS.find(x => x.id === g.t); return `${t ? t.short : g.t} · ${typeof watchSeriesName === "function" ? watchSeriesName({ s: g.s }) : g.s}${g.label ? " · " + g.label : ""}`; }
function lgPicksHtml() {
  const gk = lgShownGame(), g = boardGames().find(x => gameKey(x) === gk); if (!g) return `<p class="plRules fine">Picks show here once a race has started.</p>`;
  const who = (cls, n) => { const c = g.classes.find(x => x.h === cls), r = c && c.cars.find(x => String(x[0]) === String(n)); return `#${sbEsc(n)}${r ? " " + sbEsc(typeof entryWho === "function" ? entryWho(r, g.s).driver : r[1]) : ""}`; };
  const by = {}; (lg.picks || []).forEach(r => { (by[r.display_name] = by[r.display_name] || []).push(r); });
  const names = Object.keys(by);
  return `<h4 class="ptH">Picks · ${sbEsc(lgGameName(g))}</h4>${names.length ? names.map(n => `<div class="lgPicks"><b>${sbEsc(n)}</b>${by[n].map(r => `<div><span>${g.classes.length > 1 ? sbEsc(r.cls) + " " : ""}${r.slot}</span><span>${who(r.cls, r.car)}</span></div>`).join("")}${typeof sgRxHtml === "function" ? sgRxHtml(by[n][0].user_id, "picks", gk) : ""}</div>`).join("") : `<p class="plRules fine">Nobody in this league picked that race.</p>`}`;
}
function lgOneHtml() {
  const v = lg.view, back = `<button class="lbMore" onclick="lgBack()">‹ All leagues</button>`;
  if (!v) return `${back}<p class="plRules">${sbEsc(lg.err || "Loading…")}</p>`;
  const rows = v.members.map(r => `<div class="lbRow${r.is_me ? " me" : ""}"><span class="lbRank">${r.rank}</span>${avatarHtml(r.is_me ? "me" : r.user_id, r.display_name, 32)}<span class="lbName">${sbEsc(r.display_name)}${r.is_owner ? " <small>owner</small>" : ""}<small>${r.winners} winner${Number(r.winners) === 1 ? "" : "s"} · ${r.weekends} weekend${Number(r.weekends) === 1 ? "" : "s"}</small></span>${lg.manage && !r.is_me ? `<button class="lbMore" onclick="lgRemove('${r.user_id}')">Remove</button>` : `<b>${r.points}</b>`}</div>`).join("");
  return `${back}<h3 class="acH">${sbEsc(v.name)}</h3>
    <div class="acRow"><select class="acIn acSel" onchange="lgGame(this.value)"><option value="">Whole season ${lgYear()}</option>${boardGames().map(g => `<option value="${sbEsc(gameKey(g))}"${gameKey(g) === lg.game ? " selected" : ""}>${sbEsc(lgGameName(g))}</option>`).join("")}</select></div>
    <div class="lbList">${rows}</div>
    ${acctBtn("Invite", "lgInvite()")}<p class="plRules fine">Join code: <b>${sbEsc(v.code)}</b></p>
    ${lgPicksHtml()}
    <div class="lgTools">${v.owner ? `${acctBtn(lg.manage ? "Done" : "Remove people", "lgManage()", "quiet")}${acctBtn("Rename", "lgRename()", "quiet")}${acctBtn("New join code", "lgNewCode()", "quiet")}${acctBtn("Delete league", "lgDelete()", "quiet acDanger")}` : ""}${acctBtn("Leave league", "lgLeave()", "quiet")}</div>`;
}
function lgInvite(v = lg.view) {
  if (v) shareText("Trackside Pass league", `Join my Trackside Pass league "${v.name}" (code ${v.code})`, `https://tracksidepass.com/invite/?join=${v.code}`);
}
async function lgDo(name, args, after) { try { await sbRpc(name, args); await after(); } catch (e) { toast(e.message); } }
function lgRemove(uid) { if (confirm("Remove this person from the league?")) lgDo("remove_league_member", { p_league: lg.id, p_user: uid }, lgLoad); }
function lgRename() { const n = prompt("New league name", lg.view.name); if (n) lgDo("rename_league", { p_league: lg.id, p_name: n }, lgLoad); }
function lgNewCode() { if (confirm("Make a new join code? The old code and link stop working.")) lgDo("reset_league_code", { p_league: lg.id }, lgLoad); }
function lgDelete() { if (confirm("Delete this league for everyone?")) lgDo("delete_league", { p_league: lg.id }, async () => lgBack()); }
function lgLeave() { if (confirm("Leave this league?")) lgDo("leave_league", { p_league: lg.id }, async () => lgBack()); }


/* only for whoever starts a league (owner, Dec 27 2026): people who join are not asked */
async function lgOfferPush() { if (await pushState() === "off" && confirm("Get a notification when someone joins your league?")) acct.push = await pushOn(true); }
/* tapped a league notification; game "garage:<race>:<lock or result>" is the race garage's */
async function lgFromPush(game) { if ((!game || /^garage:/.test(game)) && gaTabOn()) { ga.podium = false; homeTab("play"); if (!ga.ev || ga.sn) gaMode(true); gaGo(!game ? "friends" : /:result$/.test(game) ? "game" : "home"); return; } await openBoard(); await lgRefresh(); if (lg.enabled) boardScope("leagues"); }
/* Settings: the off switch for the results and "someone joined" notifications (only shown to people who have Leagues) */
async function lgSettingsRender() {
  const box = document.getElementById("setLeaguePush"); if (!box) return;
  box.hidden = true; if (!sbOn() || !sbSession()) return;
  await lgRefresh(); if (!lg.enabled) return;
  try { const on = await sbRpc("league_push_on");
    box.innerHTML = `<span><b>Leagues</b><small>${[podiumQuiet() ? "" : "Where you stand after each race you picked, ", gaTabOn() ? "a reminder before garages lock, your garage's result, " : ""].join("").replace(/^./, c => c.toUpperCase())}and when someone joins a league you started</small></span><button class="sw${on ? " on" : ""}" role="switch" aria-checked="${!!on}" aria-label="League notifications" onclick="lgPushSet(${!on})"><i></i></button>`; box.hidden = false; } catch (e) {}
}
async function lgPushSet(on) { try { await sbRpc("set_league_push", { p_on: on }); } catch (e) { toast(e.message); } lgSettingsRender(); }
