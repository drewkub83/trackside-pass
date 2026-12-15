/* ---- Meet me here: send a friend a pin on the track map ----
   The link is https://tracksidepass.com/invite/#meet=<track>,<lat>,<lng> (the part after # is never sent to the web server; /invite/ is the
   path the phone apps open). Opening it saves the pin on this phone (K.meet) for a few days and shows it on that track's map. No account. */
const MEET_DAYS=4;
let meetDraft=null;
function meetLoad(){ try{ const m=JSON.parse(localStorage.getItem(K.meet)||"null"); return m&&Date.now()-m.at<MEET_DAYS*864e5?m:null; }catch(e){ return null; } }
/* the saved pin in map units, only for the track on screen */
function meetPoint(){ const m=meetLoad(); if(!m||!cur||m.t!==cur.id||!cur.geo) return null; const q=geoToXY(m.lat,m.lng); return inMap(q.x,q.y)?{n:"Meeting spot",x:q.x,y:q.y}:null; }
function renderMeet(){
  const layer=document.getElementById("meetLayer"); if(!layer) return;
  const p=meetDraft&&meetDraft.t===cur.id?meetDraft:meetPoint();
  layer.innerHTML=p?`<g id="meetPin" transform="translate(${p.x},${p.y})"><g class="sc"><path d="M0,2 C-7,-7 -11,-12 -11,-18 a11,11 0 0 1 22,0 c0,6 -4,11 -11,20z" fill="var(--gate)" stroke="#fff" stroke-width="2"/><circle cx="-3.6" cy="-18" r="2.8" fill="#fff"/><circle cx="3.6" cy="-18" r="2.8" fill="#fff"/></g></g>`:"";
  applyView();
}
/* the closest named thing, so the message reads well without opening the link */
function meetNear(x,y){
  const mPer=(cur.geo.n-cur.geo.s)*111000/cur.vb[3]; let best=null;
  const see=(n,px,py)=>{ const d=Math.hypot(px-x,py-y)*mPer; if(n&&d<=150&&(!best||d<best.d)) best={n,d}; };
  (cur.labels||[]).forEach(l=>see(l[2],l[0],l[1]));
  const ov=layoutOverrides(); cur.pois.map(p=>applyOv(p,ov[pid(p)])).forEach(p=>{ if(!p.del&&["stand","view","gate"].includes(p.k)) see(p.n,p.x,p.y); });
  return best&&best.n;
}
function meetShare(x,y){
  if(!cur||!cur.geo) return;
  const g=xyToGeo(x,y), near=meetNear(x,y);
  const text=`Meet me here at ${cur.short}${near?`, near ${near}`:""}: https://tracksidepass.com/invite/#meet=${cur.id},${g.lat.toFixed(5)},${g.lng.toFixed(5)}`;
  if(navigator.share) navigator.share({title:"Meet me here",text}).catch(()=>{});
  else if(navigator.clipboard) navigator.clipboard.writeText(text).then(()=>toast("Copied. Paste it into a message.")).catch(()=>toast("Couldn't share from this browser."));
  else toast("Couldn't share from this browser.");
}
function meetSheet(incoming){
  document.getElementById("meetTitle").textContent=incoming?"A friend wants to meet here":"Meet me here";
  const p=meetDraft&&meetDraft.t===cur.id?meetDraft:meetPoint(); if(!p) return;
  const near=meetNear(p.x,p.y), wm=walkMetresTo(p.x,p.y), wo=walkOrigin();
  document.getElementById("meetText").textContent=[near?`Near ${near}.`:"",wm!==null?`${Math.max(1,Math.round(wm/80))} min walk from ${wo.l}.`:"",incoming?"":"Your friend gets a link that drops this pin on their map."].filter(Boolean).join(" ");
  document.getElementById("meetSendRow").hidden=!!incoming; document.getElementById("meetGoRow").hidden=!incoming;
  showSheet("shMeet");
}
/* press and hold on the map */
function meetAt(x,y){ closeSheet(); meetDraft={t:cur.id,x:Math.round(x),y:Math.round(y)}; renderMeet(); }
function meetSend(){ const d=meetDraft; if(d) meetShare(d.x,d.y); }
function meetClose(){ meetDraft=null; closeSheet(); renderMeet(); }
function meetRemove(){ try{ localStorage.removeItem(K.meet); }catch(e){} if(routeDest==="meet") clearRoute(); meetClose(); toast("Meeting spot removed."); }
function meetGo(){
  if(!meetPoint()||!cur.route){ toast("Directions aren't available on this track yet."); return; }
  routeDest="meet"; following=false; devHeading=null; const sel=document.getElementById("dirFrom"), os=routeOrigins(); sel.innerHTML=os.map(o=>`<option value="${o.v}">${o.l}</option>`).join(""); sel.value=os[0].v;
  const w=document.getElementById("dirWalk"); if(w) w.textContent="Start walking"; showSheet("shDir"); computeRoute();
}
/* a link was opened: keep the pin and show it */
function meetTake(url){
  const m=/#meet=([a-z0-9-]+),(-?\d{1,2}\.\d{3,7}),(-?\d{1,3}\.\d{3,7})/.exec(String(url||"")); if(!m) return false;
  const t=TRACKS.find(x=>x.id===m[1]); if(!t) return false;
  try{ localStorage.setItem(K.meet,JSON.stringify({t:t.id,lat:+m[2],lng:+m[3],at:Date.now()})); }catch(e){ return false; }
  return true;
}
function meetOpen(){
  const m=meetLoad(); if(!m) return;
  openTrack(m.t,"home").then(()=>{
    if(!cur||cur.id!==m.t||!meetPoint()) return;
    meetDraft=null; if(isWide()) setWideRight("map"); else leaveHub(); renderMeet(); meetSheet(true);
  });
}
(function(){
  const wrap=document.getElementById("mapWrap"); let timer=null, at=null;
  const stop=()=>{ clearTimeout(timer); timer=null; };
  wrap.addEventListener("pointerdown",e=>{
    stop(); window.meetHeld=false;
    if(!e.isPrimary||e.button>0||editing||placing||e.target.closest(".sheet,.poi,#spotPin,#meetPin")) return;
    at={x:e.clientX,y:e.clientY};
    timer=setTimeout(()=>{ timer=null; const svg=document.getElementById("mapSvg"), ctm=svg&&svg.getScreenCTM(); if(!ctm||!cur.geo) return;
      const pt=svg.createSVGPoint(); pt.x=at.x; pt.y=at.y; const q=pt.matrixTransform(ctm.inverse()); if(!inMap(q.x,q.y)) return;
      window.meetHeld=true; try{ if(LSget(K.haptics,"1")==="1"&&navigator.vibrate) navigator.vibrate(30); }catch(x){} meetAt(q.x,q.y); },600);
  });
  wrap.addEventListener("pointermove",e=>{ if(timer&&Math.hypot(e.clientX-at.x,e.clientY-at.y)>8) stop(); });
  /* the sheet opens when the finger lifts: opened under a finger that is still down, the release would close it again */
  ["pointerup","pointercancel"].forEach(n=>wrap.addEventListener(n,()=>{ stop(); if(window.meetHeld&&meetDraft) setTimeout(()=>{ if(meetDraft) meetSheet(false); },80); }));
  wrap.addEventListener("touchstart",e=>{ if(e.touches.length>1) stop(); },{passive:true});
  wrap.addEventListener("contextmenu",e=>e.preventDefault());
  const take=url=>{ if(!meetTake(url)) return false; setTimeout(meetOpen,300); return true; };
  if(take(location.href)){ try{ history.replaceState(null,"",location.pathname+location.search); }catch(e){} }
  window.addEventListener("hashchange",()=>{ if(take(location.href)){ try{ history.replaceState(null,"",location.pathname+location.search); }catch(e){} } });
  const A=window.Capacitor&&Capacitor.isNativePlatform&&Capacitor.isNativePlatform()&&Capacitor.Plugins&&Capacitor.Plugins.App;
  if(A&&A.addListener){
    A.addListener("appUrlOpen",ev=>{ if(ev) take(ev.url); });
    if(A.getLaunchUrl) A.getLaunchUrl().then(r=>{ if(r&&r.url&&!sessionStorage.getItem("tsp_meet")&&take(r.url)) sessionStorage.setItem("tsp_meet","1"); }).catch(()=>{});
  }
})();
