/* Wide screens: an unfolded iPhone Duo or other foldable, a tablet. Two pages side by side (designed with and approved by the owner, Dec 24 2026).
   The newest page is always on the right and the page you came from on the left. A tap on the right page slides it to the left and opens the next one
   beside it; a tap on the left page only swaps the right one; the pill starts again beside Home. Home alone has the Race Day hub of its weekend beside it,
   and a track shows its hub on the left with the schedule, map, Info or Photo on the right. Back undoes one step and always changes what you see.
   One background lies behind both pages (#wash) in the newest page's series colours. Nothing here runs on a phone: <html class="wide"> decides. */
const WIDE_MQ=window.matchMedia("(min-width:660px) and (min-height:520px)"), isWide=()=>WIDE_MQ.matches;
const WIDE_EASE="cubic-bezier(.32,.72,0,1)", WIDE_MS=550;
const wEl=id=>document.getElementById(id);
let wideSt=["home"];                       /* the steps taken, oldest first: ids of .screen sections */
let wideHub="", wideWait=false, wideNone=false, wideNow=["home"];   /* the track whose hub is loaded beside Home; true while it loads; true when there is none to load; the pages on screen */
let wideTap=null, wideOpen={};             /* the last tap {page, nav, js}; per page, the row that is open (its onclick) */
let wideBase="events", wideTouched=false;  /* the view a track opens with on the right; true once you chose another */
let wideLoading=false, wideKeep=null;      /* true while a track is being set up (no motion); what was open when the phone was closed */

