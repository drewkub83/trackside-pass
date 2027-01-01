// The garage's rules (js/garage.js, docs/garage-design.md), its replay data and its switch. node tools/test_garage.mjs
import fs from "node:fs"; import vm from "node:vm"; import assert from "node:assert";
const read = f => fs.readFileSync(new URL("../" + f, import.meta.url), "utf8"), src = read("js/garage.js"), c = vm.createContext({}), cut = src.indexOf("/* ---- state ---- */"); assert.ok(cut > 0);
vm.runInContext(src.slice(0, cut) + ";Object.assign(globalThis,{GR,GR_SERIES,grWhyNot,grSpent,grScore,grPlace,grStartsOk,grScores,grLast,grFrom,grFind,grTitle})", c);
const D = (id, s, p) => ({ id, s, p }), g = [D("a", "f1", 30), D("b", "f1", 20), D("c", "imsa", 10), D("d", "imsa", 10), D("e", "wec", 10)];

// building: 80 spent, 20 left, three places open, the cheapest driver costs 4
assert.equal(c.grWhyNot(D("x", "nascar", 12), g, 20, 4), ""); assert.match(c.grWhyNot(D("x", "nascar", 13), g, 20, 4), /too little/); assert.equal(c.grWhyNot(D("x", "nascar", 21), g, 20, 4), "$1 over your budget");
assert.match(c.grWhyNot(D("x", "f1", 4), g, 20, 4), /two from Formula 1/); assert.equal(c.grWhyNot(D("a", "f1", 4), g, 20, 4), "In your garage");
const seven = [...g, D("f", "wec", 4), D("i", "indycar", 4)], eight = [...seven, D("h", "motogp", 12)];
assert.equal(c.grWhyNot(D("x", "nascar", 12), seven, 12, 4), ""); assert.match(c.grWhyNot(D("x", "nascar", 4), eight, 0, 4), /full/); assert.equal(c.grSpent(eight), 100);

// the search: accents, capitals and word order do not matter; a space alone finds everybody
assert.deepEqual([["frederic", "Frédéric Makowiecki"], ["Pérez", "Sergio Perez"], ["linde kel", "Kelvin van der Linde"], ["magnussen", "Dennis Olsen"], [" ", "Max Hesse"]].map(x => c.grFind(...x)), [true, true, true, false, true]);

// scoring: the share of the class beaten
assert.deepEqual([[1, 20], [20, 20], [2, 22], [3, 17], [15, 40]].map(x => c.grScore(...x)), [100, 0, 95, 88, 64]); assert.equal(c.grScore(1, 1), 0);

// starters: five at most, own drivers, in a race they are in, and only from a full garage
const R = [{ id: "r1", d: "2026-10-02", cars: 10, r: [[1, ["a", "z"]], [2, ["c"]], [3, ["b"]], [4, ["e"]], [5, ["f"]], [6, ["g"]]] }, { id: "r0", d: "2026-10-01", cars: 10, r: [[4, ["a"]]] }], ok = (s, got = eight) => c.grStartsOk(s, got, R);
assert.ok(ok({ a: "r1", c: "r1" })); assert.ok(!ok({})); assert.ok(!ok({ a: "r1" }, seven)); assert.ok(!ok({ z: "r1" })); assert.ok(!ok({ c: "r0" })); assert.ok(!ok({ a: "nope" })); assert.ok(ok({ a: "r1", b: "r1", c: "r1", e: "r1", f: "r1" })); assert.ok(!ok({ a: "r1", b: "r1", c: "r1", e: "r1", f: "r1", g: "r1" }));
for (const f of ["garage", "schema"]) assert.ok(fs.readFileSync(new URL(`../supabase/${f}.sql`, import.meta.url), "utf8").includes(`n not between 1 and ${c.GR.starts} then`), "the server allows as many starters as the app");
assert.ok(read("supabase/garage.sql").includes(`p_season) <> ${c.GR.size} then`) && read("supabase/garage.sql").includes(`p_drivers) is distinct from ${c.GR.evSize} then`), "a garage has as many places on the server as in the app");
assert.ok(read("supabase/garage.sql").includes("order by points desc, won * 2 + drawn desc"), "season points decide a league");
// the server scores like the app (_gr_score: the result notification and the public table), and schema.sql holds the same garage and league blocks
for (const f of ["garage", "leagues"]) assert.ok(read("supabase/schema.sql").includes(read(`supabase/${f}.sql`).trim()), `schema.sql has another copy of ${f}.sql`);
assert.ok(read("supabase/garage.sql").includes("floor(100.0 * (cars - pos) / greatest(cars - 1, 1) + .5)") && src.includes("Math.floor(100 * (cars - pos) / (cars - 1) + .5)"), "the score rule differs between the app and the server");
assert.deepEqual(Array.from(c.grScores({ c: "r1", a: "r0" }, R), x => x.id + x.pts), ["a67", "c89"]);
assert.deepEqual(["Dries Vanthoor", "Kelvin van der Linde", "António Félix da Costa", "Ricky Stenhouse Jr.", "Paul di Resta"].map(c.grLast), ["Vanthoor", "van der Linde", "da Costa", "Stenhouse", "di Resta"]);

