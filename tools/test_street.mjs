// A street circuit is a track only in its race week (js/app.js, streetClosed), and stamps need a race weekend that is on (js/passport.js), named after the main event when two overlap. node tools/test_street.mjs
import fs from 'node:fs'; import vm from 'node:vm'; import assert from 'node:assert';
const read = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'), app = read('js/app.js'), pp = read('js/passport.js');
const line = (s, a) => { const i = s.indexOf(a); assert(i >= 0, a); return s.slice(i, s.indexOf('\n', i)); };
const TRACKS = []; for (const f of fs.readdirSync(new URL('../data/', import.meta.url))) if (f.endsWith('.js')) { const s = read('data/' + f); if (s.includes('TRACKS.push')) new Function('TRACKS', s)(TRACKS); }
let now; class D extends Date { constructor(...a) { super(...(a.length ? a : [now])); } }
const CHAMPS = new Function(read('data/champs.js') + ';return CHAMPS')();
const box = { TRACKS, CHAMPS, Date: D, Math, Set }; vm.createContext(box);
vm.runInContext([line(app, 'function addDays('), line(app, 'function eventEnd('), line(app, 'const inChamp='), line(app, 'function haversine('), app.slice(app.indexOf('const STREET='), app.indexOf('/* testing aid: Settings > About > "Pretend')), line(pp, 'function trackToday('), line(pp, 'function activeEvent('), 'this.STREET=STREET;'].join('\n'), box);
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
console.log('test_street: ok');