/* the pages on screen for a list of steps. "detail" alone is a track over both halves */
function wideView(st=wideSt){
  if(st.length===1) return wideHub&&cur&&cur.id===wideHub?["home","detail"]:wideNone?["home","play"]:["home"];
  return st[st.length-1]==="detail"?["detail"]:st.slice(-2);
}
const wideHalf=()=>{ const p=wEl("wideX"); return p?p.offsetWidth:0; };   /* how far a page travels from the right place to the left one */
function wideParts(){
  const d=wEl("detail"), out=[...document.querySelectorAll(".app>.screen.on,.app>.screen.on2")];
  if(d.classList.contains("on")&&d.dataset.slot==="both") out.push(...[wEl("hubView"),...d.querySelectorAll(".panel.on:not(#pMap)"),wEl("mapWrap")].filter(e=>e&&getComputedStyle(e).display!=="none"));
  return out;
}
let wideRun=[];
function wideTidy(){ wideRun.forEach(a=>a.cancel()); wideRun=[]; document.querySelectorAll(".wgo").forEach(e=>{ e.classList.remove("wgo"); e.style.left=e.style.width=e.style.right=""; }); }
/* run change() and slide every page from where it is on screen now to where it belongs. dir 1: a step on, -1: a step back. drag: leave the motion stopped at its start, for a finger to move */
function wideMove(change,dir=1,drag=false){
  const was=[...new Set([...wideParts(),...document.querySelectorAll(".wgo")])].map(el=>({el,x:el.getBoundingClientRect().left,w:el.offsetWidth,o:+getComputedStyle(el).opacity}));
  wideTidy(); change();
  if(wideLoading||document.hidden||!was.length||!document.body.animate) return;
  const D=wideHalf(), app=document.querySelector(".app").getBoundingClientRect(), mid=app.left+app.width/2-60, calm=matchMedia("(prefers-reduced-motion:reduce)").matches;
  const now=wideParts().map(el=>({el,x:el.getBoundingClientRect().left,w:was.find(q=>q.el===el)})), slid=now.some(n=>n.w&&Math.abs(n.w.x-n.x)>1), kept=now.some(n=>n.w);
  const opt=drag?{duration:1000,easing:"linear",fill:"both"}:{duration:calm?200:WIDE_MS,easing:calm?"ease":WIDE_EASE,fill:"backwards"};
  const run=(el,x0,o0,x1,o1)=>{ const k=(x,o)=>({transform:`translate3d(${calm?0:x}px,0,0)`,opacity:o}), a=el.animate(drag&&o1===0?[k(x0,1),{...k(x0+(x1-x0)*.6,1),offset:.6},k(x1,0)]:[k(x0,o0),k(x1,o1)],opt); if(drag) a.pause(); wideRun.push(a); };
  now.forEach(({el,x,w})=>{
    if(w){ if(Math.abs(w.x-x)>1||w.o<.99) run(el,w.x-x,w.o,0,1); return; }
    run(el,dir>0?(slid&&x>mid?D:x>mid?70:0):(x<mid||!kept?-D:0),0,0,1);
  });
  was.filter(q=>!now.some(n=>n.el===q.el)).forEach(q=>{
    const el=q.el, box=el.closest(".app>.screen"), base=el===box?app.left:box.getBoundingClientRect().left;
    el.classList.add("wgo"); el.style.left=(q.x-base)+"px"; el.style.width=q.w+"px"; el.style.right="auto";
    run(el,0,q.o,dir>0?(slid&&q.x<mid?-D:0):(q.x>mid||el.id==="detail"?app.right-mid:slid||!kept?D:0),0);
  });
  if(!drag){ const mine=wideRun; Promise.all(mine.map(a=>a.finished)).then(()=>{ if(wideRun===mine) wideTidy(); },()=>{}); }
}
/* put the pages of wideSt on screen */
function wideShow(dir=1,drag=false){
  document.querySelectorAll(".app>.screen.on,.app>.screen.on2").forEach(s=>{ s._y=s.scrollTop; });
  const V=wideNow=wideView();
  wideMove(()=>{
    const d=wEl("detail"), i=V.indexOf("detail"); if(i>=0) d.dataset.slot=V.length===1?"both":i?"right":"left";
    document.querySelectorAll(".app>.screen").forEach(s=>{ const k=V.indexOf(s.id), was=s.classList.contains("on")||s.classList.contains("on2"); s.classList.toggle("on",k===0); s.classList.toggle("on2",k===1); if(k>=0&&!was&&s.id!=="detail") s.scrollTop=dir<0?s._y||0:0; });
    if(V[1]==="play"&&wideSt.length===1) renderPlay();
  },dir,drag);
  document.documentElement.classList.toggle("wideback",wideSt.length>1);
  syncMapMode(); syncHomeTabs(); wideMark(); wideTint();
}
/* open a page from the one that was tapped */
function wideGo(id){
  const t=wideTap, V=wideNow, full=wideSt.length===1?V:wideSt, i=t&&!t.nav?full.lastIndexOf(t.page):-1, before=wideSt.join();
  if(id==="home") wideSt=["home"];
  else if(t&&t.nav) wideSt=["home",id];
  else { const at=i>=0&&V.includes(t.page)?i:full.length-1; if(t&&t.js&&full[at]===t.page&&t.page!==id) wideOpen[t.page]=t.js; wideSt=full.slice(0,at+1).filter(x=>x!==id).concat(id); if(wideSt[0]!=="home") wideSt.unshift("home"); }
  if(t&&t.nav) wideOpen={};
  wideTap=null;
  const same=before===wideSt.join(), r=same&&t&&t.page!==id&&wEl(id);
  wideShow(id==="home"?-1:1); if(id==="home") wideHome();
  if(r&&r.animate&&!wideLoading){ r.scrollTop=0; wideRun.push(r.animate([{opacity:0},{opacity:1}],{duration:260,easing:"ease"})); }   /* another row on the left: the same page with new words */
}
/* what Back does to the steps. page: whose Back button it was (it closes, with what it opened); none: the newest page */
function wideLess(page){
  const now=wideView().join(), i=page?wideSt.indexOf(page):-1; let st=wideSt.slice(0,i>0?i:-1); if(!st.length) st=["home"];
  while(st.length>1&&wideView(st).join()===now) st=st.slice(0,-1);
  return st;
}
function wideLeft(had){   /* after a step back: tidy up what was closed */
  if(had.includes("detail")&&!wideSt.includes("detail")){ stopGps(); if(typeof photoClear==="function") photoClear(); closeSheet(); }
  delete wideOpen[wideView()[1]]; wideMark();
  if(wideSt.length===1){ renderHome(); wideHome(); }
}
function wideBack(page){ if(wideSt.length===1) return; const had=wideSt; wideTap=null; wideSt=wideLess(page); wideShow(-1); wideLeft(had); }
function pageBack(page,to){ if(isWide()) wideBack(page); else showScreen(to); }
/* one step back as three parts, so a finger can hold it half way: show it, take it back, finish it */
function wideStep(){
  const d=wEl("detail"), st=wEl("settings"), sh=wEl("sheet"), V=wideView(), wr=d.dataset.wr;
  if(V[0]==="detail"&&V.length===1){
    if(sh&&!sh.hidden&&wr!=="map") return {slide:sh,done:closeSheet};
    if(typeof photoFrom!=="undefined"&&photoFrom) return {show:g=>setWideRight("photo","",g),undo:()=>setWideRight("map","photo"),done:photoBack};
    if(wr!==wideBase) return {show:g=>setWideRight(wideBase,"",g),undo:()=>setWideRight(wr),done:backToHub};
  }
  if(wideSt.length===1) return null;
  if(V[1]==="settings"&&st.dataset.view!=="list") return {done:settingsList};
  const had=wideSt, open={...wideOpen}; return {show:g=>{ wideSt=wideLess(); wideShow(-1,g); },undo:()=>{ wideSt=had; wideOpen=open; wideShow(1); },done:()=>wideLeft(had)};
}
function wideStepBack(){ const s=wideStep(); if(!s) return; if(s.show) s.show(false); s.done(); }
/* Home alone: the hub of its weekend beside it (at the track, the one you are at). Without the map file (no signal yet) the Podium page stands in */
function wideHome(){
  if(!isWide()||wideSt.length>1) return; const c=heroPick(), t=c&&c.t;
  if(!t){ wideHub=""; if(!wideNone){ wideNone=true; wideShow(); } return; }
  if(wideHub===t.id&&cur&&cur.id===t.id) return;
  const put=()=>{ wideWait=false; if(wideSt.length>1||!isWide()) return; wideNone=false; wideLoading=true; try{ openTrackNow(t.id,"home",true); }finally{ wideLoading=false; } wideHub=t.id; wideShow(); };
  const early=document.readyState==="loading";   /* at the start: the map needs photo.js, which loads after this file */
  if(t.mapReady&&!wideRun.length&&!early){ put(); return; }
  if(!wideWait){ wideWait=true; Promise.all([ensureMap(t),early&&new Promise(r=>addEventListener("DOMContentLoaded",r,{once:true})),new Promise(r=>setTimeout(r,wideRun.length?WIDE_MS:0))]).then(put,()=>{ wideWait=false; wideNone=true; if(wideSt.length===1&&isWide()) wideShow(); }); }
}
/* the hub beside Home was used: it becomes the page you are on, and takes both halves */
function wideOpenHub(){ if(!wideLoading&&isWide()&&wideSt.length===1&&wideView()[1]==="detail"){ wideSt=["home","detail"]; if(homeAtTrack(cur)){ wideBase="map"; startGps(true); } wideShow(); } }
/* the row on the left that is open on the right gets an outline */
function wideMark(){
  document.querySelectorAll(".wopen").forEach(e=>e.classList.remove("wopen")); const p=isWide()&&wideView()[0], js=p&&wideSt.length>1&&wideOpen[p]; if(!js||p==="detail") return;
  const b=[...wEl(p).querySelectorAll(":is(.litCard,.litRow,.track-row)[onclick]")].find(e=>e.getAttribute("onclick")===js); if(b) b.classList.add("wopen");
}
document.addEventListener("click",e=>{ if(!isWide()||!e.target.closest) return; const p=e.target.closest(".app>.screen"), nav=!!e.target.closest("#homeTabs"), b=e.target.closest("[onclick]"); if(p||nav) wideTap={page:p?p.id:"",nav,js:b?b.getAttribute("onclick"):""}; },true);

