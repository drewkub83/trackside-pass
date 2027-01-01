// Dress rehearsal of the Rolex 24 weekend: the real app in headless Chrome with a pretend clock, as the iPhone app (stand-in plugins, nothing is sent: every https address is blocked).
//   node tools/rehearse_rolex.mjs [moment...]      no names = all of them, about 5 seconds each; `list` names them
//   JOBS=6 (browsers at once)  TZ_PHONE=America/Los_Angeles  TH=dark  SIZE=951x669  NET=offline|slow  AT=home (phone not at the track)  SHOTS=<folder>  SAY=1 (print what each screen says)  PORT, CDP_PORT
// Results and clocks exist only inside the pretend browser. Prints ok or BAD per moment and exits 1 on a BAD. Needs Chrome, so it is not one of the test_ files.
import {launch} from './track-data/headless_chrome.mjs'; import {fileURLToPath} from 'node:url'; import fs from 'node:fs'; import http from 'node:http'; import {gzipSync} from 'node:zlib'; import path from 'node:path'; import {stripTypeScriptTypes} from 'node:module'; import {spawn} from 'node:child_process';
const E=process.env, R=fileURLToPath(new URL('..',import.meta.url)), PORT=+(E.PORT||8361), [W,H]=(E.SIZE||'375x812').split('x').map(Number), ZONE=E.TZ_PHONE||'America/New_York', HERE=E.AT!=='home';
const T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2'};
// moment: [time at the track, words]; see CHECK below for what must be true then
const M={
 'roar-eve':'01-21T18:00','roar-fri':'01-22T12:00','roar-sat':'01-23T14:50','roar-end':'01-24T20:00','roar-mon':'01-25T09:00',
 'tue':'01-26T12:00','wed-eve':'01-27T18:00','thu-am':'01-28T07:30','thu-on':'01-28T10:30','thu-gap':'01-28T12:40','thu-quali':'01-28T14:35','thu-quali2':'01-28T14:42','thu-late':'01-28T17:00','thu-night':'01-28T22:00',
 'fri-am':'01-29T08:00','fri-race':'01-29T14:30','fri-end':'01-29T17:40','fri-after':'01-29T17:50','fri-night':'01-29T21:00',
 'sat-am':'01-30T08:00','sat-grid':'01-30T12:30','sat-soon':'01-30T13:30','start':'01-30T13:41','sat-eve':'01-30T19:00','2358':'01-30T23:58',
 '0001':'01-31T00:01','sun-3am':'01-31T03:00','sun-am':'01-31T08:00','sun-soon':'01-31T13:35','finish':'01-31T13:41','finish-res':'01-31T14:30','sun-eve':'01-31T20:00','sun-eve-res':'01-31T20:00','mon-early':'02-01T05:30','mon-am':'02-01T09:00','mon-am-res':'02-01T09:00','tue-after-res':'02-02T12:00'};
const want=process.argv.slice(2); if(want[0]==='list'){ console.log(Object.entries(M).map(x=>x.join('  ')).join('\n')); process.exit(0); }
const names=want.length?want:Object.keys(M);
if(names.length>1&&!E.CHILD){   // six at a time, each with its own browser and ports; printed in order
 const N=Math.min(+(E.JOBS||6),names.length), run=k=>new Promise(r=>{ let t=''; const c=spawn(process.execPath,['--no-warnings',fileURLToPath(import.meta.url),...names.filter((x,i)=>i%N===k)],{env:{...E,CHILD:'1',PORT:PORT+k,CDP_PORT:+(E.CDP_PORT||9361)+k}}); c.stdout.on('data',d=>t+=d); c.stderr.on('data',d=>t+=d); c.on('close',code=>r({t,code})); });
 const out=await Promise.all([...Array(N).keys()].map(run)), parts={}; let loose='';
 for(const o of out) for(const x of o.t.split(/^(?=@@)/m)){ const m=/^@@(\S+)\n/.exec(x); if(m) parts[m[1]]=x.slice(m[0].length); else loose+=x; }
 for(const n of names) process.stdout.write(parts[n]||`BAD  ${n}: no answer\n`); if(loose) process.stdout.write(loose);
 process.exit(out.some(o=>o.code)||names.some(n=>!parts[n])?1:0);
}
// what must be true: [moments, screen, pattern, must not match]. Words that name a day count on the phone's own calendar are only checked with the phone on track time
const RACE=['start','sat-eve','2358','0001','sun-3am','sun-am','sun-soon'], OVER=['finish','sun-eve','mon-early'], NY=ZONE==='America/New_York';
const CHECK=[[RACE,'hub',/^On track now \/ Rolex 24 At Daytona/],[RACE,'pill',/^On track[ \/]*Rolex 24/],[RACE,'sched',/Rolex 24 At Daytona \/ On track now/],
 [OVER,'hub',/^Weekend complete.*Next IMSA WeatherTech.*Twelve Hours of Sebring.*results to come \/ IMSA WeatherTech/],[['finish','sun-eve'],'home',/Happening now/,true],
 [['finish-res','sun-eve-res','mon-am-res','tue-after-res'],'hub',/Finished Sunday.*Alpha1.*Next: Mobil 1 Twelve Hours of Sebring/],[['fri-race','fri-end'],'hub',/^On track now \/ Pilot Challenge/],[['thu-quali'],'hub',/^On track now \/ WeatherTech \(GTD PRO\)/],
 [['roar-end'],'pill',/Rolex 24 At Daytona/,true],[['roar-end'],'hub',/Next here: Rolex 24/],[['thu-late','thu-night','fri-am'],'watch',/HSR/,true],
 ...(NY?[[['tue','wed-eve'],'home',/Rolex 24 At Daytona \/ IMSA/],[['tue','wed-eve'],'hub',/^Rolex 24 At Daytona.*First on track/]]:[])];
