/* ---- The Rolex 24 garage (docs/garage-design.md, "Rolex 24 garage") ----
   One race, seven drivers for $100, one per car, changed freely until the green flag. It uses the building screen and the leagues of js/garage.js: ga.ev says this
   garage is on screen, not the season's. The field, prices and result are data/rolex-garage.json (tools/garage_rolex.py). The garage is kept on this phone and,
   for someone signed in, in the account (supabase/garage.sql): the server checks it, locks it and hides it from others; the scores are worked out here.
   RX_OPEN shows it to everybody in place of the Podium tab: change it together with event_open in the database. */
const RX_OPEN = false;
/* "Your garage", the one everybody has (ga.sn; the owner, Dec 29 2026: no more "Season garage" on screen): eight drivers for 2027, changed freely until data/garage-2027.json's lock (Mar 1 2027). It is the Rolex garage with other rules, texts and
   server functions (season_*), no race and no leagues yet. SN_OPEN shows it to everybody: change it together with season_open in the database, and not before RX_OPEN */
const SN_OPEN = false;
const RX_COLOR = { GTP: "imsa", LMP2: "wec", "GTD Pro": "gtwce", GTD: "indycar" };   // each class borrows one of the app's matched palettes
const gaTabOn = () => gaOn() || RX_OPEN, snOn = () => gaOn() || SN_OPEN;

/* the file as the garage's screens read it */
function rxData(j) {
  const D = j.drivers.map(([id, n, cls, p, car]) => ({ id, n, s: RX_COLOR[cls], cls, p, car })), mates = {}; D.forEach(d => (mates[d.car] = mates[d.car] || []).push(d));
  D.forEach(d => { const c = j.cars[d.car], w = c && mates[d.car].filter(x => x !== d).slice(0, 2).map(x => grLast(x.n)).join(" and "); d.sub = !c ? "Not racing" : d.cls + (c[0] ? `, No. ${c[0]} ${c[1]}` : w ? ", with " + w : ""); d.find = d.n + (c ? ` ${c[0]} ${c[1]}` : ""); });
  const price = {}; D.forEach(d => { if (d.car >= 0) price[d.car] = d.p; });
  /* the least money that fills this many places, one car each */
  const cheapest = (got, open) => Object.entries(price).filter(([c]) => !got.some(x => x.car === +c)).map(x => x[1]).sort((a, b) => a - b).slice(0, open).reduce((a, b) => a + b, 0);
  return { ...j, drivers: D, by: Object.fromEntries(D.map(d => [d.id, d])), cheapest, names: Object.fromEntries(Object.entries(RX_COLOR).map(([c, s]) => [s, c])) };
}
/* the season's file: a driver without a seat any more gets the car -1, which nobody can pick. matchups: how many of the season's 19 he races in */
function snData(j) {
  const gone = new Set(j.gone), mates = {}; (j.crews || []).forEach(c => c.forEach(id => (mates[id] = mates[id] || []).push(...c.filter(x => x !== id))));
  const D = j.drivers.map(([id, n, s, p, m, L]) => ({ id, n, s, p, sub: `${L.map(x => GR_SERIES[x]).join(" and ")}, ${m} matchups`, ...(mates[id] && { mates: mates[id] }), ...(gone.has(id) ? { car: -1, sub: "No seat for 2027" } : {}) })), inn = D.filter(d => !d.car);
  return { ...j, drivers: D, by: Object.fromEntries(D.map(d => [d.id, d])), cheapest: Math.min(...inn.map(d => d.p)), names: Object.fromEntries(Object.entries(GR_SERIES).filter(([s]) => inn.some(d => d.s === s))) };
}
/* what each driver scored: the place of the car in its class. pos 0: no points. A provisional order can hold only the first places of a class, so there the class is
   as big as its entry list, and open says the place is not published yet */
const rxScores = (ids, j) => ids.map(id => { const d = j.by[id], o = d && j.order && j.order[d.cls], prov = j.state === "provisional", pos = o ? o.indexOf(d.car) + 1 : 0, cars = !o ? 0 : prov ? j.cars.filter(c => c[2] === d.cls).length : o.length; return { id, pos, cars, pts: pos ? grScore(pos, cars) : 0, open: prov && !pos && !!d && d.car >= 0 }; }).sort((a, b) => b.pts - a.pts);
const rxLocked = (s, j, now = Date.now()) => j.lock ? now >= Date.parse(j.lock) : !!s.run;