/* ---- one background behind both pages: the newest page's colours fall from a long tilted line across them, so there is no seam at the fold ---- */
const washes=new Map();
function wideWash(id){
  const dark=isDark(), key=[TILE_PARENT[id]||id,dark].join("|"); if(washes.has(key)) return washes.get(key);
  const [a,b,c,e]=tileColors(id), paper=litVars(id)["--paper"], pg=hexRgb(paper), deep=litDeep(a);
  const R=tileRamp(dark?[[0,deep],[.45,mixHex(deep,paper,.5)],[1,paper]]:[[0,mixHex(c,"#FFFFFF",.25)],[.12,c],[.55,mixHex(b,c,.12)],[1,e]]), reach=dark?330:235;
  const cv=document.createElement("canvas"), w=cv.width=476, h=cv.height=335, g=cv.getContext("2d"), im=g.createImageData(w,h), A=[-260,262], dx=1480, dy=-240; let p=0;
  for(let y=0;y<h;y++){ let m=Math.min(1,Math.max(0,(y*2-170)/290)); m=m*m*(3-2*m);
    for(let x=0;x<w;x++){ const X=x*2, Y=y*2, u=Math.min(1,Math.max(0,((X-A[0])*dx+(Y-A[1])*dy)/(dx*dx+dy*dy))), d=Math.hypot(X-A[0]-u*dx,Y-A[1]-u*dy), q=R[Math.min(1024,Math.round((Math.sqrt(d*d+900)-30)/reach*1024))], n=Math.random()-.5;
      for(let k=0;k<3;k++) im.data[p++]=q[k]+(pg[k]-q[k])*m+n; im.data[p++]=255; } }
  g.putImageData(im,0,0); const el=document.createElement("div"); el.style.background=paper; el.append(cv); wEl("wash").append(el); void el.offsetWidth; washes.set(key,el); return el;
}
const wideLit=()=>[...document.querySelectorAll(".app>.screen.lit,#detail .lit")];
function wideTint(){
  if(!isWide()) return; const V=wideView(), top=V.includes("detail")?(wideSt.length===1?"home":V[1]||"hubView"):V[V.length-1], src=wEl(top==="detail"?"hubView":top), id=src&&src.dataset.lit; if(id===undefined) return;
  const v=litVars(id); wideLit().concat([...document.querySelectorAll(".tabs")]).forEach(el=>LIT_KEYS.forEach(k=>el.style.setProperty(k,v[k])));
  const w=wideWash(id); washes.forEach(x=>x.classList.toggle("on",x===w));
}
/* a phone again: every page takes its own colours back */
function wideUntint(){ wideLit().forEach(el=>litScreen(el,null,el.dataset.lit)); document.querySelectorAll(".tabs").forEach(b=>LIT_KEYS.forEach(k=>b.style.removeProperty(k))); }

