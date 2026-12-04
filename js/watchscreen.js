/* ---- Watch (Dec 2026): ONLY what can really be watched (owner, Dec 3 2026), US only. A session is listed when either
   (1) the series' own YouTube channel has a real video set up for it, live or scheduled (/api/ytsched): the button goes to THAT video, never to a channel; or
   (2) a US broadcaster is known to carry that KIND of session (WATCH_TV below).
   Everything else is left out: no "maybe", no "not listed". Home's Watch button opens it; the bell is the SAME mark as the schedule star, so one alert.
   WATCH_TV holds only what a series or rights holder has published (r = races, q = qualifying, p = practice). Recheck it before each season. ---- */
/* u = an address the company's app has claimed (iOS hands ONLY those to the app; home pages mostly are not: checked against each apple-app-site-association file,
   Dec 4 2026). app = the app's own scheme where there is no such address (undocumented; the web address is the fallback). */
const TV={apple:{n:"Apple TV",u:"https://tv.apple.com/",app:"videos://"},peacock:{n:"Peacock",u:"https://www.peacocktv.com/watch/home"},fox:{n:"FOX",u:"https://www.foxsports.com/live/"},
  nascar:{n:"FOX, Prime, TNT or USA",u:"https://www.nascar.com/tv-schedule/"},cw:{n:"The CW",u:"https://www.cwtv.com/"},foxs:{n:"FOX Sports",u:"https://www.foxsports.com/live/"},
  espn:{n:"ESPN",u:"https://www.espn.com/watch/",app:"sportscenter://"},max:{n:"HBO Max",u:"https://www.hbomax.com/sports"},f1tv:{n:"F1 TV",u:"https://f1tv.formula1.com/page/395/home"},f1tva:{n:"F1 TV (with Apple TV)",u:"https://f1tv.formula1.com/page/395/home"}};
/* series -> [broadcaster, the kinds of session it carries]. Races only unless more has been published. IMSA support series: races only (owner). */
const WATCH_TV={f1:["apple","pqr"],f1academy:["apple","pqr"],f2:["f1tva","qr"],f3:["f1tva","qr"],supercup:["f1tv","pqr"],weathertech:["peacock","qr"],pilot:["peacock","r"],vp:["peacock","r"],mx5:["peacock","r"],
  indycar:["fox","r"],nascar:["nascar","r"],oreilly:["cw","r"],trucks:["foxs","r"],motogp:["espn","r"],wec:["max","qr"]};
/* free on YouTube: how each series names its videos (shared channels carry several series). A series not here is never looked up. Checked Dec 3 2026: SRO, its support
   series, GT3 Revival and Intercontinental stream on GT World; HSR on IMSA's channel (first, priority) or its own. */
const WATCH_YT={weathertech:/WeatherTech Championship/i,pilot:/Pilot Challenge/i,vp:/VP Racing/i,mx5:/MX-?5/i,carrera:/Carrera Cup/i,lambo:/Super Trofeo/i,hsr:/HSR/i,
  gtwca:/GT World Challenge America/i,gtwce:/GT World Challenge(?! (America|Asia|Australia))/i,gtwcasia:/GT World Challenge Asia/i,gtwcau:/GT World Challenge Australia/i,
  gt4a:/GT4 America/i,gta:/\bGT America/i,tca:/TC America/i,grcup:/GR Cup/i,gt2europe:/GT2 Europe/i,gt4europe:/GT4 Europe/i,mclarentrophy:/McLaren Trophy/i,gt3revival:/GT3 Revival/i,legendsle:/Legends|Le Mans Classic/i,
  igtc:/Intercontinental GT|Indianapolis 8|Bathurst 12|Suzuka 1000|Gulf 12/i};
/* extra channels the Watch screen asks, ahead of the one in data/series.js (checked on their Live tabs Dec 3 2026): IMSA streams its support series (Pilot, VP, MX-5,
   Super Trofeo, Carrera Cup) and WeatherTech QUALIFYING; MX-5 also streams on RACER's channel (data/series.js). WeatherTech RACES are Peacock in the US, so a
   WeatherTech race video on YouTube is never offered. */
