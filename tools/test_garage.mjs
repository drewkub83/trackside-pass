// The garage's rules (js/garage.js, docs/garage-design.md), its replay data and its switch. node tools/test_garage.mjs
import fs from "node:fs"; import vm from "node:vm"; import assert from "node:assert";
const read = f => fs.readFileSync(new URL("../" + f, import.meta.url), "utf8"), src = read("js/garage.js"), c = vm.createContext({}), cut = src.indexOf("/* ---- state ---- */"); assert.ok(cut > 0);
vm.runInContext(src.slice(0, cut) + ";Object.assign(globalThis,{GR,GR_SERIES,grWhyNot,grSpent,grScore,grPlace,grStartsOk,grScores,grLast,grFrom,grFind})", c);
const D = (id, s, p) => ({ id, s, p }), g = [D("a", "f1", 30), D("b", "f1", 20), D("c", "imsa", 10), D("d", "imsa", 10), D("e", "wec", 10)];

// building: 80 spent, 20 left, two places open, the cheapest driver costs 4
assert.equal(c.grWhyNot(D("x", "nascar", 16), g, 20, 4), ""); assert.match(c.grWhyNot(D("x", "nascar", 17), g, 20, 4), /too little/); assert.equal(c.grWhyNot(D("x", "nascar", 21), g, 20, 4), "$1 over your budget");
assert.match(c.grWhyNot(D("x", "f1", 4), g, 20, 4), /two from Formula 1/); assert.equal(c.grWhyNot(D("a", "f1", 4), g, 20, 4), "In your garage");
const six = [...g, D("f", "wec", 4)], seven = [...six, D("h", "motogp", 16)];
assert.equal(c.grWhyNot(D("x", "nascar", 16), six, 16, 4), ""); assert.match(c.grWhyNot(D("x", "nascar", 4), seven, 0, 4), /full/); assert.equal(c.grSpent(seven), 100);

// the search: accents, capitals and word order do not matter; a space alone finds everybody
assert.deepEqual([["frederic", "Frédéric Makowiecki"], ["Pérez", "Sergio Perez"], ["linde kel", "Kelvin van der Linde"], ["magnussen", "Dennis Olsen"], [" ", "Max Hesse"]].map(x => c.grFind(...x)), [true, true, true, false, true]);

// scoring: the share of the class beaten
assert.deepEqual([[1, 20], [20, 20], [2, 22], [3, 17], [15, 40]].map(x => c.grScore(...x)), [100, 0, 95, 88, 64]); assert.equal(c.grScore(1, 1), 0);

// starters: four at most, own drivers, in a race they are in, and only from a full garage
const R = [{ id: "r1", d: "2026-10-02", cars: 10, r: [[1, ["a", "z"]], [2, ["c"]], [3, ["b"]], [4, ["e"]], [5, ["f"]]] }, { id: "r0", d: "2026-10-01", cars: 10, r: [[4, ["a"]]] }], ok = (s, got = seven) => c.grStartsOk(s, got, R);
assert.ok(ok({ a: "r1", c: "r1" })); assert.ok(!ok({})); assert.ok(!ok({ a: "r1" }, six)); assert.ok(!ok({ z: "r1" })); assert.ok(!ok({ c: "r0" })); assert.ok(!ok({ a: "nope" })); assert.ok(!ok({ a: "r1", b: "r1", c: "r1", e: "r1", f: "r1" }));
assert.deepEqual(Array.from(c.grScores({ c: "r1", a: "r0" }, R), x => x.id + x.pts), ["a67", "c89"]);
assert.deepEqual(["Dries Vanthoor", "Kelvin van der Linde", "António Félix da Costa", "Ricky Stenhouse Jr.", "Paul di Resta"].map(c.grLast), ["Vanthoor", "van der Linde", "da Costa", "Stenhouse", "di Resta"]);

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
console.log("test_garage: ok");