const G=(h,l)=>({h,winner:l[0],podium:l.slice(1,3),order:l.map((x,i)=>`${i+1}. ${x}`)});
const line=(n,c)=>`#${n} Stand-in Team ${n} ${c} — Test Alpha${n}, Test Bravo${n}, Test Charlie${n}, Test Delta${n}`;
const STAND_IN={t:'daytona',d:'2027-01-28',s:'weathertech',event:'Rolex 24 At Daytona',groups:[['GTP',[1,2,3,4,5,6]],['LMP2',[11,12,13,14]],['GTD PRO',[21,22,23,24]],['GTD',[31,32,33,34]]].map(([h,n])=>G(h,n.map(x=>line(x,h))))};
let slow=false;   // NET=slow: each file waits 0.6 s and then comes at 50 KB a second, for the page and its service worker alike
http.createServer((q,s)=>{ const p=decodeURIComponent(new URL(q.url,'http://x').pathname), f=path.join(R,p==='/'?'index.html':p); if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){ s.statusCode=404; return s.end(); } const z=gzipSync(fs.readFileSync(f)); s.setHeader('content-type',T[path.extname(f)]||'application/octet-stream'); s.setHeader('content-encoding','gzip'); setTimeout(()=>s.end(z),slow?600+z.length/50:0); }).listen(PORT,'127.0.0.1');
globalThis.Deno={env:{get:()=>''},serve(){}}; const {trackPlan,liveState}=await import('data:text/javascript,'+encodeURIComponent(stripTypeScriptTypes(fs.readFileSync(path.join(R,'supabase/functions/push/index.ts'),'utf8'))));
const DAYTONA=fs.readFileSync(path.join(R,'data/daytona.js'),'utf8');
let bad=0; const b=await launch(W,H); let old=null;
const until=async(js,ms)=>{ for(const t0=Date.now();Date.now()-t0<ms;){ if(await b.ev(js)===true) return; await b.sleep(80); } };
// the saved spot and the directions, at every car park and camp: each place can be reached, the whole route shows above the card (the longest, over a mile, as far as the map zooms out), and you stay in sight while walking, whichever way the phone is turned
async function walking(js){
 const out=[], still=async()=>{ await b.sleep(250); await until('anim===0',5000); await b.sleep(60); }, see=()=>js(`const g=document.getElementById('mapSvg').getScreenCTM(), st=document.getElementById('sheet').getBoundingClientRect().top; return [routePts[0],routePts.at(-1)].map(([x,y])=>{ const X=x*g.a+y*g.c+g.e, Y=x*g.b+y*g.d+g.f; return X>0&&X<innerWidth&&Y>50&&Y<st; })`);
 await js(`await openTrack('daytona','home'); leaveHub(); stopGps(); await new Promise(r=>setTimeout(r,400))`);
 const lots=await js(`return cur.pois.filter(p=>p.k==='park'||p.k==='camp').map(p=>({n:p.n,x:p.x,y:p.y}))`); if(!lots||lots.length<20) return ['no car parks on the map'];
 for(const l of lots){ const no=await js(`userPos=null; setSpot(${l.x},${l.y}); return cur.pois.filter(p=>p.k!=='cross'&&walkMetresTo(p.x,p.y)===null).map(p=>p.n)`); if(no.length) out.push(`no way from ${l.n} to ${no}`); }
 for(const l of lots.filter((x,i)=>i%5===0)) for(const [x,y] of [[136,-256],[-100,200]]){ const say=w=>out.push(`${w}, to ${l.n} from ${x},${y}`);
  await js(`userPos={x:${x},y:${y},inside:true}; setSpot(${l.x},${l.y}); routeToSpot()`); await still(); const q=await see(); if(!q[0]) say('you are hidden before walking'); if(!q[1]&&!await js(`return view[2]>=limits.maxW*.99`)) say('the far end is hidden');
  await js(`toggleWalking()`); await still(); if(!(await see())[0]) say('you are hidden');
  if(x>0) for(const h of [90,180,270]){ await js(`devHeading=${h}; updateHeading()`); await still(); if(!(await see())[0]) say('you are hidden facing '+h); }
  await js(`endDirections()`); }
 await js(`forgetSpot(); return 1`); return out;
}
for(const m of names){
 const iso='2027-'+M[m]+':00-05:00';
 await b.send('Network.enable'); await b.send('Network.setBlockedURLs',{urls:['https://*','wss://*']});
 await b.send('Emulation.setTimezoneOverride',{timezoneId:ZONE});
 await b.send('Browser.grantPermissions',{origin:`http://localhost:${PORT}`,permissions:['geolocation']}); await b.send('Emulation.setGeolocationOverride',HERE?{latitude:29.1866,longitude:-81.0705,accuracy:12}:{latitude:39.77,longitude:-86.16,accuracy:12});
 if(old){ await b.send('Page.removeScriptToEvaluateOnNewDocument',{identifier:old}); await b.send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1}); }
 const r=await b.pre(`(()=>{ window.__at='${m}'; window.__err=[]; addEventListener('error',e=>e.message&&__err.push(e.message+' '+(e.filename||'').split('/').pop()+':'+e.lineno)); addEventListener('unhandledrejection',e=>__err.push('rej '+(e.reason&&e.reason.stack||e.reason)));
  const R=Date,off=R.parse('${iso}')-R.now(); function D(...a){ if(!new.target) return new R(R.now()+off).toString(); return a.length?new R(...a):new R(R.now()+off); } D.now=()=>R.now()+off; D.UTC=R.UTC; D.parse=R.parse; D.prototype=R.prototype; window.Date=D;
  if('${m}'.endsWith('-res')){ const F=window.fetch; window.fetch=(u,o)=>String(u).startsWith('data/results.js?')?Promise.reject(new Error('stand-in results')):F(u,o); }   // the real file, arriving late, would wipe the stand-in result
  window.__card=null; window.__alerts=[];
  const LN={getPending:async()=>({notifications:__alerts.slice()}),cancel:async o=>{ const x=new Set(o.notifications.map(n=>n.id)); __alerts=__alerts.filter(n=>!x.has(n.id)); },checkPermissions:async()=>({display:'granted'}),requestPermissions:async()=>({display:'granted'}),schedule:async o=>{ __alerts.push(...o.notifications); },addListener(){}};
  const LS={supported:async()=>({ok:true,push:true,pushStart:true,auto:true}),sync:async c=>{ if(c.onlyUpdate&&!__card) return {state:'none'}; __card=c; return {state:'started'}; },end:async()=>{ __card=null; },configure:async()=>{},arrived:async()=>{},departed:async()=>{ __card=null; },autoStatus:async()=>({location:'always'}),addListener(){}};
  window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'ios',Plugins:{LocalNotifications:LN,LiveSession:LS}};
  if(sessionStorage.__s!=='${m}'){ localStorage.clear(); sessionStorage.__s='${m}'; sessionStorage.setItem('tsp_boot','1'); const o={'paddock:onboarded':'1','paddock:liveAuto':'1','paddock:theme':'${E.TH==='dark'?'night':'day'}','paddock:raceWeekShown':'["daytona|2027-01-28|Rolex 24 At Daytona"]','paddock:going':'["daytona|2027-01-28|Rolex 24 At Daytona"]','paddock:alertsSeen':'1'}; for(const k in o) localStorage.setItem(k,o[k]); } })()`); old=r.result.identifier;
 slow=false; const load=async()=>{ await b.send('Page.navigate',{url:'about:blank'}); await b.send('Page.navigate',{url:`http://localhost:${PORT}/`}); await until("window.__at==='"+m+"'&&document.readyState==='complete'&&typeof TRACKS!=='undefined'&&!!document.querySelector('.app>.screen.on')",60000); await until('__alerts.length>0',900); await b.sleep(500); };
 await load();
 if(E.NET==='offline'){ await b.ev(`navigator.serviceWorker.ready.then(()=>new Promise(r=>setTimeout(r,2500)))`); await b.ev(`openTrack('daytona','home')`); await b.sleep(1500); await b.send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:-1,uploadThroughput:-1}); await load(); }
 if(E.NET==='slow'){ slow=true; await load(); }   // the app was opened before on good signal; the map was not
 if(m.endsWith('-res')) await b.ev(`RESULTS.push(${JSON.stringify(STAND_IN)}); renderHome(); if(hubMode) renderHub()`);
 const js=x=>b.ev(`(async()=>{ ${x} })()`), txt=id=>js(`const e=document.getElementById('${id}'); return e?e.innerText.replace(/\\s*\\n\\s*/g,' / ').trim():''`), shot=async n=>{ if(E.SHOTS){ fs.mkdirSync(E.SHOTS,{recursive:true}); await b.shot(path.join(E.SHOTS,`${m}-${n}.png`)); } };
 let walk=[]; const o={first:await js(`return [...document.querySelectorAll('.app>.screen.on')].map(e=>e.id).join()`)};
 await js(`closeInfo&&closeInfo(); homeTab('home'); await new Promise(r=>setTimeout(r,120)); renderHome()`); await b.sleep(150); o.home=await txt('home'); await shot('home');
 await js(`await openTrack('daytona','home'); await new Promise(r=>setTimeout(r,350))`); o.hub=await txt('hubBody'); o.pill=await js(`const p=document.getElementById('nowPill'); return p.hidden?'':p.innerText.replace(/\\n/g,' / ')`); await shot('hub');
 await js(`showNowSession(); await new Promise(r=>setTimeout(r,150))`); o.sched=await txt('schedSection'); o.day=await js(`return schedDay`); o.nowRows=await js(`return [...document.querySelectorAll('#schedList .sess.live')].map(e=>e.innerText.replace(/\\s*\\n\\s*/g,' / '))`); await shot('sched');
 await js(`goHome(); openWatch(); await new Promise(r=>setTimeout(r,150))`); o.watch=await txt('watch'); await shot('watch');
 o.card=await js(`return __card&&{n:__card.sessionName,live:__card.live,end:new Date(__card.endMs).toISOString(),next:__card.nextName}`);
 const now=Date.parse(iso), p=trackPlan(DAYTONA,now), s=p&&liveState(p.plan,now); o.server=s&&{n:s.state.sessionName,live:s.state.live,end:new Date((s.state.end+978307200)*1000).toISOString(),next:s.state.nextName};
 o.alerts=await js(`return __alerts.slice().sort((a,b)=>a.schedule.at-b.schedule.at).map(n=>n.id+' '+new Date(n.schedule.at).toLocaleString('en-US',{timeZone:'America/New_York',weekday:'short',month:'numeric',day:'numeric',hour:'numeric',minute:'2-digit'})+' | '+n.title+' | '+n.body)`);
 if(m==='sat-am'&&HERE&&W<700) walk=await walking(js);
 o.err=await b.ev('__err'); o.wide=await js(`return document.documentElement.scrollWidth-innerWidth`);
 const miss=CHECK.filter(([ms,k,re,not])=>ms.includes(m)&&re.test(o[k])===!!not).map(c=>`${c[1]} ${c[3]?'must not say':'should say'} ${c[2]}: ${String(o[c[1]]).slice(0,160)}`);
 miss.push(...walk); if(o.err.length) miss.push('errors '+o.err.join('; ')); if(o.wide>0) miss.push('wider than the screen by '+o.wide);
 if(HERE&&JSON.stringify(o.card)!==JSON.stringify(o.server)) miss.push('the phone and the server disagree on the lock screen card: '+JSON.stringify([o.card,o.server])); if(!HERE&&o.card) miss.push('a card away from the track');
 console.log('@@'+m); console.log(miss.length?'BAD  '+m+'\n     '+miss.join('\n     '):'ok   '+m); if(miss.length) bad++; if(E.SAY){ console.log('\n=== '+m+' '+M[m]); for(const k in o) console.log(k.padEnd(7),typeof o[k]==='string'?o[k]:k==='alerts'?'\n   '+o[k].join('\n   '):JSON.stringify(o[k])); }
}
b.close();
process.exit(bad?1:0);