/* ---- state: {ev: the race, got: [[id, price]], full, run: a replay that was run, was: the saved seven while they are being changed, on: the account it is saved in, late: a change the account does not have yet} ---- */
function rxState() { let s = null; try { s = JSON.parse(localStorage.getItem(ga.sn ? K.season : K.rolex)); } catch (e) {} return s && s.ev === ga.data.id ? s : { ev: ga.data.id, got: [], full: 0 }; }
const rxCall = (what, args, quiet) => gaCall((ga.sn ? "season_" : "event_") + what, { [ga.sn ? "p_season" : "p_event"]: ga.data.id, ...args }, quiet);
function gaMode(ev, sn = false) { if (ga.busy) return; ga.ev = ev;   // never while a save is on its way: it would land in the other garage
  ga.sn = sn; ga.data = ga.sets[sn ? "sn" : ev ? "ev" : "season"] || null; ga.lid = null; ga.synced = false; ga.err = ""; gaGo("home"); }
const rxWhen = () => fmtWhen(new Date(ga.data.lock), gaT(ga.data).tz);
const rxFoot = s => `<div class="gaList gaEnd">${rxAllRow(s)}${gaLeagueRows(gaUid())}</div>`
  + gaMoreRows(gaJoinRow(gaUid()) + gaRow("Pick your podium", "", LIT_CHEV, { tap: "playFrom('home')" }) + (gaOn() ? gaRow("The 2026 replay", "", LIT_CHEV, { tap: "gaMode(false)" }) : "") + (!ga.data.lock && s.full ? gaRow("Start over", "", LIT_CHEV, { tap: "rxAgain()" }) : ""), ga.data.lock ? "" : "Beta: the real 2026 race, with draft prices.");

/* before a screen is drawn: a garage can have lost a driver to a new entry list, or have been left half changed when the race started */
function rxFix() {
  const s = rxState(), lock = rxLocked(s, ga.data); let was = JSON.stringify(s);
  if (lock && !s.full) { s.got = s.was || s.had || []; s.full = s.got.length ? 1 : 0; delete s.was; delete s.had; delete s.lost; }   // seven that were never complete are no garage
  if (!lock) { const kept = [], gone = s.got.filter(([id]) => { const d = gaD(id), out = !d || d.car === -1 || kept.some(x => grShares(d, x)); if (!out) kept.push(d); return out; });   // also the second of two whom a new entry list put in one car
     if (gone.length) { s.had = s.had || s.was || (s.full ? s.got : undefined); s.lost = gone.map(([id]) => gaD(id) ? gaD(id).n : "A driver"); s.twin = gone.every(([id]) => gaD(id) && gaD(id).car !== -1); s.got = s.got.filter(x => !gone.includes(x)); s.full = 0; delete s.was; } }
  if (JSON.stringify(s) !== was) gaSave(s); return s;
}
function rxRender() {
  const me = gaUid(), ask = [me, ga.data.id, rxLocked(rxState(), ga.data)].join(); if (ga.who !== me) { if (ga.who) { ga.leagues = null; ga.lv = {}; } ga.who = me; ga.synced = false; }
  if (me && ga.synced !== ask && Date.now() - (ga.tried || 0) >= (ga.failed === ask ? 3e4 : 0)) { ga.synced = ask; ga.failed = ""; ga.tried = Date.now(); rxSync().then(ok => { if (!ok && ga.synced === ask) { ga.synced = false; ga.failed = ask; } if (!gaUid() || !ga.ev || ga.sn) return; gaLeagues(); if (ga.view === "league" || ga.view === "match") gaPull(); }); }
  const s = rxFix(), lock = rxLocked(s, ga.data); if (Date.now() - ga.at > (lock && !ga.sn && ga.data.state !== "official" ? 3e5 : 216e5)) gaLoad(true);   // the field again after six hours; waiting for the result, after five minutes
  if (!s.full && !lock && (ga.sn || !["home", "friends"].includes(ga.view))) ga.view = "build"; else if (ga.sn) ga.view = "team"; else if (ga.view === "build" || !s.got.length && ["team", "game"].includes(ga.view)) ga.view = "home";
  return { build: gaBuild, home: rxHome, team: rxTeam, game: rxGame, friends: gaFriends, league: ga.lid === "all" ? rxPublic : rxLeague, match: rxMatch }[ga.view](s);
}
/* under the seven while building */
const rxNote = s => (s.lost ? `<p class="gaP">${esc(s.lost.join(" and "))} ${s.twin ? `${s.lost.length > 1 ? "share" : "shares"} a car with another of your drivers` : `${s.lost.length > 1 ? "are" : "is"} ${ga.sn ? "without a seat for 2027" : "no longer in the race"}, or now in the same car as another of your drivers`}. Pick a replacement.</p>` : "")
  + (s.was ? `<p class="gaSmall">Your saved garage still counts until you save the new one.</p>${gaLink("Keep it as it was", "rxKeep()")}` : "");
