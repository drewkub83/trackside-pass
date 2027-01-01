// The launch recovery in index.html and the 4 second limit in sw.js, run against a stand-in page with a clock 1000 times as fast. The real thing in Chrome: tools/launch_check.mjs.
import fs from 'node:fs'; import vm from 'node:vm'; import assert from 'node:assert/strict';
const read=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8'), sleep=ms=>new Promise(r=>setTimeout(r,ms)), fast=(f,ms,...a)=>setTimeout(f,ms/1000,...a);
const src=[...read('index.html').matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]).filter(s=>s.includes('tsp_retry')); assert.equal(src.length,1,'the recovery script is in index.html once');
const O='https://x.test';
function page(answer,store=new Map()){   // answer(url) -> true (arrives), false (fails), 'hang'
 const on={}, p={reloads:0,asked:0,box:null,store,on};
 const el=()=>{ const kids=[{},{},{hidden:false}]; return {children:kids,lastChild:kids[2],setAttribute(){},remove(){ p.box=null; }}; };
 const document={readyState:'loading',createElement:el,body:{appendChild:b=>{ p.box=b; }},querySelectorAll:()=>p.links||[],addEventListener:(n,f)=>{ on[n]=f; }};
 vm.runInNewContext(src[0],{document,location:{origin:O,href:O+'/',reload(){ p.reloads++; }},addEventListener:(n,f)=>{ on[n]=f; },AbortController,setTimeout:fast,clearTimeout,
  sessionStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)},   // no localStorage here: touching people's saved data would throw
  fetch:(u,o)=>{ p.asked++; const a=answer(u); return a==='hang'?new Promise((_,no)=>o.signal.addEventListener('abort',()=>no(new Error('aborted')))):Promise.resolve({ok:a,blob:async()=>{}}); }});
 p.miss=(u,more)=>on.error({target:{tagName:'SCRIPT',async:false,src:O+u,...more}}); p.ready=()=>{ document.readyState='interactive'; on.DOMContentLoaded(); }; p.asks=()=>!!p.box&&!p.box.lastChild.hidden; return p;
}
let p=page(()=>true); p.ready(); await sleep(40); assert.deepEqual([p.reloads,p.asked,p.box],[0,0,null],'a normal opening does nothing extra');
p=page(()=>true); p.miss('/data/tracks.js'); p.ready(); await sleep(20); assert.equal(p.reloads,1,'a file that arrives the second time: starts over once'); assert.equal(p.asks(),false);
p=page(()=>true); p.on.error({target:{tagName:'LINK',rel:'stylesheet',href:O+'/css/styles.css'}}); p.ready(); await sleep(20); assert.equal(p.reloads,1,'a style file counts too');
p=page(()=>true); p.miss('/data/maps/daytona.js',{async:true}); p.on.error({target:{tagName:'IMG',src:O+'/a.png'}}); p.on.error({target:{}}); p.on.error({target:{tagName:'LINK',rel:'stylesheet',href:'https://fonts.test/a.css'}}); p.ready(); await sleep(20); assert.deepEqual([p.reloads,p.box],[0,null],'maps, pictures, script errors and fonts do not count');
for(const how of [false,'hang']){ let heal=false; p=page(u=>heal||(u.endsWith('champs.js')?how:true)); p.miss('/data/champs.js'); p.ready(); await sleep(80); assert.deepEqual([p.reloads,p.asks()],[0,true],`a file that keeps failing (${how}): the button, no starting over`); heal=true; p.box.lastChild.onclick(); await sleep(20); assert.equal(p.reloads,1,'the button opens the app once it comes'); }
p=page(u=>u!==O+'/'); p.miss('/js/app.js'); p.ready(); await sleep(40); assert.deepEqual([p.reloads,p.asks()],[0,true],'the page itself cannot be fetched: never start over into a browser error');
const store=new Map(); let n=0; for(let i=0;i<8;i++){ p=page(()=>true,store); p.miss('/js/app.js'); p.ready(); await sleep(15); n+=p.reloads; } assert.equal(n,3,'fails at every opening though it can be fetched: 3 times, then asks'); assert.equal(p.asks(),true);
p=page(()=>true,store); p.ready(); p=page(()=>true,store); p.miss('/js/app.js'); p.ready(); await sleep(15); assert.equal(p.reloads,1,'a good opening resets the count');
p=page(()=>true); p.links=[{sheet:null,href:O+'/css/styles.css',remove(){ this.gone=1; }}]; await sleep(50); assert.equal(p.asks(),true,'a file that hangs: the button after 20 s'); assert.equal(p.links[0].gone,1); 
p=page(()=>true); await sleep(50); assert.equal(p.asks(),true); p.ready(); assert.deepEqual([p.box,p.reloads],[null,0],'it came after all: the message goes');

// sw.js: results.js and entries.js
async function sw(net,saved){ const on={}; let put=0; const self={addEventListener:(k,f)=>{ on[k]=f; },clients:{}};
 vm.runInNewContext(read('sw.js'),{self,location:{origin:O},URL,Request,Response,setTimeout:fast,fetch:net,caches:{open:async()=>({match:async()=>saved,put:async()=>{ put++; }})}});
 let out; on.fetch({request:{method:'GET',url:O+'/data/results.js'},respondWith:x=>{ out=x; },waitUntil(){}}); const r=await Promise.race([out,sleep(200).then(()=>'stuck')]); return [r==='stuck'?r:r.status===200?await r.text():r.status,put]; }
const old=()=>new Response('old'), never=()=>new Promise(()=>{});
assert.deepEqual(await sw(async()=>new Response('new'),old()),['new',1]); assert.deepEqual(await sw(never,old()),['old',0]); assert.deepEqual(await sw(async()=>{ throw new Error('no signal'); },old()),['old',0]);
assert.deepEqual(await sw(async()=>new Response('',{status:500}),old()),['old',0]); assert.deepEqual(await sw(async()=>{ throw new Error('no signal'); },undefined),[503,0]);
console.log('launch recovery: ok');
