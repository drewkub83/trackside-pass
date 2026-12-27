/* ---- The Rolex 24 garage (docs/garage-design.md, "Rolex 24 garage") ----
   One race, seven drivers for $100, one per car, changed freely until the green flag. It uses the building screen and the leagues of js/garage.js: ga.ev says this
   garage is on screen, not the season's. The field, prices and result are data/rolex-garage.json (tools/garage_rolex.py). The garage is kept on this phone and,
   for someone signed in, in the account (supabase/garage.sql): the server checks it, locks it and hides it from others; the scores are worked out here.
   RX_OPEN shows it to everybody in place of the Podium tab: change it together with event_open in the database. */
const RX_OPEN = false;
const RX_COLOR = { GTP: "imsa", LMP2: "wec", "GTD Pro": "gtwce", GTD: "indycar" };   // each class borrows one of the app's matched palettes
const gaTabOn = () => gaOn() || RX_OPEN;

/* the file as the garage's screens read it */
function rxData(j) {
  const D = j.drivers.map(([id, n, cls, p, car]) => ({ id, n, s: RX_COLOR[cls], cls, p, car })), mates = {}; D.forEach(d => (mates[d.car] = mates[d.car] || []).push(d));
  D.forEach(d => { const c = j.cars[d.car], w = c && mates[d.car].filter(x => x !== d).slice(0, 2).map(x => grLast(x.n)).join(" and "); d.sub = !c ? "Not racing" : d.cls + (c[0] ? `, No. ${c[0]} ${c[1]}` : w ? ", with " + w : ""); d.find = d.n + (c ? ` ${c[0]} ${c[1]}` : ""); });
  const price = {}; D.forEach(d => { if (d.car >= 0) price[d.car] = d.p; });
  /* the least money that fills this many places, one car each */
  const cheapest = (got, open) => Object.entries(price).filter(([c]) => !got.some(x => x.car === +c)).map(x => x[1]).sort((a, b) => a - b).slice(0, open).reduce((a, b) => a + b, 0);
  return { ...j, drivers: D, by: Object.fromEntries(D.map(d => [d.id, d])), cheapest, names: Object.fromEntries(Object.entries(RX_COLOR).map(([c, s]) => [s, c])) };
}
/* what each driver scored: the place of the car in its class. pos 0: no points. A provisional order can hold only the first places of a class, so there the class is
   as big as its entry list, and open says the place is not published yet */
const rxScores = (ids, j) => ids.map(id => { const d = j.by[id], o = d && j.order && j.order[d.cls], prov = j.state === "provisional", pos = o ? o.indexOf(d.car) + 1 : 0, cars = !o ? 0 : prov ? j.cars.filter(c => c[2] === d.cls).length : o.length; return { id, pos, cars, pts: pos ? grScore(pos, cars) : 0, open: prov && !pos && !!d && d.car >= 0 }; }).sort((a, b) => b.pts - a.pts);
const rxLocked = (s, j, now = Date.now()) => j.lock ? now >= Date.parse(j.lock) : !!s.run;

/* ---- state: {ev: the race, got: [[id, price]], full, run: a replay that was run, was: the saved seven while they are being changed, on: the account it is saved in, late: a change the account does not have yet} ---- */
function rxState() { let s = null; try { s = JSON.parse(localStorage.getItem(K.rolex)); } catch (e) {} return s && s.ev === ga.data.id ? s : { ev: ga.data.id, got: [], full: 0 }; }
function gaMode(ev) { ga.ev = ev; ga.mt = 0; ga.data = ga.sets[ev ? "ev" : "season"] || null; ga.lid = null; ga.synced = false; ga.err = ""; gaGo("home"); }
const rxWhen = () => fmtWhen(new Date(ga.data.lock), gaT(ga.data).tz);
const rxFoot = s => `<div class="gaList gaEnd">${gaLeagueRows(gaUid())}</div>`
  + gaMoreRows(gaJoinRow(gaUid()) + gaRow("Pick your podium", "", LIT_CHEV, { tap: "playFrom('home')" }) + (gaOn() ? gaRow("The season garage", "", LIT_CHEV, { tap: "gaMode(false)" }) : "") + (!ga.data.lock && s.full ? gaRow("Start over", "", LIT_CHEV, { tap: "rxAgain()" }) : ""), ga.data.lock ? "" : "Beta: the real 2026 race, with draft prices.");

