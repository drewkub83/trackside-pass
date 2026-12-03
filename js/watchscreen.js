/* ---- Watch (Dec 2026): where to watch every series' sessions, US only. Home's Watch button opens it: what is streaming free right now (played in the app), then
   every practice, qualifying and race of the next 7 days with who carries it, and a bell that marks the session (the SAME mark as the schedule star, so one alert).
   WATCH_US below is the only list of broadcasters. Rules: only what the series or the rights holder has published; a series with no confirmed US home says so
   and gets no link. Recheck it before each season (rights change). `yt` entries link to the channel in data/series.js. ---- */
const TV={apple:{n:"Apple TV",u:"https://tv.apple.com/"},peacock:{n:"Peacock",u:"https://www.peacocktv.com/"},fox:{n:"FOX",u:"https://www.foxsports.com/live"},
  nascar:{n:"FOX, Prime, TNT or USA",u:"https://www.nascar.com/tv-schedule/"},cw:{n:"The CW",u:"https://www.cwtv.com/"},foxs:{n:"FOX Sports",u:"https://www.foxsports.com/live"},
  espn:{n:"ESPN",u:"https://www.espn.com/watch/"},max:{n:"HBO Max",u:"https://www.hbomax.com/"},f1tv:{n:"F1 TV",u:"https://f1tv.formula1.com/"},f1tva:{n:"F1 TV (with Apple TV)",u:"https://f1tv.formula1.com/"},ytsome:{n:"Sometimes on YouTube",yt:true},yt:{n:"Free on YouTube",yt:true}};
const WATCH_US={f1:"apple",f2:"f1tva",f3:"f1tva",hsr:"ytsome",f1academy:"apple",supercup:"f1tv",weathertech:"peacock",pilot:"peacock",vp:"peacock",mx5:"peacock",carrera:"yt",lambo:"yt",
  indycar:"fox",nascar:"nascar",oreilly:"cw",trucks:"foxs",motogp:"espn",wec:"max",gtwca:"yt",gt4a:"yt",tca:"yt",gta:"yt",grcup:"yt",gtwce:"yt",gtwcasia:"yt",gtwcau:"yt",
  gt2europe:"yt",gt4europe:"yt",mclarentrophy:"yt",legendsle:"yt",igtc:"yt",gt3revival:"yt"};   /* not listed (no confirmed US home yet): moto2, moto3, masters. HSR streams some weekends on its own channel and sometimes on IMSA's; an HSR stream on IMSA's channel takes priority (it is listed first in data/series.js) (owner; its channel checked Dec 3 2026). Checked Dec 3 2026 on youtube.com/@GTWorld/streams: GT4, GT and TC America, GR Cup, GT2 and GT4 Europe, McLaren Trophy Europe, GT3 Revival, Intercontinental, GT World Asia and Australia all stream there. */