const IMSA_YT="UC58em84jwiyM20qR-iqBDZw", WATCH_CH={weathertech:[IMSA_YT],mx5:[IMSA_YT],carrera:[IMSA_YT]};
const watchKind=n=>/qualif|hyperpole|shootout/i.test(n)?"q":/practice|test|warm.?up/i.test(n)?"p":"r";
/* The TV list is for the United States only (Dec 4 2026): elsewhere it would send people to channels that do not have the race. Decided by the phone's time zone (no
   location needed); the line under the list lets anyone switch (a US fan travelling abroad, or the reverse). Outside the US only free YouTube streams are listed. */
const US_ZONE=/^(America\/(New_York|Detroit|Kentucky\/|Indiana\/|Chicago|Menominee|North_Dakota\/|Denver|Boise|Phoenix|Los_Angeles|Anchorage|Juneau|Sitka|Metlakatla|Yakutat|Nome|Adak)|Pacific\/Honolulu|US\/)/;
function watchUS(){
  const c=LSget(K.watchRegion,""); if(c==="us"||c==="intl") return c==="us";
  try{ return US_ZONE.test(Intl.DateTimeFormat().resolvedOptions().timeZone||""); }catch(e){ return true; }
}
function watchSetRegion(r){ LSset(K.watchRegion,r); renderWatch(); scheduleStarAlerts(false); }
function watchTv(name){ if(!watchUS()) return null; const sr=seriesFor(name), e=sr&&WATCH_TV[sr.id]; return e&&e[1].includes(watchKind(name))?TV[e[0]]:null; }
/* does this video cover this session? The title must name the series; a video for one session ("... Race 2 ...") must be that kind and number and start within 90 minutes of it;
   a whole-day video ("Sunday Live Coverage") covers sessions from its start for 11 hours. On-board and other-language feeds are ignored. */
function watchVideoFits(v,s,sid){
  const t=v.title||""; if(!WATCH_YT[sid].test(t)||/onboard|ob car|español|italiano|deutsch|français|highlights|replay|esports/i.test(t)) return false;
  const at=Date.parse(v.start||""); if(!at) return false; const diff=s.start-at;
  const kind=/qualif|superpole|shootout/i.test(t)?"q":/practice/i.test(t)?"p":/\b(race|rennen|gara|course)\b/i.test(t)?"r":"";
  if(!kind) return diff>-30*6e4&&diff<11*36e5;
  const a=(/\b(?:race|qualifying|practice)\s*(\d)/i.exec(t)||[])[1], b=(/\b(?:race|qualifying|practice)\s*(\d)/i.exec(s.n)||[])[1];
  return kind===watchKind(s.n)&&(!a||!b||a===b)&&Math.abs(diff)<90*6e4;
}
const watchVids={};   /* channel -> {at, videos} */
function watchChannels(s){
  const sr=seriesFor(s.n); if(!sr||!WATCH_YT[sr.id]||(sr.id==="weathertech"&&watchKind(s.n)==="r")) return [];
  return [...new Set((WATCH_CH[sr.id]||[]).concat(sr.yt?sr.yt.split("|"):[]))];
}
function watchVideo(s){   /* a live video wins over a scheduled one; channels in data/series.js order are the priority */
  const sr=seriesFor(s.n); let soon=null;
  for(const ch of watchChannels(s)){ const hit=((watchVids[ch]||{}).videos||[]).filter(v=>watchVideoFits(v,s,sr.id)); const live=hit.find(v=>v.live); if(live) return live; if(!soon&&hit.length) soon=hit[0]; }
  return soon;
}
function watchRows(now){
  const out=[]; TRACKS.forEach(t=>sessionsOf(t).forEach(s=>{ if(s.end<=now||s.start-now>7*864e5||/test|warm.?up/i.test(s.n)) return; const video=watchVideo(s), tv=watchTv(s.n); if(video||tv) out.push({t,s,video,tv}); }));
  return out.sort((a,b)=>a.s.start-b.s.start);
}
/* ask each channel with a session in the next 36 hours what it has set up (at most every 10 minutes) */
async function watchLookUp(){
  const now=Date.now(), chans=new Set(); TRACKS.forEach(t=>sessionsOf(t).forEach(s=>{ if(s.end>now&&s.start-now<36*36e5) watchChannels(s).forEach(c=>chans.add(c)); }));
  await Promise.all([...chans].filter(c=>!watchVids[c]||now-watchVids[c].at>6e5).map(async c=>{ try{ const r=await fetch(fnUrl("ytsched")+"?ch="+c); if(r.ok) watchVids[c]={at:Date.now(),videos:(await r.json()).videos||[]}; }catch(e){} }));
}
let watchList=[], watchTimer=0, watchLooking=false;
function openWatch(){
  showScreen("watch"); watchRefresh(); clearInterval(watchTimer);
  watchTimer=setInterval(()=>{ const w=document.getElementById("watch"); if(!w||!(w.classList.contains("on")||w.classList.contains("on2"))){ clearInterval(watchTimer); return; } if(!document.hidden) watchRefresh(); },60000);
}
async function watchRefresh(){ watchLooking=true; renderWatch(); await watchLookUp(); watchLooking=false; renderWatch(); }
const watchTime=d=>d.toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"});   /* the viewer's own clock: this screen is for tuning in, and the list mixes tracks around the world */
/* Layout (Dec 3 2026): "On track now" on top, then "Up next" (two followed sessions), then one day at a time (day tabs), and inside the day one block per series and track that folds away. Series you follow
   come first, in your Settings order, and start open; the rest start folded (open when nothing you follow is on that day and there are only one or two). What you open or fold is remembered per series. */
