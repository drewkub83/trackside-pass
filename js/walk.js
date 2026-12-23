/* ---- Walking at the track (Dec 15 2026): steps, distance and floors from Apple Health, counted only while you were at a track ----
   iPhone app only (window.Capacitor.Plugins.Walk, ios/App/App/WalkPlugin.swift): everywhere else nothing shows. Times at the track come from the
   phone's arrivals and departures ("Always" location), or from hours typed on the weekend in My races, which win. Everything here stays on this phone:
   not in the account, the passport sync or the backup code (the walking stamps are deliberately NOT passport badges, which are synced). */
/* the walking badges live in the Passport (PP_GLOBAL in js/passport.js: walk1, walk5, walk50, walk100) and unlock from walkStats(); only the fact that one was earned syncs with the account, never the numbers. */
const WALK_GOALS=[["walk1","Walk the Lap","laps",1],["walk5","Five Laps","laps",5],["walk50","50 km Year","m",50000],["walk100","100 km Year","m",100000]];
function walkPlugin(){ const c=window.Capacitor; return (c&&c.isNativePlatform&&c.isNativePlatform()&&c.Plugins&&c.Plugins.Walk)||null; }
function walkLoad(){ let o={}; try{ o=JSON.parse(LSget(K.walk,"{}"))||{}; }catch(e){} o.w=o.w||{}; o.visits=o.visits||[]; return o; }
function walkSave(o){ try{ LSset(K.walk,JSON.stringify(o)); }catch(e){} }
const walkHas=key=>{ const r=walkLoad().w[key]; return !!(r&&r.m>0); };

/* ---- where the tracks are: a circle round the circuit with room to spare for car parks and camping ---- */
function walkCircle(t){
  if(!t.geo||!t.vb||!t.path) return null;
  const n=(t.path.match(/-?\d+(\.\d+)?/g)||[]).map(Number); let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;
  for(let i=0;i+1<n.length;i+=2){ x0=Math.min(x0,n[i]); x1=Math.max(x1,n[i]); y0=Math.min(y0,n[i+1]); y1=Math.max(y1,n[i+1]); }
  const g=t.geo,v=t.vb, ll=(x,y)=>({lat:g.n-(y-v[1])/v[3]*(g.n-g.s), lng:g.w+(x-v[0])/v[2]*(g.e-g.w)}), mid=ll((x0+x1)/2,(y0+y1)/2), a=ll(x0,y0), b=ll(x1,y1);
  const half=Math.hypot((b.lat-a.lat)*111320,(b.lng-a.lng)*111320*Math.cos(mid.lat*Math.PI/180))/2;
  return {lat:mid.lat,lng:mid.lng,radius:Math.round(Math.min(9000,Math.max(3000,half+2500)))};
}
function walkPlaces(){
  const today=localToday(), out=[];
  TRACKS.forEach(t=>{ const windows=(t.events||[]).filter(e=>eventEnd(e)>=addDays(today,-1)&&e.d<=addDays(today,30)).map(e=>[+localToDate(e.d,"00:00",t.tz),+localToDate(addDays(eventEnd(e),1),"00:00",t.tz)]);
    const c=windows.length&&walkCircle(t); if(c) out.push({id:t.id,...c,windows}); });
  const test=walkLoad().test; if(test){ const now=Date.now(); return [{id:"yas-marina",lat:test.lat,lng:test.lng,radius:200,windows:[[now-864e5,now+2*864e5]]},...out.filter(p=>p.id!=="yas-marina")]; }
  return out;
}
async function walkSetup(){ const P=walkPlugin(); if(!P) return; const on=!!walkLoad().on; try{ await P.configure({on,places:on?walkPlaces():[]}); }catch(e){} }