// the title of a match
assert.deepEqual([[3, 1], [1, 3], [4, 4], [3, 1, true], [1, 3, true], [0, 0, true]].map(x => c.grTitle(...x)), ["You won", "You lost", "A draw", "You lead", "You trail", "Level so far"]);

// the garage kept in the account: the matchup just run stays on screen, another phone or account starts at the open one, never past the last
const F = (run, old) => c.grFrom({ got: [["a", 30]], swaps: 2, starts: { 0: { a: "r1" } }, run }, "me", old, 3), M = (run, old) => F(run, old).m;
assert.deepEqual([M([], {}), M([0], { on: "me", m: 0 }), M([0], { on: "me", m: 1 }), M([0], {}), M([0, 1], { on: "me", m: 0 }), M([0], { on: "you", m: 0 }), M([0, 1, 2, 3], {})], [0, 0, 1, 1, 2, 1, 3]);
assert.equal(JSON.stringify(F([0], {})), JSON.stringify({ got: [["a", 30]], full: 1, swaps: 2, m: 1, starts: { 0: { a: "r1" } }, shown: { 0: 1 }, on: "me" }));

// the replay data: tracks the app has, one place per driver per race, fair prices
const j = JSON.parse(read("data/garage-beta.json")); assert.equal(j.matchups.length, 4); assert.equal(new Set(j.drivers.map(d => d[0])).size, j.drivers.length);
for (const d of j.drivers) assert.ok(c.GR_SERIES[d[2]] && d[3] >= 4 && d[3] <= 30, d[1]);
for (const r of j.races) {
  const who = r.r.flatMap(x => x[1]); assert.ok(fs.existsSync(new URL(`../data/${r.t}.js`, import.meta.url)), r.t); assert.ok(r.cars >= 8, r.id); assert.equal(new Set(who).size, who.length, r.id);
  assert.ok(r.r.every(([p]) => p >= 1 && p <= r.cars) && who.every(i => j.drivers[i]), r.id);
}
assert.ok(j.matchups.every(m => j.races.filter(r => r.d >= m.from && r.d <= m.to).length >= 6));

// hidden: both switches are needed, and either one alone shows nothing
const on = (dev, beta) => { const x = vm.createContext({ isDev: () => dev, localStorage: { getItem: () => beta }, K: { garageBeta: "k" } }); return vm.runInContext(src.match(/const gaOn = .*/)[0] + ";gaOn()", x); };
assert.deepEqual([on(true, "1"), on(true, null), on(false, "1"), on(false, null)], [true, false, false, false]);

