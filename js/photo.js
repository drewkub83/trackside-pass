/* ---- Photographer tab (opt-in in Settings): the light, what is on track in it, and how it falls at each viewing spot ----
   Everything is worked out on the phone from the date and the track's position, so it works with no signal. The direction of the light at
   a spot assumes you look at the nearest bit of track; trees, stands and clouds are not known. */
let photoDay="", photoWhen="pm";
function photoOn(){ return LSget(K.photo,"0")==="1"; }
function renderPhotoSw(){ const b=document.getElementById("photoSw"); if(b){ b.classList.toggle("on",photoOn()); b.setAttribute("aria-checked",photoOn()); } }
function photoApply(){
  const btn=document.getElementById("photoTabBtn"); if(btn) btn.hidden=!photoOn(); renderPhotoSw();
  if(!photoOn()){ const p=document.getElementById("pPhoto"); if(p&&p.classList.contains("on")){ if(isWide()) setWideRight("events"); else document.getElementById("hubTabBtn").click(); } }
}
function togglePhoto(){ LSset(K.photo,photoOn()?"0":"1"); photoApply(); if(photoOn()) toast("Added. Open a track to find the Photo tab."); }
/* the sun's height above the horizon and compass bearing (both degrees) */
function sunPos(ms,lat,lon){
  const r=Math.PI/180, d=ms/864e5+2440587.5-2451545, g=(357.529+0.98560028*d)*r, L=(280.459+0.98564736*d+1.915*Math.sin(g)+0.02*Math.sin(2*g))*r, e=(23.439-0.00000036*d)*r;
  const ra=Math.atan2(Math.cos(e)*Math.sin(L),Math.cos(L)), dec=Math.asin(Math.sin(e)*Math.sin(L));
  const H=((18.697374558+24.06570982441908*d)*15+lon)*r-ra, p=lat*r;
  return { el:Math.asin(Math.sin(p)*Math.sin(dec)+Math.cos(p)*Math.cos(dec)*Math.cos(H))/r,
           az:(Math.atan2(-Math.sin(H),Math.tan(dec)*Math.cos(p)-Math.sin(p)*Math.cos(H))/r+360)%360 };
}
const photoGeo=()=>[(cur.geo.n+cur.geo.s)/2,(cur.geo.w+cur.geo.e)/2];
/* the day's light at this track: {rise,set,goldAmEnd,goldPm,blueEnd,noon} (ms; missing where it does not happen) */
function photoLight(day){
  const [lat,lon]=photoGeo(), t0=+localToDate(day,"00:00",cur.tz), o={}; let prev=sunPos(t0,lat,lon).el, hi=-99;
  for(let m=1;m<=1440;m++){
    const t=t0+m*60000, el=sunPos(t,lat,lon).el, up=x=>prev<x&&el>=x, down=x=>prev>=x&&el<x;
    if(up(-0.833)&&!o.rise) o.rise=t; if(up(6)&&!o.goldAmEnd) o.goldAmEnd=t; if(down(6)) o.goldPm=t; if(down(-0.833)) o.set=t; if(down(-6)) o.blueEnd=t;
    if(el>hi){ hi=el; o.noon=t; } prev=el;
  }
  return o;
}
/* the days worth showing: what is left of the weekend on now or next, else today */
function photoDays(){
  const today=trackToday(cur), f=focusAt(cur), out=[];
  if(f) for(let d=f.d<today?today:f.d;d<=f.end&&out.length<5;d=addDays(d,1)) out.push(d);
  return out.length?out:[today];
}
const photoDayName=d=>new Date(d+"T12:00:00").toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric"});
/* metres to the nearest bit of track, and the compass bearing you would look in to see it */
function photoSpot(p){
  if(!cur._pts) cur._pts=[...cur.path.matchAll(/(-?[\d.]+)[ ,](-?[\d.]+)/g)].map(m=>[+m[1],+m[2]]);
  const P=cur._pts; let best=null;
  for(let i=1;i<P.length;i++){ const [ax,ay]=P[i-1], [bx,by]=P[i], dx=bx-ax, dy=by-ay, L=dx*dx+dy*dy; if(!L) continue;
    const u=Math.max(0,Math.min(1,((p.x-ax)*dx+(p.y-ay)*dy)/L)), qx=ax+u*dx, qy=ay+u*dy, d=Math.hypot(qx-p.x,qy-p.y); if(!best||d<best.d) best={d,qx,qy}; }
  if(!best) return null;
  return { m:best.d*((cur.geo.n-cur.geo.s)*111000/cur.vb[3]), az:(Math.atan2(best.qx-p.x,-(best.qy-p.y))*180/Math.PI+360)%360 };
}
const photoRange=m=>m<=30?"Close to the track":m<=80?"A little way back":"Far back: bring a long lens";
function photoFall(sun,az){
  if(sun.el<-4) return ["After dark","dark"];
  const diff=Math.abs(((sun.az-az+540)%360)-180);
  const [t,c]=diff<60?["Sun in your eyes","eyes"]:diff>120?["Sun behind you","behind"]:["Light from the side","side"];
  return [sun.el<6?`Low sun · ${t.charAt(0).toLowerCase()+t.slice(1)}`:t,c];
}
function setPhotoDay(d){ photoDay=d; renderPhoto(); }
function setPhotoWhen(w){ photoWhen=w; renderPhoto(); }
function photoSpots(){ const ov=layoutOverrides(); return cur.pois.map((p,i)=>({p:applyOv(p,ov[pid(p)]),i})).filter(c=>c.p.k==="view"&&!c.p.del); }
/* A spot tapped in the Photo tab: the map shows only the viewing spots, the chosen one rings and sits above its card, and back returns to
   the list where you left it. photoFrom is set only while you are on that trip. */
