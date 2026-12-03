/* ---- Watch (Dec 2026): ONLY what can really be watched (owner, Dec 3 2026), US only. A session is listed when either
   (1) the series' own YouTube channel has a real video set up for it, live or scheduled (/api/ytsched): the button goes to THAT video, never to a channel; or
   (2) a US broadcaster is known to carry that KIND of session (WATCH_TV below).
   Everything else is left out: no "maybe", no "not listed". Home's Watch button opens it; the bell is the SAME mark as the schedule star, so one alert.
   WATCH_TV holds only what a series or rights holder has published (r = races, q = qualifying, p = practice). Recheck it before each season. ---- */
const TV={apple:{n:"Apple TV",u:"https://tv.apple.com/"},peacock:{n:"Peacock",u:"https://www.peacocktv.com/"},fox:{n:"FOX",u:"https://www.foxsports.com/live"},
  nascar:{n:"FOX, Prime, TNT or USA",u:"https://www.nascar.com/tv-schedule/"},cw:{n:"The CW",u:"https://www.cwtv.com/"},foxs:{n:"FOX Sports",u:"https://www.foxsports.com/live"},
  espn:{n:"ESPN",u:"https://www.espn.com/watch/"},max:{n:"HBO Max",u:"https://www.hbomax.com/"},f1tv:{n:"F1 TV",u:"https://f1tv.formula1.com/"},f1tva:{n:"F1 TV (with Apple TV)",u:"https://f1tv.formula1.com/"}};
/* series -> [broadcaster, the kinds of session it carries]. Races only unless more has been published. IMSA support series: races only (owner). */
const WATCH_TV={f1:["apple","pqr"],f1academy:["apple","pqr"],f2:["f1tva","qr"],f3:["f1tva","qr"],supercup:["f1tv","pqr"],weathertech:["peacock","qr"],pilot:["peacock","r"],vp:["peacock","r"],mx5:["peacock","r"],
  indycar:["fox","r"],nascar:["nascar","r"],oreilly:["cw","r"],trucks:["foxs","r"],motogp:["espn","r"],wec:["max","qr"]};
/* free on YouTube: how each series names its videos (shared channels carry several series). A series not here is never looked up. Checked Dec 3 2026: SRO, its support
   series, GT3 Revival and Intercontinental stream on GT World; HSR on IMSA's channel (first, priority) or its own. */
const WATCH_YT={weathertech:/WeatherTech/i,pilot:/Pilot Challenge/i,vp:/VP Racing/i,mx5:/MX-?5/i,carrera:/Carrera Cup/i,lambo:/Super Trofeo/i,hsr:/HSR/i,
  gtwca:/GT World Challenge America/i,gtwce:/GT World Challenge(?! (America|Asia|Australia))/i,gtwcasia:/GT World Challenge Asia/i,gtwcau:/GT World Challenge Australia/i,
  gt4a:/GT4 America/i,gta:/\bGT America/i,tca:/TC America/i,grcup:/GR Cup/i,gt2europe:/GT2 Europe/i,gt4europe:/GT4 Europe/i,mclarentrophy:/McLaren Trophy/i,gt3revival:/GT3 Revival/i,legendsle:/Legends|Le Mans Classic/i,
  igtc:/Intercontinental GT|Indianapolis 8|Bathurst 12|Suzuka 1000|Gulf 12/i};
const watchKind=n=>/qualif|hyperpole|shootout/i.test(n)?"q":/practice|test|warm.?up/i.test(n)?"p":"r";
function watchTv(name){ const sr=seriesFor(name), e=sr&&WATCH_TV[sr.id]; return e&&e[1].includes(watchKind(name))?TV[e[0]]:null; }
/* does this video cover this session? The title must name the series; a video for one session ("... Race 2 ...") must be that kind and number and start within 90 minutes of it;
   a whole-day video ("Sunday Live Coverage") covers sessions from its start for 11 hours. On-board and other-language feeds are ignored. */
