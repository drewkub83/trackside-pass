/* Store screenshots of the real app at a pretend moment (start the preview server first; needs Google Chrome). Run from the project folder:
     node tools/store_shots.mjs <night|day> <width> <height> <out folder> <scene...>      CDP_PORT=93xx to run several at once
   Sizes, saved at 3x: 440 956 (iPhone 6.9 inch), 402 874 (6.3 inch), 432 864 (Google Play, its 2:1 limit).
   1.1 set: night home map watch, day hubabu podium photo passport. Past weekends get the weather reported then; the Passport stamps are a sample. */
import {launch} from './track-data/headless_chrome.mjs'; import fs from 'node:fs';
const [,,th,W,H,out,...names]=process.argv; fs.mkdirSync(out,{recursive:true});
const STAMPS=`(()=>{ const want=['daytona','sebring','road-atlanta','long-beach','watkins-glen','indianapolis','cota','spa-francorchamps','le-mans','monza','silverstone','barber']; const p={stamps:[],unlocked:{}}; for(const id of want){ const t=TRACKS.find(x=>x.id===id); if(!t) continue; const e=t.events.filter(e=>e.d<'2026-12-20').slice(-1)[0]; if(e) p.stamps.push({t:id,ev:e.d,day:e.d,at:Date.parse(e.d+'T16:00:00Z')}); } ppEvaluate(p); ppSave(p); })()`;
const FRAME=`document.getElementById('wxBtn').hidden=true; for(let n=0;n<8;n++){ const v=document.getElementById('mapSvg'), q=()=>document.querySelector('#routeLayer .route').getBoundingClientRect(), r=q(), k=Math.max(r.width/(${W}*.62),r.height/(${H}*.36)); view=[view[0]+view[2]*(1-k)/2,view[1]+view[3]*(1-k)/2,view[2]*k,view[3]*k]; applyView(); await new Promise(r=>setTimeout(r,120)); const m=v.getScreenCTM().inverse(), t=q(), a=new DOMPoint(t.x+t.width/2,t.y+t.height/2).matrixTransform(m), b=new DOMPoint(${W}*.43,${H}*.33).matrixTransform(m); view=[view[0]+a.x-b.x,view[1]+a.y-b.y,view[2],view[3]]; applyView(); await new Promise(r=>setTimeout(r,120)); }`;
const NORES=`for(let i=RESULTS.length-1;i>=0;i--){ const x=RESULTS[i]; if(x.t==='yas-marina'&&x.d==='2026-12-04'&&x.s==='f1') RESULTS.splice(i,1); }`;   /* before the race there is no result yet */
const S={
 home:['2027-01-30T14:30:00-05:00',`renderHome();showScreen('home')`],
 hubabu:['2026-12-06T07:30:00-05:00',`(async()=>{await openTrack('yas-marina'); document.getElementById('hubTabBtn').click();})()`],
 map:[th==='night'?'2027-01-30T20:30:00-05:00':'2027-01-30T14:30:00-05:00',`(async()=>{await openTrack('daytona'); document.getElementById('mapTabBtn').click(); await new Promise(r=>setTimeout(r,1200)); selectPoi(${process.env.POI||90}); await new Promise(r=>setTimeout(r,500)); startDirections(); await new Promise(r=>setTimeout(r,800)); ${FRAME} })()`],
 podium:['2026-12-06T07:30:00-05:00',`(async()=>{await openTrack('yas-marina'); document.getElementById('hubTabBtn').click(); await new Promise(r=>setTimeout(r,800)); openGame(); for(const n of ['3','12','6']) gamePick(n); })()`],
 watch:['2026-11-20T18:00:00-05:00',`openWatch()`],
 photo:['2027-01-30T10:30:00-05:00',`(async()=>{ LSset(K.photo,'1'); photoApply(); await openTrack('daytona'); const b=document.getElementById('photoTabBtn'); b.hidden=false; b.click(); await new Promise(r=>setTimeout(r,500)); setPhotoWhen('pm'); })()`],
 passport:['2026-12-24T10:00:00-05:00',`${STAMPS}; openPassport()`],
};
const b=await launch(+W,+H); await b.send('Emulation.setTimezoneOverride',{timezoneId:'America/New_York'});
let prev=null;
for(const n of names){ const [at,js]=S[n];
  if(prev) await b.send('Page.removeScriptToEvaluateOnNewDocument',{identifier:prev});
  const r=await b.pre(`(()=>{ const R=Date, off=R.parse('${at}')-R.now(); function D(...a){ if(!new.target) return new R(R.now()+off).toString(); return a.length?new R(...a):new R(R.now()+off); } D.now=()=>R.now()+off; D.UTC=R.UTC; D.parse=R.parse; D.prototype=R.prototype; window.Date=D;
  const F=window.fetch.bind(window); window.fetch=async(u,o)=>{ const q=String(u&&u.url||u); if(/weather\\?lat/.test(q)) throw new Error('use the direct source'); if(!q.includes('open-meteo')) return F(u,o); if('${at}'>'2026-12-24') throw new Error('no forecast yet');
    const j=await (await F(q+'&past_days=40')).json(), h=j.hourly, off2=j.utc_offset_seconds||0, key=new R(D.now()+off2*1000).toISOString().slice(0,13), i=h?h.time.findIndex(t=>t.slice(0,13)===key):-1;
    if(i<0) throw new Error('no reading'); for(const k in j.current) if(h[k]) j.current[k]=h[k][i]; j.current.time=h.time[i]; window.__wx=JSON.stringify(j.current); return new Response(JSON.stringify(j)); };
  try{ localStorage.clear(); localStorage.setItem('paddock:onboarded','1'); localStorage.setItem('paddock:theme','${th}'); }catch(e){} })()`);
  prev=r.result.identifier; await b.nav('http://localhost:8080/');
  await b.ev(NORES); await b.ev(`document.documentElement.style.setProperty('scroll-behavior','auto'); try{obClose()}catch(e){}; document.querySelectorAll('.rwk,.raceweek,#raceWeek').forEach(x=>x.remove())`); await b.sleep(400);
  const e=await b.ev(`(async()=>{ try{ await ${js.replace(/^\(\(\)=>/,'(()=>').includes(';')&&!js.startsWith('(async')?`(async()=>{${js}})()`:js}; return 'ok' }catch(e){ return String(e.stack||e) } })()`);
  await b.ev(`document.querySelectorAll('.toast,#toast').forEach(x=>x.style.visibility='hidden')`); await b.sleep(2500); await b.shot(`${out}/${n}-${th}.png`); console.log(n,th,e,await b.ev(`(window.__f||'')+' '+(window.__wx||'')+' '+document.documentElement.getAttribute('data-theme')+' '+[...document.querySelectorAll('.screen.on')].map(x=>x.id)`)); }
b.close(); process.exit(0);