/* ---- the times that count, and adding them up ---- */
const walkDays=e=>{ const out=[]; for(let d=e.d;d<=eventEnd(e)&&d<=localToday();d=addDays(d,1)) out.push(d); return out; };
function walkMerge(list){ const s=list.filter(x=>x[1]>x[0]).sort((a,b)=>a[0]-b[0]), out=[]; s.forEach(x=>{ const l=out[out.length-1]; if(l&&x[0]<=l[1]) l[1]=Math.max(l[1],x[1]); else out.push(x.slice()); }); return out; }
function walkIntervals(t,e,rec,visits){
  const now=Date.now(), days=walkDays(e); if(!days.length) return [];
  if(rec&&rec.hours){ const [from,to]=rec.hours;
    return walkMerge((rec.days||days).filter(d=>days.includes(d)).map(d=>[+localToDate(d,from,t.tz),Math.min(now,+localToDate(to>from?d:addDays(d,1),to,t.tz))])); }
  const a0=+localToDate(e.d,"00:00",t.tz), a1=+localToDate(addDays(eventEnd(e),1),"00:00",t.tz);
  return walkMerge(visits.filter(v=>v.t===t.id&&v.a<a1&&(v.b||now)>a0).map(v=>[Math.max(v.a,a0),Math.min(v.b||now,a1,now)]));
}
let walkBusy=null;
/* the times that count cut at midnight at the track: [[day, [[from, to], ...]], ...] */
function walkByDay(iv,tz){
  const out=[]; if(!iv.length) return out; const last=new Date(iv[iv.length-1][1]-1).toLocaleDateString("en-CA",{timeZone:tz});
  for(let d=new Date(iv[0][0]).toLocaleDateString("en-CA",{timeZone:tz});d<=last;d=addDays(d,1)){ const a=+localToDate(d,"00:00",tz), b=+localToDate(addDays(d,1),"00:00",tz);
    const cut=iv.map(x=>[Math.max(x[0],a),Math.min(x[1],b)]).filter(x=>x[1]>x[0]); if(cut.length) out.push([d,cut]); }
  return out;
}
/* steps, metres and floors, each day (dd) and together */
async function walkTotals(P,iv,tz){
  const r={s:0,m:0,f:0,dd:{}};
  for(const [d,cut] of walkByDay(iv,tz)){ const x=await P.totals({intervals:cut}), n=[Math.round(x.steps),Math.round(x.meters),Math.round(x.floors)]; r.dd[d]=n; r.s+=n[0]; r.m+=n[1]; r.f+=n[2]; }
  return r;
}
/* reads the arrivals, then works out each weekend that has times: the recent ones again (a watch can hand its steps over late), older ones once */
function walkRefresh(only){
  if(walkBusy&&!only) return walkBusy;
  const run=async()=>{ const P=walkPlugin(); if(!P||!walkLoad().on) return;
    let visits=null; try{ visits=(await P.visits()).visits||[]; }catch(e){}
    const st=walkLoad(); if(visits){ st.visits=visits; walkSave(st); }
    const recent=addDays(localToday(),-21), list=[];
    TRACKS.forEach(t=>(t.events||[]).forEach(e=>{ if(e.d>localToday()) return; const key=t.id+"|"+e.d; if(only&&key!==only) return; const rec=st.w[key];
      const iv=walkIntervals(t,e,rec,st.visits); if(!iv.length){ if(rec&&!rec.hours&&eventEnd(e)>=recent&&visits) list.push({key,iv:null}); return; }
      if(!only&&rec&&rec.at&&eventEnd(e)<recent) return; list.push({key,iv}); }));
    for(const x of list){ let r=null; if(x.iv){ try{ r=await walkTotals(P,x.iv,(TRACKS.find(t=>t.id===x.key.split("|")[0])||{}).tz); }catch(e){ continue; } }
      const s=walkLoad(), old=s.w[x.key]||{}; if(r) s.w[x.key]=Object.assign({},old,r,{at:Date.now()}); else delete s.w[x.key]; walkSave(s); }
    if(!only||only==="test") await walkTestCount(P);
    walkBadges();
  };
  walkBusy=run().catch(()=>{}).then(()=>{ walkBusy=null; walkNowDraw(); }); return walkBusy;
}