let photoFrom=null;
function photoShow(i){
  const y=window.scrollY, box=document.getElementById("pPhoto"), by=box?box.scrollTop:0;
  if(isWide()) setWideRight("map"); else document.getElementById("mapTabBtn").click();
  photoFrom={y,by};
  setMode("view"); selectPoi(i);
  setTimeout(()=>photoFocus(i),60);      /* once the map has its size */
}
function photoFocus(i){
  if(!photoFrom) return;
  const wrap=document.getElementById("mapWrap"), g=document.querySelector(`#mapSvg .poi[data-i="${i}"]`); if(!wrap||!g) return;
  wrap.classList.add("focusing"); document.getElementById("pMap").classList.add("phtrip"); g.classList.add("phfocus");
  const c=g.querySelector("circle"); if(c){ const ring=c.cloneNode(false); ring.setAttribute("class","phring"); ring.removeAttribute("style"); g.appendChild(ring); }
  const p=popPoi, r=wrap.getBoundingClientRect(), sh=document.getElementById("sheet"); if(!p||!r.width) return;
  if(!limits) computeLimits(); const base=view||cur.vb, w=limits?limits.fw/2.4:base[2]/2, h=w*base[3]/base[2];
  const free=sh&&!sh.hidden&&!isWide()?sh.getBoundingClientRect().top-r.top:r.height, ty=Math.max(120,free*.55);     /* where on screen the spot should sit */
  const k=w/HK/r.width, a=heading*Math.PI/180, dy=r.height/2-ty;                                                      /* map units per screen px */
  const cx=p.x-dy*Math.sin(a)*k, cy=p.y+dy*Math.cos(a)*k;
  following=false; animateView([cx-w/2,cy-h/2,w,h],420);
}
function photoClear(){
  if(photoFrom&&mode==="view") setMode(null);
  photoFrom=null;
  const wrap=document.getElementById("mapWrap"); if(wrap) wrap.classList.remove("focusing"); document.getElementById("pMap").classList.remove("phtrip");
  document.querySelectorAll(".poi.phfocus").forEach(el=>el.classList.remove("phfocus")); document.querySelectorAll(".phring").forEach(el=>el.remove());
}
function photoBack(){
  const at=photoFrom; if(!at||!photoOn()) return false;
  photoClear(); clearRoute(); setMode(null); closeSheet(); applyView();
  if(isWide()) setWideRight("photo"); else tab(document.getElementById("photoTabBtn"));
  window.scrollTo(0,at.y); const box=document.getElementById("pPhoto"); if(box) box.scrollTop=at.by;
  return true;
}
/* ---- Photo plan (Dec 15 2026): a spot is added to a plan for one light (morning gold, midday or evening gold) on one day, from the spot's row in the list below or from its sheet on the map. Spots planned for the same light share ONE nudge, a chosen number of minutes before the light starts. Local notifications only (iPhone app), ids 5000-5099; the plan is on this phone only. ---- */
const PHOTO_ID_BASE=5000, PHOTO_KINDS={am:"Morning gold",noon:"Midday",pm:"Evening gold"};
function photoPlanLoad(){ let o={}; try{ o=JSON.parse(LSget(K.photoPlans,"{}"))||{}; }catch(e){} if(Array.isArray(o)) o={}; o.list=(o.list||[]).filter(p=>p.start>Date.now()-864e5); o.lead=o.lead||30; return o; }
function photoPlanSave(o){ try{ LSset(K.photoPlans,JSON.stringify(o)); }catch(e){} }
/* which light and day a tap on "add" means: the chips chosen in the list (Now counts as evening gold) */
function photoPlanCtx(){ const days=photoDays(); if(!days.includes(photoDay)) photoDay=days[0]; return {day:photoDay,kind:PHOTO_KINDS[photoWhen]?photoWhen:"pm"}; }
function photoPlanStart(day,kind){ const L=photoLight(day); return kind==="am"?L.rise:kind==="noon"?L.noon:L.goldPm; }
function photoPlanGroup(o,day,kind){ return o.list.find(g=>g.t===cur.id&&g.day===day&&g.kind===kind); }
function photoPlanIn(i){ const c=photoPlanCtx(), g=photoPlanGroup(photoPlanLoad(),c.day,c.kind), sp=photoSpots().find(x=>x.i===i); return !!(g&&sp&&g.spots.some(s=>s.k===pid(sp.p))); }
/* the nudge's words, written when the plan changes: where the sun falls at each spot as the light starts */
function photoPlanBody(g){
  const [lat,lon]=photoGeo(), sun=sunPos(g.start+10*60000,lat,lon), all=photoSpots();
  const names=g.spots.map(s=>{ const c=all.find(x=>pid(x.p)===s.k), sp=c&&photoSpot(c.p); return sp&&sun.el>=-0.8?`${s.n} (${photoFall(sun,sp.az)[0].replace(/^Low sun · /,"").toLowerCase()})`:s.n; });
  return `Light starts ${fmtTime(new Date(g.start),cur.tz)} ${timeWord()}. Head to: ${names.join(", ")}. Tap for your spots.`;
}
async function photoPlansSync(ask){
  const LN=nativeNotifier(); if(!LN) return false;
  const pend=await LN.getPending(), old=pend.notifications.filter(n=>n.id>=PHOTO_ID_BASE&&n.id<PHOTO_ID_BASE+100); if(old.length) await LN.cancel({notifications:old.map(n=>({id:n.id}))});
  const o=photoPlanLoad(), now=Date.now(), list=o.list.filter(g=>g.spots.length&&g.start-o.lead*60000>now).sort((a,b)=>a.start-b.start).slice(0,40); if(!list.length) return true;
  let d=(await LN.checkPermissions()).display; if(d!=="granted"&&ask) d=(await LN.requestPermissions()).display; if(d!=="granted") return false;
  await LN.schedule({notifications:list.map((g,i)=>({id:PHOTO_ID_BASE+i,title:`${g.label} in ${o.lead} min at ${g.short}`,body:g.body,sound:"racecar.caf",schedule:{at:new Date(g.start-o.lead*60000)},extra:{track:g.t,photo:true}}))}); return true;
}
/* add the spot to, or take it out of, the plan for the chosen light and day */
async function photoPlanToggle(i){
  const sp=photoSpots().find(x=>x.i===i); if(!sp) return; const c=photoPlanCtx(), o=photoPlanLoad(); let g=photoPlanGroup(o,c.day,c.kind), added=false;
  if(g&&g.spots.some(s=>s.k===pid(sp.p))) g.spots=g.spots.filter(s=>s.k!==pid(sp.p));
  else{ const start=photoPlanStart(c.day,c.kind); if(!start){ toast("That light does not happen on this day here."); return; }
    if(start-o.lead*60000<=Date.now()){ toast("That light has passed. Pick a later light or day."); return; }
    if(!g){ g={t:cur.id,short:cur.short,day:c.day,kind:c.kind,label:PHOTO_KINDS[c.kind],start,spots:[]}; o.list.push(g); }
    g.spots.push({k:pid(sp.p),n:sp.p.n}); added=true; }
  o.list=o.list.filter(x=>x.spots.length); if(g.spots.length) g.body=photoPlanBody(g);
  photoPlanSave(o); const ok=await photoPlansSync(added); renderPhoto(); if(typeof photoSheet==="function"&&popPoi) photoSheet(popPoi,popI);
  if(added) toast(!nativeNotifier()?"Added. Nudges work in the iPhone app.":ok?`Added. I'll nudge you ${o.lead} min before ${g.label.toLowerCase()}.`:"Added, but notifications are off for this app.");
}
async function photoPlanDel(day,kind){ const o=photoPlanLoad(); o.list=o.list.filter(g=>!(g.t===cur.id&&g.day===day&&g.kind===kind)); photoPlanSave(o); await photoPlansSync(false); renderPhoto(); if(typeof photoSheet==="function"&&popPoi) photoSheet(popPoi,popI); }
async function photoPlanLead(n){ const o=photoPlanLoad(); o.lead=+n; photoPlanSave(o); await photoPlansSync(false); renderPhoto(); }
/* the button on a viewing spot's map sheet */
function photoSheet(p,i){
  const row=document.getElementById("pcPlan"); if(!row) return; const show=photoOn()&&p&&p.k==="view"&&i<cur.pois.length&&cur.geo; row.hidden=!show; if(!show) return;
  const c=photoPlanCtx(), btn=document.getElementById("pcPlanBtn"), inPlan=photoPlanIn(i);
  document.getElementById("pcPlanText").textContent=inPlan?`In your photo plan · ${PHOTO_KINDS[c.kind]}, ${photoDayName(c.day)}`:`Photo plan · ${PHOTO_KINDS[c.kind]}, ${photoDayName(c.day)}`;
  btn.textContent=inPlan?"Remove":"Add"; btn.onclick=()=>photoPlanToggle(i);
}
function photoPlanHtml(){
  const o=photoPlanLoad(), mine=o.list.filter(g=>g.t===cur.id&&g.spots.length&&g.start>Date.now()).sort((a,b)=>a.start-b.start); if(!mine.length) return "";
  return `<div class="section"><h3>Your photo plan</h3>${mine.map(g=>`<div class="phPlan"><div><b>${esc(photoDayName(g.day))} · ${esc(g.label)}</b><small>Light ${esc(fmtTime(new Date(g.start),cur.tz))} · ${esc(g.spots.map(s=>s.n).join(", "))}</small></div><button class="btn quiet" onclick="photoPlanDel('${g.day}','${g.kind}')">Remove</button></div>`).join("")}
    <div class="phPlanLbl">Nudge me this long before the light</div><div class="seg phSeg">${[15,30,45,60].map(n=>`<button class="${o.lead===n?"on":""}" onclick="photoPlanLead(${n})">${n} min</button>`).join("")}</div></div>`;
}
function renderPhoto(){
  const box=document.getElementById("photoBody"); if(!box||!cur||!cur.geo||!photoOn()) return;
  const days=photoDays(); if(!days.includes(photoDay)) photoDay=days[0];
  const today=trackToday(cur), L=photoLight(photoDay), at=ms=>ms?fmtTime(new Date(ms),cur.tz):"–", span=(a,b)=>a&&b?`${at(a)} – ${at(b)}`:"–";
  const [lat,lon]=photoGeo();
  /* what is on track while the light is good or gone */
  const ss=sessionsOf(cur).filter(s=>s.d===photoDay), lit=[];
  ss.forEach(s=>{ let gold=false, dark=false; for(let t=+s.start;t<+s.end;t+=600000){ const el=sunPos(t,lat,lon).el; if(el<-4) dark=true; else if(el<6) gold=true; }
    if(gold||dark) lit.push(`<div class="phRow"><b>${fmtTime(s.start,cur.tz)}</b><span>${esc(s.n)}</span><i>${[gold?"Golden light":"",dark?"After dark":""].filter(Boolean).join(" · ")}</i></div>`); });
  const whens=[["am","Morning gold",L.rise&&L.rise+30*60000],["noon","Midday",L.noon],["pm","Evening gold",L.set&&L.set-30*60000]];
  if(photoDay===today) whens.unshift(["now","Now",Date.now()]);
  if(!whens.some(w=>w[0]===photoWhen)) photoWhen="pm";
  const when=(whens.find(w=>w[0]===photoWhen)||whens[0])[2]||L.noon, sun=sunPos(when,lat,lon);
  const spots=photoSpots().map(c=>({...c,s:photoSpot(c.p)})).filter(c=>c.s);
  box.innerHTML=
    (days.length>1?`<div class="seg phSeg">${segHtml(photoDay,days.map(d=>[d,new Date(d+"T12:00:00").toLocaleDateString(undefined,{weekday:"short"})]),"setPhotoDay")}</div>`:"")
    +`<div class="section"><h3>Light · ${photoDayName(photoDay)}</h3><dl class="phLight"><div><dt>Sunrise</dt><dd>${at(L.rise)}</dd></div><div><dt>Morning golden hour</dt><dd>${span(L.rise,L.goldAmEnd)}</dd></div><div><dt>Evening golden hour</dt><dd>${span(L.goldPm,L.set)}</dd></div><div><dt>Sunset</dt><dd>${at(L.set)}</dd></div><div><dt>Blue hour</dt><dd>${span(L.set,L.blueEnd)}</dd></div></dl></div>`
    +`<div class="section"><h3>On track in that light</h3>${lit.join("")||`<p class="fine">${ss.length?"No session runs in golden light or after dark this day.":"No timetable yet for this day."}</p>`}</div>`
    +photoPlanHtml()
    +`<div class="section"><h3>Viewing spots</h3>${spots.length?`<div class="seg phSeg">${segHtml(photoWhen,whens.map(w=>[w[0],w[1]]),"setPhotoWhen")}</div>`
      +`<p class="fine phHint">${photoWhen==="now"?"Choose Morning gold, Midday or Evening gold to plan a shoot.":`Tap + to add a spot to your ${PHOTO_KINDS[photoWhen].toLowerCase()} plan for ${esc(photoDayName(photoDay))}.`}</p>`
      +spots.map(c=>{ const [t,cls]=photoFall(sun,c.s.az), inPlan=photoPlanIn(c.i); return `<div class="phSpotRow"><button class="phSpot" onclick="photoShow(${c.i})"><b>${esc(c.p.n)}</b><span class="phFall ${cls}">${t}</span><small>${photoRange(c.s.m)}</small>${c.p.d&&!/^General admission viewing area$/i.test(c.p.d)?`<small>${esc(c.p.d)}</small>`:""}</button>${photoWhen==="now"?"":`<button class="phAdd${inPlan?" on":""}" aria-pressed="${inPlan}" aria-label="${inPlan?"Remove from":"Add to"} photo plan" onclick="photoPlanToggle(${c.i})"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${inPlan?"M5 12.5l4.5 4.5L19 7.5":"M12 5v14M5 12h14"}"/></svg></button>`}</div>`; }).join("")
      +`<p class="fine">Light is worked out for looking at the nearest bit of track. Trees, stands and clouds aren't counted, and spot positions are approximate.</p>`:`<p class="fine">No viewing spots are mapped here yet.</p>`}</div>`;
}
photoApply();
