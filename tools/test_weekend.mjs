// Which event leads at a track, what is on track now, and which of two tracks at one place you are at (js/app.js), on the real Rolex 24 weekend. node tools/test_weekend.mjs
// The screens themselves: tools/rehearse_rolex.mjs (needs Chrome)
import fs from 'node:fs'; import vm from 'node:vm'; import assert from 'node:assert';
process.env.TZ = 'America/New_York';
const read = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'), app = read('js/app.js');
const line = a => { const i = app.indexOf(a); assert(i >= 0, a); return app.slice(i, app.indexOf('\n', i)); }, part = (a, b) => { const i = app.indexOf(a), j = app.indexOf(b, i); assert(i >= 0 && j > i, a); return app.slice(i, j); };
const TRACKS = []; for (const f of fs.readdirSync(new URL('../data/', import.meta.url))) if (f.endsWith('.js')) { const s = read('data/' + f); if (s.includes('TRACKS.push')) new Function('TRACKS', s)(TRACKS); }
let now; class D extends Date { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } }
const box = { TRACKS, Date: D, champRank: () => c => box.CHAMPS.indexOf(c), followed: () => true }; vm.createContext(box);
vm.runInContext([read('data/series.js'), read('data/champs.js'), part('function localToday(', 'const GO_KEY='), line('function goingList(').replace(/\{.*/, '{ return []; }'), line('const goKey='), line('function isGoing('), line('function goingMoved('), line('function tzOffsetMs('), line('function localToDate('), line('function seriesFor('), line('function kindOf('), line('function onNowList('), line('function haversine('), part('const STREET=', '/* testing aid: Settings > About > "Pretend')].join('\n').replace(/^(const|let) /gm, 'var '), box);
const day = T => TRACKS.find(t => t.id === T), at = s => now = Date.parse(s + ':00-05:00'), DAY = day('daytona');
const on = s => { at(s); return [...box.onNowList(box.sessionsOf(DAY), new D())].map(x => x.n); }, lead = s => { at(s); const f = box.focusAt(DAY); return [f.first.e, f.wait]; };
// Jan 27 is HSR's day with nothing on the timetable: the Rolex 24 still lies ahead
assert.deepEqual(lead('2027-01-27T18:00'), ['Rolex 24 At Daytona', 1]); assert.deepEqual(lead('2027-01-28T07:30'), ['Rolex 24 At Daytona', 0]); assert.equal(lead('2027-01-31T20:00')[0], 'Rolex 24 At Daytona', 'the evening after');
// one race across midnight, on track to its last minute
for (const t of ['30T13:41', '30T23:58', '31T00:01', '31T13:35']) assert.deepEqual(on('2027-01-' + t), ['Rolex 24 At Daytona'], t); assert.deepEqual(on('2027-01-31T13:41'), []);
// IMSA's next round after Daytona is its own, not a weekend that only has an IMSA support race
const rolex = DAY.events.find(e => e.d === '2027-01-28'); assert.equal(box.nextOfSeries(rolex, '2027-01-31').t.id, 'sebring');
// the last ten minutes of a practice go to what is next, unless nothing is
const m = x => new Date(x * 6e4), pr = { n: 'Practice 1', start: m(0), end: m(60) }, nx = { n: 'Race', start: m(70), end: m(200) };
assert.equal(box.onNowList([pr, nx], m(49)).length, 1); assert.equal(box.onNowList([pr, nx], m(52)).length, 0); assert.equal(box.onNowList([pr], m(52)).length, 1); assert.equal(box.onNowList([nx, { ...pr, start: m(205), end: m(260) }], m(195)).length, 1, 'a race to its end');
// one place, two maps: the event decides, anywhere on the grounds
const g = DAY.geo, where = s => { at(s); const ids = new Set(); for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) { const h = box.trackAt(g.s + (g.n - g.s) * i / 12, g.w + (g.e - g.w) * j / 12, 20); ids.add(h && h.id); } return [...ids].join(); };
assert.equal(where('2027-01-30T14:00'), 'daytona'); assert.equal(where('2027-02-01T05:30'), 'daytona', 'still the weekend before 6 in the morning');
const oval = day('daytona-oval').events.find(e => e.d >= '2027-02-01'); assert.equal(where(oval.d + 'T14:00'), 'daytona-oval', 'and the oval for ' + oval.e);
// a weekend picked in the Season list leads only where it is asked for
at('2027-01-15T12:00'); { const O = day('daytona-oval'), d500 = O.events.find(e => e.e === 'DAYTONA 500'), f = box.focusAt(O, d500); assert.deepEqual([f.first.e, f.d, f.end], ['DAYTONA 500', '2027-02-17', '2027-02-21']); assert.equal(box.focusAt(O).first.e, 'Wheatley Vodka Clash'); }
// an "I'm going" mark survives the truck series' 2027 name
assert.deepEqual([...box.goingMoved(['lime-rock|2027-07-10|NASCAR Craftsman Truck Series at Lime Rock Park', 'martinsville|2026-10-30|NASCAR at Martinsville'])], ['lime-rock|2027-07-10|NASCAR FedEx Freight Truck Series at Lime Rock Park', 'martinsville|2026-10-30|NASCAR at Martinsville']);
// two series that start the same day and end on different ones (Long Beach): each keeps its own evening, whichever is asked first
const LB = day('long-beach'), [im, ind] = ['IMSA', 'INDYCAR'].map(x => LB.events.find(e => e.d === '2027-04-16' && e.s.includes(x))); at('2027-04-19T05:00'); assert.equal(box.eventDone(LB, im), true); assert.equal(box.eventDone(LB, ind), false, 'IndyCar, until 6 in the morning there');
console.log('test_weekend: ok');
