// The open iPhone Duo and tablets (js/wide.js): taps, Back, the sun map, closing and opening, the at-the-track rule and the swipe, in headless Chrome.
//   node tools/wide_check.mjs <nav|photo|fold|track|swipe> [port]     about 30 seconds each; run two at a time with their own port and CDP_PORT; SIZE=669x951 for the Duo held upright (nav, photo)
// Prints ok or BAD per step and exits 1 on a BAD. The clock is set to the Rolex 24 weekend (fold: a quiet day). Needs Chrome, so it is not one of the test_ files.
import {launch} from './track-data/headless_chrome.mjs'; import {fileURLToPath} from 'node:url'; import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path';
const R=fileURLToPath(new URL('..',import.meta.url)), T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2'};
const [W0,H0]=(process.env.SIZE||"951x669").split("x").map(Number);
async function open({port,w=W0,h=H0,sar=W0>H0?84:0,at='2027-01-30T14:30:00-05:00',th='light',ls={},mobile=true}){
 http.createServer((q,s)=>{ let p=decodeURIComponent(new URL(q.url,'http://x').pathname); if(p==='/') p='/index.html'; const f=path.join(R,p); if(p==='/sw.js'||!fs.existsSync(f)||fs.statSync(f).isDirectory()){ s.statusCode=404; return s.end(); } s.setHeader('content-type',T[path.extname(f)]||'application/octet-stream'); s.end(fs.readFileSync(f)); }).listen(port,'127.0.0.1');
 const b=await launch(w,h); const size=(w,h,sar)=>Promise.all([b.send('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile}),b.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:0,topMax:0,left:0,leftMax:0,right:sar,rightMax:sar,bottom:34,bottomMax:34}})]); const sz=await size(w,h,sar); if(sz[1].error) console.log('inset',JSON.stringify(sz[1].error));
 await b.send('Emulation.setTouchEmulationEnabled',{enabled:true});
 await b.pre(`(()=>{ window.__err=[]; addEventListener('error',e=>__err.push(e.message+' '+(e.filename||'').split('/').pop()+':'+e.lineno)); addEventListener('unhandledrejection',e=>__err.push('rej '+(e.reason&&e.reason.stack||e.reason))); const R=Date,off=R.parse('${at}')-R.now(); function D(...a){ if(!new.target) return new R(R.now()+off).toString(); return a.length?new R(...a):new R(R.now()+off); } D.now=()=>R.now()+off; D.UTC=R.UTC; D.parse=R.parse; D.prototype=R.prototype; window.Date=D;
  if(!sessionStorage.__s){ sessionStorage.__s=1; sessionStorage.setItem('tsp_boot','1'); const o=${JSON.stringify({'paddock:onboarded':'1','paddock:liveAuto':'1','paddock:theme':th==='dark'?'night':'day',...ls})}; for(const k in o) localStorage.setItem(k,o[k]); } })()`);
 await b.nav(`http://localhost:${port}/`); for(let i=0;i<40;i++){ await b.sleep(300); if(await b.ev("document.readyState==='complete'&&!!document.querySelector('.app>.screen.on')")) break; } await b.sleep(1800);
 const ev=js=>b.ev(`(async()=>{ ${js} })()`);
 const st=()=>b.ev(`(()=>{ const q=[...document.querySelectorAll('.app>.screen.on,.app>.screen.on2')].map(e=>e.id+(e.id==='detail'?'('+e.dataset.slot+','+e.dataset.wr+(e.dataset.wl?'+'+e.dataset.wl:'')+')':'')); return q.join(' | ')+' «'+wideSt.join('>')+'»'; })()`);
 const click=async js=>{ await ev(`const e=${js}; if(!e) throw new Error('no element'); e.click();`); await b.sleep(680); };
 const mouse=(type,x,y)=>b.send('Input.dispatchMouseEvent',{type,x,y,button:type==='mouseMoved'?'left':'left',buttons:type==='mouseReleased'?0:1,clickCount:1});
 return {b,ev,st,click,size,mouse,sleep:b.sleep};
}
const [,,part,port=8351]=process.argv; let bad=0;
const at={rolex:'2027-01-30T14:30:00-05:00',quiet:'2026-12-24T12:00:00-05:00'};
const mk=(o)=>open({port:+port,...o});
const run=async(t)=>({t,is:async(n,want)=>{ const g=await t.st(), ok=want instanceof RegExp?want.test(g):g===want||g.startsWith(want); if(!ok) bad++; console.log(ok?'ok  ':'BAD ',n,ok?'':'→ '+g+'  wanted '+want); },yes:async(n,js)=>{ const v=await t.b.ev(js); if(!v) bad++; console.log(v?'ok  ':'BAD ',n); }});
const tabs=x=>`document.querySelector('#homeTabs [data-t=${x}]')`, btn=(p,q)=>`document.querySelector('#${p} ${q}')`;
const close=async t=>{ await t.size(466,678,84); await t.sleep(900); }, openUp=async t=>{ await t.size(951,669,84); await t.sleep(1300); };
const drag=async(t,x0,x1,{y=350,fast=false,hold=false}={})=>{ await t.mouse('mousePressed',x0,y); const n=fast?4:14; for(let i=1;i<=n;i++){ await t.mouse('mouseMoved',x0+(x1-x0)*i/n,y); await t.sleep(fast?8:16); } if(!hold) { await t.mouse('mouseReleased',x1,y); await t.sleep(1100); } };
if(part==='nav'){ const t=await mk({at:at.rolex}), {is,yes}=await run(t);
 await is('start','home | detail(right,events)');
 await t.click(tabs('seriesList')); await is('series','home | seriesList');
 await t.click(`[...document.querySelectorAll('#champList button')].find(b=>/ndurance/.test(b.textContent))`); await is('endurance','seriesList | catPage');
 await t.click(`[...document.querySelectorAll('#catList button')].find(b=>/IMSA/.test(b.textContent))`); await is('imsa','catPage | series');
 await yes('row outlined',`document.querySelectorAll('#catPage .wopen').length===1`);
 await t.click(`[...document.querySelectorAll('#catList button')].find(b=>/WEC|World Endurance/.test(b.textContent))`); await is('left tap swaps','catPage | series'); await yes('wec now',`curChamp.id==='wec'&&document.querySelector('#catPage .wopen').textContent.includes(curChamp.name)`);

 await t.click(btn('series','.bar .fab')); await is('back right','seriesList | catPage'); await t.click(btn('catPage','.bar .fab')); await is('back','home | seriesList');
 await t.click(tabs('play')); await is('podium','home | play'); await t.click(tabs('home')); await is('home','home | detail(right,events)');
 await t.click(btn('hubView','[data-m=food]')); await is('hub button beside home','detail(both,map)'); await t.sleep(500);
 await t.ev('swipeBack()'); await t.sleep(800); await is('back closes the card or map',/detail\(both,(map|events)\)/); await t.ev('swipeBack()'); await t.sleep(800); await is('then the schedule or home',/events\)/);
 await t.ev('while(wideSt.length>1) swipeBack()'); await t.sleep(900); await is('home again','home | detail(right,events)');
 await t.click(btn('home','.hero')); await is('hero','detail(both,events) «home>detail»');
 await t.click(`document.getElementById('mapTabBtn')`); await is('map','detail(both,map)'); await t.sleep(500);
 await t.click(`document.querySelector('#detail [data-p=pInfo]')`); await is('info','detail(both,info)');
 await t.ev('swipeBack()'); await t.sleep(700); await is('info back → schedule','detail(both,events)');
 await t.click(btn('hubView','.bar .fab')); await is('hub back','home | detail(right');
 await t.click(btn('home','.watchBtn')); await is('watch','home | watch'); await t.click(btn('home','.gear')); await is('settings from left','home | settings');
 await t.click(btn('settings','.litRow')); await yes('settings page',`document.getElementById('settings').dataset.view!=='list'`); await t.click(btn('settings','.bar .fab')); await is('settings list','home | settings'); await t.click(btn('settings','.bar .fab')); await is('settings back','home | detail');
 await t.ev(`wideTap={page:"home"};openPassport()`); await t.sleep(700); await is('passport','home | passport'); await t.click(tabs('board')).catch(()=>{}); await t.ev('while(wideSt.length>1) swipeBack()'); await t.sleep(700);
 await t.ev(`openTrack('sebring','home')`); await t.sleep(1500); await is('other track','detail(both'); await yes('is sebring',`cur.id==='sebring'`); await t.ev('goHome()'); await t.sleep(1800); await is('home gets its own hub back','home | detail(right'); await yes('daytona beside',`cur.id==='daytona'`);
 console.log(JSON.stringify(await t.b.ev('__err'))); }
if(part==='photo'){ const t=await mk({at:at.rolex,ls:{'paddock:photo':'1'}}), {is,yes}=await run(t);
 await t.click(btn('home','.hero')); await t.ev(`const b=document.getElementById('photoTabBtn'); b.hidden=false; b.click()`); await t.sleep(900); await is('photo','detail(both,photo)');
 await t.ev('photoLightMode()'); await t.sleep(1500); await is('sun map: photo left','detail(both,map+photo)');
 await t.ev('photoShow(photoSpots()[0].i)'); await t.sleep(1200); await is('a spot from the left','detail(both,map+photo)');
 await t.ev('swipeBack()'); await t.sleep(900); await is('back','detail(both,photo)'); await t.ev('swipeBack()'); await t.sleep(900); await is('back','detail(both,events)');
 console.log(JSON.stringify(await t.b.ev('__err'))); }
if(part==='fold'){ const t=await mk({at:at.quiet}), {is,yes}=await run(t);
 await is('start','home | detail(right'); await close(t); await is('closed on home','home «'); await openUp(t); await is('open','home | detail(right');
 await t.click(tabs('seriesList')); await t.click(`[...document.querySelectorAll('#champList button')].find(b=>/ndurance/.test(b.textContent))`); await close(t); await is('closed on category','seriesList'); await yes('shows endurance',`document.getElementById('serListTitle').textContent.includes('ndurance')&&!document.getElementById('serCatBack').hidden`); await openUp(t); await is('open','seriesList | catPage');
 await t.click(`[...document.querySelectorAll('#catList button')].find(b=>/IMSA/.test(b.textContent))`); await close(t); await is('closed on imsa','series'); await t.click(btn('series','.bar .fab')); await is('phone back','seriesList'); await openUp(t); await is('open after moving','seriesList | catPage');
 await t.ev(`homeTab('home')`); await t.sleep(700); await t.ev(`wideTap=null;openTrack('daytona','home')`); await t.sleep(900); await is('track','detail(both,events)'); await close(t); await is('closed on hub','detail'); await yes('hub shown',`hubMode&&document.getElementById('pMap').classList.contains('on')`); await openUp(t); await is('open','detail(both,events)');
 await t.click(`document.querySelector('#detail [data-p=pEvents]')`); await close(t); await yes('chosen schedule stays',`document.getElementById('pEvents').classList.contains('on')`); await openUp(t);
 await t.click(`document.getElementById('mapTabBtn')`); await close(t); await yes('chosen map stays',`!hubMode&&document.getElementById('pMap').classList.contains('on')&&document.getElementById('mapWrap').offsetWidth>400`); await t.sleep(400); await openUp(t); await is('open','detail(both,map)'); await t.sleep(400);
 await close(t); await t.ev('goHome()'); await t.sleep(400); await yes('phone: map back to hub','hubMode'); await t.ev('goHome()'); await t.sleep(400); await is('phone: hub back to home','home'); await openUp(t); await is('open','home | detail(right');
 console.log(JSON.stringify(await t.b.ev('__err'))); }
if(part==='track'){ const t=await mk({at:at.rolex}), {is,yes}=await run(t); await t.ev(`AT_TRACK.daytona=true; renderHome(); wideHome()`); await t.sleep(500);
 await is('home at the track','home | detail(right'); await close(t); await is('closing shows the hub','detail'); await yes('daytona hub',`cur.id==='daytona'&&hubMode&&document.getElementById('hubView').offsetWidth>400`); await openUp(t); await is('open: home and hub','home | detail(right');
 await t.click(tabs('seriesList')); await close(t); await is('closing on series','detail'); await openUp(t); await is('open brings series back','home | seriesList');
 await t.ev(`wideTap=null;openTrack('sebring','home')`); await t.sleep(1500); await close(t); await t.sleep(1200); await yes('looking at another track: daytona hub',`cur.id==='daytona'&&hubMode&&document.getElementById('detail').classList.contains('on')`); await openUp(t); console.log('   ',await t.st());
 await t.ev(`homeTab('home')`); await t.sleep(900); await t.click(btn('home','.hero')); await is('open the hub: map beside it','detail(both,map)'); await close(t); await yes('untouched map: hub',`hubMode`); await openUp(t); await is('open','detail(both,map)');
 await t.ev(`setWideRight('events')`); await t.sleep(700); await t.click(`document.getElementById('mapTabBtn')`); await close(t); await yes('map you chose stays',`!hubMode`); await openUp(t);
 console.log(JSON.stringify(await t.b.ev('__err'))); }
if(part==='swipe'){ const t=await mk({at:at.rolex}), {is,yes}=await run(t);
 await yes('no strips on home',`getComputedStyle(document.getElementById('gripFold')).display==='none'`);
 await t.click(tabs('seriesList')); await t.click(`document.querySelector('#champList button')`); await is('there','seriesList | catPage');
 await drag(t,470,700,{hold:true}); await yes('held: right page follows',`Math.abs(document.getElementById('catPage').getBoundingClientRect().left-(475.5+230))<26`); await t.mouse('mouseReleased',700,350); await t.sleep(1100); await is('let go past the point','home | seriesList');
 await t.click(`document.querySelector('#champList button')`); await drag(t,470,560); await is('let go early: stays','seriesList | catPage'); await yes('clean',`!wideRun.length&&!document.querySelector('.wgo')`);
 await drag(t,470,570,{fast:true}); await is('flick','home | seriesList'); await t.click(`document.querySelector('#champList button')`); await drag(t,5,420); await is('from the left edge','home | seriesList');
 await drag(t,5,420); await is('to home','home | detail(right'); await t.click(btn('home','.hero')); await t.click(`document.getElementById('mapTabBtn')`); await t.sleep(400); await drag(t,470,640,{hold:true}); await t.mouse('mouseReleased',640,350); await t.sleep(1000); await is('map part way',/detail\(both/); await t.ev(`setWideRight('map')`); await t.sleep(700); await drag(t,470,800); await is('map swiped off','detail(both,events)'); await drag(t,470,800); await is('hub swiped to home','home | detail(right');
 await t.click(tabs('seriesList')); await t.click(`document.querySelector('#champList button')`); await t.mouse('mousePressed',478,37); await t.mouse('mouseReleased',478,37); await t.sleep(700); console.log('   tap on the strip:',await t.st());
 console.log(JSON.stringify(await t.b.ev('__err'))); }
console.log(part,bad?bad+' BAD':'all ok'); process.exit(bad?1:0);