// the Rolex 24 garage (js/rolex.js): its file, one driver per car, money for the other places, scores, the lock
const rx = read("js/rolex.js"), rj = JSON.parse(read("data/rolex-garage.json")), x = vm.createContext({ gaOn: () => false });
vm.runInContext(src.slice(0, cut) + rx.slice(0, rx.indexOf("/* ---- state:")) + ";Object.assign(globalThis,{rxData,rxScores,rxLocked,grWhyNot,gaTabOn,RX_OPEN})", x);
const rd = x.rxData(rj), inn = rd.drivers.filter(d => d.car >= 0), crew = {}; inn.forEach(d => (crew[d.car] = crew[d.car] || []).push(d));
assert.equal(new Set(rd.drivers.map(d => d.id)).size, rd.drivers.length); assert.equal(Object.keys(crew).length, rj.cars.length); assert.equal(x.gaTabOn(), x.RX_OPEN);
for (const [i, c] of Object.entries(crew)) assert.ok(c.every(d => d.p === c[0].p && d.p >= 4 && d.p <= 30 && d.cls === rj.cars[i][2]), "a crew shares one price and one class");
if (rj.order) assert.deepEqual(Object.values(rj.order).flat().sort((a, b) => a - b), rj.cars.map((_, i) => i)); if (rj.id === "rolex-2027") assert.ok(rj.lock);
const T = x.rxData({ cars: [["1", "One", "GTP"], ["2", "Two", "GTP"], ["", "", "GTD"], ...Array.from({ length: 6 }, (_, i) => ["9" + i, "T", "GTD"])], order: { GTP: [1, 0], GTD: [2] },
  drivers: [["a", "Al Ab", "GTP", 40, 0], ["b", "Bo Bb", "GTP", 40, 0], ["c", "Cy Cc", "GTP", 50, 1], ["z", "Zed Out", "GTD", 9, -1], ["d", "Di Dd", "GTD", 4, 2], ...Array.from({ length: 6 }, (_, i) => ["e" + i, "E " + i, "GTD", 5 + i, 3 + i])] }), t = id => T.by[id];