/* before a screen is drawn: a garage can have lost a driver to a new entry list, or have been left half changed when the race started */
function rxFix() {
  const s = rxState(), lock = rxLocked(s, ga.data); let was = JSON.stringify(s);
  if (lock && !s.full && s.was) { s.got = s.was; s.full = 1; delete s.was; }
  if (!lock) { const gone = s.got.filter(([id]) => !(gaD(id) && gaD(id).car >= 0)); if (gone.length) { s.lost = gone.map(([id]) => gaD(id) ? gaD(id).n : "A driver"); s.got = s.got.filter(x => !gone.includes(x)); s.full = 0; delete s.was; } }
  if (JSON.stringify(s) !== was) gaSave(s); return s;
}
function rxRender() {
  const me = gaUid(); if (me && ga.synced !== me) { ga.synced = me; rxSync().then(() => { if (!gaUid() || !ga.ev) return; gaLeagues(); if (ga.view === "league" || ga.view === "match") gaPull(); }); }
  const s = rxFix(), lock = rxLocked(s, ga.data); if (Date.now() - ga.at > (lock && ga.data.state !== "official" ? 3e5 : 216e5)) gaLoad(true);   // the field again after six hours; waiting for the result, after five minutes
  if (!s.full && !lock) ga.view = "build"; else if (ga.view === "build") ga.view = "home";
  return { build: gaBuild, home: rxHome, friends: gaFriends, league: rxLeague, match: rxMatch }[ga.view](s);
}
/* under the seven while building */
const rxNote = s => (s.lost ? `<p class="gaP">${esc(s.lost.join(" and "))} ${s.lost.length > 1 ? "are" : "is"} no longer in the race. Pick a replacement.</p>` : "")
  + (s.was ? `<p class="gaSmall">Your saved garage still counts until you save the new one.</p>${gaLink("Keep it as it was", "rxKeep()")}` : "");
function rxKeep() { const s = rxState(); s.got = s.was; s.full = 1; delete s.was; if (gaSave(s)) gaGo("home"); }
function rxChange() { const s = rxState(); if (rxLocked(s, ga.data)) return gaRender(); s.was = s.got.slice(); s.full = 0; if (gaSave(s)) gaGo("build"); }
async function rxSave(run) {
  const s = rxState(); if (s.got.length !== GR.size || ga.busy) return; if (rxLocked(s, ga.data)) { toast("The race has started, so garages are locked."); return gaRender(); }
  const uid = gaUid();
  if (uid) {
    const v = await gaCall("event_save", { p_event: s.ev, p_drivers: s.got.map(x => x[0]), p_run: !!run });
    if (v) { s.on = uid; delete s.late; if (v.locked && run) s.run = ga.mt = 1; } else { if (run) return; s.late = 1; }
  } else if (run) s.run = ga.mt = 1;
  s.full = 1; delete s.was; delete s.lost; if (gaSave(s)) gaGo(ga.lid && !run ? "league" : "home"); if (ga.lid && !run) gaPull();
}
/* the account and this phone, once per start: a change that did not get through goes first, otherwise the account's garage wins */
async function rxSync() {
  const uid = gaUid(), id = ga.data.id; if (!uid) return;
  const v = await gaCall("event_view", { p_event: id }, true); if (!v || !ga.ev || ga.data.id !== id || gaUid() !== uid) return;
  ga.data.lock = v.lock; const s = rxState(), other = s.on && s.on !== uid;
  if (!v.locked && s.full && !other && (s.late || !v.drivers)) { if (s.run) return; const w = await gaCall("event_save", { p_event: id, p_drivers: s.got.map(x => x[0]) }, true), n = rxState(); if (w && JSON.stringify(n.got) === JSON.stringify(s.got)) { n.on = uid; delete n.late; gaSave(n); } }
  else if (v.drivers && (s.full || !s.got.length || v.locked || other)) gaSave({ ev: id, got: v.drivers.map(d => [d, gaD(d) ? gaD(d).p : 0]), full: 1, run: v.locked && !v.lock ? 1 : 0, on: uid });
  else if (other) gaSave({ ev: id, got: [], full: 0 });
  if (gaTabOn()) gaRender();
}
async function rxAgain() {
  if (!confirm("Empty this garage and start over?")) return; const s = rxState();
  if (s.on && s.on === gaUid() && await gaCall("event_reset", { p_event: s.ev }) === undefined) return;
  ga.lv = {}; try { localStorage.removeItem(K.rolex); } catch (e) {} gaGo("build");
}