/* ---- opening and closing the phone ----
   Closing keeps the page you opened. At a track it shows the Race Day hub of the race you are at, unless you had chosen that track's map, schedule, Info or Photo.
   What only stood beside another page (the hub beside Home, the schedule beside a hub) goes. Opening again brings both halves back. */
const widePanel=()=>{ const s=document.querySelector(".screen.on"), p=s&&s.id==="detail"&&s.querySelector(".panel.on"); return (s?s.id:"home")+(p?"|"+(cur&&cur.id)+"|"+(p.id==="pMap"?(hubMode?"hub":"map"):p.id):""); };
function wideFold(){
  const d=wEl("detail"), wr=d.dataset.wr||"events", wl=d.dataset.wl||"", st=wideSt, top=st[st.length-1], at=atTrackPick(), chose=wideTouched, id0=st.includes("detail")&&cur?cur.id:"";
  wideTidy(); closeSheetIfPane(); document.documentElement.classList.remove("wideback"); document.querySelectorAll(".screen").forEach(s=>s.classList.remove("on2")); wideUntint(); wideMark(); litRedraw();
  const before=i=>{ const p=st[i-1]||"home"; return p==="catPage"?"seriesList":p==="detail"?"home":p; };
  if(st.includes("series")) seriesBack=before(st.indexOf("series")); if(st.includes("recap")) rcFrom=before(st.indexOf("recap")); if(st.includes("friendPass")) fpBack=before(st.indexOf("friendPass"));
  const keep=()=>{ wideKeep={st,wr,wl,chose,id:id0,shown:widePanel()}; };
  if(at&&!(top==="detail"&&cur&&cur.id===at.t.id&&chose)){   /* at the track: the hub of the race you are at */
    if(cur&&cur.id===at.t.id&&hubMode){ backTo="home"; showScreen("detail"); wEl("hubTabBtn").click(); keep(); } else openTrack(at.t.id,"home").then(keep);
    return;
  }
  if(top!=="catPage"&&top!=="seriesList") serCat=st.includes("catPage")?serCat:null; else if(top==="seriesList") serCat=null; renderChampList();
  if(top==="detail") backTo=before(st.indexOf("detail"));
  showScreen(top==="catPage"?"seriesList":top);
  if(top==="detail"){ const id=!chose?"hub":wr==="info"?"pInfo":wr==="photo"?"pPhoto":wr==="events"?"pEvents":"pMap";
    if(id==="hub") wEl("hubTabBtn").click();
    else { d.querySelectorAll(".panel").forEach(p=>p.classList.toggle("on",p.id===id)); if(wr==="map"&&hubMode){ exitHub(); hubReturn=true; } else hubTabs();
      d.querySelectorAll(".tabs button").forEach(b=>b.classList.toggle("on",wr==="map"?b.id==="mapTabBtn":b.dataset.p===id)); syncMapMode(); } }
  keep();
}
function closeSheetIfPane(){ const s=wEl("sheet"), d=wEl("detail"); if(s&&!s.hidden&&(d.dataset.wr!=="map"||!d.classList.contains("on"))) closeSheet(); }
function wideUnfold(){
  const s=document.querySelector(".screen.on"), p=s?s.id:"home", pn=p==="detail"&&s.querySelector(".panel.on"), k=wideKeep, back=k&&k.shown===widePanel(); wideKeep=null; wideOpen={}; wideTap=null; wideHub="";
  const list=()=>["home","seriesList",...(serCat?["catPage"]:[])], to=q=>q==="home"?["home"]:q==="seriesList"?list():HOME_TABS.includes(q)?["home",q]:q==="series"?(seriesBack==="home"?["home","series"]:list().concat("series")):q==="detail"?to(backTo==="detail"?"home":backTo).concat("detail"):to(lastTab).concat(q);
  let wr=!pn?"events":pn.id==="pInfo"?"info":pn.id==="pPhoto"?"photo":pn.id==="pEvents"?"events":hubMode?"":"map", wl="";   /* the phone's tab becomes the right-hand view */
  wideSt=to(p); if(back&&(!k.id||cur&&cur.id===k.id)){ wideSt=k.st; wr=k.wr; wl=k.wl; }
  const lead=heroPick(); if(cur&&lead&&lead.t.id===cur.id&&hubMode&&wEl("hubBody").innerHTML) wideHub=cur.id;
  wideBase=cur&&homeAtTrack(cur)?"map":"events"; renderChampList(); litRedraw();
  wideLoading=true; try{ wideShow(); if(cur&&(wideSt.includes("detail")||wideHub)){ setWideRight(wr||wideBase,wl); if(back&&k) wideTouched=k.chose; } }finally{ wideLoading=false; }
  wideHome(); wideTint();
}
function onWideChange(){
  if(document.documentElement.classList.contains("wide")===WIDE_MQ.matches) return;
  document.documentElement.classList.toggle("wide",WIDE_MQ.matches);
  if(WIDE_MQ.matches) wideUnfold(); else wideFold();
  try{ applyView(); window.dispatchEvent(new Event("resize")); }catch(e){}
}
WIDE_MQ.addEventListener("change",onWideChange); window.addEventListener("resize",()=>setTimeout(onWideChange,60));