function rxKeep() { const s = rxState(); s.got = s.was; s.full = 1; delete s.was; if (gaSave(s)) gaGo("team"); }
function rxChange() { const s = rxState(); if (rxLocked(s, ga.data)) return gaRender(); s.was = s.got.slice(); s.full = 0; if (gaSave(s)) gaGo("build"); }
async function rxSave(run) {
  const s = rxState(); if (s.got.length !== gaSize() || ga.busy) return; if (rxLocked(s, ga.data)) { toast(`The ${ga.sn ? "season" : "race"} has started, so garages are locked.`); return gaRender(); }
  const uid = gaUid();
  if (uid) {
    const v = await rxCall("save", { p_drivers: s.got.map(x => x[0]), ...(run ? { p_run: true } : {}) });
    if (v) { s.on = uid; delete s.late; if (v.locked && run) s.run = 1; } else { if (run) return; s.late = 1; }
  } else if (run) s.run = 1; else if (s.on) s.late = 1;   // signed out: the account has another seven
  const to = run ? "game" : ga.lid ? "league" : s.was ? "team" : "home"; s.full = 1; delete s.was; delete s.had; delete s.lost; if (gaSave(s)) gaGo(to); if (ga.lid && !run) gaPull();
}
/* the account and this phone, once per start, again at the lock, and after 30 seconds when there was no answer (false): a change that did not get through goes first, otherwise the account's garage wins */
async function rxSync() {
  const uid = gaUid(), id = ga.data.id; if (!uid) return;
  const v = await rxCall("view", {}, true); if (!v) return false; if (!ga.ev || !ga.data || ga.data.id !== id || gaUid() !== uid) return true;
  ga.data.lock = v.lock; const s = rxState(), other = s.on && s.on !== uid;
  if (!v.drivers && s.on === uid && !s.late) { gaSave({ ev: id, got: [], full: 0 }); if (gaTabOn()) gaRender(); return true; }   // emptied in the account: never put back by a phone
  if (!v.locked && s.full && !other && (s.late || !v.drivers)) { if (s.run) return true; const w = await rxCall("save", { p_drivers: s.got.map(x => x[0]) }, true); if (!ga.data || ga.data.id !== id) return true; const n = rxState(); if (w && JSON.stringify(n.got) === JSON.stringify(s.got)) { n.on = uid; delete n.late; gaSave(n); } }
  else if (v.drivers && (s.full || !s.got.length || v.locked || other)) gaSave({ ev: id, got: v.drivers.map(d => [d, gaD(d) ? gaD(d).p : 0]), full: 1, run: v.locked && !v.lock ? 1 : 0, on: uid });
  else if (other) gaSave({ ev: id, got: [], full: 0 });
  else if (v.drivers && !s.was && !s.lost) { s.was = v.drivers.map(d => [d, gaD(d) ? gaD(d).p : 0]); s.on = uid; gaSave(s); }   // a draft here, a whole garage there: that one counts until this is saved
  if (gaTabOn()) gaRender(); return true;
}
async function rxAgain() {
  if (!confirm("Empty this garage and start over?")) return; const s = rxState();
  if (s.on && s.on === gaUid() && await gaCall("event_reset", { p_event: s.ev }) === undefined) return;
  ga.lv = {}; try { localStorage.removeItem(K.rolex); } catch (e) {} gaGo("build");
}

