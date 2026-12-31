/* Native-shell bridge. Does nothing in a browser or the installed web app: window.Capacitor only exists inside the
   iPhone app (ios/). Loaded before app.js so every later navigator.geolocation call is already routed here.

   Why: inside the iPhone app, the web view's own geolocation asks "deft-medovik...netlify.app would like to use
   your current location" on EVERY launch, on top of the app's own one-time permission. The native location plugin
   only asks once (iOS remembers it), so this swaps it in underneath the unchanged web code: navigator.geolocation
   and navigator.permissions.query({name:"geolocation"}) keep their normal shapes. */
(function(){
  const c=window.Capacitor; if(!(c&&c.isNativePlatform&&c.isNativePlatform())) return;
  const G=c.Plugins&&c.Plugins.Geolocation; if(!G) return;
  const codeOf=e=>{ const m=String((e&&e.message)||e||""); return /denied|permission|not authorized/i.test(m)?1:/timeout|timed out/i.test(m)?3:2; };
  const toErr=e=>({code:codeOf(e),message:String((e&&e.message)||e||"location error")});
  const ids=new Map(); let n=0;
  const geo={
    getCurrentPosition(ok,err,o){ G.getCurrentPosition(o||{}).then(ok,e=>{ if(err) err(toErr(e)); }); },
    watchPosition(ok,err,o){
      const my=++n; ids.set(my,null);
      G.watchPosition(o||{},(p,e)=>{ if(p) ok(p); else if(err) err(toErr(e)); }).then(cid=>{ if(ids.has(my)) ids.set(my,cid); else G.clearWatch({id:cid}); });
      return my;
    },
    clearWatch(my){ const cid=ids.get(my); ids.delete(my); if(cid!==null&&cid!==undefined) G.clearWatch({id:cid}); }
  };
  try{ Object.defineProperty(navigator,"geolocation",{value:geo,configurable:true}); }catch(e){}
  if(navigator.permissions&&navigator.permissions.query){
    const orig=navigator.permissions.query.bind(navigator.permissions);
    navigator.permissions.query=function(d){
      if(d&&d.name==="geolocation") return G.checkPermissions().then(r=>({state:r.location==="granted"?"granted":r.location==="denied"?"denied":"prompt",onchange:null}));
      return orig(d);
    };
  }
})();

/* Android's system back button / back gesture. The app does not use browser history (screens are swapped in place),
   so without this the first press would close the whole app. Back steps exactly like the in-app back arrow and
   swipe-back (swipeBack in app.js: close the open card or sheet, Map/Events/Info -> Hub -> track list) and only
   exits from the track list itself. iOS has no such button, so this is Android only. */
(function(){
  const c=window.Capacitor; if(!(c&&c.isNativePlatform&&c.isNativePlatform()&&c.getPlatform&&c.getPlatform()==="android")) return;
  const A=c.Plugins&&c.Plugins.App; if(!A||!A.addListener) return;
  const open=id=>{ const e=document.getElementById(id); return !!(e&&!e.hidden); };
  const atRoot=()=>{ const sc=document.querySelector(".screen.on"); return (isWide()?!wideStep():!sc||sc.id==="home")&&!open("infoModal")&&!open("sheet"); };
  A.addListener("backButton",()=>{ if(atRoot()) A.exitApp(); else if(typeof swipeBack==="function") swipeBack(); });
})();

/* ---- Ask for a store rating (Dec 20 2026). Phone apps only (the Rate plugin: ios/App/App/RatePlugin.swift, android .../RatePlugin.java).
   When: the phone has had the app for 2+ days (K.firstSeen) AND opened it on 2+ different days, then 40 seconds into a visit with no pop-up
   open. Never again for RATE_GAP_DAYS. Apple and Google decide whether their card really shows (each caps it per person); we never ask
   "do you like it?" first (Apple's rules). Days used are kept in K.rate = {days:[up to 5 dates], at:"date last asked", there:"last date at Daytona"}.
   Someone who marked a Rolex 24 weekend as going is asked only after it ends, and only if the phone was found at Daytona (rateHeld). */