/* ---- words and numbers ---- */
function walkDist(m){ return distUnits()==="metric"?`${(m/1000).toFixed(1)} km`:`${(m/1609.344).toFixed(1)} miles`; }
function walkLapM(t){ const s=String(t&&t.length||""), km=/([\d.]+)\s*km/.exec(s), mi=/([\d.]+)\s*mi/.exec(s); return km?+km[1]*1000:mi?+mi[1]*1609.344:0; }
function walkLapWords(m,t){ const lap=walkLapM(t); if(!lap||!m) return ""; const n=m/lap, v=n>=9.95?String(Math.round(n)):n.toFixed(1).replace(/\.0$/,""); return n<.05?"":`${v} ${v==="1"?"lap":"laps"} of ${t.short}`; }
function walkFavs(){ try{ return JSON.parse(LSget(K.favTracks,"[]")).filter(id=>TRACKS.some(t=>t.id===id)); }catch(e){ return []; } }
function walkToggleFav(id){ const l=walkFavs(), i=l.indexOf(id); if(i<0) l.push(id); else l.splice(i,1); try{ LSset(K.favTracks,JSON.stringify(l)); }catch(e){} }
/* everything walked at race weekends in one year, and the same distance as laps of your favorite tracks (or the one you walked most at) */
function walkYear(Y){
  const st=walkLoad(); let m=0,s=0,f=0,n=0; const per={}; const best=[];
  const until={};   /* two events sharing days at one track (the Rolex 24 and HSR) saw the same walking: count it once */
  Object.keys(st.w).sort().forEach(k=>{ const r=st.w[k], [id,d]=k.split("|"); if(String(d).slice(0,4)!==String(Y)||!(r.m>0)) return;
    const ev=((TRACKS.find(x=>x.id===id)||{}).events||[]).find(e=>e.d===d), shared=until[id]&&d<=until[id]; if(!until[id]||eventEnd(ev||{d})>until[id]) until[id]=eventEnd(ev||{d}); if(shared) return; m+=r.m; s+=r.s||0; f+=r.f||0; n++; per[id]=(per[id]||0)+1; const t=TRACKS.find(x=>x.id===id); if(t&&walkLapM(t)) best.push(r.m/walkLapM(t)); });
  let ids=walkFavs().slice(0,3); if(!ids.length){ const top=Object.keys(per).sort((a,b)=>per[b]-per[a])[0]; if(top) ids=[top]; }
  const lapT=ids.map(id=>TRACKS.find(t=>t.id===id)).filter(t=>t&&walkLapWords(m,t)), laps=lapT.map(t=>walkLapWords(m,t));   /* lapT: the tracks behind laps, for the season card */
  return {m,s,f,n,laps,lapT,best:best.length?Math.max(...best):0};
}
/* what the badges look at: the most laps of one circuit walked in a single weekend, and the most walked in a calendar year */
function walkStats(){
  const st=walkLoad(); let laps=0, year=0; const ys=new Set();
  Object.keys(st.w).forEach(k=>{ const r=st.w[k], [id,d]=k.split("|"); ys.add(String(d).slice(0,4)); const t=TRACKS.find(x=>x.id===id); if(t&&walkLapM(t)&&r.m>0) laps=Math.max(laps,r.m/walkLapM(t)); });
  ys.forEach(y=>{ year=Math.max(year,walkYear(y).m); }); return {laps,year};
}
/* the track of the first weekend that reached this many laps (from this phone's walking data, so another phone or a friend sees "Trackside Pass") */
function walkFirstTrack(n){
  const w=walkLoad().w; let best=null;
  Object.keys(w).forEach(k=>{ const [id,d]=k.split("|"), t=TRACKS.find(x=>x.id===id); if(t&&walkLapM(t)&&w[k].m/walkLapM(t)>=n&&(!best||d<best.d)) best={d,t}; });
  return best&&best.t;
}
/* a newly reached goal unlocks its badge (with the stamp animation) and syncs the passport */
function walkBadges(){
  if(typeof ppOn!=="function"||!ppOn()||typeof ppEvaluate!=="function") return;
  const pp=ppLoad(), fresh=ppEvaluate(pp); if(!fresh.length) return; ppSave(pp); renderPassportCard(); setTimeout(()=>ppEnqueue(fresh),900); if(typeof acctPassportSync==="function") acctPassportSync();
}
/* the next goal not yet reached, for the card */
function walkNext(){
  const s=walkStats(), un=ppLoad().unlocked, g=WALK_GOALS.find(x=>!un[x[0]]); if(!g) return null;
  const have=g[2]==="laps"?s.laps:s.year; return {name:g[1],pct:Math.min(1,have/g[3]),text:g[2]==="laps"?`${Math.min(have,g[3]).toFixed(1)} of ${g[3]} laps in a weekend`:`${walkDist(Math.min(have,g[3]))} of ${walkDist(g[3])} this year`};
}
/* one line under the Passport's totals */
function walkSummary(){ if(!walkPlugin()||!walkLoad().on) return ""; const y=walkYear(+localToday().slice(0,4)); return y.m?`<div class="ppb">Walked ${esc(walkDist(y.m))} at race tracks in ${localToday().slice(0,4)}</div>`:""; }
/* ---- today and this weekend, on the Race Day hub and on Home while you are at a track (Dec 23 2026) ---- */
const walkTz=()=>Intl.DateTimeFormat().resolvedOptions().timeZone;
function walkNow(id){   /* id: only this track */
  if(!walkPlugin()) return null; const st=walkLoad(); if(!st.on) return null; const out=[];
  TRACKS.forEach(t=>{ if(id&&t.id!==id) return; const today=new Date().toLocaleDateString("en-CA",{timeZone:t.tz});
    (t.events||[]).forEach(e=>{ if(e.d>today||eventEnd(e)<today) return; const key=t.id+"|"+e.d, rec=st.w[key];
      if(rec||walkIntervals(t,e,rec,st.visits).length) out.push({key,t,e,today,rec:rec||{}}); }); });
  if(!out.length&&!id&&st.test) return {key:"test",test:true,today:new Date().toLocaleDateString("en-CA",{timeZone:walkTz()}),rec:st.testW||{}};
  return out.sort((a,b)=>b.e.d.localeCompare(a.e.d))[0]||null;   /* two events sharing days saw the same walking: the one that began last */
}
let walkAsked=0;
function walkNowHtml(id){
  const w=walkNow(id); if(!w) return ""; if(Date.now()-walkAsked>60000){ walkAsked=Date.now(); walkRefresh(w.key); }   /* Health again, at most once a minute */
  const r=w.rec, d=(r.dd||{})[w.today]||[0,0,0], laps=w.t?walkLapWords(r.m,w.t):"", col=(h,s,m,x)=>`<span><small>${h}</small><b>${s.toLocaleString()}</b><small>steps, ${esc(walkDist(m))}</small>${x?`<small>${x}</small>`:""}</span>`;
  return `<div class="hubCard hubTap walkNow" role="button" tabindex="0" data-id="${id||""}" onclick="walkDaysOpen()" onkeydown="if(event.key==='Enter')walkDaysOpen()"><h4>${w.test?"Walking in the test circle":"Your walking at the track"}</h4><span class="walkCols">${col("Today",d[0],d[1],d[2]?`${d[2]} floor${d[2]===1?"":"s"}`:"")}${col(w.test?"Since you set it":"This weekend",r.s||0,r.m||0,esc(laps))}</span></div>`;
}
function walkNowDraw(){ document.querySelectorAll(".walkNow").forEach(el=>{ const h=walkNowHtml(el.dataset.id); if(h) el.outerHTML=h; else el.remove(); }); const h=document.getElementById("walkHome"); if(h&&!h.firstElementChild) h.innerHTML=walkNowHtml(""); }
function walkDayRows(dd){ return Object.keys(dd||{}).sort().map(d=>`<div class="walkDay"><span>${esc(new Date(d+"T12:00:00").toLocaleDateString("en-US",{weekday:"long",month:"short",day:"numeric"}))}</span><span><b>${dd[d][0].toLocaleString()}</b> steps, ${esc(walkDist(dd[d][1]))}</span></div>`).join(""); }
function walkDaysOpen(){
  const hub=document.querySelector("#detail.on .walkNow"), w=walkNow(hub?hub.dataset.id:""); if(!w) return;
  setInfo(`<div class="mkick">Walking at the track</div><h3 id="infoTitle">${w.test?"Test circle":esc(w.e.e)}</h3>${walkDayRows(w.rec.dd)||`<p class="plRules">Nothing counted yet. Steps can take a few minutes to arrive from Apple Health, longer from an Apple Watch.</p>`}
    <p class="plRules">${w.rec.hours?"From the hours you entered.":w.test?"Only the time inside the test circle, since you set it.":"Only the time your phone was at the track."} The Health app shows your whole day, so its number is higher.</p>`);
}
/* ---- the card at the top of My races ---- */
function walkCardHtml(){
  if(!walkPlugin()) return "";
  const st=walkLoad(), ico=`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 4a1.6 1.6 0 1 0 0-.01M9.5 21l2-6 2.5 2v4M11.5 15l1-5-3 1.5L8 14M12.5 10l2.5 2.5 2.5.5"/></svg>`;
  if(!st.on) return `<button class="walkRow" onclick="walkOffer()"><span class="walkIco">${ico}</span><span class="walkTxt"><b>How far do you walk at the track?</b><small>Count it from Apple Health</small></span><em>Turn on</em></button>`;
  const Y=+localToday().slice(0,4), y=walkYear(Y), nx=walkNext();
  return `<button class="walkRow" onclick="walkOpen()"><span class="walkIco">${ico}</span><span class="walkTxt"><b>Walking ${Y}: ${y.m?esc(walkDist(y.m)):"nothing yet"}</b><small>${y.m?`${y.s.toLocaleString()} steps`:"Counts while you are at a track"}${nx?` · next stamp ${esc(nx.name)}`:""}</small>${nx?`<i class="walkBar"><i style="width:${Math.round(nx.pct*100)}%"></i></i>`:""}</span><svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>`;
}
/* the details (Dec 20 2026: moved off the Passport into this pop-up, which also holds favorites and the off switch) */
function walkOpen(){
  const Y=+localToday().slice(0,4), y=walkYear(Y), nx=walkNext(), favs=walkFavs().map(id=>TRACKS.find(t=>t.id===id).short);
  setInfo(`<div class="mkick">Walking at the track</div><h3 id="infoTitle">${Y} so far</h3>
    ${y.m?`<div class="walkBig">${esc(walkDist(y.m))}</div><p class="plRules">${y.s.toLocaleString()} steps · ${y.f} floors${y.laps.length?` · the same as ${esc(y.laps.join(", or "))}`:""}</p>`:`<p class="plRules">Nothing counted yet this year. It counts while you are at a track.</p>`}
    ${nx?`<div class="walkNext"><span>Next stamp: <b>${esc(nx.name)}</b></span><i class="walkBar"><i style="width:${Math.round(nx.pct*100)}%"></i></i><small>${esc(nx.text)}</small></div>`:`<p class="plRules">You have every walking stamp. They are in your Passport.</p>`}
    <p class="plRules">Favorite tracks: ${favs.length?esc(favs.join(", ")):"none yet"}</p>
    <div class="rcpBtns"><button class="btn quiet" onclick="walkFavPicker()">Choose favorites</button><button class="btn quiet" onclick="walkOff();closeInfo()">Turn off</button></div>`);
}
function walkRedraw(){ if(typeof renderPassport==="function"&&document.getElementById("passport").classList.contains("on")) renderPassport(); }
async function walkOffer(){
  setInfo(`<div class="mkick">Walking at the track</div><h3 id="infoTitle">Count your walking?</h3>
    <p>The app reads your <b>steps, walking distance and floors climbed</b> from Apple Health (an Apple Watch is included), and counts only the time you are at or near a track (car parks, camping and the streets right around it). It adds nothing to Health, and the numbers stay on your phone.</p>
    <p>With location set to <b>Always</b>, your phone notes when you arrive and leave. Without it, you type your hours on each weekend.</p>
    <div class="rcpBtns"><button class="btn primary" onclick="walkOn()">Turn on</button><button class="btn quiet" onclick="closeInfo()">Not now</button></div>`);
}
async function walkOn(){
  const P=walkPlugin(); closeInfo(); if(!P) return;
  try{ const r=await P.requestHealth(); if(!r.asked){ toast("Apple Health is not available on this device."); return; } }catch(e){ toast("Could not ask Apple Health."); return; }
  const st=walkLoad(); st.on=true; walkSave(st); await walkSetup(); try{ await P.requestLocation(); }catch(e){} walkRedraw(); walkRefresh().then(walkRedraw);
}
async function walkOff(){ const st=walkLoad(); st.on=false; walkSave(st); await walkSetup(); walkRedraw(); toast("Walking is no longer counted."); }
function walkFavPicker(q){
  q=(q||"").trim().toLowerCase(); const favs=walkFavs();
  const list=TRACKS.filter(t=>walkLapM(t)&&(!q||(t.name+" "+t.short).toLowerCase().includes(q))).sort((a,b)=>(favs.includes(b.id)-favs.includes(a.id))||a.short.localeCompare(b.short));
  const row=t=>{ const on=favs.includes(t.id); return `<button class="rlRow${on?" favOn":""}" aria-pressed="${on}" onclick="walkToggleFav('${t.id}');walkFavPicker(document.getElementById('walkQ').value);walkRedraw()"><span class="rlTxt"><b>${esc(t.short)}</b><small>${esc(t.place||"")}</small></span><i class="favMark" aria-hidden="true">${on?"★ Favorite":"☆"}</i></button>`; };
  const mine=list.filter(t=>favs.includes(t.id)), rest=list.filter(t=>!favs.includes(t.id));
  const rows=(mine.length?`<div class="favHead">Your favorites · ${mine.length}</div>`+mine.map(row).join("")+(rest.length?`<div class="favHead">All other tracks</div>`:""):"")+rest.map(row).join("");
  const open=document.getElementById("infoModal"); if(open&&!open.hidden&&document.getElementById("walkList")&&document.getElementById("walkQ")){ document.getElementById("walkList").innerHTML=rows; return; }
  setInfo(`<div class="mkick">Walking at the track</div><h3 id="infoTitle">Favorite tracks</h3><p class="plRules">Tap as many as you like, then Done. Your season recap shows your distance as laps of up to three of these.</p>
    <div class="favBar"><input id="walkQ" class="rlNote" type="search" placeholder="Search tracks" oninput="walkFavPicker(this.value)"><button class="btn primary" onclick="walkRedraw();walkOpen()">Done</button></div><div id="walkList">${rows}</div>`);
}
/* the star on a track's Info tab */
function walkStar(){
  const b=document.getElementById("iFav"); if(!b) return; const show=!!(walkPlugin()&&cur&&walkLapM(cur)); b.hidden=!show; if(!show) return;
  const on=walkFavs().includes(cur.id); b.textContent=on?"★ Favorite track":"☆ Make this a favorite track"; b.onclick=()=>{ walkToggleFav(cur.id); walkStar(); };
}

