// Weak signal at the track: what js/app.js and sw.js do when a request hangs, a deploy lands while the signal goes, or the saved weather is old. node tools/test_signal.mjs
import fs from 'node:fs'; import vm from 'node:vm'; import assert from 'node:assert/strict';
process.env.TZ='America/New_York';
const read=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8'), app=read('js/app.js'), O='https://x.test', sleep=ms=>new Promise(r=>setTimeout(r,ms));
const part=(a,b)=>{ const i=app.indexOf(a), j=app.indexOf(b,i); assert(i>=0&&j>i,a); return app.slice(i,j); };

// sw.js with real caches (Maps): a deploy whose maps do not all arrive
const url=r=>new URL(typeof r==='string'?r:r.url,O+'/').href;
function worker(net,store,first){ const on={}, open=async k=>{ if(!store.has(k)) store.set(k,new Map()); const m=store.get(k);
  return {match:async(r,o)=>{ const u=url(r), k=o&&o.ignoreSearch?[...m.keys()].find(x=>x.split('?')[0]===u.split('?')[0]):u; return m.has(k)?new Response(m.get(k)):undefined; }, put:async(r,x)=>{ m.set(url(r),await x.text()); }, keys:async()=>[...m.keys()].map(u=>({url:u})), addAll:async l=>{ for(const r of l) m.set(url(r),await (await net(r)).text()); }}; };
 const self={registration:{active:first?null:{}},addEventListener:(k,f)=>{ on[k]=f; },skipWaiting(){},clients:{claim(){},matchAll:async()=>[]}};
 class Req{ constructor(u,o){ this.url=url(u); this.signal=o&&o.signal; } }
 vm.runInNewContext(read('sw.js').replace(/const VERSION = "[^"]*"/,'const VERSION = "new"'),{self,location:{origin:O},URL,AbortController,Request:Req,Response,setTimeout,fetch:net,caches:{open,keys:async()=>[...store.keys()],delete:async k=>store.delete(k)}});
 return {run:async (n,data)=>{ let p; on[n]({data,waitUntil:x=>{ p=x; }}); await p; }, get:async u=>{ let out; const w=[]; on.fetch({request:{method:'GET',url:O+u},respondWith:x=>{ out=x; },waitUntil:x=>w.push(x)}); const r=await out; await Promise.all(w); return r; }}; }
const M=x=>O+'/data/maps/'+x+'.js', old=new Map([[M('daytona'),'old map'],[M('monza'),'old map'],[O+'/js/app.js','old app'],[O+'/js/bus.js','old art'],[O+'/data/results.js?t=1','old results']]), store=new Map([['paddock-old',old]]);
let w=worker(async r=>{ const u=url(r); if(u.includes('/maps/')&&u!==M('daytona')) throw new Error('no signal'); return new Response('new'); },store); await w.run('install'); await w.run('activate');
const now=store.get('paddock-new'); assert.equal(store.has('paddock-old'),false);
assert.deepEqual([M('daytona'),M('monza'),O+'/js/app.js',O+'/js/bus.js'].map(u=>now.get(u)),['new','old map','new','old art'],'a saved map outlives a deploy that lost its signal; what did arrive is the new one');
assert.equal(now.has(O+'/data/results.js?t=1'),false);
// results read by the live check are the ones found later with no signal
w=worker(async()=>new Response('result is in'),store); await w.get('/data/results.js?t=99'); w=worker(async()=>{ throw new Error('no signal'); },store); assert.equal(await (await w.get('/data/results.js')).text(),'result is in');
w=worker(async()=>new Response('spa'),store); await w.get('/data/maps/spa.js?again=2'); assert.equal(store.get('paddock-new').get(M('spa')),'spa','a map asked for again is saved under its own name');

// the first opening: saving the app does not wait for the maps, and a map the person taps stops the ones being saved in the background, which then start again
{ const S=new Map(), log=[]; let free; w=worker(r=>{ const u=url(r); if(!u.includes('/maps/')||free) return Promise.resolve(new Response('x')); log.push(u); if(u===M('daytona')&&!r.signal) return new Promise(ok=>{ free=()=>ok(new Response('tapped')); }); return new Promise((ok,no)=>r.signal.addEventListener('abort',()=>no(new Error('aborted')))); },S,true);
  await w.run('install'); const c=[...S.values()][0]; assert(c.has(O+'/js/app.js')); assert.equal([...c.keys()].some(k=>k.includes('/maps/')),false); await w.run('activate');
  const saving=w.run('message',{type:'topup'}); await sleep(10); assert.equal(log.length,3); const tap=w.get('/data/maps/daytona.js'); await sleep(20); assert.equal(log.length,4,'nothing else is asked for while the tapped map comes'); free(); assert.equal(await (await tap).text(),'tapped'); await saving;
  const ids=JSON.parse('['+read('sw.js').match(/const TRACKS = \[(.*?)\]/)[1]+']'); assert(ids.every(i=>c.has(M(i))),'the stopped ones are saved after it'); }

// a request that hangs counts as failed; an answer in time passes through
let clock=Date.parse('2027-01-30T12:30:00-05:00'); class D extends Date{ constructor(...a){ super(...(a.length?a:[clock])); } static now(){ return clock; } }
const scripts=[], box={Date:D,setTimeout:(f,ms)=>setTimeout(f,ms/1000),clearTimeout,TRACK_MAPS:{},document:{createElement:()=>({remove(){}}),head:{appendChild:s=>scripts.push(s)}}}; vm.createContext(box);
vm.runInContext([part('const late=','function toast('),part('const mapLoads={};','let openSeq='),part('function wxNow(){','/* ---- rain nowcast'),'let wx=null,cur={tz:"America/New_York"}; globalThis.setWx=x=>{ wx=x; }; Object.assign(globalThis,{late,clockDay});'].join('\n'),box);
await assert.rejects(box.late(new Promise(()=>{})),/no answer/); assert.equal(await box.late(Promise.resolve(7)),7); await assert.rejects(box.late(Promise.reject(new Error('x'))),/x/);

// a map whose first request is never answered: tapping again after 20 s asks again, sooner does not, and either answer opens it
const t={id:'monza'}, a=box.ensureMap(t); box.ensureMap(t); assert.equal(scripts.length,1); clock+=21000; const b=box.ensureMap(t); assert.equal(scripts.length,2); assert.notEqual(scripts[0].src,scripts[1].src,'another address, or the browser joins it to the hanging one');
box.TRACK_MAPS.monza={base:1}; scripts[1].onload(); await Promise.all([a,b]); assert.deepEqual([t.mapReady,t.base],[true,1]); scripts[0].onload(); assert.equal(t.base,1,'the first one, arriving late, changes nothing');
// on the phones a track's spots come in a file of their own: both must be here, in either order; asked again, only the missing one
{ const n=scripts.length, x={id:'vir',more:1,pois:[],path:'thin',_tb:1}, y=box.ensureMap(x); assert.deepEqual(scripts.slice(n).map(s=>s.src),['data/maps/vir.js','data/spots/vir.js']); box.TRACK_MAPS['vir+']={pois:[1,2],path:'exact'}; scripts[n+1].onload(); assert.equal(x.mapReady,undefined);
  clock+=21000; box.ensureMap(x); assert.deepEqual(scripts.slice(n+2).map(s=>s.src),['data/maps/vir.js?again=2']); box.TRACK_MAPS.vir={base:3}; scripts[n+2].onload(); await y; assert.deepEqual([x.mapReady,x.base,x.pois.length,x.path,x._tb],[true,3,2,'exact',undefined]); scripts.length=n; }
const f={id:'spa'}, p=box.ensureMap(f); scripts.at(-1).onerror(); await assert.rejects(p); box.ensureMap(f); assert.equal(scripts.length,4,'after a failure the next tap asks again');

// the weather: live for an hour, then the saved forecast for this hour, and nothing once the forecast has run out
clock=Date.parse('2027-01-30T12:30:00-05:00'); const H=[...Array(48).keys()].map(i=>new Date(Date.UTC(2027,0,29,16+i)).toISOString().slice(0,16)), data={current:{temperature_2m:61,precipitation:1},hourly:{time:H,temperature_2m:H.map((_,i)=>i),weather_code:H.map(()=>3),is_day:H.map(()=>1)}};
box.setWx({at:clock-30*6e4,data}); assert.equal(box.wxNow().temperature_2m,61); box.setWx({at:clock-20*36e5,data}); const n=box.wxNow(); assert.deepEqual([n.time,n.temperature_2m,n.saved,n.precipitation],['2027-01-30T12:00',20,true,undefined],'yesterday\'s reading is not today\'s weather');
clock+=9*864e5; assert.equal(box.wxNow(),null); clock-=9*864e5;
assert.match(box.clockDay(clock-6e5),/^12:20.PM$/); assert.match(box.clockDay(clock-20*36e5),/^Fri, Jan 29, 4:30.PM$/,'a time from another day says so');
console.log('weak signal: ok');