function rxRows(ids) { return rxScores(ids, ga.data).map(x => { const d = gaD(x.id); return gaRow(d ? d.n : "Not racing", !d ? "" : x.pos ? `${d.cls}, ${x.pos === 1 ? "won" : `${gaNth(x.pos)} of ${x.cars}`}` : x.open ? d.cls + ", place not reported yet" : ga.data.order ? d.cls + ", not classified" : d.sub, ga.data.order && !x.open ? x.pts : "–", { s: d && d.s }); }).join(""); }
const rxSaid = () => ga.data.state === "provisional" ? `<p class="gaSmall">Provisional, from published race reports. Every place is filled in and final once the points sheet is out.</p>` : "";
function rxHome(s) {
  const j = ga.data, got = gaGot(s).filter(d => d.id), ids = s.got.map(x => x[0]), lock = rxLocked(s, j); gaArt([gaTrack(j, "imsa", 60, 66, 255, 170, 4)]);
  if (!lock) {
    const uid = gaUid(), kept = !uid ? "Kept on this phone. Sign in to play friends." : s.on === uid && !s.late ? "Saved in your account." : "";
    return ["Your garage", gaTop(262, `<h3>${j.lock ? "Locks " + esc(rxWhen()) : "The Rolex 24, 2026"}</h3><p>${j.lock ? "Change any driver until then." : "This is a replay, so the result is ready when you are."}</p>`) + rxFacing(false)
      + (kept || !uid ? "" : `<p class="gaP">Your last change is only on this phone.</p>` + gaBtn("Save it to your account", "rxSave()")) + (j.lock ? "" : gaBtn("Run the race", "rxSave(true)"))
      + `<div class="gaList">${got.map(d => gaRow(d.n, d.sub, "$" + d.p, { s: d.s })).join("")}</div>${gaLink("Change drivers", "rxChange()")}${kept ? `<p class="gaSmall">${kept}</p>` : ""}` + rxFoot(s)];
  }
  if (!ids.length) return ["Rolex 24 garage", gaTop(262, `<h3>The race has started</h3><p>Garages are locked. The season garage opens in spring.</p>`) + rxFoot(s)];
  if (!j.order) return ["Your garage", gaTop(262, `<h3>Your seven are racing</h3><p>Garages are locked. Scores come after the finish.</p>`) + rxFacing(true) + `<div class="gaList">${rxRows(ids)}</div>` + rxFoot(s)];
  /* after the race: my team, and my match against the other garage in a league of two, or the average garage */
  const L = rxScores(ids, j), me = gaSum(L), live = j.state === "provisional", n = L.filter(x => !x.open).length, F = rxFriends(), top = F.find(x => x.two), b = top && top.two[1];
  const said = Object.fromEntries(F.filter(x => x !== top).map(x => [x.l.id, x.two ? `You ${x.two[0].pts}, ${x.two[1].name} ${x.two[1].pts}` : `You are ${gaNth(x.me + 1)} of ${x.n}`])); if (top) said[top.l.id] = null;
  gaArt([gaTrack(j, "imsa", 110, 54, 155, 98)], { from: 190, to: 390 });
  const tabs = gaTabs(me, b ? b.pts : j.avg);
  if (!ga.mt) return ["Your garage", gaTop(162, tabs) + `<div class="gaList">${got.map(d => gaRow(d.n, d.sub, "$" + d.p, { s: d.s })).join("")}</div><p class="gaSmall">${j.lock ? "Garages locked when the race started, so these seven are final." : "You have run this race, so these seven are final."}</p>` + rxFoot(s)];
  return [b || !live ? grTitle(me, b ? b.pts : j.avg, live) : "Your score so far", gaTop(162, tabs + (b ? gaTo(top.l.id, top.l.name) + gaVs(me, b.pts, "You", b.name) : live ? `<div class="gaScore"><b>${me}</b><span>${n === GR.size ? "with all seven placed" : `with ${GA_N[n]} of your seven placed`}</span></div>` : gaVs(me, j.avg, "You", "The average garage")))
    + (b ? gaDuel(L, b.L, rxSide) : `<div class="gaList">${rxRows(ids)}</div>`) + rxSaid() + gaOthers(gaUid(), said)];
}

