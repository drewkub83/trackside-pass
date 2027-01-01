/* js/app.js: one file, in this order (search for the marker text).
   Home and series ......... "HOME" (hero, series list, my races, race-week banner)
   Track screen ............ "DETAIL" (openTrack/ensureMap, map render, badges, declutter, GPS, food, events, info)
   Walking directions ...... "walking directions" (grid, dijkstra, elevation, hill notes)
   Schedule + Race Day hub . "schedule: sessions" (time zones, hub, series guide)
   Map interaction ......... "origin for walk times" (parking/restroom modes, saved spot, badge editing, pan/zoom, sheets)
   At the track ............ "open straight at the track" (auto-open, on-track alerts, session notifications)
   Settings, theme ......... "openSettingsGroup", "THEME_KEY", "more settings"
   Weather and units ....... "WEATHER"
   App shell ............... "offline support", "swipe back"
   Startup statements (renderHome(), timers, listeners) sit between the functions and rely on hoisting, so do not split
   this file without moving them all to a final boot step first. */
/* ---------------- STORAGE KEYS ----------------
   Every localStorage key the app uses, in one place (all of it stays on this phone). A key ending in ":" is per track: append the track id.
   tools/validate.js fails the build if a key string of that form appears anywhere else, so a new key has to be added here and described. */
const K={
  friendInvite:"paddock:friendInvite",  /* a friend code from an invite link, kept until signed in (js/social.js) */
  friendsGoing:"paddock:friendsGoing",  /* the last "friends going" answer, for offline (js/social.js) */
  leagueJoin:"paddock:leagueJoin",     /* a league join code from an invite link, kept until the person is signed in (js/leagues.js) */
  theme:"paddock:theme",         /* light / dark / auto */
  style:"paddock:style",         /* the look chosen before Dec 23 2026; not read now (one look), kept in case the others return */
  times:"paddock:times",         /* track time or my time */
  units:"paddock:units",         /* legacy combined units key (migrated to wxUnits and distUnits) */
  wxUnits:"paddock:wxUnits",       /* weather units (imperial / metric) */
  distUnits:"paddock:distUnits",     /* distance units (imperial / metric) */
  haptics:"paddock:haptics",       /* vibration on/off */
  awake:"paddock:awake",         /* keep the screen awake */
  garage:"paddock:garage",       /* your garage in the beta: drivers, starters, swaps (js/garage.js) */
  rolex:"paddock:rolex",         /* your Rolex 24 garage (js/rolex.js) */
  season:"paddock:season",       /* Your garage: the eight for 2027 (js/rolex.js) */
  garageBeta:"paddock:garageBeta",   /* the hidden garage beta is switched on */
  trial:"paddock:trial",         /* the key of the page on trial, testers only (js/trial.js) */
  dev:"paddock:dev",           /* developer tools on */
  accessRoutes:"paddock:accessRoutes",  /* avoid unmarked / wooded ground in walking directions (Settings) */
  auto:"paddock:auto",          /* open straight at the track when you arrive */
  alerts:"paddock:alerts",        /* session alerts on/off (iPhone app) */
  alertsSeen:"paddock:alertsSeen",    /* whether the alerts permission prompt was shown */
  remind:"paddock:remind",        /* going-race reminders on/off */
  rainAlerts:"paddock:rainAlerts",    /* "0" = rain alerts switched off (the server also keeps the choice: profiles.rain_alerts) */
  recapHome:"paddock:recapHome",      /* weekend recap cards on Home that were dismissed ("track|date") */
  fakeAt:"paddock:fakeAt",            /* TESTING: pretend the phone is at this track (id) for opening the hub, session alerts and the Live Activity; never for the Passport */
  liveAuto:"paddock:liveAuto",        /* 1: the "show the card by itself" offer has been answered */
  liveAct:"paddock:liveAct",          /* the lock screen Live Activity for the track I am at (iPhone app, default on) */
  raceAlerts:"paddock:raceAlerts",    /* alert for the main race of every series I follow, wherever I am (default on) */
  recapNotif:"paddock:recapNotif",    /* Monday morning: the weekend recap is ready (default on) */
  alertLead:"paddock:alertLead",      /* minutes before a session that its alert goes off (5, 10, 15 or 30) */
  recapSeen:"paddock:recapSeen",      /* weekend points recaps already shown (game keys), so each pops up once */
  sessFeed:"paddock:sessFeed",        /* the last qualifying order / race classification read from a series' results feed (kept so the hub still shows it with no signal) */
  usageId:"paddock:usageId",          /* random anonymous device number for the usage counts (js/usage.js); never linked to an account */
  rate:"paddock:rate",           /* {days:[up to 5 dates the app was opened], at:"date a store rating was last asked", there:"last date at Daytona"} (js/native.js rateMaybe) */
  firstSeen:"paddock:firstSeen",      /* the first day this phone opened the app (YYYY-MM-DD, its own calendar): early users get the first paid year free (Dec 17 2026); also sent to the account (js/account.js, supabase/first_seen.sql) */
  install:"paddock:install",      /* {env, at, tried}: when this Apple Account first got the app, from Apple (ms; iPhone 1.2 and later), and when we last asked. Stays on the phone (js/native.js installRead) */
  earlyNudge:"paddock:earlyNudge",   /* when the Home "your first year free, sign in" card was last closed (ms); it comes back after 10 days (js/account.js) */
  firstSeenSent:"paddock:firstSeenSent", /* "<account id>|<date>" last sent to the server, so it is sent once per account and date */
  usageOff:"paddock:usageOff",
  usageDay:"paddock:usageDay",        /* {day, seen:[...]}: once-a-day usage events already sent today (permission states, at-track) */        /* "1" = do not send anonymous usage counts (Settings > Your data) */
  checkinPush:"paddock:checkinPush",  /* "0" = no push when a friend checks in (the server also keeps the choice: profiles.checkin_push) */
  pickSeries:"paddock:pickSeries",   /* the followed series last sent to the server for the Thursday pick reminder (with the account id) */
  pickRemind:"paddock:pickRemind",    /* Thursday "lock in your picks" reminder on/off (iPhone/Android app) */
  goDays:"paddock:goDays",        /* how many days before a weekend the hub shows What to watch / the game */
  going:"paddock:going",         /* races you are going to */
  stars:"paddock:stars",         /* starred sessions */
  watchRegion:"paddock:watchRegion", /* Watch screen: "us" or "intl" when chosen by hand; unset = decided by the phone's time zone */
  watchFolds:"paddock:watchFolds",   /* Watch screen: which series blocks you opened or folded */
  picks:"paddock:picks",         /* Pick your podium picks, with the win chance and timing bonus banked per pick (_p, _m) */
  session:"paddock:session",       /* the signed-in session (js/account.js): tokens, never exported in backups */
  unsynced:"paddock:unsynced",     /* picks changed on this phone that the server has not received yet */
  myPhoto:"paddock:myPhoto",      /* {key:"<account id>|<photo version>", url}: a small copy of your own profile photo for the bottom bar (js/avatar.js) */
  acctHint:"paddock:acct",         /* the profile (name, invite code) kept for offline display */
  notifSeen:"paddock:notifSeen",   /* the newest friend notification already announced on this phone */
  pushToken:"paddock:pushToken",   /* this phone's push token (iPhone/Android app) */
  hubLayout:"paddock:hubLayout",    /* the Race Day hub's card order and the cards you hid */
  pushOff:"paddock:pushOff",       /* set when you switched phone notifications off */
  pushAsked:"paddock:pushAsked",   /* the one-time offer to turn notifications on was shown */
  favSeries:"paddock:favSeries",     /* the series starred on the hub */
  rlLen:"paddock:rlLen",             /* Race Log video card length in seconds: 6, 10 or 15 */
  rlShape:"paddock:rlShape",         /* Race Log share card size: feed (1080x1350) or story (1080x1920) */
  raceLog:"paddock:raceLog",         /* the Race Log notes by weekend (js/racelog.js); the photos are in IndexedDB, never uploaded */
  newsSeen:"paddock:newsSeen",       /* ids of the breaking-news pop-ups (data/news.js) already shown on this phone */
  walk:"paddock:walk",             /* walking at the track: the switch, times at tracks and totals per weekend; never leaves the phone (js/walk.js) */
  favTracks:"paddock:favTracks",   /* favorite tracks, used by the walking recap (js/walk.js) */
  photoPlans:"paddock:photoPlans", /* shoots planned in the Photo tab: the light, the spots and when to nudge (js/photo.js); phone only */
  spotPhotos:"paddock:spotPhotos", /* {track:{spot key:[{id,taken,added}]}}: photos pinned to viewing spots (js/spotphotos.js); bytes in IndexedDB */
  photoNudge:"paddock:photoNudge", /* {light,moment}: which photo nudges may be sent (Settings > Photo; both on by default) */
  photo:"paddock:photo",           /* "1" = show the Photographer tab on track pages (js/photo.js) */
  locOffer:"paddock:locOffer",       /* the "turn on location" offer after I'm going: 1 once answered, so it is never repeated */
  followSub:"paddock:followSub",     /* support series you chose to follow */
  onboarded:"paddock:onboarded",   /* the first-run walkthrough has been shown (js/onboard.js) */
  unfollow:"paddock:unfollow",      /* series you switched off */
  seriesOrder:"paddock:seriesOrder",   /* your arrangement of series on Home */
  raceWeekShown:"paddock:raceWeekShown", /* race weeks whose banner was already shown */
  offline:"paddock:offline",       /* set once the offline maps are saved */
  passport:"paddock:passport",      /* passport stamps and unlocked badges */
  pp:"paddock:pp",            /* passport check-in switch */
  ppGroup:"paddock:ppGroup",       /* passport grouping (region / series) */
  layout:"paddock:layout:",        /* your edits to a track's map badges, per track (+ track id) */
  lots:"paddock:lots:",          /* parking lot tweaks, per track (+ track id) */
  added:"paddock:added:",         /* stands you added to the map, per track (+ track id) */
  spot:"paddock:spot:",          /* your saved spot, per track (+ track id) */
  rev:"paddock:rev:",           /* track data revision last seen, per track (+ track id) */
  wx:"paddock:wx:",            /* cached weather, per track (+ track id) */
  stands:"paddock:",        /* stands added by you for a track are stored under the bare prefix + track id (older key shape) */
};
const K_RETIRED=["paddock:vpgap","paddock:gapAsked"];   /* removed features: cleared on startup */
/* Map space is a 1000 x 700 box. geo = lat/lng of that box's edges so GPS can be placed on it. */
const KINDS = {
  food:{label:"Food",c:"var(--food)"}, stand:{label:"Grandstands",c:"var(--stand)"}, gate:{label:"Gates",c:"var(--gate)"},
  park:{label:"Parking",c:"var(--park)"}, rest:{label:"Restrooms",c:"var(--rest)"}, shower:{label:"Showers",c:"#2A8FBD"}, camp:{label:"Camping",c:"var(--camp)"},
  med:{label:"Medical",c:"var(--med)"}, merch:{label:"Merch",c:"var(--merch)"}, info:{label:"Landmarks",c:"var(--info)"}, screen:{label:"Big screens",c:"var(--screen)"}, cross:{label:"Crossings",c:"var(--cross)"}, view:{label:"Best views",c:"var(--view)"}
};



/* ---------------- STATE ---------------- */
let cur = null, layers = new Set(Object.keys(KINDS).filter(k=>k!=="park"&&k!=="shower")), watchId = null, userPos = null;

/* ---------------- HOME ---------------- */
/* the circuit itself, with a little margin: every tile, hero and passport stamp is drawn from this, so all tracks fill their space alike */
function trackBox(t){
  if(t._tb) return t._tb; const n=(t.path.match(/-?\d+\.?\d*/g)||[]).map(Number); let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
  for(let i=0;i+1<n.length;i+=2){ x0=Math.min(x0,n[i]); x1=Math.max(x1,n[i]); y0=Math.min(y0,n[i+1]); y1=Math.max(y1,n[i+1]); }
  const w=x1-x0, h=y1-y0, p=Math.max(w,h)*0.05; return t._tb=[+(x0-p).toFixed(1),+(y0-p).toFixed(1),+(w+2*p).toFixed(1),+(h+2*p).toFixed(1)];
}
function miniSvg(t){       /* stroke is sized for the 62 x 48 px tile */
  const b=trackBox(t), sc=Math.min(62/b[2],48/b[3]);
  return `<svg viewBox="${b.join(" ")}" aria-hidden="true"><path d="${t.path}" fill="none" stroke="var(--asphalt-2)" stroke-width="${(1.05/sc).toFixed(1)}" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}
function localToday(){ const d=new Date(); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); }
function addDays(d,n){ const x=new Date(d+"T12:00:00"); x.setDate(x.getDate()+n); return x.toISOString().slice(0,10); }
function eventEnd(e){ return addDays(e.d,(e.t||1)-1); }
/* "Sep 18–20" / "Sep 30–Oct 3" (no year) and "Sep 30 – Oct 3, 2026" (with year; both years if it spans two) */
function fmtSpan(e){ const s=new Date(e.d+"T12:00:00"), f=new Date(eventEnd(e)+"T12:00:00"); if(e.d===eventEnd(e)) return fmt(e.d); return s.getMonth()===f.getMonth()?`${fmt(e.d)}–${f.getDate()}`:`${fmt(e.d)}–${fmt(eventEnd(e))}`; }
function fmtRange(e){ const s=new Date(e.d+"T12:00:00"), f=new Date(eventEnd(e)+"T12:00:00"), sy=s.getFullYear(), fy=f.getFullYear(); return sy===fy?`${fmtSpan(e).replace("–"," – ")}, ${sy}`:`${fmt(e.d)}, ${sy} – ${fmt(eventEnd(e))}, ${fy}`; }
/* "January 28 to 31": dates written out, for Classic's Home tile and hub top card */
function longRange(e){ const z=eventEnd(e), a=new Date(e.d+"T12:00:00"), b=new Date(z+"T12:00:00"), md={month:"long",day:"numeric"}, f=(x,o)=>x.toLocaleDateString("en-US",o);
  return f(a,md)+(z===e.d?"":" to "+f(b,a.getMonth()===b.getMonth()?{day:"numeric"}:md)); }
const isClassic=()=>stylePref()==="classic";
function fmt(d){ const x=new Date(d+"T12:00:00"); return x.toLocaleDateString(undefined,{month:"short",day:"numeric"}); }
function daysBetween(a,b){ return Math.round((new Date(b+"T12:00:00")-new Date(a+"T12:00:00"))/864e5); }

/* ---- championships (data/champs.js): which race is on now, which is next ---- */
const champ=id=>CHAMPS.find(c=>c.id===id);
const inChamp=(c,e)=>{ const hay=c.viaSupport?(e.support||[]).join(" | "):(e.s||""); return c.match.test(hay)&&!(c.skip&&c.skip.test(hay)); };
const isImsa=e=>inChamp(champ("imsa"),e);
function guessMin(n){ return /Qualif|Shootout/i.test(n)?25:/Race|8 Hour/i.test(n)?60:/Practice|Test/i.test(n)?50:30; }
/* `e` (end time) is optional: some organisers only publish start times. Those sessions show a start time only and use `m` minutes (or a guess) to know when they are over. */
/* resolving every session time needs time-zone maths, and the home screen asks for it hundreds of times (eventDone for every event of every track): keep the result per track until its session list is replaced or changes length */
const SESS_CACHE=new WeakMap();
/* Track-only events (grid walk, autographs, fireworks, concerts: `fan:true` in the session list) are in the schedule and can be starred, but they are not on-track sessions:
   sessionsOf(t) leaves them out so live/next, results and alerts keep meaning racing; sessionsAllOf(t) has both. */
function sessionsAllOf(t){ const src=t.sessions||[], hit=SESS_CACHE.get(t); if(hit&&hit.src===src&&hit.n===src.length&&hit.tz===t.tz) return hit.out; const out=sessionsBuild(t); SESS_CACHE.set(t,{src,n:src.length,tz:t.tz,out}); return out; }
const FAN_CACHE=new WeakMap();
function sessionsOf(t){ const all=sessionsAllOf(t), hit=FAN_CACHE.get(t); if(hit&&hit.all===all) return hit.out; const out=all.some(x=>x.fan)?all.filter(x=>!x.fan):all; FAN_CACHE.set(t,{all,out}); return out; }
function sessionsBuild(t){ return joinHalves((t.sessions||[]).map(s=>{ const start=localToDate(s.d,s.s,t.tz), est=!s.e; return {...s,start,est,end:est?new Date(+start+(s.m||guessMin(s.n))*60000):localToDate(s.d,s.e,t.tz)}; }).sort((a,b)=>a.start-b.start)); }
/* a 24 hour race is listed in two halves split at midnight ("... — hours 1 to 10", "... — hours 11 to 24"): it is one race. `until` is its last day; `key` keeps the listed name, so a star set before still matches.
   Same rule in trackPlan (supabase/functions/push/index.ts). */
const HOURS_PART=/\s*[—–-]\s*hours? \d.*$/i;
function joinHalves(list){ const out=[];
  list.forEach(s=>{ if(!HOURS_PART.test(s.n)){ out.push(s); return; } const n=s.n.replace(HOURS_PART,""), prev=out.find(r=>r.key&&r.n===n&&Math.abs(s.start-r.end)<=60000);
    if(prev){ prev.end=s.end; prev.until=s.d; } else out.push({...s,n,key:s.n}); });
  return out; }
const onDay=(s,d)=>s.d<=d&&d<=(s.until||s.d);
const trackDayNow=()=>new Date().toLocaleDateString("en-CA",{timeZone:cur.tz});
/* a start or end time, with the weekday when the race runs past midnight */
const spanTime=(s,x)=>(s.until?x.toLocaleDateString("en-US",{timeZone:timesPref()==="mine"?undefined:cur.tz,weekday:"short"})+" ":"")+fmtTime(x,cur.tz);
/* an event is over after its last session ends (or after its last calendar day when there is no session list), but it stays "the weekend you are at"
   until WEEKEND_GRACE_HOUR the next morning at the track (Monday morning after a Sunday race): the results, your points and the weekend's cards are
   still there when you look back that evening, instead of the app having moved on to the next race */
const WEEKEND_GRACE_HOUR=6, graceCache={};
function graceEnd(t,e){ const k=t.id+"|"+eventEnd(e)+"|"+t.tz; return graceCache[k]||(graceCache[k]=+localToDate(addDays(eventEnd(e),1),String(WEEKEND_GRACE_HOUR).padStart(2,"0")+":00",t.tz)); }
/* the next event of the same series anywhere (after a given day), e.g. after HSR at Sebring: HSR at Daytona */
function nextOfSid(sid,afterDay){ if(!sid) return null; const c=CHAMPS.find(x=>(x.guide||x.id)===sid), fits=c?x=>inChamp(c,x):x=>(seriesFor(x.s)||{}).id===sid; let best=null;
  TRACKS.forEach(t=>(t.events||[]).forEach(x=>{ if(x.d>afterDay&&fits(x)&&!eventDone(t,x)&&(!best||x.d<best.e.d)) best={t,e:x}; })); return best; }
/* the series an event belongs to: the championship its line names ("IMSA WeatherTech, 24 hours" is IMSA's, whose guide is weathertech), else the first guide that matches */
function eventSid(e){ const c=CHAMPS.find(x=>!x.viaSupport&&inChamp(x,e)); return c?c.guide||c.id:(seriesFor(e.s)||{}).id; }
function nextOfSeries(e,afterDay){ return nextOfSid(eventSid(e),afterDay); }
function eventDone(t,e){
  const last=eventEnd(e), ss=sessionsOf(t).filter(s=>s.d>=e.d&&s.d<=last), now=new Date();
  const over=ss.length ? now>new Date(Math.max(...ss.map(s=>+s.end))) : localToday()>last;
  /* vintage weekends (HSR) have no results or points to look back at, so they come off as soon as the last session ends */
  return over&&(/vintage|\bHSR\b/i.test(e.s)||now>=graceEnd(t,e));
}
/* the event weekend a track is "on" right now: its soonest unfinished event of any kind, plus anything that overlaps it (IMSA + IndyCar share a weekend).
   When that weekend ends it moves on to the next one by itself: no series has to be told about it. */
function nextEventAt(t){ return (t.events||[]).filter(e=>!eventDone(t,e)).sort((a,b)=>a.d.localeCompare(b.d))[0]||null; }
/* events that share a weekend: the one of the series you follow and arranged first leads (HSR starts a day before the Rolex 24, but IMSA first means the Rolex leads) */
function headlineOf(list){ const r=champRank(), rank=e=>Math.min(99999,...CHAMPS.filter(c=>inChamp(c,e)).map(c=>(followed(c)?0:5000)+r(c)));
  return [...list].sort((a,b)=>rank(a)-rank(b)||a.d.localeCompare(b.d))[0]; }
/* two events of a track can overlap (Rolex 24 week: HSR and IMSA list the same days): a session belongs to the one that names its series and no other, else one that names or supports it, else the first. Same rule in tools/due_updates.js homeOf */
function eventOfSession(t,s,sr){ const rank=e=>sr.match.test(`${e.s} ${e.e}`)?(SERIES.some(x=>x!==sr&&x.match.test(`${e.s} ${e.e}`))?1:2):(e.support||[]).some(x=>sr.match.test(x))?1:0; return (t.events||[]).filter(e=>s.d>=e.d&&s.d<=eventEnd(e)).sort((a,b)=>rank(b)-rank(a))[0]; }
function focusAt(t,pick){   /* pick: an event chosen in the Season list, instead of the next one */
  let f=pick||nextEventAt(t); if(!f) return null;
  /* test days (the Roar) take over the track page only when they are close or you are going: until then it shows the race weekend that follows */
  if(!pick&&/\btest/i.test(f.s||"")&&daysBetween(localToday(),f.d)>3&&!isGoing(t,f)){ const r=(t.events||[]).filter(e=>e.d>eventEnd(f)&&daysBetween(f.d,e.d)<=10&&!eventDone(t,e)).sort((a,b)=>a.d.localeCompare(b.d))[0]; if(r) f=r; }
  const end=eventEnd(f);
  const group=t.events.filter(e=>!eventDone(t,e)&&e.d<=end&&eventEnd(e)>=f.d).sort((a,b)=>a.d.localeCompare(b.d));
  /* `wait`: days until it starts. HSR's Wednesday before the Rolex 24 has nothing on the timetable, so until Thursday the Rolex is still ahead */
  const first=headlineOf(group), early=first.d>f.d&&!sessionsOf(t).some(s=>s.d>=f.d&&s.d<first.d);
  return {first, group, d:f.d, wait:daysBetween(localToday(),early?first.d:f.d), end:group.reduce((m,e)=>eventEnd(e)>m?eventEnd(e):m,end)};
}
/* races you are going to (saved on this phone). Close to the date the home tile shows your race instead of the soonest one. */
const GO_KEY=K.going;
function goingList(){ try{ return JSON.parse(localStorage.getItem(GO_KEY)||"[]"); }catch(e){ return []; } }
const goKey=(t,e)=>t.id+"|"+e.d+"|"+e.e;
function isGoing(t,e){ return goingList().includes(goKey(t,e)); }
/* a weekend whose published start day moved keeps your mark (the key holds the date), and so does one named after the truck series, renamed for 2027 */
function goingMoved(l){ return l.map(k=>{ const [id,d,...n]=k.split("|"), t=TRACKS.find(x=>x.id===id); if(!t||t.events.some(e=>goKey(t,e)===k)) return k; const e=t.events.find(e=>e.e===n.join("|").replace("Craftsman Truck","FedEx Freight Truck")&&Math.abs(daysBetween(d,e.d))<=3); return e?goKey(t,e):k; }); }
{ const l=goingList(), m=goingMoved(l); if(m.join()!==l.join()) try{ localStorage.setItem(GO_KEY,JSON.stringify(m)); }catch(x){} }
function setGoing(t,e,on){ if(on&&typeof uTrack==="function") uTrack("going",t.id); let l=goingList().filter(k=>k!==goKey(t,e)); if(on) l.push(goKey(t,e)); try{ localStorage.setItem(GO_KEY,JSON.stringify(l)); }catch(x){} setTimeout(()=>{ scheduleGoingReminders(on); scheduleRecapPush(false); if(on) offlineEnsure("going",t); liveAutoSetup(); if(typeof sgChanged==="function") sgChanged(); },0); if(on) setTimeout(()=>offerLocation(t),700); }
/* Starred sessions: tap the star on a session to get an alert 10 minutes before it (works anywhere, not just at the track,
   because you picked that session yourself). The star list is on this phone; alerts are the iPhone app's own notifications. */
const STAR_KEY=K.stars, STAR_ID_BASE=2000, PICK_ID_BASE=3000;   /* notification ids: sessions 1-60, going 1000+, stars 2000-2999, pick reminders 3000-3099 */
const starKey=(t,s)=>`${t.id}|${s.d}|${s.s}|${s.key||s.n}`;
function starList(){ try{ return JSON.parse(localStorage.getItem(STAR_KEY)||"[]"); }catch(e){ return []; } }
function isStarred(t,s){ return starList().includes(starKey(t,s)); }
function toggleStar(i){
  const s=schedSessions()[i]; if(!s) return; const k=starKey(cur,s), on=!starList().includes(k);
  let l=starList().filter(x=>x!==k); if(on) l.push(k); try{ localStorage.setItem(STAR_KEY,JSON.stringify(l.slice(-80))); }catch(e){}
  renderSchedule(); if(hubMode) renderHub();
  toast(on?(nativeNotifier()?"Starred. You'll get an alert 10 minutes before.":"Starred. It shows in your day on the hub."):"Removed from your sessions.");
  scheduleStarAlerts(on);
}
async function scheduleStarAlerts(ask){
  const LN=nativeNotifier(); if(!LN) return;
  const pending=await LN.getPending(), old=pending.notifications.filter(n=>n.id>=STAR_ID_BASE&&n.id<PICK_ID_BASE);
  if(old.length) await LN.cancel({notifications:old.map(n=>({id:n.id}))});
  const now=Date.now(), leadMin=alertLead(), lead=leadMin*60000, out=[];
  starList().forEach(k=>{ const [tid,d,st,...nm]=k.split("|"), t=TRACKS.find(x=>x.id===tid), n=nm.join("|"), s=t&&sessionsAllOf(t).find(x=>x.d===d&&x.s===st&&(x.key||x.n)===n);
    if(s&&s.start.getTime()-lead>now) out.push({t,s}); });
  if(!out.length) return;
  let display=(await LN.checkPermissions()).display; if(display!=="granted"&&ask) display=(await LN.requestPermissions()).display; if(display!=="granted") return;
  out.sort((a,b)=>a.s.start-b.s.start);
  await LN.schedule({notifications:out.slice(0,40).map(({t,s},i)=>({id:STAR_ID_BASE+i,...starCopy(t,s,leadMin),sound:"racecar.caf",schedule:{at:new Date(s.start.getTime()-lead)}}))});
}
function hubToggleGoing(){ const fo=focusAt(cur); if(!fo) return; const on=!isGoing(cur,fo.first); setGoing(cur,fo.first,on); renderHub(); renderHero(); toast(on?`You're going: ${cur.short}`:"Removed from your races"); }
function heroToggleGoing(tid,d){ const t=TRACKS.find(x=>x.id===tid), e=t&&t.events.find(x=>x.d===d); if(!e) return; const on=!isGoing(t,e); setGoing(t,e,on); renderHero(); toast(on?`You're going: ${t.short}`:"Removed from your races"); }
function nextGoing(skip){ const out=[]; TRACKS.forEach(t=>(t.events||[]).forEach(e=>{ if(isGoing(t,e)&&!eventDone(t,e)&&!(skip&&skip.has(t.id+"|"+e.d))) out.push({t,e}); })); return out.sort((a,b)=>a.e.d.localeCompare(b.e.d))[0]||null; }
/* race week: a one-time celebration banner, the first time the app is opened during the week of a
   race you've marked "going" -- from 7 days before it starts through its last day. Shown once per
   event (tracked by the same t.id|date|name key "going" already uses), never again after that. */
const RACE_WEEK_KEY=K.raceWeekShown;
function checkRaceWeek(){
  const g=nextGoing(); if(!g) return;
  const startIn=daysBetween(localToday(),g.e.d), endIn=daysBetween(localToday(),eventEnd(g.e));
  if(startIn>7||endIn<0) return;
  const key=goKey(g.t,g.e); let shown=[]; try{ shown=JSON.parse(localStorage.getItem(RACE_WEEK_KEY)||"[]"); }catch(e){}
  if(shown.includes(key)) return;
  /* geo-gated like the hub, and the same reason: only fire once you're actually AT the track, not the
     first time you open the app during race week while still at home. Keeps re-checking (never marks
     itself "shown") until that's actually true, so it still catches you the moment you arrive. */
  if(!navigator.geolocation||!g.t.geo) return;
  const tryGeo=()=>{ navigator.geolocation.getCurrentPosition(pos=>{
    const km=haversine(pos.coords.latitude,pos.coords.longitude,(g.t.geo.n+g.t.geo.s)/2,(g.t.geo.w+g.t.geo.e)/2);
    if(km>HUB_RADIUS_KM) return;
    try{ localStorage.setItem(RACE_WEEK_KEY,JSON.stringify([...shown,key].slice(-10))); }catch(e){}
    showRaceWeek(g.t,g.e);
  }, ()=>{}, {maximumAge:600000,timeout:8000}); };
  if(navigator.permissions&&navigator.permissions.query){
    navigator.permissions.query({name:"geolocation"}).then(p=>{ if(p.state==="granted") tryGeo(); }).catch(()=>{});
  }
}
/* The race-week moment, full screen: green cloth covers the screen, the camera pulls back and two flags fall into a cross (js/flags.js), the words pop up with confetti as they knock, the button comes last (CSS delays).
   Tap anywhere to skip to the words. Reduce Motion: a still picture. */
const RW_POP=3.7; let rwRaf=0, rwSkip=null, rwFlags=null;
function rwPlay(){
  const box=document.getElementById("raceWeekModal"), W=box.clientWidth, H=box.clientHeight, dpr=Math.min(2,window.devicePixelRatio||1), still=matchMedia("(prefers-reduced-motion:reduce)").matches;
  const fresh=id=>{ const o=document.getElementById(id), n=o.cloneNode(false); o.replaceWith(n); return n; }, cv=fresh("rwCanvas"), g=cv.getContext("2d");
  rwStop(); rwFlags=flagsOn(fresh("rwFlags"),W,H,dpr,isDark()); cv.width=W*dpr; cv.height=H*dpr; g.scale(dpr,dpr);
  const cols=["#E2574C","#F2B84B","#26A69A","#4F7F94","#FFFFFF","#179E4E"]; let t0=0;
  const bits=Array.from({length:110},(_,i)=>{ const a=-Math.PI/2+(Math.random()-.5)*2.5, v=H*(.45+Math.random()*.75); return {x:W/2+(Math.random()-.5)*W*.5,y:H*.5,vx:Math.cos(a)*v*.6,vy:Math.sin(a)*v,r:Math.random()*6,s:(Math.random()-.5)*11,w:6+Math.random()*7,c:cols[i%cols.length],o:i%3===0}; });
  if(still){ rwSkip=null; if(rwFlags) { rwFlags.draw(RW_POP+2); } return; }
  const frame=now=>{
    if(!t0) t0=now; const t=(now-t0)/1000, k=t-RW_POP; if(rwFlags) rwFlags.draw(t); g.clearRect(0,0,W,H);
    if(k>0&&k<7) bits.forEach(b=>{ const drag=(1-Math.exp(-1.9*k))/1.9, y=b.y+b.vy*drag+H*.075*k*k; if(y>H+20) return;   /* thrown up, slowed by the air, then falling */
      g.save(); g.translate(b.x+b.vx*drag+Math.sin(k*2.4+b.r)*9,y); g.rotate(b.r+b.s*k*.5); g.scale(1,Math.cos(k*5+b.r)); g.fillStyle=b.c; if(b.o){ g.beginPath(); g.arc(0,0,b.w/2,0,7); g.fill(); } else g.fillRect(-b.w/2,-b.w/3,b.w,b.w*.66); g.restore(); });
    rwRaf=requestAnimationFrame(frame); };
  rwSkip=()=>{ const n=performance.now(); if(t0&&n-t0<RW_POP*1000){ t0=n-RW_POP*1000; box.getAnimations({subtree:true}).forEach(a=>{ a.currentTime=Math.max(a.currentTime||0,RW_POP*1000); }); } };   /* changing the CSS delay mid-way left the words unpainted */
  rwRaf=requestAnimationFrame(frame);
}
function rwStop(){ cancelAnimationFrame(rwRaf); if(rwFlags) rwFlags.stop(); rwFlags=null; }
function showRaceWeek(t,e){
  const box=document.getElementById("raceWeekModal"); document.getElementById("rwEvent").textContent=e.e; document.getElementById("rwText").textContent=`${t.short}, ${fmtRange(e)}`;
  litSheet(box,trackSeries(t)); box.style.setProperty("--pool",box.style.getPropertyValue("--pool").replace("130% 300px at 82% -30px","125% 48% at 50% 24%"));   /* the glow sits behind the flags */
  box.classList.remove("out"); box.hidden=false; document.body.style.overflow="hidden"; rwPlay();
}
function closeRaceWeek(){
  const box=document.getElementById("raceWeekModal"); if(box.hidden) return; box.classList.add("out"); document.body.style.overflow="";
  setTimeout(()=>{ if(!box.classList.contains("out")) return; box.hidden=true; rwStop(); },260);
}
function previewRaceWeek(){ const n=nextAny(new Set()); if(n) showRaceWeek(n.t,n.e); }   /* developer tools: it normally plays once, at the track, in race week */
function nextIn(c,t){ return t.events.filter(e=>inChamp(c,e)&&!eventDone(t,e)).sort((a,b)=>a.d.localeCompare(b.d))[0]; }
function orderOf(c){ return TRACKS.map(t=>({t,e:nextIn(c,t)})).filter(x=>x.e).sort((a,b)=>a.e.d.localeCompare(b.e.d)); }
/* every race of a series that is still to come, one row each: a venue that hosts it more than once (HSR at Daytona, Sebring and Road Atlanta; Formula 1 at COTA in 2026 and 2027) appears once per weekend */
function allOrderOf(c){ return TRACKS.flatMap(t=>t.events.filter(e=>inChamp(c,e)&&!eventDone(t,e)).map(e=>({t,e}))).sort((a,b)=>a.e.d.localeCompare(b.e.d)||a.t.short.localeCompare(b.t.short)); }
function stopsOf(c){ return (c.stops||[]).filter(s=>!TRACKS.some(t=>t.id===s.id)&&localToday()<=eventEnd(s)).sort((a,b)=>a.d.localeCompare(b.d)); }   /* venues without a map yet */
const imsaOrder=()=>orderOf(champ("imsa")), imsaCurrent=()=>imsaOrder()[0]||null;   /* IMSA: the race on now, or the next one */
/* the soonest race at each venue across every championship (home hero, passport order, weather, sun times) */
function anyOrder(skip){ const rank=champRank();   /* weekends that start the same day: the series you arranged first leads */
  const L=TRACKS.map(t=>{ const all=CHAMPS.filter(followed).map(c=>({c,e:nextIn(c,t)})).filter(z=>z.e).sort((a,b)=>a.e.d.localeCompare(b.e.d)); const x=all.filter(z=>daysBetween(all[0].e.d,z.e.d)<=TIE_DAYS).sort((a,b)=>rank(a.c)-rank(b.c)||a.e.d.localeCompare(b.e.d))[0]; return x?{t,e:x.e,c:x.c}:null; }).filter(Boolean).filter(x=>!(skip&&skip.has(x.t.id+"|"+x.e.d))).sort((a,b)=>a.e.d.localeCompare(b.e.d)||rank(a.c)-rank(b.c));
  /* weekends that start within TIE_DAYS of the first one count as the same race week: the series you arranged first in Settings leads (a Thursday start and a Friday start are one week), the rest follow by date */
  if(!L.length) return L; const d0=L[0].e.d, near=L.filter(x=>daysBetween(d0,x.e.d)<=TIE_DAYS).sort((a,b)=>rank(a.c)-rank(b.c)||a.e.d.localeCompare(b.e.d));
  return near.concat(L.filter(x=>!near.includes(x))); }
const TIE_DAYS=2;
const nextAny=skip=>anyOrder(skip)[0]||null;
function nextAt(t){ return CHAMPS.map(c=>nextIn(c,t)).filter(Boolean).sort((a,b)=>a.d.localeCompare(b.d))[0]||null; }
function champsAt(t,e){ const last=eventEnd(e); return CHAMPS.filter(c=>{ if(c.optIn) return false; const n=nextIn(c,t); return n&&n.d<=last&&eventEnd(n)>=e.d; }); }   /* which series race at this venue that weekend -- support series never headline this */

/* the weekend the big Home tile shows (also used to keep it out of "Your series, next up") */
/* Being at an event outranks everything else (Settings order, "I'm going", date): if your phone is at a track (location already allowed) while a weekend there is on, that weekend is the big tile */
function atTrackPick(){
  const today=localToday();   /* any event at the track counts (support-only weekends too), from the day before it starts (people arrive and camp) until it is over */
  /* two events at once (HSR runs alongside the Rolex 24 and starts a day earlier): the one with the series you arranged first leads, also the day before both */
  for(const t of TRACKS){ const near=(t.events||[]).filter(e=>eventEnd(e)>=today&&daysBetween(today,e.d)<=1&&!eventDone(t,e)); if(!near.length||!homeAtTrack(t)) continue;
    return {t,e:headlineOf(t.events.filter(e=>near.includes(e)||(daysBetween(today,e.d)===2&&near.some(x=>eventEnd(x)>=e.d))))}; }
  return null;
}
/* weekends that already have a race recap tile on Home (every race run, results in): the big tile and "This week" leave them to the recap (Nov 29 2026) */
function recapSkipSet(){ try{ return new Set(recapWeekends().filter(x=>!homeAtTrack(x.t)).map(x=>x.t.id+"|"+x.e.d)); }catch(e){ return new Set(); } }
function heroPick(){ const at=atTrackPick(); if(at) return at; const skip=recapSkipSet(), g=nextGoing(skip), gnear=!!g&&daysBetween(localToday(),g.e.d)<=goDays(), c=gnear?g:nextAny(skip); return c?{t:c.t,e:c.e}:null; }
/* Once a weekend is over (every race run, results in) the big Home tile gives way to that weekend's race recaps until Monday, unless you are at that track
   (then the tile stays: the weekend is still "happening" for you). Recaps are for the main series you follow; a tile opens the Postrace hub. */
const AT_TRACK={};
function homeAtTrack(t){   /* true only if location is already allowed and you are within the hub radius; never asks for permission */
  let atGeo=null; try{ atGeo=atTrackNow; }catch(e){}   /* atTrackNow is declared further down the file and does not exist yet on the first render */
  if((atGeo&&atGeo.id===t.id)||AT_TRACK[t.id]===true) return true; if(t.id in AT_TRACK) return false; AT_TRACK[t.id]=false;
  if(!navigator.geolocation||!t.geo||!navigator.permissions||!navigator.permissions.query) return false;
  navigator.permissions.query({name:"geolocation"}).then(p=>{ if(p.state!=="granted") return;
    navigator.geolocation.getCurrentPosition(pos=>{ const km=haversine(pos.coords.latitude,pos.coords.longitude,(t.geo.n+t.geo.s)/2,(t.geo.w+t.geo.e)/2); if(km<=HUB_RADIUS_KM){ AT_TRACK[t.id]=true; renderHero(); try{ wideHome(); }catch(e){} try{ const d=document.getElementById("detail"); if(isWide()&&cur&&cur.id===t.id&&d&&d.classList.contains("on")&&d.dataset.wr==="events"&&!wideTouched){ wideBase="map"; setWideRight("map"); } }catch(e){} } },()=>{},{maximumAge:600000,timeout:8000}); }).catch(()=>{});
  return false;
}
function recapWeekends(){
  if(typeof RESULTS==="undefined") return []; const today=localToday(), mon=weekStartOf(today), now=new Date(), mine=new Set(followedGameSeries()), out=[], tilesFrom=today===mon?weekStartOf(new Date(Date.parse(mon+"T12:00:00Z")-864e5).toISOString().slice(0,10)):mon;
  TRACKS.forEach(t=>(t.events||[]).forEach(e=>{ const end=eventEnd(e); if(e.d>today||end<tilesFrom||/test/i.test(e.s||"")) return;   /* tiles: from the moment the weekend is over through Monday (on a Monday last week's weekends still count; Tuesday they are gone) */
    const races=sessionsOf(t).filter(x=>x.d>=e.d&&x.d<=end&&kindOf(x.n)==="race"); if(!races.length||races.some(x=>x.end>now)) return;
    const res=RESULTS.filter(r=>r.t===t.id&&r.d>=e.d&&r.d<=end&&mine.has(r.s)); if(res.length) out.push({t,e,res}); }));
  return out.sort((a,b)=>b.e.d.localeCompare(a.e.d));
}
function resWinner(r){ const g=(r.groups||[])[0]||{}, l=(g.order&&g.order[0])||g.winner||""; return String(l).replace(/^\d+\.\s*/,"").replace(/^#\S+\s+/,"").replace(/\s*\(.*$/,"").replace(/ — .*$/,""); }
/* the winner of a result as people say it: a crew series row ("1. #92 Earl Bamber Motorsport Porsche 992 GT3R EVO — Laurin Heinrich, Yasser Shahin") gives the drivers as the main line and the team and car as the small line; a one-driver series gives just the driver */
function resWinnerParts(r){ const g=(r.groups||[])[0]||{}, l=String((g.order&&g.order[0])||g.winner||"").replace(/^\d+\.\s*/,""), k=l.indexOf(" \u2014 ");
  if(k<0) return {who:resWinner(r),team:""};
  const team=l.slice(0,k).replace(/^#\S+\s+/,"").trim(), names=l.slice(k+3).split(/\s*,\s*/).map(x=>x.replace(/\s*\(.*$/,"").trim()).filter(Boolean);
  const who=names.length<=2?names.join(" & "):names.map(x=>x.split(" ").slice(-1)[0]).join(" / "); return {who:who||resWinner(r),team}; }
function recapTilesHtml(wk){
  /* one tile per series per weekend: a series with several races (GT World's Race 1 and Race 2, an F1 Sprint and Grand Prix) shows each race's winner inside the same tile */
  return wk.flatMap(({t,e,res})=>{ const by=new Map(); res.forEach((r,i)=>{ if(!by.has(r.s)) by.set(r.s,[]); by.get(r.s).push({r,i}); });
    return [...by.values()].map(list=>{ list.sort((a,b)=>String(a.r.d).localeCompare(String(b.r.d))||a.i-b.i); const rs=list.map(x=>x.r), r0=rs[0], nm=watchSeriesName({s:r0.s})||r0.s, multi=rs.length>1;
      const hl=rs.map(r=>headlinesList(r)[0]).filter(Boolean).pop();
      const wins=rs.map(r=>{ const w=resWinnerParts(r); if(!w.who) return ""; const lab=multi?(String(r.race||"").split(" - ")[0]||"Race")+" winner":"Winner"; return `<div class="rcWin${w.team?" crew":""}"><small>${esc(lab)}</small>${esc(w.who)}${w.team?`<span class="rcTeam">${esc(w.team)}</span>`:""}</div>`; }).join("");
      return `<button class="hero heroRecap" data-s="${esc(r0.s)}" onclick="openTrack('${t.id}','home')">
      <svg class="art" viewBox="${trackBox(t).join(" ")}" aria-hidden="true"><path d="${t.path}" fill="none" stroke="var(--ink)" stroke-width="${(trackBox(t)[2]*0.024).toFixed(1)}" stroke-linejoin="round" stroke-linecap="round"/></svg>
      <span class="kick">Race recap · ${esc(nm)}</span>
      <div class="name">${esc(e.e)}</div><div class="sub">${esc(t.short)} · ${esc(fmtRange(e))}</div>
      ${wins}${hl?`<p class="rcHl">${esc(hl)}</p>`:""}
      <span class="stGo">Open the recap &rsaquo;</span></button>`; }); }).join("");
}
function renderRecapTiles(wk){ if(isClassic()){ document.documentElement.dataset.wk=wk[0].res[0].s; litRecapHome(wk); return; } const el=document.getElementById("hero"); litHome(null); document.documentElement.dataset.wk=wk[0].res[0].s; el.innerHTML=recapTilesHtml(wk); }
const litHome=id=>{ const el=document.getElementById("home"), art=el.querySelector(":scope>.litArt"); if(art) art.remove(); litScreen(el,document.getElementById("homeTabs"),id); };   /* Classic's colours on Home (js/hometile.js) */
/* the series that name a weekend, the one that sets its colour first */
const weekendSeries=(t,e)=>{ const own=CHAMPS.filter(c=>inChamp(c,e)); if(own.length&&own.every(c=>c.optIn)) return own; const next=champsAt(t,e); return next.length?next:own.filter(c=>!c.optIn); };   /* champsAt only knows weekends still to come; a finished one keeps its own series (stamps, recaps) */
function renderHero(){
  /* finished weekends get race recap tiles; a weekend that is on now (or starts within 3 days) still leads, ABOVE the recaps (Nov 29 2026: F1 vanished from the top once GT World and MotoGP finished) */
  const wkr=recapWeekends().filter(x=>!homeAtTrack(x.t)), skip=new Set(wkr.map(x=>x.t.id+"|"+x.e.d));
  const at=atTrackPick(), g=at?null:nextGoing(skip), gnear=!!g&&daysBetween(localToday(),g.e.d)<=goDays(), c=at||(gnear?g:nextAny(skip)), el=document.getElementById("hero");
  if(wkr.length&&!(c&&daysBetween(localToday(),c.e.d)<=3)){ renderRecapTiles(wkr); return; }
  if(!c){ litHome(null); el.innerHTML=""; return; }
  const {t,e}=c, today=localToday(), on=e.d<=today, n=daysBetween(today,e.d), day=Math.min(e.t||1,daysBetween(e.d,today)+1), cs=weekendSeries(t,e), who=/\btest/i.test(e.s||"")?e.s:cs.map(x=>x.name).join(" + ")||e.s, evSs=sessionsOf(t).filter(s=>s.d>=e.d&&s.d<=eventEnd(e)), over=today>=eventEnd(e)&&evSs.length>0&&evSs.every(s=>s.end<=new Date());   /* over: still the weekend on screen until the next morning, but nothing is happening now */
  document.documentElement.dataset.wk=(cs[0]||{}).id||"";   /* the series colour of the weekend on screen (Pit Board style) */
  const goRow=on||at?"":(()=>{ const yes=isGoing(t,e); return `<div class="heroGo"><span>${yes?"You're going to this one.":"Going to this one?"}</span><button class="heroGoBtn${yes?" on":""}" aria-pressed="${yes}" onclick="event.stopPropagation();heroToggleGoing('${t.id}','${e.d}')">${yes?"Going ✓":"I'm going"}</button></div>`; })();
  /* Classic (Dec 22 2026, approved by the owner): the track on the colours of the page with the countdown in it (js/hometile.js), then the name, the dates and one row with the button */
  const place=t.short.replace(/ \(.*/,""), goers=typeof sgLine==="function"&&sgLine(t,e)||"", yes=isGoing(t,e), days=e.t||1;
  const tap=`role="button" tabindex="0" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();this.click()}"`;   /* the name is the button, not the whole tile: VoiceOver cannot reach a button (I'm going) inside a button */
  const classic=`<div class="name" ${tap}>${esc(e.e)}</div><div class="sub">${esc(who)}${e.e.toLowerCase().includes(place.toLowerCase())?"":" at "+esc(place)}, ${longRange(e)}</div>${goers?`<div class="sub goers">${esc(goers)}</div>`:""}<div class="heroGo"><span>${over?"Weekend complete":on?"Happening now"+(days>1?`, day ${day} of ${days}`:""):at?(n===1?"Starts tomorrow":""):yes?"You're going":"Going to this one?"}</span>${goRow?`<button class="heroGoBtn${yes?" on":""}" aria-pressed="${yes}" onclick="event.stopPropagation();heroToggleGoing('${t.id}','${e.d}')">${yes?"Going ✓":"I'm going"}</button>`:""}</div>`;
  const cl=isClassic(), sid=(cs[0]||{}).id||""; litHome(cl?sid:null);
  el.innerHTML=`${cl?litSvg(t,sid,"home",true,on?(days>1?day:""):n,on?`of ${days} days`:n===1?"day to go":"days to go"):""}<div class="hero" data-s="${sid}"${cl?` style="--top:${((litLayout(t,"home").bottom+18)/LIT_W*100).toFixed(2)}%"`:""} onclick="openTrack('${t.id}','home')">
    ${cl?"":`<svg class="art" viewBox="${trackBox(t).join(" ")}" aria-hidden="true"><path d="${t.path}" fill="none" stroke="var(--ink)" stroke-width="${(trackBox(t)[2]*0.024).toFixed(1)}" stroke-linejoin="round" stroke-linecap="round"/></svg>`}
    ${cl?classic:`<span class="kick">${over?"Weekend complete":on?"Happening now":(gnear?"You're going":"Next up")} · ${who}</span>
    <div class="num${!on&&n>=100?" n3":""}">${on?`<span class="dw">Day </span>${day}`:n}<small>${on?`of ${e.t||1} day${(e.t||1)>1?"s":""}`:(n===1?"day to go":"days to go")}</small></div>
    <div class="name" ${tap}>${e.e}</div><div class="sub">${t.short} · ${fmtRange(e)}</div>${typeof sgLine==="function"&&sgLine(t,e)?`<div class="sub goers">${esc(sgLine(t,e))}</div>`:""}${goRow}`}</div>`+(wkr.length?(cl?`<div class="ltHome"><h4>Results are in</h4>${rcHomeRows(rcWeekends(wkr))}</div>`:recapTilesHtml(wkr)):"");
}
/* "Your series, next up": a card for each followed series whose next race is within SEASON_CARD_DAYS (or on now): the race,
   a season opener/finale tag, and -- only while the NEXT race is in the same season as the last result -- who won last
   and who leads. Across a season break (IMSA's Petit Le Mans -> next year's Rolex 24) last/leads are last season's news,
   so they are left off. */
const SEASON_CARD_DAYS=14;   /* two weeks ahead; one card per series (its next race only), so back-to-back weekends show just the current one */
function seasonRole(c,pick){
  const yr=pick.e.d.slice(0,4), all=[];
  TRACKS.forEach(t=>t.events.forEach(e=>{ if(inChamp(c,e)) all.push(e.d); })); (c.stops||[]).forEach(st=>all.push(st.d));
  const ds=[...new Set(all)].sort(), i=ds.indexOf(pick.e.d), prev=ds[i-1], next=ds[i+1];   /* only what the app knows: a missing neighbour says nothing either way */
  if(next&&next.slice(0,4)>yr) return "Season finale";
  if(prev&&prev.slice(0,4)<yr) return "Season opener";
  return "";
}
function renderSeason(){
  const el=document.getElementById("season"); if(!el) return; const today=localToday();
  const hero=(typeof heroPick==='function')?heroPick():null, recapSkip=recapSkipSet();
  const cards=orderedChamps().filter(followed).map(c=>{
    const o=orderOf(c)[0], st=stopsOf(c)[0], pick=o&&(!st||o.e.d<=st.d)?{t:o.t.short,e:o.e,id:o.t.id}:st?{t:st.short,e:st}:null; if(!pick) return "";
    if(pick.id&&recapSkip.has(pick.id+"|"+pick.e.d)) return "";   /* the weekend is over and has its race recap tile above */
    if(hero&&pick.id===hero.t.id&&pick.e.d===hero.e.d) return "";   /* the big tile above already shows this weekend */
    const n=daysBetween(today,pick.e.d); if(n>SEASON_CARD_DAYS) return "";
    const when=pick.e.d<=today?"On now":n===1?"Tomorrow":`In ${n} days`, yr=pick.e.d.slice(0,4);
    const last=typeof RESULTS!=="undefined"?RESULTS.filter(r=>r.s===c.guide).sort((a,b)=>b.d.localeCompare(a.d))[0]:null, lastOk=last&&last.d.slice(0,4)===yr;
    const g0=lastOk&&last.groups[0], win0=g0?(g0.order?g0.order[0].replace(/^\d+\.\s*/,""):g0.winner):"", win=win0.includes(" \u2014 ")?win0.split(" \u2014 ").pop():win0;   /* drivers, not the car */
    const std=standingsFor(c.guide), stYr=std&&((std.asOf||"").match(/20\d\d/)||[])[0], lead=std&&(stYr?stYr===yr:lastOk)&&std.classes[0]&&std.classes[0].rows[0];
    const role=seasonRole(c,pick);
    return {d:pick.e.d,h:`<button class="scard" data-s="${c.id}" onclick="${pick.id?`openTrack('${pick.id}','home')`:`openSeries('${c.id}')`}"><span class="scStub" aria-hidden="true"><i>${["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"][+pick.e.d.slice(5,7)-1]}</i><b>${+pick.e.d.slice(8,10)}</b></span><div class="scTop"><b>${esc(c.name)}</b><span>${when}</span></div><div class="scNext">${esc(pick.t)} \u00b7 ${esc(fmtRange(pick.e))}</div>${role?`<div class="scRow"><i>${role==="Season finale"?"Finale":"Opener"}</i>${role==="Season finale"?"Last race of":"First race of"} ${yr}</div>`:""}${win?`<div class="scRow"><i>Last</i>${esc(g0.h)}: ${esc(win)}</div>`:""}${lead?`<div class="scRow"><i>Leads</i>${esc(std.classes[0].h)}: ${esc(lead.who.replace(/\s*\(.*$/,""))}${lead.pts?" \u00b7 "+lead.pts+" pts":""}</div>`:""}</button>`}; }).filter(Boolean).sort((a,b)=>a.d.localeCompare(b.d)).slice(0,6);   /* by race date, whatever order the series are arranged in */
  /* "This week" = weekends starting by this Sunday (weeks run Monday to Sunday); everything later in the window is "Coming up" */
  const dt=new Date(today+"T12:00:00Z"), weekEnd=new Date(dt.getTime()+((7-dt.getUTCDay())%7)*864e5).toISOString().slice(0,10);
  const grp=(t,l)=>l.length?`<div class="sect">${t}</div><div class="scards">${l.map(x=>x.h).join("")}</div>`:"";
  el.innerHTML=grp("This week",cards.filter(x=>x.d<=weekEnd))+grp("Coming up",cards.filter(x=>x.d>weekEnd));
}
/* "Storylines for the week": the "What to watch" previews of the next race weekends, all in one card on Home. It shows from a week
   before a weekend starts until the first day of it (then the weekend's own hub carries What to watch), only for series you follow. */
const STORY_DAYS=7;
/* the Monday of the week that contains day d (Sunday belongs to the week that is ending) */
function weekStartOf(d){ const dt=new Date(d+"T12:00:00Z"); return new Date(dt.getTime()-((dt.getUTCDay()+6)%7)*864e5).toISOString().slice(0,10); }
function storylineWeekends(){
  if(typeof WATCH==="undefined") return []; const today=localToday(), mine=new Set(followedGameSeries()), by={}, weekMon=weekStartOf(today);
  /* a preview is written before the weekend that comes first, so while an earlier weekend of the same series is still to be run (or running) its facts are out of date: hide it until that weekend is over and the preview has been rewritten */
  const stale=x=>{ const ch=(typeof CHAMPS!=="undefined")&&CHAMPS.find(c=>c.id===x.s); return !!ch&&TRACKS.some(t=>(t.events||[]).some(e=>e.d<x.d&&eventEnd(e)>=weekMon&&inChamp(ch,e))); };
  WATCH.forEach(x=>{ const n=daysBetween(today,x.d); if(n<1||n>STORY_DAYS||(x.from&&x.from>today)||!mine.has(x.s)||stale(x)) return;
    const k=x.t+"|"+x.d, key=x.s; (by[k]=by[k]||{t:x.t,d:x.d,best:{}}); const b=by[k].best; if(!b[key]||(x.from||"")>=(b[key].from||"")) b[key]=x; });
  return Object.values(by).sort((a,b)=>a.d.localeCompare(b.d));
}
/* a read-only card in the shared info popup. Opening "Sources" from inside it swaps the card, and Back restores it. */
/* shows the pop-up once #infoBody is filled; id: the series it is about, when it is about one */
function openInfo(id){ const m=document.getElementById("infoModal"), c=m.querySelector(".mcard"); litSheet(c,id); m.hidden=false; document.body.style.overflow="hidden"; c.scrollTop=0; focusIn(c,document.getElementById("infoTitle")); return m; }
let infoPrev="", srcStash=[], homeStories=[], hubStories=[];
function setInfo(html,keepPrev){
  const b=document.getElementById("infoBody"); infoPrev=keepPrev?b.innerHTML:"";
  b.innerHTML=html; openInfo();
}
function restoreInfo(){ if(!infoPrev) return closeInfo(); const b=document.getElementById("infoBody"); b.innerHTML=infoPrev; infoPrev=""; document.getElementById("infoModal").querySelector(".mcard").scrollTop=0; }
/* the long "note: sources" text under What to watch and results, behind one small "Sources" link */
function sourcesLink(note){ if(!note) return ""; srcStash.push(String(note)); if(srcStash.length>200) srcStash.shift(); return `<button class="srcLink" onclick="openSources(${srcStash.length-1})">Sources</button>`; }
function openSources(i){ const t=srcStash[i]; if(t==null) return;
  setInfo(`<div class="mkick">Where this came from</div><h3 id="infoTitle">Sources</h3><p class="wnote srcText">${esc(t)}</p><div class="rcpBtns"><button class="btn quiet" onclick="restoreInfo()">Back</button></div>`,true); }
/* one series' storylines in full: its groups, every item, and the Sources link */
function storyBlock(x,head){
  return `<div class="stSeries">${head?`<b>${esc(watchSeriesName(x)||"Race weekend")}</b>`:""}${x.asOf?`<p class="asof">${esc(cleanAsOf(x.asOf))}</p>`:""}${x.groups.map(g=>`<div class="wgroup">${g.h?`<h4>${esc(g.h)}</h4>`:""}${g.items.map(([n,t])=>`<div class="witem"><b>${esc(n)}</b><span>${esc(t)}</span></div>`).join("")}</div>`).join("")}${sourcesLink(x.note)}</div>`;
}
function openWeekStory(i){ const w=homeStories[i]; if(!w) return;
  setInfo(`<div class="mkick">Storylines for the week</div><h3 id="infoTitle">${esc(w.title)}</h3><p class="asof">${esc(w.sub)}</p>${w.list.map(x=>storyBlock(x,true)).join("")}<div class="rcpBtns"><button class="btn" onclick="closeInfo();openTrack('${w.id}','home')">Open the weekend</button><button class="btn quiet" onclick="closeInfo()">Close</button></div>`); }
function openHubStory(i){ const x=hubStories[i]; if(!x) return;
  setInfo(`<div class="mkick">Storylines</div><h3 id="infoTitle">${esc(watchSeriesName(x)||"Race weekend")}</h3>${storyBlock(x,false)}<div class="rcpBtns"><button class="btn quiet" onclick="closeInfo()">Close</button></div>`); }
/* Thursday to Sunday the series cards lead Home and the storylines step aside (they stay in the Race Day hub) */
function seriesFirstDay(){ const dow=new Date(localToday()+"T12:00:00Z").getUTCDay(); return dow===4||dow===5||dow===6||dow===0; }
function renderStorylines(){
  const el=document.getElementById("storylines"); if(!el) return; const wk=seriesFirstDay()?[]:storylineWeekends();
  homeStories=[];
  if(!wk.length){ el.innerHTML=""; return; }
  el.innerHTML=`<div class="sect">Storylines for the week</div>`+wk.map(w=>{ const tr=TRACKS.find(x=>x.id===w.t); if(!tr) return ""; const ev=tr.events.find(e=>e.d===w.d), n=daysBetween(localToday(),w.d);
    const list=Object.values(w.best), sub=(ev?fmtRange(ev):w.d)+" · "+(n===1?"starts tomorrow":"in "+n+" days"); homeStories.push({id:tr.id,title:tr.short,sub,list});
    const series=list.map(x=>{ const brief=s=>{ s=String(s||""); const m=/^.{30,}?[.!?](\s|$)/.exec(s), c=m?m[0].trim():s; return c.length>125?c.slice(0,120).replace(/\s+\S*$/,"")+"\u2026":c; }, items=x.groups.flatMap(g=>g.items.map(i=>({h:x.groups.length>1?g.h:"",n:i[0],why:brief(i[1])}))).slice(0,3);
      return `<div class="stSeries"><b>${esc(watchSeriesName(x)||"Race weekend")}</b>${items.map(i=>`<p><span>${esc(i.n)}</span> ${esc(i.why)}</p>`).join("")}</div>`; }).join("");
    return `<button class="stCard" onclick="openWeekStory(${homeStories.length-1})"><div class="stHead"><b>${esc(tr.short)}</b><span>${esc(ev?fmtRange(ev):w.d)} · ${n===1?"starts tomorrow":"in "+n+" days"}</span></div>${series}<span class="stGo">Read the storylines &rsaquo;</span></button>`; }).join("");
}
/* Monday to Wednesday the week opens with the storylines; from Thursday the series racing this week move to the top */
function homeOrder(){
  const st=document.getElementById("storylines"), se=document.getElementById("season"); if(!st||!se||!st.parentNode) return;
  const seriesFirst=seriesFirstDay();
  if(seriesFirst) st.parentNode.insertBefore(se,st); else st.parentNode.insertBefore(se,st.nextSibling);
}
function renderHome(){ renderHero(); if(typeof walkNowHtml==="function") document.getElementById("walkHome").innerHTML=walkNowHtml(""); renderStorylines(); renderRecapHome(); renderSeason(); homeOrder(); renderChampList(); if(curChamp) renderSeries(); if(typeof acctHomeRefresh==="function") acctHomeRefresh(); }
/* the soonest unfinished race date for a series, so the home screen list can read "ordered by next race" just like each series' own track list does */
function champSoonest(c){ const o=orderOf(c)[0], s=stopsOf(c)[0]; return [o&&o.e.d,s&&s.d].filter(Boolean).sort()[0]||"9999-99-99"; }
/* series order: a fan-set arrangement (dragged in Settings) that overrides the "soonest race" default sort
   everywhere the series list appears. Any series never manually arranged (new ones, or on first run) sorts
   in after the arranged ones, soonest-first, so the list always has a sensible order even before you touch it. */
const SERIES_ORDER_KEY=K.seriesOrder;
/* where a series stands when two share a weekend: your order in Settings; until you arrange them, a main series comes before a support or vintage one (not whichever starts first) */
function champRank(){ let saved; try{ saved=JSON.parse(LSget(SERIES_ORDER_KEY,"null")); }catch(e){ saved=null; }
  const ids=seriesOrderIds(); return c=>{ const i=ids.indexOf(c.id); return (saved&&saved.includes(c.id))?i:i<0?9999:(c.optIn?2000:1000)+i; }; }
function seriesOrderIds(){
  let saved; try{ saved=JSON.parse(LSget(SERIES_ORDER_KEY,"null")); }catch(e){ saved=null; }
  const known=new Set((saved||[]).filter(id=>CHAMPS.some(c=>c.id===id)));
  const soon={}; CHAMPS.forEach(c=>{ if(!known.has(c.id)) soon[c.id]=champSoonest(c); });   /* once per series, not in the sort: it walks every event of every track, and this was most of the wait when a hub opened */
  const rest=Object.keys(soon).sort((a,b)=>soon[a].localeCompare(soon[b]));
  return (saved||[]).filter(id=>known.has(id)).concat(rest);
}
function setSeriesOrderIds(ids){ LSset(SERIES_ORDER_KEY,JSON.stringify(ids)); }
function orderedChamps(){ const byId=Object.fromEntries(CHAMPS.map(c=>[c.id,c])); return seriesOrderIds().map(id=>byId[id]).filter(Boolean); }
function serBar(name){ const t=document.getElementById("serListTitle"), b=document.getElementById("serCatBack"); if(t) t.textContent=name||"Series"; if(b) b.hidden=!name; }
let serCat=null;   /* the category open on the Series tab (null = the category list) */
function openSerCat(id){ serCat=id; renderChampList(); if(isWide()){ showScreen("catPage"); return; } const l=document.getElementById("champList"); if(l){ l.classList.remove("catIn"); void l.offsetWidth; l.classList.add("catIn"); } const sc=document.getElementById("seriesList"); if(sc) sc.scrollTop=0; window.scrollTo(0,0); }
function champCat(c){ return CATS.some(x=>x.id===c.cat)?c.cat:"other"; }
/* the next race on the right of a Series row (shown by the Pit Board style only) */
function nxOf(p){ return p&&p.e&&p.t?`<span class="nx"><b>${fmt(p.e.d)}</b><i>${esc(p.t.short)}</i></span>`:""; }
/* Classic's Series card: the next race's track in the series' own colour, then the name, the race and its dates (one design for a category and for a series) */
function litCard(c,name,go){
  const o=orderOf(c)[0], st=stopsOf(c)[0], x=o&&(!st||o.e.d<=st.d)?o:null, e=x?x.e:st, id=c.id, C=tileColors(id);
  return `<li><button class="litCard" style="--b:${isDark()?"color-mix(in srgb,var(--lit) 55%,transparent)":mixHex(C[2],C[1],.3)}" onclick="${go}">${x?litMini(x.t,id):"<i></i>"}<span><b>${esc(name)}</b>${e?`${esc(e.e)}<small>${esc(longRange(e))}${e.d.slice(0,4)>localToday().slice(0,4)?", "+e.d.slice(0,4):""}</small>`:"<small>No date announced yet</small>"}</span></button></li>`;
}
function renderChampList(){
  const el=document.getElementById("champList"); if(!el) return;
  litPage(document.getElementById("seriesList"),document.getElementById("homeTabs"),litBase());
  const ordered=orderedChamps().filter(followed);
  const tlen=t=>{ const n=String(t).length; return n>=9?" xl":n>=6?" lg":""; };
  const row=c=>{ if(isClassic()) return litCard(c,c.name,`openSeries('${c.id}')`); const mk=typeof seriesMark==="function"?seriesMark(c.id,60):"", n=c.showAll?TRACKS.length:orderOf(c).length+stopsOf(c).length, same=!mk&&String(c.tile).toLowerCase()===String(c.name).toLowerCase();
    return `<li><button class="track-row series${same?" same":""}" data-s="${c.id}" onclick="openSeries('${c.id}')"><span class="tile txt${mk?" mk":tlen(c.tile)}">${mk||c.tile}</span>
      <div><h2>${c.name}</h2><div class="meta"><span class="mfull">${c.full}<span class="msep"> · </span></span>${n} venue${n===1?"":"s"}</div></div>${nxOf(orderOf(c)[0])}
      <svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button></li>`; };
  const cats=[...CATS.map(x=>x.id),"other"].filter(id=>ordered.some(c=>champCat(c)===id));
  /* five or more series across two or more categories: a list of categories, each opening its own series */
  if(ordered.length>=5&&cats.length>=2){
    if(serCat&&!cats.includes(serCat)) serCat=null;
    if(!serCat||isWide()) serBar(null);
    if(serCat&&isWide()){   /* a wide screen shows the category on a page of its own, beside the list */
      document.getElementById("catTitle").textContent=(CATS.find(x=>x.id===serCat)||{name:"Other series"}).name; document.getElementById("catList").innerHTML=ordered.filter(c=>champCat(c)===serCat).map(row).join("");
      litPage(document.getElementById("catPage"),null,litBase()); }
    else if(serCat){ const ct=CATS.find(x=>x.id===serCat)||{name:"Other series"};
      el.innerHTML=ordered.filter(c=>champCat(c)===serCat).map(row).join("");
      serBar(ct.name);
      return; }
    el.innerHTML=cats.map(id=>{ const ct=CATS.find(x=>x.id===id)||{id:"other",name:"Other series",tile:"MORE"}, list=ordered.filter(c=>champCat(c)===id), nxt=list.map(c=>orderOf(c)[0]).filter(Boolean).sort((a,b)=>a.e.d.localeCompare(b.e.d))[0];
      if(isClassic()) return litCard(list.slice().sort((a,b)=>champSoonest(a).localeCompare(champSoonest(b)))[0],ct.name,`openSerCat('${ct.id}')`);
      return `<li><button class="track-row series cat" data-s="cat-${ct.id}" onclick="openSerCat('${ct.id}')"><span class="tile txt${tlen(ct.tile)}">${ct.tile}</span>
        <div><h2>${ct.name}</h2><div class="meta">${list.length} series${nxt?`<span class="mnext"> · next ${nxt.t.short}, ${fmt(nxt.e.d)}</span>`:""}</div></div>${nxOf(nxt)}
        <svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button></li>`; }).join("");
    return; }
  /* once the series you follow span more than one part of the world, group them under region headings (your own
     order still rules within a region, and the regions follow whichever of your series comes first) */
  serBar(null); const regions=[...new Set(ordered.map(c=>c.region||"na"))];
  el.innerHTML=regions.length<2?ordered.map(row).join(""):regions.map(r=>`<li class="regionHead">${REGIONS[r]||r}</li>`+ordered.filter(c=>(c.region||"na")===r).map(row).join("")).join("");
}
let curChamp=null, serRows=[];
/* After "I'm going" the app offers location once, in plain words: with it, the weekend you are at is always the big Home tile. Only when location has never been asked
   (or the browser cannot say), never again once answered, and the phone's own permission prompt appears only after the person taps the button. */
function offerLocation(t){
  if(LSget(K.locOffer,"")==="1"||!navigator.geolocation) return;
  const ask=()=>{ if(document.getElementById("infoModal").hidden===false) return;
    setInfo(`<div class="mkick">Going to ${esc(t.short)}</div><h3 id="infoTitle">Put this weekend first when you arrive?</h3><p>With location on, Trackside Pass knows when you are at the track and makes that weekend the first thing you see, whatever else you follow. Your exact position never leaves your phone: the app only works out whether you are at an event.</p><div class="rcpBtns"><button class="btn" onclick="enableLocationOffer()">Turn on location</button><button class="btn quiet" onclick="LSset(K.locOffer,'1');closeInfo()">Not now</button></div>`); };
  if(navigator.permissions&&navigator.permissions.query) navigator.permissions.query({name:"geolocation"}).then(p=>{ if(p.state==="prompt") ask(); }).catch(()=>ask()); else ask();
}
function enableLocationOffer(){
  LSset(K.locOffer,"1"); closeInfo();
  navigator.geolocation.getCurrentPosition(()=>{ Object.keys(AT_TRACK).forEach(k=>delete AT_TRACK[k]); renderHero(); toast("Location is on. The weekend you're at will lead Home."); },
    ()=>toast("Location is off. You can allow it in your phone's settings for this app."),{timeout:12000,maximumAge:600000});
}
function toggleGoingSeries(i){ const r=serRows[i]; if(!r) return; const on=!isGoing(r.t,r.e); setGoing(r.t,r.e,on); renderSeries(); renderHero(); toast(on?`You're going: ${r.t.short}`:"Removed from your races"); }
/* Classic: the next race large, then the season as a plain list */
function litSeries(items){
  const c=curChamp, el=document.getElementById("series"), x=items[0], today=localToday(), tick=`<svg viewBox="0 0 24 24"><path d="M4 8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4z"/><path d="M14 6v12" stroke-dasharray="2 2.4"/></svg>`;
  litPage(el,null,c.id,x&&x.t?{lines:[litFit(x.t,120,84,226,190)],from:170,to:400,w:4.6}:{});
  const add=x=>serRows.push({t:x.t,e:x.e})-1; let html="";
  if(x){ const e=x.e||x.s, live=x.d<=today, n=daysBetween(today,x.d), i=x.t?add(x):-1, go=x.t&&isGoing(x.t,x.e), place=(x.t||x.s).short;
    html=`<li class="litHero"${x.t?` style="${litTop(296)}" onclick="openTrack('${x.t.id}','series')"`:""}><h3>${esc(e.e)}</h3><p>${e.e.toLowerCase().includes(place.toLowerCase())?"":esc(place)+", "}${esc(longRange(e))}${live?", on now":n===1?", tomorrow":`, in ${n} days`}</p></li>
    ${x.t?`<li class="srGo"><span>${go?"You're going to this one.":"Going to this one?"}</span><button class="heroGoBtn${go?" on":""}" aria-pressed="${go}" onclick="toggleGoingSeries(${i})">${go?"Going":"I'm going"}</button></li>`:""}`; }
  else html=`<li class="litHero"><p>No date announced yet.</p></li>`;
  const rest=items.slice(1); if(rest.length) html+=`<li class="srH">Coming up</li>`;
  html+=rest.map((r,k)=>{ const e=r.e||r.s, div=e.d.slice(0,4)!==items[k].d.slice(0,4)?`<li class="srH">${e.d.slice(0,4)}</li>`:"";
    if(!r.t) return div+`<li class="srRow"><div class="srOpen"><i></i><span><b>${esc(r.s.short)}</b>${esc(e.e)}<small>${esc(longRange(e))}, map coming soon</small></span></div></li>`;
    const i=add(r), go=isGoing(r.t,r.e);
    return div+`<li class="srRow"><button class="srOpen" onclick="openTrack('${r.t.id}','series')">${litMini(r.t,c.id)}<span><b>${esc(r.t.short)}</b>${esc(e.e)}<small>${esc(longRange(e))}</small></span></button><button class="srTick${go?" on":""}" aria-pressed="${go}" aria-label="${go?"Remove from my races":"I'm going to this race"}" onclick="toggleGoingSeries(${i})">${tick}</button></li>`; }).join("");
  const tba=c.showAll?TRACKS.filter(t=>!items.some(o=>o.t===t)):[];
  if(tba.length) html+=`<li class="srH">No date yet</li>`+tba.map(t=>`<li class="srRow"><button class="srOpen" onclick="openTrack('${t.id}','series')">${litMini(t,c.id)}<span><b>${esc(t.short)}</b></span></button></li>`).join("");
  if(c.guide) html+=`<li class="litBox"><button class="litRow" onclick="showSeriesInfo('${c.id}')"><span>About ${esc(c.name)}<small>The cars and how to follow the racing</small></span>${LIT_CHEV}</button></li>`;
  return html;
}
function renderSeries(){
  const c=curChamp; if(!c) return; const today=localToday(), order=allOrderOf(c);
  document.getElementById("serTitle").innerHTML=`${seriesMark(c.id,34)}<span>${esc(c.name)}</span>`;
  document.getElementById("serAbout").innerHTML=c.guide?`<ul class="list"><li><button class="track-row series" onclick="showSeriesInfo('${c.id}')"><span class="tile txt">i</span>
    <div><h2>About ${c.name}</h2><div class="meta">The cars and how to follow the racing</div></div><svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button></li></ul>`:"";
  const items=order.map(({t,e})=>({d:e.d,t,e})).concat(stopsOf(c).map(s=>({d:s.d,s}))).sort((a,b)=>a.d.localeCompare(b.d));
  serRows=[];
  if(isClassic()){ document.getElementById("trackList").innerHTML=litSeries(items); document.getElementById("serNote").textContent=c.note||""; return; }
  litPage(document.getElementById("series"),null,"");
  let html=items.map((x,i)=>{ const live=x.d<=today, top=i===0?(live?" top live":" top"):"";
    /* a season rolls over between two consecutive races here (e.g. Petit Le Mans into the next Rolex 24): mark it with a thin divider */
    const div=i>0&&x.d.slice(0,4)!==items[i-1].d.slice(0,4)?`<li class="seasonDiv"><span>${x.d.slice(0,4)} season</span></li>`:"";
    if(x.t){ const gi=serRows.push({t:x.t,e:x.e})-1, go=isGoing(x.t,x.e); return div+`<li class="tkli"><button class="tk${go?" on":""}" aria-pressed="${go}" aria-label="${go?"Remove from my races":"I'm going to this race"}" onclick="toggleGoingSeries(${gi})"><svg viewBox="0 0 24 24"><path d="M4 8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4z"/><path d="M14 6v12" stroke-dasharray="2 2.4"/></svg></button><button class="track-row${top}" onclick="openTrack('${x.t.id}','series')"><span class="tile">${miniSvg(x.t)}</span>
      <div><h2>${x.t.short}${isGoing(x.t,x.e)?'<span class="gopill">Going</span>':""}</h2><div class="meta">${x.e.e}</div>${x.e.support&&x.e.support.length?`<div class="meta support"><b>Also racing:</b> ${x.e.support.map(esc).join(" · ")}</div>`:""}</div>
      <div class="next">${live||i===0?`<span class="lv">${live?"On now":"Next up"}</span>`:""}<b>${fmtSpan(x.e)}</b>${x.e.d.slice(0,4)}</div></button></li>`; }
    return div+`<li><div class="track-row nomap${top}"><span class="tile"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22s7-6.5 7-12a7 7 0 0 0-14 0c0 5.5 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/></svg></span>
      <div><h2>${x.s.short}</h2><div class="meta">${x.s.e} · ${x.s.kind}</div></div>
      <div class="next">${live||i===0?`<span class="lv">${live?"On now":"Next up"}</span>`:""}<b>${fmtSpan(x.s)}</b>Map coming soon</div></div></li>`; }).join("");
  if(c.showAll) html+=TRACKS.filter(t=>!order.some(o=>o.t===t)).map(t=>
    `<li><button class="track-row" onclick="openTrack('${t.id}','series')"><span class="tile">${miniSvg(t)}</span>
      <div><h2>${t.short}</h2><div class="meta">Next ${c.name} race not announced yet</div></div>
      <div class="next">Date<b>TBA</b></div></button></li>`).join("");
  document.getElementById("trackList").innerHTML=html;
  document.getElementById("serNote").textContent=c.note||"";
}
/* screens: home (series + hero), imsa (track list), detail (a track) */
let backTo="series";
/* Tap the top of the screen to scroll back to the top, like Safari. The header bar (it also covers the status-bar strip) scrolls the container it sits in: the Race Day hub scrolls inside #hubView, which the iPhone's own status-bar tap cannot reach (that only moves the page). Buttons keep working. */
let barTap=null;   /* pointer events, not click: iOS sends no click for a tap on a plain element such as a title */
document.addEventListener("pointerdown",e=>{ barTap=e.isPrimary&&e.target.closest&&e.target.closest(".bar")&&!e.target.closest("button,a,input,select,textarea,label,[onclick]")?{x:e.clientX,y:e.clientY,t:Date.now(),bar:e.target.closest(".bar")}:null; },{passive:true});
document.addEventListener("pointerup",e=>{
  const d=barTap; barTap=null; if(!d||Math.hypot(e.clientX-d.x,e.clientY-d.y)>10||Date.now()-d.t>600) return;
  let el=d.bar.parentElement; while(el&&el!==document.body){ const oy=getComputedStyle(el).overflowY; if((oy==="auto"||oy==="scroll")&&el.scrollTop>0) break; el=el.parentElement; }
  const smooth=!matchMedia("(prefers-reduced-motion:reduce)").matches, to=t=>t.scrollTo({top:0,behavior:smooth?"smooth":"auto"});
  if(el&&el!==document.body) to(el); else if(window.scrollY>0) to(window);
},{passive:true});
function showScreen(id){
  if(typeof uTrack==="function"&&id!=="catPage") uTrack("screen",id);
  if(isWide()) return wideGo(id);
  document.querySelectorAll(".screen").forEach(s=>{ s.classList.toggle("on",s.id===id); s.classList.remove("on2"); }); window.scrollTo(0,0); syncMapMode(); syncHomeTabs(id);
}
/* the track page on a wide screen: which view is on the right ("events" is the day's schedule, then "map", "info" and "photo"). left "photo": the Photo list stays beside the map it opened. drag: see wideMove */
function setWideRight(w,left="",drag=false){
  const d=document.getElementById("detail"); if(!d) return; wideOpenHub(); if(!hubMode){ hubDismissed=false; enterHub(); }
  const tab=left||w, was=d.dataset.wr+"|"+(d.dataset.wl||"");
  const put=()=>{ d.dataset.wr=w; if(left) d.dataset.wl=left; else delete d.dataset.wl;
    document.querySelectorAll("#detail .tabs button").forEach(b=>b.classList.toggle("on",(b.dataset.p==="pEvents"&&tab==="events")||(b.dataset.p==="pInfo"&&tab==="info")||(b.dataset.p==="pPhoto"&&tab==="photo")||(b.id==="mapTabBtn"&&tab==="map")));
    document.querySelectorAll("#detail .panel:not(#pMap)").forEach(p=>p.classList.toggle("on",(p.id==="pEvents"&&w==="events")||(p.id==="pInfo"&&w==="info")||(p.id==="pPhoto"&&tab==="photo"))); };
  if(was===w+"|"+left||d.dataset.slot!=="both") put(); else wideMove(put,w===wideBase||was==="map|photo"?-1:1,drag);
  if(was!==w+"|"+left) wideTouched=w!==wideBase;
  if(w==="photo"&&typeof renderPhoto==="function") renderPhoto(); if(w==="info") infoLit();
  if(w==="map") requestAnimationFrame(()=>window.dispatchEvent(new Event("resize")));      /* the map just got its size: refit the track to it */
}
const wideTab=btn=>{ setWideRight(btn.id==="mapTabBtn"?"map":btn.dataset.p==="pInfo"?"info":btn.dataset.p==="pPhoto"?"photo":"events"); wideTouched=true; };
/* the home bar (Series, Podium, Leaders, Account) is shown on those four pages only */
const HOME_TABS=["home","seriesList","play","board","account"];
let lastTab="home";      /* the last home-bar page you were on: pages opened from one of them (Passport, a track) go back there */
let playBack="home";     /* where swiping back from the Podium page goes: Home, or Account when you came from its Podium points tile */
function playFrom(w){ playBack=w; if(typeof ga!=="undefined") ga.podium=true; homeTab("play"); }   /* Pick your podium itself, also where the tab is the garage */
function syncHomeTabs(id){
  if(isWide()) id=wideView()[0]==="detail"&&wideView().length===1?"detail":wideSt.filter(x=>HOME_TABS.includes(x)).pop();
  if(HOME_TABS.includes(id)){ lastTab=id; if(id!=="play") playBack="home"; }
  const nav=document.getElementById("homeTabs"); if(!nav) return; const show=HOME_TABS.includes(id), acc=typeof sbOn==="function"&&sbOn();
  nav.hidden=!show; document.body.classList.toggle("hastabs",show); if(show&&!isWide()) litBar(nav,document.getElementById(id));
  nav.querySelectorAll("button").forEach(b=>{ const t=b.dataset.t; b.hidden=(t==="board"||t==="account")&&!acc; b.classList.toggle("on",t===id); });
  const pb=nav.querySelector('[data-t="play"]'); if(pb) pb.classList.toggle("dot2",!(typeof gaTabOn==="function"&&gaTabOn())&&podiumOpen());
}
/* a quiet dot on the Podium tab while a game is open and you have not finished your picks */
/* Pit Board's glass lens: a pill that glides between the tabs (springy), magnifies the icon under it and shows rainbow edges while it moves.
   Equal-width tabs mean the lens only has to slide; the other styles do not show it (.lens is display:none there). */
function lensSync(nav,instant){
  const on=nav.querySelector("button.on"), l=nav.querySelector(".lens"); if(!on||!l||!nav.offsetWidth) return;
  const x=on.offsetLeft, w=on.offsetWidth; if(l.dataset.x===String(x)&&l.dataset.w===String(w)) return;
  const first=!l.dataset.x; l.dataset.x=x; l.dataset.w=w;
  if(first||instant) l.style.transition="none";
  l.style.setProperty("--lx",x+"px"); l.style.setProperty("--lw",w+"px");
  if(first||instant){ void l.offsetWidth; l.style.transition=""; } else { l.classList.add("moving"); clearTimeout(l._t); l._t=setTimeout(()=>l.classList.remove("moving"),440); }
}
function lensInit(){
  document.querySelectorAll(".tabs").forEach(nav=>{
    if(!nav.querySelector(".lens")) nav.insertAdjacentHTML("afterbegin",'<i class="lens" aria-hidden="true"></i>');
    if(!nav._lo){ const say=()=>nav.querySelectorAll("button").forEach(b=>b.classList.contains("on")?b.setAttribute("aria-current","page"):b.removeAttribute("aria-current")); say(); nav._lo=new MutationObserver(()=>{ say(); lensSync(nav); });   /* say: VoiceOver reads which tab is open */ nav._lo.observe(nav,{attributes:true,subtree:true,attributeFilter:["class","hidden"]}); }
    lensSync(nav,true);
  });
}
lensInit(); window.addEventListener("resize",()=>document.querySelectorAll(".tabs").forEach(n=>lensSync(n,true)));
function podiumOpen(){
  if(typeof ENTRIES==="undefined"||typeof TRACKS==="undefined") return false; const today=localToday();
  try{ return ENTRIES.some(g=>TRACKS.some(x=>x.id===g.t)&&!gameResult(g)&&daysBetween(today,g.d)<=goDays()&&!gameLocked(g)&&g.classes.some(c=>(picksOf(g)[c.h]||[]).length<3)); }catch(e){ return false; }
}
function homeTab(id){ if(id==="home"){ renderHome(); showScreen("home"); } else if(id==="play"){ renderPlay(); showScreen("play"); } else if(id==="board"&&typeof openBoard==="function") openBoard(); else if(id==="account"&&typeof openAccount==="function") openAccount(); else showScreen(id); }
function syncMapMode(){ const d=document.getElementById("detail"), m=document.getElementById("pMap"); document.body.classList.toggle("mapmode",!!(d&&m&&d.classList.contains("on")&&m.classList.contains("on"))); updateWake(); }
let seriesBack="seriesList";   /* where the series page returns to: the Series tab, or Home when opened from a "next up" card */
function openSeries(id){ const on=document.querySelector(".screen.on"); seriesBack=on&&on.id==="home"?"home":"seriesList"; curChamp=champ(id)||CHAMPS[0]; renderSeries(); showScreen("series"); }

/* ---------------- DETAIL ---------------- */
/* Each time a track's data is re-issued with edits baked in (its `rev` goes up), forget this device's
   old saved edits so they can't hide the new layout. Saved spots and added stands are kept. */
function dropStaleEdits(){
  if(cur.rev===undefined) return;
  try{ const k=K.rev+cur.id; if(localStorage.getItem(k)===String(cur.rev)) return;
    localStorage.removeItem(K.layout+cur.id); localStorage.removeItem(K.lots+cur.id); localStorage.removeItem(K.added+cur.id); localStorage.setItem(k,String(cur.rev)); }catch(e){}
}
/* A track's base map, walking grid and elevation live in data/maps/<id>.js (about 90% of its data) and are
   fetched when the track is opened; the service worker keeps them on the phone, so this works with no signal.
   On the phones its spots, parking areas and facts come the same way, from data/spots/<id>.js: tools/bundle_tracks.js takes them out of the start file and marks the track `more`. */
const mapLoads={};
function ensureMap(t){
  if(t.mapReady) return Promise.resolve();
  const was=mapLoads[t.id]; if(was){ if(Date.now()-was.at>20000){ was.at=Date.now(); was.ask(); } return was.p; }   /* tapped again after 20 s: ask again next to the first request, which may never be answered */
  const m=mapLoads[t.id]={at:Date.now(),n:0}, M=TRACK_MAPS, parts=[["maps",t.id]].concat(t.more?[["spots",t.id+"+"]]:[]);
  return m.p=new Promise((ok,no)=>{
    const got=()=>{ if(!t.mapReady){ if(!parts.every(([,k])=>M[k])) return; delete t._tb; parts.forEach(([,k])=>Object.assign(t,M[k])); t.mapReady=true; } parts.forEach(([,k])=>delete M[k]); ok(); };
    m.ask=()=>{ const again=m.n++?"?again="+m.n:"";   /* its own address: the browser would join the same one to the request that hangs */
      parts.filter(([,k])=>!M[k]).forEach(([dir])=>{ const s=document.createElement("script"); s.src="data/"+dir+"/"+t.id+".js"+again;
        s.onload=got; s.onerror=()=>{ delete mapLoads[t.id]; s.remove(); no(); }; document.head.appendChild(s); }); };
    m.ask(); });
}
let openSeq=0;
function openTrack(id,from){
  const t=TRACKS.find(x=>x.id===id), seq=++openSeq; if(!t) return Promise.resolve();
  if(t.mapReady){ openTrackNow(id,from); return Promise.resolve(); }
  const slow=setTimeout(()=>toast("Loading map…"),300), weak=setTimeout(()=>{ if(seq===openSeq) toast("Weak signal. The map is still loading and opens by itself. If nothing happens, tap the track again."); },8000), got=()=>{ clearTimeout(slow); clearTimeout(weak); };
  return ensureMap(t).then(()=>{ got(); if(seq===openSeq) openTrackNow(id,from); },()=>{ got();
    toast(navigator.onLine?"Couldn't load this map. Try again.":"This map isn't saved on your phone yet. Connect once to download it."); });
}
function openTrackNow(id,from,beside){   /* beside: a wide screen loads this hub next to Home (wideHome in js/wide.js); nobody opened the track yet */
  if(isWide()&&!beside&&wideHub===id&&cur&&cur.id===id&&wideSt.length===1){ if(typeof uTrack==="function") uTrack("track",id); wideOpenHub(); wideLoading=true; setWideRight(wideBase); wideLoading=false; checkRaceWeek(); return; }
  if(isWide()&&!wideLoading){ wideLoading="open"; try{ return openTrackNow(id,from,beside); }finally{ wideLoading=false; } }
  cur = TRACKS.find(t=>t.id===id); if(!beside&&typeof uTrack==="function") uTrack("track",id); userPos=null; stopGps(); dropStaleEdits(); syncPois(); backTo=(from==="imsa"?"series":from)||"series"; if(!beside) wideHub="";
  document.querySelectorAll(".dn").forEach(el=>el.textContent=cur.short);
  view=null; limits=null; fitted=null; cancelAnim(); schedDay=schedEv=null; fieldCache=null; parking=false; setMode(null); heading=0; userRot=false; devHeading=null; routePts=null; const _hold=document.getElementById("mapHolder"); if(_hold) _hold.style.transform=""; closeSheet(); setParkingUI(); applyDev(); renderNow(); renderSchedule(); if(editing) toggleEdit(); routeDest=null; renderMap(); renderSpot(); document.getElementById("nearBar").hidden=false; applyView(); renderLegend(); renderFood(); renderEvents(); renderInfo();
  if(!beside){ if(isWide()) wideLoading=false; showScreen("detail"); if(isWide()) wideLoading=true; }
  document.getElementById("mapTabBtn").click();
  window.scrollTo(0,0);
  wx=null; wxToast=null; renderWx(); loadWeather();
  limits=null; view=fitted=clampView(fitView()); applyView(); { const w=document.getElementById("mapWrap"); lastSize=w.clientWidth+"x"+w.clientHeight; }
  hubFullFor=null; stripUser=false; stripPos=null; stripDown=false; hubEditing=false; { const eb=document.getElementById("hubEditBtn"); if(eb){ eb.classList.remove("on"); eb.setAttribute("aria-pressed","false"); } } if(typeof photoClear==="function") photoClear(); hubDismissed=false; hubReturn=false; hubMode=false; document.getElementById("pMap").classList.remove("hub-mode"); enterHub(); { const hv=document.getElementById("hubView"); if(hv) hv.scrollTop=0; } if(isWide()){ wideBase=homeAtTrack(cur)?"map":"events"; setWideRight(wideBase); } if(beside) return; checkRaceWeek();
  /* resume live GPS automatically if it's already been allowed before, same consent-respecting check the
     hub and race-week banner use -- never asks cold, only picks back up for someone who already said yes.
     A web page can't keep watchPosition running once the OS fully closes the tab/PWA (no background
     location API on the web, unlike a native app), so this can't make it survive that -- but it removes
     the need to re-tap Locate Me every time you come back to a track during the same visit. */
  if(navigator.permissions&&navigator.permissions.query){
    navigator.permissions.query({name:"geolocation"}).then(p=>{ if(p.state==="granted") startGps(true); }).catch(()=>{});
  }
}
function goHome(){
  /* The hub is the root of a track: Map/Events/Info step back to it, and only the hub's own back arrow
     leaves for the track list. (Swiping back does the same.) */
  if(isWide()){ wideBack("detail"); return; }
  const sc=document.querySelector(".screen.on"), pn=sc&&sc.id==="detail"&&sc.querySelector(".panel.on");
  if(pn&&typeof photoBack==="function"&&photoBack()) return;
  if(pn&&!(hubMode&&pn.id==="pMap")){ if(pn.id==="pMap") backToHub(); else document.getElementById("hubTabBtn").click(); return; }
  renderHome(); stopGps(); if(backTo==="play") renderPlay(); showScreen(backTo);
}
function tab(btn){
  if(typeof photoClear==="function") photoClear();   /* choosing a tab yourself ends a trip from the Photo list */
  if(btn.dataset.p==="pEvents"&&schedEv) pickEvent(null);   /* the tab always starts at the next weekend */
  if(isWide()){ wideTab(btn); return; }
  document.querySelectorAll(".tabs button").forEach(b=>b.classList.toggle("on",b===btn));
  document.querySelectorAll(".panel").forEach(p=>p.classList.toggle("on",p.id===btn.dataset.p));
  window.scrollTo(0,0); syncMapMode();
  if(btn.dataset.p==="pPhoto"&&typeof renderPhoto==="function") renderPhoto(); if(btn.dataset.p==="pInfo") infoLit();
}
/* Hub and Map share one panel (pMap) but are two tabs: Hub forces the hub view on (even outside its
   usual geo/date window -- it just shows whatever's accurate, same as the old dev-only preview button),
   Map forces it off, so the two tabs behave like a normal mutually-exclusive pair. */
function tabHub(btn){ tab(btn); hubDismissed=false; enterHub(); }
function tabMap(btn){ tab(btn); if(hubMode) leaveHub(); }

/* map */
const TIER = {gate:1,stand:1,med:1,cross:1,screen:1,view:1,food:2,rest:2,merch:2,info:2,park:3,camp:3};
const ICON = {
  food:'<path d="M-8,-1 h16 M-7,-1 a7,7 0 0 1 14,0 M-9,3 h18 M-6,3 v3 h12 v-3" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  stand:'<path d="M-6,4 L-6,-2 L0,-6 L6,-2 L6,4 Z M-3,4 v-4 M3,4 v-4" stroke="#fff" stroke-width="1.8" fill="none"/>',
  gate:'<path d="M-5,5 v-9 h10 v9 M0,5 v-9" stroke="#fff" stroke-width="2" fill="none"/>',
  park:'<text y="4.5" text-anchor="middle" font-size="12" fill="#fff">P</text>',
  rest:'<g fill="#fff"><circle cx="-4" cy="-6" r="1.7"/><path d="M-5.6,-3.6 h3.2 v5 h-0.9 v5.2 h-1.4 v-5.2 h-0.9 z"/><circle cx="4" cy="-6" r="1.7"/><path d="M2.6,-3.6 h2.8 l1.7,5.4 h-1.4 l0.2,4.8 h-3.8 l0.2,-4.8 h-1.4 z"/><path d="M0,-6 v12" stroke="#fff" stroke-width=".7" opacity=".7"/></g>',
  camp:'<path d="M-6,5 L0,-6 L6,5 Z" stroke="#fff" stroke-width="2" fill="none"/>',
  med:'<path d="M0,-5 v10 M-5,0 h10" stroke="#fff" stroke-width="2.5"/>',
  merch:'<path d="M-3,-6 L-8,-3.4 L-6.4,0 L-4,-1 V6 H4 V-1 L6.4,0 L8,-3.4 L3,-6 Q0,-3.6 -3,-6 Z" stroke="#fff" stroke-width="1.7" fill="none" stroke-linejoin="round"/>',
  info:'<text y="4.5" text-anchor="middle" font-size="12" font-weight="700" fill="#fff">i</text>',
  screen:'<rect x="-6.5" y="-5.5" width="13" height="9.5" rx="1.6" fill="none" stroke="#fff" stroke-width="1.8"/><path d="M-3.5,6.8 h7 M0,4 v2.8" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/>',
  cross:'<path d="M-7,4 h14 M-5,4 v-5 M5,4 v-5 M-5,-1 a5,5 0 0 1 10,0" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/>',
  tunnel:'<path d="M-8,5 h16 M-6,5 v-4 a6,6 0 0 1 12,0 v4" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/><path d="M0,5 v-3" stroke="#fff" stroke-width="1.6" stroke-dasharray="1.5 1.5"/>',
  view:'<path d="M-7.5,0 C-4.5,-5.5 4.5,-5.5 7.5,0 C4.5,5.5 -4.5,5.5 -7.5,0 Z" fill="none" stroke="#fff" stroke-width="1.7" stroke-linejoin="round"/><circle r="2.3" fill="#fff"/>'
};
const SHOWER_ICON='<path d="M-4.5,-1 a4.5,4.5 0 0 1 9,0 z" fill="#fff"/><path d="M-3,2 v2.2 M0,2 v3 M3,2 v2.2" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/>';
function poiEl(p,i){
  if(p.del) return "";
  const c = (p.k==='park'&&p.c)?p.c:KINDS[p.k].c;
  /* a restroom with showers is one elongated badge showing both icons */
  const pill = p.k==='rest'&&hasShower(p);
  const body = pill
    ? `<circle r="17" fill="transparent"/><rect class="pillbg" x="-17" y="-9" width="34" height="18" rx="9" fill="${c}" stroke="#fff" stroke-width="1.8"/><g transform="translate(-8,0) scale(.62)">${ICON.rest}</g><g transform="translate(8.5,0) scale(.95)">${SHOWER_ICON}</g>`
    : `<circle r="17" fill="transparent"/>${document.documentElement.getAttribute("data-style")==="race"?`<rect class="sqbg" x="-9.5" y="-9.5" width="19" height="19" rx="5.5" fill="${c}" stroke="#fff" stroke-width="1.8"/>`:`<circle r="9" fill="${c}" stroke="#fff" stroke-width="1.8"/>`}<g transform="scale(.7)">${p.k==='cross'&&/tunnel/i.test(p.n)?ICON.tunnel:ICON[p.k]}</g>`;
  return `<g class="poi" role="button" aria-label="${esc(p.n)}${p.n.toLowerCase().includes(KINDS[p.k].label.toLowerCase())?"":", "+esc(KINDS[p.k].label)}" data-k="${p.k}" data-i="${i}" data-tier="${TIER[p.k]||3}" data-x="${p.x}" data-y="${p.y}" data-sh="${pill?1:0}" transform="translate(${p.x},${p.y})" style="display:${poiShown(p)?'':'none'}">
    <g class="sc">${body}
    <text class="plabel" y="20" text-anchor="middle" font-size="10" font-weight="500" fill="var(--ink)" stroke="var(--paper)" stroke-width="2.5" paint-order="stroke">${p.n}</text><circle class="halo" r="14" fill="none" stroke="var(--accent)" stroke-width="3"/><g class="cnt" transform="translate(11,-11)"><circle r="6.2" fill="var(--ink)" stroke="#fff" stroke-width="1.3"/><text y="3" text-anchor="middle" font-size="8.2" font-weight="700" fill="var(--paper)"></text></g></g></g>`;
}
/* a restroom has showers if it says so (p.shower), else if its whole track does (track.showers) */
/* a restroom with showers stays visible when the Showers layer is on, even if Restrooms is off */
function poiShown(p){ return p.k==='park'?parking:(layers.has(p.k)||(p.k==='rest'&&layers.has('shower')&&hasShower(p))); }
function hasShower(p){ return p.shower!==undefined?!!p.shower:!!cur.showers; }
function showersAvailable(){ const ov=layoutOverrides(); return cur.pois.some(p=>{ const q=applyOv(p,ov[pid(p)]); return q.k==="rest"&&!q.del&&hasShower(q); }); }
function syncShowerRow(){ document.getElementById("peShowerRow").hidden=document.getElementById("peKind").value!=="rest"; }
/* shower badge on restrooms with showers; only visible while the Showers layer is on (see css .show-shwr) */
function userStands(){ try{ return JSON.parse(localStorage.getItem(K.stands+cur.id)||"[]"); }catch(e){ return []; } }
/* Neighbouring map shapes of the same kind are written as ONE path (Dec 1 2026): a circuit's base map has 3,000 to 30,000 separate paths and the browser repaints every one of them on each frame of a zoom, which is what made zooming stutter (Daytona's button zoom 36 -> 55 fps and wheel zoom 36 -> 60 fps at 4x slower CPU, no frame over 50 ms; same look). Only runs of the same kind that sit next to each other are merged, so the stacking order never changes, and kinds drawn with their own opacity or an even-odd fill (water with islands) stay separate because merging would change how overlaps look. */
const MAP_NOMERGE_POLY=new Set(["water","grass","sports_centre","grandstand","bleachers","raceway_area"]), MAP_NOMERGE_LINE=new Set(["tunnel","path","raceway","bridge-e"]);
function mapRuns(list,cls,skip){
  let out="", run=null; const flush=()=>{ if(run) out+=`<path class="${run.c}" d="${run.d}"/>`; run=null; };
  for(const it of list){ const c=cls(it); if(skip(c)){ flush(); out+=`<path class="${c}" d="${it.d}"/>`; continue; } if(run&&run.c===c) run.d+=" "+it.d; else { flush(); run={c,d:it.d}; } }
  flush(); return out;
}
function baseSvg(t){
  if(!t.base) return "";
  const b=t.base; let s="";
  s+=mapRuns(b.polys,p=>"b-"+p.k,c=>MAP_NOMERGE_POLY.has(c.slice(2)));
  const edge=["primary","residential","service","bridge","track"];
  s+=`<g${t.lightTracks?' class="lt"':""}>`+mapRuns(b.lines.filter(l=>edge.includes(l.k)),l=>`l-${l.k}-e`,c=>MAP_NOMERGE_LINE.has(c.slice(2)));
  s+=mapRuns(b.lines,l=>"l-"+l.k,c=>MAP_NOMERGE_LINE.has(c.slice(2)))+`</g>`;      /* lightTracks (a track's own flag): the forest tracks on the Nordschleife map are a faint tint so the circuit stands out */
  s+=b.labels.map(([x,y,n,a])=>`<text class="rl" transform="translate(${x},${y}) rotate(${a})" text-anchor="middle" dy="-4">${n}</text>`).join("");
  return s;
}
function renderMap(){ limits=null; lastTwf=1; lastRzf=1; lastLf=null; document.getElementById("mapWrap").classList.toggle("show-shwr",layers.has("shower"));
  const t = cur, us = userStands();
  const ov=layoutOverrides();
  const all = t.pois.map(p=>applyOv(p,ov[pid(p)])).concat(us.map(s=>({k:"food",n:s.n,x:s.x,y:s.y})));
  document.getElementById("mapHolder").innerHTML = `
  <svg viewBox="${t.vb.join(" ")}" id="mapSvg"${t.lw?` style="--lw:${t.lw}"`:""} role="group" aria-label="Venue map of ${t.short}">
    <defs><pattern id="grass" width="26" height="26" patternUnits="userSpaceOnUse"><rect width="26" height="26" fill="var(--grass)"/><circle cx="6" cy="6" r="1" fill="var(--grass-2)" opacity=".35"/><circle cx="19" cy="17" r="1" fill="var(--grass-2)" opacity=".35"/></pattern></defs>
    <clipPath id="mapClip"><rect x="${t.vb[0]}" y="${t.vb[1]}" width="${t.vb[2]}" height="${t.vb[3]}"/></clipPath>
    <rect x="${t.vb[0]}" y="${t.vb[1]}" width="${t.vb[2]}" height="${t.vb[3]}" fill="url(#grass)"/>
    <g clip-path="url(#mapClip)" aria-hidden="true">${baseSvg(t)}</g>
    ${t.pit?`<path class="twx" data-w="${(6.4*(t.tw||7)/7).toFixed(2)}" d="${t.pit}" fill="none" stroke="var(--track-edge)" stroke-width="${(6.4*(t.tw||7)/7).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" opacity=".85"/><path class="twx" data-w="${(4*(t.tw||7)/7).toFixed(2)}" d="${t.pit}" fill="none" stroke="var(--pit)" stroke-width="${(4*(t.tw||7)/7).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"/>`:""}
    <path class="twx" data-w="${((t.tw||7)*9/7).toFixed(2)}" d="${t.path}" fill="none" stroke="var(--track-edge)" stroke-width="${((t.tw||7)*9/7).toFixed(2)}" stroke-linejoin="round"/>
    <path class="twx" data-w="${t.tw||7}" id="trackPath" d="${t.path}" fill="none" stroke="var(--track)" stroke-width="${t.tw||7}" stroke-linejoin="round"/>
    ${t.sfArrow?`<g class="sfa" transform="translate(${t.sfArrow[0]},${t.sfArrow[1]}) rotate(${t.sfArrow[2]}) scale(${((t.tw||7)/7).toFixed(3)})"><g class="sc noturn"><path d="M-9,0 H6 M1,-5 L6,0 L1,5" fill="none" stroke="#16181B" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round" opacity=".55"/><path d="M-9,0 H6 M1,-5 L6,0 L1,5" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></g></g>`:""}
    <g class="sf" transform="translate(${t.sf[0]},${t.sf[1]}) rotate(${t.sfArrow?t.sfArrow[2]:0}) scale(${((t.tw||7)/7).toFixed(3)})"><rect x="-2.4" y="-5.5" width="4.8" height="11" fill="#fff"/><rect x="-2.4" y="-5.5" width="2.4" height="2.75" fill="#16181B"/><rect x="0" y="-2.75" width="2.4" height="2.75" fill="#16181B"/><rect x="-2.4" y="0" width="2.4" height="2.75" fill="#16181B"/><rect x="0" y="2.75" width="2.4" height="2.75" fill="#16181B"/></g>
    ${(t.labels||[]).map(([x,y,l,s])=>`<g class="cl${s==="lm"?" lm":""}" transform="translate(${x},${y})"><g class="sc"><text text-anchor="middle" font-size="12" font-weight="600" fill="var(--ink)" stroke="var(--paper)" stroke-width="3" paint-order="stroke">${l}</text></g></g>`).join("")}
    <g id="lotLayer" aria-hidden="true" style="display:${parking?'':'none'}">${lotLayerSvg(t)}</g>
    <g id="routeLayer"></g>
    <g id="spotLayer"></g>
    ${all.map(poiEl).join("")}
    <g id="you" style="display:none"><g class="sc"><circle class="you" r="12" fill="var(--gate)"/><circle r="7" fill="var(--gate)" stroke="#fff" stroke-width="2.5"/><text y="-14" text-anchor="middle" font-size="11" font-weight="600" fill="var(--ink)" stroke="var(--paper)" stroke-width="3" paint-order="stroke">You</text></g></g>
  </svg>`;
  if(mode) refreshMode(false);
  if(typeof spMarkMap==="function") spMarkMap();
  mapLight();
}
/* the "Show on map" sheet: grouped, and only the kinds this track actually has badges for (a kind you are editing
   in, or one that is currently on, always stays so it can be switched off) */
const LAYER_GROUPS=[["Getting around",["gate","cross","info"]],["Watching",["stand","screen","view"]],["Facilities",["food","rest","shower","med","merch"]],["Staying",["camp"]]];
function renderLegend(){
  const have=new Set((cur.pois||[]).filter(p=>!p.del).map(p=>p.k)); if(showersAvailable()) have.add("shower");
  const chip=k=>`<button class="chip ${layers.has(k)?'on':''}" aria-pressed="${layers.has(k)}" style="--c:${KINDS[k].c}" onclick="toggleLayer('${k}',this)"><i></i>${KINDS[k].label}</button>`;
  document.getElementById("layerList").innerHTML=LAYER_GROUPS.map(([h,ks])=>{ const on=ks.filter(k=>have.has(k)); return on.length?`<h4 class="lgrp">${h}</h4><div class="layers">${on.map(chip).join("")}</div>`:""; }).join("");
}
function toggleLayer(k,btn){
  layers.has(k)?layers.delete(k):layers.add(k); btn.setAttribute("aria-pressed",btn.classList.toggle("on"));
  document.getElementById("mapWrap").classList.toggle("show-shwr",layers.has("shower"));
  if(k==="shower"||k==="rest") document.querySelectorAll('.poi[data-k="rest"]').forEach(el=>el.style.display=(layers.has("rest")||(layers.has("shower")&&el.dataset.sh==="1"))?"":"none");
  document.querySelectorAll(`.poi[data-k="${k}"]`).forEach(el=>el.style.display=layers.has(k)?"":"none"); applyView();
}

/* GPS */
function geoToXY(lat,lng){ const g=cur.geo,v=cur.vb; return {x:v[0]+(lng-g.w)/(g.e-g.w)*v[2], y:v[1]+(g.n-lat)/(g.n-g.s)*v[3]}; }
function xyToGeo(x,y){ const g=cur.geo,v=cur.vb; return {lat:g.n-(y-v[1])/v[3]*(g.n-g.s), lng:g.w+(x-v[0])/v[2]*(g.e-g.w)}; }
function inMap(x,y){ const v=cur.vb; return x>=v[0]&&x<=v[0]+v[2]&&y>=v[1]&&y<=v[1]+v[3]; }
function placeYou(x,y,label){
  const you = document.getElementById("you");
  const inside = inMap(x,y);
  you.style.display = inside?"":"none";
  if(inside) you.setAttribute("transform",`translate(${x},${y})`);
  const near = nearestPoiTo(x,y);
  document.getElementById("gpsTitle").textContent = inside ? (label||"You're on site") : "You're not at the track";
  document.getElementById("gpsText").textContent = inside && near ? `Closest: ${near.n} (${near.k==='food'?'food':KINDS[near.k].label.toLowerCase()}), about ${distLabel(near.m)} away` : (inside?"":"Come back when you arrive.");
}
function nearestPoiTo(x,y){
  const ov=layoutOverrides(); let best=null; cur.pois.map(p=>applyOv(p,ov[pid(p)])).forEach(p=>{ if(p.del||!layers.has(p.k)) return; const d=Math.hypot(p.x-x,p.y-y); if(!best||d<best.d) best={...p,d}; });
  if(!best) return null; const mPerUnit = (cur.geo.n-cur.geo.s)*111000/cur.vb[3]; return {...best, m:Math.round(best.d*mPerUnit/10)*10};
}
function startGps(quiet){   /* quiet: keep the current sheet open (used by the Restrooms / Camping sheets) */
  if(watchId!==null){ stopGps(); return; }
  if(!navigator.geolocation){ document.getElementById("gpsText").textContent="This browser has no location support."; return; }
  document.getElementById("gpsBtn").classList.add("on"); document.getElementById("gpsText").textContent="Finding you…"; if(!quiet) showSheet("shGps");
  watchId = navigator.geolocation.watchPosition(pos=>{
    const {latitude:lat,longitude:lng,accuracy}=pos.coords; const {x,y}=geoToXY(lat,lng);
    const km = haversine(lat,lng,(cur.geo.n+cur.geo.s)/2,(cur.geo.w+cur.geo.e)/2);
    placeYou(x,y,`You're on site (±${accLabel(accuracy)})`);
    if(!inMap(x,y)) document.getElementById("gpsText").textContent=`You're about ${distKmLabel(km)} from ${cur.short}.`;
  }, err=>{
    const t=document.getElementById("gpsText");
    /* Only "blocked" ends GPS. A slow or missing fix (indoors, under cover, first seconds after opening) just keeps
       looking -- the watch stays on -- and says so in the Locate sheet instead of popping a toast over the map. A
       manual tap on Locate (not quiet) still stops and says so, as before. */
    if(err.code===1){ t.textContent="Location is off. Allow it in your phone's settings for this app."; if(quiet) toast(t.textContent); stopGps(); if(mode) refreshMode(false); return; }
    if(quiet){ t.textContent="Still looking for your location…"; return; }
    t.textContent="Couldn't get a fix. Try again outdoors."; stopGps(); if(mode) refreshMode(false); }, {enableHighAccuracy:true,maximumAge:5000,timeout:15000});
}
function stopGps(){ if(watchId!==null){ navigator.geolocation.clearWatch(watchId); watchId=null; } const b=document.getElementById("gpsBtn"); if(b) b.classList.remove("on"); }
function haversine(a1,o1,a2,o2){ const R=6371,r=Math.PI/180,dA=(a2-a1)*r,dO=(o2-o1)*r,h=Math.sin(dA/2)**2+Math.cos(a1*r)*Math.cos(a2*r)*Math.sin(dO/2)**2; return 2*R*Math.asin(Math.sqrt(h)); }

/* food */
function renderFood(){
  const ov = layoutOverrides(), built = cur.pois.map(p=>applyOv(p,ov[pid(p)])).filter(p=>p.k==="food"&&!p.del), us = userStands();
  const rows = built.map(p=>`<div class="item" style="--c:var(--food)"><span class="dot"></span><div><h4>${p.n}</h4><p>${p.d}</p><span class="tag">${p.h||""}</span></div><div class="side">${p.p||""}</div></div>`)
    .concat(us.map((s,i)=>`<div class="item user" style="--c:var(--food)"><span class="dot"></span><div><h4>${esc(s.n)}</h4><p>${esc(s.w)}</p><span class="tag">Added by you · ${esc(s.where)}</span></div><div class="side">${s.p}<br><button class="btn quiet" style="font-size:14px;padding:4px 8px;margin-top:6px" onclick="removeStand(${i})">Remove</button></div></div>`));
  document.getElementById("foodList").innerHTML = rows.join("") || `<div class="empty">No stands listed yet. Add the first one below.</div>`;
}
function esc(s){ return String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c])); }
function addStand(){
  const n=document.getElementById("fName").value.trim(), w=document.getElementById("fWhat").value.trim(), where=document.getElementById("fWhere").value.trim(), p=document.getElementById("fPrice").value;
  if(!n){ toast("Give the stand a name first."); return; }
  const pos = userPos && userPos.inside ? userPos : {x:cur.sf[0]+Math.round(Math.random()*80-40), y:cur.sf[1]+Math.round(Math.random()*80-40)};
  const list = userStands(); list.push({n,w,where:where||"Location not set",p,x:pos.x,y:pos.y});
  try{ localStorage.setItem(K.stands+cur.id, JSON.stringify(list)); }catch(e){}
  ["fName","fWhat","fWhere"].forEach(id=>document.getElementById(id).value="");
  renderFood(); renderMap(); renderSpot(); toast("Stand added. Others at the track would see it too.");
}
function removeStand(i){ const list=userStands(); list.splice(i,1); try{ localStorage.setItem(K.stands+cur.id, JSON.stringify(list)); }catch(e){} renderFood(); renderMap(); }
/* stays long enough to read: 2.2 s for a short note, more for a sentence (about 60 ms a character, up to 10 s); a long one can be tapped away; a new one replaces the old timer */
/* every shared text. The iPhone app (1.2 and later) opens the share sheet itself, because only it can put our icon there (ios/App/App/ShareTextPlugin.swift).
   The link goes apart from the words: Messages then shows a card with our icon (the page's og:image) */
function shareText(title,text,url="https://tracksidepass.com/"){
  const c=window.Capacitor, P=c&&c.isNativePlatform&&c.isNativePlatform()&&(!c.isPluginAvailable||c.isPluginAvailable("ShareText"))&&c.Plugins&&c.Plugins.ShareText;
  if(P){ P.share({title,text,url}).catch(()=>{}); return; }
  if(navigator.share) navigator.share({title,text,url}).catch(()=>{});
  else if(navigator.clipboard) navigator.clipboard.writeText(text+"\n"+url).then(()=>toast("Copied. Paste it into a message.")).catch(()=>{});
  else toast("Sharing is not available here");
}
/* a request on a weak signal can hang for minutes without failing: after ms it counts as failed, so a screen never waits for ever */
const late=(p,ms=15000)=>{ let t; return Promise.race([p,new Promise((_,no)=>{ t=setTimeout(()=>no(new Error("no answer")),ms); })]).finally(()=>clearTimeout(t)); };
/* a saved time: the clock alone today, with its day when older */
const clockDay=ms=>{ const d=new Date(ms), t=d.toLocaleTimeString([],{hour:"numeric",minute:"2-digit"}).replace(" ","\u202f"); return d.toDateString()===new Date().toDateString()?t:d.toLocaleDateString([],{weekday:"short",month:"short",day:"numeric"})+", "+t; };
function toast(msg,ms){ const t=document.getElementById("toast"); msg=String(msg); t.textContent=msg; t.classList.add("show");
  const long=msg.length>50; t.style.pointerEvents=long?"auto":""; t.onclick=long?()=>{ clearTimeout(window._toastT); t.classList.remove("show"); t.style.pointerEvents=""; }:null;
  clearTimeout(window._toastT); window._toastT=setTimeout(()=>{ t.classList.remove("show"); t.style.pointerEvents=""; },ms||Math.min(10000,Math.max(2200,1800+msg.length*60))); }

/* events */
/* cars and drivers to watch for the weekend a track is on (data/watch.js, refreshed after the last race before each event) */
/* one entry per series for the weekend on now. An entry with a later "from" (a mid-weekend update, e.g. after qualifying) replaces the earlier one once that day arrives. */
function watchNow(){
  const fo=focusAt(cur); if(!fo||typeof WATCH==="undefined"||daysBetween(localToday(),fo.d)>goDays()) return [];   /* shown from two weeks before the weekend until it is over */
  const today=localToday(), best={};
  WATCH.forEach(x=>{ if(x.t!==cur.id||x.d<fo.d||x.d>fo.end||(x.from&&x.from>today)) return; const k=x.s||x.groups[0].h; if(!best[k]||(x.from||"")>=(best[k].from||"")) best[k]=x; });   /* an entry with no "from" is the weekend's first preview: any entry with a "from" (e.g. the Monday refresh after the last race) replaces it, and among equals the later one in the array wins */
  return Object.values(best);
}
function watchSeriesName(x){ const sr=SERIES.find(r=>r.id===x.s); return sr?sr.name:""; }
/* one result class, as the finishing order (as many places as the source gave, or a cap for the compact hub
   card) when there is one, else the older winner/gap/podium shape. Shared by the Info tab and the hub so
   the two never drift out of sync. */
/* the results the hub card shows the top 5 of; a tap opens the whole classification (fullRes is rebuilt on every hub draw) */
let fullRes=[];
function openFullRes(i,extra,noHeadlines){
  const res=fullRes[i]; if(!res) return;
  document.getElementById("infoBody").innerHTML=`<div class="mkick">Final results</div><h3 id="infoTitle">${esc(res.event)}</h3>${extra||""}${!noHeadlines&&headlinesList(res).length?`<div class="wgroup"><h4>Headlines</h4>${headlinesInner(res)}</div>`:""}${res.groups.map(g=>resultGroupHtml(g)).join("")}${sourcesLink(res.note)}<div class="rcpBtns"><button class="btn quiet" onclick="closeInfo()">Close</button></div>`;
  openInfo();
}
function resultGroupHtml(g,cap){
  if(g.order&&g.order.length){ const list=cap?g.order.slice(0,cap):g.order;
    return `<div class="wgroup"><h4>${esc(g.h)}</h4>${list.map(line=>`<div class="witem sub"><span>${esc(line)}</span></div>`).join("")}</div>`; }
  return `<div class="wgroup"><h4>${esc(g.h)}</h4><div class="witem"><b>${esc(g.winner)}</b>${g.gap?`<span>${esc(g.gap)}</span>`:""}</div>${(g.podium||[]).map(p=>`<div class="witem sub"><span>${esc(p)}</span></div>`).join("")}</div>`;
}
/* championship standings (data/standings.js), one entry per series. Card in the Race Day hub follows the
   same series as What to watch and shows only the leader of each class; the sheet shows every row. */
function standingsFor(sid){ return typeof STANDINGS!=="undefined"?STANDINGS.find(s=>s.s===sid):null; }
function standingsRowHtml(r){ return `<div class="witem"><b>${r.pos}. ${esc(r.who)}</b>${r.pts?`<span>${r.pts} pts</span>`:(r.gap?`<span>${esc(r.gap)}</span>`:"")}</div>`; }
/* Classic: the leader large, then everyone else in one list */
function standingsLit(std,i){
  const who=w=>{ const m=/^(.*?)\s*\((.*)\)$/.exec(w); return `<b>${esc(m?m[1]:w)}</b>${m?`<small>${esc(m[2])}</small>`:""}`; }, k=std.classes[i]||std.classes[0], [f,...rest]=k.rows, behind=x=>typeof f.pts==="number"&&typeof x.pts==="number"?+(f.pts-x.pts).toFixed(1):0;
  return `${std.classes.length>1?`<div class="gmTabs">${std.classes.map((c,j)=>`<button class="gmTab${c===k?" on":""}" onclick="openStandings('${std.s}',${j})">${esc(c.h)}</button>`).join("")}</div>`:""}
    <div class="stLead"><span>${/season is complete/i.test(std.asOf)?"Champion":"Leader"}${who(f.who)}</span><i>${esc(String(f.pts||""))}</i></div>
    ${rest.length?`<div class="litBox">${rest.map(x=>`<div class="litRow"><b class="stPos">${x.pos}</b><span>${who(x.who)}</span><i>${esc(String(x.pts||x.gap||""))}${behind(x)>0?`<small>${behind(x)} behind</small>`:""}</i></div>`).join("")}</div>`:""}`;
}
function openStandings(sid,cls=0){
  const std=standingsFor(sid); if(!std) return;
  document.getElementById("stName").textContent=watchSeriesName({s:sid})+" standings";
  document.getElementById("stAsOf").textContent=isClassic()?std.asOf.replace(/\d{4}-\d\d-\d\d/g,d=>new Date(d+"T12:00:00").toLocaleDateString("en-US",{month:"short",day:"numeric"})):std.asOf;
  document.getElementById("stBody").innerHTML=(isClassic()?standingsLit(std,cls):std.classes.map(c=>`<div class="wgroup"><h4>${esc(c.h)}</h4>${c.rows.map(standingsRowHtml).join("")}</div>`).join(""))+(std.note?`<p class="wnote">${esc(std.note)}</p>`:"");
  cmpA=sid; { const b=document.getElementById("stCmp"); if(b) b.hidden=!(isWide()&&typeof STANDINGS!=="undefined"&&STANDINGS.length>1); }
  showSheet("shStandings",champOf(sid));
}
/* Compare standings (wide screens only, Dec 1 2026): two series' tables side by side in the right pane, each with its own picker. Opens from the standings sheet; the first series is the one you were reading. */
let cmpA=null, cmpB=null;
function cmpCol(sid,slot){
  const opts=STANDINGS.map(x=>`<option value="${esc(x.s)}"${x.s===sid?" selected":""}>${esc(watchSeriesName({s:x.s})||x.s)}</option>`).join(""), std=standingsFor(sid);
  return `<div class="cmpCol"><select class="cmpSel" aria-label="Series ${slot+1}" onchange="cmpPick(${slot},this.value)">${opts}</select><small class="cmpAsOf">${std?esc(std.asOf):""}</small>`
    +(std?std.classes.map(c=>`<div class="wgroup"><h4>${esc(c.h)}</h4>${c.rows.slice(0,8).map(r=>`<div class="cmpRow"><span class="cmpPos">${r.pos}</span><span class="cmpWho">${esc(r.who)}</span><span class="cmpPts">${r.pts?esc(String(r.pts)):(r.gap?esc(r.gap):"")}</span></div>`).join("")}</div>`).join(""):"")+"</div>";
}
function openCompare(){
  if(typeof STANDINGS==="undefined"||STANDINGS.length<2) return;
  if(!cmpA||!standingsFor(cmpA)) cmpA=STANDINGS[0].s;
  if(!cmpB||!standingsFor(cmpB)||cmpB===cmpA) cmpB=(STANDINGS.find(x=>x.s!==cmpA)||STANDINGS[0]).s;
  document.getElementById("stName").textContent="Compare standings"; document.getElementById("stAsOf").textContent="Top 8 of each class. Pick any two series.";
  document.getElementById("stCmp").hidden=true;
  document.getElementById("stBody").innerHTML=`<div class="cmpGrid">${cmpCol(cmpA,0)}${cmpCol(cmpB,1)}</div>`;
  showSheet("shStandings");
}
function cmpPick(slot,sid){ if(slot===0) cmpA=sid; else cmpB=sid; if(cmpA===cmpB){ const o=STANDINGS.find(x=>x.s!==sid); if(o){ if(slot===0) cmpB=o.s; else cmpA=o.s; } } openCompare(); }
/* YouTube's "always whatever's live on this channel" embed -- loaded only on tap, into the sheet (not the
   hub body, which gets rebuilt every 30s) so it isn't restarted mid-stream. Stopped on close (see closeSheet). */
/* "Live timing" card: a link-out to the sanctioning body's own timing page (data/series.js `timing`), not an
   embed -- those sites run their own scripts and most refuse to load inside an iframe anyway. In a plain
   browser/installed PWA that means the phone's own browser, same as any other outbound link. Inside the
   Capacitor iOS shell, @capacitor/browser is present and this instead opens a real in-app Safari sheet
   (SFSafariViewController) -- a proper rise-up "Done"-button overlay, not a tab switch -- which is the one
   thing the plain web app can never do on its own. window.Capacitor only exists inside that native shell, so
   this same code runs unchanged for every other visitor and just takes the window.open path. */
function openLiveTiming(url){
  const cap=window.Capacitor;
  if(cap&&cap.isNativePlatform&&cap.isNativePlatform()&&cap.Plugins&&cap.Plugins.Browser){ cap.Plugins.Browser.open({url}); return; }
  window.open(url,"_blank");
}
/* rain radar: actual precipitation right now (RainViewer), not a forecast -- catches a storm the model-based
   rainOutlook() above hasn't recognized yet. Leaflet (map library) and its tiles are loaded only when this
   is opened, never on every page load, and the map is torn down on close (see closeSheet) so it never sits
   around using data in the background; reopening builds it fresh, centered on whichever track is current. */
let radarMap=null, radarLeafletLoading=null;
function loadLeaflet(){
  if(window.L) return Promise.resolve();
  if(radarLeafletLoading) return radarLeafletLoading;
  radarLeafletLoading=new Promise((resolve,reject)=>{
    const css=document.createElement("link"); css.rel="stylesheet"; css.href="https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css"; css.crossOrigin="anonymous"; css.integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=";   /* integrity: the browser refuses a file that was altered */
    document.head.appendChild(css);
    const s=document.createElement("script"); s.src="https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js"; s.crossOrigin="anonymous"; s.integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=";
    s.onload=()=>resolve(); s.onerror=()=>reject(new Error("load failed"));
    document.head.appendChild(s);
  });
  return radarLeafletLoading;
}
function closeRadar(){ if(radarMap){ radarMap.remove(); radarMap=null; } }
async function openRadar(){
  showSheet("shRadar");
  const asOf=document.getElementById("radarAsOf"); asOf.textContent="Loading radar…";
  try{
    await late(loadLeaflet());
    if(sheetState!=="shRadar") return;   /* closed again while the library was loading */
    const r=await late(fetch("https://api.rainviewer.com/public/weather-maps.json",{cache:"no-store"}));
    if(!r.ok) throw new Error("radar "+r.status);
    const j=await r.json(), frames=(j.radar&&j.radar.past)||[];
    if(!frames.length) throw new Error("no frames");
    if(sheetState!=="shRadar") return;
    const latest=frames[frames.length-1];
    const lat=(cur.geo.n+cur.geo.s)/2, lon=(cur.geo.w+cur.geo.e)/2;
    closeRadar();
    radarMap=L.map("radarMap",{zoomControl:true,scrollWheelZoom:false,attributionControl:false}).setView([lat,lon],8);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{subdomains:"abc",maxZoom:12}).addTo(radarMap);
    L.tileLayer(`${j.host}${latest.path}/256/{z}/{x}/{y}/2/1_1.png`,{maxNativeZoom:7,maxZoom:12,opacity:0.75}).addTo(radarMap);
    L.circleMarker([lat,lon],{radius:7,color:"#E39B7B",weight:2,fillColor:"#E39B7B",fillOpacity:0.9}).addTo(radarMap);
    const ago=Math.max(0,Math.round((Date.now()/1000-latest.time)/60));
    asOf.textContent=`Radar from ${ago<1?"just now":ago+" min ago"}.`;
  }catch(e){ if(!window.L) radarLeafletLoading=null;   /* so the next tap asks again */
    if(sheetState==="shRadar") asOf.textContent="Couldn't load the radar right now -- check your connection and try again."; }
}
/* the series you've starred in the Race Day hub, when more than one shares a weekend -- global, not per track */
function favSeries(){ try{ return localStorage.getItem(K.favSeries)||null; }catch(e){ return null; } }
function toggleFavSeries(id){ try{ localStorage.setItem(K.favSeries,favSeries()===id?"":id); }catch(e){} renderHub(); }
let evRows=[];
function renderEvents(){
  const today=localToday(), all=[...cur.events];
  const up=all.filter(e=>!eventDone(cur,e)).sort((a,b)=>a.d.localeCompare(b.d)), done=all.filter(e=>eventDone(cur,e)).sort((a,b)=>b.d.localeCompare(a.d));
  const fo=focusAt(cur), lead=fo&&headlineOf(fo.group), shown=schedFocus(), timed=e=>sessionsOf(cur).some(s=>s.d>=e.d&&s.d<=eventEnd(e));
  if(lead){ const at=up.findIndex(e=>fo.group.includes(e)), i=up.indexOf(lead); if(at>=0&&i>at){ up.splice(i,1); up.splice(at,0,lead); } }
  evRows=up;
  const row=(e,tag,isDone,idx)=>{ const d=new Date(e.d+"T12:00:00"), go=!isDone&&isGoing(cur,e), live=tag==="Happening now", open=!isDone&&shown.group.includes(e);
    return `<div class="item ev${tag?" nextup":""}${live?" live":""}${go?" going":""}"${isDone?` style="opacity:.45"`:` onclick="pickEventRow(${idx})"`}><div class="date">${d.toLocaleDateString(undefined,{month:"short"})}<b>${d.getDate()}</b>${d.getFullYear()}</div>
      <div><h4${isDone?"":` role="button" tabindex="0" aria-pressed="${open}" aria-label="Show the schedule of ${esc(e.e)}" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();this.click()}"`}>${esc(e.e)}</h4><p class="series">${esc(String(e.s).replace(/[,;]?\s*[—-]?\s*\d+-day weekend/i,""))}${e.t>1?` — ${e.t}-day weekend`:""}${isDone?" — done":""}</p>${!isDone&&!open&&timed(e)?`<p class="series"><b>Session times ›</b></p>`:""}
      ${tag||go?`<p class="tags">${tag?`<span class="tag">${tag}</span>`:""}${go?`<span class="tag go">You're going</span>`:""}</p>`:""}</div>
      ${isDone?"":`<button class="gobtn${go?" on":""}" aria-pressed="${go}" aria-label="${go?"Remove from my races":"I'm going"}: ${esc(e.e)}" onclick="event.stopPropagation();toggleGoingRow(${idx})"><svg viewBox="0 0 24 24"><path d="M4 8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4z"/><path d="M14 6v12" stroke-dasharray="2 2.4"/></svg></button>`}</div>`; };
  document.getElementById("eventList").innerHTML = up.map((e,i)=>row(e, fo&&fo.group.includes(e)?(fo.d<=today?"Happening now":"Next up"):"", false, i)).join("")
    + (done.length?`<h4 class="past-h">Finished</h4>`+done.map(e=>row(e,"",true,-1)).join(""):"");
}
function toggleGoingRow(i){ const e=evRows[i]; if(!e) return; const on=!isGoing(cur,e); setGoing(cur,e,on); renderEvents(); renderHero(); toast(on?"You're going to this one":"Removed from your races"); }

/* info */
/* every track's Info tab always shows the same six rows, in the same order, so venues compare cleanly.
   Signature section still comes from facts (several older spellings are accepted); Best views is built from
   any "view"-kind badges on the map (add one with the badge tool and it shows up here on its own); Lap record
   is its own field on the track (cur.lapRecord), because it is specific to the exact layout that file draws —
   a venue with more than one layout (an oval vs. its road course) gets a separate track id with its own record. */
function bestViewPois(){ const ov=layoutOverrides(); return cur.pois.map(p=>applyOv(p,ov[pid(p)])).filter(p=>p.k==="view"&&!p.del); }
/* lapRecord can also be a list, one per major series ({series, time, who, car, year, note}), for a venue
   several championships share -- each one's record stands on its own, they aren't comparable. The list shows
   only series, time and driver (year/car/note stay in the data as the source record). */
function lapRecordHtml(){
  const r = cur.lapRecord; if(!r) return `<dd class="tbd">Not added yet</dd>`;
  if(typeof r === "string") return `<dd>${esc(r)}</dd>`;
  if(Array.isArray(r)) return `<dd class="lrs">${r.map(x=>`<div class="lr"><span class="lr-s">${esc(x.series)}</span>${esc(x.time)}<span class="lr-who">${esc(x.who||"")}</span></div>`).join("")}</dd>`;
  return `<dd>${esc(r.time)}<span class="lr-who">${esc([r.who,r.car,r.year].filter(Boolean).join(" · "))}${r.note?` — ${esc(r.note)}`:""}</span></dd>`;
}
/* Classic: the circuit's page, left-aligned, with the track drawn at the top. The colour is painted when the page is opened (infoLit). */
function infoLit(){ litPage(document.getElementById("pInfo"),null,trackSeries(cur),{lines:[litFit(cur,150,76,196,180)],from:150,to:380,w:4.6}); }
function infoHtml(rows,rest){
  const r=cur.lapRecord, R=Array.isArray(r)?r:r?[typeof r==="string"?{time:r}:r]:[], ov=layoutOverrides(), V=cur.pois.map((p,i)=>[applyOv(p,ov[pid(p)]),i]).filter(([p])=>p.k==="view"&&!p.del);
  const view=([p,i])=>`<button class="litRow" onclick="infoShow(${i})"><svg class="inEye" viewBox="0 0 24 24" aria-hidden="true"><path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="2.800"/></svg><span>${esc(p.n)}</span>${LIT_CHEV}</button>`;
  return `<div class="litHero" style="${litTop(278)}"><p>${esc(cur.blurb||"")}</p></div>
  <div class="inFacts">${rows.filter(x=>x[1]).map(([k,v])=>`<div><span>${k==="Signature section"?"Known for":k==="Location"?"Where":k}</span><b>${esc(String(v))}</b></div>`).join("")}</div>
  ${R.length?`<h4>Lap record${R.length>1?"s":""}</h4><div class="litBox">${R.map(x=>`<div class="inLap"><b>${esc(x.series||"")}</b><i>${esc(x.time)}</i><small>${esc([x.who,x.car,x.year].filter(Boolean).join(", "))}</small></div>`).join("")}</div>`:""}
  ${V.length?`<h4>Best views</h4><p class="inSub">Tap one to see it on the map.</p><div class="litBox">${V.slice(0,6).map(view).join("")}${V.length>6?`<details class="inMore"><summary class="litRow">Show ${V.length-6} more</summary>${V.slice(6).map(view).join("")}</details>`:""}</div>`:""}
  ${rest.length?`<h4>More</h4>${rest.map(([k,v])=>`<details class="inNote"><summary>${k}${LIT_CHEV}</summary><p>${v}</p></details>`).join("")}`:""}
  <div class="litBox"><button class="litRow" onclick="openCorrection(false)"><span>Something wrong or missing? Tell us</span>${LIT_CHEV}</button></div><p class="inSub">Circuit geometry © OpenStreetMap contributors, ODbL.</p>`;
}
/* a best view, from Info to its place on the map */
function infoShow(i){
  if(isWide()) setWideRight("map"); else document.getElementById("mapTabBtn").click();
  setMode("view"); selectPoi(i);
  setTimeout(()=>{ const p=popPoi; if(!p) return; if(!limits) computeLimits(); const b=view||cur.vb, w=limits?limits.fw/2.2:b[2]/2, h=w*b[3]/b[2]; following=false; updateCompass(); animateView([p.x-w/2,p.y-h*.36,w,h],350); },60);
}
function renderInfo(){
  document.getElementById("iBlurb").textContent = cur.blurb;
  const facts = cur.facts || {};
  const sig = facts["Signature section"] || facts["Signature sections"] || facts["Signature"];
  const views = bestViewPois();
  const rows = [
    ["Location", cur.place],
    ["Opened", cur.opened],
    ["Turns", cur.nturns],
    ["Signature section", sig]
  ];
  document.getElementById("iVenue").innerHTML = rows.map(([k,v])=>`<dt>${k}</dt>${v?`<dd>${esc(String(v))}</dd>`:`<dd class="tbd">Not added yet</dd>`}`).join("")
    + `<dt>Best views</dt>${views.length?`<dd>${views.map(p=>esc(p.n)).join("<br>")}<span class="lr-who">Marked on the map with an eye icon</span></dd>`:`<dd class="tbd">Not added yet</dd>`}`
    + `<dt>Lap record${Array.isArray(cur.lapRecord)?"s":""}</dt>${lapRecordHtml()}`;
  const skip = new Set(["Signature section","Signature sections","Signature","Length"]);
  const rest = Object.entries(facts).filter(([k])=>!skip.has(k));
  document.getElementById("iFacts").innerHTML = rest.map(([k,v])=>`<dt>${k}</dt><dd>${v}</dd>`).join("");
  document.querySelector(".moreSect").classList.toggle("hideSect", rest.length===0);
  document.getElementById("iLit").innerHTML=isClassic()?infoHtml(rows,rest):""; if(!isClassic()||document.getElementById("pInfo").classList.contains("on")) infoLit();
  if(typeof walkStar==="function") walkStar();
}

/* track GPS position for stand placement */
const _place = placeYou; placeYou = function(x,y,l){ userPos={x:Math.round(x),y:Math.round(y),inside:inMap(x,y)}; fieldCache=null; _place(x,y,l); if(mode&&Date.now()-modeAt>1000){ modeAt=Date.now(); refreshMode(false); } if(routeDest!==null){ const sel=document.getElementById("dirFrom"); if(userPos.inside&&![...sel.options].some(o=>o.value==="you")){ sel.insertAdjacentHTML("afterbegin",`<option value="you">Your location</option>`); sel.value="you"; } if(sel.value==="you") computeRoute(); } };


/* walking directions */
let routeDest=null, routePath=null, routePts=null;
/* The baked walking grid blocks the whole circuit strip. Every time the bridges/tunnels change (moved, added or deleted in edit mode)
   the strip is re-closed and an opening is cut at each crossing badge, so directions always use the crossings as they are drawn. */
let walkCache=null;
function crossPoints(){ const ov=layoutOverrides(); return cur.pois.map(p=>applyOv(p,ov[pid(p)])).filter(p=>p.k==="cross"&&!p.del); }
function gatePoints(){ const ov=layoutOverrides(); return cur.pois.map(p=>applyOv(p,ov[pid(p)])).filter(p=>p.k==="gate"&&!p.del); }
function walkRows(){
  const r=cur.route, cs=crossPoints(), gs=gatePoints(), key=cur.id+"|"+cs.map(p=>Math.round(p.x)+","+Math.round(p.y)).join(";")+"|"+gs.map(p=>Math.round(p.x)+","+Math.round(p.y)).join(";");
  if(walkCache&&walkCache.key===key) return walkCache.rows;
  const rows=r.rows.map(s=>(r.rle?s.replace(/([012])x(\d+);/g,(m,c,n)=>c.repeat(+n)):s).split("")), cell=r.cell, mpu=r.mpu, pe=document.getElementById("trackPath"), samples=[];
  const paint=(x,y,rad,fn)=>{ const i0=Math.max(0,Math.floor((x-rad-r.x0)/cell)), i1=Math.min(r.nx-1,Math.floor((x+rad-r.x0)/cell)), j0=Math.max(0,Math.floor((y-rad-r.y0)/cell)), j1=Math.min(r.ny-1,Math.floor((y+rad-r.y0)/cell));
    for(let j=j0;j<=j1;j++) for(let i=i0;i<=i1;i++) if(Math.hypot(r.x0+(i+.5)*cell-x,r.y0+(j+.5)*cell-y)<=rad) fn(i,j); };
  const open=(i,j)=>{ if(rows[j][i]==="1") rows[j][i]="2"; }, band=new Uint8Array(r.nx*r.ny);
  /* forest ("3") is treated as off limits: crossing it costs 10x, so a route uses paths and open ground and only goes through trees when nothing else reaches the place (a hard wall stranded whole car parks at Imola and the Nurburgring). Marked paths through it stay "2". A forest with a badge inside it (a campsite in the trees) is left open, like a building with a badge. */
  { const pois=(cur.pois||[]).filter(q=>q.k!=="cross"&&!q.del), re=/-?\d+\.?\d*/g;
    ((cur.base&&cur.base.polys)||[]).forEach(pl=>{ if(pl.k!=="wood") return; const n=(pl.d.match(re)||[]).map(Number), P=[]; for(let i=0;i+1<n.length;i+=2) P.push([n[i],n[i+1]]); if(P.length<3) return;
      const inside=(x,y)=>{ let c=false; for(let a=0,b=P.length-1;a<P.length;b=a++){ if((P[a][1]>y)!==(P[b][1]>y)&&x<(P[b][0]-P[a][0])*(y-P[a][1])/(P[b][1]-P[a][1])+P[a][0]) c=!c; } return c; };
      if(pois.some(q=>inside(q.x,q.y))) return;
      let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9; P.forEach(q=>{ if(q[0]<x0)x0=q[0]; if(q[0]>x1)x1=q[0]; if(q[1]<y0)y0=q[1]; if(q[1]>y1)y1=q[1]; });
      const i0=Math.max(0,Math.floor((x0-r.x0)/cell)), i1=Math.min(r.nx-1,Math.floor((x1-r.x0)/cell)), j0=Math.max(0,Math.floor((y0-r.y0)/cell)), j1=Math.min(r.ny-1,Math.floor((y1-r.y0)/cell));
      for(let j=j0;j<=j1;j++){ const row=rows[j]; for(let i=i0;i<=i1;i++) if(row[i]==="0"&&inside(r.x0+(i+.5)*cell,r.y0+(j+.5)*cell)) row[i]="3"; } }); }
  /* fences, walls and private areas from OpenStreetMap (cur.bar, never drawn): "4" squares cost 40x to cross, so a route goes round them or through a gate; a marked path ("2") through one is left alone (a mapped path means there is a way through); gates open the fence squares round them */
  if(cur.bar){ const B=cur.bar, fence=(x,y,rad)=>paint(x,y,rad,(i,j)=>{ const c=rows[j][i]; if(c==="0"||c==="3") rows[j][i]="4"; });
    (B.f||[]).forEach(f=>{ for(let k=0;k+3<f.length;k+=2){ const ax=f[k],ay=f[k+1],bx=f[k+2],by=f[k+3], n=Math.max(1,Math.ceil(Math.hypot(bx-ax,by-ay)/(cell/2))); for(let t=0;t<=n;t++) fence(ax+(bx-ax)*t/n,ay+(by-ay)*t/n,cell*.9); } });
    (B.a||[]).forEach(a=>{ const P=[]; for(let i=0;i+1<a.length;i+=2) P.push([a[i],a[i+1]]); if(P.length<3) return; let y0=1e9,y1=-1e9,x0=1e9,x1=-1e9; P.forEach(q=>{ y0=Math.min(y0,q[1]); y1=Math.max(y1,q[1]); x0=Math.min(x0,q[0]); x1=Math.max(x1,q[0]); });
      for(let j=Math.max(0,Math.floor((y0-r.y0)/cell));j<=Math.min(r.ny-1,Math.floor((y1-r.y0)/cell));j++) for(let i=Math.max(0,Math.floor((x0-r.x0)/cell));i<=Math.min(r.nx-1,Math.floor((x1-r.x0)/cell));i++){ const x=r.x0+(i+.5)*cell, y=r.y0+(j+.5)*cell; let c=false; for(let u=0,v=P.length-1;u<P.length;v=u++){ if((P[u][1]>y)!==(P[v][1]>y)&&x<(P[v][0]-P[u][0])*(y-P[u][1])/(P[v][1]-P[u][1])+P[u][0]) c=!c; } if(c&&(rows[j][i]==="0"||rows[j][i]==="3")) rows[j][i]="4"; } });
    (B.g||[]).forEach(([x,y])=>paint(x,y,6/mpu,(i,j)=>{ if(rows[j][i]==="4") rows[j][i]="0"; }));
    gs.forEach(g=>paint(g.x,g.y,14/mpu,(i,j)=>{ if(rows[j][i]==="4") rows[j][i]="0"; })); }
  if(pe){ const L=pe.getTotalLength(), step=Math.max(1,cell/2); for(let s=0;s<=L;s+=step){ const p=pe.getPointAtLength(s); samples.push([p.x,p.y]); paint(p.x,p.y,7.5/mpu,(i,j)=>{ rows[j][i]="1"; band[j*r.nx+i]=1; }); } }
  cs.forEach(p=>{
    paint(p.x,p.y,14/mpu,open);
    let q=null, best=60/mpu; samples.forEach(s=>{ const d=Math.hypot(s[0]-p.x,s[1]-p.y); if(d<best){ best=d; q=s; } });
    if(q){ paint(q[0],q[1],14/mpu,open); const n=Math.ceil(Math.hypot(q[0]-p.x,q[1]-p.y)/(cell/2)); for(let k=1;k<n;k++) paint(p.x+(q[0]-p.x)*k/n,p.y+(q[1]-p.y)*k/n,6/mpu,open); }
  });
  /* a gate is an entrance: open the fence or wall squares round it (never the circuit band itself), so a venue ringed by a boundary line can be walked into (Buriram's whole site was sealed off) */
  gs.forEach(g=>{ const cells=[]; paint(g.x,g.y,18/mpu,(i,j)=>{ if(rows[j][i]==="1"&&!band[j*r.nx+i]) cells.push([i,j]); });
    const touches=cells.some(([i,j])=>{ for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){ const X=i+a,Y=j+b; if(X>=0&&Y>=0&&X<r.nx&&Y<r.ny&&rows[Y][X]!=="1") return true; } return false; });
    if(touches) cells.forEach(([i,j])=>open(i,j)); });   /* only where the blocked squares are a thin wall with open ground against it: a gate inside a big blocked area would become an island */
  walkCache={key,rows}; fieldCache=null; return rows;
}
function gridCell(x,y){ const r=cur.route; return [Math.min(r.nx-1,Math.max(0,Math.floor((x-r.x0)/r.cell))), Math.min(r.ny-1,Math.max(0,Math.floor((y-r.y0)/r.cell)))]; }
function nearestFree(cx,cy){ const r=cur.route, rows=walkRows(); if(rows[cy][cx]!=="1") return [cx,cy]; for(let rad=1;rad<8;rad++){ for(let dx=-rad;dx<=rad;dx++) for(let dy=-rad;dy<=rad;dy++){ const X=cx+dx,Y=cy+dy; if(X>=0&&X<r.nx&&Y>=0&&Y<r.ny&&rows[Y][X]!=="1") return [X,Y]; } } return [cx,cy]; }
const ACCESS_KEY=K.accessRoutes;
function accessRoutes(){ try{ return localStorage.getItem(ACCESS_KEY)==="1"; }catch(e){ return false; } }
function setAccessRoutes(v){ try{ localStorage.setItem(ACCESS_KEY,v?"1":"0"); }catch(e){} renderAccessUI(); if(routeDest!==null) computeRoute(); }
function renderAccessUI(){ const b=document.getElementById("accSw"), on=accessRoutes(); if(b){ b.classList.toggle("on",on); b.setAttribute("aria-checked",on); } }
/* every free square within ~25 m of a square that is blocked (the circuit band, a building), as [grid id, cost of the short hop from the place to it] */
function nearFree(gx,gy){ const r=cur.route, rows=walkRows(), R=Math.ceil(25/(r.mpu*r.cell)), out=[]; for(let j=-R;j<=R;j++) for(let i=-R;i<=R;i++){ const X=gx+i,Y=gy+j; if(X>=0&&Y>=0&&X<r.nx&&Y<r.ny&&rows[Y][X]!=="1"&&Math.hypot(i,j)<=R) out.push([Y*r.nx+X,1.5*Math.hypot(i,j)]); } return out; }
function dijkstra(sx,sy,tx,ty,goals,starts){
  const r=cur.route, nx=r.nx, ny=r.ny, rows=walkRows(); const N=nx*ny;
  const dist=new Float64Array(N).fill(Infinity), prev=new Int32Array(N).fill(-1), done=new Uint8Array(N);
  const id=(x,y)=>y*nx+x; dist[id(sx,sy)]=0;
  const heap=[[0,id(sx,sy)]]; if(starts){ dist[id(sx,sy)]=Infinity; heap.length=0; starts.slice().sort((a,b)=>a[1]-b[1]).forEach(([u,o])=>{ if(o<dist[u]){ dist[u]=o; heap.push([o,u]); } }); }
  const push=(it)=>{ heap.push(it); let i=heap.length-1; while(i>0){ const p=(i-1)>>1; if(heap[p][0]<=heap[i][0]) break; [heap[p],heap[i]]=[heap[i],heap[p]]; i=p; } };
  const pop=()=>{ const top=heap[0], last=heap.pop(); if(heap.length){ heap[0]=last; let i=0; for(;;){ const l=2*i+1,rr=l+1; let m=i; if(l<heap.length&&heap[l][0]<heap[m][0]) m=l; if(rr<heap.length&&heap[rr][0]<heap[m][0]) m=rr; if(m===i) break; [heap[m],heap[i]]=[heap[i],heap[m]]; i=m; } } return top; };
  let target=id(tx,ty), bestTot=Infinity; if(goals) target=-1;
  /* accessible routing: bias away from grade, not just off-path ground -- adds cost proportional to the
     elevation change of each step, using the same coarse grid the Directions "climbs/drops" stat reads.
     Cached per cell within this one search; harmless no-op when a track has no elev grid yet. */
  const wantAccess=accessRoutes()&&cur.elev, elevCache=new Map();
  const elevAtCell=(x,y)=>{ const k=y*nx+x; if(elevCache.has(k)) return elevCache.get(k); const v=elevAt(r.x0+(x+0.5)*r.cell,r.y0+(y+0.5)*r.cell); elevCache.set(k,v); return v; };
  while(heap.length){
    const [d,u]=pop(); if(done[u]) continue; done[u]=1; if(goals){ if(d>=bestTot) break; if(goals.has(u)){ const tot=d+goals.get(u); if(tot<bestTot){ bestTot=tot; target=u; } } } else if(u===target) break;
    const x=u%nx, y=(u-x)/nx;
    for(let dx=-1;dx<=1;dx++) for(let dy=-1;dy<=1;dy++){
      if(!dx&&!dy) continue; const X=x+dx,Y=y+dy; if(X<0||X>=nx||Y<0||Y>=ny) continue;
      if(rows[Y][X]==="1") continue; if(dx&&dy&&(rows[y][X]==="1"||rows[Y][x]==="1")) continue;
      /* strong preference for marked paths (0.5x) over unclassified open ground (1.5x, a 3x gap) --
         keeps a route from cutting straight through a hillside/treeline just because it's shorter,
         while still allowing short necessary stretches (leaving a stand, reaching a POI's door). */
      let w=(dx&&dy?1.4142:1)*(rows[Y][X]==="2"?0.5:rows[Y][X]==="3"?15:rows[Y][X]==="4"?60:1.5);
      if(wantAccess){ const e1=elevAtCell(x,y), e2=elevAtCell(X,Y); if(e1!=null&&e2!=null) w+=Math.abs(e2-e1)*3; }
      const v=id(X,Y); const nd=d+w;
      if(nd<dist[v]){ dist[v]=nd; prev[v]=u; push([nd,v]); }
    }
  }
  if(target<0||!isFinite(dist[target])) return null;
  const cells=[]; for(let u=target;u!==-1;u=prev[u]) cells.push([u%nx,(u-(u%nx))/nx]); return cells.reverse();
}
/* The search moves square to square on a 10 m grid, so a path running at an angle comes out as a staircase.
   Pull the line straight wherever it can stay within one square of the route that was found and never touch
   the circuit -- it still follows the same paths and crossings, just without the zigzag. */
function straighten(cells){
  const r=cur.route, nx=r.nx, rows=walkRows(), at=new Map(); cells.forEach(([x,y],k)=>at.set(y*nx+x,k));
  const near=(X,Y,i,j)=>{ for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++){ const k=at.get((Y+dy)*nx+X+dx); if(k!==undefined&&k>=i&&k<=j) return true; } return false; };
  const clear=(i,j)=>{ const [ax,ay]=cells[i], [bx,by]=cells[j], n=Math.ceil(Math.hypot(bx-ax,by-ay)*4);
    for(let s=1;s<n;s++){ const X=Math.floor(ax+.5+(bx-ax)*s/n), Y=Math.floor(ay+.5+(by-ay)*s/n); if(rows[Y][X]==="1"||!near(X,Y,i,j)) return false; } return true; };
  const out=[cells[0]]; let i=0;
  while(i<cells.length-1){ let j=i+1; while(j+1<cells.length&&clear(i,j+1)) j++; out.push(cells[j]); i=j; }
  return out;
}
function routeOrigins(){
  const o=[]; if(userPos&&userPos.inside) o.push({v:"you",l:"Your location",x:userPos.x,y:userPos.y}); const sp=getSpot(); if(sp) o.push({v:"spot",l:"My spot",x:sp.x,y:sp.y});
  /* "spectator side" = pushed away from the circuit's middle; tracks with no turn markers yet use the map's centre */
  const nt=cur.turns.length, cx=nt?cur.turns.reduce((s,t)=>s+t[0],0)/nt:cur.vb[0]+cur.vb[2]/2, cy=nt?cur.turns.reduce((s,t)=>s+t[1],0)/nt:cur.vb[1]+cur.vb[3]/2;
  const out=(x,y)=>{ const dx=x-cx, dy=y-cy, L=Math.hypot(dx,dy)||1, m=16/cur.route.mpu; return [x+dx/L*m, y+dy/L*m]; };
  const [sx,sy]=out(cur.sf[0],cur.sf[1]); o.push({v:"sf",l:"Start/finish line (spectator side)",x:sx,y:sy});
  cur.turns.forEach(([x,y,n])=>{ const [ox,oy]=out(x,y); o.push({v:"t"+n,l:"Turn "+n+" (spectator side)",x:ox,y:oy}); });
  return o;
}
/* elevation: cur.elev (when present) is a coarse grid baked in ahead of time -- USGS-sourced feet
   values sampled every ~100m across the property, never fetched live from the phone. Bilinear-
   interpolated so a walking route can report real climbing/descending, fully offline. */
function elevAt(x,y){
  const e=cur.elev; if(!e) return null;
  const fx=(x-e.x0)/e.cx, fy=(y-e.y0)/e.cy;
  const i0=Math.max(0,Math.min(e.nx-2,Math.floor(fx))), j0=Math.max(0,Math.min(e.ny-2,Math.floor(fy)));
  const tx=Math.max(0,Math.min(1,fx-i0)), ty=Math.max(0,Math.min(1,fy-j0));
  const g=(i,j)=>e.ft[j*e.nx+i];
  const v00=g(i0,j0), v10=g(i0+1,j0), v01=g(i0,j0+1), v11=g(i0+1,j0+1);
  if(v00==null||v10==null||v01==null||v11==null) return null;
  const top=v00+(v10-v00)*tx, bot=v01+(v11-v01)*tx;
  return top+(bot-top)*ty;
}
function routeElevation(pts){
  if(!cur.elev||!cur.route) return null;
  const stepU=20/cur.route.mpu;   /* resample every ~20m so a hill between two route vertices isn't missed */
  const samples=[];
  for(let i=0;i<pts.length-1;i++){
    const [ax,ay]=pts[i], [bx,by]=pts[i+1], n=Math.max(1,Math.round(Math.hypot(bx-ax,by-ay)/stepU));
    for(let k=0;k<n;k++){ const t=k/n; samples.push([ax+(bx-ax)*t,ay+(by-ay)*t]); }
  }
  samples.push(pts[pts.length-1]);
  const elevs=samples.map(([x,y])=>elevAt(x,y)).filter(v=>v!==null);
  if(elevs.length<2) return null;
  let gain=0,loss=0; for(let i=1;i<elevs.length;i++){ const d=elevs[i]-elevs[i-1]; if(d>0) gain+=d; else loss-=d; }
  return {gain,loss};
}
/* Plain-language hill callout instead of raw feet -- "+49 ft / -78 ft" means nothing to most people,
   but "hilly, up and down" is immediate. Feet are still what the underlying data is in (see elevAt). */
function hillNote(elev){
  if(!elev) return "";
  const NOTICE=15, STEEP=75, g=elev.gain, l=elev.loss, big=Math.max(g,l);
  if(big<NOTICE) return "";
  const both=Math.min(g,l)>=NOTICE&&Math.min(g,l)>=big*0.4, steep=big>=STEEP;
  if(both) return steep?"Hilly walk — steep in places.":"Hilly walk, up and down.";
  return g>l ? (steep?"Includes a steep climb.":"Includes some uphill.") : (steep?"Includes a steep drop.":"Includes some downhill.");
}
function startDirections(){ if(popI===null) return; if(typeof uTrack==="function") uTrack("directions",cur.id); routeDest=popI; following=false; devHeading=null; const sel=document.getElementById("dirFrom"); const os=routeOrigins(); const prevV=sel.value; sel.innerHTML=os.map(o=>`<option value="${o.v}">${o.l}</option>`).join(""); sel.value=os.some(o=>o.v===prevV)?prevV:os[0].v; const w=document.getElementById("dirWalk"); if(w) w.textContent="Start walking"; showSheet("shDir"); computeRoute(); routeView(true); }
function computeRoute(){
  if(routeDest===null||!cur.route) return;
  const ov=layoutOverrides(); const all=cur.pois.map(p=>applyOv(p,ov[pid(p)])).concat(userStands().map(s=>({k:"food",n:s.n,x:s.x,y:s.y}))); const dest=routeDest==="spot"?(()=>{ const s=getSpot(); return s?{n:"My spot",x:s.x,y:s.y}:null; })():all[routeDest]; if(!dest) return;
  const o=routeOrigins().find(q=>q.v===document.getElementById("dirFrom").value); if(!o) return;
  const r0=cur.route, [sx,sy]=nearestFree(...gridCell(o.x,o.y)), [tx,ty]=nearestFree(...gridCell(dest.x,dest.y));
  /* a place that sits on the circuit's blocked band (pit road patios, a gate in a wall) must not snap to whichever free square is nearest, which can be the far side of the track: any free square within ~25 m will do, and the cheapest one to reach wins */
  let goals=null; { const rows=walkRows(), [gx,gy]=gridCell(dest.x,dest.y); if(rows[gy][gx]==="1"){ const g=nearFree(gx,gy); goals=g.length?new Map(g):null; } }
  let starts=null; { const rows=walkRows(), [ox,oy]=gridCell(o.x,o.y); if(rows[oy][ox]==="1"){ starts=nearFree(ox,oy); } }
  const cells=dijkstra(sx,sy,tx,ty,goals,starts); const r=cur.route;
  document.getElementById("dirTo").textContent="To "+dest.n;
  const layer=document.getElementById("routeLayer");
  if(!cells){ layer.innerHTML=""; routePts=null; document.getElementById("dirStat").textContent="No route"; document.getElementById("dirNote").textContent=crossPoints().length?"Couldn't find a way there without crossing the track.":"No bridges or tunnels are mapped at this track yet, so a walking route can't cross the circuit."; return; }
  const sm=[[o.x,o.y]].concat(straighten(cells).map(([x,y])=>[r.x0+(x+0.5)*r.cell, r.y0+(y+0.5)*r.cell]),[[dest.x,dest.y]]);
  routePts=sm; let metres=0; for(let i=1;i<sm.length;i++) metres+=Math.hypot(sm[i][0]-sm[i-1][0],sm[i][1]-sm[i-1][1])*r.mpu;
  const d="M"+sm.map(p=>p[0].toFixed(1)+","+p[1].toFixed(1)).join(" L");
  layer.innerHTML=`<path class="route-c" d="${d}"/><path class="route" d="${d}"/><circle cx="${o.x}" cy="${o.y}" r="4" fill="#fff" stroke="var(--accent)" stroke-width="2"/><circle cx="${dest.x}" cy="${dest.y}" r="3.2" fill="var(--accent)" stroke="#fff" stroke-width="2"/>`;
  const mins=Math.max(1,Math.round(metres/80)), elev=routeElevation(sm);
  document.getElementById("dirStat").innerHTML=`<span class="stD">${distLabel(metres)}<span class="stSep"> · </span></span><span class="stA">about </span><span class="stMin">${mins}</span><span class="stT"> min walk</span>`;
  document.getElementById("dirNote").textContent=metres>0?[hillNote(elev),"Follows roads where possible and crosses the track only at the bridges and tunnel."].filter(Boolean).join(" "):"";
  updateHeading();
}
function clearRoute(){ routeDest=null; routePts=null; devHeading=null; following=false; const l=document.getElementById("routeLayer"); if(l) l.innerHTML=""; if(sheetState==="shDir") closeSheet(); updateHeading(); }
/* heading (compass) mode: the map shows the route flat/north-up until the person explicitly taps
   "Start walking" (following=true) -- just requesting directions should never spin the map on its own. */
let heading=0, devHeading=null, orientOn=false, following=false, smoothHd=null, lastHdAt=0, userRot=false;   /* userRot: the person turned the map with two fingers: leave it turned until they tap the compass */
function bearingTo(ax,ay,bx,by){ return (Math.atan2(bx-ax,-(by-ay))*180/Math.PI+360)%360; }
/* shortest signed distance from b to a around a circle, e.g. angDelta(2,358)=4, not -356 -- this is
   what keeps the map turning the short way instead of spinning almost all the way round. */
function angDelta(a,b){ let d=(a-b)%360; if(d>180) d-=360; if(d<-180) d+=360; return d; }
function toggleWalking(){
  following=!following; devHeading=null; smoothHd=null; if(following){ userRot=false; startOrientation(); }
  const b=document.getElementById("dirWalk"); if(b) b.textContent=following?"Stop following":"Start walking";
  updateHeading(); routeView(true);
}
/* The Directions card covers the lower half of the map. Asking for directions shows the whole route in the open part above it; while walking, you stay in that part, low down with the way ahead above you.
   Without `now` (the phone turned, or you walked on) the map moves only when you have gone out of sight, and never within 15 seconds of a finger on the map. A wide screen has the card beside the map. */
let mapTouchAt=0;
function dirPad(f){ const s=document.getElementById("sheet"); return sheetState!=="shDir"||isWide()?f.bot:Math.max(f.bot,document.getElementById("mapWrap").getBoundingClientRect().bottom-s.getBoundingClientRect().top+16); }   /* px covered at the bottom of the map */
function routeView(now){
  const f=frame(); if(!f||!routePts||routeDest===null||isWide()||(!now&&(anim||Date.now()-mapTouchAt<15000))) return;
  if(!limits) computeLimits(); if(!limits) return;
  const bot=f.ch-dirPad(f);   /* where the open part ends */
  if(!following){ const xs=routePts.map(p=>p[0]), ys=routePts.map(p=>p[1]), m=80/cur.route.mpu; animateView(viewFor({...f,bot:f.ch-bot},Math.min(...xs)-m,Math.min(...ys)-m,Math.max(...xs)+m,Math.max(...ys)+m),350); return; }
  const [x,y]=routePts[0], v=view||cur.vb, a=heading*Math.PI/180, sn=Math.sin(a), cs=Math.cos(a), dx=x-v[0]-v[2]/2, dy=y-v[1]-v[3]/2, k=HK*f.cw/v[2], sx=f.cw/2+(dx*cs+dy*sn)*k, sy=f.ch/2+(dy*cs-dx*sn)*k;
  if(!now&&sx>20&&sx<f.cw-20&&sy>f.top&&sy<bot) return;
  const r=Math.min(1,limits.fw/2.2/v[2]), vw=v[2]*r, vh=v[3]*r, up=(f.top+(bot-f.top)*.75-f.ch/2)*r/k; animateView([x+up*sn-vw/2,y-up*cs-vh/2,vw,vh],350);
}
/* the compass needle (while the map is not pointing north, and all the time while following a route, so the buttons under it do not jump when you turn past north; tap = back to north) */
function updateCompass(){ const b=document.getElementById("compassBtn"); if(!b) return; const hh=((heading%360)+360)%360, off=Math.min(hh,360-hh)>1; b.hidden=!off&&!following; const sv=b.querySelector("svg"); if(sv) sv.style.transform=`rotate(${-heading}deg)`; }
function mapNorth(){ userRot=false; if(following) toggleWalking(); else updateHeading(); }
function updateHeading(){
  if(!following&&userRot){ updateCompass(); return; }
  let target=0;
  if(following&&routeDest!==null&&routePts&&routePts.length>1){ if(devHeading!==null) target=devHeading; else { const p=routePts[Math.min(routePts.length-1,3)]; target=bearingTo(routePts[0][0],routePts[0][1],p[0],p[1]); } }
  /* heading itself is left unwrapped (can grow past 360 or below 0) and always moves by the shortest
     angle to the target, so CSS's transition always turns the short way -- wrapping it to 0-360 before
     comparing is what used to make the map occasionally spin almost all the way round near due north. */
  const delta=angDelta(target,((heading%360)+360)%360);
  if(Math.abs(delta)>0.4){ heading+=delta; const hold=document.getElementById("mapHolder"); if(hold) hold.style.transform=heading?`rotate(${-heading}deg)`:""; if(view&&view!==fitted) view=clampView(view); applyView(); }
  updateCompass(); if(following) routeView();
}
function startOrientation(){ if(orientOn) return; const go=()=>{ orientOn=true; window.addEventListener("deviceorientation",e=>{
  const hd=(e.webkitCompassHeading!==undefined)?e.webkitCompassHeading:(e.alpha!==null&&e.absolute?360-e.alpha:null);
  if(hd===null||routeDest===null) return;
  const now=Date.now(); if(now-lastHdAt<90) return; lastHdAt=now;   /* ~11 Hz is plenty and cuts sensor noise */
  /* light exponential smoothing on the raw compass reading -- phone compasses are noisy on their own,
     smoothing this (not just the CSS transition below) is what a real turn-by-turn app also does. */
  smoothHd = smoothHd===null ? hd : (smoothHd + angDelta(hd,smoothHd)*0.25 + 360) % 360;
  devHeading=smoothHd; updateHeading();
},true); };
  try{ if(window.DeviceOrientationEvent&&typeof DeviceOrientationEvent.requestPermission==="function"){ DeviceOrientationEvent.requestPermission().then(s=>{ if(s==="granted") go(); }).catch(()=>{}); } else go(); }catch(e){} }
/* schedule: sessions in the track's time zone */
function tzOffsetMs(date,tz){ const dtf=new Intl.DateTimeFormat("en-US",{timeZone:tz,hour12:false,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit"}); const p={}; dtf.formatToParts(date).forEach(x=>p[x.type]=x.value); const asUTC=Date.UTC(+p.year,+p.month-1,+p.day,(+p.hour)%24,+p.minute,+p.second); return asUTC-date.getTime(); }
function localToDate(d,hm,tz){ const [y,m,dd]=d.split("-").map(Number); const [hh,mm]=hm.split(":").map(Number); const guess=new Date(Date.UTC(y,m-1,dd,hh,mm)); const off=tzOffsetMs(guess,tz); return new Date(guess.getTime()-off); }
function fmtTime(date,tz){ tz=timesPref()==="mine"?undefined:tz; return date.toLocaleTimeString("en-US",{timeZone:tz,hour:"numeric",minute:"2-digit"}).replace(" ","\u202f"); }
function sessionsResolved(){ const f=focusAt(cur); return f?sessionsAllOf(cur).filter(x=>x.d>=f.d&&x.d<=f.end):[]; }
const racingOnly=ss=>ss.filter(x=>!x.fan);
function shortName(n){ return n.replace("WeatherTech Championship","WeatherTech").replace("Michelin Pilot Challenge","Pilot Challenge").replace("VP Racing SportsCar Challenge","VP Challenge").replace(" - "," · "); }
function relTime(ms){ const m=Math.round(ms/60000); if(m<1) return "now"; if(m<60) return `in ${m} min`; const h=Math.floor(m/60), r=m%60; if(h<24) return `in ${h}h${r?" "+r+"m":""}`; const d=Math.round(h/24); return `in ${d} day${d>1?"s":""}`; }
/* "Wed, Sep 30 · 9:05 AM" (adds the year when it is not this year) */
function fmtWhen(date,tz){ tz=timesPref()==="mine"?undefined:tz; const y=new Date().getFullYear(); const d=date.toLocaleDateString("en-US",{timeZone:tz,weekday:"short",month:"short",day:"numeric"}); const yr=+date.toLocaleDateString("en-US",{timeZone:tz,year:"numeric"}); return `${d}${yr!==y?", "+yr:""} · ${fmtTime(date,tz)}`; }
/* the session on track right now: sessions can overlap (a grid walk running into the race), so take the latest one that started and still has more than 10 minutes left; the last 10 minutes count as "next" */
/* the session actually on track until its scheduled end (currentSession lets go 10 minutes early, for "next up" cards);
   the latest one to start wins when two overlap, so the series-following cards switch the moment a new session starts */
function onTrackNow(ss,now){ const l=ss.filter(x=>x.start<=now&&now<x.end); return l.length?l.reduce((a,b)=>b.start>=a.start?b:a):null; }
/* the last 10 minutes of a practice or qualifying (a third of a short one) go to what is next, when that starts within the hour. A race is on track to its end */
function onNowList(ss,now){ const soon=ss.some(y=>y.start>now&&y.start-now<=36e5); return ss.filter(x=>x.start<=now&&now<x.end&&(!soon||kindOf(x.n)==="race"||x.end-now>Math.min(10*60000,(x.end-x.start)/3))); }
function currentSession(ss,now){ const l=onNowList(ss,now); return l.length?l[l.length-1]:null; }
function renderNow(){
  const pill=document.getElementById("nowPill"); const ss=racingOnly(sessionsResolved()), cu=nextAny(); if(!ss.length||!cu||cu.t.id!==cur.id){ pill.hidden=true; return; }
  const now=new Date(), C=isClassic(); const live=currentSession(ss,now); const next=ss.find(s=>s.start>now);
  pill.hidden=false; pill.classList.toggle("live",!!live);
  if(live){ document.getElementById("nowTag").textContent=C?"On track":"ON TRACK"; document.getElementById("nowTxt").textContent=`${shortName(live.n)}${live.est?"":" · ends "+spanTime(live,live.end)}`; }
  else if(next){ pill.classList.remove("live"); const soon=next.start-now<36e5; document.getElementById("nowTag").textContent=C?"Next":"NEXT"; document.getElementById("nowTxt").textContent=`${shortName(next.n)} · ${soon?relTime(next.start-now):fmtWhen(next.start,cur.tz)}`; }
  else { document.getElementById("nowTag").textContent=C?"Done":"DONE"; document.getElementById("nowTxt").textContent=`${focusAt(cur).first.e} is over`; }
  if(C){ const x=document.getElementById("nowTxt"); x.textContent=x.textContent.replace(/ · /g,", "); }
}
/* Race Day hub: the landing page of every track (Hub and Map are the first two tabs, sharing one panel). It
   shows whatever is accurate for the moment -- next/live sessions, weather, results, what to watch -- and the
   Map tab (or "Full map") is one tap away. Opening a track always starts on the hub; leaving it for the map
   sticks until you reopen that track. */
let hubMode=false, hubDismissed=false;
const HUB_RADIUS_KM=32.2;   /* 20 miles */
function hubTabs(){ const pm=document.getElementById("pMap"); if(!pm||!pm.classList.contains("on")) return; document.querySelectorAll(".tabs button[data-p=pMap]").forEach(b=>b.classList.toggle("on",hubMode===(b.getAttribute("onclick")||"").startsWith("tabHub"))); }
function enterHub(){ if(typeof lightOff==="function") lightOff(); hubMode=true; hubTabs(); document.getElementById("pMap").classList.add("hub-mode"); document.getElementById("hubView").hidden=false; renderHub(); }
let hubReturn=false;   /* true while you're on the map because a hub button sent you there: swiping back or the header's back arrow return to the hub. Closing a popup (its own X, or End directions) never does -- that's just dismissing that one popup, not leaving the map, e.g. tapping a POI badge after "Full map" and closing it should leave you on the map, not bounce you back to the hub. */
function leaveHub(){ if(isWide()){ setWideRight("map"); return; } exitHub(); hubReturn=true; }
function backToHub(){ if(isWide()) setWideRight(wideBase); hubReturn=false; clearRoute(); setMode(null); closeSheet(); applyView(); hubDismissed=false; enterHub(); }
/* returns true when it took you back to the hub, so callers can skip their normal back step */
function hubBack(){ if(typeof photoBack==="function"&&photoFrom&&(isWide()||!hubMode)) return photoBack(); if(!hubReturn||hubMode) return false; const sc=document.querySelector(".screen.on"), pn=sc&&sc.querySelector(".panel.on"); if(!sc||sc.id!=="detail"||!pn||pn.id!=="pMap") return false; if(sheetState==="shLayers"||sheetState==="shGps") return false; backToHub(); return true; }
function endDirections(){ clearRoute(); }
function closeSheetBtn(){ closeSheet(); }
function exitHub(){ hubLive.want=false; if(hubLive.playing) stopHubLive(); hubMode=false; hubDismissed=true; hubTabs(); document.getElementById("pMap").classList.remove("hub-mode"); document.getElementById("hubView").hidden=true; }
/* Inline live stream in the Race Day hub. State survives the hub's 30 s re-render: the iframe is only touched when
   the channel changes. Starting it needs a tap (no data used on a weak signal); once started it follows the series
   from one race to the next until you stop it or leave the hub. */
/* Server functions (netlify/functions/*.mjs, wrapped for Cloudflare Pages in functions/api/*.js): Netlify serves them under /.netlify/functions/, Cloudflare
   Pages under /api/. SITE is where the app is hosted; a local test or a file:// page borrows the functions from there. */
const SITE="https://tracksidepass.com";
function fnUrl(n){ const h=location.hostname; if(/netlify\.app$/.test(h)) return `/.netlify/functions/${n}`; if(/^(localhost|127\.0\.0\.1)$/.test(h)||location.protocol==="file:") return `${SITE}/api/${n}`; return `/api/${n}`; }
let hubLive={ch:null,key:null,q:null,live:null,checked:0,name:"",want:false,playing:false,vid:null,embed:true,looking:false};
/* YouTube no longer reliably plays embed/live_stream?channel=…, so ask our function (netlify/functions/ytlive.mjs)
   for the video that is live right now and embed that. Some channels forbid playback outside YouTube (the embed
   only says "This video is unavailable"); then, or when no live video can be found, offer YouTube itself instead,
   which in the iPhone app opens in the in-app browser sheet. */
async function resolveHubLive(){
  const key=hubLive.ch, q=hubLive.q; if(!key||hubLive.looking) return; hubLive.looking=true; hubLive.vid=null; let sure=false;
  try{ let j={}; for(const c of key.split("|")){ const r=await late(fetch(fnUrl("ytlive")+"?ch="+encodeURIComponent(c))); j=r.ok?await r.json():{}; if(j.id){ if(q){ const m=(j.all||[]).filter(v=>q.test(v.title))[0]; if(m){ j={id:m.id,embeddable:m.embeddable,live:true}; break; } j={id:null,live:false}; continue; } break; } }   /* "idA|idB": a series that streams on two channels (McLaren Trophy Europe); the first one that is live wins. q: the live title must match (a channel that streams two series) */
    sure=j.live===false||!!j.id;
    if(hubLive.ch===key){ hubLive.vid=j.id||""; hubLive.embed=j.embeddable!==false; hubLive.live=sure?!!j.id:null; } }
  catch(e){ if(hubLive.ch===key){ hubLive.vid=""; hubLive.live=null; } }
  hubLive.looking=false; hubLive.checked=Date.now();
  const box=document.getElementById("hubLive"); if(box&&hubLive.ch===key){ if(hubLive.playing) box.innerHTML=hubLiveHtml(); else { box.hidden=hubLive.live===false; box.innerHTML=hubLiveHtml(); } }
}
/* the card appears only when the stream is really live on YouTube (checked on the server, shared by every phone, about once a minute); if YouTube cannot be reached it still appears, so the Watch button can try */
function updateHubLive(sr){
  const box=document.getElementById("hubLive"); if(!box) return;
  if(!sr||!sr.yt){ if(hubLive.playing){ box.innerHTML=""; hubLive.playing=false; } hubLive.ch=null; hubLive.q=null; box.hidden=true; return; }
  const key=sr.yt+"|"+(sr.q?sr.q.source:""), changed=hubLive.key!==key; hubLive.name=sr.name; hubLive.q=sr.q||null;
  if(changed){ hubLive.key=key; hubLive.ch=sr.yt; hubLive.vid=null; hubLive.embed=true; hubLive.live=null; hubLive.checked=0; hubLive.playing=hubLive.want; box.innerHTML=hubLiveHtml(); box.hidden=!hubLive.playing; }
  else if(!hubLive.playing) box.innerHTML=hubLiveHtml();   /* not playing: cheap to refresh; playing: leave the iframe alone */
  if(!hubLive.looking&&(hubLive.playing?hubLive.vid===null:Date.now()-(hubLive.checked||0)>60000)) resolveHubLive();
  if(hubLive.playing||hubLive.live!==false) box.hidden=hubLive.live===null&&!hubLive.playing&&!hubLive.checked; else box.hidden=true;
}
function hubLiveUrl(){ return hubLive.vid?`https://www.youtube.com/watch?v=${hubLive.vid}`:`https://www.youtube.com/channel/${hubLive.ch.split("|")[0]}/live`; }
function openHubLiveYouTube(){ openLiveTiming(hubLiveUrl()); }
function hubLiveHtml(){
  const head=`<div class="hubLiveRow"><span class="hubLiveDot"></span><h4 style="margin:0">Live now: ${esc(hubLive.name)}</h4></div>`;
  const yt=(label,cls)=>`<button class="btn ${cls} hubLiveOpen" onclick="openHubLiveYouTube()">${label}</button>`;
  if(!hubLive.playing) return head+`<button class="btn primary hubLivePlay" style="margin-top:10px" onclick="playHubLive()">Watch here</button>`;
  if(hubLive.vid===null) return head+`<div class="liveWrap"><div class="liveFinding" style="position:absolute;inset:0;display:grid;place-items:center;color:#fff;font-size:14px">Finding the stream…</div></div><button class="btn quiet hubLiveStop" onclick="stopHubLive()">Stop stream</button>`;
  if(!hubLive.vid||!hubLive.embed) return head+`<div class="hubSessionSub" style="margin:4px 0 10px">${hubLive.vid?"The series only lets this stream play on YouTube itself, not inside other apps.":"Couldn't find the live video from here."}</div>`+yt("Watch on YouTube","primary")+` <button class="btn quiet hubLiveStop" onclick="stopHubLive()">Close</button>`;
  /* referrerpolicy: YouTube refuses to play embeds that arrive with no referrer (its "Error 153"), which an app web view can do */
  return head+`<div class="liveWrap"><iframe src="https://www.youtube.com/embed/${hubLive.vid}?autoplay=1&playsinline=1&rel=0" title="${esc(hubLive.name)} live" frameborder="0" referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div><button class="btn quiet hubLiveStop" onclick="stopHubLive()">Stop stream</button>`;
}
function playHubLive(){ hubLive.want=true; hubLive.playing=true; document.getElementById("hubLive").innerHTML=hubLiveHtml(); if(hubLive.vid===null) resolveHubLive(); }
function stopHubLive(){ hubLive.want=false; hubLive.playing=false; hubLive.vid=null; hubLive.embed=true; document.getElementById("hubLive").innerHTML=hubLiveHtml(); }
/* Results get added to data/results.js minutes after a race ends. While the hub is showing "results will show here
   once they're posted", re-fetch that one file (straight from the network, at most once a minute) and swap the
   entries in place -- no app update or reload needed. Offline or failing fetches are ignored. */
let resultsAt=0;
async function refreshResults(){
  if(Date.now()-resultsAt<60000||typeof RESULTS==="undefined") return;
  resultsAt=Date.now();
  try{
    const r=await fetch("data/results.js?t="+Date.now(),{cache:"no-store"});
    if(!r.ok) return;
    const fresh=new Function(await r.text()+";return RESULTS;")();
    if(!Array.isArray(fresh)||JSON.stringify(fresh)===JSON.stringify(RESULTS)) return;
    RESULTS.length=0; fresh.forEach(x=>RESULTS.push(x));
    if(cur&&hubMode) renderHub(); maybeWeekendRecap();
  }catch(e){}
}
/* ---- Live results ----
   For a series that publishes its results pages (GT World Challenge Europe so far), a small Netlify function
   (netlify/functions/gtwce.mjs) reads them and the hub shows the latest session within about a minute: practice,
   the qualifying class grid, the running order during the race and the final classification. An entry in data/entries.js
   switches it on with live:{round:"<the series' round slug>"}. Nothing is stored; if the function is unreachable the card just does not show. */
const liveCache={}; let liveTimer=null, liveSig="";
function liveSrc(){
  const fo=focusAt(cur); if(!fo||typeof ENTRIES==="undefined") return null; const today=localToday();
  return ENTRIES.find(x=>x.t===cur.id&&x.live&&x.d>=fo.d&&x.d<=fo.end&&daysBetween(today,x.d)<=1&&daysBetween(today,fo.end)>=-1)||null;
}
const liveData=g=>{ const c=g&&g.live&&liveCache[g.live.round]; return c?c.data:null; };
const liveRows=(g,k)=>{ const d=liveData(g); return d&&d.sessions[k]||null; };
function liveFetch(g){
  const c=liveCache[g.live.round]; if(c&&Date.now()-c.t<25000) return Promise.resolve(c.data);
  return fetch(`${fnUrl("gtwce")}?round=${encodeURIComponent(g.live.round)}`).then(r=>r.ok?r.json():null).then(d=>{ if(d&&d.sessions){ liveCache[g.live.round]={t:Date.now(),data:d}; return d; } return null; }).catch(()=>null);
}
function liveTick(){
  const g=hubMode&&cur?liveSrc():null; if(!g){ clearInterval(liveTimer); liveTimer=null; return; }
  liveFetch(g).then(d=>{ if(!d||!hubMode||cur.id!==g.t) return;
    const sig=Object.keys(d.sessions).map(k=>k+d.sessions[k].length+(d.sessions[k][0]||{}).num).join("|")+(d.runningLabel||"");
    if(sig!==liveSig){ liveSig=sig; renderHub(); if(sheetState==="shGame") renderGame(); } });
}
function liveStart(){ if(liveTimer) return; liveTick(); liveTimer=setInterval(liveTick,45000); }
/* the most recent session that has rows, newest kind first */
function liveBest(g){
  const d=liveData(g); if(!d) return null; const o=[["main-race","Race result"],["race-running",`Race running order, after ${d.runningLabel||"the latest hour mark"}`],["qualifying-combined","Qualifying: starting grid"],["free-practice-3","Practice 3: best times"],["free-practice-2","Practice 2: best times"],["free-practice-1","Practice 1: best times"]];
  const k=o.find(x=>d.sessions[x[0]]); return k?{key:k[0],title:k[1],rows:d.sessions[k[0]],at:d.fetchedAt}:null;
}
const LIVE_CLASSES=["Pro","Gold","Silver","Bronze"];
function liveCardHtml(g,chev){
  const b=liveBest(g); if(!b) return "";
  const lines=LIVE_CLASSES.map(c=>{ const r=b.rows.filter(x=>x.cls===c).slice(0,3); if(!r.length) return ""; return `<div class="lvRow"><i>${c}</i><span><b>1</b> #${esc(r[0].num)} ${esc(r[0].team)}${r.slice(1).map((x,i)=>` · <b>${i+2}</b> #${esc(x.num)}`).join("")}</span></div>`; }).join("");
  const t=b.at?new Date(b.at).toLocaleTimeString([], {hour:"numeric",minute:"2-digit"}):"";
  return `<div class="hubCard hubTap" role="button" onclick="openLiveRes()"><div class="hubCardRow"><div><h4>${esc(b.title)}</h4><div class="hubSessionSub">Official results, read ${t}. Tap for every car.</div></div>${chev}</div>${lines}</div>`;
}
let liveResCls="Pro";
function openLiveRes(){ renderLiveRes(); showSheet("shRes"); }
function renderLiveRes(){
  const g=liveSrc()||ENTRIES.find(x=>x.t===cur.id&&x.live), b=g&&liveBest(g); if(!b) return;
  document.getElementById("rsTitle").textContent=b.title;
  document.getElementById("rsSub").textContent=`${watchSeriesName({s:g.s})} · read from the series' official results page${b.at?" at "+new Date(b.at).toLocaleTimeString([], {hour:"numeric",minute:"2-digit"}):""}. It refreshes about every minute while this screen is open, and the series can still change a result.`;
  const cls=LIVE_CLASSES.filter(c=>b.rows.some(x=>x.cls===c)); if(!cls.includes(liveResCls)) liveResCls=cls[0];
  document.getElementById("rsTabs").innerHTML=cls.map(c=>`<button class="gmTab${c===liveResCls?" on":""}" onclick="liveResCls='${c}';renderLiveRes()">${c}</button>`).join("");
  document.getElementById("rsList").innerHTML=b.rows.filter(x=>x.cls===liveResCls).map((x,i)=>`<div class="rsRow"><span class="rsPos">${i+1}</span><span class="gmNo">#${esc(x.num)}</span><span class="gmTxt"><b>${esc(x.team)}</b><small>${esc(x.drivers)}</small></span><span class="rsTime">${esc(x.time||"")}${x.gap?`<small>+${esc(x.gap)}</small>`:""}</span></div>`).join("");
}

/* ---- Pick your podium ----
   Before a race, call the top three cars in each class from the series' own entry list (data/entries.js). Picks lock at the
   race's start and are scored against data/results.js once the result is posted: 5 points for the right car in the right place,
   2 for a podium car in the wrong place, both times a long-shot multiplier: every pick banks the car's win chance (data/entries.js)
   at the moment you make it, and pays x sqrt(10 / chance%), kept between 0.5 and 3 (a 10% car pays x1, a 2% car about x2.2, a 30%
   car x0.58), then x1.25 for a pick locked in before qualifying starts or x0.75 for one made after it ends (gameTiming). Everything stays on this phone (paddock:picks, with the banked chances under "_p"); no accounts, no server.
   Results that only name the winner (or the winner and a podium, unordered) score only the places they actually settle. */
const PICK_KEY=K.picks;
const gameKey=g=>`${g.t}|${g.d}|${g.s}`;
function picksAll(){ try{ return JSON.parse(localStorage.getItem(PICK_KEY)||"{}"); }catch(e){ return {}; } }
function picksOf(g){ return picksAll()[gameKey(g)]||{}; }
const gameMult=p=>Math.min(3,Math.max(.5,Math.sqrt(10/(p>0?p:10))));
const gameExact=(p,t=1)=>Math.round(5*gameMult(p)*t), gameNear=(p,t=1)=>Math.round(2*gameMult(p)*t);
/* timing: lock a pick in before qualifying starts for +25%; picks made once qualifying is over score -25% (the grid is a big hint).
   Games with no qualifying session score at x1. The factor is stored with the pick ("_m"), like the banked win chance. */
function gameTiming(g,at){
  at=at||Date.now(); const qs=sessionsOf(TRACKS.find(x=>x.id===g.t)||cur).filter(s=>{ const sr=seriesFor(s.n); return sr&&sr.id===g.s&&kindOf(s.n)==="qualifying"&&s.d>=g.d&&s.d<=eventEnd({d:g.d,t:9}); });
  if(!qs.length) return {m:1,label:""};
  const first=Math.min(...qs.map(s=>+s.start)), last=Math.max(...qs.map(s=>+s.end));
  return at<first?{m:1.25,label:"Early bonus: +25% on every pick you lock in before qualifying starts",until:new Date(first)}:at<last?{m:1,label:"Qualifying is under way: normal points"}:{m:.75,label:"Qualifying is over: new picks score 25% less"};
}
const pickM=(g,cls,n)=>{ const v=(picksOf(g)._m||{})[cls+"|"+n]; return typeof v==="number"?v:1; };
/* win chance per car number for a class: the stored estimate, or -- once the live qualifying grid is in -- rebuilt from it
   (same model as tools/podium_odds.py: form tilt 0.5 per form point, 0.35 per grid place, 0.5% floor) */
function gameProbs(g,cls){
  const c=g.classes.find(x=>x.h===cls); if(!c) return null; const q=g.live?liveRows(g,"qualifying-combined"):null;
  if(!q||!c.cars.every(r=>typeof r[6]==="number")){ const m={}; c.cars.forEach(r=>{ if(typeof r[4]==="number") m[r[0]]=r[4]; }); return m; }
  const pos={}; let n=0; q.filter(x=>x.cls===cls).forEach(x=>{ pos[x.num]=++n; });
  const ws=c.cars.map(r=>0.5*(r[6]-0.5)-0.35*((pos[r[0]]||n+1)-1)), ex=ws.map(Math.exp), z=ex.reduce((a,b)=>a+b,0); let pr=ex.map(e=>Math.max(0.005,e/z)); const z2=pr.reduce((a,b)=>a+b,0); pr=pr.map(p=>p/z2);
  const m={}; c.cars.forEach((r,i)=>{ m[r[0]]=Math.round(pr[i]*1000)/10; }); return m;
}
function carP(g,cls,n){ const m=gameProbs(g,cls); return m&&typeof m[n]==="number"?m[n]:null; }
function pickP(g,cls,n){ const b=(picksOf(g)._p||{})[cls+"|"+n]; return typeof b==="number"?b:carP(g,cls,n); }   /* the chance banked when picked (or the current one for older picks) */
function setPickP(g,cls,n,p){ const all=picksAll(), k=gameKey(g); all[k]=Object.assign({},all[k]); const m=Object.assign({},all[k]._p), tm=Object.assign({},all[k]._m); if(p==null){ delete m[cls+"|"+n]; delete tm[cls+"|"+n]; } else { m[cls+"|"+n]=p; tm[cls+"|"+n]=gameTiming(g).m; } all[k]._p=m; all[k]._m=tm; try{ localStorage.setItem(PICK_KEY,JSON.stringify(all)); }catch(e){} }
function savePicks(g,cls,list){ if(list.length&&typeof uTrack==="function") uTrack("pick",g.s); const all=picksAll(), k=gameKey(g); all[k]=Object.assign({},all[k]); if(list.length) all[k][cls]=list; else delete all[k][cls]; try{ localStorage.setItem(PICK_KEY,JSON.stringify(all)); }catch(e){} if(typeof schedulePickReminders==="function") schedulePickReminders(false); }
const gameNum=str=>{ const m=/#(\d+)/.exec(str||""); return m?m[1]:null; };
function gameResult(g){
  /* a weekend with two races (Carrera Cup, GT America sprint weekends, IndyCar's Milwaukee doubleheader) scores the race the picks lock at (gameLock): entries that name their race (`race`) are matched to it, older ones are not */
  const R0=typeof RESULTS!=="undefined"?RESULTS:[], lk=gameLock(g), same=x=>x.t===g.t&&x.s===g.s;
  let all=R0.filter(x=>same(x)&&x.d===g.d);
  if(!all.length&&lk) all=R0.filter(x=>same(x)&&x.race===lk.n&&x.d<g.d&&daysBetween(x.d,g.d)<=7);   /* Race 2 games are keyed by the weekend's last day, its result by the first day (Adelaide 2026) */
  const r=all.some(x=>x.race)?(all.find(x=>x.race===(lk&&lk.n))||(all.length===1?all[0]:null)):(all.pop()||null); if(r) return r;   /* a lone entry also counts (an endurance race split into "hours 1-10" and "hours 11-24" is written once) */
  const race=liveRows(g,"main-race"); if(!race) return null;   /* the official classification, read live, until the permanent result is added */
  const by={}; race.forEach(x=>{ (by[x.cls]=by[x.cls]||[]).push(x); });
  return {live:true,groups:Object.keys(by).map(h=>({h,order:by[h].slice(0,5).map((x,i)=>`${i+1}. #${x.num} ${x.team} — ${x.drivers}`)}))};
}
/* the race's settled places for one class: exact[i] = car number in place i+1 when the order was published, podium = every car known to be on it */
function gamePodium(res,cls){
  const grp=res&&res.groups.find(x=>x.h.toLowerCase()===cls.toLowerCase()); if(!grp) return null;
  if(grp.order){ const exact=grp.order.slice(0,3).map(gameNum); return {exact,podium:exact.filter(Boolean)}; }
  const w=gameNum(grp.winner), rest=(grp.podium||[]).map(gameNum).filter(Boolean);
  return {exact:[w],podium:[w].concat(rest).filter(Boolean),extra:rest.length};
}
function gameScore(g){
  const res=gameResult(g); if(!res) return null; const picks=picksOf(g); let pts=0,max=0,cars=0;
  const per={};
  g.classes.forEach(c=>{ const pk=picks[c.h]; const pd=gamePodium(res,c.h); if(!pk||!pd) return; const marks=[];
    const gain=[];
    pk.forEach((n,i)=>{ const p=pickP(g,c.h,n), tm=pickM(g,c.h,n), ex=gameExact(p,tm), ne=gameNear(p,tm); let got=0;
      if(pd.exact[i]!==undefined&&pd.exact[i]!==null){ max+=ex; const ok=pd.exact[i]===n; if(ok){ got=ex; marks.push("hit"); } else if(pd.podium.includes(n)){ got=ne; marks.push("near"); } else marks.push("miss"); }
      else if(pd.podium.includes(n)){ got=ne; max+=ne; marks.push("near"); } else marks.push(pd.exact[i]===null||pd.extra!==undefined||pd.exact.length<3?"open":"miss");
      pts+=got; gain.push(got); });
    per[c.h]=marks; per[c.h+"#"]=gain; cars+=pk.length; });
  return {pts,max,per,cars,res};
}
/* the entry list for the weekend in focus (null when we have none, or it is not time yet) */
function gameNow(){
  const fo=focusAt(cur); if(!fo||typeof ENTRIES==="undefined"||daysBetween(localToday(),fo.d)>goDays()) return null;
  const gs=ENTRIES.filter(x=>x.t===cur.id&&x.d>=fo.d&&x.d<=fo.end);   /* a doubleheader has two games: show the first one still open, then the first without a result */
  return gs.find(x=>!gameResult(x)&&!gameLocked(x))||gs.find(x=>!gameResult(x))||gs[0]||null;
}
function gameLock(g){   /* when the race starts: picks freeze then (or as soon as a result exists) */
  const race=sessionsOf(TRACKS.find(x=>x.id===g.t)||cur).filter(s=>{ const sr=seriesFor(s.n); return sr&&sr.id===g.s&&kindOf(s.n)==="race"&&s.d>=g.d&&(!g.lockRace||new RegExp(g.lockRace,"i").test(s.n)); })[0];   /* lockRace: an entry that locks at a later race than the weekend's first (MotoGP: the Sunday Grand Prix, not the Sprint) */
  return race||null;
}
const gameLocked=g=>{ const l=gameLock(g); return !!gameResult(g)||(l&&l.start<=new Date()); };
let gameG=null, gameCls=null;
function gameCardHtml(g,chev){
  const sc=gameScore(g), pk=picksOf(g), done=g.classes.filter(c=>(pk[c.h]||[]).length===3).length, locked=gameLocked(g), lock=gameLock(g);
  const line=sc&&sc.max>0?`You scored <b>${sc.pts}</b> of ${sc.max} possible points.`:locked?(done?"Picks are locked. Your score comes after the race.":"The race has started, so picks are closed."):done?`${g.classes.length>1?`${done} of ${g.classes.length} classes picked`:"Your podium is picked"}${lock?` · locks at the start of the race, ${fmtWhen(lock.start,cur.tz)}`:""}`:(g.classes.length>1?"Call the top three in each class before the race.":"Call the podium before the race.")+" Scored against the real result.";
  return `<div class="hubCard hubTap" role="button" onclick="openGame()"><div class="hubCardRow"><div><h4>Pick your podium</h4><div class="hubSessionSub">${line}</div></div>${chev}</div></div>`;
}
function openGame(){
  const g=gameNow(); if(!g) return; gameG=g; gameSel=null; if(!gameCls||!g.classes.some(c=>c.h===gameCls)) gameCls=g.classes[0].h; renderGame(); showSheet("shGame",champOf(g.s));
}
/* "Fuoco +2": a car's first driver and how many share it */
function shortWho(r,sid){ const d=String(entryWho(r,sid).driver||r[1]).split(/\s*\/\s*/).map(x=>x.trim().split(" ").slice(-1)[0]); return d.length>1?`${d[0]} +${d.length-1}`:d[0]; }
/* Classic: your picks stand on the podium, with one list of cars under it; after the race, what each earned and how it finished (approved by the owner, Dec 23 2026) */
function renderGameLit(g){
  const put=(id,h)=>{ document.getElementById(id).innerHTML=h; }, locked=gameLocked(g), sc=gameScore(g), lock=gameLock(g), pk=picksOf(g), c=g.classes.find(x=>x.h===gameCls), mine=pk[c.h]||[], find=n=>c.cars.find(r=>r[0]===n), t=TRACKS.find(x=>x.id===g.t)||cur, nth=["1st","2nd","3rd"];
  const marks=sc&&sc.per[c.h]||[], gain=sc&&sc.per[c.h+"#"]||[], pd=sc&&gamePodium(sc.res,c.h), pts=n=>`${n} point${n===1?"":"s"}`, thing=SOLO_SERIES.test(g.s)?"driver":"car", full=g.classes.filter(x=>(pk[x.h]||[]).length===3).length;
  put("gmTitle",sc&&sc.cars?`${pts(sc.pts)} at ${esc(t.short)}`:sc?`The podium at ${esc(t.short)}`:"Pick your podium");
  put("gmSub",esc(`${watchSeriesName({s:g.s})}${g.label?", "+g.label:""}, `+(sc&&sc.cars?`out of a possible ${sc.max}.`:sc?"the official result.":locked?`${t.short}. Picks are locked, and your score comes after the race.`:`${t.short}. ${g.classes.length>1&&full?`${full} of ${g.classes.length} classes picked. `:""}Picks lock when the race starts${lock?`, ${fmtWhen(lock.start,t.tz).replace(" · "," at ")}`:""}.`)));
  const tabs=document.getElementById("gmTabs"); tabs.hidden=g.classes.length<2; put("gmTabs",g.classes.map(x=>`<button class="gmTab${x===c?" on":""}" onclick="gameCls='${x.h}';gameSel=null;renderGame()">${esc(x.h)}</button>`).join(""));
  const line="M20 132H132V92H244V152H355", steps=[[188,92],[76,132],[299,152]].map(([x,y],i)=>{ const n=mine[i], r=n&&find(n), say=(dy,size,s,more="")=>`<text x="${x}" y="${y+dy}" text-anchor="middle" font-size="${size}"${more}>${esc(s)}</text>`;
    return (r?say(-32,(i?46:58)*(n.length>2?.8:1),n,' font-weight="600" letter-spacing="-2"')+say(-12,14,shortWho(r,g.s)):say(-16,15,locked?"No pick":`Tap a ${thing}`,' opacity=".8"'))+say(26,15,marks[i]?marks[i]==="open"?"Result to come":(gain[i]?"+":"")+pts(gain[i]||0):nth[i]); }).join("");
  put("gmSlots",`<div class="gmPod"><svg viewBox="0 0 375 192" aria-hidden="true"><path class="halo" d="${line}"/><path class="draw" d="${line}"/>${steps}</svg>${[112,0,224].map((x,i)=>{ const n=mine[i], r=n&&find(n); return `<button class="gmStep${gameSel===i&&n?" sel":""}" style="left:${((20+x)/3.75).toFixed(2)}%" ${locked||(!n&&gameSel===null)?"disabled":""} aria-label="${esc(nth[i]+": "+(r?r[0]+" "+r[1]+(locked?"":", tap to move it"):"empty"))}" onclick="gameSlot(${i})"></button>`; }).join("")}</div>${!locked&&gameSel!==null&&mine[gameSel]?`<button class="gmOut" onclick="gameDrop(${gameSel})">Take ${esc(mine[gameSel])} off the podium</button>`:""}`);
  if(sc){ const row=(n,i)=>{ const r=find(n)||[n,""], at=mine.indexOf(n); return `<div class="litRow">${i===null?"":`<i class="gmAt">${i+1}</i>`}<span><b>${esc(r[0])}${r[1]?", "+esc(r[1]):""}</b><small>${i===null?"Also on the podium. ":""}${at<0?mine.length?"Not in your picks":"":at===i?"You had this one right":`You had it ${nth[at]}`}</small></span></div>`; };
    put("gmList",pd?`<h4>How it finished</h4><div class="litBox">${pd.exact.map((n,i)=>n?row(n,i):"").join("")}${pd.extra?pd.podium.slice(1).map(n=>row(n,null)).join(""):""}</div>`:`<p>The result for this class is not in yet.</p>`);
  } else { const tm=gameTiming(g), probs=gameProbs(g,c.h)||{}, cars=c.cars.slice().sort((a,b)=>(probs[b[0]]||0)-(probs[a[0]]||0)), last=d=>/\//.test(d)?d.split(/\s*\/\s*/).map(x=>x.trim().split(" ").slice(-1)[0]).join(", "):d;
    put("gmList",`${locked?"":`<p>Favorites first. Long shots are worth more.${tm.label?" "+esc(tm.label)+".":""}</p>`}<div class="litBox">${cars.map(r=>{ const at=mine.indexOf(r[0]), p=probs[r[0]]; return `<button class="litRow" ${locked?"disabled":""} aria-pressed="${at>=0}" onclick="gamePick('${r[0]}')"><b class="gmN">${esc(r[0])}</b><span><b>${esc(r[1])}</b><small>${esc(last(String(r[2]||"")))}</small></span>${at>=0?`<i class="gmAt">${at+1}</i>`:typeof p==="number"?`<i>${gameExact(p,tm.m)} pts<small>${p<10?p.toFixed(1):Math.round(p)}% to win</small></i>`:""}</button>`; }).join("")}</div>`); }
  put("gmFoot",`<div class="litLinks"><button onclick="openPoints()">How points work</button></div>${esc(g.asOf)}${sc?"":" "+esc(g.oddsAsOf||"The win chances are our own estimate.")}<div class="gmLinks">${accountButtons(g)}</div>${gameRecordHtml(true)}`);
}
function renderGame(){
  const g=gameG; if(!g) return; if(isClassic()) return renderGameLit(g); const locked=gameLocked(g), sc=gameScore(g), lock=gameLock(g), pk=picksOf(g), c=g.classes.find(x=>x.h===gameCls), mine=pk[c.h]||[];
  document.getElementById("gmTitle").textContent=`${watchSeriesName({s:g.s})}: pick your podium`;
  document.getElementById("gmSub").textContent=sc?`Scored against the official result: ${sc.pts} of ${sc.max} points.`:locked?"Picks are locked.":`Tap ${g.classes.length>1?"cars":"drivers"} to fill 1st, 2nd and 3rd${g.classes.length>1?" in each class":""}. Picks lock at the start of the race${lock?`, ${fmtWhen(lock.start,cur.tz)}`:""}.${gameTiming(g).label?" "+gameTiming(g).label+".":""}`;
  const tabsEl=document.getElementById("gmTabs"); tabsEl.hidden=g.classes.length<2;
  tabsEl.innerHTML=g.classes.map(x=>{ const n=(pk[x.h]||[]).length; return `<button class="gmTab${x.h===gameCls?" on":""}" onclick="gameCls='${x.h}';gameSel=null;renderGame()">${esc(x.h)}${n?`<i>${n}/3</i>`:""}</button>`; }).join("");
  const pd=sc&&gamePodium(sc.res,c.h), marks=(sc&&sc.per[c.h])||[], find=n=>c.cars.find(r=>r[0]===n);
  document.getElementById("gmSlots").innerHTML=[0,1,2].map(i=>{ const n=mine[i], r=n&&find(n), mk=marks[i]; return `<button class="gmSlot${n?" full":""}${mk?" "+mk:""}${gameSel===i&&n?" sel":""}" ${locked||(!n&&gameSel===null)?"disabled":""} onclick="gameSlot(${i})"><b>${i+1}</b><span>${r?`<strong>#${esc(r[0])}</strong> ${esc(r[1])}`:"Empty"}</span>${mk?`<em>${mk==="open"?"?":"+"+(((sc&&sc.per[c.h+"#"])||[])[i]||0)}</em>`:n&&!locked?`<em>${gameExact(pickP(g,c.h,n),pickM(g,c.h,n))} pts</em><i class="gmX" role="button" aria-label="Remove this pick" onclick="event.stopPropagation();gameDrop(${i})">\u2715</i>`:""}</button>`; }).join("");
  const real=pd?`<div class="gmReal"><b>Official result</b> ${pd.exact.map((n,i)=>n?`${i+1}. #${n}`:`${i+1}. not listed`).join(" · ")}${pd.extra?` · also on the podium: ${pd.podium.slice(1).map(n=>"#"+n).join(", ")}`:""}</div>`:sc?`<div class="gmReal">The result for this class is not in yet.</div>`:"";
  const tm0=gameTiming(g).m, probs=gameProbs(g,c.h)||{}, gridOn=!!(g.live&&liveRows(g,"qualifying-combined")&&c.cars.every(r=>typeof r[6]==="number")), hasP=c.cars.some(r=>typeof r[4]==="number"), cars=hasP?c.cars.slice().sort((a,b)=>(probs[b[0]]||0)-(probs[a[0]]||0)):c.cars;
  const note=hasP?`<div class="gmNote"><b>Win chances, favourites first.</b> ${esc(gridOn?"Rebuilt from the official class grid, live from the series' qualifying result: starting position now drives the chances.":(g.oddsAsOf||"Our own estimate."))} A form guide, not betting odds or a prediction: it knows nothing about balance of performance, weather or strategy. Longer shots score more, early picks score more, and each pick keeps the chance and bonus it had when you made it.</div>`:"";
  document.getElementById("gmList").innerHTML=real+note+cars.map(r=>{ const at=mine.indexOf(r[0]), p=probs[r[0]]; return `<button class="gmCar${at>=0?" picked":""}" ${locked?"disabled":""} onclick="gamePick('${r[0]}')"><span class="gmNo">#${esc(r[0])}</span><span class="gmTxt"><b>${esc(r[1])}</b><small>${esc([r[2],r[3]].filter(Boolean).join(" · "))}</small>${gridOn?(()=>{ const q=liveRows(g,"qualifying-combined").filter(x=>x.cls===c.h), i=q.findIndex(x=>x.num===r[0]); return `<small class="gmWhy">${i>=0?"Qualified "+(i+1)+" of "+q.length+" in class":"No qualifying time"}</small>`; })():(r[5]?`<small class="gmWhy">${esc(r[5])}</small>`:"")}</span>${typeof p==="number"?`<span class="gmOdds"><b>~${p<10?p.toFixed(1):Math.round(p)}%</b><small>${gameLine(p)} · worth ${gameExact(p,tm0)}</small></span>`:""}${at>=0?`<em>${at+1}</em>`:""}</button>`; }).join("");
  document.getElementById("gmFoot").innerHTML=esc(g.asOf)+`<div class="gmLinks"><button class="btn quiet gmHow" onclick="openPoints()">How points work</button>${accountButtons(g)}</div>`+gameRecordHtml();
}
/* a win chance as a US money line, like a sportsbook would post it (fair line, no margin) */
function gameLine(p){ const f=p/100, v=f>=.5?-100*f/(1-f):100*(1-f)/f, a=Math.abs(v), r=a<1000?Math.round(a/5)*5:Math.round(a/50)*50; return (v<0?"-":"+")+r; }
function gamePick(n){
  const g=gameG; if(!g||gameLocked(g)) return; const list=(picksOf(g)[gameCls]||[]).slice(), at=list.indexOf(n);
  if(at>=0){ list.splice(at,1); setPickP(g,gameCls,n,null); } else if(list.length<3){ list.push(n); setPickP(g,gameCls,n,carP(g,gameCls,n)); } else { toast("You have three. Tap one of them again in the list to take it out."); return; }
  savePicks(g,gameCls,list); if(typeof acctAfterPick==="function") acctAfterPick(g,gameCls); renderGame(); if(hubMode) renderHub();
}
let gameSel=null;   /* the filled slot picked up to be moved: tap another slot to swap (or an empty one to move there), tap it again to put it down */
function gameSlot(i){
  const g=gameG; if(!g||gameLocked(g)) return; const list=(picksOf(g)[gameCls]||[]).slice();
  if(gameSel===null){ if(list[i]===undefined) return; gameSel=i; toast("Tap another slot to move it there"); renderGame(); return; }
  if(gameSel===i){ gameSel=null; renderGame(); return; }
  const item=list[gameSel]; if(i<list.length){ list[gameSel]=list[i]; list[i]=item; } else { list.splice(gameSel,1); list.push(item); }
  gameSel=null; savePicks(g,gameCls,list); if(typeof acctAfterPick==="function") acctAfterPick(g,gameCls); renderGame(); if(hubMode) renderHub();
}
function gameDrop(i){ gameSel=null; const g=gameG; if(!g||gameLocked(g)) return; const list=(picksOf(g)[gameCls]||[]).slice(), gone=list.splice(i,1)[0]; setPickP(g,gameCls,gone,null); savePicks(g,gameCls,list); if(typeof acctAfterPick==="function") acctAfterPick(g,gameCls); renderGame(); if(hubMode) renderHub(); }
/* your season: every weekend you played in a calendar year, all series together, with a running total (the Home screen card and the
   bottom of the picker sheet). Counts only weekends that have a result; picks on this phone only. */
function gameSeason(year){
  const rows=[]; if(typeof ENTRIES==="undefined") return {rows,pts:0,max:0,winners:0};
  ENTRIES.filter(g=>g.d.slice(0,4)===String(year)).forEach(g=>{ const sc=gameScore(g); if(!sc||!sc.cars) return; const t=TRACKS.find(x=>x.id===g.t);
    const winners=g.classes.reduce((n,c)=>n+(((sc.per[c.h]||[])[0]==="hit")?1:0),0);
    rows.push({g,sc,winners,name:`${t?t.short:g.t} · ${watchSeriesName({s:g.s})}`}); });
  rows.sort((a,b)=>b.g.d.localeCompare(a.g.d));
  return {rows,pts:rows.reduce((n,r)=>n+r.sc.pts,0),max:rows.reduce((n,r)=>n+r.sc.max,0),winners:rows.reduce((n,r)=>n+r.winners,0)};
}
/* ---- Weekend recap (Nov 2026): one sheet for a whole race weekend, every series you follow that raced anywhere: the top 5 of each class, how
   your Pick your podium picks scored, and the championship picture from the standings (What to watch is a preview, so it is not used). A card on the Race Day hub (14 days after a weekend with results)
   and on Home (7 days; the x dismisses it); a notification on Monday morning points to it (scheduleRecapPush). ---- */
const RECAP_WINDOW=14, RECAP_HOME_DAYS=9;   /* the Weekend recap card shows Monday and Tuesday only (renderRecapHome), for a weekend that ended in the last 9 days */
const sunOf=d=>{ const x=new Date(d+"T12:00:00Z"); x.setUTCDate(x.getUTCDate()+((7-x.getUTCDay())%7)); return x.toISOString().slice(0,10); };   /* the Sunday that ends the weekend's week */
function recapResults(t,e){ if(typeof RESULTS==="undefined") return []; const end=eventEnd(e); return RESULTS.filter(r=>{ if(r.t!==t.id||r.d<e.d||r.d>end) return false; const sr=SERIES.find(x=>x.id===r.s); return !sr||eventOfSession(t,r,sr)===e; }); }   /* of two events on the same days, only the one the series races in */
function recapChampFor(sid){ return CHAMPS.find(c=>c.guide===sid||c.id===sid)||null; }
function recapWas(t,e){ let stamped=false; try{ stamped=typeof ppLoad==="function"&&ppLoad().stamps.some(s=>ppAt(t,e,s)); }catch(x){} return {stamped,going:isGoing(t,e)}; }
function recapGames(t,e,sid){
  if(typeof ENTRIES==="undefined") return []; const end=eventEnd(e);
  return ENTRIES.filter(g=>g.t===t.id&&g.d>=e.d&&g.d<=end&&(!sid||g.s===sid)).map(g=>({g,sc:gameScore(g)})).filter(x=>x.sc&&x.sc.cars>0);
}
/* every (track, event, result) of that week that matters to you: a series you follow, or a weekend you were at or marked */
function recapItems(sun,firstTrack){
  const out=[], order=orderedChamps().map(c=>c.id);
  TRACKS.forEach(t=>(t.events||[]).forEach(e=>{ if(/test/i.test(e.s||"")||sunOf(eventEnd(e))!==sun) return; const was=recapWas(t,e);
    recapResults(t,e).forEach(r=>{ const c=recapChampFor(r.s); if((c&&followed(c))||was.stamped||was.going||(firstTrack&&t.id===firstTrack)) out.push({t,e,r,c}); }); }));
  out.sort((a,b)=>((firstTrack&&b.t.id===firstTrack)-(firstTrack&&a.t.id===firstTrack))||((a.c?order.indexOf(a.c.id)+(a.c.optIn?100:0):99)-(b.c?order.indexOf(b.c.id)+(b.c.optIn?100:0):99)));
  return out;
}
function recapTop(g,n){ const list=(g.order&&g.order.length)?g.order.slice(0,n):[g.winner?"Winner: "+g.winner:""].concat(g.podium||[]).filter(Boolean).slice(0,n); return list; }
/* the story of the race itself, from published data only: the winner's line, and the championship picture the standings give afterwards (What to watch is a preview, so it is not used here) */
function recapStory(it){
  const std=standingsFor(it.r.s); if(!std||!(std.classes||[]).length) return null;
  const yr=(it.r.d||"").slice(0,4); if(!(std.asOf||"").includes(yr)) return null;
  const rows=std.classes.slice(0,2).map(c=>{ const r=c.rows||[]; if(!r.length) return null; const gap=(r[1]&&typeof r[0].pts==="number"&&typeof r[1].pts==="number")?r[0].pts-r[1].pts:null;
    return {h:c.h,lead:r[0].who,gap,second:r[1]&&r[1].who,pts:r[0].pts}; }).filter(Boolean);
  return rows.length?{rows,asOf:std.asOf}:null;
}
const recapShort=w=>String(w||"").replace(/\s*\([^)]*\)\s*$/,"");
function recapFinish(g,cls,n){   /* where car #n finished in the class's published order: {pos, of} or null */
  const grp=g.res.groups.find(x=>x.h.toLowerCase()===cls.toLowerCase()); if(!grp) return null;
  if(grp.order){ const i=grp.order.findIndex(l=>gameNum(l)===n); return i>=0?{pos:i+1,of:grp.order.length}:{pos:null,of:grp.order.length}; }
  const w=gameNum(grp.winner); if(w===n) return {pos:1,of:0}; return (grp.podium||[]).map(gameNum).includes(n)?{pos:"podium",of:0}:null;
}
/* an entry row is [number, team, drivers, ...] for crew series but [number, driver, team, ...] for single-driver series (F1, MotoGP, NASCAR): who is the driver and who is the team */
const SOLO_SERIES=/^(f1|f2|f3|f1academy|motogp|moto2|moto3|nascar|oreilly|trucks|indycar)$/;
function entryWho(car,sid){ const solo=SOLO_SERIES.test(sid||"")&&!/ \/ /.test(String(car[2]||"")); return solo?{driver:car[1],team:car[2]}:{driver:car[2],team:car[1]}; }
const recapFinText=f=>f?(typeof f.pos==="number"?`finished ${f.pos}${["th","st","nd","rd"][(f.pos%100>10&&f.pos%100<14)?0:Math.min(f.pos%10,4)%4]}`:f.pos==="podium"?"finished on the podium":f.of?`outside the top ${f.of}`:""):"";
function recapPicksHtml(it){   /* your three picks per class, each on its own row: greyed when it scored nothing, highlighted with its points when it did */
  const games=recapGames(it.t,it.e,it.r.s); if(!games.length) return ""; const nth=["1st","2nd","3rd"];
  const names=r=>{ const d=String(r[2]||"").split(/\s*\/\s*/).filter(Boolean); return d.length<=2?d.join(" / "):d.map(x=>x.trim().split(" ").slice(-1)[0]).join(" / "); };
  return games.map(({g,sc})=>{
    const label=g.label?` · ${esc(g.label)}`:"";
    return `<div class="rcpPicks"><b>Your picks${label}: ${sc.pts} point${sc.pts===1?"":"s"}</b>${g.classes.filter(c=>(picksOf(g)[c.h]||[]).length).map(c=>{
      const pk=picksOf(g)[c.h]||[], gain=sc.per[c.h+"#"]||[], per=sc.per[c.h]||[];
      const rows=pk.map((n,i)=>{ const car=c.cars.find(r=>r[0]===n), got=gain[i]||0, open=per[i]==="open", fin=recapFinText(recapFinish(sc,c.h,n));
        return `<div class="rcpPk ${got>0?"won":"none"}"><span class="rcpSlot">${nth[i]}</span><span class="rcpCar"><b>${car?esc(names([0,0,entryWho(car,g.s).driver])):"#"+esc(n)}</b><i>#${esc(n)}${car?" · "+esc(entryWho(car,g.s).team):""}${fin?` · <u>${fin}</u>`:""}</i></span><span class="rcpRes">${got>0?`<b>+${got}</b> pts`:open?"not settled":"0 pts"}</span></div>`; }).join("");
      return `<div class="rcpCls">${g.classes.length>1?`<i class="rcpClsH">${esc(c.h)}</i>`:""}${rows}</div>`; }).join("")}</div>`; }).join("");
}
function recapSection(it){
  const nm=watchSeriesName(it.r)||it.r.event, story=recapStory(it), sprint=/sprint/i.test(it.r.event||""), rn=it.r.race||it.r.event||"";
  const sub=rn&&rn!==nm?rn.replace(/\s*-\s*(Formula 1|Porsche Carrera Cup|F1 Academy|O'Reilly Auto Parts Series|(?:Craftsman|FedEx Freight) Truck Series)\s*$/i,""):"";
  return `<div class="rcpGame"><div class="rcpHead"><b>${esc(nm)}${sprint&&!/sprint/i.test(sub)?" · Sprint":""}</b><span>${esc(it.t.short)}</span></div>
    ${sub?`<div class="rcpSub">${esc(sub)}</div>`:""}
    ${it.r.groups.map(g=>`<div class="rcpCls2"><h5>${esc(g.h)}</h5>${recapTop(g,5).map(l=>`<div class="rcpRow">${esc(String(l))}</div>`).join("")}</div>`).join("")}
    ${recapPicksHtml(it)}
    ${story?`<div class="rcpStory"><h5>Championship</h5>${story.rows.map(x=>`<p><b>${esc(story.rows.length>1?x.h+": ":"")}${esc(recapShort(x.lead))}</b> leads${x.gap!==null?` by ${x.gap} point${x.gap===1?"":"s"} over ${esc(recapShort(x.second))}`:""}.</p>`).join("")}<p class="rcpAsOf">${esc(story.asOf)}</p></div>`:""}</div>`;
}
function recapSpan(items){ const ds=items.map(i=>i.e.d).sort(), last=items.map(i=>eventEnd(i.e)).sort().pop(); return fmtRange({d:ds[0],t:daysBetween(ds[0],last)+1}); }
/* the weekend's results that matter to you, and what your picks in them scored */
function recapPoints(sun,firstTrack){
  const items=recapItems(sun,firstTrack), seen=new Set(), games=[]; items.forEach(it=>recapGames(it.t,it.e,it.r.s).forEach(x=>{ const k=gameKey(x.g); if(!seen.has(k)){ seen.add(k); games.push(x); } }));
  return {items,games,pts:games.reduce((n,x)=>n+x.sc.pts,0),max:games.reduce((n,x)=>n+x.sc.max,0)};
}
function recapHtml(sun,firstTrack){
  const items=recapItems(sun,firstTrack); if(!items.length) return `<div class="mkick">Weekend recap</div><h3 id="infoTitle">Nothing to show yet</h3><p class="plRules">Results for this weekend are not in yet. They appear here as they are published.</p><div class="rcpBtns"><button class="btn quiet" onclick="closeInfo()">Close</button></div>`;
  if(isClassic()) return litWeek(sun,firstTrack); const {games,pts,max:mx}=recapPoints(sun,firstTrack), y=+sun.slice(0,4), st=gameSeason(y);
  const nx=(()=>{ const c=items[0].c; return c?allOrderOf(c).find(x=>x.e.d>sun):null; })();
  return `<div class="mkick">Weekend recap</div><h3 id="infoTitle">${esc(recapSpan(items))}</h3>
    <p class="plRules">${items.length} result${items.length===1?"":"s"} from the series you follow.${games.length?` Your picks scored <b>${pts}</b> of ${mx} this weekend${st.rows.length>1?`, and <b>${st.pts}</b> in ${y}`:""}.`:""}</p>
    ${items.map(recapSection).join("")}
    ${nx?`<p class="plRules rcpSeason">Next up: <b>${esc(nx.t.short)}</b>, ${esc(fmtRange(nx.e))}.</p>`:""}
    <div class="rcpBtns"><button class="btn primary" onclick="shareRecap('${sun}')">Share</button><button class="btn quiet" onclick="shareRecapCard('${sun}')">Share card</button><button class="btn quiet" onclick="closeInfo();playFrom('home')">My picks</button></div>`;
}
function openWkRecap(sun,firstTrack){
  document.getElementById("infoBody").innerHTML=recapHtml(sun,firstTrack||null);
  const it=recapItems(sun,firstTrack||null)[0]; openInfo(it&&rcSid(it.r.s));
}
function recapText(sun){
  const items=recapItems(sun,null), lines=[`Race weekend recap · ${items.length?recapSpan(items):sun}`];
  items.forEach(it=>{ lines.push(`${watchSeriesName(it.r)||it.r.event} · ${it.t.short}`); it.r.groups.slice(0,4).forEach(g=>{ const l=recapTop(g,3); if(l.length) lines.push(`${g.h}: `+l.map(x=>String(x).replace(/^Winner:\s*/,"")).join("; ")); }); });
  return lines.join("\n");
}
function shareRecap(sun){ shareText("Weekend recap",recapText(sun)); }
async function shareRecapCard(sun){
  toast("Making your card…"); const blob=await cardRecap(sun).then(c=>c&&rlBlob(c)).catch(()=>null); if(!blob){ toast("Could not make the card"); return; }
  const file=new File([blob],"trackside-pass-recap.png",{type:"image/png"});
  try{ if(navigator.canShare&&navigator.canShare({files:[file]})){ await navigator.share({files:[file],title:"Weekend recap"}); return; } }catch(x){ if(x&&x.name==="AbortError") return; }
  const a=document.createElement("a"); a.href=URL.createObjectURL(blob); a.download="trackside-pass-recap.png"; document.body.appendChild(a); a.click(); a.remove(); toast("Card saved");
}
/* the most recent weekend (within `days`) with results that matter to you, as {sun, items} */
function recapLatest(days,firstTrack){
  const today=localToday(), suns=new Set();
  TRACKS.forEach(t=>(t.events||[]).forEach(e=>{ if(/test/i.test(e.s||"")) return; const end=eventEnd(e); if(end>=today||daysBetween(end,today)>days) return; if(recapResults(t,e).length) suns.add(sunOf(end)); }));
  for(const s of [...suns].sort().reverse()){ const items=recapItems(s,firstTrack); if(items.length) return {sun:s,items}; }
  return null;
}
function hubRecapCard(c){
  const e=(cur.events||[]).filter(x=>!/test/i.test(x.s||"")&&eventEnd(x)<localToday()&&daysBetween(eventEnd(x),localToday())<=RECAP_WINDOW&&recapResults(cur,x).length).sort((a,b)=>b.d.localeCompare(a.d))[0];
  if(!e||c.live) return ""; const sun=sunOf(eventEnd(e)), n=recapItems(sun,cur.id).length;
  return `<div class="hubCard hubTap" role="button" onclick="openWkRecap('${sun}','${cur.id}')"><div class="hubCardRow"><div><h4>Weekend recap</h4><div class="hubSessionName">${esc(e.e)}</div><div class="hubSessionSub">${n} result${n===1?"":"s"} from your series: top 5, your picks and championship picture. Tap to open.</div></div>${c.chev}</div></div>`;
}
function recapHomeList(){ try{ return JSON.parse(LSget(K.recapHome,"[]"))||[]; }catch(x){ return []; } }
function dismissRecapHome(k){ LSset(K.recapHome,JSON.stringify(recapHomeList().concat(k).slice(-40))); renderRecapHome(); }
function renderRecapHome(){
  const el=document.getElementById("wkRecap"); if(!el) return; const dow=new Date(localToday()+"T12:00:00").getDay(), lt=(dow===1||dow===2)?recapLatest(RECAP_HOME_DAYS,null):null;   /* the Weekend recap card: Monday and Tuesday only */
  if(!lt||recapHomeList().includes(lt.sun)||document.querySelector("#hero .ltHome h2")){ el.innerHTML=""; return; }   /* Classic's Home recap has its own row for it */
  if(isClassic()){ el.innerHTML=`<div class="litBox ltWk">${rcRow(`<span><b>Your weekend recap</b><small>${esc(recapSpan(lt.items))}</small></span>`,`openWkRecap('${lt.sun}')`)}<button class="wkRecapX" aria-label="Dismiss this recap" onclick="dismissRecapHome('${lt.sun}')">&times;</button></div>`; return; }
  const names=[...new Set(lt.items.map(i=>i.t.short))].slice(0,3).join(", ");
  el.innerHTML=`<div class="wkRecapCard"><button class="wkRecapBtn" onclick="openWkRecap('${lt.sun}')"><span class="kick">Weekend recap</span><b>${esc(recapSpan(lt.items))}</b><small>${esc(names)} · ${lt.items.length} result${lt.items.length===1?"":"s"}, your picks and championship picture</small></button><button class="wkRecapX" aria-label="Dismiss this recap" onclick="dismissRecapHome('${lt.sun}')">&times;</button></div>`;
}
/* ---- Offline readiness (Nov 2026): the service worker saves the app and every track's map on the first visit (sw.js). This looks in the
   phone's cache and says whether it is all there, so you know before you drive to the track. The live results and the weather still need signal. ---- */
let offState=null, offAt=0, offBusy=null;
function offlineCheck(force){
  if(offBusy) return offBusy; if(!force&&offState&&Date.now()-offAt<15000) return Promise.resolve(offState);
  offBusy=(async()=>{
    const st={total:TRACKS.length,maps:0,shell:false,sw:!!(navigator.serviceWorker&&navigator.serviceWorker.controller),thisMap:false,none:false};
    try{
      if(!window.caches){ st.none=true; return st; }
      const ks=(await caches.keys()).filter(k=>k.startsWith("paddock-")&&k!=="paddock-fonts"); if(!ks.length){ st.none=true; return st; }
      const cache=await caches.open(ks[0]); st.shell=!!(await cache.match("js/app.js"));
      const have=await Promise.all(TRACKS.map(async t=>await cache.match("data/maps/"+t.id+".js")&&(!t.more||await cache.match("data/spots/"+t.id+".js")))); st.maps=have.filter(Boolean).length; if(cur) st.thisMap=!!have[TRACKS.indexOf(cur)];
    }catch(x){ st.none=true; }
    st.ok=!st.none&&st.shell&&st.maps>=st.total&&st.sw; return st;
  })().then(s=>{ offState=s; offAt=Date.now(); offBusy=null; return s; },()=>{ offBusy=null; return offState; });
  return offBusy;
}
function offlineLine(s){
  if(!s) return "Checking…";
  if(s.none||!s.sw) return "Not saved on this phone yet. Open the app once on Wi-Fi, then come back.";
  if(s.ok) return "The app and every track's map are saved on this phone.";
  return `${s.maps} of ${s.total} track maps saved so far.`;
}
/* No tile for this: when you mark a weekend "I'm going", or the phone shows you at a track (or you check in), the app makes sure everything is saved on the phone,
   and says so in a one-line toast (only when it had to save something, or for "I'm going"). */
let offEnsuring=false;
async function offlineEnsure(reason,t){
  if(offEnsuring||!navigator.serviceWorker) return; offEnsuring=true;
  try{
    let s=await offlineCheck(true);
    if(s.ok){ if(reason==="going") toast(`Saved for no signal: ${t?t.short:"the app"} will work offline.`); return; }
    if(s.none) { if(reason==="going") toast("Open the app once on Wi-Fi so it can save the maps for no signal."); return; }
    toast(reason==="going"?"Saving the maps so the app works with no signal…":"Saving the maps for no signal…");
    try{ const r=await navigator.serviceWorker.ready; if(r.active) r.active.postMessage({type:"topup"}); }catch(x){}
    for(let i=0;i<30;i++){ await new Promise(r=>setTimeout(r,3000)); s=await offlineCheck(true); if(s.ok){ toast("Saved: the app works with no signal."); return; } }
  } finally { offEnsuring=false; }
}
/* ---- Weekend points recap: a pop-up inside the app (no push) the first time you open it after a weekend you played has an official result.
   It shows once per game (K.recapSeen), for games whose race was within RECAP_DAYS, and only for weekends where you made picks. ---- */
const RECAP_DAYS=7; let recapShowing=false;
function recapSeenList(){ try{ return JSON.parse(LSget(K.recapSeen,"[]"))||[]; }catch(e){ return []; } }
function weekendRecapRows(){
  if(typeof ENTRIES==="undefined"||typeof RESULTS==="undefined") return []; const seen=recapSeenList(), today=localToday();
  return ENTRIES.filter(g=>!seen.includes(gameKey(g))&&daysBetween(g.d,today)<=RECAP_DAYS&&RESULTS.some(r=>r.t===g.t&&r.d===g.d&&r.s===g.s))
    .map(g=>({g,sc:gameScore(g)})).filter(x=>x.sc&&x.sc.cars>0).sort((a,b)=>a.g.d.localeCompare(b.g.d));
}
function weekendRecapHtml(rows){
  const total=rows.reduce((n,r)=>n+r.sc.pts,0), max=rows.reduce((n,r)=>n+r.sc.max,0), y=rows[rows.length-1].g.d.slice(0,4), st=gameSeason(+y), nth=["1st","2nd","3rd"];
  const word={hit:"right place",near:"on the podium",miss:"missed",open:"not settled yet"};
  const block=({g,sc})=>{ const t=TRACKS.find(x=>x.id===g.t), win=sc.res&&sc.res.groups&&sc.res.groups[0]&&(sc.res.groups[0].order?sc.res.groups[0].order[0].replace(/^\d+\.\s*/,""):sc.res.groups[0].winner);
    const cls=g.classes.filter(c=>(picksOf(g)[c.h]||[]).length).map(c=>`<div class="rcpCls">${g.classes.length>1?`<i>${esc(c.h)}</i>`:""}${(sc.per[c.h]||[]).map((m,i)=>`<span class="rcp ${m}">${nth[i]}: ${word[m]||m}${m==="hit"||m==="near"?` +${(sc.per[c.h+"#"]||[])[i]||0}`:""}</span>`).join("")}</div>`).join("");
    return `<div class="rcpGame"><div class="rcpHead"><b>${esc(t?t.short:g.t)} · ${esc(watchSeriesName({s:g.s}))}</b><span>${sc.pts} of ${sc.max}</span></div>${win?`<small>Winner: ${esc(win)}</small>`:""}${cls}</div>`; };
  return `<div class="mkick">Race weekend recap</div><h3 id="infoTitle">You scored ${total} point${total===1?"":"s"}</h3><p class="plRules">${rows.length>1?`Across ${rows.length} races, out of ${max} possible.`:`Out of ${max} possible.`} Scored against the official result.</p>${rows.map(block).join("")}
    <p class="plRules rcpSeason">Your ${y} season: <b>${st.pts}</b> points over ${st.rows.length} weekend${st.rows.length===1?"":"s"}.</p>
    <div class="rcpBtns"><button class="btn primary" onclick="closeInfo();playFrom('home')">See my season</button><button class="btn quiet" onclick="closeInfo()">Close</button></div>`;
}
function maybeWeekendRecap(){
  if(recapShowing) return; const m=document.getElementById("infoModal"), rw=document.getElementById("raceWeekModal"); if(!m||!m.hidden||(rw&&!rw.hidden)) return;
  const rows=weekendRecapRows(); if(!rows.length) return;
  recapShowing=true; try{ LSset(K.recapSeen,JSON.stringify(recapSeenList().concat(rows.map(r=>gameKey(r.g))).slice(-60))); }catch(e){}
  document.getElementById("infoBody").innerHTML=weekendRecapHtml(rows); m.hidden=false; document.body.style.overflow="hidden"; m.querySelector(".mcard").scrollTop=0;
  setTimeout(()=>{ recapShowing=false; },1000);
}

/* Breaking news (data/news.js): a pop-up the next time the app is opened, once per story, for 3 days, only for series you follow. It carries a link to a free story from a reliable source. Never a notification. */
const NEWS_KEEP_DAYS=7;      /* the pop-up shows once, for 3 days; the story stays under What to watch on the Race Day hub for a week */
function newsHtml(n,c){ return `<div class="mkick">Breaking news · ${esc(c.name)}</div><h3 id="infoTitle">${esc(n.h)}</h3><p>${esc(n.b)}</p><p class="fine"><a href="${esc(n.u)}" onclick="openLiveTiming(this.href);return false" rel="noopener">Read the full story on ${esc(n.src)}</a></p><div class="rcpBtns"><button class="btn" onclick="closeInfo()">Got it</button></div>`; }
let hubNews=[];
function openHubNews(i){ const n=hubNews[i]; if(!n) return; setInfo(newsHtml(n,CHAMPS.find(x=>x.id===n.s))); }
/* stories of the last week for the series on this hub, as rows under What to watch (empty when none) */
function hubNewsRows(sids){
  hubNews=[]; if(typeof NEWS==="undefined") return ""; const now=Date.now();
  const rows=NEWS.filter(n=>{ const c=CHAMPS.find(x=>x.id===n.s); return c&&followed(c)&&sids.includes(c.guide||c.id)&&now>=Date.parse(n.at)-36e5&&now-Date.parse(n.at)<NEWS_KEEP_DAYS*864e5; }).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
  return rows.map(n=>{ hubNews.push(n); return `<button class="hubMore hubNews" onclick="openHubNews(${hubNews.length-1})"><span><b>Breaking:</b> ${esc(n.h)}</span><i aria-hidden="true">&rsaquo;</i></button>`; }).join("");
}
const NEWS_DAYS=3;
function newsSeenList(){ try{ return JSON.parse(LSget(K.newsSeen,"[]")); }catch(e){ return []; } }
function newsDue(){
  if(typeof NEWS==="undefined") return null; const seen=newsSeenList(), now=Date.now();
  return NEWS.filter(n=>!seen.includes(n.id)&&now-Date.parse(n.at)<NEWS_DAYS*864e5&&now>=Date.parse(n.at)-36e5&&(c=>c&&followed(c))(CHAMPS.find(x=>x.id===n.s))).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))[0]||null;
}
function maybeNews(){
  const m=document.getElementById("infoModal"), rw=document.getElementById("raceWeekModal"); if(!m||!m.hidden||(rw&&!rw.hidden)||document.getElementById("obv")||!LSget(K.onboarded,"")) return;
  const n=newsDue(); if(!n) return; const c=CHAMPS.find(x=>x.id===n.s);
  try{ LSset(K.newsSeen,JSON.stringify(newsSeenList().concat(n.id).slice(-40))); }catch(e){}
  setInfo(newsHtml(n,c));
}
setTimeout(maybeNews,2500); document.addEventListener("visibilitychange",()=>{ if(!document.hidden) setTimeout(maybeNews,1200); });
/* Your season: the latest weekends in full, everything older folded by month (a year is a hundred games), and a chip per earlier year */
let gameRecYear=0;
function setGameRecYear(y){ gameRecYear=y; renderPlay(); }
function gameRecordHtml(lit){   /* lit: Classic's Podium page, one box with the season's total first */
  const now=new Date().getFullYear(), played=[...new Set((typeof ENTRIES==="undefined"?[]:ENTRIES).map(g=>+g.d.slice(0,4)).filter(y=>gameSeason(y).rows.length))], years=played.length?[...new Set([now,...played])].sort((a,b)=>b-a):[];   /* in January the new season leads, at zero, with last year one tap away */
  const y=years.includes(gameRecYear)?gameRecYear:years[0]; if(!y) return ""; const st=gameSeason(y), KEEP=4;
  const day=d=>new Date(d+"T12:00:00").toLocaleDateString("en-US",{month:"short",day:"numeric"});
  const row=r=>lit?`<div class="gmRec"><span>${esc(eventOfGame(r.g).e)}<small>${esc(watchSeriesName({s:r.g.s}).replace(/ Powered by.*/,""))}${r.g.label?", "+esc(r.g.label):""}, ${new Date(r.g.d+"T12:00:00").toLocaleDateString("en-US",{month:"long",day:"numeric"})}</small></span><b>${r.sc.pts}</b></div>`:`<div class="gmRec"><span>${esc(r.name)}${r.g.label?" · "+esc(r.g.label):""}<small>${esc(day(r.g.d))}</small></span><b>${r.sc.pts}/${r.sc.max}</b></div>`;
  const older=st.rows.slice(KEEP), months=[]; older.forEach(r=>{ const k=r.g.d.slice(0,7), m=months[months.length-1]; if(m&&m.k===k) m.rows.push(r); else months.push({k,rows:[r]}); });
  const fold=months.map(m=>`<details class="gmMonth"><summary><span>${esc(new Date(m.k+"-15T12:00:00").toLocaleDateString("en-US",{month:"long"}))} <small>${m.rows.length} game${m.rows.length===1?"":"s"}</small></span><b>${m.rows.reduce((n,r)=>n+r.sc.pts,0)} pts</b></summary>${m.rows.map(row).join("")}</details>`).join("");
  const yrs=years.length>1?`<div class="gmYears">${years.map(v=>`<button class="gmYear${v===y?" on":""}" onclick="setGameRecYear(${v})">${v}</button>`).join("")}</div>`:"";
  if(lit) return `${yrs}<div class="litBox"><div class="gmRec tot"><span>Your ${y} season<small>${st.rows.length} weekend${st.rows.length===1?"":"s"} played, ${st.winners} winner${st.winners===1?"":"s"} called</small></span><b>${st.pts} points</b></div>${st.rows.slice(0,KEEP).map(row).join("")}${fold}</div>`;
  return `<div class="gmRecs"><h4>Your ${y} season</h4>${yrs}${st.rows.slice(0,KEEP).map(row).join("")}${fold}<div class="gmRec tot"><span>Total · ${st.rows.length} game${st.rows.length===1?"":"s"} · ${st.winners} class winner${st.winners===1?"":"s"} called</span><b>${st.pts}</b></div></div>`;
}
/* Leaderboard / Account buttons (js/account.js): only once the Supabase project is configured there */
function accountButtons(g){
  if(typeof sbOn!=="function"||!sbOn()) return "";
  const started=g&&gameLock(g)&&gameLock(g).start<=new Date(), signed=typeof sbSession==="function"&&sbSession();
  return `<button class="btn quiet gmHow" onclick="openBoard()">Leaderboard</button><button class="btn quiet gmHow" onclick="openAccount()">${signed?"Account and friends":"Sign in"}</button>${signed&&started?`<button class="btn quiet gmHow" onclick="openFriendPicks('${gameKey(g)}')">Friends' picks</button>`:""}`;
}
/* "How points work": every number here is computed with the same functions that score a pick, so the page can't drift from the game */
function pointsHtml(){
  const chances=[40,30,20,10,5,2,1], trow=p=>`<tr><td>${p}%</td><td>x${gameMult(p).toFixed(2)}</td><td>${gameExact(p)}</td><td>${gameNear(p)}</td></tr>`;
  const ex=(p,t)=>gameExact(p,t);
  return `<div class="mkick">Game</div><h3 id="infoTitle">How points work</h3>
  <h4 class="ptH">1. The basics</h4>
  <p class="plRules">Before a race, call the top three in each class (the top three drivers in Formula 1) from the series' official entry list. Each pick scores on its own against the official result:</p>
  <p class="plRules"><b>5 points</b> for the right car or driver in the right place.<br><b>2 points</b> for someone who finished on the podium, but not where you put them.<br><b>0</b> for anyone else.</p>
  <h4 class="ptH">2. Long shots pay more</h4>
  <p class="plRules">Every pick keeps the win chance our model gave that car at the moment you picked it. Those 5 and 2 points are then multiplied by sqrt(10 / chance), never below x0.5 or above x3. A 10% car pays exactly x1, a favourite pays less and a long shot pays more.</p>
  <table class="ptTable"><tr><th>Win chance</th><th>Multiplier</th><th>Right place</th><th>Podium, wrong place</th></tr>${chances.map(trow).join("")}</table>
  <p class="plRules fine">The table shows picks made while qualifying is under way (normal points). The win chances are a form guide, not betting odds: they know nothing about balance of performance, weather or strategy.</p>
  <h4 class="ptH">3. Early picks pay more</h4>
  <p class="plRules">When the weekend has a qualifying session, the points are multiplied again by when you made the pick:</p>
  <table class="ptTable"><tr><th>When you lock it in</th><th>Multiplier</th></tr><tr><td>Before qualifying starts</td><td>x1.25</td></tr><tr><td>While qualifying is under way</td><td>x1</td></tr><tr><td>After qualifying has finished</td><td>x0.75</td></tr></table>
  <p class="plRules">A series with no qualifying session scores at x1.</p>
  <h4 class="ptH">4. A worked example</h4>
  <p class="plRules">You pick a 2% long shot to win before qualifying and they win: 5 x ${gameMult(2).toFixed(2)} x 1.25 = <b>${ex(2,1.25)} points</b>. Pick the 30% favourite before qualifying and they win: 5 x ${gameMult(30).toFixed(2)} x 1.25 = <b>${ex(30,1.25)} points</b>. The same favourite picked after qualifying, with the grid known: <b>${ex(30,.75)} points</b>.</p>
  <h4 class="ptH">5. The rules</h4>
  <p class="plRules"><b>Picks lock</b> at the start of the race (or as soon as a result exists) and cannot be changed after that. You can change a pick any time before, but the win chance and the timing multiplier are the ones from the moment you made the new pick.<br><b>Scored from the official result</b>, usually minutes after the flag. If the series later changes the classification (a penalty), the score updates.<br><b>Partial results:</b> if a result only names the winner, only that place is scored until the full podium is known.<br><b>Races with a sprint:</b> only the main race scores.<br><b>Your season total</b> adds every weekend you play across all series, and starts again each January. Without an account your picks and scores stay on this phone; signed in, the server scores them from the official result and they count on the leaderboards.</p>`;
}
function openPoints(){
  document.getElementById("infoBody").innerHTML=pointsHtml();
  openInfo();
}
/* Podium tab: a game opens as a sheet sliding up over this page (the same sheet the race hub uses, moved into an overlay while it is open), not by going to the race's hub first */
function gameOverOpen(){ const o=document.getElementById("gameOver"); return !!(o&&!o.hidden); }
function playNow(i){
  const g=(typeof ENTRIES==="undefined"?[]:ENTRIES)[i]; const t=g&&TRACKS.find(x=>x.id===g.t); if(!t) return;
  cur=t; gameG=g; gameSel=null; if(!gameCls||!g.classes.some(c=>c.h===gameCls)) gameCls=g.classes[0].h;
  const o=document.getElementById("gameOver"), sv=document.getElementById("shGame"); if(!o||!sv) return;
  o.appendChild(sv); sv.hidden=false; litSheet(o,champOf(g.s)); renderGame(); o.hidden=false; document.getElementById("gameBd").hidden=false; o.scrollTop=0; focusIn(o,document.getElementById("gmTitle"));
}
function closeGameOver(){
  const o=document.getElementById("gameOver"), sv=document.getElementById("shGame"), sh=document.getElementById("sheet");
  if(o) o.hidden=true; const bd=document.getElementById("gameBd"); if(bd) bd.hidden=true;
  if(sv&&sh){ sv.hidden=true; sh.appendChild(sv); }
  const on=document.querySelector(".screen.on"); if(document.querySelector("#play:is(.on,.on2)")) renderPlay(); syncHomeTabs(on?on.id:"play"); focusBack();
}
/* the Podium tab: your season, the games that are open, and what you scored */
/* the race weekend a game belongs to (the track's name when the calendar has none) */
function eventOfGame(g){ const t=TRACKS.find(x=>x.id===g.t), c=CHAMPS.find(x=>x.id===g.s), on=t.events.filter(e=>e.d<=g.d&&eventEnd(e)>=g.d); return on.find(e=>c&&inChamp(c,e))||on[0]||{e:t.short,d:g.d}; }
/* Classic's Podium page: the next game as a podium with your picks standing on it, then any other open games and your season */
function litPlay(box,games,signed){
  const today=localToday(), openAt=g=>daysBetween(today,g.d)<=goDays(), can=g=>openAt(g)&&!gameLocked(g), recent=x=>openAt(x)&&daysBetween(eventEnd(eventOfGame(x)),today)<=3, g=games.find(can)||games.find(recent)||games.find(x=>!openAt(x))||null;
  const pk=g?picksOf(g):{}, cls=g&&(g.classes.find(c=>(pk[c.h]||[]).length===3)||g.classes.find(c=>(pk[c.h]||[]).length)||g.classes[0]), mine=cls?pk[cls.h]||[]:[], done=g?g.classes.filter(c=>(pk[c.h]||[]).length===3).length:0;
  const who=n=>{ const r=cls.cars.find(x=>x[0]===n); return r?shortWho(r,g.s):""; };
  const text=[[188,220,"1st"],[76,274,"2nd"],[299,300,"3rd"]].map(([x,y,w],i)=>{ const n=mine[i], fs=(i?50:66)*(String(n||"").length>2?.8:1); return `${n?`<text x="${x}" y="${y-38}" text-anchor="middle" font-size="${fs}" class="artNum">${esc(n)}</text><text x="${x}" y="${y-15}" text-anchor="middle" font-size="14">${esc(who(n))}</text>`:""}<text x="${x}" y="${y+27}" text-anchor="middle" font-size="15">${w}</text>`; }).join("");
  litPage(document.getElementById("play"),document.getElementById("homeTabs"),g?g.s:litBase(),{lines:[{d:"M20 274H132V220H244V300H355"}],from:330,to:540,text});
  const line=x=>{ const t=TRACKS.find(q=>q.id===x.t), lk=gameLock(x), d=daysBetween(today,x.d)-goDays(), n=x.classes.length, dn=x.classes.filter(c=>(picksOf(x)[c.h]||[]).length===3).length, some=n>1&&dn?`${dn} of ${n} classes picked. `:"";
    return !openAt(x)?`Opens ${d===1?"tomorrow":"in "+d+" days"}.`:gameLocked(x)?(dn?"Picks are locked. Your score comes after the race.":"The race has started, so picks are closed."):`${some}Picks lock ${lk?`${lk.start.toLocaleDateString("en-US",{weekday:"long",timeZone:timesPref()==="mine"?undefined:t.tz})} at ${fmtTime(lk.start,t.tz)}`:"at the start of the race"}.`; };
  const nm=x=>watchSeriesName({s:x.s})+(x.label?", "+x.label:""), play=x=>`playNow(${ENTRIES.indexOf(x)})`, rest=games.filter(x=>x!==g&&(can(x)||recent(x)||(!openAt(x)&&daysBetween(today,x.d)<=30)));
  box.innerHTML=`<div class="litHero" style="${litTop(352)}"${g&&can(g)?` onclick="${play(g)}"`:""}>
      <h3>${g?esc(eventOfGame(g).e):"No race to pick yet"}</h3><p>${g?`${esc(nm(g))}${g.classes.length>1&&mine.length?", "+esc(cls.h):""}. ${esc(line(g))}`:"The next one opens when its entry list is published."}</p>
      ${g&&can(g)?`<button class="btn primary" onclick="event.stopPropagation();${play(g)}">${done===g.classes.length?"Change my picks":done||mine.length?"Finish my picks":"Make my picks"}</button>`:""}</div>
    ${rest.length?`<div class="litBox">${rest.map(x=>`<button class="litRow" ${can(x)?`onclick="${play(x)}"`:"disabled"}><span>${esc(eventOfGame(x).e)}<small>${esc(nm(x))}. ${esc(line(x))}</small></span>${can(x)?LIT_CHEV:""}</button>`).join("")}</div>`:""}
    ${gameRecordHtml(true)}
    <div class="litLinks"><button onclick="openPoints()">How points work</button>${typeof sbOn==="function"&&sbOn()&&!signed?`<button onclick="homeTab('account')">Sign in to play with friends</button>`:""}</div>`;
}
const LIT_CHEV=`<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>`;
function renderPlay(){
  if(typeof gaTabOn==="function"&&gaTabOn()&&!ga.podium) return gaRender();   /* the garage (js/garage.js, js/rolex.js): hidden, for testers */
  const box=document.getElementById("playBody"); if(!box) return; const up=document.getElementById("gaUp"); if(up) up.hidden=true;
  const y=new Date().getFullYear(), st=gameSeason(y), today=localToday(), signed=typeof sbSession==="function"&&sbSession()&&typeof sbOn==="function"&&sbOn();
  const games=(typeof ENTRIES==="undefined"?[]:ENTRIES).filter(g=>TRACKS.some(x=>x.id===g.t)&&!gameResult(g)).sort((x,z)=>x.d.localeCompare(z.d));
  const card=g=>{
    const t=TRACKS.find(x=>x.id===g.t), d=daysBetween(today,g.d), open=d<=goDays(), pk=picksOf(g), n=g.classes.length, done=g.classes.filter(c=>(pk[c.h]||[]).length===3).length, lock=gameLock(g), locked=gameLocked(g);
    const when=lock?fmtWhen(lock.start,t.tz):"";
    const line=locked?(done?"Picks are locked in. Your score comes after the race.":"The race has started, so picks are closed.")
      :!open?`Opens ${Math.max(1,d-goDays())} day${d-goDays()===1?"":"s"} from now.`
      :done===n?`${n>1?`All ${n} classes`:"Your podium"} picked${when?` · locks at the start of the race, ${esc(when)}`:""}`
      :done?`${done} of ${n} classes picked${when?` · locks ${esc(when)}`:""}`
      :`Call the podium${when?` · locks at the start of the race, ${esc(when)}`:""}`;
    const tap=open&&!locked?` onclick="playNow(${ENTRIES.indexOf(g)})"`:` disabled style="opacity:.7"`;
    return `<button class="plCard" data-s="${g.s}"${tap}><span class="plGo">${locked?"Locked":!open?"Soon":done===n?"Edit":"Pick"}</span><b>${esc(t.short)} · ${esc(watchSeriesName({s:g.s}))}${g.label?" · "+esc(g.label):""}</b><small>${esc(fmtSpan({d:g.d,t:3}))}</small><small>${line}</small></button>`;
  };
  if(isClassic()){ document.querySelector("#play .ptitle2").textContent="Pick your podium"; litPlay(box,games,signed); return; }
  litPage(document.getElementById("play"),document.getElementById("homeTabs"),litBase());
  { const tt=document.querySelector("#play .ptitle2"); if(tt) tt.textContent="Pick your podium"; }
  box.innerHTML=`<h3 class="acH">Pick your podium · ${y}</h3>
    <p class="plRules">Before each race, call the top three drivers or cars from the official entry list. Right place scores 5, a podium finisher in the wrong place 2, more for long shots and for picking early. <a href="#" onclick="openPoints();return false">How points work</a></p>
    <div class="plKick">${y} season</div>
    <div class="plTotal"><div><b>${st.pts}</b><small>points in ${y}</small></div><div><b>${st.rows.length}</b><small>weekend${st.rows.length===1?"":"s"} played</small></div></div>
    ${typeof sbOn==="function"&&sbOn()&&!signed?`<div class="acRow"><button class="btn primary acBtn" onclick="homeTab('account')">Sign in to play with friends</button></div>`:""}
    <h4 class="ptH">Games</h4>${games.length?games.map(card).join(""):`<p class="plRules">No game is open right now. The next one appears here when a race weekend is on the schedule and its entry list is published.</p>`}
    ${gameRecordHtml()}`;
}

/* ---- Race Day hub: one function per card, composed by renderHub() ----
   Each card builder reads what it needs from the shared context c = {ss, now, live, next, chev, liveAll, sid, fav, resultsHtml} and returns
   its HTML ("" when the card does not apply). The order on screen is the order they are joined in renderHub(). */
function hubSessionCard(c){
  const {ss,now,live,next,chev}=c;
  const sessCard=(tag,name,sub,isLive,tint)=>`<div class="hubCard hubTap${isLive?" liveNow":""}${tint||""}" role="button" onclick="showNowSession()"><div class="hubCardRow"><div>${tag?`<h4>${tag}</h4>`:""}<div class="hubSessionName${name.length>34?" long":""}">${esc(name)}</div><div class="hubSessionSub">${sub}</div></div>${chev}</div></div>`;
  const topName=n=>shortName(n).split(" · ").reverse().join(" ");   /* "WeatherTech Practice 1": in type this large a dot would hang at the end of a line */
  /* before the weekend: the event leads, and the first session is one line under it */
  const eventCard=fo=>{ const n=daysBetween(localToday(),fo.first.d), first=next&&next.d>=fo.first.d?next:null, wd=first&&first.start.toLocaleDateString("en-US",{timeZone:timesPref()==="mine"?undefined:cur.tz,weekday:"long"});
    return sessCard("",fo.first.e,`${esc(longRange(fo.first))}, ${n===1?"tomorrow":"in "+n+" days"}${first?`<div class="hubFirst"><span>First on track<i>: </i></span><b>${esc(topName(first.n))}</b><i>, </i><span>${wd} ${fmtTime(first.start,cur.tz)}</span></div>`:""}`+fanSub,false," lead"); };
  const fc=focusAt(cur), lead=fc&&fc.wait>0?fc:null;
  let sessionHtml;
  /* a grid walk, autograph session or other fan event that is open right now */
  const fanSub=sessionsResolved().filter(x=>x.fan&&x.start<=now&&now<x.end).map(x=>`<div class="hubFanNow">Open now: ${esc(x.n)}${x.est?"":", until "+fmtTime(x.end,cur.tz)}</div>`).join("");
  /* every session on track right now (a common-round weekend can have two or three at once) */
  const liveAll=onNowList(ss,now);
  if(live) sessionHtml=liveAll.length>1
    ? sessCard("On track now",liveAll.length+" sessions",liveAll.map(x=>esc(shortName(x.n))+" · "+(x.est?"in progress":"ends "+spanTime(x,x.end))).join("<br>")+fanSub,true)
    : sessCard("On track now",topName(live.n),(live.est?"In progress":"Ends "+spanTime(live,live.end))+fanSub,true);
  else if(next&&lead) sessionHtml=eventCard(lead);
  else if(next){ const soon=next.start-now<36e5; sessionHtml=sessCard("Next on track",topName(next.n),(soon?relTime(next.start-now):fmtWhen(next.start,cur.tz))+fanSub,false,sessTint(next.n)); }
  else {
    /* nothing left to show a countdown for: say when the next event is (the hub is the landing page, so this is
       what an off-season visit sees), or "no more sessions today" in the middle of an event weekend */
    const fo=focusAt(cur), away=fo?fo.wait:0;
    if(fo&&away<=0&&ss.length&&ss.every(x=>x.end<=now)){   /* the weekend is over but still the one on screen (until the next morning): say so, and what comes next */
      const sn=nextOfSeries(fo.first,fo.end), later=(cur.events||[]).filter(e=>e.d>fo.end).sort((a,b)=>a.d.localeCompare(b.d)), after=sn||!later.length?null:headlineOf(later.filter(e=>daysBetween(later[0].d,e.d)<=TIE_DAYS)), sName=(SERIES.find(x=>x.id===eventSid(fo.first))||{}).name||"";
      return `<div class="hubCard hubTap" role="button" onclick="showNowSession()"><div class="hubCardRow"><div><h4>Weekend complete</h4><div class="hubSessionName">${esc([...new Set(fo.group.map(e=>e.e))].join(" · "))}</div><div class="hubSessionSub">${sn?`Next ${esc(sName)} event: ${esc(sn.e.e)} at ${esc(sn.t.short)} · ${esc(fmtRange(sn.e))}`:after?`Next here: ${esc(after.e)} · ${esc(fmtRange(after))}`:"Results and your points are below."}</div></div>${chev}</div></div>`;
    }
    /* after a weekend the top card names the next event of the series that just raced (any track), not just the next one here */
    const rec=(cur.events||[]).filter(e=>eventDone(cur,e)&&daysBetween(eventEnd(e),localToday())<=14).sort((a,b)=>b.d.localeCompare(a.d))[0], sn2=fo&&away>0&&rec?nextOfSeries(rec,eventEnd(rec)):null;
    if(sn2){ const same=sn2.t.id===cur.id, n2=daysBetween(localToday(),sn2.e.d);
      return `<div class="hubCard hubTap" role="button" onclick="${same?"showNowSession()":`openTrack('${sn2.t.id}')`}"><div class="hubCardRow"><div><h4>Next event</h4><div class="hubSessionName">${esc(sn2.e.e)}</div><div class="hubSessionSub">${same?"":esc(sn2.t.short)+" · "}${esc(fmtRange(sn2.e))} · ${n2===1?"tomorrow":"in "+n2+" days"}</div></div>${chev}</div></div>`; }
    if(lead) return eventCard(lead);
    const sub=!fo?"No upcoming event listed":"No more sessions today";
    sessionHtml=`<div class="hubCard hubTap" role="button" onclick="showNowSession()"><div class="hubCardRow"><div><h4>${esc(cur.eventName||"This weekend")}</h4><div class="hubSessionSub">${sub}</div></div>${chev}</div></div>`;
  }
  return sessionHtml;
}
function hubTodayStrip(c){
  const {now}=c;
  /* today at a glance: every session and fan event today as a small strip, so overlapping series (a common-round weekend
     like Barber or Road Atlanta) are visible without opening the schedule. Tapping it opens the schedule,
     same as the session card above. */
  const trackDay=(()=>{ try{ return new Date(now).toLocaleDateString("en-CA",{timeZone:cur.tz}); }catch(e){ return localToday(); } })();   /* "today" at the track, not on the phone: an ocean away they can be different days */
  const today=sessionsResolved().filter(s=>onDay(s,trackDay)), fanN=today.filter(s=>s.fan).length, sesN=today.length-fanN, cnt=(n,w)=>n?`${n} ${w}${n>1?"s":""}`:"";
  let stripHtml="";
  if(today.length){
    const doneCount=today.filter(s=>s.end<=now).length;
    const chips=today.map(s=>{ const isLive=s.start<=now&&now<s.end, past=s.end<=now;
      const kcls=s.fan?" k-f":sessTint(s.n);
      return `<div class="hubChip${kcls}${isLive?" live":past?" past":""}"><b>${s.d===trackDay?fmtTime(s.start,cur.tz):spanTime(s,s.start)}</b><span>${esc(shortName(s.n))}</span></div>`; }).join("");
    stripHtml=`<div class="hubCard"><div class="hubTap" role="button" onclick="showNowSession()"><h4>Today</h4><div class="hubStripSub">${[cnt(sesN,"session"),cnt(fanN,"fan event")].filter(Boolean).join(", ")}${doneCount?`, ${doneCount} done`:""}</div></div><div class="hubStrip" onclick="showNowSession()">${chips}</div></div>`;
  }
  return stripHtml;
}
function hubWeatherCard(){
  let wxHtml="";
  const c=wxNow(); if(c){
    const ro=rainOutlook(), wet=ro&&(ro.state==="now"||(ro.state==="soon"&&ro.mins<=60));
    wxHtml=`<div class="hubCard hubWxRow" role="button" onclick="openWeather()"><span class="wbig">${wxIcon(c.weather_code,c.is_day)}</span><div><div class="hubWxTemp">${tv(c.temperature_2m)}°</div><div class="hubWxDesc">${esc(wxInfo(c.weather_code)[0])}${!wet&&ro?" · "+esc(ro.text||""):""}</div>${wet?`<div class="hubWxAlert">☔ ${esc(ro.text)}</div>`:""}</div></div>`;
  }
  return wxHtml;
}
/* the bottom line of the Next on track card: the weather now (tap for the forecast) and, before the weekend, "I'm going" */
function hubSessionFoot(timing){
  let w="";
  const c=wxNow(); if(c){ const ro=rainOutlook(), wet=ro&&(ro.state==="now"||(ro.state==="soon"&&ro.mins<=60));
    w=`<button class="hubFootWx${wet?" wet":""}" onclick="event.stopPropagation();openWeather()" aria-label="Weather and forecast">${wxIcon(c.weather_code,c.is_day)}<span>${tv(c.temperature_2m)}° ${esc(wxInfo(c.weather_code)[0].toLowerCase())}${wet&&ro.text?" · ☔ "+esc(ro.text.replace(/\.$/,"")):""}</span></button>`; }
  const fq=focusAt(cur), aw=fq?fq.wait:-1;
  let g=""; if(fq&&aw>0){ const yes=isGoing(cur,fq.first); g=`<button class="hubGoPill${yes?" on":""}" aria-pressed="${yes}" onclick="event.stopPropagation();hubToggleGoing()">${yes?"Going ✓":"I'm going"}</button>`; }
  if(timing&&!g) g=`<button class="hubTimingBtn" aria-label="Live timing: ${esc(timing.name)}" onclick="event.stopPropagation();openLiveTiming('${timing.url}')">Live timing</button>`;
  return w||g?`<div class="hubFoot">${w||"<span></span>"}${g}</div>`:"";
}
function hubActionTiles(){
  const spot=getSpot();
  const hasKind=k=>cur.pois.some(p=>p.k===k&&!p.del);
  const tile=(on,svg,label)=>{ const m=(on.match(/toggleMode\('(\w+)'\)/)||[])[1]; return `<button${m?` data-m="${m}"`:""}${m&&mode===m?' class="on"':""} onclick="${on}"><svg viewBox="0 0 24 24">${svg}</svg>${label}</button>`; };
  const actionsHtml=`<div class="hubActions">
    <button data-m="rest"${mode==="rest"?' class="on"':""} onclick="leaveHub();toggleMode('rest')"><svg viewBox="0 0 24 24" class="wc"><circle cx="7" cy="4.5" r="2"/><path d="M4.5 8h5v6H8.4v6H5.6v-6H4.5z"/><circle cx="17" cy="4.5" r="2"/><path d="M15 8h4l2 6h-1.7l.3 6h-5.2l.3-6H13z"/><path d="M12 3v18" stroke-width="1"/></svg>Restrooms</button>
    ${tile("leaveHub();toggleMode('food')",'<path d="M4 11h16M5 11a7 7 0 0 1 14 0M3 15h18M6 15v3h12v-3"/>',"Food")}
    ${hasKind("merch")?tile("leaveHub();toggleMode('merch')",'<path d="M8.5 3L3 6l2 4.5 2.5-1V21h9V9.5l2.5 1L21 6l-5.5-3q-1.5 2-3.5 2T8.5 3z"/>',"Merch"):""}
    ${hasKind("view")?tile("leaveHub();toggleMode('view')",'<path d="M2 12c3.2-6 16.8-6 20 0-3.2 6-16.8 6-20 0z"/><circle cx="12" cy="12" r="3"/>',"Views"):""}
    ${tile(spot?"leaveHub();routeToSpot()":"leaveHub();saveSpot()",'<path d="M6 21V4M6 5h11l-2.6 4 2.6 4H6"/>',spot?"My spot":"Save spot")}
  </div>`;
  return actionsHtml;
}
/* the series that headlines the weekend on now: the first main (not support) series you follow that races at this track's current event, in your own series order */
const HUB_SWITCH_LEAD_MIN=30;
function headlineSeries(){
  const fo=focusAt(cur); if(!fo) return null;
  const order=orderedChamps().filter(c=>!c.optIn&&followed(c)), hit=fo.group.map(e=>order.find(c=>inChamp(c,e))).filter(Boolean).sort((a,b)=>order.indexOf(a)-order.indexOf(b))[0];
  return hit?(hit.guide||hit.id):null;
}
/* which series the hub is about: the one live now, else the next one up (shared by What to watch, Standings and Live timing) */
function hubFocusSeries(c){
  const {ss,now}=c, live=onTrackNow(ss,now);
  /* "what to watch" follows the series on track (or next on track): when MX-5 Cup takes the track, its storylines are what shows.
     Starring a series (when more than one runs the same weekend) keeps that series showing even while another is on track.
     It swaps to a live running order once that data source exists and a session is live. */
  /* the series in focus: the one live now, else the next one up today or later -- shared by What to watch
     and Standings below, so they always agree on which series they're talking about. Starring a series
     (when more than one shares the weekend) keeps it in focus even while another is actually on track. */
  const cand=live?[live,...ss.filter(x=>x.start>now)]:ss.filter(x=>x.start>now);
  const fav=favSeries();
  let sid=null;
  if(fav&&cand.some(c=>{ const sr=seriesFor(c.n); return sr&&sr.id===fav; })) sid=fav;
  else{
    /* overnight (nothing on, and the next session is on a later day than the last one, or the weekend has not started): show the headlining series' latest What to watch until HUB_SWITCH_LEAD_MIN before the day's first session, then follow whichever series is up next */
    const next=live?null:ss.find(x=>x.start>now), prev=next&&ss.filter(x=>x.end<=now).pop();
    if(next&&(!prev||prev.d!==next.d)&&next.start-now>HUB_SWITCH_LEAD_MIN*60000){ const h=headlineSeries(); if(h) sid=h; }
    if(!sid) for(const c of cand){ const sr=seriesFor(c.n); if(sr){ sid=sr.id; break; } }
  }

  /* off-week: no live or upcoming session to follow, so fall back to the series of the next event for standings */
  const fo0=focusAt(cur), vintage=!!fo0&&!fo0.group.some(e=>CHAMPS.some(c=>!c.optIn&&inChamp(c,e)));   /* a weekend of a series without championship pages (HSR's vintage racing) shows no other series' standings or storylines */
  if(!sid&&!vintage){ const nx=CHAMPS.filter(c=>!c.optIn&&followed(c)).map(c=>({c,e:nextIn(c,cur)})).filter(x=>x.e).sort((a,b)=>a.e.d.localeCompare(b.e.d)), pickS=nx.find(x=>standingsFor(x.c.guide||x.c.id))||nx[0]; if(pickS) sid=pickS.c.guide||pickS.c.id; }   /* the first series here that has standings to show */
  return {sid,fav};
}
function hubWatchCard(c){
  const {sid,fav}=c;
  const wAll=watchNow(); hubStories=[];
  let watchHtml="";
  if(wAll.length){
    const x=wAll.find(e=>e.s===sid)||wAll[0], others=wAll.filter(e=>e!==x), isFav=fav===x.s, star=wAll.length>1?`<button class="hubStar${isFav?" on":""}" aria-label="${isFav?"Unstar":"Star"} ${esc(watchSeriesName(x))}" onclick="toggleFavSeries('${x.s}')"><svg viewBox="0 0 24 24"><path d="M12 3l2.9 6.2 6.6.8-5 4.6 1.4 6.6L12 18l-5.9 3.2L7.5 14.6l-5-4.6 6.6-.8z"/></svg></button>`:"";
    watchHtml=`<div class="hubCard"><h4>What to watch</h4><div class="hubSeriesRow"><div class="hubSeries">${seriesMark(x.s,24)}${esc(watchSeriesName(x))}</div>${star}</div><p class="asof hubAsof">${esc(x.asOf)}</p>${x.groups.map(g=>`<div class="wgroup"><h4>${esc(g.h)}</h4>${g.items.slice(0,2).map(([n,t])=>`<div class="witem"><b>${esc(n)}</b><span>${esc(t)}</span></div>`).join("")}</div>`).join("")}${others.map(o=>{ hubStories.push(o); return `<button class="hubMore" onclick="openHubStory(${hubStories.length-1})"><span>${esc(watchSeriesName(o)||"Race weekend")} storylines</span><i aria-hidden="true">&rsaquo;</i></button>`; }).join("")}</div>`;
  }
  const nr=hubNewsRows([sid].concat(wAll.map(e=>e.s)).filter(Boolean));
  if(nr) watchHtml=watchHtml?watchHtml.replace(/<\/div>$/,nr+"</div>"):`<div class="hubCard"><h4>News</h4>${nr}</div>`;
  return watchHtml;
}
/* friends who checked in at this track today (their passports, synced): shown only when there are some */
/* friends who marked this weekend "I'm going" (js/social.js) */
function hubGoing(){ return typeof sgHubCard!=="function"?"":sgHubCard(cur,cur.events.filter(e=>!eventDone(cur,e)).sort((a,b)=>a.d.localeCompare(b.d))); }
function hubFriendsCard(){
  const rows=typeof acctFriendsHere==="function"?acctFriendsHere():[]; if(!rows.length) return "";
  const tm=ms=>{ try{ return new Date(Number(ms)).toLocaleTimeString([],{hour:"numeric",minute:"2-digit",timeZone:cur.tz}); }catch(e){ return ""; } };
  return `<div class="hubCard hubFriends"><h4>Friends here</h4>${rows.map(f=>`<div class="acFriend"><button class="lbBtn avRow" aria-label="Open ${esc(f.display_name)}'s passport" onclick="openPassportOf('${f.user_id}','')">${typeof avatarHtml==="function"?avatarHtml(f.user_id,f.display_name,28):""}<span>${esc(f.display_name)}</span></button><small>checked in ${esc(tm(f.since))}</small></div>`).join("")}</div>`;
}
function hubStandingsCard(c){
  const {sid,chev}=c;
  /* championship standings for that same series -- top of each class only; tap for the full table. */
  let standingsHtml="";
  const std=sid?standingsFor(sid):null;
  if(std){
    /* Dec 19 2026: a short table (class or place, name, points or car); the full table and the notes are one tap away */
    const one=std.classes.length===1, rows=one?std.classes[0].rows.slice(0,3).map(r=>[r.pos+".",r]):std.classes.map(c=>[c.h,(c.rows||[])[0]]).filter(x=>x[1]);
    const nm=w=>String(w||"").replace(/\s*\(.*\)\s*$/,""), right=r=>r.pts?r.pts+" pts":(String(r.who||"").match(/#\d+/)||[""])[0]||(r.gap&&r.gap.length<=14?r.gap:"");
    standingsHtml=`<div class="hubCard hubTap" role="button" onclick="openStandings('${std.s}')"><div class="hubCardRow"><h4>Standings</h4><span class="hubOpen">All ›</span></div><p class="asof hubAsof">${esc(std.asOf)}</p><div class="hubStTable">${rows.map(([k,r])=>`<div class="hubStRow"><span>${esc(k)}</span><b>${esc(nm(r.who))}</b><span>${esc(right(r))}</span></div>`).join("")}</div></div>`;
  }
  return standingsHtml;
}
/* the series' own highlights video, offered under "How it finished": /api/recap finds it on the series' YouTube channel (data/series.js `rc`, else `yt`);
   until it exists (they post an hour or two after the flag) the card is simply absent. Remembered per race for the session; the hub rebuilds every 30 s. */
/* "Headlines": 2-4 short lines from a published race report, stored in HEADLINES (data/results.js) by the Results routine (tools/due_updates.js "headlines") */
function headlinesList(res){ if(!res||typeof HEADLINES==="undefined") return []; const k=[res.t,res.d,res.s,res.race||""].join("|"), row=HEADLINES.find(h=>h[0]===k); return row&&Array.isArray(row[1])?row[1].filter(x=>typeof x==="string"&&x.trim()).slice(0,4):[]; }
function headlinesInner(res){ const h=headlinesList(res); return h.length?`<ul class="hlList">${h.map(x=>`<li>${esc(x)}</li>`).join("")}</ul>`:""; }
function hubHeadlinesCard(res){ const h=headlinesInner(res); return h?`<div class="hubCard"><h4>Headlines</h4>${h}<div class="hlSrc">From the published race report</div></div>`:""; }
const RECAPV={};
/* words that tell this weekend's highlights title from the next race's: the first letters of the track and event names, minus generic racing words */
const VT_SKIP=/^(grand|prix|championship|race|series|speedway|raceway|motor|motorsports?|international|circuit|world|challenge|great|nascar|motogp|formula|cup|weekend|endurance|hours?|round)$/;
function venueTokens(ev){ const words=((cur&&cur.short||"")+" "+(cur&&cur.name||"")+" "+(ev&&ev.e||"")).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().split(/[^a-z]+/).filter(w=>w.length>=5&&!VT_SKIP.test(w)); return [...new Set(words.map(w=>w.slice(0,6)))].slice(0,8).join(","); }
/* the routines sometimes wrote a source sentence naming one of our own data files into a preview's intro ("Points from data/standings.js (automatic update...)"): never show it */
function cleanAsOf(t){ return String(t||"").split(/(?<=[.!?])\s+/).filter(x=>!/\bdata\/[\w.-]+\.js\b/.test(x)).join(" "); }
function hubVideoCard(sr,day){
  const ch=sr.rc||sr.yt; if(!ch||!navigator.onLine) return ""; const ev0=(cur.events||[]).filter(e=>e.d<=day).sort((a,b)=>b.d.localeCompare(a.d))[0], vt=venueTokens(ev0), k=ch+"|"+day+"|"+(sr.rq||"")+"|"+vt+(sr.replay?"|r":""), v=RECAPV[k];
  if(v===undefined||(v&&v.retry&&Date.now()>v.retry)){
    RECAPV[k]=v&&v.id?v:{id:null,loading:1};
    late(fetch(fnUrl("recap")+"?ch="+encodeURIComponent(ch)+"&since="+day+(sr.replay?"&replay=1":"")+(sr.rq?"&q="+encodeURIComponent(sr.rq):"")+(vt?"&v="+encodeURIComponent(vt):""))).then(r=>r.ok?r.json():{}).then(j=>{ RECAPV[k]=j&&j.id?{id:j.id,title:j.title,list:j.list,noEmbed:!!sr.noEmbed}:{id:null,retry:Date.now()+10*60000}; if(j&&j.id&&typeof renderHub==="function"&&cur) renderHub(); }).catch(()=>{ RECAPV[k]={id:null,retry:Date.now()+10*60000}; });
    return "";
  }
  if(!v||!v.id) return "";
  if(v.list&&v.list.length) return `<div class="hubCard recapCard"><h4>Race replays</h4><div class="hubSeries">${seriesMark(sr.id,24)}${esc(sr.name)}</div>${v.list.map((x,i)=>{ const ok=encodeURIComponent(k+"#"+i).replace(/'/g,"%27"); RECAPV[k+"#"+i]={id:x.id,title:x.title,noEmbed:v.noEmbed}; return `<div class="hubTap" role="button" tabindex="0" style="margin-top:10px" onclick="openRecapVideo('${ok}')" onkeydown="if(event.key==='Enter')openRecapVideo('${ok}')"><div class="recapThumb"><img src="https://i.ytimg.com/vi/${esc(x.id)}/hqdefault.jpg" alt="" loading="lazy"><span class="recapPlay" aria-hidden="true"></span></div><div class="recapTitle">${esc(x.title.replace(/^\s*(live|replay)\s*\|\s*/i,""))}</div></div>`; }).join("")}</div>`;
  return `<div class="hubCard hubTap recapCard" role="button" tabindex="0" onclick="openRecapVideo('${encodeURIComponent(k).replace(/'/g,"%27")}')" onkeydown="if(event.key==='Enter')openRecapVideo('${encodeURIComponent(k).replace(/'/g,"%27")}')"><h4>Race recap</h4><div class="hubSeries">${seriesMark(sr.id,24)}${esc(sr.name)}</div><div class="recapThumb"><img src="https://i.ytimg.com/vi/${esc(v.id)}/hqdefault.jpg" alt="" loading="lazy"><span class="recapPlay" aria-hidden="true"></span></div><div class="recapTitle">${esc(v.title||"Highlights")}${v.noEmbed?` <span class="recapExt">Opens YouTube &rsaquo;</span>`:""}</div></div>`;
}
/* Some channels forbid playing their videos on other sites (Formula 1: "blocked it from display on this website or application"; YouTube's own data still says embeddable).
   Those series carry noEmbed in data/series.js and the card opens YouTube itself (the in-app browser sheet on the phone apps); any other video that turns out to be
   blocked is caught from the player's own error message and swaps to a "Watch on YouTube" button. */
function recapBlocked(){ const w=document.querySelector("#infoBody .liveWrap"); if(!w) return; const u=w.dataset.url; w.outerHTML=`<div class="recapBlocked"><p>This channel doesn't allow its video to be played here.</p><button class="btn primary" onclick="openLiveTiming('${u}')">Watch on YouTube</button></div>`; }
window.addEventListener("message",e=>{ if(!/(^|\.)youtube\.com$/.test(new URL(e.origin).hostname)) return; let d=e.data; try{ if(typeof d==="string") d=JSON.parse(d); }catch(x){ return; } if(d&&d.event==="onError") recapBlocked(); });
function openRecapVideo(k){
  const v=RECAPV[decodeURIComponent(k)]; if(!v||!v.id) return;
  const wurl=`https://www.youtube.com/watch?v=${v.id}`; if(v.noEmbed){ openLiveTiming(wurl); return; }
  document.getElementById("infoBody").innerHTML=`<div class="mkick">Race recap</div><h3 id="infoTitle">${esc(v.title||"Highlights")}</h3><div class="liveWrap" data-url="${wurl}"><iframe src="https://www.youtube.com/embed/${esc(v.id)}?autoplay=1&playsinline=1&rel=0&enablejsapi=1&origin=${encodeURIComponent(location.origin)}" onload="try{this.contentWindow.postMessage(JSON.stringify({event:'listening',id:1}),'https://www.youtube.com')}catch(e){}" title="Race recap" frameborder="0" referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div><div class="rcpBtns"><a class="btn quiet" href="https://www.youtube.com/watch?v=${esc(v.id)}" target="_blank" rel="noopener">Watch on YouTube</a><button class="btn quiet" onclick="closeInfo()">Close</button></div>`;
  openInfo();
}
function hubResultsCard(c){
  const {now}=c;
  /* "how it finished": the most recently completed race (any series, within the last 6 hours) gets its own
     card right away -- before official results are added it says so plainly, and upgrades to the real
     summary automatically once a RESULTS entry (data/results.js) exists for that race. */
  let resultsHtml="";
  /* uses every session ever listed for this track, not sessionsResolved() -- the instant the weekend's
     last session ends, focusAt(cur) flips to the track's NEXT event (possibly months away), which would
     make sessionsResolved() (and its date) empty right at the exact moment this card matters most. */
  /* a race that is still inside its scheduled window counts as done once the series' results feed (see "Qualifying order and unofficial results" below) already has the classification */
  const onNow=s=>{ const sr=seriesFor(s.n); if(!sr||!sr.sess||kindOf(s.n)!=="race"||s.start>now||now>=s.end) return false; sessWant[sr.sess+"|"+s.d]={sr,date:s.d,name:s.n,track:cur.id}; const f=sessGet(sr,s.d); return !!(f&&f.result); };
  /* a finished race keeps its card for 6 hours, or until the weekend is over (WEEKEND_GRACE_HOUR the next morning), whichever is later */
  const weekendOn=s=>(cur.events||[]).some(e=>s.d>=e.d&&s.d<=eventEnd(e)&&!eventDone(cur,e));   /* any of them: HSR's event on the same days is done as soon as the Rolex 24 ends */
  const doneAll=sessionsOf(cur).filter(s=>kindOf(s.n)==="race"&&((s.end<=now&&(now-s.end<=6*3600000||weekendOn(s)))||onNow(s))).sort((a,b)=>b.end-a.end);
  const seenSr={}, doneRaces=doneAll.filter(s=>{ const r=seriesFor(s.n); if(!r||seenSr[r.id]) return false; seenSr[r.id]=1; return true; });
  let waitingRes=false; const waits=[]; fullRes=[];
  resultsHtml=doneRaces.map(jr=>{
    const sr=seriesFor(jr.n);
    const evt=eventOfSession(cur,jr,sr);
    /* a series with two races in a weekend: the entry for this race (`race` = the session's name), else the newest one */
    /* two games in a weekend (an F1 sprint weekend, IndyCar's Milwaukee doubleheader): the first race's result is keyed by the weekend's first day, the second's by its last day */
    let rkey=evt&&evt.d;
    if(evt&&typeof ENTRIES!=="undefined"&&ENTRIES.some(g=>g.t===cur.id&&g.s===sr.id&&g.d===eventEnd(evt)&&g.d!==evt.d)){
      const rs=sessionsOf(cur).filter(x=>kindOf(x.n)==="race"&&(seriesFor(x.n)||{}).id===sr.id&&x.d>=evt.d&&x.d<=eventEnd(evt)).sort((a,b)=>a.start-b.start);
      if(rs.length>1&&rs[0].n!==jr.n) rkey=eventEnd(evt);
    }
    const all=evt&&typeof RESULTS!=="undefined"?RESULTS.filter(r=>r.t===cur.id&&r.d===rkey&&r.s===sr.id):[];
    const res=all.some(r=>r.race)?all.find(r=>r.race===jr.n)||null:all.pop()||null;
    if(!res) waitingRes=true;
    if(!res&&sr.sess){ sessWant[sr.sess+"|"+jr.d]={sr,date:jr.d,name:jr.n,track:cur.id}; const f=sessGet(sr,jr.d); if(f&&f.result) return sessUnofficialCard(sr,jr.d,f,c.chev); }
    /* until the result is in: the official timing page shows the final classification at once */
    const tl=sr.timing?{url:sr.timing}:TIMING_LINKS.find(x=>x.match.test(jr.n));
    if(res){ const idx=fullRes.push(res)-1, more=res.groups.some(g=>(g.order&&g.order.length>5)||(g.podium&&g.podium.length>2));
      return `<div class="hubCard${more?" hubTap":""}"${more?` role="button" tabindex="0" onclick="openFullRes(${idx})" onkeydown="if(event.key==='Enter')openFullRes(${idx})"`:""}><h4>How it finished</h4><div class="hubSeries">${seriesMark(sr.id,24)}${esc(sr.name)}</div>${res.groups.map(g=>resultGroupHtml(g,5)).join("")}${more?`<div class="fullResLink">Full results &rsaquo;</div>`:""}</div>`+hubHeadlinesCard(res)+hubVideoCard(sr,jr.d); }
    /* no result yet: one line in a shared card. A series whose results are never added (noWatch) only gets its timing link, for 6 hours */
    const never=sr.noWatch&&!sr.autoResults, late=now-jr.end>6*3600000; if(never&&(late||!tl)) return "";
    waits.push(`<div class="hubWaitRow"><div>${esc(sr.name)}<small>${never?"Results are not added here":late?"Not published yet":sr.id==="f1"?"Often takes a few hours":sr.autoResults?"Usually here within the hour":"Usually here within two hours"}</small></div>${tl?`<button onclick="openLiveTiming('${tl.url}')">Timing &rsaquo;</button>`:""}</div>`);
    return "";
  }).join("");
  if(waits.length) resultsHtml+=`<div class="hubCard"><h4>Finished, results to come</h4>${waits.join("")}</div>`;
  if(waitingRes) refreshResults();
  return resultsHtml;
}
/* ---- Qualifying order and unofficial results from a series' results feed ----
   A series with `sess` in data/series.js has a feed (netlify/functions/session.mjs) that the hub reads while it is open: after qualifying
   the "Qualifying order" card shows the top five and opens the full list; right after a race, "Unofficial results" shows the classification until our own data/results.js
   entry (the official one) exists. The last answer is kept on the phone so the cards still show with no signal. The hub builders register what they need in sessWant. */
const sessCache={}, SESS_POLL_MS=45000, sessAsked={}; let sessTimer=null, sessWant={}, sessOpen=null;
function sessStored(){ try{ return JSON.parse(LSget(K.sessFeed,"{}"))||{}; }catch(e){ return {}; } }
function sessGet(sr,date){ const k=sr.sess+"|"+date, c=sessCache[k]; if(c) return c.d; const o=sessStored()[k]; return o?o.d:null; }
function sessSave(k,d){ const all=sessStored(); all[k]={d,t:Date.now()}; const out={}; Object.keys(all).sort((a,b)=>all[b].t-all[a].t).slice(0,6).forEach(x=>{ out[x]=all[x]; }); LSset(K.sessFeed,JSON.stringify(out)); }
function sessFetch(w){
  const sr=w.sr, k=sr.sess+"|"+w.date;
  return fetch(`${fnUrl("session")}?s=${encodeURIComponent(sr.sess)}&date=${w.date}&track=${encodeURIComponent(w.track||"")}&name=${encodeURIComponent(w.name||"")}`).then(r=>r.ok?r.json():null).then(d=>{ if(d&&(d.qualifying||d.result)){ sessCache[k]={t:Date.now(),d}; sessSave(k,d); return d; } return null; }).catch(()=>null);
}
const sessSig=d=>d?[(d.qualifying||[]).length,(d.result||[]).length,d.qualifying&&d.qualifying[0]&&d.qualifying[0].num,d.result&&d.result[0]&&d.result[0].num,d.result&&d.result.map(x=>x.pos+x.num).join("")].join("|"):"";
function sessEnsure(){   /* after each hub render: read what the cards asked for now, then again every 45 s while the hub stays open */
  if(!Object.keys(sessWant).length||!hubMode){ clearInterval(sessTimer); sessTimer=null; return; }
  const run=ws=>{ Promise.all(ws.map(w=>{ const before=sessSig(sessGet(w.sr,w.date)); return sessFetch(w).then(d=>!!d&&sessSig(d)!==before); })).then(ch=>{ if(ch.some(Boolean)&&hubMode){ renderHub(); if(sheetState==="shRes"&&sessOpen) renderSessSheet(); } }); };
  const fresh=Object.entries(sessWant).filter(([k])=>!sessAsked[k]); fresh.forEach(([k])=>{ sessAsked[k]=true; }); if(fresh.length) run(fresh.map(x=>x[1]));
  if(!sessTimer) sessTimer=setInterval(()=>{ if(!hubMode){ clearInterval(sessTimer); sessTimer=null; return; } run(Object.values(sessWant)); },SESS_POLL_MS);
}
const sessLine=x=>`${x.pos}. ${x.num?`#${x.num} `:""}${x.name}${x.team?` (${x.team})`:""}`;
/* a feed that has classes (the WEC's Hypercar and LMGT3) gives rows with `cls`: split them, in order of first appearance; without classes it is one list */
const sessByClass=rows=>{ const m=new Map(); (rows||[]).forEach(r=>{ const k=r.cls||""; if(!m.has(k)) m.set(k,[]); m.get(k).push(r); }); return [...m.entries()]; };
const sessGroupsHtml=(rows,title,cap)=>sessByClass(rows).map(([c,rs])=>resultGroupHtml({h:c||title,order:rs.slice(0,cap).map(sessLine)},cap)).join("");
let sessCls="";
/* `<field>At` is set when the order came from published race reports (data/unofficial.json), not from a feed */
const sessFrom=(d,f)=>d[f+"At"]?`Taken from published race reports at ${sessAt({fetchedAt:d[f+"At"]})}`:`Read from the series' results feed at ${sessAt(d)}`;
const sessAt=d=>{ try{ return new Date(d.fetchedAt).toLocaleTimeString([], {hour:"numeric",minute:"2-digit"}); }catch(e){ return ""; } };
function hubGridCard(c){
  const sr=c.sid&&SERIES.find(x=>x.id===c.sid); if(!sr||!sr.sess) return "";
  const mine=c.ss.filter(x=>(seriesFor(x.n)||{}).id===sr.id), q=mine.filter(x=>kindOf(x.n)==="qualifying"), r=mine.filter(x=>kindOf(x.n)==="race");
  /* a sprint weekend: once Sprint Qualifying is over and the Sprint has not started, say so (the results feed does not carry the sprint grid; the Sprint classification arrives after the Sprint, and the Qualifying order after Saturday's qualifying) */
  const sq=q.filter(x=>/sprint/i.test(x.n)), spr=r.filter(x=>/^sprint\b/i.test(x.n));
  if(sq.length&&spr.length&&sq.every(x=>x.end<=c.now)&&spr[0].start>c.now){ const tl=sr.timing; return `<div class="hubCard"><h4>Sprint qualifying</h4><div class="hubSeries">${seriesMark(sr.id,24)}${esc(sr.name)}</div><div class="hubSessionSub">Sprint Qualifying is over. The sprint grid is not in our results feed: the Sprint result appears here after the Sprint, and the qualifying order for the Grand Prix after Saturday's qualifying.</div>${tl?`<button class="btn quiet" style="margin-top:10px" onclick="openLiveTiming('${tl}')">Sprint grid on the live timing &rsaquo;</button>`:""}</div>`; }
  if(!q.length||!r.length||q.some(x=>x.end>c.now)) return "";   /* every qualifying session of the series is over ... */
  const gp=r[r.length-1]; if(gp.end<=c.now) return "";         /* ... and its last race (the one the grid is for) is not */
  sessWant[sr.sess+"|"+gp.d]={sr,date:gp.d,name:gp.n,track:cur.id};
  const d=sessGet(sr,gp.d); if(!d||!d.qualifying) return `<div class="hubCard"><h4>Qualifying order</h4><div class="hubSeries">${seriesMark(sr.id,24)}${esc(sr.name)}</div><div class="hubSessionSub">Qualifying is over. The order is not published yet; it appears here by itself.</div></div>`;
  return `<div class="hubCard hubTap" role="button" onclick="openSessSheet('${sr.sess}|${gp.d}','q')"><div class="hubCardRow"><div><h4>Qualifying order</h4><div class="hubSeries">${seriesMark(sr.id,24)}${esc(sr.name)}</div></div>${c.chev}</div><p class="asof hubAsof">${esc(d.race)} · tap for every driver</p>${sessGroupsHtml(d.qualifying,"Qualifying",sessByClass(d.qualifying).length>1?3:5)}</div>`;
}
function sessUnofficialCard(sr,date,d,chev){
  return `<div class="hubCard hubTap" role="button" onclick="openSessSheet('${sr.sess}|${date}','r')"><div class="hubCardRow"><div><h4>${d.resultOfficial?"Results":"Unofficial results"}</h4><div class="hubSeries">${seriesMark(sr.id,24)}${esc(sr.name)}</div></div>${chev}</div><p class="asof hubAsof">${d.resultOfficial?`Marked official by the series, read at ${esc(sessAt(d))}. Tap for every driver.`:`${esc(sessFrom(d,"result"))}. Penalties can still change it; the official result replaces this. Tap for every driver.`}</p>${sessGroupsHtml(d.result,"Race",sessByClass(d.result).length>1?3:5)}</div>`;
}
function openSessSheet(key,kind){ sessOpen={key,kind}; renderSessSheet(); showSheet("shRes"); }
function renderSessSheet(){
  if(!sessOpen) return; const c=sessCache[sessOpen.key], o=sessStored()[sessOpen.key], d=c?c.d:o&&o.d, q=sessOpen.kind==="q"; if(!d) return;
  const rows=q?d.qualifying:d.result; if(!rows) return;
  const off=q?d.qualifyingOfficial:d.resultOfficial;
  document.getElementById("rsTitle").textContent=(q?"Qualifying order: ":off?"Results: ":"Unofficial results: ")+d.race;
  document.getElementById("rsSub").textContent=q?`${sessFrom(d,"qualifying")}${off?", marked official by the series":""}. Grid penalties are not applied here, so the official starting grid can differ.`:off?`Marked official by the series, read from its results feed at ${sessAt(d)}.`:`${sessFrom(d,"result")}. This is unofficial: penalties and protests can still change it, and the official result replaces it.`;
  const cl=sessByClass(rows).map(x=>x[0]).filter(Boolean); if(cl.length&&!cl.includes(sessCls)) sessCls=cl[0];
  document.getElementById("rsTabs").innerHTML=cl.length>1?cl.map(c=>`<button class="gmTab${c===sessCls?" on":""}" onclick="sessCls='${c}';renderSessSheet()">${esc(c)}</button>`).join(""):"";
  const shown=cl.length>1?rows.filter(x=>x.cls===sessCls):rows;
  document.getElementById("rsList").innerHTML=shown.map(x=>`<div class="rsRow"><span class="rsPos">${esc(x.pos)}</span><span class="gmNo">${x.num?"#"+esc(x.num):""}</span><span class="gmTxt"><b>${esc(x.name)}</b><small>${esc(x.team||"")}${x.cls&&cl.length<2?(x.team?" · ":"")+esc(x.cls):""}${!q&&x.grid?" · started "+esc(x.grid):""}</small></span><span class="rsTime">${esc(q?x.time||"":(x.time||x.status||""))}${q&&x.seg&&x.seg!=="Q3"?`<small>out in ${esc(x.seg)}</small>`:""}</span></div>`).join("");
}
const STREAM_TAIL_MIN=20;
/* where a session streams free on YouTube: the series' own channel (SERIES.yt), else a one-weekend support series listed on the event itself (events[].streams = [{m: regex on the session name, ch: channel id, name, q?: regex the live title must match, default m}]) */
function streamFor(n,cur){
  const sr=seriesFor(n); if(sr&&sr.yt) return {yt:sr.yt,name:sr.name,q:sr.ytq?new RegExp(sr.ytq,"i"):undefined};   /* ytq: the series shares a channel (HSR on IMSA's), so only a live video whose title matches counts */
  const today=localToday(), ev=((cur&&cur.events)||[]).filter(e=>e.d<=today&&(e.streams||[]).some(x=>new RegExp(x.m,"i").test(n))).sort((a,b)=>b.d.localeCompare(a.d))[0]; const st=ev&&ev.streams.find(x=>new RegExp(x.m,"i").test(n));
  return st?{yt:st.ch,name:st.name||st.m,q:new RegExp(st.q||st.m,"i")}:null;
}
function hubLiveStream(c){
  const {ss,now}=c;
  /* "watch live": only for a RACE of a series confirmed to stream its own races free on YouTube (data/series.js `yt`).
     The player lives in its own element above this card list (#hubLive) because the list below is rebuilt every
     30 s and rebuilding an iframe would restart the stream. See updateHubLive().
     Unlike the session cards (which drop a session 10 minutes before its end) the stream stays up through the whole race, the
     last minutes are the ones that matter, and for STREAM_TAIL_MIN after the scheduled end, since races run over and the podium follows. */
  /* a race running now beats one in its after-the-flag tail, so the next series' race takes over the moment it starts */
  const streams=ss.filter(x=>x.start<=now&&now<(+x.end)+STREAM_TAIL_MIN*60000&&kindOf(x.n)!=="practice"&&streamFor(x.n,cur));
  const liveRace=streams.filter(x=>now<x.end).sort((a,b)=>b.start-a.start)[0]||streams.sort((a,b)=>b.end-a.end)[0];
  updateHubLive(liveRace?streamFor(liveRace.n,cur):null);
  const liveStreamHtml="";
  return liveStreamHtml;
}
function hubTimingLink(c){
  const {sid}=c, live=onTrackNow(c.ss,c.now);
  /* "Live timing": same on-track-now gating as Watch live, but keyed off `timing` instead of `yt` -- most
     series have one even when they don't stream free video, so this often shows on its own. */
  /* Always there for the series in focus (not only while a session is live), so the timing page is one tap away
     before and between sessions too. Inside the iPhone app it opens as an in-app browser sheet (openLiveTiming). */
  /* the series' own timing page when it has a guide (SERIES.timing); otherwise the first event on this weekend
     with an official page (TIMING_LINKS), so F1 and NASCAR weekends get one even without a session list. */
  /* a session on track decides first (its series guide, else TIMING_LINKS by the session's name), so the card follows
     F1 -> F2 -> Supercup through a weekend even when the starred series is another one */
  const linkFor=n=>{ const g=seriesFor(n); if(g&&g.timing) return {url:g.timing,name:g.name}; const t=TIMING_LINKS.find(x=>x.match.test(n)); return t?{url:t.url,name:t.name}:null; };
  const nxt=!live&&!c.fav?c.next:null;          /* between sessions: the next one up */
  const onTrack=live?linkFor(live.n):nxt?linkFor(nxt.n):null;
  const timingSr=sid?SERIES.find(r=>r.id===sid):null;
  let timingUrl=null, timingName=null;
  if(onTrack){ timingUrl=onTrack.url; timingName=onTrack.name; }
  else if(live) return null;        /* a series with no timing page we know of is on track: no card, rather than another series' timing */
  else if(timingSr&&timingSr.timing){ timingUrl=timingSr.timing; timingName=timingSr.name; }
  else { const fo=focusAt(cur); const hit=(fo?fo.group:[]).map(e=>TIMING_LINKS.find(x=>x.match.test(e.s||""))).find(Boolean); if(hit){ timingUrl=hit.url; timingName=hit.name; } }
  return timingUrl?{url:timingUrl,name:timingName,live:!!live}:null;
}
function hubTimingCard(l){
  return l?`<div class="hubCard hubTap" role="button" onclick="openLiveTiming('${l.url}')"><div class="hubLiveRow">${l.live?'<span class="hubLiveDot"></span>':""}<h4 style="margin:0">Live timing</h4></div><div class="hubCardRow" style="margin-top:4px"><div class="hubSessionSub">${esc(l.name)}${l.live?" · live now":""}</div><span class="hubOpen">Open ›</span></div></div>`:"";
}
function hubBeforeWeekend(c){
  const {ss,now,chev,resultsHtml}=c;
  /* before the weekend: countdown actions, your starred sessions, and how it went here last time */
  let quickHtml="", dayHtml="", lastHereHtml="";
  { const fq=focusAt(cur), aw=fq?fq.wait:-1, upcoming=sessionsResolved().filter(x=>x.end>now);
    if(fq&&aw>0){ const going=isGoing(cur,fq.first);
      quickHtml=`<div class="hubQuick"><button class="${going?"on":""}" aria-pressed="${going}" onclick="hubToggleGoing()"><svg viewBox="0 0 24 24"><path d="M4 8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4z"/></svg>${going?"I'm going":"I'm going?"}</button></div>`; }
    const mine=upcoming.filter(x=>isStarred(cur,x));
    if(mine.length) dayHtml=`<div class="hubCard hubTap" role="button" onclick="showNowSession()"><div class="hubCardRow"><h4>Your sessions</h4>${chev}</div><div class="hubStarList">${mine.slice(0,6).map(x=>`<div class="${x.fan?"k-f":sessTint(x.n).trim()}"><b>${fmtWhen(x.start,cur.tz)}</b><span>${esc(shortName(x.n))}</span></div>`).join("")}</div><p class="asof hubAsof">${nativeNotifier()?`You'll get an alert ${alertLead()} minutes before each one.`:"Star more in the schedule."}</p></div>`;
    else if(upcoming.length&&aw>=0&&aw<=10) dayHtml=`<div class="hubCard hubTap" role="button" onclick="showNowSession()"><div class="hubCardRow"><div><h4>Plan your weekend</h4><div class="hubSessionSub">Star sessions to get an alert before each one.</div></div>${chev}</div>${(()=>{ const fe=upcoming.filter(x=>x.fan).slice(0,3); return fe.length?`<div class="hubStarList">${fe.map(x=>`<div class="k-f"><b>${fmtWhen(x.start,cur.tz)}</b><span>${esc(x.n)}</span></div>`).join("")}</div>`:""; })()}</div>`;
    if(!resultsHtml&&aw>0&&typeof RESULTS!=="undefined"){ const last=RESULTS.filter(r=>r.t===cur.id).sort((a,b)=>b.d.localeCompare(a.d))[0];
      if(last) lastHereHtml=`<div class="hubCard"><h4>Last time here</h4><div class="hubSeries">${esc(last.event)}</div>${last.groups.slice(0,2).map(g=>resultGroupHtml(g,3)).join("")}</div>`; } }
  { const fq=focusAt(cur); if(fq&&fq.wait>0&&!(c.top||"").includes(`>${esc(fq.first.e)}<`)) lastHereHtml+=`<div class="hubCard"><h4>Next event here</h4><div class="hubSeries">${esc(fq.first.e)}</div><div class="postEvent">${esc(fmtRange(fq.first))}</div></div>`; }
  return {quickHtml,dayHtml,lastHereHtml};
}
/* ---- the Race Day hub's cards can be moved and hidden: Edit in the hub's top bar. Saved on this phone, the same for every track.
   With no changes and not editing, the cards come out in the default order exactly as before (no wrappers). ---- */
const HUB_CARDS=[["session","Next on track"],["timing","Live timing"],["actions","Shortcuts"],["walk","Your walking"],["recap","Weekend recap"],["friends","Friends here"],["quick","I'm going"],["day","Plan your weekend"],["live","Live results"],["results","Results"],["grid","Qualifying order"],["game","Pick your podium"],["strip","Today's sessions"],["wx","Weather"],["watch","What to watch"],["standings","Standings"],["lastHere","Last time here"],["stream","Watch live"]];
let hubEditing=false, hubShownIds=[], hubDragging=false;
function hubLayout(){ try{ const j=JSON.parse(LSget(K.hubLayout,"{}"))||{}; return {order:Array.isArray(j.order)?j.order:[],hidden:Array.isArray(j.hidden)?j.hidden:[]}; }catch(e){ return {order:[],hidden:[]}; } }
function hubLayoutSave(l){ LSset(K.hubLayout,JSON.stringify(l)); renderHub(); }
function hubCompose(cards){
  const l=hubLayout(), ids=HUB_CARDS.map(c=>c[0]), nm=Object.fromEntries(HUB_CARDS);
  if(!hubEditing&&!l.order.length&&!l.hidden.length){ hubShownIds=cards.filter(c=>c[1]).map(c=>c[0]); return cards.map(c=>c[1]).join(""); }
  const rank=id=>{ const i=l.order.indexOf(id); return i<0?1000+ids.indexOf(id):i; };
  const present=cards.filter(c=>c[1]).sort((x,y)=>rank(x[0])-rank(y[0]));
  const shown=present.filter(c=>!l.hidden.includes(c[0])), hid=present.filter(c=>l.hidden.includes(c[0]));
  hubShownIds=shown.map(c=>c[0]);
  if(!hubEditing) return shown.map(c=>c[1]).join("");
  return `<div class="hubEdTop"><b>Edit cards</b><small>Touch and hold a card, then drag it where you want it. Tap Hide for the ones you don't use. It applies to every track.</small><span><button class="btn primary" onclick="hubEditToggle(false)">Done</button><button class="btn quiet" onclick="hubReset()">Reset</button></span></div>`
    +shown.map(c=>`<div class="hubEd" data-c="${c[0]}"><div class="hubEdBar"><b>${esc(nm[c[0]]||c[0])}</b><button class="hubEdHide" onclick="hubHide('${c[0]}',true)">Hide</button></div><div class="hubEdBody">${c[1]}</div></div>`).join("")
    +(hid.length?`<h4 class="hubEdH">Hidden cards</h4>`+hid.map(c=>`<div class="hubEdRow"><b>${esc(nm[c[0]]||c[0])}</b><button class="btn quiet" onclick="hubHide('${c[0]}',false)">Show</button></div>`).join(""):"");
}
function hubEditToggle(on){ hubEditing=on===undefined?!hubEditing:!!on; const b=document.getElementById("hubEditBtn"); if(b){ b.classList.toggle("on",hubEditing); b.setAttribute("aria-pressed",hubEditing); } renderHub(); const v=document.getElementById("hubView"); if(v) v.scrollTop=0; }
/* touch and hold a card in Edit mode and it lifts; drag it up or down and the others make room, let go to drop it (like moving apps on an iPhone) */
(function(){
  const body=document.getElementById("hubBody"); if(!body) return;
  let timer=0, el=null, lifted=false, sx=0, sy=0, lastY=0, grab=0, curTy=0, raf=0;
  const view=()=>document.getElementById("hubView"), cards=()=>[...body.querySelectorAll(":scope>.hubEd")];
  function begin(target,x,y){ if(!hubEditing||!target||!target.closest) return; const c=target.closest(".hubEd"); if(!c||target.closest("button")) return; el=c; sx=x; sy=y; lastY=y; clearTimeout(timer); timer=setTimeout(lift,380); }
  function lift(){ if(!el) return; lifted=true; hubDragging=true; grab=sy-el.getBoundingClientRect().top; curTy=0; el.classList.add("lifted"); try{ if(LSget(K.haptics,"1")==="1"&&navigator.vibrate) navigator.vibrate(12); }catch(e){} tick(); }
  function apply(y){ const r=el.getBoundingClientRect(), layoutTop=r.top-curTy; curTy=(y-grab)-layoutTop; el.style.transform=`translateY(${curTy}px) scale(1.02)`; }
  function swap(){
    const cs=cards(), i=cs.indexOf(el), r=el.getBoundingClientRect(), mid=r.top+r.height/2, prev=cs[i-1], next=cs[i+1]; let other=null, before=false;
    if(prev){ const p=prev.getBoundingClientRect(); if(mid<p.top+p.height/2){ other=prev; before=true; } }
    if(!other&&next){ const n=next.getBoundingClientRect(); if(mid>n.top+n.height/2) other=next; }
    if(!other) return false;
    const was=other.getBoundingClientRect().top; if(before) body.insertBefore(el,other); else body.insertBefore(other,el);
    const now=other.getBoundingClientRect().top; other.style.transition="none"; other.style.transform=`translateY(${was-now}px)`;
    requestAnimationFrame(()=>{ other.style.transition="transform .18s ease"; other.style.transform=""; setTimeout(()=>{ other.style.transition=""; },220); });
    return true;
  }
  function place(y){ lastY=y; apply(y); if(swap()) apply(y); }
  function tick(){ if(!lifted) return; const vr=view().getBoundingClientRect(); let d=0; if(lastY<vr.top+90) d=-9; else if(lastY>vr.bottom-110) d=9; if(d){ view().scrollTop+=d; place(lastY); } raf=requestAnimationFrame(tick); }
  function move(x,y){ if(!lifted){ if(el&&Math.hypot(x-sx,y-sy)>9){ clearTimeout(timer); el=null; } return false; } place(y); return true; }
  function end(){
    clearTimeout(timer); cancelAnimationFrame(raf);
    if(lifted&&el){ const ids=cards().map(c=>c.dataset.c); el.classList.remove("lifted"); el.style.transform=""; lifted=false; hubDragging=false; const l=hubLayout(); hubLayoutSave({order:ids.concat(l.order.filter(x=>!ids.includes(x))),hidden:l.hidden}); }
    lifted=false; hubDragging=false; el=null;
  }
  body.addEventListener("touchstart",e=>{ if(e.touches.length===1) begin(e.target,e.touches[0].clientX,e.touches[0].clientY); else end(); },{passive:true});
  body.addEventListener("touchmove",e=>{ if(move(e.touches[0].clientX,e.touches[0].clientY)) e.preventDefault(); },{passive:false});
  body.addEventListener("touchend",end); body.addEventListener("touchcancel",end);
  body.addEventListener("mousedown",e=>{ if(e.button===0) begin(e.target,e.clientX,e.clientY); });
  document.addEventListener("mousemove",e=>{ if(el||lifted) move(e.clientX,e.clientY); });
  document.addEventListener("mouseup",()=>{ if(el||lifted) end(); });
})();
function hubHide(id,on){ const l=hubLayout(); hubLayoutSave({order:l.order,hidden:on?[...new Set(l.hidden.concat(id))]:l.hidden.filter(x=>x!==id)}); }
function hubReset(){ if(confirm("Put the Race Day cards back in their original order and show them all?")) hubLayoutSave({order:[],hidden:[]}); }
/* ---- Postrace hub (Nov 2026): once every race of the weekend is over and the results are in, the Race Day hub turns into a recap:
   race recap video first, then per series the headlines and finishing order (and how your podium picks did), the standings, and the leftovers.
   No sessions, live timing, weather or What to watch. It stays up to POST_DAYS after the weekend, unless the next event here is within 7 days,
   and "Show the full weekend hub" at the bottom switches it off for this visit (hubFullFor). ---- */
const POST_DAYS=14; let hubFullFor=null;
function hubPostState(c){
  if(hubFullFor===cur.id||typeof RESULTS==="undefined") return null;
  const today=localToday(), evs=(cur.events||[]).filter(e=>e.d<=today&&!/test/i.test(e.s||"")).sort((a,b)=>b.d.localeCompare(a.d)), ev=evs[0]; if(!ev) return null;
  const end=eventEnd(ev); if(daysBetween(end,today)>POST_DAYS) return null;
  const nx=(cur.events||[]).filter(e=>e.d>today).sort((a,b)=>a.d.localeCompare(b.d))[0]; if(nx&&daysBetween(today,nx.d)<=7) return null;
  const races=sessionsOf(cur).filter(s=>s.d>=ev.d&&s.d<=end&&kindOf(s.n)==="race"); if(!races.length||races.some(s=>s.end>c.now)) return null;
  const mainIds=new Set(CHAMPS.filter(x=>!x.viaSupport).map(x=>x.guide||x.id)), mine=new Set(followedGameSeries()), res=RESULTS.filter(r=>r.t===cur.id&&r.d>=ev.d&&r.d<=end&&(mainIds.has(r.s)||mine.has(r.s))); if(!res.length) return null;   /* the recap is for the main series, plus any support series this person follows (Nov 29 2026); other support series are left out */
  return {ev,res,races};
}
let postPicks=[];
function openPostRes(i){ openFullRes(i,postPicks[i],true); }   /* the card already tells the story; the popup is the finishing order */
function hubPostHtml(c,post){
  const {ev,res,races}=post;
  const rank=r=>(r.s===c.sid?0:1);
  const list=res.slice().sort((a,b)=>rank(a)-rank(b)||a.d.localeCompare(b.d));
  fullRes=[]; postPicks=[]; const seen=new Set(); let videos="", recaps="";
  list.forEach(r=>{
    const sr=SERIES.find(x=>x.id===r.s); if(!sr) return;
    if(!seen.has(sr.id)){ seen.add(sr.id); const rd=races.filter(s=>(seriesFor(s.n)||{}).id===sr.id).map(s=>s.d).sort().pop()||ev.d; videos+=hubVideoCard(sr,rd); }
    const idx=fullRes.push(r)-1, hl=headlinesInner(r); postPicks[idx]=recapPicksHtml({t:cur,e:ev,r});
    const many=r.groups.length>1, topOf=(g,n)=>(g.order&&g.order.length?g.order.slice(0,n):[g.winner,...(g.podium||[])].filter(Boolean).slice(0,n)).map(l=>String(l).replace(/\s*\(.*$/,"")),
      top=r.groups.map(g=>`${many?`<div class="postClass">${esc(g.h)}</div>`:""}${topOf(g,many?3:5).map(x=>`<p class="postTop">${esc(x)}</p>`).join("")}`).join("");
    recaps+=`<div class="hubCard hubTap" role="button" tabindex="0" onclick="openPostRes(${idx})" onkeydown="if(event.key==='Enter')openPostRes(${idx})"><div class="hubCardRow"><div><h4>Recap</h4><div class="hubSeries">${seriesMark(sr.id,24)}${esc(sr.name)}</div></div>${c.chev}</div><div class="postEvent">${esc(r.race||r.event||ev.e)}</div>${hl?`<div class="postSub">What happened</div>${hl}`:""}<div class="postSub">${many?"Top three per class":"Top five"}</div>${top}<div class="fullResLink">Finishing order &rsaquo;</div></div>`;
  });
  const standings=hubStandingsCard(c), friends=hubFriendsCard(), wk=hubRecapCard({...c}), actions=hubActionTiles(), {lastHereHtml}=hubBeforeWeekend(c);
  const nrSeen=new Set(); let next="";
  list.forEach(r=>{ if(nrSeen.has(r.s)) return; nrSeen.add(r.s); const sr=SERIES.find(x=>x.id===r.s), n=sr&&nextOfSid(sr.id,eventEnd(ev)); if(!n) return;
    next+=`<div class="hubCard hubTap" role="button" onclick="${n.t.id===cur.id?"hubFullFor=cur.id;renderHub()":`openTrack('${n.t.id}')`}"><div class="hubCardRow"><div><h4>Next race</h4><div class="hubSeries">${seriesMark(sr.id,24)}${esc(sr.name)}</div></div>${c.chev}</div><div class="postEvent">${esc(n.e.e)}${n.t.id===cur.id?"":" · "+esc(n.t.short)}</div><div class="postEvent">${esc(fmtRange(n.e))}</div></div>`; });
  return videos+recaps+standings+wk+friends+next+actions+`<div class="hubCard postEnd"><button class="btn quiet" onclick="hubFullFor=cur.id;renderHub()">Show the full weekend hub</button></div>`;
}
/* Classic: the hub's top in the colours of the weekend's series. Until the first day the event leads, with the track drawn beside its name; after that (or when its card was moved or hidden) only the colour stays */
function litHub(e){
  const v=document.getElementById("hubView"), bar=document.querySelector("#detail .tabs"), old=v.querySelector(".litArt"), on=isClassic(), sid=on?e&&(weekendSeries(cur,e)[0]||{}).id||"":null, lead=on&&!!document.querySelector("#hubBody>.hubTop.lead:first-child");
  litScreen(v,bar,sid); v.classList.toggle("leads",lead);
  const key=on?[cur.id,sid,lead,litMode(v)].join("|"):""; if((old?old.dataset.key:"")===key) return; if(old) old.remove(); if(!on) return;
  v.insertAdjacentHTML("afterbegin",litSvg(cur,sid,"hub",lead)); v.firstElementChild.dataset.key=key;
  const k=(litLayout(cur,"hub").bottom+2)/LIT_W; v.style.setProperty("--fl",`calc(${(k*100).toFixed(2)}% + ${(k*44-86).toFixed(1)}px)`);   /* room for the track beside the name */
}
function renderHub(){
  if((stripDown||(stripUser&&Date.now()-stripMoved<800))&&document.querySelector("#hubView .hubStrip")){ clearTimeout(stripWait); stripWait=setTimeout(()=>{ if(hubMode) renderHub(); },900); return; }
  if(!hubMode||hubDragging) return;
  const nameEl=document.getElementById("hubTrackName"); if(nameEl) nameEl.textContent=cur.short;
  const body=document.getElementById("hubBody"); if(!body) return;
  const ss=racingOnly(sessionsResolved()), now=new Date();
  const live=currentSession(ss,now), next=ss.find(s=>s.start>now);
  const chev=`<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>`;
  const ctx={ss,now,live,next,chev,liveAll:onNowList(ss,now)}; sessWant={};
  let sessionHtml=hubSessionCard(ctx), wxHtml=hubWeatherCard(); const stripHtml=hubTodayStrip(ctx), actionsHtml=hubActionTiles();
  const fs=hubFocusSeries(ctx); ctx.sid=fs.sid; ctx.fav=fs.fav; document.documentElement.dataset.wk=fs.sid||"";
  const post=hubPostState(ctx); if(post){ updateHubLive(null); if(isClassic()) litPost(ctx,post); else{ body.innerHTML=hubPostHtml(ctx,post); litHub(post.ev); } sessEnsure(); return; }
  const watchHtml=hubWatchCard(ctx), standingsHtml=hubStandingsCard(ctx);
  const recapHtml2=hubRecapCard(ctx), resultsHtml=hubResultsCard(ctx); ctx.resultsHtml=resultsHtml; const gridHtml=hubGridCard(ctx);
  const liveStreamHtml=hubLiveStream(ctx), timing=hubTimingLink(ctx);
  ctx.top=sessionHtml; let {quickHtml,dayHtml,lastHereHtml}=hubBeforeWeekend(ctx);
  /* live timing is a button in the top card while the weekend is on, not a card of its own (it stays a card when the top card is hidden, and in Edit so it can be hidden) */
  const lay=hubLayout(), fo=focusAt(cur), inTop=!hubEditing&&!lay.hidden.includes("session"), liveTimingHtml=inTop?"":hubTimingCard(timing);
  sessionHtml=sessionHtml.replace('class="hubCard','class="hubCard hubTop');
  { const foot=hubSessionFoot(inTop&&!lay.hidden.includes("timing")&&fo&&fo.wait<=0?timing:null); if(foot&&/<\/div>$/.test(sessionHtml)){ sessionHtml=sessionHtml.replace(' role="button"',"").replace('class="hubCardRow"','class="hubCardRow" role="button"').replace(/<\/div>$/,foot+"</div>");   /* the row is the button: VoiceOver cannot reach the weather, timing or I'm going inside a button */
    wxHtml=""; quickHtml=""; } }   /* Dec 19 2026: weather and "I'm going" ride in the Next on track card */
  const gm=gameNow(), gameHtml=gm?gameCardHtml(gm,chev):"", lv=liveSrc(), liveHtml=lv?liveCardHtml(lv,chev):""; if(lv) liveStart();
  { const o=body.querySelector(".hubStrip"); stripPos=o?o.scrollLeft:null; }
  body.innerHTML=hubCompose([["session",sessionHtml],["timing",liveTimingHtml],["actions",actionsHtml],["walk",typeof walkNowHtml==="function"?walkNowHtml(cur.id):""],["recap",recapHtml2],["friends",hubFriendsCard()+hubGoing()],["quick",quickHtml],["day",dayHtml],["live",liveHtml],["results",resultsHtml],["grid",gridHtml],["game",gameHtml],["strip",stripHtml],["wx",wxHtml],["watch",watchHtml],["standings",standingsHtml],["lastHere",lastHereHtml],["stream",liveStreamHtml]]);
  litHub(fo&&fo.first);
  sessEnsure();
  /* keep the Today strip pinned to the live/next session instead of wherever it happens to scroll to --
     body.innerHTML just replaced it, so it's back at scrollLeft 0 (the day's first, likely-past session)
     every render unless we reposition it. */
  const stripEl=body.querySelector(".hubStrip");
  if(stripEl&&stripUser&&stripPos!==null) stripEl.scrollLeft=stripPos;   /* you moved it: a redraw must not move it back */
  else if(stripEl){
    const target=stripEl.querySelector(".hubChip.live")||[...stripEl.querySelectorAll(".hubChip")].find(c=>!c.classList.contains("past"))||stripEl.lastElementChild;
    if(target) stripEl.scrollLeft=Math.max(0,target.offsetLeft-stripEl.offsetLeft);
  }
}
/* the hub's Today strip: once you slide it, redraws (every 30 s, and when weather or results arrive) keep your place, and wait while your finger or its glide is still moving */
let stripUser=false, stripPos=null, stripDown=false, stripMoved=0, stripWait=0;
const onStrip=e=>!!(e.target&&e.target.closest&&e.target.closest(".hubStrip"));
["touchstart","mousedown","wheel"].forEach(n=>document.addEventListener(n,e=>{ if(onStrip(e)){ stripUser=true; stripMoved=Date.now(); if(n==="touchstart") stripDown=true; } },{passive:true,capture:true}));
["touchend","touchcancel"].forEach(n=>document.addEventListener(n,()=>{ if(stripDown){ stripDown=false; stripMoved=Date.now(); } },{passive:true,capture:true}));
document.addEventListener("scroll",e=>{ if(stripUser&&e.target.classList&&e.target.classList.contains("hubStrip")&&Date.now()-stripMoved<1500) stripMoved=Date.now(); },{passive:true,capture:true});
function renderSchedule(){
  tzNote();
  const sec=document.getElementById("schedSection"); const ss=schedSessions(), fo=schedFocus(), lit=isClassic();
  litPage(document.getElementById("pEvents"),null,fo?(weekendSeries(cur,fo.first)[0]||{}).id||"":"",{field:"M250 120L330 190",from:130,to:400});
  { const w=document.getElementById("schedWhen"); w.hidden=!lit||!fo; if(fo){ const a=headlineOf(fo.group), more=[...new Set(fo.group.map(e=>e.e))].filter(n=>n!==a.e); w.textContent=longRange({d:fo.d,t:daysBetween(fo.d,fo.end)+1})+(more.length?", with "+more.join(" and "):""); } }
  if(!fo){ sec.hidden=true; return; }
  document.getElementById("schedTools").innerHTML="";
  const lead=headlineOf(fo.group), names=[...new Set([lead,...fo.group].map(e=>e.e))].join(" · ");
  if(!ss.length){       /* the next weekend has no session times yet */
    const on=fo.d<=localToday(), when=fo.group.length>1?fmtRange({d:fo.d,t:daysBetween(fo.d,fo.end)+1}):fmtRange(fo.first);
    sec.hidden=false; document.getElementById("schedTitle").textContent=on?"This weekend":schedEv?"Later this season":"Next up";
    document.getElementById("schedDays").innerHTML="";
    document.getElementById("schedList").innerHTML=`<div class="item nextcard"><div><h4>${esc(names)}</h4><p class="series">${esc(when)}${fo.group.length?` · ${esc([...new Set(fo.group.map(e=>e.s))].join(" + "))}`:""}</p><p class="series">Session times are not published yet. They will show here once the series releases them.</p></div></div>`;
    return;
  }
  sec.hidden=false; document.getElementById("schedTitle").textContent=(lit?lead.e:names)||cur.eventName||"This weekend"; const now=new Date();
  const days=[...new Set(ss.flatMap(s=>s.until?[s.d,s.until]:[s.d]))].sort();
  if(!days.includes(schedDay)){ const t=now.toLocaleDateString("en-CA",{timeZone:cur.tz}); schedDay=days.includes(t)?t:(days.find(d=>d>=t)||days[0]); }
  document.getElementById("schedDays").innerHTML=days.map(d=>{ const [y,m,dd]=d.split("-").map(Number), wd=new Date(Date.UTC(y,m-1,dd,12)).toLocaleDateString("en-US",{timeZone:"UTC",weekday:"short"});
    const live=ss.some(s=>onDay(s,d)&&s.start<=now&&now<s.end); return `<button class="day${d===schedDay?" on":""}${live?" live":""}" aria-pressed="${d===schedDay}" onclick="pickDay('${d}')"><small>${wd}</small><b>${dd}</b></button>`; }).join("");
  document.getElementById("schedList").innerHTML=ss.map((s,i)=>({s,i})).filter(x=>onDay(x.s,schedDay)).map(({s,i})=>{ const live=s.start<=now&&now<s.end, past=s.end<=now, sr=seriesFor(s.n);
    const cl=sr?carsFor(sr,s.n):[], chips=(cl.length>1||(sr&&cl.length&&cl.length<sr.cars.length))?`<span class="chips">${cl.map(chipHtml).join("")}</span>`:"";
    const nm=lit?/^(.*?) - (.+)$/.exec(s.n):null;   /* Classic: the session, then its series on a line of its own; class tags are one tap away */
    const inner=`<div class="st">${spanTime(s,s.start)}${s.est?"":`<small>to ${spanTime(s,s.end)}</small>`}</div><div class="sn"${sr?` role="button" tabindex="0" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();this.click()}"`:""}>${nm?`${nm[1]}<small>${nm[2].replace(/ Championship(?= \(|$)/,"")}</small>`:s.n}${s.fan?"<em class=\"fanTag\">At the track</em>":""}${live?"<em>On track now</em>":(!past&&s.start-now<36e5?`<em>${relTime(s.start-now)}</em>`:"")}${lit?"":chips}</div>${sr&&!lit?`<span class="ib" aria-hidden="true">i</span>`:""}`;
    const on=isStarred(cur,s), star=past||live?"":`<button class="sstar${on?" on":""}" aria-pressed="${on}" aria-label="${on?"Remove from my sessions":"Alert me before"}: ${esc(s.n)}" onclick="event.stopPropagation();toggleStar(${i})"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg></button>`;
    const kcls=s.fan?" k-f":sessTint(s.n);
    return sr?`<div class="sess tap${kcls} ${live?"live":past?"past":""}" onclick="showInfo(${i})">${inner}${star}</div>`:`<div class="sess${kcls} ${live?"live":past?"past":""}">${inner}${star}</div>`; }).join("");
  const mineN=ss.filter(x=>x.end>now&&isStarred(cur,x)).length, soonN=ss.filter(x=>x.end>now).length;
  document.getElementById("schedTools").innerHTML="";
}
/* ---- series guide (data/series.js) ---- */
function seriesFor(name){ return SERIES.find(s=>s.match.test(name))||null; }
/* qualifying and races get their own tint in every schedule list (practice, parades, autograph sessions and tests stay plain): sessTint(name) gives the class */
function sessTint(n){
  if(/qualif|shootout|superpole|hyperpole/i.test(n)) return " k-q";
  if(/test|autograph|concert|walk|practice|parade|warm/i.test(n)) return "";
  return /\brace\b|sprint|feature|enduro|hours? of|rolex|petit le mans|battle on the/i.test(n)?" k-r":"";
}
function kindOf(n){ return /qualifying/i.test(n)?"qualifying":/practice/i.test(n)?"practice":"race"; }
const DEFAULT_WATCH={
  practice:"Teams tune their cars for the weekend, so lap times matter less than what the cars are trying. It is a good time to walk the paddock and see the cars up close.",
  qualifying:"Drivers go for one fast lap to decide the starting order. It is short and intense, and the front row is settled here.",
  race:"Position on track is what counts. Watch for passes, pit stops and restarts after yellow flags."
};
/* a guide whose cars carry `m` (a regex on the session name, e.g. HSR run groups) shows only the groups racing in that session; others show every car */
function carsFor(sr,n){   /* the classes a session is for: groups matched by `m`, then a name ending "(TCR)" narrows to that class */
  const all=sr.cars.some(c=>c.m)?sr.cars.filter(c=>c.m&&new RegExp(c.m,"i").test(n)):sr.cars, p=/\(([^)]+)\)\s*$/.exec(n);
  if(p){ const k=p[1].trim().toLowerCase(), one=all.filter(c=>c.n.toLowerCase()===k); if(one.length) return one; }
  return all;
}
function chipLum(h){ return [1,3,5].map(i=>parseInt(h.substr(i,2),16)/255).map(v=>v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0); }
function chipColors(c){   /* a class tag's background, darkened (same hue) until its text reads at 4.5:1 */
  let bg=/^#[0-9a-f]{6}$/i.test(c.c)?c.c:null; const fg=c.fg||"#FFFFFF"; if(!bg||!/^#[0-9a-f]{6}$/i.test(fg)) return [c.c,fg];
  const lf=chipLum(fg); if(lf<.5) return [bg,fg];   /* dark text: the series colour is already light */
  for(let k=1;k>.3;k-=.04){ const t="#"+[1,3,5].map(i=>Math.round(parseInt(c.c.substr(i,2),16)*k).toString(16).padStart(2,"0")).join(""); bg=t; if((lf+.05)/(chipLum(t)+.05)>=4.5) break; }
  return [bg,fg];
}
function chipHtml(c){ const [bg,fg]=chipColors(c); return `<i class="cc" style="--c:${bg};--f:${fg}">${c.n}</i>`; }
/* a series' classes: a card each, or in Classic one list whose rows open */
function classCards(cars){
  const more=c=>`<p>${c.text}</p>${c.spot?`<p class="spot"><b>How to spot it:</b> ${c.spot}</p>`:""}`;
  if(isClassic()) return `<div class="litBox">${cars.map(c=>`<details class="ccRow"><summary class="litRow"><i>${chipHtml(c)}</i><span><b>${c.full}</b><small>${c.type}</small></span>${LIT_CHEV}</summary>${c.pace?`<p>${c.pace}</p>`:""}${more(c)}</details>`).join("")}</div>`;
  return cars.map(c=>`<div class="ccard"><div class="chead">${chipHtml(c)}<div><strong>${c.full}</strong><small>${c.type}</small></div>${c.pace?`<span class="pace">${c.pace}</span>`:""}</div>${more(c)}</div>`).join("");
}
function showInfo(i){
  const s=schedSessions()[i], sr=s&&seriesFor(s.n); if(!sr) return;
  const kind=kindOf(s.n), label={practice:"Practice",qualifying:"Qualifying",race:"Race"}[kind];
  const watch=(sr.watch&&sr.watch[kind])||DEFAULT_WATCH[kind], specials=(sr.specials||[]).filter(x=>x.match.test(s.n)), hit=carsFor(sr,s.n), cl=hit.length?hit:sr.cars, ch=CHAMPS.find(x=>x.guide===sr.id), grp=sr.cars.some(c=>c.m), allBtn=(grp||hit.length<sr.cars.length)&&hit.length&&ch?`<p class="mfine"><button class="btn quiet" onclick="showSeriesInfo('${ch.id}')">All ${esc(ch.name)} ${grp?"groups":"classes"}</button></p>`:"", classes=`<h4 class="mh">${cl.length>1?"The classes":"The car"}</h4>${classCards(cl)}${allBtn}`;
  document.getElementById("infoBody").innerHTML=`
    <div class="mhead">${seriesMark(sr.id,84)}<div><div class="mkick">${sr.tag}</div><h3 id="infoTitle">${sr.name}</h3></div></div><p class="mblurb">${sr.blurb}</p>${isClassic()?classes:""}
    <div class="mnow"><b>${label}: what to watch</b><p>${watch}</p>${specials.map(x=>`<p><b>${x.title}.</b> ${x.text}</p>`).join("")}</div>${isClassic()?"":classes}
    ${sr.rule?`<div class="mrule"><b>Telling them apart</b><p>${sr.rule}</p></div>`:""}
    <p class="mfine">${sr.fine||"A spectator summary based on IMSA's 2026 class lineup. For official details, see IMSA.com."}</p>`;
  openInfo(champOf(sr.id));
}
function showSeriesInfo(id){
  const c=champ(id), sr=c&&SERIES.find(s=>s.id===c.guide); if(!sr) return;
  const classes=`<h4 class="mh">${sr.cars.length>1?"The classes":"The car"}</h4>${classCards(sr.cars)}`;
  document.getElementById("infoBody").innerHTML=`
    <div class="mhead">${seriesMark(sr.id,84)}<div><div class="mkick">${sr.tag}</div><h3 id="infoTitle">${sr.name}</h3></div></div><p class="mblurb">${sr.blurb}</p>${isClassic()?classes:""}
    <div class="mnow"><b>What to watch</b><p>${(sr.watch&&sr.watch.race)||DEFAULT_WATCH.race}</p>${(sr.specials||[]).map(x=>`<p><b>${x.title}.</b> ${x.text}</p>`).join("")}</div>${isClassic()?"":classes}
    ${sr.rule?`<div class="mrule"><b>Telling them apart</b><p>${sr.rule}</p></div>`:""}
    <p class="mfine">${sr.fine||"A spectator summary. For official details, see the series website."}</p>`;
  openInfo(id);
}
function closeInfo(){ document.querySelectorAll("#infoBody iframe").forEach(f=>{ try{ f.src="about:blank"; }catch(e){} f.remove(); });   /* a recap video keeps playing (audio too) behind a hidden popup unless its player is destroyed */
  const m=document.getElementById("infoModal"), open=!m.hidden; if(open) slideAway(m,m.querySelector(".mcard")); m.hidden=true; document.body.style.overflow=""; if(open) focusBack(); }
/* A sheet or pop-up leaves the way it came: a throwaway copy slides down from where it is (mid-swipe too) while the real one
   hides at once, so every open/close/".hidden" check elsewhere keeps working and reopening mid-animation cannot be undone. */
function slideAway(el,card){
  if(!el||matchMedia("(prefers-reduced-motion:reduce)").matches) return;
  const g=el.cloneNode(true); g.removeAttribute("id"); g.querySelectorAll("[id]").forEach(n=>n.removeAttribute("id")); g.querySelectorAll("iframe,video,audio").forEach(n=>n.remove());
  g.setAttribute("aria-hidden","true"); g.inert=true; g.style.pointerEvents="none"; g.style.animation="none";
  const gc=card?g.querySelector("."+card.classList[0]):g, from=(card||el).style.transform||"none";
  el.after(g); if(gc){ gc.style.animation="none"; gc.scrollTop=(card||el).scrollTop; }
  const ease={duration:240,easing:"cubic-bezier(.4,0,1,1)",fill:"forwards"};   /* ease-in: it accelerates away, as a released sheet does */
  const a=gc&&gc.animate([{transform:from},{transform:"translateY(calc(100% + 90px))",opacity:.6}],ease);
  if(card) g.animate([{opacity:1},{opacity:0}],ease);
  const done=()=>g.remove(); if(a) a.finished.then(done,done); setTimeout(done,450);
}
document.addEventListener("keydown",e=>{ if(e.key==="Escape"){ closeInfo(); closeRaceWeek(); } });

/* pull down to dismiss any panel that pops up from the bottom of the screen (the POI/GPS/directions/weather
   sheet, and the session/series info card). Only takes over once the panel is already scrolled to its own top,
   so it never fights with scrolling long content inside it -- the same convention native bottom sheets use. */
function enableSwipeDown(panel,onClose){
  if(!panel) return;
  let sy=0,dy=0,dragging=false,moved=false,ign=false,ly=0,lt=0,v=0;   /* v: finger speed down, px/ms, from the last moves */
  /* the rain radar is a map you pan and pinch inside this sheet: touches there (and any two-finger gesture) are the map's, never the sheet's */
  const reset=()=>{ panel.style.transition=""; panel.style.transform=""; dragging=false; moved=false; dy=0; };
  panel.addEventListener("touchstart",e=>{ if(panel.hidden) return; ign=e.touches.length>1||!!(e.target.closest&&e.target.closest(".radarWrap")); if(ign){ reset(); return; } sy=e.touches[0].clientY; dy=0; v=0; lt=0; moved=false; dragging=panel.scrollTop<=0; panel.style.transition="none"; },{passive:true});
  panel.addEventListener("touchmove",e=>{
    if(panel.hidden) return;
    if(e.touches.length>1) ign=true;
    if(ign){ if(moved||dragging) reset(); return; }
    if(!dragging){ if(panel.scrollTop<=0){ dragging=true; sy=e.touches[0].clientY; } else return; }
    dy=e.touches[0].clientY-sy;
    const y=e.touches[0].clientY, t=e.timeStamp; if(lt&&t>lt) v=.6*((y-ly)/(t-lt))+.4*v; ly=y; lt=t;
    if(dy>4){ moved=true; panel.style.transform=`translateY(${dy}px)`; }
    else if(dy<0){ dragging=false; moved=false; panel.style.transform=""; }
  },{passive:true});
  panel.addEventListener("touchend",e=>{
    if(ign){ reset(); if(!e.touches||e.touches.length===0) ign=false; return; }
    /* a drag past 70 px closes unless flicked back up; a quick flick closes from 25 px, like swipe-back */
    if(moved&&((dy>70&&v>-.2)||(dy>25&&v>.5))) onClose();   /* before the reset, so the sheet leaves from where the finger let go */
    panel.style.transition=""; panel.style.transform="";
    dragging=false; moved=false; dy=0; v=0; lt=0;
  });
}
enableSwipeDown(document.getElementById("sheet"),closeSheet);
enableSwipeDown(document.querySelector("#infoModal .mcard"),closeInfo);
let schedDay=null, schedEv=null;   /* schedEv: a later weekend opened from the Season list; null is the next one */
function schedFocus(){ return focusAt(cur,schedEv&&!eventDone(cur,schedEv)?schedEv:null); }
function schedSessions(){ const f=schedFocus(); return f?sessionsAllOf(cur).filter(x=>x.d>=f.d&&x.d<=f.end):[]; }
function pickEvent(e){ const f=focusAt(cur); schedEv=e&&!(f&&f.group.includes(e))?e:null; schedDay=null; renderSchedule(); renderEvents(); }
function pickEventRow(i){ const e=evRows[i]; if(!e) return; pickEvent(e); document.getElementById("pEvents").scrollIntoView({block:"start"}); }
function pickDay(d){ schedDay=d; renderSchedule(); }
/* the top "On Track / Next" pill: open the events tab on the right day with the current (or next) session in the middle of the screen */
function showNowSession(){
  schedEv=null; const now=new Date(), ss=sessionsResolved(), tgt=ss.find(s=>s.start<=now&&now<s.end)||ss.find(s=>s.start>now);
  if(tgt) schedDay=onDay(tgt,trackDayNow())?trackDayNow():tgt.d;
  document.querySelector(".tabs button[data-p=pEvents]").click(); renderSchedule();
  requestAnimationFrame(()=>{ const l=document.getElementById("schedList"), el=l&&(l.querySelector(".sess.live")||l.querySelector(".sess:not(.past)")); if(el) el.scrollIntoView({block:"center"}); });
}
setInterval(()=>{ if(atTrackNow&&Date.now()-liveActAt>60000){ liveActAt=Date.now(); liveActivitySync(atTrackNow); } if(document.getElementById("home").classList.contains("on")) renderHero(); if(cur){ renderNow(); if(hubMode) renderHub(); if(document.getElementById("pEvents").classList.contains("on")){ renderSchedule(); renderEvents(); } } },30000);
/* origin for walk times and nearest */
function walkOrigin(){ if(userPos&&userPos.inside) return {x:userPos.x,y:userPos.y,l:"you"}; const s=getSpot(); if(s) return {x:s.x,y:s.y,l:"your spot"}; return null; }
function distField(sx,sy){
  const r=cur.route, nx=r.nx, ny=r.ny, rows=walkRows(), N=nx*ny; const dist=new Float64Array(N).fill(Infinity), real=new Float64Array(N).fill(Infinity), done=new Uint8Array(N);
  const id=(x,y)=>y*nx+x; dist[id(sx,sy)]=0; real[id(sx,sy)]=0; const heap=[[0,id(sx,sy)]];
  const push=(it)=>{ heap.push(it); let i=heap.length-1; while(i>0){ const p=(i-1)>>1; if(heap[p][0]<=heap[i][0]) break; [heap[p],heap[i]]=[heap[i],heap[p]]; i=p; } };
  const pop=()=>{ const top=heap[0], last=heap.pop(); if(heap.length){ heap[0]=last; let i=0; for(;;){ const l=2*i+1,rr=l+1; let m=i; if(l<heap.length&&heap[l][0]<heap[m][0]) m=l; if(rr<heap.length&&heap[rr][0]<heap[m][0]) m=rr; if(m===i) break; [heap[m],heap[i]]=[heap[i],heap[m]]; i=m; } } return top; };
  while(heap.length){ const [d,u]=pop(); if(done[u]) continue; done[u]=1; const x=u%nx, y=(u-x)/nx;
    for(let dx=-1;dx<=1;dx++) for(let dy=-1;dy<=1;dy++){ if(!dx&&!dy) continue; const X=x+dx,Y=y+dy; if(X<0||X>=nx||Y<0||Y>=ny) continue; if(rows[Y][X]==="1") continue; if(dx&&dy&&(rows[y][X]==="1"||rows[Y][x]==="1")) continue;
      const step=(dx&&dy?1.4142:1); const w=step*(rows[Y][X]==="2"?0.65:rows[Y][X]==="3"?8:rows[Y][X]==="4"?30:1); const v=id(X,Y); const nd=d+w; if(nd<dist[v]){ dist[v]=nd; real[v]=real[u]+step; push([nd,v]); } } }
  return real;
}
let fieldCache=null;
function walkMetresTo(x,y){
  const o=walkOrigin(); if(!o||!cur.route) return null;
  walkRows(); const key=cur.id+":"+o.x+","+o.y+"|"+walkCache.key; if(!fieldCache||fieldCache.key!==key){ const [sx,sy]=nearestFree(...gridCell(o.x,o.y)); fieldCache={key,dist:distField(sx,sy)}; }
  const [tx,ty]=nearestFree(...gridCell(x,y)); const d=fieldCache.dist[ty*cur.route.nx+tx]; if(!isFinite(d)) return null;
  return d*cur.route.cell*cur.route.mpu;
}
function walkLabel(m){ return distLabel(m); }
function nearest(kind){
  const o=walkOrigin();
  if(!cur.route){ toast("Directions aren\'t available on this track yet."); return; }
  if(!o){ toast("Turn on location, or save your spot, so I know where you are."); showSheet("shGps"); return; }
  const ov=layoutOverrides(); const all=cur.pois.map(p=>applyOv(p,ov[pid(p)])).concat(userStands().map(s=>({k:"food",n:s.n,x:s.x,y:s.y})));
  const label={rest:"restroom",food:"food",water:"water",med:"medical"}[kind];
  const cands=all.map((p,i)=>({p,i})).filter(c=>!c.p.del&&(c.p.k===kind||(kind==="water"&&/water/i.test(c.p.n))));
  if(!cands.length){ toast(kind==="water"?"No water stations mapped at this track yet.":`No ${label} mapped here yet.`); return; }
  let best=null; for(const c of cands){ const m=walkMetresTo(c.p.x,c.p.y); if(m!==null&&(best===null||m<best.m)) best={...c,m}; }
  if(!best){ toast(`Can\'t find a walking route to a ${label} from here.`); return; }
  routeDest=best.i; following=false; devHeading=null; const sel=document.getElementById("dirFrom"); const os=routeOrigins(); sel.innerHTML=os.map(q=>`<option value="${q.v}">${q.l}</option>`).join(""); sel.value=os[0].v;
  const w=document.getElementById("dirWalk"); if(w) w.textContent="Start walking";
  showSheet("shDir"); computeRoute(); routeView(true); document.getElementById("dirTo").textContent=`Nearest ${label}: ${best.p.n}`;
}
/* lot outlines: overrides + editing */
function lotOverrides(){ try{ return JSON.parse(localStorage.getItem(K.lots+cur.id)||"{}"); }catch(e){ return {}; } }
function saveLot(name,pts){ const o=lotOverrides(); o[name]=pts.map(p=>[Math.round(p[0]*10)/10,Math.round(p[1]*10)/10]); try{ localStorage.setItem(K.lots+cur.id, JSON.stringify(o)); }catch(e){} }
function parsePath(d){ return d.replace(/[MLZ]/g," ").trim().split(/\s+/).map(s=>s.split(",").map(Number)).filter(p=>p.length===2&&!isNaN(p[0])); }
function lotPoints(l){ const o=lotOverrides()[l.n]; if(o) return o; if(l.d) return parsePath(l.d); const n=10; return Array.from({length:n},(_,i)=>[l.x+l.r*Math.cos(i/n*2*Math.PI),l.y+l.r*Math.sin(i/n*2*Math.PI)]); }
function ptsPath(pts){ return "M"+pts.map(p=>p[0].toFixed(1)+","+p[1].toFixed(1)).join(" L")+" Z"; }
function lotLayerSvg(t){
  const ov=layoutOverrides(), gone=new Set(t.pois.filter(p=>ov[pid(p)]&&ov[pid(p)].del).map(p=>p.n));
  return (t.lots||[]).map((l,li)=>{ if(gone.has(l.n)) return ""; const pts=lotPoints(l); let s=`<g style="--c:${l.c}" data-lot="${li}"><path class="lotshape" data-lot="${li}" d="${ptsPath(pts)}"/>`;
    if(editing&&parking){ s+=pts.map((p,i)=>{ const q=pts[(i+1)%pts.length]; return `<circle class="mid" data-lot="${li}" data-i="${i}" cx="${(p[0]+q[0])/2}" cy="${(p[1]+q[1])/2}" r="3.5"/>`; }).join("")+pts.map((p,i)=>`<circle class="vtx" data-lot="${li}" data-i="${i}" cx="${p[0]}" cy="${p[1]}" r="5"/>`).join(""); }
    return s+"</g>"; }).join("");
}
function redrawLots(){ const ll=document.getElementById("lotLayer"); if(ll) ll.innerHTML=lotLayerSvg(cur); }
let lastVtxTap=null;
/* parking mode */
const pressed=(id,on)=>{ const b=document.getElementById(id); b.classList.toggle("on",on); b.setAttribute("aria-pressed",on); };
let parking=false;
function setParkingUI(){ redrawLots(); pressed("parkBtn",parking); document.getElementById("mapWrap").classList.toggle("parking",parking); const ll=document.getElementById("lotLayer"); if(ll) ll.style.display=parking?"":"none"; }
function toggleParking(){
  if(!parking&&mode) setMode(null);
  parking=!parking; setParkingUI();
  closeSheet();
  document.querySelectorAll('.poi[data-k="park"]').forEach(el=>el.style.display=parking?"":"none");
  applyView();
}
/* focus modes: Restrooms and Camping work like Parking: only the relevant badges show */
let mode=null, modeAt=0;
/* modes that just filter the map to one kind and highlight the closest one, no popup card */
const QUIET_MODES=["rest","food","merch","view"];
function setMode(m){
  clearNear(); mode=m; const w=document.getElementById("mapWrap"); if(!w) return;
  w.classList.toggle("m-rest",m==="rest"); w.classList.toggle("m-camp",m==="camp"); w.classList.toggle("m-food",m==="food"); w.classList.toggle("m-merch",m==="merch"); w.classList.toggle("m-view",m==="view");
  pressed("restBtn",m==="rest"); document.querySelectorAll(".hubActions button[data-m]").forEach(b=>b.classList.toggle("on",b.dataset.m===m));
  pressed("foodBtn",m==="food");
  /* Merch and Best views have no button on the map (they open from the hub), so while one is on, a small chip says so and clears it */
  const chip=document.getElementById("modeChip"); if(chip){ const lab={merch:"Merch",view:"Best views"}[m]; chip.hidden=!lab; if(lab) chip.firstElementChild.textContent=lab; }
}
function clearMode(){ setMode(null); closeSheet(); applyView(); }
function toggleMode(m){
  if(mode===m){ setMode(null); closeSheet(); applyView(); return; }
  if(parking) toggleParking();
  setMode(m); closeSheet(); refreshMode(!QUIET_MODES.includes(m));
}
function clearNear(){
  document.querySelectorAll(".poi.near").forEach(el=>{ el.classList.remove("near"); const lab=el.querySelector(".plabel"); if(lab&&lab.dataset.orig){ lab.textContent=lab.dataset.orig; delete lab.dataset.orig; } });
}
function refreshMode(show){
  if(!mode) return; clearNear();
  const kind=mode, quiet=QUIET_MODES.includes(mode), o=walkOrigin(), ov=layoutOverrides(), mins=m=>Math.max(1,Math.round(m/80));
  const items=cur.pois.map(p=>applyOv(p,ov[pid(p)])).map((p,i)=>({p,i})).filter(c=>!c.p.del&&c.p.k===kind)
    .map(c=>({...c,m:(o&&cur.route)?walkMetresTo(c.p.x,c.p.y):null}));
  items.sort((a,b)=>((a.m===null)-(b.m===null))||(a.m-b.m));
  const best=items.length&&items[0].m!==null?items[0]:null;
  if(quiet&&best){ const el=document.querySelector(`.poi[data-i="${best.i}"]`); if(el){ el.classList.add("near"); const lab=el.querySelector(".plabel"); lab.dataset.orig=lab.textContent; lab.textContent+=` · ${mins(best.m)} min`; } }
  const noWhere=!o&&(watchId!==null?"Location is on, but you're not at the track. Save your spot to see walk times.":"Turn on location or save your spot to see walk times.");
  const modeLabel={rest:"Restrooms",food:"Concessions",merch:"Merchandise",view:"Best views",camp:"Camping"}[mode];
  document.getElementById("modeDot").style.setProperty("--c",KINDS[kind].c);
  document.getElementById("modeTitle").textContent=modeLabel;
  document.getElementById("modeNote").textContent=quiet
    ? (best?`Closest: ${best.p.n}, ${mins(best.m)} min walk (${walkLabel(best.m)}) from ${o.l}.`:(noWhere||"No walking route found from here."))
    : mode==="view" ? `Good places to watch from. Tap one for details and directions.${o?"":" "+noWhere}`
    : `Camp areas and restrooms.${showersAvailable()?" The blue shower icon marks restrooms with showers.":""}${o?"":" "+noWhere}`;
  const btn=document.getElementById("modeBtn"), go=document.getElementById("modeGo");
  if(quiet&&best){ go.hidden=false; btn.textContent="Directions to closest"; btn.onclick=()=>{ selectPoi(best.i); startDirections(); }; }
  else if(!o&&watchId===null){ go.hidden=false; btn.textContent="Use my location"; btn.onclick=()=>startGps(true); }
  else go.hidden=true;
  document.getElementById("modeList").innerHTML=items.map(c=>`<button class="lotrow" style="--c:${KINDS[kind].c}" onclick="selectPoi(${c.i})"><i></i>${kind==="camp"?(c.p.d||c.p.n):c.p.n}${c.m!==null?`<small>${mins(c.m)} min</small>`:""}</button>`).join("")||`<div class="empty">Nothing mapped here yet.</div>`;
  if(show) showSheet("shMode");
  applyView();
}
/* save my spot */
let placing=false;
function getSpot(){ try{ return JSON.parse(localStorage.getItem(K.spot+cur.id)||"null"); }catch(e){ return null; } }
function setSpot(x,y){ fieldCache=null; const s={x:Math.round(x),y:Math.round(y),t:Date.now()}; try{ localStorage.setItem(K.spot+cur.id, JSON.stringify(s)); }catch(e){} renderSpot(); if(mode) refreshMode(false); showSpot(); }
function renderSpot(){ const s=getSpot(); const btn=document.getElementById("spotBtn"); btn.classList.toggle("set",!!s); btn.classList.toggle("placing",placing); document.getElementById("mapWrap").classList.toggle("placing",placing);
  let layer=document.getElementById("spotLayer"); if(!layer) return; layer.innerHTML=s?`<g id="spotPin" role="button" aria-label="My spot" transform="translate(${s.x},${s.y})"><g class="sc"><path d="M0,2 C-7,-7 -9,-11 -9,-15 a9,9 0 0 1 18,0 c0,4 -2,8 -9,17z" fill="var(--accent)" stroke="#fff" stroke-width="1.8"/><circle cy="-15" r="3.2" fill="#fff"/><text y="10" text-anchor="middle" font-size="10" font-weight="600" fill="var(--ink)" stroke="var(--paper)" stroke-width="2.5" paint-order="stroke">My spot</text></g></g>`:""; applyView(); }
function showSpot(){ const s=getSpot(); if(!s) return; document.getElementById("spotText").textContent=`Saved ${clockDay(s.t)}. Your car, campsite, or seat, so you can find your way back.`; showSheet("shSpot"); }
function saveSpot(){
  if(placing){ placing=false; renderSpot(); toast("Cancelled."); return; }
  if(getSpot()&&!placing){ showSpot(); return; }
  if(userPos&&userPos.inside){ setSpot(userPos.x,userPos.y); toast("Spot saved where you're standing."); return; }
  placing=true; renderSpot(); closeSheet(); toast("Tap the map where your car, campsite, or seat is.");
}
function forgetSpot(){
  fieldCache=null; try{ localStorage.removeItem(K.spot+cur.id); }catch(e){}
  /* the active route can have the spot as either end -- routing TO it (routeDest==="spot") or FROM it
     (the "From" picker set to "spot"); forgetting the spot should drop the drawn line either way. */
  const fromSel=document.getElementById("dirFrom");
  if(routeDest==="spot"||(fromSel&&fromSel.value==="spot")) clearRoute();
  closeSheet(); renderSpot(); if(mode) refreshMode(false); toast("Spot forgotten.");
}
function routeToSpot(){ if(!getSpot()||!cur.route){ toast("Directions aren\'t available on this track yet."); return; } routeDest="spot"; following=false; devHeading=null; const sel=document.getElementById("dirFrom"); const os=routeOrigins(); sel.innerHTML=os.map(o=>`<option value="${o.v}">${o.l}</option>`).join(""); sel.value=os[0].v; const w=document.getElementById("dirWalk"); if(w) w.textContent="Start walking"; showSheet("shDir"); computeRoute(); routeView(true); }
setTimeout(()=>{ liveAutoSetup(); },2500); setTimeout(()=>{ if(!window.__fresh&&!document.getElementById("obv")) liveAutoOffer(); },9000);   /* iPhone app only; a new install has the switch in its welcome screens (js/onboard.js) and is asked here the next time it opens, if it skipped them */
/* developer unlock (prototype stand-in for an editor role) */
let devTaps=0, devTimer=null;
function isDev(){ try{ return localStorage.getItem(K.dev)==="1"||location.hash==="#dev"; }catch(e){ return location.hash==="#dev"; } }
function applyDev(){ const on=isDev(); const b=document.getElementById("editBtn"); if(b) b.hidden=!on; if(!on&&editing) toggleEdit(); const hb=document.getElementById("hubPreviewBtn"); if(hb) hb.hidden=!on; const db=document.getElementById("devBox"); if(db) db.hidden=!on; if(typeof gaTab==="function") gaTab(); if(typeof rlRender==="function") rlRender().catch(()=>{}); }   /* the season-card preview button is developer-only */
function devTap(){ devTaps++; clearTimeout(devTimer); devTimer=setTimeout(()=>devTaps=0,1500);
  if(devTaps>=7){ devTaps=0; devToggle(); } }
/* in the phone apps only a tester account can switch them on (App Store: no hidden features for the public); the website is as before */
async function devToggle(){ const on=!isDev(); if(on&&window.Capacitor&&Capacitor.isNativePlatform()){ let ok=false; try{ ok=!!(await sbRpc("is_tester")); }catch(e){} if(!ok) return; }
  try{ localStorage.setItem(K.dev,on?"1":"0"); }catch(e){} applyDev(); toast(on?"Developer tools unlocked.":"Developer tools hidden."); }
/* edit mode: drag badges */
let editing=false;
document.getElementById("peKind").innerHTML=Object.entries(KINDS).filter(([k])=>k!=="shower").map(([k,v])=>`<option value="${k}">Icon: ${v.label}</option>`).join("");
function layoutOverrides(){ try{ return JSON.parse(localStorage.getItem(K.layout+cur.id)||"{}"); }catch(e){ return {}; } }
function pid(p){ return p.id||p.n; }  /* stable key for edits, so badges can share a display name */
function applyOv(p,o){ if(!o) return p; if(Array.isArray(o)) return {...p,x:o[0],y:o[1]}; const q={...p}; if(o.x!==undefined){q.x=o.x;q.y=o.y;} if(o.n) q.n=o.n; if(o.d!==undefined) q.d=o.d; if(o.k&&KINDS[o.k]) q.k=o.k; if(o.del) q.del=true; if(o.shower!==undefined) q.shower=!!o.shower; return q; }
function getOv(name){ const o=layoutOverrides()[name]; if(!o) return {}; return Array.isArray(o)?{x:o[0],y:o[1]}:o; }
function putOv(name,patch){ const all=layoutOverrides(); const cur_=getOv(name); const merged={...cur_,...patch}; all[name]=merged; try{ localStorage.setItem(K.layout+cur.id, JSON.stringify(all)); }catch(e){} }
function saveOverride(name,x,y){ putOv(name,{x:Math.round(x),y:Math.round(y)}); }
function savePoiEdit(){ if(popI===null||popI>=cur.pois.length) return; const orig=cur.pois[popI]; const n=document.getElementById("peName").value.trim(); if(!n){ toast("Name can\'t be empty."); return; } const kind=document.getElementById("peKind").value; putOv(pid(orig),{n,d:document.getElementById("peDesc").value.trim(),k:kind,shower:kind==="rest"?document.getElementById("peShower").checked:undefined}); renderMap(); renderSpot(); renderFood(); computeRoute(); selectPoi(popI); applyView(); toast("Saved."); }
/* dev mode: add a badge (saved on this device; "Copy layout" exports it so it can be baked into the data) */
let addingBadge=false;
function loadAdded(){ try{ return JSON.parse(localStorage.getItem(K.added+cur.id)||"[]"); }catch(e){ return []; } }
function saveAdded(list){ try{ localStorage.setItem(K.added+cur.id, JSON.stringify(list)); }catch(e){} }
function syncPois(){ if(!cur._base) cur._base=cur.pois; cur.pois=cur._base.concat(loadAdded().map(a=>({...a,added:true}))); }
function startAddBadge(){
  addingBadge=!addingBadge; document.getElementById("mapWrap").classList.toggle("adding",addingBadge);
  const b=document.getElementById("addBadgeBtn"); b.classList.toggle("on",addingBadge); b.textContent=addingBadge?"Cancel adding":"Add badge";
  if(addingBadge){ closeSheet(); toast("Tap the map where the new badge goes."); }
}
function createBadge(x,y){
  const id="new-"+Date.now().toString(36), list=loadAdded(); list.push({id,k:"info",n:"New badge",d:"",x:Math.round(x),y:Math.round(y)}); saveAdded(list);
  startAddBadge(); if(!layers.has("info")){ layers.add("info"); renderLegend(); }
  syncPois(); renderMap(); renderSpot(); applyView(); selectPoi(cur.pois.findIndex(p=>p.id===id)); toast("Badge added. Give it a name and an icon below.");
}
function deletePoi(){
  if(popI===null||popI>=cur.pois.length) return; const orig=cur.pois[popI], name=document.getElementById("pcName").textContent;
  if(!confirm(`Delete "${name}" from the map?\n\n"Reset badges" brings deleted badges back.`)) return;
  if(orig.added){ saveAdded(loadAdded().filter(a=>a.id!==orig.id)); const all=layoutOverrides(); delete all[orig.id]; try{ localStorage.setItem(K.layout+cur.id, JSON.stringify(all)); }catch(e){} syncPois(); } else putOv(pid(orig),{del:true});
  if(routeDest===popI) clearRoute(); closeSheet(); renderMap(); renderSpot(); renderFood(); redrawLots(); applyView(); toast("Deleted.");
}
function revertPoiEdit(){ if(popI===null||popI>=cur.pois.length) return; const orig=cur.pois[popI]; const o=getOv(pid(orig)); delete o.n; delete o.d; delete o.k; delete o.shower; const all=layoutOverrides(); if(Object.keys(o).length) all[pid(orig)]=o; else delete all[pid(orig)]; try{ localStorage.setItem(K.layout+cur.id, JSON.stringify(all)); }catch(e){} renderMap(); renderFood(); applyView(); selectPoi(popI); toast("Name, icon and description reverted."); }
function toggleEdit(){ editing=!editing; if(!editing&&addingBadge) startAddBadge(); setTimeout(redrawLots,0); document.getElementById("editBtn").classList.toggle("on",editing); document.getElementById("editBar").hidden=!editing; document.getElementById("mapWrap").classList.toggle("editing",editing); document.getElementById("layoutOut").hidden=true; if(editing) toast("Drag badges to move them. Tap one to rename."); }
function exportLayout(){ const o=layoutOverrides(); const ta=document.getElementById("layoutOut"); ta.hidden=false; ta.value=JSON.stringify({track:cur.id,moved:o,lots:lotOverrides(),added:loadAdded()},null,1); ta.select(); try{ navigator.clipboard&&navigator.clipboard.writeText(ta.value).then(()=>toast("Layout copied. Paste it to me in the chat.")); }catch(e){} }
function resetLayout(){ if(!confirm("Reset all badge edits on this device?\n\nThis also removes badges you added.")) return; try{ localStorage.removeItem(K.layout+cur.id); localStorage.removeItem(K.lots+cur.id); localStorage.removeItem(K.added+cur.id); }catch(e){} syncPois(); renderMap(); renderSpot(); renderFood(); redrawLots(); applyView(); toast("Badges reset to the original layout."); }

let view=null;
let lastLf=null, lastZ=0;
window.addEventListener("resize",()=>{ clearTimeout(window._rz); window._rz=setTimeout(()=>{
  if(!cur||!document.getElementById("detail").classList.contains("on")) return; const w=document.getElementById("mapWrap"), sz=w.clientWidth+"x"+w.clientHeight; if(sz===lastSize) return; lastSize=sz;
  limits=null; if(view&&view===fitted){ view=fitted=fitView(); } else if(view){ view=clampView(view); } applyView(); },150); });
let lastTwf=1, lastRzf=1;
function applyView(light){       /* light: only move/scale during a gesture; the label layout runs when it ends */
  const svg=document.getElementById("mapSvg"); if(!svg) return;
  if(view) svg.setAttribute("viewBox",view.map(n=>+n.toFixed(2)).join(" "));
  const v=view||cur.vb, z=cur.vb[2]/v[2];
  if(light===true&&Math.abs(z-lastZ)<1e-9) return;     /* a plain pan changes nothing else */
  lastZ=z;
  if(!limits) computeLimits();
  /* Badge size (Dec 1 2026): chosen on screen, not from the map's own scale. Badges were drawn at a fixed size in map units, so on a big circuit (Nordschleife, Le Mans) or at the opening zoom they came out 4 to 13 px across, too small to make out. Now the badge itself (the 19.8-unit coloured circle, 34 units with its hit area) is about 22 px at the opening zoom, grows very gently as you zoom in (zr^0.2) to at most 26 px, and shrinks to no less than 18 px when you zoom out (retuned from 20 / 32 / 15 after the owner found them too small zoomed out and too large zoomed in). */
  const zr=limits&&limits.mw?limits.fw/v[2]:1, dv=limits&&limits.mw?Math.max(18,Math.min(26,22*Math.pow(zr,0.2))):9, k=limits&&limits.mw?(dv/19.8)*v[2]/(limits.mw*HK):Math.pow(1/z,0.85);
  const lfPx=Math.min(10*dv/19.8,12.5);   /* a badge's name stays readable but never grows past about 12 px, so zooming in does not fill the map with big text */
  { const lf=(lfPx/(10*dv/19.8)).toFixed(2); if(lf!==lastLf){ lastLf=lf; svg.style.setProperty("--lf",lf); } }   /* only when it changes: a style change on the map root makes the browser re-check every shape */
  /* Track (and pit lane) width: as drawn at the opening zoom; zooming in keeps it the same width on screen until it is as
     wide as a narrow real track (9 m, so the two sides of a divided road stay apart), then it scales with the map. Without this a street circuit drawn 30+ m wide merges the
     two sides of a divided road it races out and back on (Baku's Neftchilar Avenue). */
  if(!limits) computeLimits();
  const tw0=cur.tw||7, zf=limits&&limits.fw?limits.fw/v[2]:z, floorW=cur.route?9/cur.route.mpu:tw0;
  const twf=Math.max(Math.min(1,floorW/tw0), 1/Math.max(1,zf));
  if(twf!==lastTwf){ lastTwf=twf; svg.querySelectorAll(".twx").forEach(el=>el.setAttribute("stroke-width",(+el.dataset.w*twf).toFixed(2))); }
  /* roads, paths and bridges the same way: as drawn at the opening zoom, then the same width on screen until a main road
     (7 units x the track's --lw) is down to a real 12 m; past that they scale with the map */
  const roadFloor=cur.route?Math.min(1,12/(7*(cur.lw||1)*cur.route.mpu)):1, rzf=Math.max(roadFloor,1/Math.max(1,zf));
  if(rzf!==lastRzf){ lastRzf=rzf; svg.style.setProperty("--rz",rzf.toFixed(3)); }
  svg.querySelectorAll(".sc").forEach(el=>el.setAttribute("transform",(el.classList.contains("noturn")?"":`rotate(${heading}) `)+`scale(${k})`));
  if(light===true) return;
  positionPop();
  const inMode=el=>mode==="rest"?el.dataset.k==="rest":mode==="camp"?(el.dataset.k==="camp"||el.dataset.k==="rest"):false;
  const isNear=el=>el.classList.contains("near");
  svg.querySelectorAll(".poi.minor").forEach(el=>el.classList.remove("minor"));
  let pois=[...svg.querySelectorAll(".poi")].filter(el=>mode?inMode(el):el.style.display!=="none").sort((a,b)=>(isNear(b)-isNear(a))||(a.dataset.tier-b.dataset.tier));
  const px=svg.getBoundingClientRect().width/v[2];
  declutter(svg,pois,k*px);
  /* A busy map opens with the badges most people look for; the rest wait until you zoom in a little. Counted in the opening view, so panning never makes badges come and go. */
  if(!mode&&!parking&&!editing&&zr<MINOR_ZOOM){
    const f=fitView(), hw=f[2]/HK/2, hh=f[3]/HK/2, cx=f[0]+f[2]/2, cy=f[1]+f[3]/2;
    const main=el=>!MINOR_KINDS.has(el.dataset.k)||isNear(el)||el.classList.contains("sel");
    const open=pois.filter(el=>!el.classList.contains("decl")&&Math.abs(el.dataset.x-cx)<hw&&Math.abs(el.dataset.y-cy)<hh);
    if(open.length>BUSY_MAP&&open.filter(main).length>=15){   /* a map that is mostly camping and info (Talladega) keeps them */
      pois=pois.filter(el=>{ el.classList.toggle("minor",!main(el)); return main(el); });
      declutter(svg,pois,k*px); } }
  layoutNames(svg,pois,{zr,lfPx,k,v,must:el=>(parking&&el.dataset.k==="park")||inMode(el)||isNear(el)});
}
const BUSY_MAP=40, MINOR_ZOOM=1.3, MINOR_KINDS=new Set(["info","camp","merch"]);
/* Names never cover a badge, a "+N" bubble or each other. Corner names come first: each moves to the nearest clear spot, or waits for more zoom. Badge names appear as you zoom in from the opening view. Positions are calculated, not measured on screen: a turning map is still moving when this runs. */
function layoutNames(svg,pois,o){
  const wrap=document.getElementById("mapWrap"), cw=wrap.clientWidth, ch=wrap.clientHeight, wr=wrap.getBoundingClientRect();
  const u=document.getElementById("mapHolder").offsetWidth/o.v[2], q=o.k*u, a=-heading*Math.PI/180, co=Math.cos(a), si=Math.sin(a), mx=o.v[0]+o.v[2]/2, my=o.v[1]+o.v[3]/2;   /* u: screen px per map unit; q: per badge unit */
  const at=(x,y)=>{ const dx=(x-mx)*u, dy=(y-my)*u; return [cw/2+dx*co-dy*si, ch/2+dx*si+dy*co]; };
  const box=(x,y,w,h)=>({left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2}), onScreen=b=>b.right>0&&b.left<cw&&b.bottom>0&&b.top<ch;
  const hit=(p,r)=>p.left<r.right&&r.left<p.right&&p.top<r.bottom&&r.top<p.bottom;
  const pins=pois.filter(el=>!el.classList.contains("decl")).map(el=>{ const [x,y]=at(+el.dataset.x,+el.dataset.y); return {el,x,y,b:box(x,y,(el.dataset.sh==="1"?36:20)*q,20*q)}; }).filter(p=>onScreen(p.b));
  const blocks=pins.slice(), placed=[]; pins.forEach(p=>{ if(p.el.querySelector(".cnt").style.display!=="none") blocks.push({b:box(p.x+11*q,p.y-11*q,16*q,15*q)}); });
  const fabs=[...document.querySelectorAll("#mapWrap .fab,#nowPill")].map(e=>e.getBoundingClientRect()).filter(b=>b.width).map(b=>({left:b.left-wr.left,right:b.right-wr.left,top:b.top-wr.top,bottom:b.bottom-wr.top}));
  const free=(b,own)=>!blocks.some(p=>!(own&&p.el===own)&&hit(b,p.b))&&!placed.some(r=>hit(b,r));
  const texts=[...svg.querySelectorAll(".cl")].map(g=>{ const t=g.querySelector("text"); t.removeAttribute("dx"); t.removeAttribute("dy"); t.style.display=""; const m=/translate\(([-\d.]+),([-\d.]+)/.exec(g.getAttribute("transform")); return {t,p:at(+m[1],+m[2])}; });
  texts.forEach(e=>{ e.bb=e.t.getBBox(); });
  texts.forEach(({t,p,bb})=>{ const b0=box(p[0],p[1]+(bb.y+bb.height/2)*q,bb.width*q,bb.height*q*.8); if(!onScreen(b0)) return; const w=bb.width*q/2+12;
    for(const [x,y] of [[0,0],[0,-14],[0,14],[0,-24],[0,24],[w,0],[-w,0],[w,-12],[-w,-12],[w,12],[-w,12],[0,-34],[0,34]]){
      const b={left:b0.left+x,right:b0.right+x,top:b0.top+y,bottom:b0.bottom+y};
      if(free(b)&&!fabs.some(f=>hit(b,f))){ if(x) t.setAttribute("dx",(x/q).toFixed(2)); if(y) t.setAttribute("dy",(y/q).toFixed(2)); placed.push(b); return; } }
    t.style.display="none"; });
  const min={1:1.35,2:2,3:2.8}, on=new Set();
  pins.forEach(({el,x,y})=>{ const must=o.must(el); if(!must&&o.zr<min[+el.dataset.tier]) return;
    const b=box(x,y+20*q-o.lfPx*.3,el.querySelector(".plabel").textContent.length*o.lfPx*.6+8,o.lfPx*1.4);
    if(must?placed.some(r=>hit(b,r)):!free(b,el)) return; placed.push(b); on.add(el); });
  svg.querySelectorAll(".poi").forEach(el=>el.querySelector(".plabel").classList.toggle("on",on.has(el)));
}
/* Zoomed out, badges that would sit on top of each other collapse into the most important one, which wears a
   "+N" bubble; zooming in separates them. The selected badge, the one you're heading to and anything in a
   finder mode (restrooms, camping, parking) always stay. unit = on-screen pixels per badge-size unit. */
const CROWD_MIN=4;   /* a group of overlapping badges only collapses once it holds this many; smaller groups stay as they are */
function declutter(svg,pois,unit){
  svg.querySelectorAll(".poi.decl").forEach(el=>el.classList.remove("decl"));
  svg.querySelectorAll(".poi .cnt").forEach(g=>{ g.style.display="none"; });
  if(mode||parking) return;
  const gap=18*unit*1.4, r=svg.getBoundingClientRect(), v=view||cur.vb, px=r.width/v[2];
  const sel=el=>el.classList.contains("sel")||isNearEl(el);
  const els=pois.filter(el=>el.style.display!=="none").map(el=>({el,x:(+el.dataset.x-v[0])*px,y:(+el.dataset.y-v[1])*px}));
  /* group badges that overlap (directly or through a neighbour) */
  const grp=els.map((_,i)=>i), find=i=>grp[i]===i?i:(grp[i]=find(grp[i]));
  for(let i=0;i<els.length;i++) for(let j=i+1;j<els.length;j++) if(Math.hypot(els[i].x-els[j].x,els[i].y-els[j].y)<gap) grp[find(j)]=find(i);
  const groups={}; els.forEach((e,i)=>(groups[find(i)]=groups[find(i)]||[]).push(e));
  Object.values(groups).forEach(g=>{
    if(g.length<CROWD_MIN) return;
    const order=g.slice().sort((a,b)=>(sel(b.el)-sel(a.el))||(a.el.dataset.tier-b.el.dataset.tier)||((KEEP[a.el.dataset.k]??9)-(KEEP[b.el.dataset.k]??9)));
    const kept=[];
    order.forEach(e=>{ const host=sel(e.el)?null:kept.find(q=>Math.hypot(q.x-e.x,q.y-e.y)<gap);
      if(host){ e.el.classList.add("decl"); host.n++; } else kept.push({el:e.el,x:e.x,y:e.y,n:0}); });
    kept.forEach(q=>{ if(q.n){ const c=q.el.querySelector(".cnt"); c.querySelector("text").textContent="+"+q.n; c.style.display=""; } });
  });
}
/* who wins a spot when badges collide: safety first, then getting around, then the rest */
const KEEP={med:0,gate:1,cross:2,screen:3,view:3,stand:4,food:5,rest:5,merch:6,info:6,camp:7};
const isNearEl=el=>el.classList.contains("near");
/* bottom sheet */
let sheetState=null;
/* VoiceOver: a sheet that opens takes the focus to its title, and closing it gives the focus back to what opened it. iPhone never focuses a tapped button, so the last tap is remembered; a button drawn again since (the hub, every 30 s) is found by what it does. */
let lastTap=null, sheetFrom=null;
document.addEventListener("click",e=>{ lastTap=e.target.closest?e.target.closest("button,a,summary,[role=button]"):null; },true);
function focusIn(box,title){ sheetFrom=lastTap; const h=title||box.querySelector(".sclose"); if(h){ h.tabIndex=h.matches("button")?0:-1; h.focus({preventScroll:true}); } }
function focusBack(){ let b=sheetFrom; sheetFrom=null; if(!b) return; if(!b.isConnected){ const js=b.getAttribute("onclick"); b=js&&[...document.querySelectorAll(b.tagName.toLowerCase()+"[onclick]")].find(x=>x.getAttribute("onclick")===js); } if(b) b.focus({preventScroll:true}); }
const TALL=["shGame","shStandings","shRes"];   /* Classic: long lists rise over the tab bar */
function showSheet(id,series){ const s=document.getElementById("sheet"), from=s.hidden||!sheetFrom?lastTap:sheetFrom, same=!s.hidden&&sheetState===id; sheetState=id; litSheet(s,series); s.classList.toggle("tall",TALL.includes(id)); s.hidden=false; document.getElementById("nearBar").hidden=true; const bd=document.getElementById("sheetBackdrop"); if(bd) bd.hidden=false; s.querySelectorAll(".sv").forEach(v=>v.hidden=(v.id!==id)); s.scrollTop=0;
  if(!same){ const h=document.querySelector(`#${id} :is(strong,h3)`); if(h) s.setAttribute("aria-label",h.textContent); focusIn(s,h); sheetFrom=from; } }
function closeSheet(){ sheetState=null; const wasPoi=popI!==null; const s=document.getElementById("sheet"); const open=s&&!s.hidden; if(open) slideAway(s); if(s) s.hidden=true; const bd=document.getElementById("sheetBackdrop"); if(bd) bd.hidden=true; const nb=document.getElementById("nearBar"); if(nb) nb.hidden=false; popI=null; document.querySelectorAll(".poi.sel").forEach(el=>el.classList.remove("sel")); if(wasPoi) setTimeout(updateHeading,0); const lf=document.getElementById("liveFrame"); if(lf) lf.src=""; closeRadar(); if(open) focusBack(); }
function openLayers(){ if(sheetState==="shLayers") closeSheet(); else showSheet("shLayers"); }
let popI=null;
function selectPoi(i){
  const ov=layoutOverrides(); const all=cur.pois.map(p=>applyOv(p,ov[pid(p)])).concat(userStands().map(s=>({k:"food",n:s.n,d:s.w,p:s.p,h:"Added by you",x:s.x,y:s.y}))); const p=all[i]; if(!p) return;
  popI=i; popPoi=p; document.querySelectorAll(".poi").forEach(el=>el.classList.toggle("sel",el.dataset.i==i));
  document.getElementById("pcDot").style.setProperty("--c",KINDS[p.k].c); document.getElementById("pcDot").innerHTML=isClassic()?`<svg viewBox="-11 -11 22 22" aria-hidden="true"><circle r="9.6" fill="${KINDS[p.k].c}" stroke="#fff" stroke-width="1.4"/><g transform="scale(.74)">${ICON[p.k]}</g></svg>`:"";
  document.getElementById("pcName").textContent=p.n; const say=(p.d||"").split(/(?<=\.) (?=Position\b)/); document.getElementById("pcDesc").innerHTML=say.map(x=>`<span>${esc(x)}</span>`).join(" ");
  const wm=walkMetresTo(p.x,p.y); const wo=walkOrigin(); const walk=wm!==null?`${Math.max(1,Math.round(wm/80))} min walk from ${wo.l} (${walkLabel(wm)})`:null;
  document.getElementById("pcMeta").innerHTML=[walk,KINDS[p.k].label,(p.k==="rest"&&hasShower(p))?"Showers":null,p.p,p.h].filter(Boolean).map(x=>`<span>${x}</span>`).join("");
  const ed=document.getElementById("pcEdit"); const canEdit=editing&&i<cur.pois.length; ed.hidden=!canEdit; document.getElementById("pcGo").hidden=editing||!cur.route;
  document.getElementById("pcMaps").hidden=editing||!cur.geo||!(p.k==="gate"||p.k==="park");
  if(canEdit){ document.getElementById("peName").value=p.n; document.getElementById("peDesc").value=p.d||""; document.getElementById("peKind").value=p.k; document.getElementById("peShower").checked=hasShower(p); syncShowerRow(); }
  document.getElementById("pcFix").hidden=editing||i>=cur.pois.length;   /* your own added stands are yours to fix */
  if(typeof photoSheet==="function") photoSheet(p,i);
  showSheet("shPoi"); updateHeading();
}
/* real-world driving directions to a gate or a parking lot, for the drive in -- separate from the in-app
   walking "Directions" above, which only makes sense once you are already inside the venue on foot. Asks
   which maps app, since Apple Maps has nothing to open on an Android phone. */
let popPoi=null;
function openPoiInMaps(provider){
  if(!popPoi||!cur.geo) return;
  const g=xyToGeo(popPoi.x,popPoi.y), lat=g.lat.toFixed(6), lng=g.lng.toFixed(6);
  const url=provider==="google"?`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`:`https://maps.apple.com/?daddr=${lat},${lng}&dirflg=d`;
  window.open(url,"_blank");
}
function closePoi(){ if(sheetState==="shPoi") closeSheet(); else { popI=null; document.querySelectorAll(".poi.sel").forEach(el=>el.classList.remove("sel")); } }
function positionPop(){}
/* The map holder is 150% of the screen (centred), so the visible part is its middle two thirds.
   frame() measures the free band between the floating controls (top pill / back button above, buttons and tab bar below);
   viewFor() picks the view that puts a map box in the middle of that band. */
let HK=1.5;     /* holder size as a multiple of the screen: big enough that its shortest side covers the screen's diagonal, so a turned map never shows the holder's edge */
function frame(){
  const wrap=document.getElementById("mapWrap"); if(!wrap) return null;
  const cw=wrap.clientWidth, ch=wrap.clientHeight; if(!cw||!ch) return null;
  const hk=Math.max(1.5,Math.ceil(Math.hypot(cw,ch)/Math.min(cw,ch)*1.02*20)/20);
  if(hk!==HK){ HK=hk; const h=document.getElementById("mapHolder"); if(h){ h.style.width=h.style.height=HK*100+"%"; h.style.left=h.style.top=-(HK-1)*50+"%"; } limits=null; }
  const wr=wrap.getBoundingClientRect(); let top=0, bot=ch, seen=false;
  const shown=e=>e&&!e.hidden&&e.getClientRects().length;
  [document.getElementById("nowPill"),document.querySelector(".fl-tl .fab")].forEach(e=>{ if(shown(e)){ top=Math.max(top,e.getBoundingClientRect().bottom-wr.top); seen=true; } });
  [document.getElementById("nearBar"),document.querySelector(".tabs")].forEach(e=>{ if(shown(e)){ bot=Math.min(bot,e.getBoundingClientRect().top-wr.top); } });
  top=seen?top+28:104; bot=ch-bot+22; if(bot<90) bot=176;
  return {cw,ch,top:Math.min(top,ch*.3),bot:Math.min(bot,ch*.4),padX:Math.min(24,cw*.06)};
}
function viewFor(f,x0,y0,x1,y1){
  const bw=Math.max(1,x1-x0), bh=Math.max(1,y1-y0), s=Math.min((f.cw-f.padX*2)/bw,Math.max(f.ch*.3,f.ch-f.top-f.bot)/bh);   /* screen px per map unit */
  const vw=HK*f.cw/s, vh=HK*f.ch/s, cx=(x0+x1)/2, cy=(y0+y1)/2+(f.bot-f.top)/2/s;                                       /* nudge into the free band */
  return [cx-vw/2,cy-vh/2,vw,vh];
}
function circuitBox(){ const path=document.getElementById("trackPath"); if(!path) return null; try{ const b=path.getBBox(); return b.width&&b.height?[b.x,b.y,b.x+b.width,b.y+b.height]:null; }catch(e){ return null; } }
function fitView(){ const f=frame(), c=circuitBox(); return f&&c?viewFor(f,...c):[...cur.vb]; }
/* the venue = circuit plus every badge; you can look anywhere in it, but not drift off the map */
/* zoom-out never goes past this many times the fitted circuit's width, even where parking and gates lie far away (you can still pan there zoomed in) */
const MAX_OUT=2;
let limits=null;
/* where the map has something to show (Nov 29 2026): the streets, the circuit and every badge, plus a small margin, clipped to the downloaded rectangle. The screen never shows ground beyond this (no blank grass past the last street), and zoom-out stops where the screen would. */
function dataExtent(t,c,pts){
  let x0=c[0],y0=c[1],x1=c[2],y1=c[3];
  /* a track the cover tool (tools/track-data/extend_cover.py) has been run on carries `cov`: the area the map really covers (big enough to zoom all the way out and turn to any angle). That is the edge of the map. */
  if(t.cov&&t.cov.length===4){ const v=t.vb; x0=Math.min(x0,t.cov[0]); y0=Math.min(y0,t.cov[1]); x1=Math.max(x1,t.cov[2]); y1=Math.max(y1,t.cov[3]);
    pts.forEach(p=>{ x0=Math.min(x0,p.x); y0=Math.min(y0,p.y); x1=Math.max(x1,p.x); y1=Math.max(y1,p.y); });
    return [Math.max(v[0],x0),Math.max(v[1],y0),Math.min(v[0]+v[2],x1),Math.min(v[1]+v[3],y1)]; }
  if(t._ext0===undefined){ let a=1e9,b=1e9,e=-1e9,g=-1e9; const re=/-?\d+\.?\d*/g;
    ((t.base&&t.base.lines)||[]).forEach(l=>{ const n=l.d.match(re)||[]; for(let i=0;i+1<n.length;i+=2){ const x=+n[i], y=+n[i+1]; if(x<a)a=x; if(x>e)e=x; if(y<b)b=y; if(y>g)g=y; } });
    t._ext0=a<1e9?[a,b,e,g]:null; }
  if(t._ext0){ x0=Math.min(x0,t._ext0[0]); y0=Math.min(y0,t._ext0[1]); x1=Math.max(x1,t._ext0[2]); y1=Math.max(y1,t._ext0[3]); }
  pts.forEach(p=>{ x0=Math.min(x0,p.x); y0=Math.min(y0,p.y); x1=Math.max(x1,p.x); y1=Math.max(y1,p.y); });
  const px=(x1-x0)*.04, py=(y1-y0)*.04, v=t.vb;
  return [Math.max(v[0],x0-px),Math.max(v[1],y0-py),Math.min(v[0]+v[2],x1+px),Math.min(v[1]+v[3],y1+py)];
}
function computeLimits(){
  const f=frame(), c=circuitBox(); if(!f||!c){ limits=null; return; }
  let [x0,y0,x1,y1]=c; const ov=layoutOverrides(), pts=cur.pois.map(p=>applyOv(p,ov[pid(p)])).concat(userStands()).filter(p=>!p.del);
  pts.forEach(p=>{ x0=Math.min(x0,p.x); y0=Math.min(y0,p.y); x1=Math.max(x1,p.x); y1=Math.max(y1,p.y); });
  const E=dataExtent(cur,c,pts), px=(x1-x0)*.06, py=(y1-y0)*.06, v=[E[0],E[1],E[2]-E[0],E[3]-E[1]]; x0=Math.max(v[0],x0-px); y0=Math.max(v[1],y0-py); x1=Math.min(v[0]+v[2],x1+px); y1=Math.min(v[1]+v[3],y1+py);
  const fv=viewFor(f,...c);   /* the fitted view's visible part (middle two thirds of the holder): always allowed, so the opening view is never pushed */
  limits={mw:f.cw,fw:fv[2],F:{x:fv[0]+fv[2]*(1-1/HK)/2,y:fv[1]+fv[3]*(1-1/HK)/2,w:fv[2]/HK,h:fv[3]/HK},B:{x:x0,y:y0,w:x1-x0,h:y1-y0},maxW:Math.max(fv[2],Math.min(Math.max(Math.min(viewFor(f,x0,y0,x1,y1)[2],fv[2]*MAX_OUT),fv[2]*1.25),HK*(cur.cov?Math.min(v[2],v[3])/Math.hypot(1,f.ch/f.cw):Math.min(v[2],v[3]*f.cw/f.ch))*1.02)),E:{x0:E[0],y0:E[1],x1:E[2],y1:E[3]}}   /* and never wider than the downloaded map itself: past its edge the screen would show blank ground (the Nordschleife map is as big as its circuit) */   /* zoom-out reaches the whole venue (circuit + every badge, so a short track with far-off parking can be seen whole); at least 1.25x the fitted circuit */;
}
function clampView(v){
  if(!limits) computeLimits(); if(!limits) return v;
  let [x,y,w,h]=v; const nw=Math.max(cur.vb[2]/8,Math.min(limits.maxW,w));
  if(nw!==w){ const r=nw/w, cx=x+w/2, cy=y+h/2; w=nw; h*=r; x=cx-w/2; y=cy-h/2; }
  /* Panning is limited to the venue (circuit + every badge: gates, parking, stands...), not the whole downloaded map
     rectangle, which for many tracks runs far past anything a fan would walk to. The visible part of the holder is its
     middle two thirds (see frame()); that part may run past the venue by a small margin. When it is bigger than the
     venue (zoomed out), it can sit anywhere that keeps the whole venue on screen. The venue is already clipped to the mapped rectangle. */
  const B=limits.B, vw=w/HK, vh=h/HK, f=frame(), su=f?f.cw/vw:1;   /* su: screen px per map unit */
  /* the floating buttons cover the top and bottom of the screen, so the venue may run under them by that much */
  const padLo=f?f.top/su:0, padHi=f?dirPad(f)/su:0;
  const fit=(lo,size,vis,pos,flo,fsize,pl=0,ph=0)=>{        /* pos = left/top of the holder; returns the clamped value */
    const m=vis*.1;                                                   /* margin: a tenth of the screen, at any zoom */
    let a=lo-m-pl, b=lo+size+m+ph;                                   /* allowed span for the visible part: the venue + margin */
    if(useF){ a=Math.min(a,flo); b=Math.max(b,flo+fsize); }            /* at the opening zoom or further out, also wherever the opening view reaches */
    const v=pos+(vis*HK-vis)/2;                                      /* visible part's left/top */
    let nv; if(vis<=b-a) nv=Math.min(b-vis,Math.max(a,v)); else nv=Math.min(a,Math.max(b-vis,v));
    return nv-(vis*HK-vis)/2;
  };
  const F=limits.F, useF=w>=limits.fw*.98;
  let X=fit(B.x,B.w,vw,x,F.x,F.w), Y=fit(B.y,B.h,vh,y,F.y,F.h,padLo,padHi);
  /* the screen itself stays inside what the map has to show (streets, circuit, badges): no blank ground past the last street. When the screen is bigger than that (a small map zoomed out) it is centred instead. */
  /* Turned map (Nov 29 2026): the screen is a rectangle that turns with the map, so what it shows is a tilted rectangle. Its bounding box (bw x bh) is what must stay inside the streets; where the box is bigger than the map the view zooms in until it fits (a turned map cannot be zoomed out as far), so a turn never shows blank corners. */
  { const E=limits.E, ox=(w-vw)/2, oy=(h-vh)/2, lx=X+ox, ly=Y+oy, hr=heading*Math.PI/180, ca=Math.abs(Math.cos(hr)), sa=Math.abs(Math.sin(hr));
    let bw=ca*vw+sa*vh, bh=sa*vw+ca*vh;
    if(sa>.01){ let r=1; const Ew=E.x1-E.x0, Eh=E.y1-E.y0; if(Ew>=vw) r=Math.min(r,Ew/bw); if(Eh>=vh) r=Math.min(r,Eh/bh);
      if(r<.9999){ const cx=lx+vw/2, cy=ly+vh/2; w*=r; h*=r; X=cx-w/2; Y=cy-h/2; return clampView([X,Y,w,h]); } }
    const cx=lx+vw/2, cy=ly+vh/2;
    const ncx=E.x1-E.x0>=bw?Math.min(E.x1-bw/2,Math.max(E.x0+bw/2,cx)):(E.x0+E.x1)/2, ncy=E.y1-E.y0>=bh?Math.min(E.y1-bh/2,Math.max(E.y0+bh/2,cy)):(E.y0+E.y1)/2;
    X+=ncx-cx; Y+=ncy-cy; }
  return [X,Y,w,h];
}
let anim=0, settleT=0, zRaf=0, panRaf=0, fitted=null, lastSize="";
function cancelAnim(){ if(anim){ cancelAnimationFrame(anim); anim=0; } }
function settle(){ clearTimeout(settleT); settleT=setTimeout(()=>applyView(),140); }     /* labels re-arranged once the gesture pauses */
/* glide to a view: size eases in log space (so zooming feels even), centre moves in a straight line */
function animateView(to,ms=300,isFit){
  cancelAnim(); to=clampView(to); fitted=null; const from=[...(view||cur.vb)], t0=performance.now();
  const fcx=from[0]+from[2]/2, fcy=from[1]+from[3]/2, tcx=to[0]+to[2]/2, tcy=to[1]+to[3]/2;
  const step=now=>{ const u=Math.min(1,(now-t0)/ms), e=1-Math.pow(1-u,3), w=from[2]*Math.pow(to[2]/from[2],e), h=from[3]*Math.pow(to[3]/from[3],e);
    const cx=fcx+(tcx-fcx)*e, cy=fcy+(tcy-fcy)*e; view=[cx-w/2,cy-h/2,w,h]; if(u<1){ applyView(true); anim=requestAnimationFrame(step); } else { anim=0; view=to; if(isFit) fitted=view; applyView(); } };
  anim=requestAnimationFrame(step);
}
function resetView(){ animateView(fitView(),380,true); }
function zoom(f,cx,cy,instant){        /* buttons glide; wheel and pinch pass instant=true and are smoothed by frame */
  if(!view) view=[...cur.vb];
  const [x,y,w,h]=view; cx=cx??x+w/2; cy=cy??y+h/2;
  const nv=clampView([cx-(cx-x)/f, cy-(cy-y)/f, w/f, h/f]);
  if(instant){ view=nv; fitted=null; if(!zRaf) zRaf=requestAnimationFrame(()=>{ zRaf=0; applyView(true); settle(); }); } else animateView(nv,260);
}
function panTo(v){ view=clampView(v); fitted=null; if(!panRaf) panRaf=requestAnimationFrame(()=>{ panRaf=0; applyView(true); }); }
(function(){
  const wrap=document.getElementById("mapWrap"); let drag=null, pinch=null;
  const toUnits=(dx,dy)=>{ const svg=document.getElementById("mapSvg"); const r=svg.getBoundingClientRect(); const k=view[2]/r.width; const a=heading*Math.PI/180, c=Math.cos(a), s=Math.sin(a); return [(dx*c-dy*s)*k,(dx*s+dy*c)*k]; };
  wrap.addEventListener("pointerdown",e=>{ if(e.target.closest(".sheet")) return; mapTouchAt=Date.now(); cancelAnim(); if(!view) view=[...cur.vb]; drag={x:e.clientX,y:e.clientY,v:[...view],poi:e.target.closest(".poi")};
    if(editing&&parking){ const v=e.target.closest(".vtx"), m=e.target.closest(".mid"), sh=e.target.closest(".lotshape"); if(v){ drag.vtx={lot:+v.dataset.lot,i:+v.dataset.i}; } else if(m){ drag.mid={lot:+m.dataset.lot,i:+m.dataset.i}; } else if(sh){ drag.shape=+sh.dataset.lot; } } try{ wrap.setPointerCapture(e.pointerId);}catch(_){} });
  wrap.addEventListener("pointermove",e=>{ if(!drag||pinch) return; const [dx,dy]=toUnits(e.clientX-drag.x,e.clientY-drag.y); if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>4) drag.moved=true;
    if(editing&&parking&&(drag.vtx||drag.shape!==undefined)){ if(!drag.moved) return; const lot=cur.lots[drag.vtx?drag.vtx.lot:drag.shape]; if(!drag.pts0) drag.pts0=lotPoints(lot).map(p=>[...p]);
      let pts; if(drag.vtx){ pts=drag.pts0.map(p=>[...p]); pts[drag.vtx.i]=[drag.pts0[drag.vtx.i][0]+dx,drag.pts0[drag.vtx.i][1]+dy]; } else { pts=drag.pts0.map(p=>[p[0]+dx,p[1]+dy]); }
      drag.ptsNow=pts; const g=document.querySelector(`#lotLayer g[data-lot="${drag.vtx?drag.vtx.lot:drag.shape}"]`); if(g){ g.querySelector(".lotshape").setAttribute("d",ptsPath(pts)); g.querySelectorAll(".vtx").forEach((c,i)=>{ c.setAttribute("cx",pts[i][0]); c.setAttribute("cy",pts[i][1]); }); g.querySelectorAll(".mid").forEach((c,i)=>{ const q=pts[(i+1)%pts.length]; c.setAttribute("cx",(pts[i][0]+q[0])/2); c.setAttribute("cy",(pts[i][1]+q[1])/2); }); }
      return; }
    if(editing&&drag.poi){ if(!drag.moved) return; const el=drag.poi; if(drag.ox===undefined){ drag.ox=+el.dataset.x; drag.oy=+el.dataset.y; } const nx=drag.ox+dx, ny=drag.oy+dy; el.dataset.x=nx; el.dataset.y=ny; el.setAttribute("transform",`translate(${nx},${ny})`); closePoi(); return; }
    panTo([drag.v[0]-dx,drag.v[1]-dy,drag.v[2],drag.v[3]]); });
  window.addEventListener("resize",positionPop);
  /* Dec 17 2026: a badge is only 18 to 26 px across, smaller than a fingertip. A tap on empty map within 22 px of a badge's centre opens the nearest one (a tap on the badge itself works as before). */
  const nearPoi=(cx,cy)=>{ const svg=document.getElementById("mapSvg"), m=svg&&svg.getScreenCTM(); if(!m) return null; let best=null, bd=22*22;
    svg.querySelectorAll(".poi").forEach(el=>{ if(!el.getClientRects().length) return; const x=+el.dataset.x*m.a+m.e, y=+el.dataset.y*m.d+m.f, d=(x-cx)*(x-cx)+(y-cy)*(y-cy); if(d<bd){ bd=d; best=el; } }); return best; };
  wrap.addEventListener("pointerup",e=>{
    if(drag&&editing&&parking){
      if(drag.moved&&drag.ptsNow){ const li=drag.vtx?drag.vtx.lot:drag.shape; const lot=cur.lots[li]; saveLot(lot.n,drag.ptsNow); if(drag.shape!==undefined){ const p=cur.pois.find(q=>q.n===lot.n); if(p){ const ov=getOv(pid(p)); const bx=(ov.x??p.x), by=(ov.y??p.y); const [ddx,ddy]=toUnits(e.clientX-drag.x,e.clientY-drag.y); saveOverride(pid(p),bx+ddx,by+ddy); renderMap(); renderSpot(); } } redrawLots(); applyView(); toast(`Updated ${lot.n}`); drag=null; return; }
      if(!drag.moved&&drag.mid){ const lot=cur.lots[drag.mid.lot]; const pts=lotPoints(lot).map(p=>[...p]); const i=drag.mid.i, q=pts[(i+1)%pts.length]; pts.splice(i+1,0,[(pts[i][0]+q[0])/2,(pts[i][1]+q[1])/2]); saveLot(lot.n,pts); redrawLots(); toast("Corner added. Drag it into place."); drag=null; return; }
      if(!drag.moved&&drag.vtx){ const key=drag.vtx.lot+":"+drag.vtx.i; if(lastVtxTap&&lastVtxTap.key===key&&Date.now()-lastVtxTap.t<700){ const lot=cur.lots[drag.vtx.lot]; const pts=lotPoints(lot).map(p=>[...p]); if(pts.length>3){ pts.splice(drag.vtx.i,1); saveLot(lot.n,pts); redrawLots(); toast("Corner removed."); } lastVtxTap=null; } else { lastVtxTap={key,t:Date.now()}; toast("Tap again to remove this corner."); } drag=null; return; }
    }
    if(drag&&!drag.moved&&!pinch){ if(placing){ const svg=document.getElementById("mapSvg"); const pt=svg.createSVGPoint(); pt.x=e.clientX; pt.y=e.clientY; const m=pt.matrixTransform(svg.getScreenCTM().inverse()); placing=false; setSpot(m.x,m.y); toast("Spot saved."); } else if(addingBadge){ const svg=document.getElementById("mapSvg"); const pt=svg.createSVGPoint(); pt.x=e.clientX; pt.y=e.clientY; const m=pt.matrixTransform(svg.getScreenCTM().inverse()); createBadge(m.x,m.y); } else if(e.target.closest("#spotPin")) showSpot(); else if(drag.poi) selectPoi(+drag.poi.dataset.i); else { const np=editing?null:nearPoi(e.clientX,e.clientY); if(np) selectPoi(+np.dataset.i); else closeSheet(); } }
    else if(drag&&drag.moved&&editing&&drag.poi&&drag.ox!==undefined){ const i=+drag.poi.dataset.i; const p=cur.pois[i]; if(p){ saveOverride(pid(p),+drag.poi.dataset.x,+drag.poi.dataset.y); toast(`Moved: ${p.n}`); } applyView(); }
    drag=null; }); wrap.addEventListener("pointercancel",()=>drag=null);
  /* VoiceOver and the keyboard press a badge without a finger on the map: a click with no pointer before it */
  const press=e=>{ if(Date.now()-mapTouchAt<800) return; if(e.target.closest("#spotPin")) showSpot(); else { const p=e.target.closest(".poi"); if(p) selectPoi(+p.dataset.i); } };
  wrap.addEventListener("click",press);
  const anchorAt=(cx,cy)=>{ const svg=document.getElementById("mapSvg"), m=svg.getScreenCTM(); if(!m) return null; const pt=svg.createSVGPoint(); pt.x=cx; pt.y=cy; const p=pt.matrixTransform(m.inverse()); return [p.x,p.y]; };
  wrap.addEventListener("wheel",e=>{ e.preventDefault(); cancelAnim(); if(!view) view=[...cur.vb]; const a=anchorAt(e.clientX,e.clientY); if(!a) return; zoom(Math.exp(-Math.max(-120,Math.min(120,e.deltaY))*(e.ctrlKey?0.012:0.0022)), a[0], a[1], true); },{passive:false});
  const mid=e=>[(e.touches[0].clientX+e.touches[1].clientX)/2,(e.touches[0].clientY+e.touches[1].clientY)/2], gap=e=>Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);
  const ang=e=>Math.atan2(e.touches[1].clientY-e.touches[0].clientY,e.touches[1].clientX-e.touches[0].clientX)*180/Math.PI;   /* angle between the two fingers, degrees, clockwise on screen */
  wrap.addEventListener("touchstart",e=>{ if(e.touches.length===2){ cancelAnim(); if(!view) view=[...cur.vb]; const m=mid(e); pinch={d:gap(e),v:[...view],m,a:anchorAt(m[0],m[1]),ang:ang(e),tw:0,latched:false,off:0}; } },{passive:true});
  wrap.addEventListener("touchmove",e=>{ if(pinch&&e.touches.length===2&&pinch.a){                 /* zoom about the fingers, and follow them if they drift */
    if(!following){ const an=ang(e); pinch.tw+=angDelta(an,pinch.ang); pinch.ang=an;     /* two-finger twist turns the map: nothing happens until the twist passes 12 degrees (so an ordinary pinch never spins it), then it follows the fingers */
      const hold=document.getElementById("mapHolder");
      if(!pinch.latched&&Math.abs(pinch.tw)>12){ pinch.latched=true; pinch.off=Math.sign(pinch.tw)*12; pinch.h0=heading; if(hold) hold.style.transition="none"; }
      if(pinch.latched){ heading=pinch.h0-(pinch.tw-pinch.off); userRot=true; if(hold) hold.style.transform=`rotate(${-heading}deg)`; updateCompass(); } }
    const f=gap(e)/pinch.d, [x,y,w,h]=pinch.v, [ax,ay]=pinch.a; let nv=clampView([ax-(ax-x)/f, ay-(ay-y)/f, w/f, h/f]);   /* size and anchor first (this fixes the zoom), then the drift of the fingers, then clamp again: the drift used to be added after the clamp, so two fingers could carry the map off its edge */
    const m=mid(e), svg=document.getElementById("mapSvg"), k=nv[2]/svg.getBoundingClientRect().width, a=heading*Math.PI/180, c=Math.cos(a), s2=Math.sin(a), dx=m[0]-pinch.m[0], dy=m[1]-pinch.m[1];
    nv=clampView([nv[0]-(dx*c-dy*s2)*k, nv[1]-(dx*s2+dy*c)*k, nv[2], nv[3]]); view=nv; fitted=null; if(!zRaf) zRaf=requestAnimationFrame(()=>{ zRaf=0; applyView(true); settle(); }); } },{passive:true});
  wrap.addEventListener("touchend",e=>{ if(e.touches.length<2&&pinch){ if(pinch.latched){ const hold=document.getElementById("mapHolder"); if(hold) hold.style.transition="";
        const nh=((heading%360)+360)%360; if(Math.min(nh,360-nh)<8){ userRot=false; updateHeading(); } }      /* within 8 degrees of north: settle back to exactly north */
      pinch=null; drag=null; settle(); } },{passive:true});
})();

renderHome(); syncHomeTabs("home"); if(isWide()){ wideShow(); wideHome(); }
/* launch screen (see #boot in index.html): only on a fresh launch (the app was closed; a reload or coming back from the background keeps the session, so the flag in sessionStorage hides it), held until 1.6 s after page start so the logo can be seen, then fades */
{ const b=document.getElementById("boot"); if(b){ if(document.documentElement.classList.contains("noboot")){ b.remove(); } else { const wait=Math.max(0,1600-performance.now()); setTimeout(()=>{ b.classList.add("off"); setTimeout(()=>b.remove(),600); },wait); } } }
checkRaceWeek(); setTimeout(maybeWeekendRecap,1500); document.addEventListener("visibilitychange",()=>{ if(!document.hidden) setTimeout(maybeWeekendRecap,800); });

/* ---- open straight at the track when you are there ----
   A web app cannot wake itself or run in the background, so this happens when you open it (or come back after a while).
   It uses one coarse, cached location fix, not continuous tracking, so it costs almost no battery. */
const AUTO_KEY=K.auto;
function autoOn(){ try{ return localStorage.getItem(AUTO_KEY)==="1"; }catch(e){ return false; } }
/* Street circuits: ordinary city streets outside race week, so being there only counts from three days before an event to its last day (owner, Dec 28 2026). tools/test_street.mjs names one that is missing. */
const STREET=new Set(["adelaide","adelaide-parklands","arlington","baku","beijing-street-circuit","detroit","jeddah","las-vegas","long-beach","madrid","marina-bay","markham","melbourne","miami","monaco","naval-base-coronado","st-petersburg"]);
function streetClosed(t){ if(!STREET.has(t.id)) return false; const today=new Date().toLocaleDateString("en-CA",{timeZone:t.tz}); return !(t.events||[]).some(e=>addDays(e.d,-3)<=today&&today<=eventEnd(e)); }
function trackAt(lat,lng,acc){
  if(acc>2500) return null; const pad=0.004;
  const hit=TRACKS.filter(t=>t.geo&&lat<=t.geo.n+pad&&lat>=t.geo.s-pad&&lng>=t.geo.w-pad&&lng<=t.geo.e+pad&&!streetClosed(t));
  /* one place can be two tracks here (Daytona's road course and its oval, COTA, Indianapolis, Watkins Glen): the one whose event is on or comes first, then the nearest map. The day turns at 6 in the morning, as in graceEnd */
  const soon=t=>{ const day=new Date(Date.now()-6*36e5).toLocaleDateString("en-CA",{timeZone:t.tz}); return (t.events||[]).filter(e=>eventEnd(e)>=day).map(e=>e.d>day?e.d:day).sort()[0]||"9"; };
  return hit.length ? hit.map(t=>({t,n:soon(t),d:haversine(lat,lng,(t.geo.n+t.geo.s)/2,(t.geo.w+t.geo.e)/2)})).sort((a,b)=>a.n.localeCompare(b.n)||a.d-b.d)[0].t : null;
}
/* testing aid: Settings > About > "Pretend I'm at a track". Used only by the open-at-the-track and session-alert / Live Activity checks, never by the Passport (it would stamp a track you were not at). */
function fakeTrack(){ const id=LSget(K.fakeAt,""); return id?TRACKS.find(t=>t.id===id)||null:null; }
function whereAmIT(wait){ const f=fakeTrack(); return f?Promise.resolve(f):whereAmI(wait); }
function setFakeAt(id){ LSset(K.fakeAt,id||""); toast(id?`Pretending you are at ${(TRACKS.find(t=>t.id===id)||{}).short}. Close and reopen the app.`:"Using your real location again."); }
function whereAmI(wait){        /* resolves to a track, null (not at one) or undefined (no location) */
  return new Promise(res=>{ if(!navigator.geolocation){ res(undefined); return; }
    navigator.geolocation.getCurrentPosition(p=>res(trackAt(p.coords.latitude,p.coords.longitude,p.coords.accuracy)), ()=>res(undefined), {enableHighAccuracy:false,maximumAge:600000,timeout:wait}); });
}
function inDetail(){ return document.getElementById("detail").classList.contains("on"); }
let autoBusy=false;
async function autoOpen(){
  if(!autoOn()||autoBusy||inDetail()) return; autoBusy=true;
  try{
    try{ const p=navigator.permissions&&await navigator.permissions.query({name:"geolocation"}); if(p&&p.state==="denied") return; }catch(e){}
    const t=await whereAmIT(9000);
    if(t&&!inDetail()){ openTrack(t.id,"home"); toast(`You're at ${t.short}. Opened its Race Day hub.`); setTimeout(()=>offlineEnsure("track",t),4000); }
  } finally { autoBusy=false; }
}
function renderAutoSw(){ const b=document.getElementById("autoSw"); if(!b) return; const on=autoOn(); b.classList.toggle("on",on); b.setAttribute("aria-checked",on); }
async function toggleAuto(){
  if(autoOn()){ try{ localStorage.setItem(AUTO_KEY,"0"); }catch(e){} renderAutoSw(); toast("Off. The app will open on the home screen."); return; }
  toast("Checking your location…");
  const t=await whereAmI(15000);
  if(t===undefined){ toast("Location is blocked. Allow it for this app in your phone's settings, then try again."); return; }
  try{ localStorage.setItem(AUTO_KEY,"1"); }catch(e){} renderAutoSw();
  if(t){ openTrack(t.id,"home"); toast(`You're at ${t.short}. Opened its Race Day hub.`); } else toast("On. It checks each time you open the app.");
}
renderAutoSw(); renderUnitsUI(); renderAccessUI(); autoOpen();

/* ---- on-track alerts: a card pops up, like a live sports score alert, when a session goes on track while you
   are physically at the venue. Reuses the same coarse "where am I" one-shot location check as auto-open and
   passport check-in above, and the same live-session logic that drives the top pill in renderNow(). Only ever
   checked while the app is open (on load, on resume, and every 60s) -- a web app cannot wake itself up from a
   locked phone the way a native app's push notifications can. */
const ALERT_KEY=K.alerts, ALERT_SEEN_KEY=K.alertsSeen;
function alertsOn(){ try{ return localStorage.getItem(ALERT_KEY)==="1"; }catch(e){ return false; } }
function alertsSeen(){ try{ return JSON.parse(localStorage.getItem(ALERT_SEEN_KEY)||"[]"); }catch(e){ return []; } }
function markAlertSeen(id){ try{ const s=alertsSeen(); if(!s.includes(id)) localStorage.setItem(ALERT_SEEN_KEY,JSON.stringify(s.concat(id).slice(-40))); }catch(e){} }
function renderAlertSw(){ const b=document.getElementById("alertSw"); if(!b) return; const on=alertsOn(); b.classList.toggle("on",on); b.setAttribute("aria-checked",on); }
async function toggleAlerts(){
  if(alertsOn()){ try{ localStorage.setItem(ALERT_KEY,"0"); }catch(e){} renderAlertSw(); hideAlertCard(); toast("Off."); return; }
  toast("Checking your location…"); const t=await whereAmI(15000);
  if(t===undefined){ toast("Location is blocked. Allow it for this app in your phone's settings, then try again."); return; }
  try{ localStorage.setItem(ALERT_KEY,"1"); }catch(e){} renderAlertSw();
  toast(t?`You're at ${t.short}. It'll pop up when a session is on track.`:"On. It checks whenever you have the app open at a track.");
  checkAlerts();
}
function sessionsAt(t){ const f=focusAt(t); return f?sessionsOf(t).filter(x=>x.d>=f.d&&x.d<=f.end):[]; }
function liveSessionAt(t){ const now=new Date(); return sessionsAt(t).find(s=>s.start<=now&&now<s.end)||null; }
let alertShown=null, alertBusy=false;
async function checkAlerts(){
  if(!alertsOn()||alertBusy) return; alertBusy=true;
  try{
    try{ const p=navigator.permissions&&await navigator.permissions.query({name:"geolocation"}); if(p&&p.state==="denied") return; }catch(e){}
    const t=await whereAmI(8000);
    const live=t?liveSessionAt(t):null;
    if(!live){ hideAlertCard(); return; }
    const id=t.id+"|"+live.start.getTime();
    if(alertShown&&alertShown.id===id) return;
    if(alertsSeen().includes(id)){ hideAlertCard(); return; }
    showAlertCard(t,live,id);
  } finally { alertBusy=false; }
}
function showAlertCard(t,live,id){
  alertShown={id,t};
  const el=document.getElementById("alertCard");
  document.getElementById("acTrack").textContent=t.short;
  document.getElementById("acTxt").textContent=shortName(live.n);
  el.hidden=false; el.style.transform=""; el.style.transition="";
  requestAnimationFrame(()=>el.classList.add("show"));
}
function hideAlertCard(dismiss){
  if(dismiss&&alertShown) markAlertSeen(alertShown.id);
  alertShown=null;
  const el=document.getElementById("alertCard"); if(!el||el.hidden) return;
  el.classList.remove("show"); setTimeout(()=>{ if(!alertShown) el.hidden=true; },260);
}
function dismissAlert(){ hideAlertCard(true); }
function openAlertTarget(){
  if(!alertShown) return; const t=alertShown.t; hideAlertCard(true);
  openTrack(t.id,"home").then(()=>setTimeout(showNowSession,0));
}
/* swipe up, or sideways, to dismiss -- like an OS notification banner */
(function(){ let sx=0,sy=0,dx=0,dy=0,drag=false;
  const el=()=>document.getElementById("alertCard");
  document.addEventListener("touchstart",e=>{ const c=el(); if(!c||c.hidden||!e.target.closest("#alertCard")) return; drag=true; sx=e.touches[0].clientX; sy=e.touches[0].clientY; dx=dy=0; c.style.transition="none"; },{passive:true});
  document.addEventListener("touchmove",e=>{ if(!drag) return; dx=e.touches[0].clientX-sx; dy=e.touches[0].clientY-sy; const c=el(); if(dy<0||Math.abs(dx)>Math.abs(dy)) c.style.transform=`translate(${dx}px,${Math.min(0,dy)}px)`; },{passive:true});
  document.addEventListener("touchend",()=>{ if(!drag) return; drag=false; const c=el(); c.style.transition=""; if(dy<-30||Math.abs(dx)>60) hideAlertCard(true); else c.style.transform=""; });
})();
setInterval(checkAlerts,60000);
document.addEventListener("visibilitychange",()=>{ if(!document.hidden) { checkAlerts(); scheduleSessionAlerts(); } });
checkAlerts();

/* Session alerts (native iOS app only): a local notification 10 minutes before every session of the next event
   at the track you're standing at. Unlike the on-track card above, iOS keeps these and fires them with the app
   closed -- no server needed. They're rebuilt each time the app opens (or comes back to the foreground), so a
   schedule change shows up the next time you open the app, not on its own. iOS allows about 64 pending
   notifications per app, so this is capped there. */
const SESSION_ALERT_MAX=60, RACE_ID_BASE=4000, RECAP_ID_BASE=4100;
function alertLead(){ const v=+LSget(K.alertLead,"10"); return [5,10,15,30].includes(v)?v:10; }
function setAlertLead(v){ LSset(K.alertLead,String(v)); renderSettingsMore(); scheduleStarAlerts(false); scheduleSessionAlerts(); toast(`Alerts now go off ${v} minutes before a session`); }
/* what an alert says: the session first (that is what you read on the lock screen), then where and when; the group keeps one weekend together */
function alertCopy(t,s,lead){
  const k=sessTint(s.n).trim(), tag=k==="k-q"?"Qualifying":k==="k-r"?"Race":"Session";
  return {title:`${shortName(s.n)} in ${lead} min`,body:`${t.short} · ${fmtTime(s.start,t.tz)} ${timeWord()}. Tap for the live card.`,threadIdentifier:t.id,summaryArgument:t.short,group:t.id,extra:{track:t.id,tag}};
}
/* a starred session's alert also says who carries it (js/watchscreen.js); tapped away from the track it opens the Watch screen */
function starCopy(t,s,lead){ const c=alertCopy(t,s,lead), w=typeof watchTv==="function"?watchTv(s.n):null; return w?{...c,body:`${t.short} · ${fmtTime(s.start,t.tz)} ${timeWord()}. On ${w.n}.`,extra:{...c.extra,watch:true}}:c; }
function nativeNotifier(){ const c=window.Capacitor; return (c&&c.isNativePlatform&&c.isNativePlatform()&&c.Plugins&&c.Plugins.LocalNotifications)||null; }
/* The track is picked by where the phone is, not one global "next event", so each person's phone alerts for the
   race they're actually at. Not at a track (or no location) leaves the current schedule alone -- so alerts set
   at the venue keep working after you leave it. On a new install's first visit location
   is only read if it's already allowed: the welcome screens (js/onboard.js) do the asking. From the next opening the phone may ask here. */
async function scheduleSessionAlerts(forcedTrack){
  const LN=nativeNotifier(); if(!LN) return;
  let t=forcedTrack||null;
  if(!t){
    try{ const p=!fakeTrack()&&navigator.permissions&&await navigator.permissions.query({name:"geolocation"}); if(p&&(p.state==="denied"||(p.state==="prompt"&&window.__fresh))) return; }catch(e){}
    t=await whereAmIT(10000);
  }
  atTrackNow=t===undefined?atTrackNow:t; liveActivitySync(t);   /* the lock screen card follows the same location check */
  if(t&&!forcedTrack&&typeof uDaily==="function") uDaily("attrack",t.id);   /* the stats page counts people at a circuit, once a day per track */
  if(t&&!forcedTrack&&!fakeTrack()&&t.id==="daytona") rateNoteThere();
  if(!t) return;
  const e=nextEventAt(t);
  if(!e) return;
  let display=(await LN.checkPermissions()).display;
  if(display!=="granted") display=(await LN.requestPermissions()).display;
  if(display!=="granted") return;
  const now=Date.now(), leadMin=alertLead(), leadMs=leadMin*60000, end=eventEnd(e);
  const sessions=sessionsOf(t).filter(s=>s.d>=e.d&&s.d<=end&&s.start.getTime()-leadMs>now&&!isStarred(t,s)&&!isMainRaceAlert(t,s));   /* starred ones and the main race of a series you follow already have their own alert */
  const pending=await LN.getPending(), mine=pending.notifications.filter(n=>n.id<REMINDER_ID_BASE);   /* leave the going-race reminders alone */
  if(mine.length) await LN.cancel({notifications:mine.map(n=>({id:n.id}))});
  if(!sessions.length) return;
  await LN.schedule({notifications:sessions.slice(0,SESSION_ALERT_MAX).map((s,i)=>({
    id:i+1,
    ...alertCopy(t,s,leadMin),
    sound:"racecar.caf",   /* bundled in the iOS app (ios/App/App/racecar.caf); iOS falls back to the default tone if it's missing */
    schedule:{at:new Date(s.start.getTime()-leadMs)}
  }))});
}
scheduleSessionAlerts();
/* ---- reminders for races you marked "I'm going": a week before and the evening before --------------------------
   Separate from the at-track session alerts above: those follow where the phone IS and only cover that track; these
   follow what you CHOSE, so an event you didn't mark never reminds you, and two events on one weekend both remind only
   if you marked both. Own notification ids (REMINDER_ID_BASE and up) so neither kind cancels the other. */
const REM_KEY=K.remind, REMINDER_ID_BASE=1000;
function remindersOn(){ try{ return localStorage.getItem(REM_KEY)!=="0"; }catch(e){ return true; } }
function renderRemSw(){ const b=document.getElementById("remSw"); if(!b) return; const on=remindersOn(); b.classList.toggle("on",on); b.setAttribute("aria-checked",on); }
async function toggleReminders(){
  const on=!remindersOn(); try{ localStorage.setItem(REM_KEY,on?"1":"0"); }catch(e){} renderRemSw();
  if(!nativeNotifier()){ toast(on?"Reminders work in the iPhone app.":"Off."); return; }
  await scheduleGoingReminders(on); toast(on?"Reminders on for the races you're going to.":"Reminders off.");
}
async function scheduleGoingReminders(ask){
  const LN=nativeNotifier(); if(!LN) return;
  const pending=await LN.getPending(), old=pending.notifications.filter(n=>n.id>=REMINDER_ID_BASE&&n.id<STAR_ID_BASE);
  if(old.length) await LN.cancel({notifications:old.map(n=>({id:n.id}))});
  if(!remindersOn()) return;
  const evs=[]; goingList().forEach(k=>{ const [tid,d,...nm]=k.split("|"), t=TRACKS.find(x=>x.id===tid), e=t&&t.events.find(x=>x.d===d&&x.e===nm.join("|")); if(t&&e&&!eventDone(t,e)) evs.push({t,e}); });
  if(!evs.length) return;
  let display=(await LN.checkPermissions()).display; if(display!=="granted"&&ask) display=(await LN.requestPermissions()).display; if(display!=="granted") return;
  const now=Date.now(), out=[]; let id=REMINDER_ID_BASE;
  const at=(dStr,days,h)=>{ const [y,m,dd]=dStr.split("-").map(Number); return new Date(y,m-1,dd-days,h,0,0); };   /* the phone's own clock */
  evs.sort((a,b)=>a.e.d.localeCompare(b.e.d)).slice(0,10).forEach(({t,e})=>{
    const first=sessionsOf(t).filter(x=>x.d>=e.d&&x.d<=eventEnd(e)).sort((a,b)=>a.start-b.start)[0], extra={track:t.id};
    const wk=at(e.d,7,9), eve=at(e.d,1,18);
    if(wk.getTime()>now) out.push({id:id++,title:`${t.short} is in a week`,body:`${e.e} · ${fmtRange(e)}. Tap for the plan.`,schedule:{at:wk},extra});
    if(eve.getTime()>now) out.push({id:id++,title:`Tomorrow: ${t.short}`,body:first?`First session ${fmtWhen(first.start,t.tz)} (${timeWord()}). Gates, parking and the schedule are in the app.`:`${e.e}. Session times aren't published yet.`,schedule:{at:eve},extra});
  });
  if(out.length) await LN.schedule({notifications:out});
}
/* ---- Thursday reminder to lock in your picks (Pick your podium) ----------------------------------------------------
   For each weekend that has a game you have not finished: a notification on the Thursday on or before the event's first
   day, 12:00 on the phone's clock (18:00 if that has passed). Rebuilt on every app open and after every pick, so finishing
   the picks removes it. Own id range (PICK_ID_BASE, see the notification id note at STAR_ID_BASE), the phone's local notifications only (no server). */
function rainAlertsOn(){ return LSget(K.rainAlerts,"1")!=="0"; }
function renderRainSw(){ const b=document.getElementById("rainSw"); if(!b) return; const on=rainAlertsOn(); b.classList.toggle("on",on); b.setAttribute("aria-checked",on); }
async function toggleRainAlerts(){
  const on=!rainAlertsOn(); try{ localStorage.setItem(K.rainAlerts,on?"1":"0"); }catch(e){} renderRainSw();
  if(typeof sbRpc==="function"&&typeof sbSession==="function"&&sbSession()){ try{ await sbRpc("set_rain_alerts",{p_on:on}); }catch(e){ toast("Could not save that. Check your signal and try again."); } }
  toast(on?"I'll warn you when rain is about to start where you are at a race.":"Rain alerts off.");
}
function checkinPushOn(){ return LSget(K.checkinPush,"1")!=="0"; }
function renderCheckinSw(){ const b=document.getElementById("checkinSw"); if(!b) return; const on=checkinPushOn(); b.classList.toggle("on",on); b.setAttribute("aria-checked",on); }
async function toggleCheckinPush(){
  const on=!checkinPushOn(); try{ localStorage.setItem(K.checkinPush,on?"1":"0"); }catch(e){} renderCheckinSw();
  if(typeof sbRpc==="function"&&typeof sbSession==="function"&&sbSession()){ try{ await sbRpc("set_checkin_push",{p_on:on}); }catch(e){ toast("Could not save that. Check your signal and try again."); } }
  toast(on?"I'll tell you when a friend checks in at a track.":"Friend check-in alerts off.");
}
function pickRemindOn(){ return LSget(K.pickRemind,"1")!=="0"; }
function renderPickSw(){ const b=document.getElementById("pickSw"); if(!b) return; const on=pickRemindOn(); b.classList.toggle("on",on); b.setAttribute("aria-checked",on); }
async function togglePickRemind(){
  const on=!pickRemindOn(); try{ localStorage.setItem(K.pickRemind,on?"1":"0"); }catch(e){} renderPickSw();
  if(!nativeNotifier()){ toast(on?"Reminders work in the phone app.":"Off."); return; }
  if(typeof sbRpc==="function"&&typeof sbSession==="function"&&sbSession()){ try{ await sbRpc("set_pick_reminders",{p_on:on}); }catch(e){} }   /* the server's Thursday push follows this switch too */
  await schedulePickReminders(on); toast(on?"I'll remind you on Thursdays to lock in your picks.":"Pick reminders off.");
}
async function schedulePickReminders(ask){
  const LN=nativeNotifier(); if(!LN||typeof ENTRIES==="undefined") return;
  const pending=await LN.getPending(), old=pending.notifications.filter(n=>n.id>=PICK_ID_BASE&&n.id<PICK_ID_BASE+100);
  if(old.length) await LN.cancel({notifications:old.map(n=>({id:n.id}))});
  if(!pickRemindOn()) return;
  /* signed in with phone notifications on: the server's Thursday push does this (one notification, not two) */
  try{ if(typeof sbSession==="function"&&sbSession()&&typeof pushState==="function"&&await pushState()==="on") return; }catch(e){}
  const now=Date.now(), out=[]; let id=PICK_ID_BASE;
  const mine=followedGameSeries();
  ENTRIES.slice().sort((a,b)=>a.d.localeCompare(b.d)).forEach(g=>{
    const t=TRACKS.find(x=>x.id===g.t); if(!t||!mine.includes(g.s)||gameResult(g)||gameLocked(g)||!g.classes.some(c=>(picksOf(g)[c.h]||[]).length<3)) return;
    const [y,m,d]=g.d.split("-").map(Number), start=new Date(y,m-1,d), back=(start.getDay()-4+7)%7, thu=new Date(y,m-1,d-back);
    if(thu.getTime()-now>16*86400000) return;
    let at=new Date(thu.getFullYear(),thu.getMonth(),thu.getDate(),12,0,0); if(at.getTime()<=now) at=new Date(thu.getFullYear(),thu.getMonth(),thu.getDate(),18,0,0);
    if(at.getTime()<=now) return;
    const bonus=gameTiming(g,at.getTime()).m>1;
    out.push({id:id++,title:`Lock in your picks: ${t.short}`,body:bonus?"Pick your podium before qualifying for the +25% early bonus.":"Pick your podium before the race starts.",schedule:{at},extra:{play:true}});
  });
  if(!out.length) return;
  let display=(await LN.checkPermissions()).display; if(display!=="granted"&&ask) display=(await LN.requestPermissions()).display; if(display!=="granted") return;
  await LN.schedule({notifications:out.slice(0,20)});
}
(function(){ const LN=nativeNotifier(); if(LN&&LN.addListener) LN.addListener("localNotificationActionPerformed",a=>{ const x=a&&a.notification&&a.notification.extra; if(x&&x.watch&&typeof openWatch==="function"&&!(atTrackNow&&atTrackNow.id===x.track)) openWatch(); else if(x&&x.play) playFrom("home"); else if(x&&x.recap) openWkRecap(x.recap); else if(x&&x.track){ const pr=openTrack(x.track,"home"); if(x.photo&&pr&&pr.then) pr.then(()=>{ const b=document.getElementById("photoTabBtn"); if(b&&!b.hidden) tab(b); }); } }); })();
/* ---- Live Activity (iPhone app, Nov 2026): the lock screen and Dynamic Island card for the session at the track you are AT, and only there.
   The native side (ios/App/App/LiveSessionPlugin.swift, ios/App/TracksideLive) draws it; this decides when it exists. It is started and refreshed
   only while the phone's location puts it at a track (whereAmI) and ended when it does not, so at home there is never one. A session is shown from 45
   minutes before it starts until it ends; every series on that weekend's timetable counts. ---- */
let atTrackNow=null, liveActAt=0;
const LIVE_GAP_MIN=10, LIVE_LEAD_MIN=15;   /* LIVE_LEAD_MIN: with the app open this long before a session, a "starts in" card goes up */   /* the lock screen card stays between two sessions only when the next starts within this many minutes of the last one ending */
function liveSessionPlugin(){ const c=window.Capacitor; return (c&&c.isNativePlatform&&c.isNativePlatform()&&c.Plugins&&c.Plugins.LiveSession)||null; }
function liveActOn(){ return LSget(K.liveAct,"1")!=="0"; }
function toggleLiveAct(){ const on=!liveActOn(); LSset(K.liveAct,on?"1":"0"); renderSettingsMore(); setTimeout(()=>{ liveAutoSetup(); if(on) liveAutoOffer(); },0); if(!on){ const P=liveSessionPlugin(); if(P) P.end().catch(()=>{}); } else { liveActivitySync(atTrackNow); } toast(on?"Live Activity on: it shows on the lock screen when you are at a track.":"Live Activity off."); }
let liveDbg="Not run yet since the app opened.";
function liveSay(m){ liveDbg=new Date().toLocaleTimeString([],{hour:"numeric",minute:"2-digit",second:"2-digit"})+" "+m; const el=document.getElementById("abLive"); if(el) el.textContent=liveDbg; }
/* Updates while the phone is locked (iPhone build 11+): the card's push token and the day's sessions go to our database (register_live, works signed out) and the
   `push` edge function moves the card along by the same rule as below. Older builds have no token and behave as before. */
let liveTok=null, liveSent="", livePlan=null, liveHeard=false;
function liveRpc(fn,body){ return fetch(SB.url+"/rest/v1/rpc/"+fn,{method:"POST",keepalive:true,headers:{apikey:SB.key,"Content-Type":"application/json"},body:JSON.stringify(body)}); }
async function liveRegister(token){
  if(!token||!livePlan) return; liveTok=token; const body={p_token:token,p_track:livePlan.track,p_plan:livePlan.plan}, sig=JSON.stringify(body); if(sig===liveSent) return;
  liveSent=sig; try{ const r=await liveRpc("register_live",body); if(!r.ok){ liveSent=""; liveSay("card is up, but lock screen updates are not set up on the server ("+r.status+")."); } }catch(e){ liveSent=""; }
}
function liveForget(){ if(liveTok) liveRpc("unregister_live",{p_token:liveTok}).catch(()=>{}); liveTok=null; liveSent=""; livePlan=null; }
function liveListen(P){ if(liveHeard||!P.addListener) return; liveHeard=true; P.addListener("liveToken",d=>{ if(d&&livePlan&&d.trackId===livePlan.track) liveRegister(d.token); }); }
/* The card without opening the app (iPhone build 13+, iOS 17.2+, Dec 5 2026). The phone (LiveArrival in LiveSessionPlugin.swift) registers a track with our
   database when it arrives there ("Always" location), from the arrival notification ("While Using"), or ahead of time for a weekend marked "I'm going";
   the push function then starts, moves and ends the cards from the track's timetable. The web app only hands the phone what it needs. */
function liveAutoData(){
  const today=localToday(), last=addDays(today,60), going=goingList(), places=[], go=[];
  TRACKS.forEach(t=>{ if(!t.geo) return; const windows=[];
    (t.events||[]).forEach(e=>{ if(eventEnd(e)<addDays(today,-1)||e.d>last) return;
      const from=Date.parse(e.d+"T00:00:00")-12*3600000, until=Date.parse(eventEnd(e)+"T23:59:00")+12*3600000;
      windows.push([from,until]); if(going.includes(goKey(t,e))) go.push({id:t.id,from,until}); });
    if(windows.length) places.push({id:t.id,name:t.short,lat:(t.geo.n+t.geo.s)/2,lon:(t.geo.w+t.geo.e)/2,windows}); });
  return {places,going:go};
}
async function liveAutoSetup(){
  const P=liveSessionPlugin(); if(!P||!P.configure) return;
  try{ const sup=await P.supported(); if(!sup||!sup.auto) return; await P.configure({url:SB.url,key:SB.key,on:liveActOn(),...liveAutoData()}); }catch(e){}
}
/* asked once, in plain words, before the phone's own location prompts */
async function liveAutoOffer(force){
  const P=liveSessionPlugin(); if(!P||!P.requestAuto||!liveActOn()) return;
  try{ const sup=await P.supported(); if(!sup||!sup.auto) return; const st=await P.autoStatus(); if(!force&&(st.location==="always"||LSget(K.liveAuto,"")==="1")) return; }catch(e){ return; }
  if(!force&&!document.getElementById("infoModal").hidden) return;
  setInfo(`<div class="mkick">Lock screen card</div><h3 id="infoTitle">Show it by itself when you arrive?</h3><p>With location set to <b>Always</b>, your phone notices when you arrive at a track on a race weekend and puts the session on your lock screen, even if you have not opened the app. Your location is checked on your phone and is not sent to us; only the name of the track is.</p><p>With "While Using" you get a notification when you arrive instead. Weekends you mark "I'm going" work without location.</p><div class="rcpBtns"><button class="btn" onclick="liveAutoAccept()">Turn it on</button><button class="btn quiet" onclick="LSset(K.liveAuto,'1');closeInfo()">Not now</button></div>`);
}
async function liveAutoAccept(){
  LSset(K.liveAuto,"1"); closeInfo(); const P=liveSessionPlugin(); if(!P) return;
  await liveAutoSetup(); try{ await P.requestAuto(); }catch(e){}
  toast("If your phone asks, choose Always Allow. You can change it later in the phone's settings.");
}
async function liveTestHere(on){
  const P=liveSessionPlugin(); if(!P||!P.testPlace){ toast("Needs iPhone build 13 or later."); return; }
  const run=async(c)=>{ await liveAutoSetup(); await P.testPlace(on?{trackId:"yas-marina",lat:c.latitude,lon:c.longitude}:{}); setTimeout(liveStatusShow,1500); toast(on?"Lock screen card test started here (Abu Dhabi times).":"Lock screen card test stopped."); };
  if(!on) return run(); navigator.geolocation.getCurrentPosition(p=>run(p.coords),()=>toast("No location."),{timeout:15000,maximumAge:0});
}
async function liveStatusShow(){
  const P=liveSessionPlugin(), el=document.getElementById("abAuto"); if(!el) return; if(!P||!P.autoStatus){ el.textContent="needs iPhone build 13."; return; }
  try{ const s=await P.autoStatus(); el.textContent=`location ${s.location}; watching ${s.watching}; start token ${s.token?"yes":"no"}; wanted: ${s.tracks||"none"}; on server: ${s.registered||"none"}${s.test?"; test circle: "+s.test:""}`; }catch(e){ el.textContent=String(e).slice(0,100); }
}
async function liveActivitySync(t){   /* t: the track the phone is at, null when it is not at one, undefined when the location is unknown (then nothing changes) */
  const P=liveSessionPlugin(); if(!P){ liveSay("not the iPhone app (no Live Activity plugin)."); return; } if(t===undefined){ liveSay("no location yet."); return; }
  const stop=async()=>{ liveForget(); try{ await P.end(); }catch(e){} };
  let sup=null; try{ sup=await P.supported(); }catch(e){}
  if(!liveActOn()){ liveSay("switched off in Settings."); await liveAutoSetup(); await stop(); return; }
  if(!t){   /* build 13+: the phone ends only cards for tracks it no longer wants (a card for an "I'm going" weekend stays) */
    liveSay("not at a track."); if(sup&&sup.auto){ liveForget(); try{ await P.departed(); }catch(e){} } else await stop(); return; }
  if(sup&&sup.ok===false){ liveSay("iOS has Live Activities turned off for this app (Settings > Trackside Pass > Live Activities)."); return; }
  /* At the track the WHOLE weekend is followed: every series on the timetable, support series included, whether or not you follow it (Dec 4 2026: F2 qualifying
     was skipped for F1 practice two hours later). Fan events only when starred. What is on track leads; otherwise whatever comes next. */
  const canPush=!!(sup&&sup.push), now=new Date(), rank=orderedChamps().map(c=>c.id), all=sessionsAllOf(t).filter(s=>!s.fan||isStarred(t,s)), ss=all.filter(s=>s.end>now)
    .map(s=>{ const sr=seriesFor(s.n), c=sr?CHAMPS.find(x=>(x.guide||x.id)===sr.id):null; return {s,c}; }).sort((a,b)=>a.s.start-b.s.start);
  /* Dec 5 2026 (owner): the card comes on when a session STARTS, not hours before (it counted down 7 h to an AZM GT race). Between sessions it stays, showing
     what is next, only when the next one starts within LIVE_GAP_MIN of the last one ending; a longer gap ends it, and the next start brings it back.
     Same rule on the server (liveState in supabase/functions/push/index.ts), which moves the card while the phone is locked. */
  const pos=x=>{ const i=x.c?rank.indexOf(x.c.id):-1; return i<0?99:i; };
  const item=x=>{ const k=sessTint(x.s.n).trim(); return {n:shortName(x.s.n),r:x.c?x.c.name:(x.s.n.split(" - ")[1]||""),k:k==="k-q"?"qualifying":k==="k-r"?"race":/practice/i.test(x.s.n)?"practice":"other",s:+x.s.start,e:+x.s.end,p:pos(x)}; };
  if(sup&&sup.auto){ await liveAutoSetup(); const f=focusAt(t); try{ await P.arrived({trackId:t.id,until:f?Date.parse(f.end+"T23:59:00")+12*3600000:0}); }catch(e){} }
  const live=ss.filter(x=>x.s.start<=now), lastEnd=Math.max(0,...all.filter(s=>s.end<=now).map(s=>+s.end)), nxt=ss.find(x=>x.s.start>now);
  const bridge=!live.length&&nxt&&lastEnd&&now-lastEnd<3*3600000&&nxt.s.start-lastEnd<=LIVE_GAP_MIN*60000?[nxt]:[];
  /* Dec 5 2026: iOS only lets a card START while the app is open, so with the app open in the LIVE_LEAD_MIN before a session a "starts in" card goes up
     (the server then turns it live at the start). Not when the session before ended inside that window: the 10-minute gap rule decides those. */
  const lead=!live.length&&!bridge.length&&nxt&&nxt.s.start-now<=LIVE_LEAD_MIN*60000&&!(lastEnd>nxt.s.start-LIVE_LEAD_MIN*60000)?[nxt]:[];
  if(!live.length&&!bridge.length&&!lead.length){ liveSay(`at ${t.short}, nothing on track${nxt?" (next "+shortName(nxt.s.n)+" at "+nxt.s.start.toLocaleTimeString([],{hour:"numeric",minute:"2-digit"})+")":""}.`); await stop(); return; }
  const pick=live.length?live.slice().sort((a,b)=>pos(a)-pos(b)||b.s.start-a.s.start)[0]:(bridge[0]||lead[0]), nx=ss.find(x=>x.s!==pick.s&&x.s.start>pick.s.start);
  const it=item(pick);
  if(canPush){ liveListen(P); livePlan={track:t.id,plan:all.filter(s=>s.end>now-3*3600000&&s.start-now<=12*3600000).sort((a,b)=>a.start-b.start).slice(0,40).map(s=>{ const sr=seriesFor(s.n); return item({s,c:sr?CHAMPS.find(x=>(x.guide||x.id)===sr.id):null}); })}; }
  try{ const r=await P.sync({trackId:t.id,track:t.short,sessionName:it.n,series:it.r,kind:it.k,startMs:it.s,endMs:it.e,live:pick.s.start<=now,
    onlyUpdate:!live.length&&!lead.length,nextName:nx?shortName(nx.s.n):"",nextStartMs:nx?+nx.s.start:null});
    liveSay(`${r&&r.state||"?"}: ${t.short}, ${it.n}${r&&r.message?" ("+String(r.message).slice(0,120)+")":""}.`);
    if(canPush&&r&&r.token) await liveRegister(r.token); }catch(e){ liveSay("error: "+String(e).slice(0,120)); }
}
/* ---- Main race alerts and the Monday recap (Nov 2026). Session alerts for the track you are AT stay as they were (scheduleSessionAlerts: at the track only);
   starred sessions alert wherever you are; and now every series you follow also alerts you for its main race, wherever you are. ---- */
function raceAlertsOn(){ return LSget(K.raceAlerts,"1")!=="0"; }
function recapPushOn(){ return LSget(K.recapNotif,"1")!=="0"; }
/* the one race of a weekend that is "the" race: the last race session of the series (the Grand Prix after a Sprint, the second IndyCar race), or the first for an endurance
   series (the start of the Rolex 24, not its hour-11 chunk) */
function mainRaceOf(t,e,c){
  const end=eventEnd(e), rs=sessionsOf(t).filter(s=>s.d>=e.d&&s.d<=end&&sessTint(s.n)===" k-r"&&(seriesFor(s.n)||{}).id===(c.guide||c.id)).sort((a,b)=>a.start-b.start);
  return rs.length?(c.cat==="endurance"?rs[0]:rs[rs.length-1]):null;
}
function mainRaces(days){   /* [{t,e,c,s}] for followed main series, weekends starting within `days` */
  const out=[], today=localToday();
  CHAMPS.filter(c=>!c.optIn&&followed(c)).forEach(c=>{ allOrderOf(c).filter(x=>daysBetween(today,x.e.d)<=days).slice(0,4).forEach(({t,e})=>{ const s=mainRaceOf(t,e,c); if(s) out.push({t,e,c,s}); }); });
  return out;
}
function isMainRaceAlert(t,s){ return raceAlertsOn()&&mainRaces(21).some(x=>x.t.id===t.id&&x.s===s); }
async function toggleRaceAlerts(){
  const on=!raceAlertsOn(); LSset(K.raceAlerts,on?"1":"0"); renderSettingsMore();
  if(!nativeNotifier()){ toast(on?"Race alerts work in the phone app.":"Off."); return; }
  await scheduleRaceAlerts(on); toast(on?"I'll alert you when the main race of a series you follow is about to start.":"Main race alerts off.");
}
async function scheduleRaceAlerts(ask){
  const LN=nativeNotifier(); if(!LN) return;
  const pending=await LN.getPending(), old=pending.notifications.filter(n=>n.id>=RACE_ID_BASE&&n.id<RACE_ID_BASE+100); if(old.length) await LN.cancel({notifications:old.map(n=>({id:n.id}))});
  if(!raceAlertsOn()) return;
  const now=Date.now(), leadMin=alertLead(), lead=leadMin*60000, list=mainRaces(21).filter(x=>x.s.start.getTime()-lead>now&&!isStarred(x.t,x.s)).sort((a,b)=>a.s.start-b.s.start).slice(0,40);
  if(!list.length) return;
  let display=(await LN.checkPermissions()).display; if(display!=="granted"&&ask) display=(await LN.requestPermissions()).display; if(display!=="granted") return;
  await LN.schedule({notifications:list.map(({t,c,s},i)=>({id:RACE_ID_BASE+i,title:`${c.name} race in ${leadMin} min`,body:`${t.short} · ${fmtTime(s.start,t.tz)} ${timeWord()}. Tap for the live card.`,sound:"racecar.caf",schedule:{at:new Date(s.start.getTime()-lead)},threadIdentifier:t.id,summaryArgument:t.short,group:t.id,extra:{track:t.id}}))});
}
async function toggleRecapPush(){
  const on=!recapPushOn(); LSset(K.recapNotif,on?"1":"0"); renderSettingsMore();
  if(!nativeNotifier()){ toast(on?"The Monday recap works in the phone app.":"Off."); return; }
  await scheduleRecapPush(on); toast(on?"I'll tell you on Monday morning when the weekend recap is ready.":"Monday recap off.");
}
async function scheduleRecapPush(ask){
  const LN=nativeNotifier(); if(!LN) return;
  const pending=await LN.getPending(), old=pending.notifications.filter(n=>n.id>=RECAP_ID_BASE&&n.id<RECAP_ID_BASE+20); if(old.length) await LN.cancel({notifications:old.map(n=>({id:n.id}))});
  if(!recapPushOn()) return;
  const today=localToday(), weeks={};
  TRACKS.forEach(t=>(t.events||[]).forEach(e=>{ if(/test/i.test(e.s||"")) return; const end=eventEnd(e), dd=daysBetween(today,end); if(dd<0||dd>28) return;
    const c=champsAt(t,e)[0]||CHAMPS.find(x=>!x.optIn&&inChamp(x,e)); if(!((c&&followed(c))||isGoing(t,e))) return; (weeks[sunOf(end)]=weeks[sunOf(end)]||[]).push({t,e}); }));
  const now=Date.now(), out=[]; let id=RECAP_ID_BASE;
  Object.keys(weeks).sort().slice(0,4).forEach(sun=>{ const [y,m,d]=sun.split("-").map(Number), at=new Date(y,m-1,d+1,9,0,0); if(at.getTime()<=now) return;
    const names=[...new Set(weeks[sun].map(x=>x.t.short))]; const list=names.length>3?names.slice(0,3).join(", ")+" and more":names.length>1?names.slice(0,-1).join(", ")+" and "+names[names.length-1]:names[0];
    out.push({id:id++,title:"Your weekend recap is ready",body:`${list}: winners, the top 5 and how your picks did.`,schedule:{at},extra:{recap:sun}}); });
  if(!out.length) return;
  let display=(await LN.checkPermissions()).display; if(display!=="granted"&&ask) display=(await LN.requestPermissions()).display; if(display!=="granted") return;
  await LN.schedule({notifications:out});
}
scheduleGoingReminders(false); scheduleStarAlerts(false); schedulePickReminders(false); scheduleRaceAlerts(false); scheduleRecapPush(false);
/* Settings is a short list of pages: tap a row and that page opens (title in the bar), back returns to the list */
function openSettingsGroup(i){ const g=document.getElementById("sg"+i); if(g) settingsView(String(i),g.dataset.t); }
function settingsList(){ settingsSubs(); settingsView("list","Settings"); }
function settingsView(v,title){
  const st=document.getElementById("settings"); if(!st) return; document.querySelectorAll("#settings .setPage").forEach(p=>p.classList.toggle("open",p.id==="sg"+v)); st.dataset.view=v;
  document.getElementById("setTitle").textContent=title; settingsLit(); st.scrollTop=0; window.scrollTo(0,0);
}
/* the list says how each page is set now */
function settingsSubs(){
  const put=(i,s)=>{ const el=document.getElementById("setSub"+i); if(el) el.textContent=s; }, n=CHAMPS.filter(followed).length, m=myRaceRows().length;
  put(1,`Following ${n} series${m?`, going to ${m} race${m===1?"":"s"}`:""}`);
  put(2,[autoOn()?"Opens there by itself":"",LSget(K.awake,"0")==="1"?"screen stays on":""].filter(Boolean).join(", ").replace(/^s/,"S")||"Check-in, screen, directions");
  put(6,photoOn()?`Photo tab on, nudge ${photoPlanLoad().lead} min before`:"Photo tab off");
  put(0,`${wxUnits()==="us"?"°F":"°C"}, ${distUnits()==="us"?"miles":"km"}, ${timesPref()==="mine"?"my time":"track time"}`);
}
/* the colours: day and night on one line on the list (the sun over the horizon, the moon under it; the one you are in is bright), only colour on a page */
function settingsLit(){
  const st=document.getElementById("settings"); if(!st) return; if(st.dataset.view!=="list"){ litPage(st,null,litBase()); return; }
  const dark=isDark(), a=tileColors(litBase())[0], y=x=>158-46*Math.sin(x/375*2*Math.PI), wave=Array.from({length:76},(_,i)=>`${i?"L":"M"}${i*5} ${y(i*5).toFixed(1)}`).join("");
  litPage(st,null,litBase(),{lines:[{d:wave}],from:170,to:380,w:3,glow:.5,text:`<path d="M0 158H375" stroke="${dark?"#fff":a}" opacity=".3"/><g fill="${dark?"#FFD98A":"#E8862E"}" opacity="${dark?.45:1}"><circle cx="70" cy="${y(70).toFixed(1)}" r="28" opacity=".25"/><circle cx="70" cy="${y(70).toFixed(1)}" r="17"/></g><path transform="translate(305 ${y(305).toFixed(1)})" d="M5 -17A17 17 0 1 0 17 6A14 14 0 0 1 5 -17z" fill="${dark?"#fff":a}" opacity="${dark?1:.55}"/>`});
}
function settingsBack(){ const st=document.getElementById("settings"); if(st&&st.dataset.view!=="list"){ settingsList(); return; } pageBack("settings",lastTab); }
function openSettings(){
 settingsList(); applyDev(); { const h=document.getElementById("hapRow"); if(h) h.hidden=!("vibrate" in navigator); }
 renderAutoSw(); renderRemSw(); renderPickSw(); renderRainSw(); renderCheckinSw(); renderThemeUI(); renderUnitsUI(); renderAccessUI(); renderAlertSw(); renderSettingsMore(); if(typeof renderPhotoSw==="function") renderPhotoSw(); renderMyRaces(); renderAbout(); if(typeof acctSettingsRender==="function") acctSettingsRender(); showScreen("settings"); }

/* ---- day and night: Auto follows sunrise and sunset, or match the phone, or force Day / Night ----
   Sun times are worked out on the phone (no signal needed). At a track in the phone's own time zone it uses the
   track's position, otherwise a rough position from the time zone (good to about half an hour). */
const THEME_KEY=K.theme, THEMES=[["day","Day"],["auto","Auto"],["night","Night"]];
function themePref(){ try{ const v=localStorage.getItem(THEME_KEY)||"auto"; return v==="phone"?"auto":v; }catch(e){ return "auto"; } }   /* "phone" was a removed option; treat anyone who had it saved as Auto */
function sunSpot(){
  const t=(cur&&inDetail())?cur:(nextAny()||{}).t, phoneOff=-new Date().getTimezoneOffset()*60000;
  if(t&&t.geo&&t.tz&&Math.abs(tzOffsetMs(new Date(),t.tz)-phoneOff)<1000) return [(t.geo.n+t.geo.s)/2,(t.geo.w+t.geo.e)/2];
  const y=new Date().getFullYear(), std=Math.max(new Date(y,0,1).getTimezoneOffset(),new Date(y,6,1).getTimezoneOffset());
  return [38,-std/60*15];
}
function sunEvents(ms,lat,lon){       /* sunrise and sunset (ms) of the solar day nearest ms */
  const r=Math.PI/180, J=ms/864e5+2440587.5, n=Math.round(J-2451545+0.0008), Js=n-lon/360, M=((357.5291+0.98560028*Js)%360)*r;
  const C=1.9148*Math.sin(M)+0.02*Math.sin(2*M)+0.0003*Math.sin(3*M), lam=(((M/r)+C+180+102.9372)%360)*r;
  const Jt=2451545+Js+0.0053*Math.sin(M)-0.0069*Math.sin(2*lam), sd=Math.sin(lam)*Math.sin(23.4397*r), cd=Math.cos(Math.asin(sd));
  const co=(Math.sin(-0.833*r)-Math.sin(lat*r)*sd)/(Math.cos(lat*r)*cd); if(co<-1||co>1) return [];
  const w=Math.acos(co)/(2*Math.PI), ms2=j=>(j-2440587.5)*864e5; return [{t:ms2(Jt-w),k:"rise"},{t:ms2(Jt+w),k:"set"}];
}
function sunState(){          /* {night, next:{t,k}} for right now */
  const now=Date.now(), [lat,lon]=sunSpot(), ev=[]; for(let d=-2;d<=2;d++) ev.push(...sunEvents(now+d*864e5,lat,lon));
  ev.sort((a,b)=>a.t-b.t); const past=ev.filter(e=>e.t<=now), last=past[past.length-1], next=ev.find(e=>e.t>now);
  return {night:last?last.k==="set":false,next};
}
function isDark(){ const t=document.documentElement.getAttribute("data-theme"); return t?t==="dark":matchMedia("(prefers-color-scheme: dark)").matches; }
function applyTheme(){
  const p=themePref(), root=document.documentElement; let t=null;
  if(p==="day") t="light"; else if(p==="night") t="dark"; else if(p==="auto") t=sunState().night?"dark":"light";
  if(t) root.setAttribute("data-theme",t); else root.removeAttribute("data-theme");
  const dark=isDark(), m=document.querySelector('meta[name="theme-color"]'); if(m) m.setAttribute("content",dark?"#151A18":"#F0EEE8");
  litRedraw();
  renderThemeUI(p);
}
/* Classic's colours are pictures: draw again the ones made for the other light, or for the other half of a folding phone */
function litRedraw(){
  const stale=q=>{ const art=document.querySelector(q+" .litArt"); return art&&art.dataset.dark!==litMode(art.parentNode); }; if(stale("#home")) renderHero(); if(stale("#hubView")) renderHub(); if(stale("#seriesList")||stale("#catPage")) renderChampList(); wideTint(); if(stale("#play")) renderPlay(); if(stale("#board")) boardRender(); if(stale("#account")) acctLit(); if(stale("#pEvents")) renderSchedule(); if(stale("#series")) renderSeries(); if(stale("#pInfo")) infoLit(); if(stale("#pPhoto")) renderPhoto(); if(stale("#obv")) obRender(); if(stale("#watch")) renderWatch(); if(stale("#settings")) settingsLit(); mapLight(); if(stale("#passport")) renderPassport(); if(stale("#friendPass")&&document.getElementById("friendPass").classList.contains("on")) renderPassportFor(ppLastFor);
}
matchMedia("(prefers-color-scheme: dark)").addEventListener("change",applyTheme);
function renderThemeUI(p){
  p=p||themePref();
  const hm=ms=>new Date(ms).toLocaleTimeString([],{hour:"numeric",minute:"2-digit"}).replace(" "," ");
  let note={day:"Always light.",night:"Always dark."}[p];
  if(p==="auto"){ const s=sunState(); note=s.next?`${s.night?"Night":"Day"} until about ${hm(s.next.t)}. Switches at sunrise and sunset.`:"Switches at sunrise and sunset."; }
  document.querySelectorAll(".themeSeg").forEach(el=>{ el.innerHTML=THEMES.map(([k,l])=>`<button class="${k===p?"on":""}" aria-pressed="${k===p}" onclick="setTheme('${k}')">${l}</button>`).join(""); });
  document.querySelectorAll(".themeNote").forEach(el=>el.textContent=note);
}
/* One look since Dec 23 2026: Race Control, Editorial and Pit Board are switched off at the owner's wish ("for now"). A phone's old choice stays saved in K.style but is not read.
   shortcut: their code and CSS (`data-style`, the not-isClassic() branches) are still here, unused; delete them in a clean-up of their own once he is sure. */
function stylePref(){ return "classic"; }
setTimeout(()=>{ lensInit(); document.querySelectorAll(".tabs").forEach(n=>lensSync(n,true)); },60);
function setTheme(k){ try{ localStorage.setItem(THEME_KEY,k); }catch(e){} applyTheme(); }
applyTheme(); setInterval(applyTheme,60000);
document.addEventListener("visibilitychange",()=>{ if(!document.hidden) applyTheme(); });
let hiddenAt=0;
document.addEventListener("visibilitychange",()=>{ if(document.hidden) hiddenAt=Date.now(); else if(hiddenAt&&Date.now()-hiddenAt>20*60000){ hiddenAt=0; autoOpen(); } });

/* ---------------- WEATHER: Open-Meteo (free, no key). The last answer is kept on the phone for when there is no signal. ---------------- */
const WX_TTL=10*60000;
let wx=null, wxReq=0;
const WMO={0:["Clear","clear"],1:["Mostly clear","clear"],2:["Partly cloudy","pc"],3:["Overcast","cloud"],45:["Fog","fog"],48:["Fog","fog"],51:["Light drizzle","rain"],53:["Drizzle","rain"],55:["Heavy drizzle","rain"],56:["Freezing drizzle","rain"],57:["Freezing drizzle","rain"],61:["Light rain","rain"],63:["Rain","rain"],65:["Heavy rain","rain"],66:["Freezing rain","rain"],67:["Freezing rain","rain"],71:["Light snow","snow"],73:["Snow","snow"],75:["Heavy snow","snow"],77:["Snow grains","snow"],80:["Light showers","rain"],81:["Showers","rain"],82:["Heavy showers","rain"],85:["Snow showers","snow"],86:["Snow showers","snow"],95:["Thunderstorm","storm"],96:["Thunderstorm, hail","storm"],99:["Thunderstorm, hail","storm"]};
const WXI={
  clear:d=>d?'<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.3M12 19.2v2.3M2.5 12h2.3M19.2 12h2.3M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6"/>':'<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  pc:d=>(d?'<circle cx="8" cy="8" r="2.8"/><path d="M8 2.2v1.4M2.2 8h1.4M3.9 3.9l1 1M12.1 3.9l-1 1"/>':'<path d="M9 3.5a4.5 4.5 0 1 0 4.2 6A3.5 3.5 0 0 1 9 3.5z"/>')+'<path d="M9.5 20h8a3.5 3.5 0 0 0 .4-6.98A5 5 0 0 0 8.4 13.1 3.5 3.5 0 0 0 9.5 20z"/>',
  cloud:()=>'<path d="M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 9.6 4.2 4.2 0 0 0 7 18z"/>',
  rain:()=>'<path d="M7 14h10a3.6 3.6 0 0 0 .5-7.15A5.5 5.5 0 0 0 6.3 6.4 3.9 3.9 0 0 0 7 14z"/><path d="M8 17.5l-1 2.5M12 17.5l-1 2.5M16 17.5l-1 2.5"/>',
  storm:()=>'<path d="M7 14h10a3.6 3.6 0 0 0 .5-7.15A5.5 5.5 0 0 0 6.3 6.4 3.9 3.9 0 0 0 7 14z"/><path d="M12.5 14.5l-2.2 3.3h3l-2 3.2"/>',
  snow:()=>'<path d="M7 14h10a3.6 3.6 0 0 0 .5-7.15A5.5 5.5 0 0 0 6.3 6.4 3.9 3.9 0 0 0 7 14z"/><path d="M8 18h.01M12 20h.01M16 18h.01" stroke-width="2.6"/>',
  fog:()=>'<path d="M4 8h16M6 12h12M4 16h16M8 20h8"/>'
};
/* Weather units and distance units are separate choices (someone might want °F with km, or °C with
   miles) but both used to be one combined toggle -- LEGACY_UNITS_KEY is read as the fallback default
   for whichever of the two a person hasn't touched yet, so nobody's existing choice gets reset. */
const WX_UNITS_KEY=K.wxUnits, DIST_UNITS_KEY=K.distUnits, LEGACY_UNITS_KEY=K.units;
function wxUnits(){ try{ const v=localStorage.getItem(WX_UNITS_KEY)??localStorage.getItem(LEGACY_UNITS_KEY); return v==="metric"?"metric":"us"; }catch(e){ return "us"; } }
function distUnits(){ try{ const v=localStorage.getItem(DIST_UNITS_KEY)??localStorage.getItem(LEGACY_UNITS_KEY); return v==="metric"?"metric":"us"; }catch(e){ return "us"; } }
const tv=f=>Math.round(wxUnits()==="metric"?(f-32)*5/9:f), wv=m=>Math.round(wxUnits()==="metric"?m*1.609:m), wu=()=>wxUnits()==="metric"?"km/h":"mph";
/* distance: short on-site distances (feet/metres, switching to mi/km past ~1000 of either) and the
   longer "how far from the track" figure and GPS accuracy, all following the distance units choice. */
function distLabel(m){ if(distUnits()==="metric") return m<1000?Math.round(m/10)*10+" m":(m/1000).toFixed(1)+" km"; const ft=m*3.28084; return ft<1000?Math.round(ft/10)*10+" ft":(m/1609.344).toFixed(1)+" mi"; }
function distKmLabel(km){ if(distUnits()==="metric") return (km<10?km.toFixed(1):Math.round(km))+" km"; const mi=km*0.621371; return (mi<10?mi.toFixed(1):Math.round(mi))+" mi"; }
function accLabel(m){ return distUnits()==="metric"?Math.round(m)+" m":Math.round(m*3.28084/10)*10+" ft"; }
function setWxUnits(u){ try{ localStorage.setItem(WX_UNITS_KEY,u); }catch(e){} renderUnitsUI(); renderWx(); }
function setDistUnits(u){ try{ localStorage.setItem(DIST_UNITS_KEY,u); }catch(e){} renderUnitsUI(); }
function renderUnitsUI(){
  const wu2=wxUnits(); document.querySelectorAll(".wxUnitSeg").forEach(el=>{ el.innerHTML=[["us","°F, mph"],["metric","°C, km/h"]].map(([k,l])=>`<button class="${k===wu2?"on":""}" aria-pressed="${k===wu2}" onclick="setWxUnits('${k}')">${l}</button>`).join(""); });
  const du=distUnits(); document.querySelectorAll(".distUnitSeg").forEach(el=>{ el.innerHTML=[["us","Feet, miles"],["metric","Metres, km"]].map(([k,l])=>`<button class="${k===du?"on":""}" aria-pressed="${k===du}" onclick="setDistUnits('${k}')">${l}</button>`).join(""); });
}
function wxInfo(code){ return WMO[code]||["Weather","cloud"]; }
function wxIcon(code,day){ const k=wxInfo(code)[1]; return `<svg viewBox="0 0 24 24" aria-hidden="true">${WXI[k](day!==0&&day!==false)}</svg>`; }
const compass=d=>["N","NE","E","SE","S","SW","W","NW"][Math.round(d/45)%8];
const hr12=t=>{ const h=+t.slice(11,13); return (h%12||12)+(h<12?" AM":" PM"); };
const tm12=t=>{ const h=+t.slice(11,13), m=t.slice(14,16); return (h%12||12)+":"+m+(h<12?" AM":" PM"); };
function wxUrl(t){
  t=t||cur; const g=t.geo, lat=((g.n+g.s)/2).toFixed(3), lon=((g.w+g.e)/2).toFixed(3);
  return "https://api.open-meteo.com/v1/forecast?latitude="+lat+"&longitude="+lon+"&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,precipitation,wind_speed_10m,wind_gusts_10m,wind_direction_10m,is_day"
   +"&hourly=temperature_2m,precipitation_probability,weather_code,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max,sunrise,sunset"
   +"&minutely_15=precipitation&forecast_minutely_15=16&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone="+encodeURIComponent(t.tz||"auto")+"&forecast_days=16";
}
/* our own server first (netlify/functions/weather.mjs: one shared, cached download per track, and the one place a weather
   provider is chosen), straight from Open-Meteo if the server cannot be reached */
function wxProxyUrl(t){ const g=t.geo; return fnUrl("weather")+"?lat="+((g.n+g.s)/2).toFixed(3)+"&lon="+((g.w+g.e)/2).toFixed(3)+"&tz="+encodeURIComponent(t.tz||"auto"); }
async function wxGet(url,ms){
  const ctl=new AbortController(), to=setTimeout(()=>ctl.abort(),ms);
  try{ const res=await fetch(url,{signal:ctl.signal}); if(!res.ok) throw new Error("weather "+res.status); const d=await res.json(); if(!d||!d.current) throw new Error("weather: no data"); return d; }
  finally{ clearTimeout(to); }
}
async function wxFetch(t){        /* download and remember one track's forecast */
  let data; try{ data=await wxGet(wxProxyUrl(t),8000); }catch(e){ data=await wxGet(wxUrl(t),10000); }
  const at=Date.now(); try{ localStorage.setItem(K.wx+t.id,JSON.stringify({at,data})); }catch(e){}
  return {at,data,live:true};
}
let wxFailed=false;
async function loadWeather(force){
  if(!cur) return; const id=cur.id, my=++wxReq; let cached=null; wxFailed=false;
  try{ cached=JSON.parse(localStorage.getItem(K.wx+id)||"null"); }catch(e){}
  if(cached&&cached.data&&cached.data.current){ wx=cached; renderWx(); if(!force&&Date.now()-cached.at<WX_TTL) return; }
  try{ const fresh=await wxFetch(cur); if(my!==wxReq||!cur||cur.id!==id) return; wx=fresh; renderWx(); }
  catch(e){ if(my!==wxReq||!cur||cur.id!==id) return; if(wx&&wx.data){ wx.live=false; } else wxFailed=true; renderWx(); }
}
/* while there is signal (at home, at the hotel), quietly save the forecast for the next race so it is there at the track */
function wxPrefetch(){
  const c=nextAny(); if(!c||navigator.onLine===false) return; const t=c.t;
  try{ const k=JSON.parse(localStorage.getItem(K.wx+t.id)||"null"); if(k&&Date.now()-k.at<30*60000) return; }catch(e){}
  wxFetch(t).catch(()=>{});
}
/* the weather now: the live reading for an hour, then the saved forecast for this hour, so an old reading never looks current; null when neither covers now */
function wxNow(){
  const d=wx&&wx.data; if(!d||!d.current) return null; if(Date.now()-wx.at<36e5) return d.current;
  const h=d.hourly, now=new Date().toLocaleString("sv-SE",{timeZone:cur.tz||undefined}).slice(0,13).replace(" ","T"), i=h.time.findIndex(t=>t.slice(0,13)===now);
  return i<0?null:{saved:true,time:h.time[i],temperature_2m:h.temperature_2m[i],weather_code:h.weather_code[i],is_day:h.is_day[i]};
}
/* ---- rain nowcast: the next 4 hours in 15-minute steps (each value is the rain that fell in the 15 minutes before its time) ---- */
function localMin(ms){ return Date.parse(new Date(ms).toLocaleString("sv-SE",{timeZone:cur.tz||undefined}).replace(" ","T")+"Z")/60000; }
function fmtMins(m){ m=Math.max(5,Math.round(m/5)*5); return m<60?`${m} min`:`${Math.floor(m/60)} hr${m%60?" "+m%60+" min":""}`; }
function rainOutlook(){        /* {state:"now"|"soon"|"none", mins, text, level} or null when there is no short-range data */
  const M=wx&&wx.data&&wx.data.minutely_15; if(!M||!M.time||!M.precipitation||M.precipitation.every(v=>v===null)) return null;
  const now=localMin(Date.now()), THR=0.1;
  const slots=M.time.map((t,i)=>({s:Date.parse(t+":00Z")/60000-15,e:Date.parse(t+":00Z")/60000,p:M.precipitation[i]||0})).filter(x=>x.e>now);
  if(!slots.length) return null;
  /* the forecast model's own live reading for right now -- folded into the current slot as a floor, so an
     actual-rain-falling instant isn't missed just because the minutely_15 bucket it falls in rounded low.
     This can't catch a storm the model's forecast run simply didn't see coming (that needs real radar, which
     this free, keyless forecast API doesn't provide) -- only ones the model agrees are happening right now. */
  const nowC=wxNow(), curP=nowC&&typeof nowC.precipitation==="number"?nowC.precipitation:null;
  if(curP!==null&&curP>slots[0].p) slots[0].p=curP;
  const level=p=>{ const r=p*4; return r>=7.6?"heavy":r>=2.5?"moderate":"light"; };
  if(slots[0].p>=THR&&slots[0].s<=now+2){
    let k=0; while(k<slots.length&&slots[k].p>=THR) k++;
    const peak=Math.max(...slots.slice(0,k).map(x=>x.p)), lv=level(peak);
    if(k>=slots.length) return {state:"now",mins:0,level:lv,text:`Raining now, and it looks set to last at least ${fmtMins(slots[slots.length-1].e-now)}.`};
    return {state:"now",mins:0,level:lv,text:`Raining now. It looks like it eases in about ${fmtMins(slots[k].s-now)}.`};
  }
  const i=slots.findIndex(x=>x.p>=THR);
  if(i<0) return {state:"none",text:(()=>{ const span=slots[slots.length-1].e-now; return span>=120?`No rain expected in the next ${Math.floor(span/60)} hours.`:`No rain expected in the next ${fmtMins(span)}.`; })()};
  const mins=Math.max(0,slots[i].s-now), lv=level(Math.max(slots[i].p,(slots[i+1]||{p:0}).p));
  return {state:"soon",mins,level:lv,text:mins<=5?`${lv[0].toUpperCase()+lv.slice(1)} rain starting in a few minutes.`:`Rain expected in about ${fmtMins(mins)} (${lv}).`};
}
function renderWx(){
  mapLight();
  const b=document.getElementById("wxBtn"); if(!b) return;
  const c=wxNow();
  if(!c){
    if(wxFailed||(wx&&wx.live===false)){ b.hidden=false; b.classList.add("off"); b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 9.6 4.2 4.2 0 0 0 7 18z"/><path d="M4 4l16 16"/></svg><span>--</span>'; b.setAttribute("aria-label","Weather not available offline"); } else b.hidden=true;
    if(sheetState==="shWx") renderWxSheet(); return; }
  b.classList.remove("off");
  const ro=rainOutlook(), wet=ro&&(ro.state==="now"||(ro.state==="soon"&&ro.mins<=60)); b.hidden=false; b.innerHTML=wxIcon(c.weather_code,c.is_day)+`<span>${tv(c.temperature_2m)}°</span>`+(wet?'<i class="raindot"></i>':""); b.setAttribute("aria-label",`Weather: ${tv(c.temperature_2m)} degrees, ${wxInfo(c.weather_code)[0]}`);
  if(sheetState==="shWx") renderWxSheet();
  if(ro&&ro.state==="soon"&&ro.mins<=30&&wx.live&&wxToast!==cur.id){ wxToast=cur.id; toast(ro.text); }
  if(hubMode) renderHub();
}
let wxToast=null;
function wxEventDays(){       /* the days of the race weekend (or the next event) as YYYY-MM-DD */
  const e=nextAt(cur); if(!e) return [];
  return Array.from({length:e.t||1},(_,i)=>addDays(e.d,i));
}
/* Classic: the next 12 hours as one line, with the chance of rain standing under it */
function wxCurve(h,i0){
  const T=h.temperature_2m.slice(i0,i0+13).map(tv), R=h.precipitation_probability.slice(i0,i0+13).map(v=>v||0), n=T.length-1; if(n<3) return "";
  const lo=Math.min(...T), span=Math.max(6,Math.max(...T)-lo), X=T.map((_,i)=>14+i*312/n), Y=T.map(v=>78-(v-lo)/span*44), hf=156/n, f=v=>v.toFixed(1), at=i=>i===0?"start":i===n?"end":"middle", marks=[0,3,6,9,12].filter(i=>i<=n), hour=i=>i?hr12(h.time[i0+i]):"Now";
  const line=X.map((x,i)=>i?`C${f(x-hf)} ${f(Y[i-1])} ${f(x-hf)} ${f(Y[i])} ${f(x)} ${f(Y[i])}`:`M${x} ${f(Y[0])}`).join("");
  return `<svg class="wxCurve" viewBox="0 0 340 148" role="img" aria-label="${esc(marks.map(i=>`${hour(i)} ${T[i]} degrees, ${R[i]}% rain`).join("; "))}"><defs><linearGradient id="wxFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--draw)" stop-opacity=".22"/><stop offset="1" stop-color="var(--draw)" stop-opacity="0"/></linearGradient></defs>
    <path d="${line}V112H14Z" fill="url(#wxFill)"/><path class="halo" d="${line}"/><path class="draw" d="${line}"/>
    ${R.map((r,i)=>r>=10?`<rect x="${f(X[i]-7)}" y="${f(112-r*.34)}" width="14" height="${f(r*.34)}" rx="4"/>`:"").join("")}
    ${marks.map(i=>`<text x="${f(X[i])}" y="${f(Y[i]-11)}" text-anchor="${at(i)}">${T[i]}°</text><text class="m" x="${f(X[i])}" y="130" text-anchor="${at(i)}">${hour(i)}</text><text class="m" x="${f(X[i])}" y="146" text-anchor="${at(i)}">${i?R[i]+"%":"Rain"}</text>`).join("")}</svg>`;
}
function renderWxSheet(){
  const el=document.getElementById("shWx"); if(!el) return;
  const c=wxNow(); if(!c){ el.innerHTML=`<div class="ptitle"><strong>Weather at ${esc(cur.short)}</strong></div><small style="margin-top:8px">No signal, and no forecast is saved on this phone for ${esc(cur.short)} yet. Open this track once with a connection, for example on hotel Wi-Fi, and its forecast is kept for when you are offline.</small>`; return; } const d=wx.data, h=d.hourly, dl=d.daily;
  const ro=rainOutlook(), cond=wxInfo(c.weather_code)[0], i0=Math.max(0,h.time.findIndex(t=>t>=c.time.slice(0,13)+":00"));
  const nextRain=Math.max(0,...h.precipitation_probability.slice(i0,i0+3).map(v=>v||0));
  const today=dl.time.indexOf(c.time.slice(0,10));
  const hum=c.saved?"":`Humidity ${Math.round(c.relative_humidity_2m)}%`, feels=c.saved?"Forecast for now":`Feels like ${tv(c.apparent_temperature)}°`;   /* a saved forecast has no wind, humidity or "feels like" per hour */
  const stats=[c.saved?(today>=0?`Wind up to ${wv(dl.wind_speed_10m_max[today])} ${wu()} today`:"Wind not known"):`Wind ${wv(c.wind_speed_10m)} ${wu()} ${compass(c.wind_direction_10m)}${c.wind_gusts_10m>c.wind_speed_10m+4?`, gusts ${wv(c.wind_gusts_10m)}`:""}`,hum,`Rain chance ${nextRain}% next 3 hrs`,today>=0?`Sunset ${tm12(dl.sunset[today])}`:null].filter(Boolean);
  const hours=h.time.slice(i0,i0+13).map((t,k)=>{ const j=i0+k, p=h.precipitation_probability[j]||0;
    return `<div class="wh"><small>${k===0?"Now":hr12(t)}</small>${wxIcon(h.weather_code[j],h.is_day[j])}<b>${tv(h.temperature_2m[j])}°</b><em>${p>=10?p+"%":""}</em></div>`; }).join("");
  const days=wxEventDays(), evDays=days.map(x=>({x,i:dl.time.indexOf(x)})).filter(z=>z.i>=0);
  let wk="";
  if(evDays.length){ wk=`<h4 class="mh">${esc(cur.eventName||"Race weekend")}</h4><div class="wdays">`+evDays.map(({x,i})=>{ const wd=new Date(x+"T12:00:00").toLocaleDateString("en-US",{weekday:"short"}), p=dl.precipitation_probability_max[i]||0;
      return `<div class="wd"><small>${wd} ${+x.slice(8)}</small>${wxIcon(dl.weather_code[i],true)}<b>${tv(dl.temperature_2m_max[i])}° <span>${tv(dl.temperature_2m_min[i])}°</span></b><em>${p}% rain</em><em>Wind ${wv(dl.wind_speed_10m_max[i])} ${wu()}</em></div>`; }).join("")+`</div>`; }
  else if(days.length&&days[0]>dl.time[dl.time.length-1]) wk=`<small class="fine">The race weekend is more than two weeks away. Its forecast appears here once it is in range.</small>`;
  const when=clockDay(wx.at);
  const src=`${wx.live===false?`No signal. Showing the forecast from ${when}.`:c.saved?`Forecast from ${when}.`:`Updated ${when}.`} ${wx.data._src==="apple"?`Forecast by <a href="https://weatherkit.apple.com/legal-attribution.html" target="_blank" rel="noopener">Apple Weather</a>`:"Forecast by Open-Meteo"}, at the track's location. The rain line is a short-range estimate, so keep an eye on the sky.`;
  if(isClassic()){ el.innerHTML=`<p class="wxAt">Weather at ${esc(cur.short)}</p><div class="wxBig"><b>${tv(c.temperature_2m)}°</b><span>${cond}<br>${feels}</span></div>
    ${ro?`<p class="wxRain">${ro.text}</p>`:""}${wxCurve(h,i0)}
    <div class="wxFacts"><div><small>Wind</small>${stats[0].slice(5)}</div>${today>=0?`<div><small>Sunset</small>${tm12(dl.sunset[today])}</div>`:hum?`<div><small>Humidity</small>${hum.slice(9)}</div>`:""}</div>
    <div class="pgo"><button class="btn primary" onclick="openRadar()">See the rain radar</button></div>${wk}
    <small class="fine">${hum&&hum+". "}${src}</small>`; return; }
  el.innerHTML=`<div class="ptitle"><strong>Weather at ${esc(cur.short)}</strong></div>
    ${ro?`<div class="rainline ${ro.state}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3s6 6.2 6 10.2A6 6 0 0 1 6 13.2C6 9.2 12 3 12 3z"/></svg><div>${ro.text}</div></div>`:""}
    <button class="btn quiet radarBtn" onclick="openRadar()"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="2"/><path d="M12 12 A5 5 0 0 1 17 17 M12 12 A8 8 0 0 1 20 20"/></svg>See the actual rain radar</button>
    <div class="wnow"><span class="wbig">${wxIcon(c.weather_code,c.is_day)}</span><div><div class="wt">${tv(c.temperature_2m)}°</div><small>${cond}. ${feels}</small></div></div>
    <div class="pmeta">${stats.map(s=>`<span>${s}</span>`).join("")}</div>
    <h4 class="mh">Next 12 hours</h4><div class="whours">${hours}</div>${wk}
    <small class="fine">${src}</small>`;
}
function openWeather(){ if(!wx&&!wxFailed) return; if(sheetState==="shWx"){ closeSheet(); return; } renderWxSheet(); showSheet("shWx"); if(!wx||Date.now()-wx.at>WX_TTL) loadWeather(true); }
setInterval(()=>{ if(cur&&inDetail()&&(!wx||Date.now()-wx.at>WX_TTL)) loadWeather(true); },60000);
window.addEventListener("online",()=>{ if(cur&&inDetail()) loadWeather(true); wxPrefetch(); });
wxPrefetch(); document.addEventListener("visibilitychange",()=>{ if(!document.hidden) wxPrefetch(); });

/* ---- Settings > Screen check: what the phone reports about its screen (handy when a layout looks off).
   The old stretch-to-fit test was removed: on iPhone the strip below the window cannot be drawn into. ---- */
function isApp(){ return !!(navigator.standalone||matchMedia("(display-mode: standalone)").matches); }
function gapSize(){ return (innerHeight>innerWidth&&screen.height>screen.width)?Math.round(screen.height-innerHeight):0; }
function probeH(css){ const d=document.createElement("div"); d.style.cssText="position:fixed;left:0;top:0;width:1px;visibility:hidden;pointer-events:none;"+css; document.body.appendChild(d); const h=Math.round(d.getBoundingClientRect().height); d.remove(); return h; }
function screenInfo(){
  const el=document.getElementById("scrInfo"); if(!el) return;
  const sa=(s)=>probeH("height:0;padding-top:env("+s+")"), vv=window.visualViewport?`${Math.round(visualViewport.width)}×${Math.round(visualViewport.height)}`:"n/a";
  el.textContent=`Screen ${screen.width}×${screen.height} · Window ${innerWidth}×${innerHeight} · Visual ${vv} · Gap ${gapSize()} px\nMode: ${isApp()?"home-screen app":"browser tab"}\nheight 100vh ${probeH("height:100vh")} · dvh ${probeH("height:100dvh")} · lvh ${probeH("height:100lvh")} · svh ${probeH("height:100svh")}\nSafe area top ${sa("safe-area-inset-top")} · bottom ${sa("safe-area-inset-bottom")}`;
}
try{ K_RETIRED.forEach(k=>localStorage.removeItem(k)); }catch(e){}
try{ if(!/^\d{4}-\d{2}-\d{2}$/.test(localStorage.getItem(K.firstSeen)||"")) localStorage.setItem(K.firstSeen,new Date().toLocaleDateString("en-CA")); }catch(e){}   /* first day the app was opened here (early-user free year) */
const _openSettings=openSettings; openSettings=function(){ _openSettings(); screenInfo(); };

/* offline support: the service worker (sw.js) saves the app on the phone; needs https or localhost */
if("serviceWorker" in navigator){
  navigator.serviceWorker.addEventListener("message",e=>{
    if(e.data&&e.data.type==="offline-ready"){ try{ if(localStorage.getItem(K.offline)) return; localStorage.setItem(K.offline,"1"); }catch(_){} toast("Saved. Trackside Pass now works with no signal."); }
  });
  /* saving waits until the whole app is here, a few seconds more, and for a map that is being opened (a minute and a half at most): on a weak first opening it took the signal away from them */
  const born=Date.now(), save=()=>{ if(Date.now()-born<9e4&&TRACKS.some(t=>mapLoads[t.id]&&!t.mapReady)) setTimeout(save,1000); else navigator.serviceWorker.register("sw.js").catch(()=>{}); }, soon=()=>setTimeout(save,3000);
  if(navigator.serviceWorker.controller) save(); else if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",soon); else soon();
  /* a first visit that lost signal part-way saves the maps it missed the next time the app opens online */
  navigator.serviceWorker.ready.then(r=>{ if(navigator.onLine&&r.active) r.active.postMessage({type:"topup"}); }).catch(()=>{});
}

/* Pull down to refresh the Race Day hub: re-reads the live results feeds, the weather and redraws the cards (the hub also does this by itself every 45 seconds while it is open). */
function hubRefresh(){
  if(!hubMode||!cur) return Promise.resolve();
  Object.keys(sessAsked).forEach(k=>{ delete sessAsked[k]; });   /* ask every feed card again, now */
  try{ if(typeof liveStart==="function"&&liveSrc()){ clearInterval(liveTimer); liveTimer=null; liveStart(); } }catch(e){}
  const jobs=[]; try{ jobs.push(Promise.resolve(loadWeather(true))); }catch(e){}
  try{ navigator.serviceWorker&&navigator.serviceWorker.getRegistration().then(r=>r&&r.update()).catch(()=>{}); }catch(e){}   /* look for a newer version of the app and its data */
  renderHub();
  return Promise.race([Promise.all(jobs).catch(()=>{}),new Promise(r=>setTimeout(r,2500))]).then(()=>new Promise(r=>setTimeout(r,700))).then(()=>{ if(hubMode) renderHub(); });
}
(function(){
  const v=document.getElementById("hubView"), ind=document.getElementById("ptr"); if(!v||!ind) return;
  const txt=ind.querySelector("span"), LIMIT=64; let sy=0,sx=0,pull=0,tracking=false,busy=false;
  const set=(h,state,label)=>{ ind.style.height=h+"px"; ind.className=(state||"")+(h===0||state==="busy"?" snap":""); txt.textContent=label||""; };
  const reset=()=>{ pull=0; tracking=false; if(!busy) set(0,"snap",""); };
  v.addEventListener("touchstart",e=>{ if(busy||e.touches.length!==1||v.scrollTop>0||hubEditing||hubDragging||e.target.closest("input,textarea,select,.hubStrip,.sheet")){ tracking=false; return; } sy=e.touches[0].clientY; sx=e.touches[0].clientX; tracking=true; pull=0; },{passive:true});
  v.addEventListener("touchmove",e=>{
    if(!tracking) return; const dy=e.touches[0].clientY-sy, dx=e.touches[0].clientX-sx;
    if(dy<=0||Math.abs(dx)>Math.abs(dy)){ if(pull>0) reset(); else if(dy<-8) tracking=false; return; }
    if(v.scrollTop>0){ reset(); return; }
    pull=Math.min(LIMIT+20,dy*0.5); set(pull,pull>=LIMIT?"ready":"",pull>=LIMIT?"Release to refresh":"Pull to refresh");
  },{passive:true});
  const end=()=>{ if(!tracking) return; tracking=false;
    if(pull>=LIMIT&&!busy){ busy=true; set(44,"busy","Refreshing"); const t0=Date.now(); hubRefresh().finally(()=>{ busy=false; set(0,"snap",""); toast(wx&&wx.live&&wx.at>=t0?"Updated "+clockDay(wx.at):"Weak signal, nothing new yet. This is what is saved on your phone."); }); }
    else reset(); };
  v.addEventListener("touchend",end,{passive:true}); v.addEventListener("touchcancel",reset,{passive:true});
})();

/* swipe back: drag from the left edge of the screen (an installed web app has no browser back gesture) */
function swipeBack(){
  const im=document.getElementById("infoModal"); if(im&&!im.hidden){ closeInfo(); return; }
  if(gameOverOpen()){ closeGameOver(); return; }
  if(hubBack()) return;
  const sh=document.getElementById("sheet"); if(sh&&!sh.hidden){ closeSheet(); return; }
  if(isWide()){ wideStepBack(); return; }
  const sc=document.querySelector(".screen.on"); if(!sc||sc.id==="home") return;
  if(sc.id==="seriesList"&&serCat){ openSerCat(null); return; }
  if(sc.id==="play"&&typeof gaBack==="function"&&gaBack()) return;
  if(sc.id==="play"&&playBack!=="home"){ const w=playBack; playBack="home"; showScreen(w); return; }
  if(["seriesList","play","board","account"].includes(sc.id)){ showScreen("home"); return; }
  /* the detail screen's tabs are Hub/Map/Events/Info: one swipe from Map/Events/Info goes back to the hub, and a
     second swipe from the hub exits to the track list (goHome does both). */
  if(sc.id==="detail"){ goHome(); return; }
  const b=sc.querySelector('button[aria-label^="Back"]'); if(b) b.click();
}
function swipeTarget(){
  if(gameOverOpen()) return null;
  if(document.getElementById("infoModal")&&!document.getElementById("infoModal").hidden) return null;
  if(document.getElementById("sheet")&&!document.getElementById("sheet").hidden&&!hubReturn&&!(typeof photoFrom!=="undefined"&&photoFrom)) return null;
  const sc=document.querySelector(".screen.on"); if(!sc||sc.id==="home") return null;
  return sc.id==="detail"?(sc.querySelector(".panel.on")||sc):sc;
}
/* drag the current screen out from under your thumb, like flipping to the page behind it; let go past the point of no return and it finishes the trip */
(function(){
  const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
  let sx=0,sy=0,t0=0,armed=false,dragging=false,el=null;
  const sw=on=>document.documentElement.classList.toggle("swiping",on);   /* while a screen is dragged aside, nothing may scroll or widen the page (iOS shrinks the whole page to fit it) */
  const reset=()=>{ if(el){ el.style.transition=""; el.style.transform=""; el.style.boxShadow=""; el.style.willChange=""; } el=null; dragging=false; sw(false); };
  document.addEventListener("touchstart",e=>{
    const t=e.touches[0]; armed=e.touches.length===1&&t.clientX<=22&&!isWide();   /* wide screens have their own (js/wide.js) */ sx=t.clientX; sy=t.clientY; t0=Date.now();
    if(armed){ el=swipeTarget(); if(!el) armed=false; }
  },{passive:true});
  document.addEventListener("touchmove",e=>{
    if(!armed||!el) return; const t=e.touches[0], dx=t.clientX-sx, dy=t.clientY-sy;
    if(!dragging){ if(Math.hypot(dx,dy)<6) return; if(dx<0||Math.abs(dy)>Math.abs(dx)*1.2){ armed=false; return; } dragging=true; sw(true); el.style.transition="none"; el.style.willChange="transform"; }
    const x=Math.max(0,Math.min(dx,innerWidth));
    if(reduced){ return; }   /* still tracks the gesture; just skips the visual drag */
    el.style.transform=`translate3d(${x}px,0,0)`; el.style.boxShadow="-8px 0 22px rgba(0,0,0,.14)";
  },{passive:true});
  document.addEventListener("touchend",e=>{
    if(!armed){ reset(); return; } armed=false;
    const t=e.changedTouches[0], dx=t.clientX-sx, dy=Math.abs(t.clientY-sy), fast=Date.now()-t0<250;
    const commit=dragging?(dx>innerWidth*0.3||(fast&&dx>60)):(dx>80&&dy<70&&dx>dy*1.6&&Date.now()-t0<900);
    if(!dragging){ if(commit) swipeBack(); return; }
    if(reduced){ const e2=el; reset(); if(commit) swipeBack(); return; }
    const e2=el; e2.style.transition="transform .26s cubic-bezier(.22,.61,.36,1)";
    const after=fn=>{ let done=false; const go=()=>{ if(done) return; done=true; e2.removeEventListener("transitionend",go); fn(); }; e2.addEventListener("transitionend",go); setTimeout(go,420); };   /* the timer covers a transition that never fires (hidden tab, reduced motion) */
    if(commit){ e2.style.transform=`translate3d(${innerWidth}px,0,0)`; after(()=>{ e2.style.transition=""; e2.style.transform=""; e2.style.boxShadow=""; e2.style.willChange=""; swipeBack(); sw(false); }); }
    else{ e2.style.transform="translate3d(0,0,0)"; after(()=>{ e2.style.transition=""; e2.style.transform=""; e2.style.boxShadow=""; e2.style.willChange=""; sw(false); }); }
    el=null; dragging=false;
  },{passive:true});
  document.addEventListener("touchcancel",()=>{ armed=false; reset(); },{passive:true});
})();

/* ---------------- more settings ---------------- */
function LSget(k,d){ try{ const v=localStorage.getItem(k); return v===null?d:v; }catch(e){ return d; } }
function LSset(k,v){ try{ localStorage.setItem(k,v); }catch(e){} }
function goDays(){ return +LSget(K.goDays,"14")||14; }         /* how early the home tile and the watch list switch to your race */
function timesPref(){ return LSget(K.times,"track"); }        /* "track" or "mine" */
function timeWord(){ return timesPref()==="mine"?"your time":"track time"; }   /* fmtTime() follows the setting, so the words after it must too */
function hiddenSeries(){ try{ return JSON.parse(LSget(K.unfollow,"[]")); }catch(e){ return []; } }
function followedSub(){ try{ return JSON.parse(LSget(K.followSub,"[]")); }catch(e){ return []; } }
/* a support series (optIn) is off unless explicitly turned on; a main series is on unless explicitly turned off */
function followed(c){
  if(c.optIn) return followedSub().includes(c.id);
  const h=hiddenSeries(), mainCount=CHAMPS.filter(x=>!x.optIn).length;
  return !h.includes(c.id)||h.length>=mainCount;
}
const segHtml=(now,opts,fn)=>opts.map(([k,l])=>`<button class="${String(k)===String(now)?"on":""}" aria-pressed="${String(k)===String(now)}" onclick="${fn}('${k}')">${l}</button>`).join("");
function setGoDays(v){ LSset(K.goDays,v); renderSettingsMore(); renderHero(); }
function setTimes(v){ LSset(K.times,v); renderSettingsMore(); if(cur){ renderNow(); renderSchedule(); } }
/* game series ids (data/entries.js `s`) of the series you follow: the Thursday pick reminder, on the phone and on the server, only covers these */
function followedGameSeries(){ return [...new Set(CHAMPS.filter(followed).map(c=>c.guide||c.id))]; }
async function pickSeriesSync(){
  if(typeof sbRpc!=="function"||typeof sbSession!=="function") return; const ses=sbSession(); if(!ses) return;
  const list=followedGameSeries().sort(), key=((ses.user&&ses.user.id)||"")+"|"+list.join(",");
  if(LSget(K.pickSeries,"")===key) return;
  try{ if(await sbRpc("set_pick_series",{p_series:list})===true) LSset(K.pickSeries,key); }catch(e){}   /* offline, or no profile yet (the server says false): it goes next time */
}
function toggleFollow(id){
  const c=champ(id); if(!c) return;
  if(c.optIn){ let s=followedSub(); s=s.includes(id)?s.filter(x=>x!==id):s.concat(id); LSset(K.followSub,JSON.stringify(s)); renderSettingsMore(); renderHome(); schedulePickReminders(false); pickSeriesSync(); scheduleRaceAlerts(false); scheduleRecapPush(false); return; }
  let h=hiddenSeries(); const mainCount=CHAMPS.filter(x=>!x.optIn).length;
  if(h.includes(id)) h=h.filter(x=>x!==id); else{ if(h.length>=mainCount-1){ toast("Keep at least one series"); return; } h.push(id); }
  LSset(K.unfollow,JSON.stringify(h)); renderSettingsMore(); renderHome(); schedulePickReminders(false); pickSeriesSync(); scheduleRaceAlerts(!h.includes(id)); scheduleRecapPush(false);
}
function toggleAwake(){ LSset(K.awake,LSget(K.awake,"0")==="1"?"0":"1"); renderSettingsMore(); updateWake(); }
function usageOn(){ return LSget(K.usageOff,"0")!=="1"; }
function toggleUsage(){ LSset(K.usageOff,usageOn()?"1":"0"); renderSettingsMore(); toast(usageOn()?"Thanks: anonymous counts help improve the app.":"Anonymous usage counts are off."); }
function toggleHaptics(){ LSset(K.haptics,LSget(K.haptics,"1")==="1"?"0":"1"); renderSettingsMore(); if(LSget(K.haptics,"1")==="1"){ try{ navigator.vibrate&&navigator.vibrate(30); }catch(e){} } }
function renderSettingsMore(){
  const q=s=>document.querySelectorAll(s), on=(id,v)=>{ const b=document.getElementById(id); if(b){ b.classList.toggle("on",v); b.setAttribute("aria-checked",v); } };
  q(".goSeg").forEach(el=>{ el.innerHTML=segHtml(goDays(),[[7,"1 week"],[14,"2 weeks"],[30,"1 month"]],"setGoDays"); });
  q(".leadSeg").forEach(el=>{ el.innerHTML=segHtml(alertLead(),[[5,"5 min"],[10,"10 min"],[15,"15 min"],[30,"30 min"]],"setAlertLead"); });
  q(".timeSeg").forEach(el=>{ el.innerHTML=segHtml(timesPref(),[["track","Track time"],["mine","My time"]],"setTimes"); });
  const fl=document.getElementById("followList"); if(fl) fl.innerHTML=orderedChamps().filter(c=>!c.optIn).map(c=>{ const o=allOrderOf(c)[0]; return `<div class="litRow frow" data-id="${c.id}"><button class="fhandle" aria-label="Drag to reorder ${esc(c.name)}"><svg viewBox="0 0 24 24"><path d="M5 8.5h14M5 12h14M5 15.5h14"/></svg></button>${o?litMini(o.t,c.id):'<i class="litMini"></i>'}<span><b>${esc(c.name)}</b></span><button class="sw${followed(c)?" on":""}" role="switch" aria-checked="${followed(c)}" aria-label="Show ${esc(c.name)}" onclick="toggleFollow('${c.id}')"><i></i></button></div>`; }).join("");
  on("usageSw",usageOn()); on("raceSw",raceAlertsOn()); on("liveSw",liveActOn()); { const lr=document.getElementById("liveRow"); if(lr) lr.hidden=document.getElementById("liveAutoRow").hidden=!liveSessionPlugin(); } on("recapSw",recapPushOn()); on("awakeSw",LSget(K.awake,"0")==="1"); on("hapSw",LSget(K.haptics,"1")==="1");
  renderFollowSub();
}
/* support series (optIn), one folding group per main series they race with; HSR-style series with their own weekends go under "Other series".
   A group stays open across re-renders (switching one on redraws the list) and opens by itself when one of its series is on. */
const followSubOpen=new Set();
function renderFollowSub(){
  const el=document.getElementById("followSubList"); if(!el) return;
  const groups=[]; CHAMPS.filter(c=>c.optIn).forEach(c=>{ const g=c.parent||"other"; let x=groups.find(y=>y.id===g); if(!x){ x={id:g,list:[]}; groups.push(x); } x.list.push(c); });
  const order=orderedChamps().map(c=>c.id); groups.sort((a,b)=>(a.id==="other")-(b.id==="other")||order.indexOf(a.id)-order.indexOf(b.id));
  el.innerHTML=groups.map(g=>{ const p=champ(g.id), n=g.list.filter(followed).length, open=followSubOpen.has(g.id)||n>0;
    return `<details class="fsub"${open?" open":""} ontoggle="followSubOpen[this.open?'add':'delete']('${g.id}')"><summary class="litRow"><span><b>${p?"With "+esc(p.group||p.name):"Other series"}</b><small>${n?n+" of "+g.list.length+" on":g.list.length+" series"}</small></span>${LIT_CHEV}</summary>${
      g.list.map(c=>`<div class="litRow"><span><b>${esc(c.name)}</b><small>${esc(c.full!==c.name?c.full:"")}</small></span><button class="sw${followed(c)?" on":""}" role="switch" aria-checked="${followed(c)}" aria-label="Show ${esc(c.name)}" onclick="toggleFollow('${c.id}')"><i></i></button></div>`).join("")}</details>`; }).join("");
}
/* drag the handle in "Series I follow" to set the order series appear everywhere: siblings slide out of the way
   as you drag past them (transform only, no DOM move yet), and the real reorder + save happens once on release. */
(function(){
  let dragEl=null, rowH=0, startIdx=0, slots=0, order=[];
  document.addEventListener("touchstart",e=>{
    const h=e.target.closest(".fhandle"); if(!h) return; const row=h.closest(".frow"); if(!row) return;
    order=[...row.parentElement.children]; dragEl=row; startIdx=order.indexOf(row); slots=0; rowH=row.offsetHeight;
    dragEl.dataset.sy=e.touches[0].clientY; dragEl.style.transition="none"; dragEl.classList.add("dragging");
  },{passive:true});
  document.addEventListener("touchmove",e=>{
    if(!dragEl) return; const dy=e.touches[0].clientY-dragEl.dataset.sy;
    dragEl.style.transform=`translateY(${dy}px)`;
    const newSlots=Math.max(-startIdx,Math.min(order.length-1-startIdx,Math.round(dy/rowH)));
    if(newSlots!==slots){
      slots=newSlots; const targetIdx=startIdx+slots;
      order.forEach((r,i)=>{ if(r===dragEl) return;
        let shift=0;
        if(startIdx<targetIdx&&i>startIdx&&i<=targetIdx) shift=-1;
        else if(startIdx>targetIdx&&i<startIdx&&i>=targetIdx) shift=1;
        r.style.transition="transform .15s"; r.style.transform=shift?`translateY(${shift*rowH}px)`:"";
      });
    }
  },{passive:true});
  document.addEventListener("touchend",()=>{
    if(!dragEl) return;
    const finalIdx=startIdx+slots;
    order.forEach(r=>{ r.style.transition=""; r.style.transform=""; });
    dragEl.classList.remove("dragging"); dragEl.style.transition="";
    if(finalIdx!==startIdx){
      const ids=order.map(r=>r.dataset.id); const [moved]=ids.splice(startIdx,1); ids.splice(finalIdx,0,moved);
      setSeriesOrderIds(ids); renderSettingsMore(); renderHome();
    }
    dragEl=null;
  });
})();
let myRows=[];
function myRaceRows(){
  const out=[]; goingList().forEach(k=>{ const [tid,d,...nm]=k.split("|"), t=TRACKS.find(x=>x.id===tid), e=t&&t.events.find(x=>x.d===d&&x.e===nm.join("|")); if(t&&e&&!eventDone(t,e)) out.push({t,e}); });
  return out.sort((x,y)=>x.e.d.localeCompare(y.e.d));
}
function renderMyRaces(){
  const el=document.getElementById("myRaces"); if(!el) return; myRows=myRaceRows();
  el.innerHTML=myRows.map((r,i)=>`<div class="litRow myrace"><button class="mrmain" onclick="openTrack('${r.t.id}','home')">${litMini(r.t,(weekendSeries(r.t,r.e)[0]||{}).id||"")}<span><b>${esc(r.e.e)}</b><small>${esc(r.t.short)}, ${esc(fmtRange(r.e))}</small></span></button><button class="mrx" aria-label="Remove ${esc(r.t.short)} from my races" onclick="removeMyRace(${i})"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg></button></div>`).join("")
    +`<button class="litRow" onclick="homeTab('seriesList')"><span><b>Add a race</b><small>${myRows.length?"Pick a series, then the race":"None yet. Pick a series, then the race."}</small></span>${LIT_CHEV}</button>`;
}
function removeMyRace(i){ const r=myRows[i]; if(!r) return; setGoing(r.t,r.e,false); renderMyRaces(); renderHero(); if(curChamp) renderSeries(); }
function tzNote(){
  const el=document.getElementById("schedNote"); if(!el) return; const phone=Intl.DateTimeFormat().resolvedOptions().timeZone;
  if(!cur||!cur.tz||Math.abs(tzOffsetMs(new Date(),cur.tz)-tzOffsetMs(new Date(),phone))<60000){ el.hidden=true; return; }
  const ab=new Date().toLocaleTimeString("en-US",{timeZone:cur.tz,timeZoneName:"short"}).split(" ").pop();
  el.hidden=false; el.textContent=timesPref()==="mine"?"Times are in your time zone. Days follow the track's calendar.":`Times are track time (${ab}).`;
}
/* keep the screen awake while the map is open (only if you turned it on and the phone supports it) */
var wakeLock=null;
async function updateWake(){
  const want=LSget(K.awake,"0")==="1"&&document.visibilityState==="visible"&&document.body.classList.contains("mapmode");
  try{ if(want&&!wakeLock&&navigator.wakeLock){ wakeLock=await navigator.wakeLock.request("screen"); wakeLock.addEventListener("release",()=>{ wakeLock=null; }); }
       else if(!want&&wakeLock){ const w=wakeLock; wakeLock=null; await w.release(); } }catch(e){ wakeLock=null; }
}
document.addEventListener("visibilitychange",updateWake);
/* about, and a way to fetch the newest version without deleting the app */
function renderAbout(){
  { const el=document.getElementById("abLive"); if(el) el.textContent=liveDbg; }
  liveStatusShow();
  { const sel=document.getElementById("fakeAtSel"); if(sel){ sel.innerHTML='<option value="">Off: use my real location</option>'+TRACKS.slice().sort((a,b)=>a.short.localeCompare(b.short)).map(t=>`<option value="${t.id}">${esc(t.short)}</option>`).join(""); sel.value=LSget(K.fakeAt,""); } }
  { const o=document.getElementById("abOff"); if(o){ o.textContent="Checking…"; offlineCheck(true).then(s=>{ o.textContent=offlineLine(s); }); } }
  const v=document.getElementById("abVer"), d=document.getElementById("abData");
  if(d&&typeof DATA_UPDATED!=="undefined") d.textContent=new Date(DATA_UPDATED+"T12:00:00").toLocaleDateString(undefined,{month:"long",day:"numeric",year:"numeric"});
  if(v){ v.textContent="…"; (window.caches?caches.keys():Promise.resolve([])).then(ks=>{ const k=ks.find(x=>x.startsWith("paddock-")&&x!=="paddock-fonts"); v.textContent=k?k.replace("paddock-",""):"not installed on this phone yet"; }).catch(()=>{ v.textContent="unknown"; }); }
}
async function refreshApp(){
  toast("Getting the latest version…");
  try{ const rs=await navigator.serviceWorker.getRegistrations(); for(const r of rs) await r.unregister(); for(const k of await caches.keys()) if(k.startsWith("paddock-")&&k!=="paddock-fonts") await caches.delete(k); }catch(e){}
  location.reload();
}