const RATE_AFTER_DAYS=2, RATE_GAP_DAYS=120;
const rateDayNum=d=>Date.parse(d+"T12:00:00Z")/864e5;
function rateNoteDay(st,today){ const days=(st.days||[]).filter(d=>d!==today).concat(today).sort().slice(-5); return Object.assign({},st,{days}); }
function rateDue(st,today,first){
  if(!first||rateDayNum(today)-rateDayNum(first)<RATE_AFTER_DAYS) return false;
  if((st.days||[]).length<2) return false;
  if(st.at&&rateDayNum(today)-rateDayNum(st.at)<RATE_GAP_DAYS) return false;
  return true;
}
/* evs: the Rolex 24 events marked as going, as {d, end}. A person never found there is not asked for RATE_GAP_DAYS after it. */
function rateHeld(evs,there,today){ return evs.some(e=>today<=e.end||(!(there>=e.d)&&rateDayNum(today)-rateDayNum(e.end)<RATE_GAP_DAYS)); }
function rateLoad(){ try{ return JSON.parse(localStorage.getItem(K.rate)||"{}")||{}; }catch(e){ return {}; } }
function rateNoteThere(){ try{ localStorage.setItem(K.rate,JSON.stringify(Object.assign(rateLoad(),{there:localToday()}))); }catch(e){} }
function rateGoing(){ const t=TRACKS.find(x=>x.id==="daytona"); return ((t&&t.events)||[]).filter(e=>/Rolex 24/.test(e.e)&&isGoing(t,e)).map(e=>({d:e.d,end:eventEnd(e)})); }
function rateMaybe(){
  const c=window.Capacitor, P=c&&c.Plugins&&c.Plugins.Rate; if(!(c&&c.isNativePlatform&&c.isNativePlatform()&&P)) return;
  const today=new Date().toLocaleDateString("en-CA"), st=rateNoteDay(rateLoad(),today);
  try{ localStorage.setItem(K.rate,JSON.stringify(st)); }catch(e){}
  setTimeout(()=>{
    const s=rateLoad(), open=document.getElementById("infoModal"); if(document.hidden||(open&&!open.hidden)) return;
    if(!rateDue(s,today,localStorage.getItem(K.firstSeen))||rateHeld(rateGoing(),s.there,today)) return;
    s.at=today; try{ localStorage.setItem(K.rate,JSON.stringify(s)); }catch(e){}
    P.ask().catch(()=>{});
  },40000);
}
if(typeof document!=="undefined"&&document.addEventListener) document.addEventListener("DOMContentLoaded",()=>{ try{ rateMaybe(); }catch(e){} });

/* ---- Apple's first-install date (Dec 31 2026), iPhone 1.2 build 20 and later (ios/App/App/FirstInstallPlugin.swift). Only read and kept on the phone
   in K.install = {env, at (ms), tried (ms)}; nothing uses it yet. It is for recognising signed-out early users before anything is charged
   (docs/accounts-and-push.md, "Early users come first"). Asked 15 seconds into a start with signal, at most once in INSTALL_RETRY_DAYS until
   Apple has answered, then never again. `tried` is written before asking, so even an answer that never comes is not asked for at every start. */
const INSTALL_RETRY_DAYS=7;
/* The rule: true ONLY when Apple positively says the app was first installed at or after `cutoff` (ms). Any doubt is false, "early". */
function installIsNew(rec,cutoff,now){
  return !!rec&&rec.env==="production"&&Number.isFinite(rec.at)&&rec.at>0&&rec.at<=now&&Number.isFinite(cutoff)&&cutoff>0&&rec.at>=cutoff;
}
function installLoad(){ try{ return JSON.parse(localStorage.getItem(K.install)||"{}")||{}; }catch(e){ return {}; } }
function installRead(){
  const c=window.Capacitor, P=c&&c.Plugins&&c.Plugins.FirstInstall; if(!(c&&c.isNativePlatform&&c.isNativePlatform()&&c.getPlatform&&c.getPlatform()==="ios"&&P)) return;
  setTimeout(async()=>{
    try{
      const old=installLoad(), now=Date.now(); if(old.env==="production"||navigator.onLine===false||Math.abs(now-old.tried)<INSTALL_RETRY_DAYS*864e5) return;
      localStorage.setItem(K.install,JSON.stringify({env:"unknown",tried:now}));
      const r=await P.read(), ok=r&&r.env==="production"&&Number.isFinite(r.at)&&r.at>0;
      localStorage.setItem(K.install,JSON.stringify(ok?{env:r.env,at:r.at,tried:now}:{env:r&&r.env!=="production"&&r.env||"unknown",tried:now}));
    }catch(e){}
  },15000);
}
if(typeof document!=="undefined"&&document.addEventListener) document.addEventListener("DOMContentLoaded",()=>{ try{ installRead(); }catch(e){} });