/* ---- friends: who is in the race with a garage, best first. pts is null until there is a score ---- */
function rxTable(v) {
  const j = ga.data; return v.table.map(r => ({ ...r, L: r.drivers && v.locked && j.order ? rxScores(r.drivers, j) : null })).map(r => ({ ...r, pts: r.L ? gaSum(r.L) : null })).sort((a, b) => (b.pts === null ? -1 : b.pts) - (a.pts === null ? -1 : a.pts));
}
/* two garages make a match; with more, one race ranks everybody */
const rxPair = T => { const P = T.filter(r => r.pts !== null), me = P.find(r => r.is_me); return P.length === 2 && me ? [me, P.find(r => !r.is_me)] : null; };
const rxSide = x => { const d = gaD(x.id); return `<span>${esc(d ? grLast(d.n) : "Not racing")}<small>${d ? esc(d.cls) + (x.open ? "" : x.pos ? x.pos === 1 ? ", won" : ", " + gaNth(x.pos) : ", no result") : ""}</small></span>`; };
function rxMatch() {
  const v = ga.lv[ga.lid + "rx"]; if (!v || v.err) return gaWait(v, gaMatchBack());
  const T = rxTable(v), [a, b] = ga.vs.map(n => T.find(r => r.name === n)); if (!a || !b || a.pts === null || b.pts === null) return gaWait({ err: "This match has no score yet." }, gaMatchBack());
  gaArt([gaField("imsa"), gaField("gtwce", 220)], { from: 200, to: 560, reach: isDark() ? 200 : 420, glow: false });
  return [a.is_me ? grTitle(a.pts, b.pts, ga.data.state === "provisional") : "The match", `<p class="gaSub">${esc(v.name)}</p>` + gaVs(a.pts, b.pts, gaName(a), gaName(b)) + gaDuel(a.L, b.L, rxSide) + rxSaid() + gaMatchBack()];
}
/* after the race: my leagues with anybody else in them, two: the pair when it is a match */
function rxFriends() {
  return !gaUid() ? [] : gaMatches("rx", true).filter(([, v]) => v.locked).map(([l, v]) => { const T = rxTable(v); return { l, two: rxPair(T), me: T.findIndex(r => r.is_me && r.pts !== null), n: T.filter(r => r.pts !== null).length }; }).filter(x => x.me >= 0 && x.n > 1);
}
/* before there is a score: who is in it with me */
function rxFacing(lock) {
  if (!gaUid()) return ""; return gaFace(gaMatches("rx", lock).map(([l, v]) => [v.table.filter(r => !r.is_me), l.name]).filter(x => x[0].length).map(([T, n]) => T.length === 1 ? [T[0].name, n, lock ? "" : T[0].has ? "Their garage is ready." : "They have no garage yet."] : [`${T.length} others`, n, lock ? "" : `${T.filter(r => r.has).length} of them ${T.filter(r => r.has).length === 1 ? "has" : "have"} a garage ready.`]));
}
/* one league: before the start only who has a garage, afterwards the match or everybody's place, and any two garages side by side at a tap */
function rxLeague() {
  const v = ga.lv[ga.lid + "rx"], j = ga.data, back = gaHomeLink(); if (!v || v.err) return gaWait(v, back);
  gaArt([gaField("imsa"), gaField("gtwce", 150)], { from: 110, to: 330, glow: false });
  const T = rxTable(v), P = T.filter(r => r.pts !== null), me = P.find(r => r.is_me);
  const say = !v.locked ? (j.lock ? `You see each other's seven once the race starts, ${rxWhen()}.` : "You see each other's seven once you have both run the race.") : !j.order ? "The race is on. Scores come after the finish." : P.length > 1 ? "Tap a name to compare garages." : "";
  const rows = T.map((r, i) => {
    const other = r.is_me ? null : me || P.find(x => x !== r), tap = r.pts !== null && other ? gaTapMeet(other.name, r.name) : "", prov = r.L && j.state === "provisional";
    const sub = !r.has ? "No garage yet" : !v.locked ? "Garage ready" : r.drivers ? (prov ? `${r.L.filter(x => !x.open).length} of 7 placed so far` : "") : "Has not run the race yet";
    return `<${tap ? `button onclick="${tap}"` : "div"} class="gaRow${r.is_me ? " me" : ""}">${me || P.length ? `<i>${r.pts === null ? "" : i + 1}</i>` : ""}<span>${esc(gaName(r))}${sub ? `<small>${sub}</small>` : ""}</span><b>${r.pts === null ? "–" : r.pts}</b></${tap ? "button" : "div"}>`; }).join("");
  return [gaLeagueName(v), (say ? `<p class="gaSub">${esc(say)}</p>` : "") + `<div class="gaList">${rows}</div>${v.locked && j.order ? rxSaid() : ""}` + gaInvite(v) + back];
}