assert.equal(x.grWhyNot(t("b"), [t("a")], 60, T.cheapest), "Shares a car with Ab"); assert.equal(x.grWhyNot(t("z"), [], 100, T.cheapest), "Not racing");
assert.equal(T.cheapest([], 3), 4 + 5 + 6); assert.equal(T.cheapest([t("d")], 2), 5 + 6);
assert.equal(x.grWhyNot(t("c"), [t("a")], 80, T.cheapest), ""); assert.match(x.grWhyNot(t("c"), [t("a")], 79, T.cheapest), /too little/);   // 50, then five places for 4+5+6+7+8
assert.deepEqual(Array.from(x.rxScores(["a", "c", "z", "gone", "e0"], T), s => s.id + s.pos + "/" + s.pts), ["c1/100", "a2/0", "z0/0", "gone0/0", "e00/0"]);
assert.match(t("a").sub, /GTP, No\. 1 One/); assert.equal(t("z").sub, "Not racing");
T.state = "provisional"; T.order = { GTP: [1], GTD: [] }; assert.deepEqual(Array.from(x.rxScores(["a", "c", "z", "d"], T), s => [s.id, s.pos, s.cars, s.pts, s.open]).map(String), ["c,1,2,100,false", "a,0,2,0,true", "z,0,7,0,false", "d,0,7,0,true"]);   // only the first places are known
const at = "2027-01-30T18:40:00Z", ms = Date.parse(at); assert.deepEqual([x.rxLocked({}, { lock: at }, ms - 1), x.rxLocked({}, { lock: at }, ms), x.rxLocked({ run: 1 }, { lock: null }), x.rxLocked({}, { lock: null })], [false, true, true, false]);
// a match: mine first and on the left, scores hidden until both have run, the average garage when nobody is left; a league of two is a match, a larger one a ranking
const bit = (t, from, to) => { const i = t.indexOf(from), k = t.indexOf(to, i); assert.ok(i > 0 && k > i, from); return t.slice(i, k); };
const y = vm.createContext({ R, S: { shown: { 0: 1 }, starts: { 0: { c: "r1" } } } }); vm.runInContext(src.slice(0, cut) + `;const gaRaces = () => R, gaAvg = () => 50, gaSum = L => L.reduce((a, x) => a + x.pts, 0);` + bit(src, "const gaName =", "const gaLeagueName") + bit(src, "function gaGames", "const gaWaits") + bit(rx, "const rxPair =", "const rxSide") + ";Object.assign(globalThis,{gaGames,rxPair})", y);
const me = { name: "Me", is_me: true, run: true }, kim = { name: "Kim", run: true, starts: { b: "r1" } }, lee = { name: "Lee", run: false, starts: null }, V = { table: [me, kim, lee] }, G = (games, sh = y.S) => JSON.parse(JSON.stringify(y.gaGames({ ...V, games }, 0, sh))).map(g => [g.A, g.a, g.B, g.b, g.mine]);
assert.deepEqual(G([{ a: lee, b: null }, { a: kim, b: me }]), [["You", 89, "Kim", 78, true], ["Lee", null, "The average garage", 50, false]]); assert.deepEqual(G([{ a: me, b: lee }]), [["You", 89, "Lee", null, true]]);
assert.deepEqual(G([{ a: me, b: kim }], { shown: {}, starts: {} }), [["You", null, "Kim", null, true]]); assert.deepEqual(JSON.parse(JSON.stringify(y.gaGames({ ...V, opp: kim }, 0, y.S))).map(g => [g.a, g.b]), [[89, 78]]);   // a server that sends only my opponent
const rank = (...L) => L.map(([name, pts]) => ({ name, pts, is_me: name === "Me" })), two = L => { const p = y.rxPair(L); return p && Array.from(p, r => r.name).join(); };
assert.deepEqual([two(rank(["Kim", 9], ["Me", 5], ["Lee", null])), two(rank(["Kim", 9], ["Me", 5], ["Lee", 1])), two(rank(["Kim", 9], ["Lee", 5])), two(rank(["Me", 5]))], ["Me,Kim", null, null, null]);
// the public table: the best five of seven, as event_public() scored these garages on the real 2026 field
if (rj.id === "rolex-2026") for (const [pts, ids] of [[374, "connor-de-phillippi ferdinand-habsburg dillon-machavern ayhancan-guven indy-dontje charlie-eastwood kevin-estre"], [339, "alexander-sims antonio-fuoco kaylen-frederick ben-keating dudu-barrichello ayhancan-guven charles-milesi"], [192, "charlie-eastwood john-farano adam-adelson alessio-rovera kaylen-frederick brendan-iribe dillon-machavern"]])
  assert.equal(x.rxScores(ids.split(" "), rd).slice(0, 5).reduce((a, s) => a + s.pts, 0), pts);
{ const P = [["Kim", 1, 300], ["Me", 2, 200], ["<b>", 3, 100]].map(([name, rank, pts]) => ({ name, rank, pts, is_me: name === "Me", user_id: "id" + rank, drivers: [] })), page = (table, n, show = true, o = {}) => { const g = { lid: "all", more: 40, ...o, lv: { allrx: { id: "all", n, table } }, data: { state: "official" } };
    return vm.runInNewContext(src.slice(src.indexOf("const gaNth"), src.indexOf("const gaSum")) + bit(src, "const gaTapMeet", "/*") + bit(src, "const gaName =", "const gaLeagueName") + bit(rx, "const rxSaid", "/*") + rx.slice(rx.indexOf("function rxAround")) + ";rxPublic()[1]", { ga: g, acct: { profile: { show_global: show } }, esc: s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"), avatarHtml: () => "", gaArt() {}, gaField() {}, gaLink: t => t }); };
  const h = page(P, 3); assert.match(h, /You are 2nd of 3\. /); assert.ok(h.includes('gaMeet(&quot;Me&quot;,&quot;Kim&quot;)') && !h.includes("<b>\"") && h.includes("&lt;b>")); assert.equal(h.match(/<button/g).length, 2);
  assert.match(page(P, 3, false), /friends only/); assert.match(page([], 0), /No garages here yet/); 
  // 480 players and I am 205th: the server sends 1 to 100 and 165 to 245. It opens on 185 to 225, never across the gap
  const big = [...Array(100).keys(), ...Array.from({ length: 81 }, (_, i) => 164 + i)].map(i => ({ name: "p" + i, rank: i + 1, pts: 500 - i, is_me: i === 204, user_id: "u" + i, drivers: [] })), ranks = t => [...t.matchAll(/<i>(\d+)<\/i>/g)].map(m => +m[1]), span = t => { const r = ranks(t); return [r[0], r.at(-1), r.length].join(); };
  const h2 = page(big, 480); assert.equal(span(h2), "185,225,41"); assert.match(h2, /You are 205th of 480\..*See the top.*Show more/s);
  assert.equal(span(page(big, 480, true, { more: 100 })), "185,245,61"); assert.match(page(big, 480, true, { more: 100 }), /The places around yours, of 480\./);
  assert.equal(span(page(big, 480, true, { top: true })), "1,40,40"); assert.match(page(big, 480, true, { top: true }), /Go to my place/); assert.equal(span(page(big, 480, true, { top: true, more: 160 })), "1,100,100");
  assert.equal(span(page(big.slice(0, 100), 480)), "1,40,40", "not in it: the top"); assert.equal(span(page(big.slice(0, 100).map((r, i) => ({ ...r, is_me: i === 4 })), 100)), "1,40,40"); }
// the season garage (ga.sn): its file, then a garage from the first pick to the lock against a stand-in server
const sj = JSON.parse(read("data/garage-2027.json")), kv = {}, calls = [], K = { rolex: "rolex", season: "season", garage: "garage" }; let srv = { lock: sj.lock, locked: false, drivers: null };
const w = vm.createContext({ K, console, setTimeout, clearTimeout, localStorage: { getItem: k => kv[k] || null, setItem: (k, v) => { kv[k] = v; }, removeItem: k => { delete kv[k]; } }, isDev: () => true, toast: m => calls.push(m), scrollTo() {}, document: { getElementById: () => ({}), querySelector: () => null },
  sbSession: () => ({ uid: "me" }), acct: { profile: {} }, sbRpc: async (f, a) => { calls.push([f, a.p_season || a.p_event].join()); if (f === "season_save") srv = { ...srv, drivers: Array.from(a.p_drivers) }; return JSON.parse(JSON.stringify(f.startsWith("season") ? srv : { lock: null, locked: false, drivers: null })); } });
vm.runInContext(rx + src.slice(0, src.lastIndexOf("gaTab();")) + ";gaRender = () => {}; Object.assign(globalThis, { ga, gaMode, gaState, gaAdd, gaStart, gaSize, gaMoney, rxChange, rxKeep, rxFix, rxSync, rxRender, rxData, snData, SN_OPEN, RX_OPEN })", w);
assert.ok(!w.SN_OPEN || w.RX_OPEN, "the season garage opens with or after the Rolex 24 garage");
const sd = w.snData(sj); assert.equal(sj.id, "2027"); assert.ok(sd.drivers.every(d => c.GR_SERIES[d.s] && d.p >= 4 && d.p <= 30 && !/undefined/.test(d.sub))); assert.ok(!("gtwce" in sd.names) || sd.drivers.some(d => d.s === "gtwce"));
kv.rolex = JSON.stringify({ ev: "r", got: [["x", 9]], full: 1 }); w.ga.sets.sn = sd; w.ga.sets.ev = { id: "r" }; assert.equal(w.gaMoney(), 100, "the Rolex 24 garage"); w.gaMode(true, true); assert.equal(w.gaSize(), 8); assert.equal(w.gaMoney(), 120);
for (const m of [120, 100]) assert.ok(read("supabase/garage.sql").includes(`> ${m} then raise exception 'That is over your $${m}'`), "the budget differs between the app and the server");
const eight27 = ["charles-leclerc", "chase-briscoe", "luca-marini", "mick-schumacher", "jeremy-clarke", "klaus-bachler", "naveen-rao", "logan-sargeant"], pick = id => { w.ga.sel = id; w.gaAdd(); };
eight27.slice(0, 7).forEach(pick); pick("max-verstappen"); assert.equal(w.gaState().got.length, 7, "no money for him"); await w.gaStart(); assert.ok(!calls.length, "seven are not a garage"); pick(eight27[7]);
const saving = w.gaStart(); w.gaMode(true); assert.ok(w.ga.sn, "stays in the season garage while it is being saved"); await saving; assert.deepEqual([w.gaState().full, w.gaState().on, srv.drivers.join()], [1, "me", eight27.join()]);
w.rxChange(); assert.equal(w.gaState().full, 0); w.rxKeep(); assert.equal(w.gaState().got.length, 8);
w.ga.data = w.ga.sets.sn = w.snData({ ...sj, gone: ["luca-marini"] }); w.rxFix(); assert.deepEqual([w.gaState().full, w.gaState().got.length, w.gaState().lost.join()], [0, 7, "Luca Marini"]); assert.match(w.grWhyNot(w.ga.data.by["luca-marini"], [], 100, 4), /Not racing/);
delete kv.season; await w.rxSync(); assert.equal(w.gaState().got.length, 8, "another phone gets the account's garage");
w.ga.data.lock = "2026-01-01T00:00:00Z"; calls.length = 0; w.rxChange(); await w.gaStart(); assert.match(calls.join(), /^The season has started/); assert.equal(JSON.parse(kv.rolex).got[0][0], "x", "the Rolex 24 garage is another one");
// emptied in the account: this phone empties its copy and does not save it again; a change that never got through still goes up
{ kv.season = JSON.stringify({ ev: "2027", got: eight27.map(i => [i, 5]), full: 1, on: "me" }); srv = { lock: sj.lock, locked: false, drivers: null }; calls.length = 0; await w.rxSync(); assert.deepEqual([w.gaState().got.length, calls.join()], [0, "season_view,2027"]);
  kv.season = JSON.stringify({ ev: "2027", got: eight27.map(i => [i, 5]), full: 1, on: "me", late: 1 }); await w.rxSync(); assert.equal(srv.drivers.length, 8); }
// one driver per car in the season garage too (owner, Dec 31 2026), while picking only: after the lock two who share a car both stay
{ const by = sd.by, no = (a, ...got) => w.grWhyNot(by[a], got.map(i => by[i]), 100, 4); assert.ok(sj.crews.length > 40 && sj.crews.flat().every(i => by[i]));
  assert.equal(no("philip-ellis", "russell-ward"), "Shares a car with Ward"); assert.match(no("ricky-taylor", "filipe-albuquerque"), /^Shares/); assert.match(no("ricky-taylor", "earl-bamber"), /^Shares/, "his other series' car"); assert.equal(no("philip-ellis", "jack-aitken"), "");
  const two = ["russell-ward", "philip-ellis", ...eight27.slice(0, 6)], put = lock => { w.ga.sn = w.ga.ev = true; w.ga.data = w.ga.sets.sn = w.snData({ ...sj, lock }); kv.season = JSON.stringify({ ev: "2027", got: two.map(i => [i, 5]), full: 1, on: "me" }); w.rxFix(); return w.gaState(); };
  let s = put(new Date(Date.now() + 1e6).toISOString()); assert.deepEqual([s.full, s.got.length, s.lost.join(), s.had.length], [0, 7, "Philip Ellis", 8]); assert.match((w.esc = String, vm.runInContext("rxNote(rxState())", w)), /Philip Ellis shares a car with another of your drivers\. Pick/); s = put(new Date(Date.now() - 1).toISOString()); assert.deepEqual([s.full, s.got.length], [1, 8]); }
// without the seven the first screen still opens, and only the Rolex pages lead to building
{ const v = view => { w.ga.sn = false; w.ga.view = view; w.ga.data = { id: "r", drivers: [], by: {}, lock: null }; w.ga.synced = "me"; w.ga.at = Date.now(); delete kv.rolex; try { w.rxRender(); } catch (e) {} return w.ga.view; }; assert.deepEqual(["home", "team", "game", "league"].map(v), ["home", "build", "build", "build"]); }
assert.ok(!/["']event_(save|view)["']/.test(rx)); assert.ok(read("supabase/garage.sql").includes("do update set name = excluded.name, gone = excluded.gone;"), "a shown price never changes");
// review of Jan 1 2027. At the lock: a draft is no garage, seven that lost a driver stay seven (he scores 0), and two whom a new entry list put in one car are asked about
{ const cars = Array.from({ length: 10 }, (_, i) => ["" + i, "T", "GTP"]), drv = (id, car) => [id, id.toUpperCase() + " X", "GTP", 5, car], ids7 = [..."abcdefg"], file = (at, o = {}) => w.rxData({ id: "rr", t: "daytona", lock: new Date(Date.now() + at).toISOString(), cars, drivers: ids7.map((d, i) => drv(d, o[d] ?? i)), order: null, state: "", ...o.more });
  const put = (data, st) => { w.ga.sn = false; w.ga.ev = true; w.ga.data = data; kv.rolex = JSON.stringify({ ev: "rr", ...st }); }, got = n => ids7.slice(0, n).map(i => [i, 5]), fix = () => { w.rxFix(); const s = w.gaState(); return [s.full, s.got.length].join(); };
  put(file(-1), { got: got(4), full: 0 }); assert.equal(fix(), "0,0"); put(file(-1), { got: got(3), full: 0, was: got(7) }); assert.equal(fix(), "1,7");
  put(file(1e6, { c: -1 }), { got: got(7), full: 1 }); assert.equal(fix(), "0,6"); w.ga.data = file(-1, { c: -1 }); assert.equal(fix(), "1,7");
  put(file(1e6, { b: 0 }), { got: got(7), full: 1 }); assert.equal(fix(), "0,6"); assert.equal(w.gaState().lost.join(), "B X");
  // no answer from the account: asked again later, not never; a draft does not hide the account's garage; a change made signed out goes up at the next sign-in
  const rpc = w.sbRpc, tick = () => new Promise(r => setTimeout(r, 20)); let asked = 0, up = null; w.ga.who = "me"; w.ga.synced = false; w.ga.tried = 0; w.ga.at = Date.now(); w.ga.view = "home";
  put(file(1e6), { got: [], full: 0 }); w.sbRpc = async f => { if (f === "event_view") asked++; throw new Error("net"); }; const draw = () => { try { w.rxRender(); } catch (e) {} };
  draw(); await tick(); draw(); await tick(); assert.equal(asked, 1, "not twice in 30 seconds"); w.ga.tried -= 31e3; draw(); await tick(); assert.equal(asked, 2);
  w.sbRpc = async (f, a) => f === "event_save" ? (up = Array.from(a.p_drivers), { locked: false, drivers: up }) : f === "event_view" ? { lock: w.ga.data.lock, locked: false, drivers: ids7 } : undefined;
  put(file(1e6), { got: got(1), full: 0 }); await w.rxSync(); assert.deepEqual([w.gaState().was.length, w.gaState().on, w.gaState().got.length], [7, "me", 1]);
  const who = w.sbSession; w.sbSession = () => null; put(file(1e6), { got: got(7), full: 0, on: "me" }); await w.gaStart(); assert.equal(w.gaState().late, 1); w.sbSession = who; await w.rxSync(); assert.deepEqual([up.length, w.gaState().late], [7, undefined]);
  w.sbRpc = rpc; }
// where the garage is there, the Leaders tab is its table and Account says what this phone has (rxBoard, rxSay)
{ const box = { innerHTML: "" }, keep = { board: w.ga.data, sets: w.ga.sets, lv: w.ga.lv }; Object.assign(w, { esc: String, LIT_CHEV: "", acctOn: id => id === "board", lbBox: () => box, acctWrap: h => h, acctBtn: (l, on) => `<button onclick="${on}">${l}</button>`, avatarHtml: () => "", litPage() {}, litFit: () => ({}), litTop: () => "", TRACKS: [{ id: "daytona", tz: "America/New_York" }], fmtWhen: () => "Saturday"}); kv[K.garageBeta] = "1";
  const cars = Array.from({ length: 7 }, (_, i) => ["" + i, "T", "GTP"]), file = (at, order) => w.rxData({ id: "rr", t: "daytona", lock: new Date(Date.now() + at).toISOString(), cars, drivers: [..."abcdefg"].map((d, i) => [d, d + " X", "GTP", 5, i]), order, state: order ? "official" : "" });
  const show = (data, all) => { w.ga.sn = false; w.ga.ev = true; w.ga.data = data; w.ga.sets = { ev: data }; w.ga.lv = all ? { allrx: all } : {}; kv.rolex = JSON.stringify({ ev: "rr", got: [..."abcdefg"].map(i => [i, 5]), full: 1 }); w.rxBoard(); return box.innerHTML; };
  assert.match(show(file(1e6, null)), /opens with the race.*lock Saturday.*See your seven/s); assert.match(show(file(-1, null)), /The race is on/);
  const order = { GTP: cars.map((_, i) => i) }, T = Array.from({ length: 12 }, (_, i) => ({ rank: i + 1, name: `P"${i}`, pts: 90 - i, is_me: i === 11 })), h = show(file(-1, order), { n: 12, table: T });
  assert.equal(h.match(/class="lbRow/g).length, 11, "the first ten and me"); assert.match(h, /lbRow me".*<b>79<\/b>/s); assert.match(h, /See the whole table/); assert.match(w.rxSay(), /^Your eight for 2027, and seven/); delete kv.season; assert.equal(w.rxSay(), "Your seven for the Rolex 24"); delete kv.rolex; assert.match(w.rxSay(), /^Pick your drivers/);
  w.ga.data = keep.board; w.ga.sets = keep.sets; w.ga.lv = keep.lv; delete kv[K.garageBeta]; }
// level points share a place, and after the lock a league's copy from before it names no winner
{ const p = vm.runInNewContext(bit(rx, "const rxPlace", "/* two garages") + ";rxPlace"), T2 = [9, 5, 5, 1, null].map(pts => ({ pts })); assert.deepEqual(T2.slice(0, 4).map(r => p(T2, r)), [1, 2, 2, 4]); }
// the garage locks when the race starts in the app's own timetable
{ const T3 = []; new Function("TRACKS", read("data/daytona.js"))(T3); const s = T3[0].sessions.find(x => x.d === "2027-01-30" && /^Rolex 24 .*hours 1 to/.test(x.n)), lock = read("tools/garage_rolex.py").match(/"(2027-01-30T[\d:]+Z)"/)[1];
  assert.equal(new Date(lock).toLocaleTimeString("en-GB", { timeZone: T3[0].tz, hour: "2-digit", minute: "2-digit" }), s.s, "LOCK in tools/garage_rolex.py is not the start in data/daytona.js"); if (rj.id === "rolex-2027") assert.equal(Date.parse(rj.lock), Date.parse(lock)); }
// opening the garage stops Podium's reminders: the phone's with RX_OPEN, the server's two with event_open
assert.match(read("js/app.js"), /function pickRemindOn\(\)\{ return !podiumQuiet\(\)&&/);
for (const [f, name] of [["leagues", "league_push_targets"], ["schema", "league_push_targets"], ["schema", "pick_reminder_targets"]]) assert.ok(bit(read(`supabase/${f}.sql`), `function public.${name}(`, name[0] === "p" ? "\n$$;" : "\nend $$;").includes("key = 'event_open' and value = '1'"), `${name} in ${f}.sql ignores the garage opening`);
(await import("node:child_process")).execFileSync("python3", ["tools/garage_prices.py", "--test"], { stdio: "inherit" });   // the 2027 drivers and prices
console.log("test_garage: ok");
