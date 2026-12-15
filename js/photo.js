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
/* ---- Plan a shoot (Dec 15 2026): choose the light you want and the spots you most want to shoot, and the phone nudges you to head there, a chosen number of minutes before the light starts. Local notifications only (iPhone app); ids 5000-5099. The plan keeps its own words, written when you save it. ---- */
const PHOTO_ID_BASE=5000;
let photoPlan={kind:"pm",spots:[],lead:30,custom:"17:00"};
function photoPlans(){ try{ return (JSON.parse(LSget(K.photoPlans,"[]"))||[]).filter(p=>p.start>Date.now()-864e5); }catch(e){ return []; } }
function photoPlansSave(l){ try{ LSset(K.photoPlans,JSON.stringify(l)); }catch(e){} }
function setPlanKind(k){ photoPlan.kind=k; renderPhoto(); }
function setPlanLead(n){ photoPlan.lead=+n; renderPhoto(); }
function setPlanCustom(v){ if(v) photoPlan.custom=v; renderPhoto(); }
function togglePlanSpot(i){ const a=photoPlan.spots, k=a.indexOf(i); if(k<0) a.push(i); else a.splice(k,1); renderPhoto(); }
function photoPlanWindow(L,day,kind){
  return kind==="am"?{start:L.rise,end:L.goldAmEnd,label:"Morning golden hour"}:kind==="pm"?{start:L.goldPm,end:L.set,label:"Evening golden hour"}:kind==="blue"?{start:L.set,end:L.blueEnd,label:"Blue hour"}:{start:+localToDate(day,photoPlan.custom,cur.tz),end:null,label:"Your time"};
}
async function photoPlansSync(ask){
  const LN=nativeNotifier(); if(!LN) return false;
  const pend=await LN.getPending(), old=pend.notifications.filter(n=>n.id>=PHOTO_ID_BASE&&n.id<PHOTO_ID_BASE+100); if(old.length) await LN.cancel({notifications:old.map(n=>({id:n.id}))});
  const now=Date.now(), list=photoPlans().filter(p=>p.start-p.lead*60000>now).sort((a,b)=>a.start-b.start).slice(0,40); if(!list.length) return true;
  let d=(await LN.checkPermissions()).display; if(d!=="granted"&&ask) d=(await LN.requestPermissions()).display; if(d!=="granted") return false;
  await LN.schedule({notifications:list.map((p,i)=>({id:PHOTO_ID_BASE+i,title:p.title,body:p.body,sound:"racecar.caf",schedule:{at:new Date(p.start-p.lead*60000)},extra:{track:p.t,photo:true}}))}); return true;
}
async function photoPlanAdd(){
  const L=photoLight(photoDay), w=photoPlanWindow(L,photoDay,photoPlan.kind), lead=photoPlan.lead;
  if(!w.start||isNaN(w.start)){ toast("That light does not happen on this day here."); return; }
  if(w.start-lead*60000<=Date.now()){ toast("That time has passed. Pick a later light or day."); return; }
  const [lat,lon]=photoGeo(), mid=w.start+10*60000, sun=sunPos(mid,lat,lon), all=photoSpots().map(c=>({...c,s:photoSpot(c.p)})).filter(c=>c.s);
  const chosen=photoPlan.spots.map(i=>all.find(c=>c.i===i)).filter(Boolean), at=fmtTime(new Date(w.start),cur.tz)+" "+timeWord();
  const names=chosen.map(c=>sun.el>=-0.8?`${c.p.n} (${photoFall(sun,c.s.az)[0].replace(/^Low sun · /,"").toLowerCase()})`:c.p.n);
  const plan={id:Date.now(),t:cur.id,short:cur.short,day:photoDay,start:w.start,lead,label:w.label,spots:chosen.map(c=>c.p.n),
    title:`${w.label} in ${lead} min at ${cur.short}`,body:`Light starts ${at}.${names.length?" Head to: "+names.join(", ")+".":""} Tap for your spots.`};
  const l=photoPlans(); l.push(plan); photoPlansSave(l); photoPlan.spots=[];
  const ok=await photoPlansSync(true); renderPhoto();
  toast(!nativeNotifier()?"Saved. Reminders work in the iPhone app.":ok?`I'll nudge you ${lead} min before.`:"Saved, but notifications are off for this app.");
}
async function photoPlanDel(id){ photoPlansSave(photoPlans().filter(p=>p.id!==id)); await photoPlansSync(false); renderPhoto(); }
function photoPlanHtml(L,all){
  const kinds=[["am","Morning gold",L.rise],["pm","Evening gold",L.goldPm],["blue","Blue hour",L.set],["custom","Pick a time",null]], at=ms=>ms?fmtTime(new Date(ms),cur.tz):"–";
  const mine=photoPlans().filter(p=>p.t===cur.id&&p.start>Date.now()).sort((a,b)=>a.start-b.start);
  const w=photoPlanWindow(L,photoDay,photoPlan.kind);
  return `<div class="section"><h3>Plan a shoot</h3><p class="fine" style="margin-top:0">Choose the light and the places you most want, and the app nudges you to head there.</p>
    <div class="phPlanLbl">The light · ${esc(photoDayName(photoDay))}</div><div class="seg phSeg">${kinds.map(([k,n,t])=>`<button class="${photoPlan.kind===k?"on":""}" onclick="setPlanKind('${k}')">${n}${t?`<small>${at(t)}</small>`:""}</button>`).join("")}</div>
    ${photoPlan.kind==="custom"?`<label class="phTime">Time <input type="time" value="${photoPlan.custom}" onchange="setPlanCustom(this.value)"></label>`:""}
    ${all.length?`<div class="phPlanLbl">Where (tap the ones you want)</div><div class="phChips">${all.map(c=>`<button class="phChip${photoPlan.spots.includes(c.i)?" on":""}" aria-pressed="${photoPlan.spots.includes(c.i)}" onclick="togglePlanSpot(${c.i})">${esc(c.p.n)}</button>`).join("")}</div>`:""}
    <div class="phPlanLbl">Nudge me</div><div class="seg phSeg">${[15,30,45,60].map(n=>`<button class="${photoPlan.lead===n?"on":""}" onclick="setPlanLead(${n})">${n} min before</button>`).join("")}</div>
    <button class="btn primary phPlanBtn" onclick="photoPlanAdd()">Remind me${w.start?" at "+at(w.start-photoPlan.lead*60000):""}</button>
    ${mine.length?`<div class="phPlanLbl">Your shoots</div>${mine.map(p=>`<div class="phPlan"><div><b>${esc(photoDayName(p.day))} · ${esc(p.label)}</b><small>Light ${esc(fmtTime(new Date(p.start),cur.tz))} · nudge ${p.lead} min before${p.spots.length?" · "+esc(p.spots.join(", ")):""}</small></div><button class="btn quiet" onclick="photoPlanDel(${p.id})">Remove</button></div>`).join("")}`:""}</div>`;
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
    +photoPlanHtml(L,photoSpots().map(c=>({...c,s:photoSpot(c.p)})).filter(c=>c.s))
    +`<div class="section"><h3>On track in that light</h3>${lit.join("")||`<p class="fine">${ss.length?"No session runs in golden light or after dark this day.":"No timetable yet for this day."}</p>`}</div>`
    +`<div class="section"><h3>Viewing spots</h3>${spots.length?`<div class="seg phSeg">${segHtml(photoWhen,whens.map(w=>[w[0],w[1]]),"setPhotoWhen")}</div>`
      +spots.map(c=>{ const [t,cls]=photoFall(sun,c.s.az); return `<button class="phSpot" onclick="photoShow(${c.i})"><b>${esc(c.p.n)}</b><span class="phFall ${cls}">${t}</span><small>${photoRange(c.s.m)}</small>${c.p.d&&!/^General admission viewing area$/i.test(c.p.d)?`<small>${esc(c.p.d)}</small>`:""}</button>`; }).join("")
      +`<p class="fine">Light is worked out for looking at the nearest bit of track. Trees, stands and clouds aren't counted, and spot positions are approximate.</p>`:`<p class="fine">No viewing spots are mapped here yet.</p>`}</div>`;
}
photoApply();