function watchWhere(name){
  const sr=seriesFor(name), tv=sr&&TV[WATCH_US[sr.id]]; if(!tv) return null;
  if(!tv.yt) return tv; if(!sr.yt) return null; const ch=sr.yt.split("|"); return {n:tv.n,u:"https://www.youtube.com/channel/"+(tv===TV.ytsome?ch[ch.length-1]+"/streams":ch[0]+"/live"),yt:true};
}
function watchRows(now){
  const out=[]; TRACKS.forEach(t=>sessionsOf(t).forEach(s=>{ if(s.end>now&&sessTintable(s.n)) out.push({t,s}); }));
  out.sort((a,b)=>a.s.start-b.s.start);
  const week=out.filter(x=>x.s.start-now<7*864e5);
  if(week.length) return week;
  if(!out.length) return []; const first=out[0].s.start; return out.filter(x=>x.s.start-first<3*864e5);   /* nothing this week (off-season): the next weekend that has times */
}
const sessTintable=n=>!/test|autograph|walk|parade|warm.?up/i.test(n);
let watchList=[], watchLive={}, watchPlaying=null, watchTimer=0;
function openWatch(){ showScreen("watch"); renderWatch(); watchCheckLive(); clearInterval(watchTimer); watchTimer=setInterval(()=>{ const w=document.getElementById("watch"); if(!w||!(w.classList.contains("on")||w.classList.contains("on2"))){ clearInterval(watchTimer); return; } if(!document.hidden){ renderWatch(); watchCheckLive(); } },60000); }
function watchKey(x){ return x.t.id+"|"+x.s.start.getTime()+"|"+x.s.n; }
function renderWatch(){
  const box=document.getElementById("watchBody"); if(!box) return; const now=new Date(); watchList=watchRows(now);
  const live=watchList.map((x,i)=>({x,i})).filter(o=>o.x.s.start<=now);
  let h=live.length?`<h3 class="wtDay">On track now</h3>`+live.map(o=>watchRow(o.x,o.i,true)).join(""):"";
  let day="";
  watchList.forEach((x,i)=>{ if(x.s.start<=now) return; const d=x.s.start.toLocaleDateString("en-US",{weekday:"long",month:"short",day:"numeric"});
    if(d!==day){ day=d; h+=`<h3 class="wtDay">${esc(d)}</h3>`; } h+=watchRow(x,i,false); });
  box.innerHTML=`<p class="plRules">US viewing. Times are your own, so you know when to tune in. Tap the bell to be alerted before a session${nativeNotifier()?"":" (alerts work in the phone app; here it saves the session)"}.</p>`+(h||`<p class="plRules">No session times published yet.</p>`);
}
const watchTime=d=>d.toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"});   /* the viewer's own clock: this screen is for tuning in, and the list mixes tracks around the world */
function watchRow(x,i,isLive){
  const {t,s}=x, w=watchWhere(s.n), on=isStarred(t,s), vid=watchLive[watchKey(x)];
  const where=isLive&&vid?`<button class="wtPill live" onclick="watchPlay(${i})">Watch here</button>`:w?`<button class="wtPill${w.yt?" free":""}" onclick="watchOpen(${i})">${esc(w.n)} ↗</button>`:"";
  return `<div class="wtRow"><div class="wtTxt"><b>${esc(shortName(s.n))}</b><small>${esc(watchTime(s.start))} · ${esc(t.short)}${w||where?"":" · no stream listed"}</small>${where}</div>`
    +(isLive?"":`<button class="wtBell${on?" on":""}" aria-pressed="${on}" aria-label="Alert me before ${esc(s.n)}" onclick="watchBell(${i})"><svg viewBox="0 0 24 24"><path d="M6 16V10a6 6 0 0 1 12 0v6l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"/></svg></button>`)+`</div>`;
}
function watchOpen(i){ const x=watchList[i], w=x&&watchWhere(x.s.n); if(w) openLiveTiming(w.u); }
function watchBell(i){
  const x=watchList[i]; if(!x) return; const k=starKey(x.t,x.s), on=!starList().includes(k), l=starList().filter(v=>v!==k); if(on) l.push(k);
  try{ localStorage.setItem(STAR_KEY,JSON.stringify(l.slice(-80))); }catch(e){}
  renderWatch(); toast(on?(nativeNotifier()?`You'll be alerted ${alertLead()} minutes before.`:"Saved. Alerts work in the phone app."):"Alert removed."); scheduleStarAlerts(on);
}
/* is a session on track now really streaming on YouTube? the same shared server check the hub's Live now card uses */
async function watchCheckLive(){
  const now=new Date();
  for(const x of watchList.filter(o=>o.s.start<=now)){ const st=streamFor(x.s.n,x.t); if(!st) continue;
    try{ let found=null; for(const ch of st.yt.split("|")){ const r=await fetch(fnUrl("ytlive")+"?ch="+encodeURIComponent(ch)); const j=r.ok?await r.json():{}; if(st.q){ const m=(j.all||[]).find(v=>st.q.test(v.title)); if(m) found=m; } else if(j.id) found={id:j.id,embeddable:j.embeddable}; if(found) break; }
      const k=watchKey(x), had=watchLive[k]; if(found) watchLive[k]=found; else delete watchLive[k]; if(!!had!==!!found) renderWatch(); }
    catch(e){}
  }
}
function watchPlay(i){
  const x=watchList[i], v=x&&watchLive[watchKey(x)]; if(!v) return;
  if(v.embeddable===false){ openLiveTiming("https://www.youtube.com/watch?v="+v.id); return; }
  setInfo(`<div class="mkick">Live</div><h3 id="infoTitle">${esc(shortName(x.s.n))}</h3><div class="liveWrap"><iframe src="https://www.youtube.com/embed/${esc(v.id)}?autoplay=1&playsinline=1&rel=0" title="Live stream" frameborder="0" referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div><div class="rcpBtns"><button class="btn quiet" onclick="closeInfo()">Close</button></div>`);
}