let watchDay=null, watchGroups=[];
/* inside a block the heading already names the series, so a row drops it again ("... (Michelin Pilot Challenge)", "WeatherTech Championship Qualifying") */
const watchShort=n=>shortName(n).replace(/\s*\([^)]*(Championship|Challenge|Cup)[^)]*\)/i,"").replace(/^WeatherTech( Championship)?\s+(?=\S)/i,"").replace(" SportsCar Challenge","").replace(/^Mazda /,"");
const watchTitle=(c,sr,who,n)=>c&&c.id==="imsa"?"IMSA":c?c.name:sr?(sr.id==="hsr"?"HSR":sr.name):who||n;
/* a support series sits inside the main series it is running with that WEEKEND (the track's event, so a support-only day still goes there): its own `parent` if that one is
   there, else the first main series of the event in your order. With no main series that weekend it keeps its own block. */
function watchParent(t,s,own){
  if(!own||!own.viaSupport) return null;
  const e=(t.events||[]).find(e=>e.d<=s.d&&s.d<=eventEnd(e)); if(!e) return null;
  const mains=orderedChamps().filter(c=>!c.viaSupport&&inChamp(c,e)), c=mains.find(m=>m.id===own.parent)||mains[0]; if(!c) return null;
  return {id:c.guide||c.id, title:c.id==="imsa"?"IMSA":c.name, mine:followed(c)?orderedChamps().indexOf(c):999};
}
const watchDayKey=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
function watchFolds(){ try{ return JSON.parse(LSget(K.watchFolds,"{}"))||{}; }catch(e){ return {}; } }
function watchMeta(s){   /* which block a session belongs to, and what its row says once the block's heading has named the series */
  const sr=seriesFor(s.n), cut=s.n.lastIndexOf(" - "), what=cut>0?s.n.slice(0,cut):s.n, who=cut>0?s.n.slice(cut+3):"";
  const order=orderedChamps(), c=(sr&&order.find(x=>(x.guide||x.id)===sr.id))||order.find(x=>x.match&&x.match.test(s.n)&&!(x.skip&&x.skip.test(s.n)));   /* by the series guide id first (IMSA's championship is "imsa", its guide "weathertech") */
  const title=watchTitle(c,sr,who,s.n);
  return {own:c, id:(sr&&sr.id)||title, title, label:sr&&sr.id==="hsr"&&who?what+" · "+who.replace(/^HSR /,""):watchShort(what), mine:c&&followed(c)?order.indexOf(c):999};
}
function renderWatch(){
  const box=document.getElementById("watchBody"); if(!box) return; const now=new Date(); watchList=watchRows(now);
  const live=[], days={};
  watchList.forEach((x,i)=>{ if(x.s.start<=now){ live.push(i); return; } (days[watchDayKey(x.s.start)]=days[watchDayKey(x.s.start)]||[]).push(i); });
  const keys=Object.keys(days).sort(); if(!keys.includes(watchDay)) watchDay=keys[0]||null;
  let h=live.length?`<h3 class="wtDay">On track now</h3>`+live.map(i=>watchRow(watchList[i],i,true,null)).join(""):"";
  watchGroups=[];
  /* Up next: the next two sessions of series you follow, whatever day is picked, so "what's on next" never needs a block opened */
  const next=watchList.map((x,i)=>({x,i,m:watchMeta(x.s)})).filter(o=>o.x.s.start>now&&o.m.mine<999).slice(0,2);
  if(next.length) h+=`<div class="wtNext"><h3 class="wtDay">Up next</h3>${next.map(({x,i,m})=>{ const v=x.video, when=(watchDayKey(x.s.start)===watchDayKey(now)?"":x.s.start.toLocaleDateString("en-US",{weekday:"short"})+" ")+watchTime(x.s.start);
    return `<div class="wtNextRow"><span class="wtAt">${esc(when)}</span><span class="wtTxt"><b>${esc(m.title)}</b><small>${esc(m.label)}</small></span>${v?`<button class="wtPill free" onclick="watchPlay(${i})">YouTube ↗</button>`:`<button class="wtPill" onclick="watchOpen(${i})">${esc(x.tv.n)} ↗</button>`}</div>`; }).join("")}</div>`;
  if(watchDay){
    const today=watchDayKey(now);
    h+=`<div class="wtTabs" role="tablist">${keys.map(k=>{ const d=new Date(k+"T12:00:00"); return `<button role="tab" aria-selected="${k===watchDay}" class="${k===watchDay?"on":""}" onclick="watchPickDay('${k}')">${k===today?"Today":d.toLocaleDateString("en-US",{weekday:"short"})}<small>${d.toLocaleDateString("en-US",{month:"short",day:"numeric"})}</small></button>`; }).join("")}</div>`;
    const by={}; days[watchDay].forEach(i=>{ const x=watchList[i], m=watchMeta(x.s), p=watchParent(x.t,x.s,m.own), head=p||m, k=head.id+"|"+x.t.id;
      const g=by[k]=by[k]||{id:head.id,title:head.title,mine:head.mine,t:x.t,rows:[],subs:{},all:[]};
      g.all.push(i); g.mine=Math.min(g.mine,m.mine);   /* a block with a series you follow counts as yours */
      if(p&&m.id!==p.id) (g.subs[m.id]=g.subs[m.id]||{title:m.title,rows:[]}).rows.push({i,label:m.label}); else g.rows.push({i,label:m.label}); });
    watchGroups=Object.values(by).sort((a,b)=>a.mine-b.mine||watchList[a.all[0]].s.start-watchList[b.all[0]].s.start);
    const anyMine=watchGroups.some(g=>g.mine<999), folds=watchFolds();
    h+=watchGroups.map((g,n)=>{
      const open=folds[g.id]!==undefined?!!folds[g.id]:watchGroups.length<=3&&(g.mine<999||(!anyMine&&watchGroups.length<=2));   /* a busy day (4 or more blocks) starts all folded */
      /* one broadcaster button for a heading when every session under it is on the same one and none has its own video */
      const shared=rows=>{ if(!rows.length) return null; const tvs=rows.map(r=>{ const x=watchList[r.i]; return x.video?null:x.tv; }); return tvs.every(v=>v&&v===tvs[0])?tvs[0]:null; };
      const button=(rows,v)=>v?`<button class="wtPill" onclick="watchOpen(${rows[0].i})">${esc(v.n)} ↗</button>`:"";
      const list=(rows,v)=>rows.map(r=>watchRow(watchList[r.i],r.i,false,{label:r.label,quiet:!!v})).join("");
      const one=shared(g.rows), subs=Object.values(g.subs), count=`${g.all.length} session${g.all.length===1?"":"s"}`;
      const more=subs.length?` · ${g.rows.length?"with ":""}${subs.map(x=>watchShort(x.title)).join(", ")}`:"";
      return `<div class="wtGroup${open?" open":""}"><div class="wtHead"><button class="wtFold" aria-expanded="${open}" onclick="watchFold(${n})"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg><span><b>${esc(g.title)}</b><small>${esc(g.t.short)} · ${count}${open?"":`, from ${esc(watchTime(watchList[g.all[0]].s.start))}`}${esc(more)}</small></span></button>${button(g.rows,one)}</div>`
        +(open?list(g.rows,one)+subs.map(x=>{ const v=shared(x.rows), same=v&&v===one; return `<div class="wtSub"><b>${esc(watchShort(x.title))}</b>${same?"":button(x.rows,v)}</div>`+list(x.rows,v); }).join(""):"")+`</div>`;
    }).join("");
  }
  const us=watchUS();
  box.innerHTML=`<p class="plRules">${us?"US TV and free YouTube":"Free YouTube streams"}, in your time. ${us?"Only what you can watch is listed; free":"These"} ${us?"YouTube streams appear":"appear"} once the series sets them up, often the same day.${us?"":" A few may be blocked in your country."}${nativeNotifier()?" Tap the bell for an alert.":""}</p>`
    +(h||`<p class="plRules">${watchLooking?"Checking for streams…":us?"Nothing to watch in the next 7 days yet.":"No free streams set up yet."}</p>`)
    +`<p class="plRules fine">${us?"Not in the United States?":"In the United States?"} <button class="wtRegion" onclick="watchSetRegion('${us?"intl":"us"}')">${us?"Hide US TV channels":"Show US TV channels"}</button></p>`;
}
function watchPickDay(k){ watchDay=k; renderWatch(); }
function watchFold(n){ const g=watchGroups[n]; if(!g) return; const el=document.querySelectorAll("#watchBody .wtGroup")[n], f=watchFolds(); f[g.id]=!(el&&el.classList.contains("open")); LSset(K.watchFolds,JSON.stringify(f)); renderWatch(); }
/* a row inside a block (g) shows the time and the session; a row on its own (on track now) also names the series and track */
function watchRow(x,i,isLive,g){
  const {t,s,video,tv}=x, on=isStarred(t,s);
  const where=video?(video.live?`<button class="wtPill live" onclick="watchPlay(${i})">Watch live</button>`:`<button class="wtPill free" onclick="watchPlay(${i})">YouTube · starts ${esc(watchTime(new Date(video.start)))} ↗</button>`)
    :g&&g.quiet?"":`<button class="wtPill" onclick="watchOpen(${i})">${esc(tv.n)} ↗</button>`;
  return `<div class="wtRow">${g?`<span class="wtAt">${esc(watchTime(s.start))}</span>`:""}<div class="wtTxt"><b>${esc(g?g.label:shortName(s.n))}</b>${g?"":`<small>${esc(watchTime(s.start))} · ${esc(t.short)}</small>`}${where}</div>`
    +(isLive?"":`<button class="wtBell${on?" on":""}" aria-pressed="${on}" aria-label="Alert me before ${esc(s.n)}" onclick="watchBell(${i})"><svg viewBox="0 0 24 24"><path d="M6 16V10a6 6 0 0 1 12 0v6l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"/></svg></button>`)+`</div>`;
}
/* In the phone apps hand the broadcaster's link to the phone, so Apple TV, Peacock, ESPN and the rest open in their OWN app (already signed in) when installed.
   Builds without the AppLauncher plugin, and the website, open it as before. */