function rxRows(ids) { return rxScores(ids, ga.data).map(x => { const d = gaD(x.id); return gaRow(d ? d.n : "Not racing", !d ? "" : x.pos ? `${d.cls}, ${x.pos === 1 ? "won" : `${gaNth(x.pos)} of ${x.cars}`}` : x.open ? d.cls + ", place not reported yet" : ga.data.order ? d.cls + ", not classified" : d.sub, ga.data.order && !x.open ? x.pts : "–", { s: d && d.s }); }).join(""); }
const rxSaid = () => ga.data.state === "provisional" ? `<p class="gaSmall">Provisional, from published race reports. Every place is filled in and final once the points sheet is out.</p>` : "";
/* where I stand: my seven's scores, my leagues with anybody else in them, and the one where two garages make it a match */
function rxStand(s) {
  const j = ga.data, lock = rxLocked(s, j), L = rxScores(s.got.map(x => x[0]), j), F = j.order && lock ? rxFriends() : [], top = F.find(x => x.two);
  return { j, lock, L, me: gaSum(L), live: j.state === "provisional", n: L.filter(x => !x.open).length, F, top, b: top && top.two[1], face: rxFaces(lock), late: !top && lock && !!j.order && !!gaUid() && gaMatches("rx", true).some(x => !x[1].locked) };
}
/* the way to Your garage: what this phone has of it */
function snDoor() { let s = null; try { s = JSON.parse(localStorage.getItem(K.season)); } catch (e) {} const n = s ? s.got.length : 0; return gaDoor("Your garage", s && s.full ? "Your eight drivers for 2027" : n ? `${n} of eight drivers picked` : "Pick eight drivers for 2027", "gaMode(true, true)"); }
/* the first screen: Your garage first, then the race (its seven, and its matchup once they are saved) */
function rxHome(s) {
  const { j, lock, me, live, b, F, face, late: old } = rxStand(s), one = face.find(x => x[1].length === 1), late = gaUid() && s.on !== gaUid() || s.late; gaArt([gaTrack(j, "imsa", 60, 66, 255, 170, 4)]);
  if (lock && !s.got.length) return ["Garage", gaTop(262, `<h3>${snOn() ? "Your garage is open" : "The Rolex 24 has started"}</h3><p>Rolex 24 garages are locked.</p>`) + (snOn() ? `<div class="gaDoors">${snDoor()}</div>` : "") + rxFoot(s)];
  const who = one ? `You face ${one[1][0].name}` : face.length ? `You face ${face[0][1].length} others in ${face[0][0].name}` : "You face the average garage", many = !b && F[0];
  const say = !lock ? who : !j.order ? who + ". The race is on" : old ? "Loading your league's scores" : b ? gaTold(me, b.pts, b.name, live) : many ? `You are ${gaNth(many.me + 1)} of ${many.n} in ${many.l.name}` : live ? `${me} points so far` : gaTold(me, j.avg, "The average garage");
  return ["Garage", gaTop(262, `<h3>${!j.lock ? "The Rolex 24, 2026" : !lock ? "Rolex 24 locks " + esc(rxWhen()) : "Rolex 24"}</h3><p>${!lock ? j.lock ? "Change any driver until then." : "This is a replay, so the result is ready when you are." : !j.order ? "Garages are locked. Scores come after the finish." : live ? "The first results are in." : "The race is over."}</p>`)
    + `<div class="gaDoors">${snOn() ? snDoor() : ""}${gaDoor("Rolex 24", lock ? "Seven drivers, locked" : s.was ? "Your changes are not saved yet" : !s.full ? s.got.length ? `${s.got.length} of seven drivers picked` : "Pick seven drivers for this race" : late && gaUid() ? "Your last change is only on this phone" : "Seven drivers, open to changes", "gaGo('team')")}${s.full ? gaDoor("Rolex 24 matchup", say, "gaGo('game')") : ""}</div>` + rxFoot(s)];
}
/* my seven, and changing them */
function rxTeam(s) {
  const j = ga.data, got = gaGot(s).filter(d => d.id), uid = gaUid(), kept = !uid ? ga.sn ? "Kept on this phone. Sign in to play leagues with it." : "Kept on this phone. Sign in to play friends and to be in the public table." : s.on === uid && !s.late ? "Saved in your account." : ""; gaLit(got.map(d => ({ race: d })));
  return [ga.sn ? "Your garage" : "Rolex 24", `<div class="gaList">${got.map(d => gaRow(d.n, d.sub, "$" + d.p, { s: d.s })).join("")}</div>` + (rxLocked(s, j) ? `<p class="gaSmall">${ga.sn ? "The season has started, so garages are locked." : j.lock ? "Garages locked when the race started, so these seven are final." : "You have run this race, so these seven are final."}${uid && !kept ? ` They did not reach your account in time, so they do not count in leagues${ga.sn ? "" : " or the public table"}.` : ""}</p>`
    : (kept ? "" : `<p class="gaP">Your last change is only on this phone.</p>` + gaBtn("Save it to your account", "rxSave()")) + gaBtn("Change drivers", "rxChange()") + `<p class="gaSmall">${[ga.sn ? "Open to changes until March 1, when matchups and leagues start." : j.lock && `Open until ${esc(rxWhen())}.`, kept].filter(Boolean).join(" ")}</p>`)];
}
/* my matchup: who I face, then the score */
function rxGame(s) {
  const { j, lock, L, me, live, n, F, top, b, face, late } = rxStand(s), ids = s.got.map(x => x[0]);
  if (!lock || !j.order) {
    const [l, T] = face.find(x => x[1].length === 1) || [], rest = face.filter(x => x[0] !== l); gaArt([gaTrack(j, "imsa", 60, 66, 255, 170, 4)]);
    return ["Matchup", gaTop(262, (l ? gaTo(l.id, l.name) : "") + gaAgainst(l ? T[0].name : rest.length ? `${rest[0][1].length} others` : "The average garage"))
      + (lock ? `<p class="gaP">Your seven are racing. Scores come after the finish.</p>` : j.lock ? `<p class="gaP">${l ? T[0].has ? "Their garage is ready. " : "They have not picked their seven yet. " : ""}Scores come once garages have locked and the race is over.${face.length ? " You see each other's seven at the lock." : ""}</p>` : gaBtn("Run the race", "rxSave(true)"))
      + (lock ? `<div class="gaList">${rxRows(ids)}</div>` : "") + (rest.length ? `<div class="gaList gaEnd">${rest.map(([l, T]) => gaRow(l.name, lock ? `You and ${T.length} others` : `${T.filter(r => r.has).length} of ${T.length} others ready`, LIT_CHEV, { tap: `gaOpen('${l.id}')` })).join("")}</div>` : "")];
  }
  const said = Object.fromEntries(F.filter(x => x !== top).map(x => [x.l.id, x.two ? `You ${x.two[0].pts}, ${x.two[1].name} ${x.two[1].pts}` : `You are ${gaNth(x.me + 1)} of ${x.n}`])); if (top) said[top.l.id] = null;
  gaArt([gaTrack(j, "imsa", 110, 66, 155, 98)], { from: 190, to: 390 });
  if (late) return ["Your score", gaTop(176, `<div class="gaScore"><b>${me}</b><span>Loading your league's scores</span></div>`) + `<div class="gaList">${rxRows(ids)}</div>` + gaOthers(gaUid(), said)];
  return [b || !live ? grTitle(me, b ? b.pts : j.avg, live) : "Your score so far", gaTop(176, b ? gaTo(top.l.id, top.l.name) + gaVs(me, b.pts, "You", b.name) : live ? `<div class="gaScore"><b>${me}</b><span>${n === GR.evSize ? "with all seven placed" : `with ${GA_N[n]} of your seven placed`}</span></div>` : gaVs(me, j.avg, "You", "The average garage"))
    + (b ? gaDuel(L, b.L, rxSide) : `<div class="gaList">${rxRows(ids)}</div>`) + rxSaid() + gaOthers(gaUid(), said)];
}

