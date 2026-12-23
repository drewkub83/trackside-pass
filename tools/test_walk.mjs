// Walking at the track (js/walk.js): each day on its own, no minute counted twice, the test circle only since it was set, and the podium season at zero in January. node tools/test_walk.mjs
import fs from 'node:fs'; import vm from 'node:vm'; import assert from 'node:assert';
const src = fs.readFileSync(new URL('../js/walk.js', import.meta.url), 'utf8').replace(/^setTimeout\(\(\)=>\{ walkSetup[\s\S]*$/m, '');
const H = 36e5, tz = 'America/New_York', at = (d, h) => Date.parse(`${d}T00:00:00-05:00`) + h * H;
let now = at('2027-01-30', 15), store = {};
class D extends Date { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } }
const asked = [], P = { visits: async () => ({ visits: box.V }), totals: async ({ intervals }) => { asked.push(intervals); const h = intervals.reduce((n, x) => n + (x[1] - x[0]) / H, 0); return { steps: h * 1000, meters: h * 700, floors: h }; } };
const ev = { d: '2027-01-28', t: 4, e: 'Rolex 24' };
const box = { V: [], Date: D, Intl, console, Math, JSON, Object, Set, document: { querySelectorAll: () => [], getElementById: () => null, addEventListener() {} }, window: { Capacitor: { isNativePlatform: () => true, Plugins: { Walk: P } } },
  K: { walk: 'w' }, LSget: (k, d) => store[k] || d, LSset: (k, v) => { store[k] = v; }, TRACKS: [{ id: 'daytona', short: 'Daytona', length: '3.56 mi', tz, events: [ev] }], esc: x => x, distUnits: () => 'imperial',
  localToday: () => new D().toLocaleDateString('en-CA', { timeZone: tz }), eventEnd: e => box.addDays(e.d, e.t - 1), addDays: (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10),
  localToDate: (d, h, z) => new Date(at(d, +h.split(':')[0])) };
vm.createContext(box); vm.runInContext(src, box);
const run = async (st, V, only) => { store.w = JSON.stringify({ on: true, ...st }); box.V = V; await vm.runInContext(`walkRefresh(${only ? JSON.stringify(only) : ''})`, box); return JSON.parse(store.w); };
let s = await run({}, [{ t: 'daytona', a: at('2027-01-28', 10), b: at('2027-01-28', 14) }, { t: 'daytona', a: at('2027-01-28', 12), b: at('2027-01-28', 15) }, { t: 'daytona', a: at('2027-01-29', 22), b: 0 }]);
const w = s.w['daytona|2027-01-28'];
assert.equal(w.dd['2027-01-28'][0], 5000, 'overlapping visits count once');
assert.equal(w.dd['2027-01-29'][0], 2000, 'a night at the track is cut at midnight'); assert.equal(w.dd['2027-01-30'][0], 15000);
assert.equal(w.s, 22000, 'the weekend is the sum of its days');
let html = vm.runInContext('walkNowHtml("daytona")', box); assert.match(html, /15,000/); assert.match(html, /22,000/);
assert.equal(vm.runInContext('walkNowHtml("sebring")', box), '', 'nothing on another track');
s = await run({ test: { lat: 1, lng: 1, from: at('2027-01-30', 9) } }, [{ t: 'yas-marina', a: at('2027-01-20', 0), b: 0 }, { t: 'yas-marina', a: at('2027-01-30', 10), b: at('2027-01-30', 12) }], 'test');
assert.equal(s.testW.s, 6000, 'test circle: only since it was set, though an old visit never ended');
s = await run({ test: { lat: 1, lng: 1 } }, [{ t: 'yas-marina', a: at('2027-01-20', 0), b: 0 }], 'test'); assert.equal(s.testW.s, 15000, 'a circle set before this fix: today only');
store.w = JSON.stringify({ on: false }); assert.equal(vm.runInContext('walkNowHtml("daytona")', box), '', 'off: nothing');
// the podium record in January
const app = fs.readFileSync(new URL('../js/app.js', import.meta.url), 'utf8'), fn = app.slice(app.indexOf('function gameRecordHtml('), app.indexOf('/* Leaderboard / Account buttons'));
now = Date.parse('2027-01-01T12:00:00Z'); const row = { g: { d: '2026-12-04', s: 'f1' }, sc: { pts: 31, max: 40 }, name: 'x' };
const g = { Date: D, Set, Math, gameRecYear: 0, ENTRIES: [{ d: '2026-12-04' }], gameSeason: y => y === 2026 ? { rows: [row], pts: 31, winners: 1 } : { rows: [], pts: 0, winners: 0 }, esc: x => x, watchSeriesName: () => 'F1', eventOfGame: () => ({ e: 'Abu Dhabi' }) };
vm.createContext(g); vm.runInContext(fn, g); html = vm.runInContext('gameRecordHtml(true)', g);
assert.match(html, /Your 2027 season/); assert.match(html, /<b>0 points/); assert.match(html, /setGameRecYear\(2026\)/); assert.doesNotMatch(html, /31/);
console.log('test_walk: ok');