function openOwnApp(url,scheme){
  const c=window.Capacitor, A=c&&c.isNativePlatform&&c.isNativePlatform()&&c.isPluginAvailable&&c.isPluginAvailable("AppLauncher")&&c.Plugins&&c.Plugins.AppLauncher;
  if(!A){ openLiveTiming(url); return; }
  const web=()=>A.openUrl({url}).then(r=>{ if(r&&r.completed===false) openLiveTiming(url); }).catch(()=>openLiveTiming(url));
  if(!scheme||c.getPlatform()!=="ios"){ web(); return; }
  A.openUrl({url:scheme}).then(r=>{ if(r&&r.completed===false) web(); }).catch(web);
}
function watchOpen(i){ const x=watchList[i]; if(x&&x.tv) openOwnApp(x.tv.u,x.tv.app); }
function watchBell(i){
  const x=watchList[i]; if(!x) return; const k=starKey(x.t,x.s), on=!starList().includes(k), l=starList().filter(v=>v!==k); if(on) l.push(k);
  try{ localStorage.setItem(STAR_KEY,JSON.stringify(l.slice(-80))); }catch(e){}
  renderWatch(); toast(on?(nativeNotifier()?`You'll be alerted ${alertLead()} minutes before.`:"Saved. Alerts work in the phone app."):"Alert removed."); scheduleStarAlerts(on);
}
function watchPlay(i){
  const x=watchList[i], v=x&&x.video; if(!v) return;
  if(!v.live||v.embeddable===false){ openLiveTiming("https://www.youtube.com/watch?v="+v.id); return; }
  setInfo(`<div class="mkick">Live</div><h3 id="infoTitle">${esc(shortName(x.s.n))}</h3><div class="liveWrap"><iframe src="https://www.youtube.com/embed/${esc(v.id)}?autoplay=1&playsinline=1&rel=0" title="Live stream" frameborder="0" referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div><div class="rcpBtns"><button class="btn quiet" onclick="closeInfo()">Close</button></div>`);
}