/* ---- friends: who is in the race with a garage, best first. pts is null until there is a score ---- */
function rxTable(v) {
  const j = ga.data; return v.table.map(r => ({ ...r, L: r.drivers && v.locked && j.order ? rxScores(r.drivers, j).slice(0, v.id === "all" ? GR.starts : GR.evSize) : null })).map(r => ({ ...r, pts: r.L ? gaSum(r.L) : null })).sort((a, b) => (b.pts === null ? -1 : b.pts) - (a.pts === null ? -1 : a.pts));
}
const rxPlace = (T, r) => T.filter(x => x.pts > r.pts).length + 1;   // level points share a place
/* two garages make a match; with more, one race ranks everybody */
const rxPair = T => { const P = T.filter(r => r.pts !== null), me = P.find(r => r.is_me); return P.length === 2 && me ? [me, P.find(r => !r.is_me)] : null; };
const rxSide = x => { const d = gaD(x.id); return `<span>${esc(d ? grLast(d.n) : "Not racing")}<small>${d ? esc(d.cls) + (x.open ? "" : x.pos ? x.pos === 1 ? ", won" : ", " + gaNth(x.pos) : ", no result") : ""}</small></span>`; };
function rxMatch() {
  const v = ga.lv[ga.lid + "rx"]; if (!v || v.err) return gaWait(v);
  const T = rxTable(v), [a, b] = ga.vs.map(n => T.find(r => r.name === n)); if (!a || !b || a.pts === null || b.pts === null) return gaWait({ err: "This match has no score yet." });
  gaArt([gaField("imsa"), gaField("gtwce", 220)], { from: 200, to: 560, reach: isDark() ? 200 : 420, glow: false });
  return [a.is_me ? grTitle(a.pts, b.pts, ga.data.state === "provisional") : "The match", `<p class="gaSub">${esc(v.name)}</p>` + gaVs(a.pts, b.pts, gaName(a), gaName(b)) + gaDuel(a.L, b.L, rxSide) + rxSaid()
    + (b.user_id ? `<div class="gaList gaEnd">${gaRow(`${b.name}'s passport`, "", LIT_CHEV, { tap: `openPassportOf('${b.user_id}','')` })}</div>` : "")];
}
/* after the race: my leagues with anybody else in them, two: the pair when it is a match */
function rxFriends() {
  return !gaUid() ? [] : gaMatches("rx", true).filter(([, v]) => v.locked).map(([l, v]) => { const T = rxTable(v); const mine = T.find(r => r.is_me && r.pts !== null); return { l, two: rxPair(T), me: mine ? rxPlace(T, mine) - 1 : -1, n: T.filter(r => r.pts !== null).length }; }).filter(x => x.me >= 0 && x.n > 1);
}
/* the others in each of my leagues: [league, [the others]] */
const rxFaces = lock => !gaUid() ? [] : gaMatches("rx", lock).map(([l, v]) => [l, v.table.filter(r => !r.is_me)]).filter(x => x[1].length);
/* one league: before the start only who has a garage, afterwards the match or everybody's place, and any two garages side by side at a tap */
function rxLeague() {
  const v = ga.lv[ga.lid + "rx"], j = ga.data; if (!v || v.err) return gaWait(v);
  gaArt([gaField("imsa"), gaField("gtwce", 150)], { from: 110, to: 330, glow: false });
  const T = rxTable(v), P = T.filter(r => r.pts !== null), me = P.find(r => r.is_me);
  const say = !v.locked ? (j.lock ? `You see each other's seven once the race starts, ${rxWhen()}.` : "You see each other's seven once you have both run the race.") : !j.order ? "The race is on. Scores come after the finish." : P.length > 1 ? "Tap a name to compare garages." : "";
  const rows = T.map(r => {
    const other = r.is_me ? null : me || P.find(x => x !== r), tap = r.pts !== null && other ? gaTapMeet(other.name, r.name) : "", prov = r.L && j.state === "provisional";
    const sub = !r.has ? "No drivers picked yet" : !v.locked ? "Garage ready" : r.drivers ? (prov ? `${r.L.filter(x => !x.open).length} of 7 placed so far` : "") : "Has not run the race yet";
    return `<${tap ? `button onclick="${tap}"` : "div"} class="gaRow${r.is_me ? " me" : ""}">${me || P.length ? `<i>${r.pts === null ? "" : rxPlace(T, r)}</i>` : ""}<span>${esc(gaName(r))}${sub ? `<small>${sub}</small>` : ""}</span><b>${r.pts === null ? "–" : r.pts}</b></${tap ? "button" : "div"}>`; }).join("");
  return [gaLeagueName(v), (say ? `<p class="gaSub">${esc(say)}</p>` : "") + `<div class="gaList">${rows}</div>${v.locked && j.order ? rxSaid() : ""}` + gaInvite(v)];
}
/* ---- the public table: everybody with a public account, by the best five of their seven. The server ranks it (event_public); here it is one more league, "all",
   so a match in it opens like any other. There is nothing to see before the first results ---- */
function rxAllRow(s) {
  const j = ga.data; if (!gaUid() || !j.order || !rxLocked(s, j)) return "";
  const q = "?all" + j.state; if (!ga.lv[q]) { ga.lv[q] = 1; gaPull("all", "rx"); }
  const v = ga.lv.allrx, me = v && !v.err && v.table.find(r => r.is_me); return gaRow("Everyone", me ? `You are ${gaNth(me.rank)} of ${v.n}` : "The public table", LIT_CHEV, { tap: "gaOpen('all')" });
}
/* the rows on screen: the 20 places either side of mine, or the first 40 (ga.top, or I am not in it); "Show more" goes on downwards */
function rxAround(T, top, more) { const i = T.findIndex(r => r.is_me); return top || i < 0 ? [0, Math.min(more, 100, T.length)] : [Math.max(0, i - 20), Math.min(T.length, Math.max(40, i + 21) + more - 40)]; }
function rxTop(on) { ga.top = on; ga.mid = !on; ga.more = 40; scrollTo(0, 0); document.getElementById("play").scrollTop = 0; gaRender(); }
/* the table opens with my own row in the middle of the screen; near the top it simply starts at the top. Once per opening: a later refresh moves nothing */
function rxMid() { const me = document.querySelector("#playBody .gaAll.me"); if (me) { ga.mid = false; me.scrollIntoView({ block: "center" }); } }
function rxPublic() {
  const v = ga.lv.allrx, j = ga.data; if (!v || v.err) return gaWait(v);
  gaArt([gaField("imsa"), gaField("gtwce", 150)], { from: 110, to: 330, glow: false });
  const T = v.table, me = T.find(r => r.is_me), hid = acct.profile.show_global === false, [from, to] = rxAround(T, ga.top, ga.more), end = ga.top || !me ? Math.min(100, T.length) : T.length;
  const rows = T.slice(from, to).map(r => {
    const other = r.is_me ? null : me || T.find(x => x !== r), tap = other ? gaTapMeet(other.name, r.name) : "";
    return `<${tap ? `button onclick="${tap}"` : "div"} class="gaRow gaAll${r.is_me ? " me" : ""}"><i>${r.rank}</i>${avatarHtml(r.is_me ? "me" : r.user_id, r.name, 32)}<span>${esc(gaName(r))}</span><b aria-label="${r.pts} points">${r.pts}</b></${tap ? "button" : "div"}>`; }).join("");
  return ["Everyone", `<p class="gaSub">${!T.length ? j.order && !v.n ? "The table is being worked out. Look again in a few minutes." : "No garages here yet." : `${me ? `You are ${gaNth(me.rank)} of ${v.n}. ` : ""}The best five of your seven count.`}</p>`
    + (hid ? `<p class="gaP">Your account is for friends only, so nobody else sees you here.</p>${gaLink("Change that in your account", "openAccount()")}` : "")
    + (from ? gaLink("See the top", "rxTop(true)") : ga.top && me ? gaLink("Go to my place", "rxTop(false)") : "")
    + `<div class="gaList">${rows}</div>` + (to < end ? gaLink("Show more", "gaMore()") : v.n > to ? `<p class="gaSmall">${ga.top || !me ? "The first 100" : "The places around yours"}, of ${v.n.toLocaleString("en-US")}.</p>` : "") + rxSaid()];
}
/* ---- the Leaders tab once the garage is there: the public table in short, and where I stand in each of my leagues. A tap goes on in the Garage tab ---- */
let rxScope = "all";
function rxBoardTab(v) { rxScope = v; rxBoard(); }
/* to the Garage tab: a league, two garages side by side, or its first screen */
function rxFrom(id, a, b) { if (!id) return gaNav(); if (!ga.ev || ga.sn) gaMode(true); ga.podium = false; homeTab("play"); gaOpen(id); if (b) gaMeet(a, b); }
function rxBoard() {
  if (!gaTabOn() || typeof acctOn !== "function" || !acctOn("board") || !gaUid()) return;
  const el = document.getElementById("board"), bar = document.getElementById("homeTabs"), j = ga.sets.ev, seg = `<div class="gmTabs lbTabs">${[["all", "Everyone"], ["leagues", "Leagues"]].map(([v, l]) => `<button class="gmTab${v === rxScope ? " on" : ""}" aria-pressed="${v === rxScope}" onclick="rxBoardTab('${v}')">${l}</button>`).join("")}</div>`;
  const put = html => { lbBox().innerHTML = acctWrap(seg + html); };
  if (!j || ga.data !== j) { litPage(el, bar, "imsa", { from: 90, to: 420 }); return put(`<p class="plRules">${esc(ga.err || "Loading…")}</p>`); }
  const s = rxState(), lock = rxLocked(s, j), open = lock && j.order; rxAllRow(s); const v = ga.lv.allrx, T = v && !v.err ? v.table : [], me = T.find(r => r.is_me), nth = me && gaNth(me.rank), t = gaT(j);
  litPage(el, bar, "imsa", { lines: [me ? litFit(t, 205, 138, 145, 96) : litFit(t, 60, 138, 255, 140)], from: 220, to: 480, text: me ? `<text x="20" y="200" font-size="${nth.length > 5 ? 52 : 70}" class="artNum">${nth}</text><text x="22" y="226" font-size="16">of ${v.n.toLocaleString("en-US")}, ${me.pts} points</text>` : "" });
  const room = `<div style="${litTop(me ? 248 : 300, 126)}"></div>`, name = `<p class="plRules">${j.lock ? "Rolex 24" : "The Rolex 24, 2026"}${open ? j.state === "provisional" ? ", provisional scores" : ", final scores" : ""}</p>`;
  if (rxScope === "leagues") {
    const F = Object.fromEntries(open ? rxFriends().map(x => [x.l.id, `You are ${gaNth(x.me + 1)} of ${x.n}`]) : []), L = ga.leagues;
    return put(room + name + (!L ? `<p class="plRules">${esc(ga.lerr || "Loading…")}</p>` : L.length ? `<div class="litBox">${L.map(l => `<button class="litRow" onclick="rxFrom('${l.id}')"><span><span class="lbN">${esc(l.name)}</span><small>${F[l.id] || `${l.members} member${l.members === 1 ? "" : "s"}`}</small></span>${LIT_CHEV}</button>`).join("")}</div>` : `<p class="plRules">Start a league and send your friends the invite. The highest score wins it.</p>`)
      + acctBtn("Start or join a league", "rxFrom();gaGo('friends')", L && L.length ? "quiet" : ""));
  }
  if (!open) return put(room + `<h3 class="acH">${lock ? "The race is on" : "The table opens with the race"}</h3><p class="plRules">${lock ? "Garages are locked. The first scores come after the finish." : j.lock ? `Rolex 24 garages lock ${esc(rxWhen())}. After the finish you see here where yours stands.` : "Run the race in your garage first."}</p>` + acctBtn(s.full ? "See your seven" : "Pick your seven", s.full ? "rxFrom();gaGo('team')" : "rxFrom();gaGo('build')"));
  if (!v || v.err) return put(room + name + `<p class="plRules">${esc(v && v.err || "Loading…")}</p>`);
  const row = r => { const other = r.is_me ? null : me || T.find(x => x !== r); return `<button class="lbRow${r.is_me ? " me" : ""}" onclick="${r.is_me ? "rxFrom();gaGo('game')" : other ? esc(`rxFrom("all",${JSON.stringify(other.name)},${JSON.stringify(r.name)})`) : "rxFrom('all')"}"><span class="lbRank">${r.rank}</span>${avatarHtml(r.is_me ? "me" : r.user_id, r.name, 32)}<span class="lbName"><span class="lbN">${esc(r.name)}${r.is_me ? " (you)" : ""}</span></span><b>${r.pts}</b></button>`; };
  const top = T.slice(0, 10); put(room + name + (T.length ? `<div class="lbList">${top.map(row).join("")}${me && !top.includes(me) ? `<div class="lbGap">· · ·</div>${row(me)}` : ""}</div>${v.n > 10 ? `<button class="lbMore" onclick="rxFrom('all')">See the whole table</button>` : ""}` : `<p class="plRules">${v.n ? "No garages here yet." : "The table is being worked out. Look again in a few minutes."}</p>`) + `<p class="plRules fine">The best five of your seven count. Tap a name to compare garages.</p>`);
}
/* the Account page's line for it, from what this phone has saved */
function rxSay() {
  const n = k => { let s = null; try { s = JSON.parse(localStorage.getItem(k)); } catch (e) {} return s && s.full ? 2 : s && s.got.length ? 1 : 0; }, r = n(K.rolex), y = snOn() ? n(K.season) : 0;
  return r === 2 && y === 2 ? "Your eight for 2027, and seven for the Rolex 24" : r === 2 ? "Your seven for the Rolex 24" : y === 2 ? "Your eight drivers for 2027" : r || y ? "Not finished yet" : "Pick your drivers and play your friends";
}