function watchVideoFits(v,s,sid){
  const t=v.title||""; if(!WATCH_YT[sid].test(t)||/onboard|ob car|español|italiano|deutsch|français|highlights|replay/i.test(t)) return false;
  const at=Date.parse(v.start||""); if(!at) return false; const diff=s.start-at;
  const kind=/qualif|superpole|shootout/i.test(t)?"q":/practice/i.test(t)?"p":/\b(race|rennen|gara|course)\b/i.test(t)?"r":"";
  if(!kind) return diff>-30*6e4&&diff<11*36e5;
  const a=(/\b(?:race|qualifying|practice)\s*(\d)/i.exec(t)||[])[1], b=(/\b(?:race|qualifying|practice)\s*(\d)/i.exec(s.n)||[])[1];
  return kind===watchKind(s.n)&&(!a||!b||a===b)&&Math.abs(diff)<90*6e4;
}
const watchVids={};   /* channel -> {at, videos} */
function watchChannels(s){ const sr=seriesFor(s.n); return sr&&sr.yt&&WATCH_YT[sr.id]?sr.yt.split("|"):[]; }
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
const watchDayKey=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
function watchFolds(){ try{ return JSON.parse(LSget(K.watchFolds,"{}"))||{}; }catch(e){ return {}; } }
function watchMeta(s){   /* which block a session belongs to, and what its row says once the block's heading has named the series */
  const sr=seriesFor(s.n), cut=s.n.lastIndexOf(" - "), what=cut>0?s.n.slice(0,cut):s.n, who=cut>0?s.n.slice(cut+3):"";
  const order=orderedChamps(), c=(sr&&order.find(x=>(x.guide||x.id)===sr.id))||order.find(x=>x.match&&x.match.test(s.n)&&!(x.skip&&x.skip.test(s.n)));   /* by the series guide id first (IMSA's championship is "imsa", its guide "weathertech") */
  const title=sr&&sr.id==="weathertech"?"IMSA WeatherTech":c?c.name:sr?(sr.id==="hsr"?"HSR":sr.name):who||s.n;
  return {id:(sr&&sr.id)||title, title, label:sr&&sr.id==="hsr"&&who?what+" · "+who.replace(/^HSR /,""):what, mine:c&&followed(c)?order.indexOf(c):999};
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
    const by={}; days[watchDay].forEach(i=>{ const x=watchList[i], m=watchMeta(x.s), k=m.id+"|"+x.t.id; (by[k]=by[k]||{...m,t:x.t,rows:[]}).rows.push({i,label:m.label}); });
    watchGroups=Object.values(by).sort((a,b)=>a.mine-b.mine||watchList[a.rows[0].i].s.start-watchList[b.rows[0].i].s.start);
    const anyMine=watchGroups.some(g=>g.mine<999), folds=watchFolds();
    h+=watchGroups.map((g,n)=>{
      const open=folds[g.id]!==undefined?!!folds[g.id]:watchGroups.length<=3&&(g.mine<999||(!anyMine&&watchGroups.length<=2));   /* a busy day (4 or more blocks) starts all folded */
      /* one broadcaster button for the whole block when every session in it is on the same one and none has its own video */
      const tvs=g.rows.map(r=>{ const x=watchList[r.i]; return x.video?null:x.tv; }), one=tvs.every(v=>v&&v===tvs[0])?tvs[0]:null;
      const first=watchList[g.rows[0].i].s.start;
      return `<div class="wtGroup${open?" open":""}"><div class="wtHead"><button class="wtFold" aria-expanded="${open}" onclick="watchFold(${n})"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg><span><b>${esc(g.title)}</b><small>${esc(g.t.short)} · ${open?`${g.rows.length} session${g.rows.length===1?"":"s"}`:`${g.rows.length} session${g.rows.length===1?"":"s"}, from ${esc(watchTime(first))}`}</small></span></button>${one?`<button class="wtPill" onclick="watchOpen(${g.rows[0].i})">${esc(one.n)} ↗</button>`:""}</div>`
        +(open?g.rows.map(r=>watchRow(watchList[r.i],r.i,false,{label:r.label,quiet:!!one})).join(""):"")+`</div>`;
    }).join("");
  }
  box.innerHTML=`<p class="plRules">US viewing, in your time. Only what you can watch is listed; free YouTube streams appear once the series sets them up, often the same day.${nativeNotifier()?" Tap the bell for an alert.":""}</p>`
    +(h||`<p class="plRules">${watchLooking?"Checking for streams…":"Nothing to watch in the next 7 days yet."}</p>`);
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
function watchOpen(i){ const x=watchList[i]; if(x&&x.tv) openLiveTiming(x.tv.u); }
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
