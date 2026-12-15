/* ---- Walk the lap: stand at every viewing spot of one track on race weekends ----
   Visits are kept on this phone (K.lap: {trackId:{spotId:time, done:time}}). A spot counts when the phone's own position is at it,
   either while the map's location is on or after tapping "I'm here" on the spot. The position is only compared on the phone. */
const LAP_MIN_SPOTS=3, LAP_NEAR_M=75;
function lapLoad(){ try{ return JSON.parse(localStorage.getItem(K.lap)||"{}")||{}; }catch(e){ return {}; } }
function lapSave(o){ try{ localStorage.setItem(K.lap,JSON.stringify(o)); }catch(e){} }
function lapDoneAny(){ return Object.values(lapLoad()).some(v=>v&&v.done); }
function lapSpots(){ const ov=layoutOverrides(); return cur.pois.map(p=>applyOv(p,ov[pid(p)])).filter(p=>p.k==="view"&&!p.del); }
function lapCounts(){ return typeof activeEvent==="function"&&!!activeEvent(cur); }
function lapSeen(p){ const v=lapLoad()[cur.id]; return !!(v&&v[pid(p)]); }
function lapStatus(spots){ spots=spots||lapSpots(); const v=lapLoad()[cur.id]||{}; return {have:spots.filter(p=>v[pid(p)]).length,need:spots.length,done:!!v.done}; }
/* shown on the "Best views" chip: how many you have stood at */
function lapCount(){ const s=lapStatus(); return s.need<LAP_MIN_SPOTS||!(s.have||lapCounts())?"":` · ${s.have}/${s.need}`; }
/* visited spots turn green on the map */
function lapPaint(){
  if(!cur) return; const v=lapLoad()[cur.id]||{};
  document.querySelectorAll('.poi[data-k="view"]').forEach(el=>{ const p=cur.pois[+el.dataset.i], dot=el.querySelector("circle[stroke],rect.sqbg"); if(p&&dot) dot.setAttribute("fill",v[pid(p)]?"#2F9E5B":KINDS.view.c); });
}
{ const _rm=renderMap; renderMap=function(){ _rm.apply(this,arguments); lapPaint(); }; }
/* how far the phone is from a map point, in metres */
function lapMetres(x,y,p){ return Math.hypot(p.x-x,p.y-y)*((cur.geo.n-cur.geo.s)*111000/cur.vb[3]); }
/* a position fix on the open track (x,y in map units, accuracy in metres): tick every spot it is at. Returns how many were new. */
function walkLapFix(x,y,accuracy){
  if(!cur||!cur.geo||!(accuracy<=LAP_NEAR_M)||!lapCounts()) return 0;
  const spots=lapSpots(), all=lapLoad(), v=all[cur.id]||{}; const hit=spots.filter(p=>!v[pid(p)]&&lapMetres(x,y,p)<=LAP_NEAR_M);
  if(!hit.length) return 0;
  hit.forEach(p=>v[pid(p)]=Date.now()); all[cur.id]=v;
  const have=spots.filter(p=>v[pid(p)]).length, finished=!v.done&&spots.length>=LAP_MIN_SPOTS&&have===spots.length;
  if(finished) v.done=Date.now();
  lapSave(all);
  if(spots.length>=LAP_MIN_SPOTS){
    toast(finished?`You walked the lap: all ${spots.length} viewing spots at ${cur.short}.`:`Viewing spot visited: ${have} of ${spots.length}.`);
    if(finished&&typeof ppOn==="function"&&ppOn()){ const pp=ppLoad(), fresh=ppEvaluate(pp); ppSave(pp); renderPassportCard(); if(fresh.length) setTimeout(()=>ppEnqueue(fresh),900); if(typeof acctPassportSync==="function") acctPassportSync(); }
    lapPaint(); if(mode==="view"){ setMode("view"); refreshMode(false); }
    if(popPoi&&popPoi.k==="view"&&sheetState==="shPoi") lapSheet(popPoi);
  }
  return hit.length;
}
/* the spot's own sheet: visited, or a button to check you in without keeping location on */
function lapSheet(p){
  const row=document.getElementById("pcLap"); if(!row) return;
  const show=p&&p.k==="view"&&!editing&&lapSpots().length>=LAP_MIN_SPOTS; row.hidden=!show; if(!show) return;
  const seen=lapSeen(p), counts=lapCounts(), s=lapStatus();
  document.getElementById("lapText").textContent=seen?`Visited. ${s.have} of ${s.need} at this track.`:counts?`Walk the lap: ${s.have} of ${s.need} visited.`:"Walk the lap: visits count on race weekends.";
  document.getElementById("lapBtn").hidden=seen||!counts;
}
function walkLapHere(){
  const p=popPoi; if(!p||!cur.geo) return;
  if(!navigator.geolocation){ toast("This phone has no location support."); return; }
  const btn=document.getElementById("lapBtn"), id=cur.id; btn.disabled=true; btn.textContent="Finding you…";
  navigator.geolocation.getCurrentPosition(pos=>{
    btn.disabled=false; btn.textContent="I'm here"; if(!cur||cur.id!==id) return;
    const {latitude,longitude,accuracy}=pos.coords, q=geoToXY(latitude,longitude);
    if(!(accuracy<=LAP_NEAR_M)){ toast("The signal isn't exact enough yet. Try again in the open."); return; }
    if(walkLapFix(q.x,q.y,accuracy)) return;
    toast(inMap(q.x,q.y)?`You're about ${distLabel(Math.round(lapMetres(q.x,q.y,p)/10)*10)} from this spot.`:"You're not at this track.");
  },err=>{ btn.disabled=false; btn.textContent="I'm here"; toast(err.code===1?"Location is off. Allow it in your phone's settings for this app.":"Couldn't find you. Try again in the open."); },{enableHighAccuracy:true,maximumAge:10000,timeout:15000});
}
