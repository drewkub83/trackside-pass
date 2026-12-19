/* ---- Photographer tab (opt-in in Settings): the light, what is on track in it, and how it falls at each viewing spot ----
   Everything is worked out on the phone from the date and the track's position, so it works with no signal. The direction of the light at
   a spot assumes you look at the nearest bit of track; trees, stands and clouds are not known. */
let photoDay="", photoWhen="pm";
function photoOn(){ return LSget(K.photo,"0")==="1"; }
function renderPhotoSw(){ const b=document.getElementById("photoSw"); if(b){ b.classList.toggle("on",photoOn()); b.setAttribute("aria-checked",photoOn()); } renderPhotoSettings(); }
/* Settings > Photo (Dec 19 2026): the tab itself, and which photo nudges may come. Nudges only ever come for things added on a track's Photo tab. */
function photoNudgePrefs(){ let o={}; try{ o=JSON.parse(LSget(K.photoNudge,"{}"))||{}; }catch(e){} return {light:o.light!==false,moment:o.moment!==false}; }
function renderPhotoSettings(){
  const rows=document.getElementById("photoNudgeRows"); if(!rows) return; rows.hidden=!photoOn();
  const P=photoNudgePrefs(); [["photoLightSw",P.light],["photoMomentSw",P.moment]].forEach(([id,on])=>{ const b=document.getElementById(id); if(b){ b.classList.toggle("on",on); b.setAttribute("aria-checked",on); } });
  const seg=document.getElementById("photoLeadSeg"), lead=photoPlanLoad().lead;
  if(seg) seg.innerHTML=[15,30,45,60].map(n=>`<button class="${lead===n?"on":""}" aria-pressed="${lead===n}" onclick="photoPlanLead(${n})">${n} min</button>`).join("");
  const lr=document.getElementById("photoLeadRow"); if(lr) lr.hidden=!(P.light||P.moment);
}
async function togglePhotoNudge(kind){
  const P=photoNudgePrefs(); P[kind]=!P[kind]; LSset(K.photoNudge,JSON.stringify(P)); renderPhotoSettings();
  await photoPlansSync(P[kind]);
  if(!P[kind]) toast(kind==="light"?"Golden hour nudges off. Your photo plans stay.":"Moment nudges off. Your photo plans stay.");
}
function photoApply(){
  const btn=document.getElementById("photoTabBtn"); if(btn) btn.hidden=!photoOn(); renderPhotoSw();
  const sb=document.getElementById("lightBtn"); if(sb) sb.hidden=!photoOn(); if(!photoOn()) lightOff();
  if(!photoOn()){ const p=document.getElementById("pPhoto"); if(p&&p.classList.contains("on")){ if(isWide()) setWideRight("events"); else document.getElementById("hubTabBtn").click(); } }
}
function togglePhoto(){ LSset(K.photo,photoOn()?"0":"1"); photoApply(); photoPlansSync(false); if(typeof spMarkMap==="function") spMarkMap(); if(photoOn()) toast("Added. Open a track to find the Photo tab."); }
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
/* the day the tab opens on: today during the weekend, otherwise the first day with something on track (a weekend can open with a day of nothing) */
function photoStartDay(days){ const today=trackToday(cur); if(days[0]===today) return today; const ss=sessionsOf(cur); return days.find(d=>ss.some(s=>s.d===d))||days[0]; }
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
  setMode(cur.pois[i]&&cur.pois[i].k==="view"?"view":null); selectPoi(i);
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
  lightOff();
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
function photoPlanCtx(){ const days=photoDays(); if(!days.includes(photoDay)) photoDay=photoStartDay(days); return {day:photoDay,kind:PHOTO_KINDS[photoWhen]?photoWhen:"pm"}; }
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
  if(!photoOn()) return true;   // tab switched off: no photo nudges at all (the plans stay for when it is back on)
  const P=photoNudgePrefs(), o=photoPlanLoad(), now=Date.now(), list=o.list.filter(g=>(g.moment?P.moment:g.spots.length&&P.light)&&g.start-o.lead*60000>now).sort((a,b)=>a.start-b.start).slice(0,40); if(!list.length) return true;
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
  o.list=o.list.filter(x=>x.spots.length||x.moment); if(g.spots.length) g.body=photoPlanBody(g);
  photoPlanSave(o); const ok=await photoPlansSync(added); renderPhoto(); if(typeof photoSheet==="function"&&popPoi) photoSheet(popPoi,popI);
  if(added) toast(!photoNudgePrefs().light?"Added to your plan. Golden hour nudges are off in Settings > Photo.":!nativeNotifier()?"Added. Nudges work in the iPhone app.":ok?`Added. I'll nudge you ${o.lead} min before ${g.label.toLowerCase()}.`:"Added, but notifications are off for this app.");
}
async function photoPlanDel(day,kind){ const o=photoPlanLoad(); o.list=o.list.filter(g=>!(g.t===cur.id&&g.day===day&&g.kind===kind)); photoPlanSave(o); await photoPlansSync(false); renderPhoto(); if(typeof photoSheet==="function"&&popPoi) photoSheet(popPoi,popI); }
async function photoPlanLead(n){ const o=photoPlanLoad(); o.lead=+n; photoPlanSave(o); await photoPlansSync(false); renderPhotoSettings(); renderPhoto(); }
/* the button on a viewing spot's map sheet */
function photoSheet(p,i){
  if(typeof spSheet==="function") spSheet(p,i);
  const row=document.getElementById("pcPlan"); if(!row) return; const show=photoOn()&&p&&p.k==="view"&&i<cur.pois.length&&cur.geo; row.hidden=!show; if(!show) return;
  const c=photoPlanCtx(), btn=document.getElementById("pcPlanBtn"), inPlan=photoPlanIn(i);
  document.getElementById("pcPlanText").textContent=inPlan?`In your photo plan · ${PHOTO_KINDS[c.kind]}, ${photoDayName(c.day)}`:`Photo plan · ${PHOTO_KINDS[c.kind]}, ${photoDayName(c.day)}`;
  btn.textContent=inPlan?"Remove":"Add"; btn.onclick=()=>photoPlanToggle(i);
}
function photoPlanHtml(){
  const o=photoPlanLoad(), mine=o.list.filter(g=>g.t===cur.id&&(g.spots.length||g.moment)&&g.start>Date.now()).sort((a,b)=>a.start-b.start); if(!mine.length) return "";
  return `<div class="section"><h3>Your photo plan</h3>${mine.map(g=>`<div class="phPlan"><div><b>${esc(photoDayName(g.day))} · ${esc(g.label)}</b><small>${g.moment?"":"Light "}${esc(fmtTime(new Date(g.start),cur.tz))} · ${esc(g.moment?g.name:g.spots.map(s=>s.n).join(", "))}</small></div><button class="btn quiet" onclick="photoPlanDel('${g.day}','${g.kind}')">Remove</button></div>`).join("")}
    <p class="fine">${(()=>{ const P=photoNudgePrefs(); return P.light&&P.moment?`Nudges come ${o.lead} min before. Change it in Settings > Photo.`:P.light||P.moment?`${P.light?"Golden hour":"Moment"} nudges come ${o.lead} min before; ${P.light?"moment":"golden hour"} nudges are off. Settings > Photo.`:"Photo nudges are off in Settings > Photo."; })()}</p></div>`;
}
function renderPhoto(){
  const box=document.getElementById("photoBody"); if(!box||!cur||!cur.geo||!photoOn()) return;
  const days=photoDays(); if(!days.includes(photoDay)) photoDay=photoStartDay(days);
  const today=trackToday(cur), L=photoLight(photoDay), at=ms=>ms?fmtTime(new Date(ms),cur.tz):"–", span=(a,b)=>a&&b?`${at(a)} – ${at(b)}`:"–";
  const [lat,lon]=photoGeo();
  /* what is on track while the light is good or gone */
  const ss=sessionsOf(cur).filter(s=>s.d===photoDay), lit=[];
  ss.forEach(s=>{ let gold=false, dark=false; for(let t=+s.start;t<+s.end;t+=600000){ const el=sunPos(t,lat,lon).el; if(el<-4) dark=true; else if(el<6) gold=true; }
    if(gold||dark) lit.push(`<div class="phRow"><b>${fmtTime(s.start,cur.tz)}</b><span>${esc(s.n)}</span><i>${[gold?"Golden light":"",dark?"After dark":""].filter(Boolean).join(" · ")}</i></div>`); });
  /* Dec 19 2026: mark the light that has a session in it */
  const busy=(a,b)=>a&&b&&ss.some(x=>+x.start<b&&+x.end>a), tag=(a,b)=>busy(a,b)?` class="phHot"`:"", em=(a,b)=>busy(a,b)?`<em>on track</em>`:"";
  const whens=[["am","Morning gold",L.rise&&L.rise+30*60000],["noon","Midday",L.noon],["pm","Evening gold",L.set&&L.set-30*60000]];
  if(photoDay===today) whens.unshift(["now","Now",Date.now()]);
  if(!whens.some(w=>w[0]===photoWhen)) photoWhen="pm";
  const when=(whens.find(w=>w[0]===photoWhen)||whens[0])[2]||L.noon, sun=sunPos(when,lat,lon);
  const spots=photoSpots().map(c=>({...c,s:photoSpot(c.p)})).filter(c=>c.s);
  box.innerHTML=
    (days.length>1?`<div class="seg phSeg">${segHtml(photoDay,days.map(d=>[d,new Date(d+"T12:00:00").toLocaleDateString(undefined,{weekday:"short"})]),"setPhotoDay")}</div>`:"")
    +`<div class="section"><div class="phHead"><h3>Light · ${photoDayName(photoDay)}</h3><button class="phMapLink" onclick="photoLightMode()">On the map ›</button></div><dl class="phLight"><div><dt>Sunrise</dt><dd>${at(L.rise)}</dd></div><div${tag(L.rise,L.goldAmEnd)}><dt>Morning golden hour${em(L.rise,L.goldAmEnd)}</dt><dd>${span(L.rise,L.goldAmEnd)}</dd></div><div${tag(L.goldPm,L.set)}><dt>Evening golden hour${em(L.goldPm,L.set)}</dt><dd>${span(L.goldPm,L.set)}</dd></div><div><dt>Sunset</dt><dd>${at(L.set)}</dd></div><div${tag(L.set,L.blueEnd)}><dt>Blue hour${em(L.set,L.blueEnd)}</dt><dd>${span(L.set,L.blueEnd)}</dd></div></dl></div>`
    +`<div class="section"><h3>On track in that light</h3>${lit.join("")||`<p class="fine">${ss.length?"No session runs in golden light or after dark this day.":"No timetable yet for this day."}</p>`}</div>`
    +photoMomentsHtml()
    +photoPlanHtml()
    +`<div class="section"><h3>Viewing spots${photoWhen==="now"?" · now":" · "+PHOTO_KINDS[photoWhen].toLowerCase()}</h3>${spots.length?`<div class="seg phSeg">${segHtml(photoWhen,whens.map(w=>[w[0],w[1]]),"setPhotoWhen")}</div>`
      +`<p class="fine phHint">${photoWhen==="now"?"Choose Morning gold, Midday or Evening gold to plan a shoot.":`Tap + to add a spot to your plan for ${esc(photoDayName(photoDay))}.`}</p>`
      +spots.map(c=>{ const [t,cls]=photoFall(sun,c.s.az), inPlan=photoPlanIn(c.i); return `<div class="phSpotRow"><button class="phSpot" onclick="photoShow(${c.i})"><b>${esc(c.p.n)}</b><span class="phFall ${cls}">${t}</span><small>${photoRange(c.s.m)}</small>${c.p.d&&!/^General admission viewing area$/i.test(c.p.d)?`<small class="phDesc">${esc(c.p.d)}</small>`:""}${typeof spHas==="function"&&spHas(cur.id,pid(cur.pois[c.i]))?`<span class="spThumbs" data-i="${c.i}"></span>`:""}</button>${photoWhen==="now"?"":`<button class="phAdd${inPlan?" on":""}" aria-pressed="${inPlan}" aria-label="${inPlan?"Remove from":"Add to"} photo plan" onclick="photoPlanToggle(${c.i})"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${inPlan?"M5 12.5l4.5 4.5L19 7.5":"M12 5v14M5 12h14"}"/></svg></button>`}</div>`; }).join("")
      +`<p class="fine">Light is worked out for looking at the nearest bit of track. Trees, stands and clouds aren't counted, and spot positions are approximate.</p>`:`<p class="fine">No viewing spots are mapped here yet.</p>`}</div>`;
  if(typeof spFillRows==="function") spFillRows();
}
/* ---- Moments (Dec 15 2026): race starts, finishes and fireworks or parades from the timetable, each with its own nudge. A place is shown only when the timetable entry names one (`at`: a badge id on the track), never guessed. ---- */
const photoDayOf=ms=>new Date(ms).toLocaleDateString("en-CA",{timeZone:cur.tz});
function photoMoments(){
  const all=sessionsAllOf(cur), out=[], races=[];
  all.filter(s=>!s.fan&&!/practi|qualif|warm|test|shakedown|shootout|session|orientation|walk/i.test(s.n)).forEach(s=>{
    const base=s.n.replace(/\s*[—–-]\s*hours? .*$/i,""), prev=races.find(r=>r.n===base&&Math.abs(s.start-r.end)<=60000);   /* a 24 hour race split at midnight is one race */
    if(prev){ prev.end=s.end; prev.est=s.est; } else races.push({n:base,start:s.start,end:s.end,est:s.est}); });
  races.forEach(r=>{ out.push({ms:+r.start,type:"start",label:"Race start",n:r.n}); out.push({ms:+r.end,type:"finish",label:"Finish",n:r.n,about:true}); });
  all.filter(s=>s.fan&&/firework|parade|grid walk/i.test(s.n)).forEach(s=>out.push({ms:+s.start,type:"fan",label:/firework/i.test(s.n)?"Fireworks":/parade/i.test(s.n)?"Parade":"Grid walk",n:s.n,at:s.at}));
  return out.filter(m=>photoDayOf(m.ms)===photoDay).sort((a,b)=>a.ms-b.ms);
}
const photoSkyName=el=>el<-4?"After dark":el<0?"Twilight":el<6?"Golden light":"Daylight";
const momentKind=m=>"m-"+m.ms+"-"+m.type+"-"+m.n.replace(/[^a-z0-9]/gi,"").toLowerCase().slice(0,40);
function photoMomentsHtml(){
  const list=photoMoments(); if(!list.length) return "";
  const [lat,lon]=photoGeo(), o=photoPlanLoad(), badge=id=>cur.pois.findIndex(p=>pid(p)===id);
  return `<div class="section"><h3>Moments</h3>${list.map((m,i)=>{ const on=!!photoPlanGroup(o,photoDay,momentKind(m)), at=m.at?badge(m.at):-1, past=m.ms<Date.now();
    return `<div class="phMoment"><b>${m.about?"About ":""}${fmtTime(new Date(m.ms),cur.tz)}</b><div><span>${m.label}</span><small>${esc(m.n)} · ${photoSkyName(sunPos(m.ms,lat,lon).el)}</small>${at>=0?`<button class="srcLink" onclick="photoShow(${at})">Show where</button>`:""}</div>${past?"":`<button class="phAdd${on?" on":""}" aria-pressed="${on}" aria-label="${on?"Remove the nudge for":"Nudge me for"} ${m.label.toLowerCase()}" onclick="photoMomentToggle(${i})"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${on?"M5 12.5l4.5 4.5L19 7.5":"M12 5v14M5 12h14"}"/></svg></button>`}</div>`; }).join("")}
    <p class="fine">Finish times are the scheduled ones.</p></div>`;
}
async function photoMomentToggle(i){
  const m=photoMoments()[i]; if(!m) return; const o=photoPlanLoad(), kind=momentKind(m); let added=false;
  if(photoPlanGroup(o,photoDay,kind)) o.list=o.list.filter(g=>!(g.t===cur.id&&g.day===photoDay&&g.kind===kind));
  else{ if(m.ms-o.lead*60000<=Date.now()){ toast("Too close to nudge you for that one."); return; }
    o.list.push({t:cur.id,short:cur.short,day:photoDay,kind,label:m.label,name:m.n,start:m.ms,moment:true,spots:[],body:`${m.n}: ${m.about?"about ":""}${fmtTime(new Date(m.ms),cur.tz)} ${timeWord()}. Get to your spot.`}); added=true; }
  photoPlanSave(o); const ok=await photoPlansSync(added); renderPhoto();
  if(added) toast(!photoNudgePrefs().moment?"Added to your plan. Moment nudges are off in Settings > Photo.":!nativeNotifier()?"Added. Nudges work in the iPhone app.":ok?`Added. I'll nudge you ${o.lead} min before.`:"Added, but notifications are off for this app.");
}
/* ---- Light mode (Dec 15 2026): the map under the day's light. A slider moves the time; the sun sits in its compass direction (turning the map turns it too), the map takes the colour of that light and each viewing spot is ringed by how the sun falls on it. ---- */
let lightState=null;
const LIGHT_TINTS=[[-8,18,28,80,.6],[-4,55,55,130,.5],[-0.8,190,85,105,.4],[3,255,135,40,.38],[8,255,175,75,.24],[20,255,220,160,.1],[40,255,240,210,0]];
function lightTint(el){
  const T=LIGHT_TINTS; if(el<=T[0][0]) return T[0].slice(1); if(el>=T[T.length-1][0]) return T[T.length-1].slice(1);
  let i=1; while(el>T[i][0]) i++; const a=T[i-1], b=T[i], u=(el-a[0])/(b[0]-a[0]); return [1,2,3,4].map(k=>a[k]+(b[k]-a[k])*u);
}
function photoLightMode(){
  if(!cur||!cur.geo||!photoOn()) return; if(lightState){ photoExitLight(); return; }
  const fromList=document.getElementById("pPhoto").classList.contains("on"), box=document.getElementById("pPhoto"), back={y:window.scrollY,by:box.scrollTop};
  if(fromList){ if(isWide()) setWideRight("map"); else document.getElementById("mapTabBtn").click(); }
  closeSheet(); if(parking) toggleParking(); setMode("view"); applyView();
  if(fromList) photoFrom=back;
  const days=photoDays(); if(!days.includes(photoDay)) photoDay=photoStartDay(days);
  const pm=document.getElementById("pMap"), mk=(id,cls)=>{ const e=document.createElement("div"); e.id=id; e.className=cls; return e; };
  const tint=mk("lightTint","lightTint"), sun=mk("lightSun","lightSun"), bar=mk("lightBar","lightBar");
  document.getElementById("mapWrap").after(tint,sun); pm.appendChild(bar); pm.classList.add("lightmode");
  sun.innerHTML='<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 3v7M24 38v7M3 24h7M38 24h7M9 9l5 5M34 34l5 5M39 9l-5 5M14 34l-5 5"/><circle cx="24" cy="24" r="10"/></svg>';
  lightState={t:cur.id,ms:0,key:""}; lightDay(photoDay);
  /* pull back and lift the circuit so the slider does not cover it */
  if(!isWide()){ if(!limits) computeLimits(); const v=view||cur.vb, w=v[2]*1.18, h=v[3]*1.18; following=false; animateView([v[0]+v[2]/2-w/2,v[1]+v[3]/2-h/2+h*.1,w,h],350); }
  const loop=()=>{ const s=lightState; if(!s) return; const w=document.getElementById("mapWrap");
    if(!w.offsetParent||!cur||cur.id!==s.t){ lightOff(); return; }      /* left the map */
    const ring=document.querySelector("#mapSvg .phlr"), key=[heading.toFixed(1),w.clientWidth,w.clientHeight,ring?1:0].join(); if(key!==s.key){ s.key=key; lightDraw(); }
    s.raf=requestAnimationFrame(loop); };
  loop();
}
/* a new day: the slider runs from an hour before sunrise to an hour after sunset, and starts at now (today) or an hour before sunset */
function lightDay(day){
  const s=lightState; if(!s) return; photoDay=day; const L=s.light=photoLight(day), t0=+localToDate(day,"00:00",cur.tz);
  s.from=L.rise?L.rise-36e5:t0; s.to=L.set?L.set+36e5:t0+864e5; const now=Date.now();
  s.ms=day===trackToday(cur)&&now>s.from&&now<s.to?now:L.set?L.set-36e5:L.noon;
  const days=photoDays(), bar=document.getElementById("lightBar");
  bar.innerHTML=`<div class="lbHead"><b id="lbTime"></b><span id="lbSky"></span><button class="lbX" aria-label="Close light mode" onclick="photoExitLight()"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`
    +(days.length>1?`<div class="seg phSeg">${segHtml(day,days.map(d=>[d,new Date(d+"T12:00:00").toLocaleDateString(undefined,{weekday:"short"})]),"lightDay")}</div>`:"")
    +`<input type="range" id="lbRange" min="0" max="${Math.round((s.to-s.from)/60000)}" step="5" value="${Math.round((s.ms-s.from)/60000)}" aria-label="Time of day" oninput="lightSlide(this.value)">`
    +`<div class="lbEnds"><span>Sunrise ${L.rise?fmtTime(new Date(L.rise),cur.tz):"–"}</span><span>Sunset ${L.set?fmtTime(new Date(L.set),cur.tz):"–"}</span></div>`
    +`<div class="lbKey"><span class="behind">Sun behind you</span><span class="side">From the side</span><span class="eyes">In your eyes</span></div>`;
  lightDraw();
}
function lightSlide(v){ const s=lightState; if(!s) return; s.ms=s.from+v*60000; lightDraw(); }
function lightDraw(){
  const s=lightState; if(!s) return; const [lat,lon]=photoGeo(), sun=sunPos(s.ms,lat,lon), [r,g,b,a]=lightTint(sun.el), at=((sun.az-heading)%360+360)%360;
  const c=(k,al)=>`rgba(${Math.round(Math.min(255,r*k))},${Math.round(Math.min(255,g*k))},${Math.round(Math.min(255,b*k))},${al.toFixed(3)})`;
  document.getElementById("lightTint").style.background=`linear-gradient(${at.toFixed(1)}deg,rgba(40,50,105,${(a*.85).toFixed(3)}),${c(1,a*.8)} 55%,${c(1.15,Math.min(.75,a*1.35))})`;
  /* the sun crosses the screen in a straight line, from the east side at sunrise to the west side at sunset (the line turns with the map) */
  const w=document.getElementById("mapWrap"), d=document.getElementById("lightSun"), bar=document.getElementById("lightBar");
  const W=w.clientWidth, H=bar.offsetHeight?bar.offsetTop:w.clientHeight, L=s.light, h=heading*Math.PI/180;
  const u=L.rise&&L.set?1-2*Math.max(0,Math.min(1,(s.ms-L.rise)/(L.set-L.rise))):Math.sin(sun.az*Math.PI/180);      /* 1 = east end, -1 = west end */
  d.hidden=sun.el<-0.8; d.style.left=(w.offsetLeft+W/2+Math.cos(h)*u*W*.3)+"px"; d.style.top=(H*(.45-.2*Math.abs(Math.cos(h)))-Math.sin(h)*u*H*.3)+"px"; d.classList.toggle("low",sun.el<8);
  document.getElementById("lbTime").textContent=fmtTime(new Date(s.ms),cur.tz);
  document.getElementById("lbSky").textContent=sun.el<-0.8?photoSkyName(sun.el):`${photoSkyName(sun.el)} · sun in the ${["north","north-east","east","south-east","south","south-west","west","north-west"][Math.round(sun.az/45)%8]}`;
  const ov=layoutOverrides();
  document.querySelectorAll('#mapSvg .poi[data-k="view"]').forEach(el=>{
    const p=cur.pois[+el.dataset.i], sp=p&&photoSpot(applyOv(p,ov[pid(p)])), disc=el.querySelector("circle"); if(!sp||!disc) return;
    let ring=el.querySelector(".phlr"); if(!ring){ ring=disc.cloneNode(false); ring.removeAttribute("style"); disc.parentNode.appendChild(ring); }
    ring.setAttribute("class","phlr "+photoFall(sun,sp.az)[1]);
  });
}
function lightOff(){
  if(!lightState) return; cancelAnimationFrame(lightState.raf); lightState=null;
  ["lightTint","lightSun","lightBar"].forEach(id=>{ const e=document.getElementById(id); if(e) e.remove(); });
  document.getElementById("pMap").classList.remove("lightmode"); document.querySelectorAll(".phlr").forEach(e=>e.remove());
  if(mode==="view") setMode(null);
}
function photoExitLight(){ if(photoFrom){ photoBack(); return; } lightOff(); applyView(); }
photoApply();