/* ---- one weekend, on its page in My races ---- */
function walkWeekendHtml(r){
  if(!walkPlugin()||!walkLoad().on) return "";
  return `<div class="walkCard" id="walkWk">${walkWeekendBody(r)}</div>`;
}
function walkWeekendBody(r){
  const rec=walkLoad().w[r.key]||{}, days=walkDays(r.e), laps=walkLapWords(rec.m,r.t), [from,to]=rec.hours||["09:00","18:00"], sel=rec.days||days;
  const line=rec.m>0?`<div class="walkBig">${esc(walkDist(rec.m))}</div><small>${(rec.s||0).toLocaleString()} steps · ${rec.f||0} floors${laps?" · "+esc(laps):""}</small>${Object.keys(rec.dd||{}).length>1?walkDayRows(rec.dd):""}<small>${rec.hours?"From the hours you entered.":"Counted while your phone was at the track."}</small>`
    :`<small>${rec.at?"No walking found for those times. If that looks wrong, check Health &gt; your profile picture &gt; Apps &gt; Trackside Pass.":"Nothing counted. Add the hours you were there."}</small>`;
  return `<b>Walking at the track</b>${line}
    <details><summary>${rec.hours?"Change hours":"Add or fix hours"}</summary>
      <div class="walkDays">${days.map(d=>`<label><input type="checkbox" value="${d}" ${sel.includes(d)?"checked":""}> ${esc(new Date(d+"T12:00:00").toLocaleDateString("en-US",{weekday:"short",month:"short",day:"numeric"}))}</label>`).join("")}</div>
      <div class="walkTimes"><label>There from <input type="time" id="walkFrom" value="${from}"></label><label>to <input type="time" id="walkTo" value="${to}"></label></div>
      <div class="rcpBtns"><button class="btn primary" onclick="walkSaveHours('${r.key}')">Save</button>${rec.hours?`<button class="btn quiet" onclick="walkClearHours('${r.key}')">Use automatic</button>`:""}</div>
    </details>`;
}
function walkWeekendDraw(key){ const el=document.getElementById("walkWk"); if(el&&typeof rlCur!=="undefined"&&rlCur&&rlCur.key===key) el.innerHTML=walkWeekendBody(rlCur); }
async function walkSaveHours(key){
  const from=document.getElementById("walkFrom").value, to=document.getElementById("walkTo").value, days=[...document.querySelectorAll("#walkWk .walkDays input:checked")].map(x=>x.value);
  if(!from||!to||from===to){ toast("Enter when you arrived and when you left."); return; } if(!days.length){ toast("Tick at least one day."); return; }
  const st=walkLoad(); st.w[key]=Object.assign({},st.w[key],{hours:[from,to],days}); walkSave(st); await walkRefresh(key); walkWeekendDraw(key);
}
async function walkClearHours(key){ const st=walkLoad(); delete st.w[key]; walkSave(st); await walkRefresh(key); walkWeekendDraw(key); }