/* ---- swipe back with the phone open: from the far left edge or from the fold (so it never fights with moving the map). The right page follows the finger off
   the screen while the page behind it comes over; let go early and it springs back. A finger can catch it again while it settles. ---- */
(function(){
  const add=(id,html="")=>{ const e=document.createElement("div"); e.id=id; e.setAttribute("aria-hidden","true"); e.innerHTML=html; return e; }, wash=add("wash",'<i id="wideX"></i>'), app=document.querySelector(".app");
  app.before(wash);
  let step=null, p=0, v=0, x0=0, y0=0, T=1, raf=0, last=[], seen=0, held=false, moved=false;
  const put=()=>wideRun.forEach(a=>{ a.currentTime=Math.min(1,Math.max(0,p))*1000; });
  const end=ok=>{ const s=step; step=null; wideTidy(); if(ok) s.done(); else if(s.undo){ wideLoading=true; try{ s.undo(); }finally{ wideLoading=false; } } };
  const settle=to=>{ let t0=performance.now(); const w=18, tick=t=>{ const dt=Math.min(.032,(t-t0)/1000), c=p-to, k=v+w*c, e=Math.exp(-w*dt); t0=t; p=to+(c+k*dt)*e; v=(v-w*k*dt)*e; put(); if(Math.abs(p-to)<.002&&Math.abs(v)<.02||p<0&&!to||p>1&&to){ raf=0; end(!!to); } else raf=requestAnimationFrame(tick); }; raf=requestAnimationFrame(tick); };   /* a spring without bounce that starts at the finger's speed */
  for(const id of ["gripEdge","gripFold"]){ const g=add(id); app.append(g);
    g.addEventListener("pointerdown",e=>{ if(held||!e.isPrimary) return; g.setPointerCapture(e.pointerId); held=true; moved=false; x0=e.clientX; y0=e.clientY; last=[[e.clientX,e.timeStamp]]; if(raf){ cancelAnimationFrame(raf); raf=0; moved=true; x0-=p*T; } });
    g.addEventListener("pointermove",e=>{ if(!held) return; const dx=e.clientX-x0, dy=e.clientY-y0;
      if(!moved){ if(Math.hypot(dx,dy)<8) return; if(dx<0||Math.abs(dy)>dx*1.2){ held=false; return; } step=wideStep(); if(!step){ held=false; return; } moved=true; x0+=8; p=v=0;
        const r=app.getBoundingClientRect(); T=r.width/2+60;
        if(step.show) step.show(true); else if(step.slide){ const a=step.slide.animate([{transform:"none"},{transform:`translate3d(${T}px,0,0)`}],{duration:1000,fill:"both"}); a.pause(); wideRun.push(a); } }
      last.push([e.clientX,e.timeStamp]); last=last.filter(q=>e.timeStamp-q[1]<90); p=(e.clientX-x0)/T; put(); seen=performance.now(); });   /* seen: a pause before letting go is counted from here, so a busy moment in the app is not taken for one */
    const up=(e,off)=>{ if(!held) return; held=false; if(!moved){ if(off) return; g.style.pointerEvents="none"; const el=document.elementFromPoint(e.clientX,e.clientY); g.style.pointerEvents=""; const b=el&&el.closest("button,a,[onclick]"); if(b) b.click(); return; }   /* only a tap: hand it to what lies under the strip */
      if(!step) return; const [a,b]=[last[0],last[last.length-1]]; v=b[1]>a[1]&&performance.now()-seen<80?(b[0]-a[0])/(b[1]-a[1])*1000/T:0; settle(!off&&p+v*.2>.3?1:0); };
    g.addEventListener("pointerup",e=>up(e,false)); g.addEventListener("pointercancel",e=>up(e,true));
  }
})();
