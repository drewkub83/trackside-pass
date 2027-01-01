// A street circuit is a track only in its race week (js/app.js, streetClosed), and stamps need a race weekend that is on (js/passport.js), named after the main event when two overlap. node tools/test_street.mjs
import fs from 'node:fs'; import vm from 'node:vm'; import assert from 'node:assert';
const read = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'), app = read('js/app.js'), pp = read('js/passport.js');
const line = (s, a) => { const i = s.indexOf(a); assert(i >= 0, a); return s.slice(i, s.indexOf('\n', i)); };
const TRACKS = []; for (const f of fs.readdirSync(new URL('../data/', import.meta.url))) if (f.endsWith('.js')) { const s = read('data/' + f); if (s.includes('TRACKS.push')) new Function('TRACKS', s)(TRACKS); }
let now; class D extends Date { constructor(...a) { super(...(a.length ? a : [now])); } }
const CHAMPS = new Function(read('data/champs.js') + ';return CHAMPS')();
const box = { TRACKS, CHAMPS, Date: D, Math, Set }; vm.createContext(box);
vm.runInContext([line(app, 'function addDays('), line(app, 'function eventEnd('), line(app, 'const inChamp='), line(app, 'function haversine('), app.slice(app.indexOf('const STREET='), app.indexOf('/* testing aid: Settings > About > "Pretend')), line(pp, 'function trackToday('), line(pp, 'function activeEvents('), line(pp, 'function activeEvent('), 'this.STREET=STREET;'].join('\n'), box);
const T = id => TRACKS.find(t => t.id === id), mid = t => [(t.geo.n + t.geo.s) / 2, (t.geo.w + t.geo.e) / 2, 20];
const at = (id, day) => { now = Date.parse(day + 'T17:00:00Z'); const h = box.trackAt(...mid(T(id))); return h && h.id; };
const keep = T('st-petersburg').events; T('st-petersburg').events = [{ d: '2027-03-05', t: 3, e: 'GP' }]; const sp = d => at('st-petersburg', d);
assert.equal(sp('2026-12-27'), null, 'an ordinary day downtown'); assert.equal(sp('2027-03-01'), null); assert.equal(sp('2027-03-02'), 'st-petersburg', 'race week');
assert.equal(box.activeEvent(T('st-petersburg')), null, 'no stamp before the event starts'); assert.equal(sp('2027-03-07'), 'st-petersburg'); assert(box.activeEvent(T('st-petersburg'))); assert.equal(sp('2027-03-08'), null);
T('st-petersburg').events = keep; assert.equal(at('sebring', '2026-12-27'), 'sebring', 'a permanent track counts all year');
for (const id of box.STREET) assert(T(id), 'no such track: ' + id);
const miss = TRACKS.filter(t => /street (circuit|course)|streets of/i.test(t.name + ' ' + t.blurb) && !box.STREET.has(t.id)).map(t => t.id); assert.deepEqual(miss, [], 'add to STREET in js/app.js: ' + miss);
/* two events on one day: the stamp names the main one, whichever starts or is listed first; two main ones: the first listed */
const day = (d, events) => { now = Date.parse(d + 'T17:00:00Z'); return (box.activeEvent({ tz: 'America/New_York', events }) || {}).e; };
const hsr = { d: '2027-01-27', t: 5, e: 'HSR', s: 'HSR vintage racing, at the Rolex 24 weekend' }, rolex = { d: '2027-01-28', t: 4, e: 'Rolex', s: 'IMSA WeatherTech, 24 hours' }, indy = { d: '2027-01-28', t: 4, e: 'Indy', s: 'NTT INDYCAR SERIES' };
assert.equal(day('2027-01-27', [hsr, rolex]), 'HSR', 'only HSR runs'); assert.equal(day('2027-01-30', [hsr, rolex]), 'Rolex'); assert.equal(day('2027-01-30', [rolex, hsr]), 'Rolex');
assert.equal(day('2027-01-30', [hsr]), 'HSR', 'a vintage weekend alone'); assert.equal(day('2027-01-30', [indy, rolex]), 'Indy'); assert.equal(day('2027-02-01', [hsr, rolex]), undefined);
/* one check-in counts for both events, and overlapping events are one trip: ppStats, with Rolex 24 week as it is in data/daytona.js */
const wk = { id: 'daytona', short: 'Daytona', tz: 'America/New_York', events: [hsr, rolex] }, src = pp.slice(pp.indexOf('const ppIsEndu='), pp.indexOf('const PP_VINTAGE='));
const b2 = vm.createContext({ TRACKS: [wk], CHAMPS, Date: D, Math, Set, K: {} }); b2.PP_IGTC_NO_HEAD = [];
vm.runInContext([line(app, 'function addDays('), line(app, 'function eventEnd('), line(app, 'const inChamp='), line(app, 'const champ='), line(app, 'const isImsa='), line(pp, 'function trackToday('), line(pp, 'function activeEvents('), line(pp, 'function activeEvent('), line(pp, 'function ppTrip('), line(pp, 'function ppAt('), line(pp, 'function ppMsg('), src].join('\n'), b2);
const on = (...ds) => b2.ppStats({ stamps: ds.map(d => { now = Date.parse(`2027-01-${d}T17:00:00Z`); return { t: 'daytona', ev: b2.activeEvent(wk).d, day: '2027-01-' + d }; }), unlocked: {} }), old = (...ds) => b2.ppStats({ stamps: ds.map(d => ({ t: 'daytona', ev: '2027-01-27', day: '2027-01-' + d })), unlocked: {} });
now = Date.parse('2027-01-30T17:00:00Z'); assert.equal(b2.ppMsg(wk), 'Daytona: Rolex and HSR'); now = Date.parse('2027-01-27T17:00:00Z'); assert.equal(b2.ppMsg(wk), 'Daytona: HSR');
const sat = on(30); assert(sat.endu && sat.bill && sat.series.has('imsa') && sat.series.has('hsr') && !sat.full && !sat.marathon); assert.equal(sat.visits.daytona, 1);
for (const f of [on, old]) { const thu = f(28, 29, 30, 31), all = f(27, 28, 29, 30, 31); assert(thu.full && thu.marathon, 'every day of the Rolex 24'); assert(all.full && all.marathon); assert.equal(all.visits.daytona, 1, 'one trip'); assert.equal(all.weekends, 1); assert(!f(28, 29, 30).full); assert(f(27, 28, 29, 30).marathon, 'four days of HSR'); }
wk.events = [hsr, rolex, { d: '2027-03-05', t: 3, e: 'Daytona 200', s: 'Motorcycles' }]; assert.equal(b2.ppStats({ stamps: [{ t: 'daytona', ev: '2027-01-28', day: '2027-01-30' }, { t: 'daytona', ev: '2027-03-05', day: '2027-03-05' }], unlocked: {} }).visits.daytona, 2, 'another weekend is a second visit');
/* the Race Log lists every event a check-in day falls in (rlEntries in js/racelog.js) */
const rl = read('js/racelog.js'); let saved = []; now = Date.parse('2027-03-20T17:00:00Z');
Object.assign(b2, { localToday: () => '2027-03-20', ppLoad: () => ({ stamps: saved, unlocked: {} }), rlLoad: () => ({}), rlKey: (t, e) => t.id + '|' + e.d, isGoing: () => false });
vm.runInContext(rl.slice(rl.indexOf('function rlEntries('), rl.indexOf('\n}', rl.indexOf('function rlEntries(')) + 2), b2);
const log = (d, ev) => { saved = [{ t: 'daytona', ev, day: d }]; return b2.rlEntries().map(r => r.e.e + (r.real ? '' : '?')).join(); };
assert.equal(log('2027-01-30', '2027-01-28'), 'Rolex,HSR'); assert.equal(log('2027-01-30', '2027-01-27'), 'Rolex,HSR', 'an older stamp filed under HSR'); assert.equal(log('2027-01-27', '2027-01-27'), 'HSR', 'Wednesday: only HSR ran');
/* a result belongs to one of two overlapping events: the Rolex 24's winners never show on HSR's page */
vm.runInContext(read('data/series.js') + '\nvar RESULTS=[{t:"daytona",d:"2027-01-31",s:"weathertech"},{t:"daytona",d:"2027-01-30",s:"hsr"}];\n' + line(app, 'function eventOfSession(') + '\n' + line(app, 'function recapResults('), b2);
rolex.e = 'Rolex 24 At Daytona'; hsr.e = 'HSR Classic at the Rolex 24'; assert.equal(b2.recapResults(wk, rolex).map(r => r.s).join(), 'weathertech'); assert.equal(b2.recapResults(wk, hsr).map(r => r.s).join(), 'hsr');
console.log('test_street: ok');