/* ---- developer tools: a small circle where you stand that counts as a track ---- */
function walkTestHere(on){
  if(!walkPlugin()){ toast("Needs iPhone build 15 or later."); return; }
  const set=async test=>{ const st=walkLoad(); delete st.testW; if(test){ st.test=test; st.on=true; } else delete st.test; walkSave(st); await walkSetup(); if(test){ try{ await walkPlugin().requestHealth(); await walkPlugin().requestLocation(); }catch(e){} } toast(test?"Walking test circle set here.":"Walking test circle removed."); setTimeout(walkTestShow,1500); walkNowDraw(); };
  if(!on) return set(null); navigator.geolocation.getCurrentPosition(p=>set({lat:p.coords.latitude,lng:p.coords.longitude,from:Date.now()}),()=>toast("No location."),{timeout:15000,maximumAge:0});
}
/* the test circle's own count: only since it was set, and never one minute twice */
async function walkTestCount(P){
  const st=walkLoad(), now=Date.now(); if(!st.test) return; const from=st.test.from||+localToDate(localToday(),"00:00",walkTz());   /* a circle set before Dec 23 2026 has no start: today only */
  const iv=walkMerge(st.visits.filter(v=>v.t==="yas-marina").map(v=>[Math.max(v.a,from),v.b||now])); let r; try{ r=await walkTotals(P,iv,walkTz()); }catch(e){ return; }
  const s=walkLoad(); if(s.test){ s.testW=r; walkSave(s); }
}
async function walkTestShow(){
  const P=walkPlugin(), el=document.getElementById("abWalk"); if(!el) return; if(!P){ el.textContent="needs iPhone build 15."; return; }
  try{ const s=await P.status(), v=(await P.visits()).visits.filter(x=>x.t==="yas-marina"), last=v[v.length-1]; await walkRefresh("test"); const r=walkLoad().testW, d=r&&(r.dd[new Date().toLocaleDateString("en-CA",{timeZone:walkTz()})]||[0,0,0]);
    el.textContent=`location ${s.location}; ${last?(last.b?"left the circle":"in the circle now"):"not in the circle yet"}${r?`; today ${d[0]} steps, ${d[1]} m, ${d[2]} floors; since you set it ${r.s} steps`:""}`; walkNowDraw();
  }catch(e){ el.textContent=String(e&&e.message||e).slice(0,100); }
}
setTimeout(()=>{ walkSetup(); walkRefresh(); },3500);
document.addEventListener("visibilitychange",()=>{ if(!document.hidden) setTimeout(()=>{ walkSetup(); walkRefresh(); },2000); });
setInterval(()=>{ if(!document.hidden) walkNowDraw(); },60000);   /* walking while the app stays open */
