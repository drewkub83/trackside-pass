/* Trackside Pass: Race Log (Nov 27 2026). The weekends you were at (a passport stamp) or marked "I'm going" that have started, newest first, in the Passport.
   Each can carry a photo and a note, kept ONLY on this phone: the note in localStorage (K.raceLog), the photo, shrunk to 1600 px, in IndexedDB.
   With a photo, "Share card" draws the photo full-bleed under a gradient with the event, the top three, your picks and the "I was there" stamp (1080x1350). */
const RL_DB="paddock-racelog", RL_STORE="photos";
function rlDb(){
  return new Promise((ok,no)=>{ try{ const r=indexedDB.open(RL_DB,1); r.onupgradeneeded=()=>r.result.createObjectStore(RL_STORE); r.onsuccess=()=>ok(r.result); r.onerror=()=>no(r.error); }catch(e){ no(e); } });
}
async function rlPhotoOp(mode,key,val){
  const db=await rlDb();
  return new Promise((ok,no)=>{ const tx=db.transaction(RL_STORE,mode==="get"?"readonly":"readwrite"), s=tx.objectStore(RL_STORE), r=mode==="get"?s.get(key):mode==="put"?s.put(val,key):s.delete(key);
    r.onsuccess=()=>ok(r.result||null); r.onerror=()=>no(r.error); });
}
const rlGetPhoto=k=>rlPhotoOp("get",k).catch(()=>null), rlPutPhoto=(k,b)=>rlPhotoOp("put",k,b), rlDelPhoto=k=>rlPhotoOp("del",k).catch(()=>{});
function rlLoad(){ try{ return JSON.parse(LSget(K.raceLog,"{}"))||{}; }catch(e){ return {}; } }
function rlSave(o){ try{ LSset(K.raceLog,JSON.stringify(o)); }catch(e){} }
const rlKey=(t,e)=>t.id+"|"+e.d;
/* the weekends in the log: checked in (stamp) or marked going, started already, newest first */
function rlEntries(){
  const today=localToday(), stamps=(typeof ppLoad==="function"?ppLoad().stamps:[]), out=[], log=rlLoad();
  TRACKS.forEach(t=>(t.events||[]).forEach(e=>{ if(/test/i.test(e.s||"")||e.d>today) return;
    const key=rlKey(t,e), added=!!(log[key]&&log[key].added), real=stamps.some(s=>ppAt(t,e,s))||(typeof walkHas==="function"&&walkHas(key)), was=real||added, going=isGoing(t,e); if(was||going) out.push({t,e,key,was,real,added});   /* real = checked in (a photo check-in too) or walked there; added by hand alone = "Added later": no I WAS THERE or stamps on its cards, not in the season cards */ }));
  return out.sort((a,b)=>b.e.d.localeCompare(a.e.d));
}
/* While true, DEVELOPER MODE (isDev) shows "Preview my <year> season cards" outside the Dec 24 to Jan 10 window so the cards can be tried; everyone else sees the button only in that window (Dec 21 2026). To go back to the Dec 24 timing set it to false (or delete it and the `py` bits in rlRender). */
const RL_SEASON_PREVIEW=true;
let rlUrls=[];
async function rlRender(){
  const el=document.getElementById("ppRaces"); if(!el) return; if(typeof ppView!=="undefined"&&ppView){ el.innerHTML=""; return; }
  rlUrls.forEach(u=>URL.revokeObjectURL(u)); rlUrls=[]; const rows=rlEntries(), log=rlLoad();
  const sy=rlSeasonYear(), py=RL_SEASON_PREVIEW&&!sy&&typeof isDev==="function"&&isDev()?+localToday().slice(0,4):0, yy=sy||py, season=yy&&(py||rlEntries().some(r=>r.real&&r.e.d.slice(0,4)===String(yy)))?`<button class="btn primary rlAdd" onclick="rlSeasonOpen(${yy})">${py?"Preview my":"My"} ${yy} season cards</button>`:"";
  const add=season+`<button class="btn quiet rlAdd" onclick="rlPicker()">Add a race I went to</button>`;
  if(!rows.length){ el.innerHTML=`<div id="rlInbox">${rlInboxHtml()}</div><p class="rlEmpty">Races you check in at, or mark "I'm going" to, appear here. Add a photo and a note to each, and turn the best into a share card. A race you went to before: add it yourself.</p>${add}`; return; }
  const html=[]; for(const r of rows){ const ph=await rlGetPhoto(r.key); let img=""; if(ph){ const u=URL.createObjectURL(ph); rlUrls.push(u); img=`<img src="${u}" alt="">`; }
    html.push(`<button class="rlRow" onclick="rlOpen('${r.key}')"><span class="rlThumb">${img||"<i></i>"}</span><span class="rlTxt"><b>${esc(r.e.e)}</b><small>${esc(r.t.short)} · ${esc(fmtRange(r.e))}</small><small>${rlState(r)}${log[r.key]&&log[r.key].note?" · note":""}</small></span><i aria-hidden="true">&rsaquo;</i></button>`); }
  el.innerHTML=`<div id="rlInbox">${rlInboxHtml()}</div>`+html.join("")+add;
}
let rlCur=null, rlCurUrl=null, rlCurVid=null;
const rlState=r=>r.real?"I was there":r.added?"Added later":"Marked going";
/* a race you added by hand or only marked going: the iPhone app checks you in from a photo taken there that weekend (its own location and date) */
const rlProofHint=r=>rlNative()?`<p class="plRules">Took a photo or video there that weekend? Add it below. If its location and date match, you are checked in and get the stamp.</p>`:"";
async function rlOpen(key){
  const r=rlEntries().find(x=>x.key===key); if(!r) return; rlCur=r; const log=rlLoad()[key]||{}, ph=await rlGetPhoto(key), vdWeb=await rlGetPhoto(key+"#v"), vid=log.vid||null, vd=vdWeb||(vid?{size:vid.bytes||0}:null);
  if(rlCurUrl){ URL.revokeObjectURL(rlCurUrl); rlCurUrl=null; } if(rlCurVid){ URL.revokeObjectURL(rlCurVid); rlCurVid=null; } if(ph) rlCurUrl=URL.createObjectURL(ph); if(vdWeb) rlCurVid=URL.createObjectURL(vdWeb);
  const sun=sunOf(eventEnd(r.e)), items=recapItems(sun,null).filter(i=>i.t.id===r.t.id&&i.e===r.e), it=items[0], top=it?recapTop(it.r.groups[0],3):[];
  const games=it?recapGames(r.t,r.e,it.r.s):[], pts=games.reduce((n,x)=>n+x.sc.pts,0), mx=games.reduce((n,x)=>n+x.sc.max,0);
  setInfo(`<div class="mkick">${rlState(r)}</div><h3 id="infoTitle">${esc(r.e.e)}</h3><p class="plRules">${esc(r.t.short)} · ${esc(fmtRange(r.e))}</p>${r.real?"":rlProofHint(r)}
    <div class="rlPhoto">${vdWeb&&rlCurVid?`<video class="rlMedia" src="${rlCurVid}" controls playsinline muted preload="metadata"></video>`:rlCurUrl?`<img src="${rlCurUrl}" alt="${vid?"First frame of your clip":"Your photo"}">${vid?`<div class="rlClipTag">Video clip${vid.dur?" · "+Math.round(vid.dur)+" s":""}</div>`:""}`:`<div class="rlNo">No photo or video yet</div>`}</div>
    ${ph&&!vd?rlPosHtml(log.pos):""}
    <div class="rcpBtns"><button class="btn quiet" onclick="rlAddMedia()">${ph||vd?"Change photo or video":"Add photo or video"}</button>${ph||vd?`<button class="btn quiet" onclick="rlRemoveMedia()">Remove</button>`:""}</div>
    <input type="file" id="rlFile" accept="image/*,video/*" hidden onchange="rlPickMedia(this)">
    <label class="f" for="rlNote">Your note</label><textarea id="rlNote" class="rlNote" rows="3" maxlength="500" placeholder="Where you sat, what you remember" oninput="rlCardChanged()" onblur="rlSaveNote()">${esc(log.note||"")}</textarea>
    <label class="f">Who went with you</label><div id="rlWith">${rlWithHtml(log.with||[])}</div>
    ${typeof walkWeekendHtml==="function"?walkWeekendHtml(r):""}
    ${top.length?`<div class="rcpStory"><h5>${esc(watchSeriesName(it.r)||it.r.event)}</h5>${top.map((l,i)=>`<p>${esc(String(l).replace(/^Winner:\s*/,"Winner: "))}</p>`).join("")}${games.length?`<p class="rcpAsOf">Your picks scored ${pts} of ${mx}.</p>`:""}</div>`:""}
    <div class="rlSeg" id="rlSeg">${rlSegHtml()}</div>${vd?`<div class="rlSeg" id="rlLen">${rlLenHtml()}</div>`:""}
    <div class="rcpBtns"><button class="btn primary" id="rlMake" onclick="${vd?"rlMakeOnce(this,'rlProg',rlMakeVideo)":ph?"rlShare()":"toast('Add a photo or video first')"}">${vd?"Share video card":"Share photo card"}</button></div>
    <div class="rlProg" id="rlProg" hidden></div>
    <p class="fine">Your photos, videos and note stay on this phone. Nothing is uploaded. Friends you tag see the tag in their app.</p>`);
  rlTagState={}; rlRefreshTagState();
  /* photos pinned to viewing spots at this track during this weekend (js/spotphotos.js) */
  if(typeof spFromHtml==="function") spFromHtml(r).then(h=>{ if(!h||rlCur!==r) return; const btns=document.querySelector("#infoBody .rlPhoto~.rcpBtns"); if(btns) btns.insertAdjacentHTML("afterend",h); });
}
function rlSaveNote(){ if(!rlCur) return; const el=document.getElementById("rlNote"); if(!el) return; const o=rlLoad(), v=el.value.trim(); if(v) o[rlCur.key]=Object.assign({},o[rlCur.key],{note:v}); else if(o[rlCur.key]){ delete o[rlCur.key].note; } rlSave(o); }
/* shrink to 1600 px on the long side and re-encode as JPEG, so a 12 MB photo becomes a few hundred KB */
async function rlShrink(file){
  let bmp; try{ bmp=await createImageBitmap(file,{imageOrientation:"from-image"}); }catch(e){ bmp=await new Promise((ok,no)=>{ const i=new Image(); i.onload=()=>ok(i); i.onerror=no; i.src=URL.createObjectURL(file); }); }
  const w0=bmp.width||bmp.naturalWidth, h0=bmp.height||bmp.naturalHeight, s=Math.min(1,1600/Math.max(w0,h0)), cv=document.createElement("canvas"); cv.width=Math.round(w0*s); cv.height=Math.round(h0*s);
  cv.getContext("2d").drawImage(bmp,0,0,cv.width,cv.height); return await new Promise(ok=>cv.toBlob(ok,"image/jpeg",.86));
}
async function rlShare(){
  if(!rlCur) return; rlSaveNote(); const r=rlCur, ph=await rlGetPhoto(r.key);
  if(!ph){ closeInfo(); return shareRecapCard(sunOf(eventEnd(r.e))); }
  toast("Making your card…"); const blob=await rlCardBlob(r,ph).catch(()=>null); if(!blob){ toast("Could not make the card"); return; }
  const file=new File([blob],"trackside-pass-race.png",{type:"image/png"});
  try{ if(navigator.canShare&&navigator.canShare({files:[file]})){ await navigator.share({files:[file],title:r.e.e}); return; } }catch(x){ if(x&&x.name==="AbortError") return; }
  const a=document.createElement("a"); a.href=URL.createObjectURL(blob); a.download="trackside-pass-race.png"; document.body.appendChild(a); a.click(); a.remove(); toast("Card saved");
}
/* stamps and badges earned at this weekend: the track stamp (tier by how many weekends there so far) and every badge unlocked between the first day and the day after the last */
function rlEarned(r){
  if(typeof ppLoad!=="function"||typeof stampSvg!=="function") return [];
  const p=ppLoad(), out=[]; if(!r.real) return out;
  const evs=new Set(p.stamps.filter(x=>x.t===r.t.id&&x.day<=eventEnd(r.e)).map(x=>ppTrip(r.t,x.ev))); const n=Math.max(1,evs.size), tier=ppTier(n);
  const tdef=ppTrackDefs().find(d=>d.track===r.t&&d.id.endsWith(":"+tier)); const stamp=p.stamps.filter(x=>ppAt(r.t,r.e,x)).reduce((m,x)=>Math.max(m,x.at||0),0);
  if(tdef) out.push({d:tdef,at:stamp||undefined});
  /* the badges this weekend earned: the ones your stamps up to and including this weekend satisfy that the stamps before it did not. Worked out from the stamps (not from the unlock date, which is later when a passport was rebuilt or restored). */
  const mk=list=>({stamps:list,unlocked:{}}), after=ppStats(mk(p.stamps.filter(x=>x.day<=eventEnd(r.e)))), before=ppStats(mk(p.stamps.filter(x=>x.day<r.e.d))), order={z:0,g:1,s:2,b:3,x:4};
  const got=d=>{ try{ return !!d.test(after)&&!d.test(before); }catch(e){ return false; } };
  PP_GLOBAL.filter(got).sort((a,b)=>(order[a.tier]??5)-(order[b.tier]??5)).forEach(d=>out.push({d,at:stamp||p.unlocked[d.id]||undefined}));
  return out;
}
async function rlCardBlob(r,photo,H){ return await rlBlob(await cardRace(r,await rlBmp(photo),H||rlShape())); }   /* drawn in js/cards.js */
function rlShape(){ return LSget(K.rlShape,"feed")==="story"?1920:1350; }
/* "Add a race I went to": every weekend in the app that has started, newest first, with a search box; picking one puts it in the log as one you were at */
function rlPicker(q){
  q=(q||"").trim().toLowerCase(); const today=localToday(), have=new Set(rlEntries().map(x=>x.key)), all=[];
  TRACKS.forEach(t=>(t.events||[]).forEach(e=>{ if(/test/i.test(e.s||"")||e.d>today||have.has(rlKey(t,e))) return; all.push({t,e}); }));
  all.sort((a,b)=>b.e.d.localeCompare(a.e.d));
  const hit=all.filter(x=>!q||(x.e.e+" "+x.t.short+" "+x.t.place).toLowerCase().includes(q)).slice(0,40);
  const rows=hit.map(x=>`<button class="rlRow" onclick="rlAdd('${x.t.id}','${x.e.d}')"><span class="rlTxt"><b>${esc(x.e.e)}</b><small>${esc(x.t.short)} · ${esc(fmtRange(x.e))}</small></span><i aria-hidden="true">+</i></button>`).join("");
    if(!document.getElementById("rlQ")){ setInfo(`<div class="mkick">Race Log</div><h3 id="infoTitle">Add a race I went to</h3><p class="plRules">Pick a weekend from the app's calendar. Only races already in the app can be added.</p><input id="rlQ" class="rlSearch" type="search" placeholder="Search a track or race" oninput="rlPicker(this.value)"><div id="rlList">${rows||'<p class="rlEmpty">Nothing matches.</p>'}</div><div class="rcpBtns"><button class="btn quiet" onclick="closeInfo()">Close</button></div>`); }
  else document.getElementById("rlList").innerHTML=rows||'<p class="rlEmpty">Nothing matches.</p>';
}
function rlAdd(tid,d){ const t=TRACKS.find(x=>x.id===tid); if(!t) return; const e=(t.events||[]).find(x=>x.d===d&&!/test/i.test(x.s||"")); if(!e) return;
  const o=rlLoad(), k=rlKey(t,e); o[k]=Object.assign({},o[k],{added:true}); rlSave(o); rlRender(); rlOpen(k); }

/* "With": people who went with you. Friends from your account (tap to add) and any name you type; kept only on this phone, nobody is told */
function rlWithHtml(list){
  const fr=((typeof acct!=="undefined"&&acct&&acct.friends)||[]).filter(f=>rlSignedIn()||true), has=n=>list.some(x=>x.n.toLowerCase()===String(n).toLowerCase());
  const chips=list.map((x,i)=>{ const st=x.id&&rlTagState[x.id]; return `<button class="rlChip on" onclick="rlWithRemove(${i})" aria-label="Remove ${esc(x.n)}">${esc(x.n)}${st?` <em>${st==="joined"?"joined":"tag sent"}</em>`:""} <i>&times;</i></button>`; }).join("");
  const sug=fr.filter(f=>!has(f.display_name)).slice(0,12).map(f=>`<button class="rlChip" onclick="rlWithAddFriend('${esc(f.id)}','${esc(f.display_name).replace(/'/g,"&#39;")}')">+ ${esc(f.display_name)}</button>`).join("");
  const hint=!rlSignedIn()?`<p class="fine rlHint">Sign in (the account screen) to tag friends, so the race can show up in their log too. Typed names always work.</p>`:(fr.length?"":`<p class="fine rlHint">${rlFriendsLoaded?"No friends in the app yet. Add one in the account screen and they appear here to tag.":"Looking for your friends…"}</p>`);
  return `<div class="rlChips">${chips}${sug}</div>${hint}<div class="rlWithAdd"><input id="rlWithIn" class="rlSearch" type="text" maxlength="24" placeholder="Add a name (a friend, family, anyone)" onkeydown="if(event.key==='Enter'){event.preventDefault();rlWithAdd()}"><button class="btn quiet" onclick="rlWithAdd()">Add</button></div>`;
}
function rlWithSet(list){ if(!rlCur) return; const o=rlLoad(); o[rlCur.key]=Object.assign({},o[rlCur.key],{with:list}); if(!list.length) delete o[rlCur.key].with; rlSave(o); rlCardChanged(); const el=document.getElementById("rlWith"); if(el) el.innerHTML=rlWithHtml(list); }
function rlWithGet(){ return ((rlLoad()[rlCur&&rlCur.key]||{}).with||[]).slice(); }
function rlWithAdd(){ const el=document.getElementById("rlWithIn"), v=el?el.value.trim():""; if(!v) return; const l=rlWithGet(); if(!l.some(x=>x.n.toLowerCase()===v.toLowerCase())&&l.length<8) l.push({n:v}); rlWithSet(l); }
async function rlWithAddFriend(id,name){ const l=rlWithGet(); name=String(name).replace(/&#39;/g,"'"); if(!l.some(x=>x.n.toLowerCase()===name.toLowerCase())&&l.length<8) l.push({id,n:name}); rlWithSet(l); await rlTag(id,name); }
/* a friend added from your friends list is also tagged on the server: they see "tagged you" in their Passport and can add the race to their own log (supabase/schema.sql, race_tags) */
async function rlTag(id,name){
  if(!rlSignedIn()||!rlCur) return;
  try{ const r=await sbRpc("tag_friend",{p_to:id,p_track:rlCur.t.id,p_ev:rlCur.e.d,p_title:rlCur.e.e}); rlTagState[id]=r==="accepted"?"joined":"sent";
    if(r==="off"){ delete rlTagState[id]; toast(name+" has tags switched off, so only your own list shows them."); } }
  catch(e){ toast("Could not tag "+name+": "+String((e&&e.message)||e).slice(0,80)); }
  const el=document.getElementById("rlWith"); if(el) el.innerHTML=rlWithHtml(rlWithGet());
}
function rlWithRemove(i){ const l=rlWithGet(), x=l[i]; l.splice(i,1); rlWithSet(l); if(x&&x.id&&rlSignedIn()&&rlCur){ delete rlTagState[x.id]; sbRpc("untag_friend",{p_to:x.id,p_track:rlCur.t.id,p_ev:rlCur.e.d}).catch(()=>{}); } }

/* drag the photo to choose what shows on the card: the frame has the card's shape, the photo fills it (CSS cover), and dragging moves the focus point (0..1 across the overflow), saved per race as K.raceLog[key].pos and used by rlCardBlob */
function rlPosHtml(pos){ pos=pos||{}; const x=typeof pos.x==="number"?pos.x:.5, y=typeof pos.y==="number"?pos.y:.38;
  return `<label class="f">Position on the card</label><div class="rlPos" id="rlPos" style="aspect-ratio:${rlShape()>1500?"9/16":"4/5"};background-image:url('${rlCurUrl}');background-position:${x*100}% ${y*100}%" onpointerdown="rlPosDown(event)" onpointermove="rlPosMove(event)" onpointerup="rlPosUp(event)" onpointercancel="rlPosUp(event)" role="img" aria-label="Drag to move the photo"></div><p class="fine rlPosHint">Drag the photo to choose what shows on the card. The text sits over the bottom.</p>`; }
let rlPosDrag=null;
function rlPosDown(e){ const el=e.currentTarget; const p=((rlLoad()[rlCur&&rlCur.key]||{}).pos)||{}; const im=new Image(); im.src=rlCurUrl;
  rlPosDrag={el,x:e.clientX,y:e.clientY,px:typeof p.x==="number"?p.x:.5,py:typeof p.y==="number"?p.y:.38,nw:im.naturalWidth||1,nh:im.naturalHeight||1,id:e.pointerId,cur:null}; try{ el.setPointerCapture(e.pointerId); }catch(x){} }
function rlPosMove(e){ const d=rlPosDrag; if(!d||e.pointerId!==d.id) return; const cw=d.el.clientWidth, ch=d.el.clientHeight, sc=Math.max(cw/d.nw,ch/d.nh), iw=d.nw*sc, ih=d.nh*sc;
  const nx=iw>cw+1?Math.max(0,Math.min(1,d.px-(e.clientX-d.x)/(iw-cw))):d.px, ny=ih>ch+1?Math.max(0,Math.min(1,d.py-(e.clientY-d.y)/(ih-ch))):d.py;
  d.cur={x:nx,y:ny}; d.el.style.backgroundPosition=(nx*100)+"% "+(ny*100)+"%"; }
function rlPosUp(e){ const d=rlPosDrag; rlPosDrag=null; if(!d||!d.cur||!rlCur) return; const o=rlLoad(); o[rlCur.key]=Object.assign({},o[rlCur.key],{pos:{x:+d.cur.x.toFixed(3),y:+d.cur.y.toFixed(3)}}); rlSave(o); }

/* card size: feed post (4:5) or Story / Reel (tall 9:16) */
function rlSegHtml(){ const st=rlShape()>1500; return `<span>Card size</span><button class="${st?"":"on"}" onclick="rlSetShape('feed')">Feed post</button><button class="${st?"on":""}" onclick="rlSetShape('story')">Story or Reel</button>`; }
function rlSetShape(v){ LSset(K.rlShape,v); const el=document.getElementById("rlSeg"); if(el) el.innerHTML=rlSegHtml(); const f=document.getElementById("rlPos"); if(f) f.style.aspectRatio=rlShape()>1500?"9/16":"4/5"; const se=document.getElementById("rlSeasonSeg"); if(se){ se.innerHTML=rlSegHtml(); if(typeof rlSeasonDraw==="function") rlSeasonDraw(); } }
/* a "make video" button works once: it goes away while the video is made and stays away once the video is there, so Share is the only button left; it comes back when making failed */
async function rlMakeOnce(btn,boxId,run){
  if(btn.hidden) return; btn.hidden=true; btn.dataset.busy="1"; const box=document.getElementById(boxId);
  try{ await run(); }finally{ delete btn.dataset.busy; btn.hidden=!!(box&&box.querySelector("video")); if(btn.dataset.stale){ delete btn.dataset.stale; rlCardChanged(); toast("You changed the card, so make the video again"); } }
}
/* the length, the note or the names changed: a finished video no longer matches, so take it away and offer the button again */
function rlCardChanged(){ const b=document.getElementById("rlMake"), p=document.getElementById("rlProg"); if(!b||!b.hidden) return;
  if(b.dataset.busy){ b.dataset.stale="1"; return; } b.hidden=false; if(p){ p.innerHTML=""; p.hidden=true; } }
/* an optional video clip per race (IndexedDB key "<race>#v"), kept as picked; "Make video card" records it with the card's text over it, 1080x1920, at most 15 seconds, in real time */
async function rlMakeVideo(){
  if(!rlCur) return; rlSaveNote(); const r=rlCur, vb=await rlGetPhoto(r.key+"#v"), prog=document.getElementById("rlProg"), say=t=>{ if(prog){ prog.hidden=false; prog.textContent=t; } };
  { const nv=(rlLoad()[r.key]||{}).vid, NP=rlNative(); if(nv&&NP) return rlMakeNative(r,nv,NP,say,prog); }
  if(!vb){ toast("Add a video clip first"); return; }
  if(!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream){ say("This phone cannot make a video card yet. The photo card still works."); return; }
  const mime=["video/mp4;codecs=avc1.42E01E,mp4a.40.2","video/mp4","video/webm;codecs=vp9,opus","video/webm;codecs=vp8,opus","video/webm"].find(m=>MediaRecorder.isTypeSupported(m));
  if(!mime){ say("This phone cannot record video here. The photo card still works."); return; }
  say("Getting ready…"); const W=1080, H=1920, ov=await cardRace(r,null,H), cv=document.createElement("canvas"); cv.width=W; cv.height=H; const g=cv.getContext("2d");
  const v=document.createElement("video"); v.playsInline=true; v.setAttribute("playsinline",""); v.preload="auto"; v.src=URL.createObjectURL(vb);
  try{ await new Promise((ok,no)=>{ v.onloadeddata=ok; v.onerror=()=>no(new Error("video")); setTimeout(()=>no(new Error("timeout")),15000); }); }catch(e){ say("This phone could not read that clip."); return; }
  const len=+LSget(K.rlLen,"6")||6, dur=Math.min(len,isFinite(v.duration)?v.duration:len), stream=cv.captureStream(30); let ac=null;
  try{ ac=new (window.AudioContext||window.webkitAudioContext)(); const src=ac.createMediaElementSource(v), dest=ac.createMediaStreamDestination(); src.connect(dest); dest.stream.getAudioTracks().forEach(t=>stream.addTrack(t)); }catch(e){}
  const chunks=[]; let rec; try{ rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:6000000}); }catch(e){ say("This phone could not start recording."); return; }
  rec.ondataavailable=e=>{ if(e.data&&e.data.size) chunks.push(e.data); };
  const done=new Promise(ok=>{ rec.onstop=ok; }); let last=-1, stopped=false, recording=false, startT=0;
  /* the clip is already playing and the canvas already showing it before the recorder starts, so the video begins with moving picture, not black or a held frame */
  const draw=()=>{ const vw=v.videoWidth||W, vh=v.videoHeight||H, sc=Math.max(W/vw,H/vh), w=vw*sc, h=vh*sc; g.fillStyle="#000"; g.fillRect(0,0,W,H); g.drawImage(v,(W-w)/2,(H-h)/2,w,h); g.drawImage(ov,0,0);
    if(!recording&&!stopped&&v.currentTime>0.12){ recording=true; startT=v.currentTime; rec.start(500); }
    if(recording){ const t=Math.floor(v.currentTime-startT); if(t!==last){ last=t; say(`Making your video card… ${Math.min(t,Math.ceil(dur))} of ${Math.ceil(dur)} s. Keep the app open.`); }
      if(!stopped&&(v.currentTime-startT>=dur||v.ended)){ stopped=true; try{ v.pause(); }catch(e){} rec.stop(); return; } }
    if(!stopped) requestAnimationFrame(draw); };
  try{ if(ac&&ac.state==="suspended") await ac.resume(); v.currentTime=0; await v.play(); }catch(e){ say("This phone did not allow the clip to play. Tap again."); return; }
  draw(); await done; try{ if(ac) ac.close(); }catch(e){} URL.revokeObjectURL(v.src);
  const blob=new Blob(chunks,{type:mime.split(";")[0]}); if(blob.size<20000){ say("The recording came out empty on this phone."); return; }
  if(!prog||!prog.isConnected) return;
  const ext=blob.type==="video/mp4"?"mp4":"webm"; rlVid={blob,file:new File([blob],"trackside-pass-race."+ext,{type:blob.type}),title:r.e.e};
  if(rlVidUrl) URL.revokeObjectURL(rlVidUrl); rlVidUrl=URL.createObjectURL(blob);
  if(prog){ prog.hidden=false; prog.innerHTML=`<video class="rlVidPrev" src="${rlVidUrl}" controls playsinline loop autoplay muted></video><div class="rcpBtns"><button class="btn primary" onclick="rlShareVideo()">Share</button><button class="btn quiet" onclick="rlSaveVideo()">Save to my phone</button></div><small>${(blob.size/1048576).toFixed(1)} MB · ${ext.toUpperCase()}.</small>`; const v=prog.querySelector("video"); if(v) v.scrollIntoView({block:"center"}); }
}
let rlVid=null, rlVidUrl=null;
async function rlShareVideo(){ if(!rlVid) return; const f=rlVid.file;
  try{ if(navigator.canShare&&navigator.canShare({files:[f]})){ await navigator.share({files:[f],title:rlVid.title}); return; } }catch(x){ if(x&&x.name==="AbortError") return; }
  rlSaveVideo(); }
function rlSaveVideo(){ if(!rlVid) return; const a=document.createElement("a"); a.href=rlVidUrl; a.download=rlVid.file.name; document.body.appendChild(a); a.click(); a.remove(); toast("Video saved"); }

/* one button for both: a photo is shrunk and kept; a video clip is kept as picked (up to 300 MB) and its first frame is kept as the photo, so the list, the still card and the video card all work. The newest pick replaces the other kind. */
/* inside the iPhone app the native plugin picks the media (PHPicker), keeps a clip as a real file and makes the video card in a second or two; anywhere else the web input and the recorder below do it */
function rlNative(){ const c=window.Capacitor; return (c&&c.isNativePlatform&&c.isNativePlatform()&&c.Plugins&&c.Plugins.VideoCard)||null; }
const rlB64Blob=(b64,type)=>fetch("data:"+type+";base64,"+b64).then(r=>r.blob());
async function rlAddMedia(){
  const P=rlNative(); if(!P||!rlCur){ const f=document.getElementById("rlFile"); if(f) f.click(); return; }
  rlSaveNote(); const key=rlCur.key; let res; try{ res=await P.pickMedia(); }catch(e){ toast("Could not open your library"); return; }
  if(!res||res.cancelled) return;
  const o=rlLoad(), old=(o[key]||{}).vid; o[key]=Object.assign({},o[key]);
  try{
    if(res.kind==="video"){ await rlDelPhoto(key+"#v"); if(old&&old.id&&old.id!==res.id) P.deleteVideo({id:old.id}).catch(()=>{});
      o[key].vid={id:res.id,dur:res.dur,w:res.w,h:res.h,bytes:res.bytes}; if(res.poster) await rlPutPhoto(key,await rlB64Blob(res.poster,"image/jpeg")); else await rlDelPhoto(key); toast("Clip saved on this phone"); }
    else if(res.kind==="image"){ await rlPutPhoto(key,await rlB64Blob(res.image,"image/jpeg")); await rlDelPhoto(key+"#v"); if(old&&old.id) P.deleteVideo({id:old.id}).catch(()=>{}); delete o[key].vid; delete o[key].pos; toast("Photo saved on this phone"); }
  }catch(e){ toast("Could not save that (is the phone full?)"); return; }
  rlSave(o); if(!rlCur.real&&typeof passportPhotoProof==="function") rlProofToast(passportPhotoProof(rlCur.t,rlCur.e,res.meta),res.kind);
  await rlOpen(key); rlRender();
}
/* what the photo check-in found, said once after a pick (the photo is kept either way) */
function rlProofToast(v,kind){ const w=kind==="video"?"video":"photo";
  toast(v.ok?`Your ${w} was taken here that weekend: checked in and stamped.`:v.why==="far"?`Saved. Your ${w} was taken about ${Math.round(v.km)} km from the track, so it can't check you in.`
    :v.why==="date"?`Saved. Your ${w} was taken on ${new Date(v.day+"T12:00:00").toLocaleDateString("en-US",{month:"short",day:"numeric"})}, not during this weekend, so it can't check you in.`:`Saved. This ${w} has no location or date in it, so it can't check you in.`); }
async function rlPoster(file){
  const v=document.createElement("video"); v.muted=true; v.playsInline=true; v.preload="auto"; v.src=URL.createObjectURL(file);
  try{ await new Promise((ok,no)=>{ v.onloadeddata=ok; v.onerror=()=>no(new Error("v")); setTimeout(()=>no(new Error("t")),15000); }); v.currentTime=Math.min(0.2,(v.duration||1)/2); await new Promise(ok=>{ v.onseeked=ok; setTimeout(ok,2000); });
    const sc=Math.min(1,1600/Math.max(v.videoWidth,v.videoHeight)), cv=document.createElement("canvas"); cv.width=Math.round(v.videoWidth*sc); cv.height=Math.round(v.videoHeight*sc); cv.getContext("2d").drawImage(v,0,0,cv.width,cv.height);
    return await new Promise(ok=>cv.toBlob(ok,"image/jpeg",.86)); }catch(e){ return null; } finally{ URL.revokeObjectURL(v.src); }
}
async function rlPickMedia(inp){
  const f=inp.files&&inp.files[0]; if(!f||!rlCur) return; const key=rlCur.key, isVid=/^video\//.test(f.type)||/\.(mp4|mov|m4v|webm)$/i.test(f.name||"");
  try{
    if(isVid){ if(f.size>300*1048576){ toast("That clip is over 300 MB: pick a shorter one"); return; }
      toast("Saving your clip…"); await rlPutPhoto(key+"#v",f); const post=await rlPoster(f); if(post) await rlPutPhoto(key,post); else await rlDelPhoto(key); toast("Clip saved on this phone"); }
    else { const b=await rlShrink(f); await rlPutPhoto(key,b); await rlDelPhoto(key+"#v"); { const o=rlLoad(); if(o[key]){ delete o[key].vid; delete o[key].pos; rlSave(o); } } toast("Photo saved on this phone"); }
  }catch(e){ toast("Could not save that (is the phone full?)"); return; }
  rlSaveNote(); await rlOpen(key); rlRender();
}
async function rlRemoveMedia(){ if(!rlCur) return; const key=rlCur.key; await rlDelPhoto(key); await rlDelPhoto(key+"#v");
  const o=rlLoad(), v=(o[key]||{}).vid, P=rlNative(); if(v){ if(P&&v.id) P.deleteVideo({id:v.id}).catch(()=>{}); delete o[key].vid; rlSave(o); } await rlOpen(key); rlRender(); }

/* video card length: it records in real time, so 6 s takes about 6 s to make; 10 and 15 are longer */
function rlLenHtml(){ const c=+LSget(K.rlLen,"6")||6; return `<span>Video length</span>`+[6,10,15].map(n=>`<button class="${c===n?"on":""}" onclick="rlSetLen(${n})">${n} s</button>`).join(""); }
function rlSetLen(n){ if(n!==(+LSget(K.rlLen,"6")||6)) rlCardChanged(); LSset(K.rlLen,String(n)); const el=document.getElementById("rlLen"); if(el) el.innerHTML=rlLenHtml(); }

let rlNativeOut=null, rlNativeErr="";
async function rlMakeNative(r,vid,P,say,prog){
  const len=+LSget(K.rlLen,"6")||6, t0=Date.now(); say("Getting ready…");
  let b64; try{ const ov=await cardRace(r,null,1920); b64=await new Promise(ok=>ov.toBlob(b=>{ const fr=new FileReader(); fr.onload=()=>ok(String(fr.result).split(",")[1]); fr.readAsDataURL(b); },"image/png")); }catch(e){ say("Could not draw the card."); return; }
  let h=null; try{ h=await P.addListener("progress",e=>say(`Making your video card… ${Math.round(Math.min(1,e.p||0)*100)}%`)); }catch(e){}
  try{ const res=await P.makeVideoCard({id:vid.id,overlay:b64,seconds:len,width:1080,height:1920}); if(!prog||!prog.isConnected) return;   /* another race was opened meanwhile: this video is not its video */
    rlNativeOut=res.path; { prog.hidden=false; prog.innerHTML=rlNativeDemo(res)+`<small>${(res.bytes/1048576).toFixed(1)} MB · MP4 · ${Math.round(res.seconds)} s, made in ${((Date.now()-t0)/1000).toFixed(1)} s.</small>`; const v=prog.querySelector("video"); if(v) v.scrollIntoView({block:"nearest"}); } }
  catch(e){ say("Could not make the video: "+String((e&&e.message)||e).slice(0,120)); }
  finally{ try{ if(h&&h.remove) await h.remove(); }catch(e){} }
}
/* the finished card plays right here as a demo (no separate play step); if the page cannot load the file, a tap opens the phone's own player */
function rlNativeDemo(res){ const c=window.Capacitor, src=c&&c.convertFileSrc?c.convertFileSrc(res.path):"";
  return `<div class="rlDemoW"><video class="rlVidPrev" ${src?`src="${src}"`:""} controls playsinline loop autoplay muted onerror="this.hidden=true;this.nextElementSibling.hidden=false"></video><button class="btn quiet" hidden onclick="rlNativePlay()">Play the video</button></div><div class="rcpBtns"><button class="btn primary" onclick="rlNativeShare()">Share</button></div>`; }
function rlNativeShare(){ const P=rlNative(); if(P&&rlNativeOut) P.shareFile({path:rlNativeOut}).catch(()=>{}); }
function rlNativePlay(){ const P=rlNative(); if(P&&rlNativeOut) P.previewVideo({path:rlNativeOut}).catch(()=>{}); }

/* ---- tagging friends ---- */
function rlSignedIn(){ try{ return typeof sbOn==="function"&&sbOn()&&!!sbSession(); }catch(e){ return false; } }
let rlTagState={}, rlPending=[];
let rlFriendsLoaded=false;
async function rlRefreshTagState(){
  if(!rlSignedIn()||!rlCur) return; const cur=rlCur;
  if(typeof acct!=="undefined"&&!(acct.friends&&acct.friends.length)){ try{ acct.friends=await sbRpc("my_friends")||[]; }catch(e){} rlFriendsLoaded=true; const el0=document.getElementById("rlWith"); if(el0) el0.innerHTML=rlWithHtml(rlWithGet()); } else rlFriendsLoaded=true;
  try{ const rows=await sbRpc("race_with",{p_track:cur.t.id,p_ev:cur.e.d})||[]; if(rlCur!==cur) return; rlTagState={}; rows.forEach(x=>{ rlTagState[x.user_id]=x.state; });
    const l=rlWithGet(); let ch=false; rows.forEach(x=>{ if(x.state==="joined"&&!l.some(y=>y.id===x.user_id||y.n.toLowerCase()===String(x.display_name).toLowerCase())&&l.length<8){ l.push({id:x.user_id,n:x.display_name}); ch=true; } });
    if(ch) rlWithSet(l); else { const el=document.getElementById("rlWith"); if(el) el.innerHTML=rlWithHtml(l); } }catch(e){}
}
async function rlFetchTags(){
  if(!rlSignedIn()){ rlPending=[]; } else { try{ rlPending=await sbRpc("my_tags")||[]; }catch(e){ rlPending=[]; } }
  const el=document.getElementById("rlInbox"); if(el) el.innerHTML=rlInboxHtml(); try{ if(typeof renderPassportCard==="function") renderPassportCard(); }catch(e){}
}
function rlPendingLine(){ if(!rlPending.length) return ""; return rlPending.length===1?`${rlPending[0].from_name} tagged you in a race`:`${rlPending.length} friends tagged you in races`; }
function rlInboxHtml(){
  return rlPending.map(p=>{ const t=TRACKS.find(x=>x.id===p.track), e=t&&(t.events||[]).find(x=>x.d===p.ev), lab=e?`${esc(e.e)} · ${esc(t.short)} · ${esc(fmtRange(e))}`:esc(p.title||p.track);
    return `<div class="rlTagCard"><b>${esc(p.from_name)} tagged you</b><span>${lab}</span><div class="rcpBtns"><button class="btn primary" onclick="rlTagAnswer(${p.id},true)">Add to my log</button><button class="btn quiet" onclick="rlTagAnswer(${p.id},false)">No thanks</button></div></div>`; }).join("");
}
async function rlTagAnswer(id,accept){
  const p=rlPending.find(x=>x.id===id); if(!p) return;
  try{ const r=await sbRpc("respond_tag",{p_id:id,p_accept:!!accept}); rlPending=rlPending.filter(x=>x.id!==id);
    if(accept&&r){ const t=TRACKS.find(x=>x.id===p.track), e=t&&(t.events||[]).find(x=>x.d===p.ev);
      if(e){ const o=rlLoad(), k=rlKey(t,e), w=((o[k]||{}).with||[]).slice(); if(!w.some(y=>y.id===p.from_user)&&w.length<8) w.push({id:p.from_user,n:p.from_name}); o[k]=Object.assign({},o[k],{added:true,with:w}); rlSave(o); toast("Added to your Race Log"); }
      else toast("Accepted. Update the app to see this race in your log."); }
    else if(!accept) toast("Tag declined"); }
  catch(e){ toast("Could not answer that tag: "+String((e&&e.message)||e).slice(0,80)); }
  rlRender(); const el=document.getElementById("rlInbox"); if(el) el.innerHTML=rlInboxHtml(); try{ if(typeof renderPassportCard==="function") renderPassportCard(); }catch(e){}
}
setTimeout(rlFetchTags,5000); setInterval(rlFetchTags,120000); document.addEventListener("visibilitychange",()=>{ if(!document.hidden) setTimeout(rlFetchTags,1500); });

/* ---- end-of-season card (Nov 29 2026): one card for a calendar year, built from what is already on the phone: the weekends you were at, the tracks, the passport stamps and badges earned that year, your Pick your podium total, and one of your Race Log photos. Offered in the last week of December through Jan 10 (rlSeasonYear); rlSeasonOpen(year) opens it for any year (used for testing). ---- */
function rlSeasonYear(){ const d=localToday(), y=+d.slice(0,4), md=d.slice(5); return md>="12-24"?y:md<="01-10"?y-1:0; }
function rlSeasonData(Y){
  const all=rlEntries(), rows=all.filter(r=>r.real&&r.e.d.slice(0,4)===String(Y)).sort((a,b)=>a.e.d.localeCompare(b.e.d)), logged=all.filter(r=>r.was&&!r.real&&r.e.d.slice(0,4)===String(Y)).length, tracks=[...new Set(rows.map(r=>r.t.id))], trips=[...new Map(rows.map(r=>[r.t.id+"|"+ppTrip(r.t,r.e.d),r])).values()];   /* overlapping events are one weekend */
  let gs={rows:[],pts:0,max:0,winners:0}; try{ gs=gameSeason(Y); }catch(e){}
  const stampsAll=[], badgesAll=[]; let days=0;
  try{ const p=ppLoad(), mk=l=>({stamps:l,unlocked:{}}), after=ppStats(mk(p.stamps.filter(x=>x.ev<=Y+"-12-31"))), before=ppStats(mk(p.stamps.filter(x=>x.ev<Y+"-01-01"))), order={z:0,g:1,s:2,b:3,x:4};
    tracks.map(id=>({id,n:(after.visits||{})[id]||1})).sort((a,b)=>b.n-a.n).forEach(o=>{ const t=TRACKS.find(x=>x.id===o.id), tier=ppTier(o.n), d=ppTrackDefs().find(x=>x.track===t&&x.id.endsWith(":"+tier)); if(d) stampsAll.push({d,at:undefined}); });
    PP_GLOBAL.filter(d=>{ try{ return !!d.test(after)&&!d.test(before); }catch(e){ return false; } }).sort((a,b)=>(order[a.tier]??5)-(order[b.tier]??5)).forEach(d=>badgesAll.push({d,at:undefined}));
    days=new Set(p.stamps.filter(s=>String(s.day||"").startsWith(String(Y))).map(s=>s.day)).size; }catch(e){}
  /* the fun facts for the "year in numbers" card */
  const count=(arr)=>{ const m=new Map(); arr.filter(Boolean).forEach(k=>m.set(k,(m.get(k)||0)+1)); let best=null; m.forEach((n,k)=>{ if(!best||n>best.n) best={k,n}; }); return best; };
  const fav=count(rows.map(r=>{ const c=champsAt(r.t,r.e)[0]||CHAMPS.find(x=>!x.optIn&&inChamp(x,r.e)); return c?c.name:null; })), top=count(trips.map(r=>r.t.short)), mon=count(trips.map(r=>new Date(r.e.d+"T12:00:00").toLocaleString("en-US",{month:"long"})));
  return {Y,rows,trips:trips.length,tracks,gs,walk:typeof walkYear==="function"?walkYear(Y):null,stampsAll,badgesAll,facts:{days,logged,fav:fav&&{name:fav.k,n:fav.n},top:top&&{name:top.k,n:top.n},month:mon&&{name:mon.k,n:mon.n}}};
}
/* ---- the season STORY (Dec 1 2026): the season card became a set of swipeable cards, all drawn on this phone from the Race Log, Passport and picks: cover, where I went (the outline of every track), stamps and badges, Pick your podium, the moments (a collage of the photos and the first frames of clips), the year in numbers, and see-you-next-year. The cards are drawn in js/cards.js, each in the colours of another series the person saw. A card without data (no picks, no stamps, fewer than two photos) is left out. ---- */
const rlPl=(n,one,many)=>n+" "+(n===1?one:many);
async function rlBmp(blob){ try{ return await createImageBitmap(blob); }catch(e){ return await new Promise((ok,no)=>{ const i=new Image(); i.onload=()=>ok(i); i.onerror=no; i.src=URL.createObjectURL(blob); }); } }
const rlDim=b=>[b.width||b.naturalWidth,b.height||b.naturalHeight];
function rlCoverDraw(g,src,x,y,w,h,px,py){ const [bw,bh]=rlDim(src), sc=Math.max(w/bw,h/bh), dw=bw*sc, dh=bh*sc; g.save(); g.beginPath(); g.rect(x,y,w,h); g.clip(); g.drawImage(src,x+(w-dw)*px,y+(h-dh)*py,dw,dh); g.restore(); }
const rlBlob=cv=>new Promise(ok=>cv.toBlob(ok,"image/png"));
let rlSeason=null;
async function rlSeasonOpen(Y){
  Y=Y||rlSeasonYear(); if(!Y){ toast("The season card opens in the last week of December"); return; }
  const D=rlSeasonData(Y); if(!D.rows.length){ toast("No race weekends logged for "+Y); return; }
  const photos=[]; for(const r of D.rows.slice().reverse()){ const b=await rlGetPhoto(r.key); if(b) photos.push({key:r.key,blob:b,pos:(rlLoad()[r.key]||{}).pos,name:r.e.e}); }
  if(rlSeason&&rlSeason.cards) rlSeason.cards.forEach(c=>URL.revokeObjectURL(c.url));
  rlSeason={Y,D,photos,i:0,cards:[],bm:{},seq:0}; setInfo(`<div class="mkick">Season recap</div><h3 id="infoTitle">My ${Y} season</h3>
    <div class="rlStory" id="rlStory" onscroll="rlStoryDots()"><div class="rlNo">Making your cards…</div></div>
    <div class="rlDots" id="rlDots"></div>
    <div class="rcpBtns" id="rlSeasonPhoto"></div>
    <div class="rlSeg" id="rlSeasonSeg">${rlSegHtml()}</div>
    <div class="rcpBtns" id="rlSeasonAct"></div><div id="rlSeasonVid"></div>
    <p class="fine">Swipe through your cards. Feed size shares them as photos; Story or Reel size can make them into a video. Made on this phone from your Race Log, Passport and picks. Nothing is uploaded.</p>`);
  rlSeasonDraw();
}
function rlStoryIdx(){ const el=document.getElementById("rlStory"); if(!el||!el.firstElementChild) return 0; const w=el.firstElementChild.getBoundingClientRect().width+12; return Math.max(0,Math.min((rlSeason&&rlSeason.cards.length||1)-1,Math.round(el.scrollLeft/w))); }
function rlStoryDots(){ const d=document.getElementById("rlDots"); if(!d) return; const i=rlStoryIdx(); [...d.children].forEach((x,j)=>x.classList.toggle("on",j===i)); }
async function rlSeasonDraw(){
  const S=rlSeason; if(!S) return; const my=++S.seq, H=rlShape(), D=S.D, box=()=>document.getElementById("rlStory"), live=()=>S===rlSeason&&my===S.seq;
  S.cards.forEach(c=>URL.revokeObjectURL(c.url)); S.cards=[]; { const a=document.getElementById("rlSeasonAct"); if(a) a.innerHTML=""; const vv=document.getElementById("rlSeasonVid"); if(vv) vv.innerHTML=""; } if(box()) box().innerHTML='<div class="rlNo">Making your cards…</div>'; const dots=document.getElementById("rlDots"); if(dots) dots.innerHTML="";
  for(const ph of S.photos){ if(!S.bm[ph.key]) S.bm[ph.key]=await rlBmp(ph.blob).catch(()=>null); } if(!live()) return;
  const ph=S.photos[S.i];
  const plan=[["cover",null]]; plan.push(["tracks",null]); if(D.stampsAll.length||D.badgesAll.length) plan.push(["stamps",null]); if(D.gs.rows.length) plan.push(["picks",null]); if(S.photos.length>1) plan.push(["moments",null]); if(D.walk&&D.walk.m>0) plan.push(["walk",null]); plan.push(["numbers",null],["close",null]);
  const cx={ph,photos:S.photos,bm:S.bm}; S.cx=cx; S.plan=plan.map(x=>x[0]);
  for(let i=0;i<plan.length;i++){ const id=plan[i][0]; let blob=null;
    try{ blob=await rlBlob(await cardSeason(D,cx,id,i,plan.length,H)); }catch(e){ blob=null; }
    if(!live()) return; if(!blob) continue; const c={id,blob,url:URL.createObjectURL(blob)}; S.cards.push(c); const el=box(); if(el){ if(el.querySelector(".rlNo")) el.innerHTML=""; const im=new Image(); im.src=c.url; im.alt="Season card "+(i+1); el.appendChild(im); }
    if(dots) dots.innerHTML=S.cards.map((_,j)=>`<i class="${j===0?"on":""}"></i>`).join(""); }
  rlSeasonAct();
  const pb=document.getElementById("rlSeasonPhoto"); if(pb) pb.innerHTML=S.photos.length>1?`<button class="btn quiet" onclick="rlSeasonNext()">Different cover photo (${S.i+1} of ${S.photos.length})</button>`:(S.photos.length?"":`<small>Add photos to your races and they fill these cards.</small>`);
  if(!S.cards.length&&box()) box().innerHTML='<div class="rlNo">Could not make the cards</div>';
}
function rlSeasonNext(){ const S=rlSeason; if(!S||!S.photos.length) return; S.i=(S.i+1)%S.photos.length; rlSeasonDraw(); }
async function rlSeasonShare(all){
  const S=rlSeason; if(!S||!S.cards.length) return; const list=all?S.cards:[S.cards[rlStoryIdx()]||S.cards[0]], files=list.map(c=>new File([c.blob],"trackside-pass-"+S.Y+"-"+c.id+".png",{type:"image/png"}));
  try{ if(navigator.canShare&&navigator.canShare({files})){ await navigator.share({files,title:"My "+S.Y+" season"}); return; } }catch(x){ if(x&&x.name==="AbortError") return; }
  files.forEach((f,i)=>setTimeout(()=>{ const a=document.createElement("a"); a.href=URL.createObjectURL(f); a.download=f.name; document.body.appendChild(a); a.click(); a.remove(); },i*450)); toast(files.length>1?"Cards saved":"Card saved");
}
/* the buttons depend on the size: Feed shares the cards as photos; Story or Reel makes them into a video (and can still share them as images) */
function rlSeasonAct(){
  const S=rlSeason, el=document.getElementById("rlSeasonAct"); if(!S||!el) return; const n=S.cards.length; if(!n){ el.innerHTML=""; return; }
  el.innerHTML=rlShape()>1500
    ?`<button class="btn primary" onclick="rlMakeOnce(this,'rlSeasonVid',rlSeasonVideo)">Make season video</button><button class="btn quiet" onclick="rlSeasonShare(1)">Share ${n>1?"cards":"card"} as images</button>`
    :`<button class="btn primary" onclick="rlSeasonShare(1)">${n>1?"Share all "+n+" cards":"Share the card"}</button><button class="btn quiet" onclick="rlSeasonShare()">Share this card</button>`;
}
/* how long each card is shown (the cover and the last one a little longer); the web recorder and both native exports use the same numbers */
const rlSeasonSecs=n=>Array.from({length:n},(_,i)=>i===0?3.4:i===n-1?3.6:3.0);
/* inside the phone apps the plugin writes the video from the cards in a few seconds (iPhone: Core Image and AVAssetWriter; Android: OpenGL into the hardware encoder). Returns false when the native way is missing or fails, so the web recorder takes over. */
/* the person's own race clips for the season video (Dec 1 2026; phone apps only, the clips live in the app's Documents folder): clips from this year's Race Log, oldest weekend first. */
function rlSeasonClipList(Y){
  const o=rlLoad(); return Object.keys(o).filter(k=>o[k]&&o[k].vid&&o[k].vid.id&&(+o[k].vid.dur||0)>=2&&(k.split("|")[1]||"").slice(0,4)===String(Y)).sort((a,b)=>(a.split("|")[1]||"").localeCompare(b.split("|")[1]||"")).map(k=>({id:o[k].vid.id,dur:+o[k].vid.dur}));
}
/* which piece of which clip goes under each card: the clips take turns, and each one moves on from where it stopped, so ONE long clip plays on through all the cards (about 3 seconds each) and several clips give every card a different race. Under 8 seconds of footage in all is not enough: null (photo backdrops as before). A clip shorter than the cards need wraps round to the start. */
function rlSeasonClipPlan(list,secs){
  if(!list.length||list.reduce((a,c)=>a+c.dur,0)<8) return null;
  const cur=list.map(()=>0), plan=[]; let ci=0;
  secs.forEach(d=>{ let got=null;
    for(let pass=0;pass<2&&!got;pass++){
      for(let k=0;k<list.length&&!got;k++){ const j=(ci+k)%list.length; if(cur[j]+d<=list[j].dur+0.05){ got={id:list[j].id,start:cur[j]}; cur[j]+=d; ci=(j+1)%list.length; } }
      if(!got) cur.fill(0);
    }
    plan.push(got||{id:list[0].id,start:0}); });
  return plan;
}
async function rlSeasonVideoNative(P,S,say,box){
  const t0=Date.now(), my=S.seq; say("Getting ready…"); let cards;
  try{ cards=await Promise.all(S.cards.map(c=>new Promise((ok,no)=>{ const fr=new FileReader(); fr.onload=()=>ok(String(fr.result).split(",")[1]); fr.onerror=no; fr.readAsDataURL(c.blob); }))); }catch(e){ say("Could not get the cards ready."); return true; }
  let h=null; try{ h=await P.addListener("progress",e=>say(`Making your season video… ${Math.round(Math.min(1,e.p||0)*100)}%`)); }catch(e){}
  let clips=null;   /* the person's own clips under the cards, when there is enough footage: the cards are drawn again without a backdrop and the phone lays them over the clip */
  try{ const plan=S.cx&&rlSeasonClipPlan(rlSeasonClipList(S.Y),rlSeasonSecs(cards.length));
    if(plan&&plan.length===cards.length){ say("Drawing your cards over your clips…");
      const ids=S.plan||[], ov=[]; for(let i=0;i<ids.length;i++){ const b=await rlBlob(await cardSeason(S.D,S.cx,ids[i],i,ids.length,1920,true)); if(!b) throw new Error("card"); ov.push(b); }
      if(ov.length===cards.length){ cards=await Promise.all(ov.map(b=>new Promise((ok,no)=>{ const fr=new FileReader(); fr.onload=()=>ok(String(fr.result).split(",")[1]); fr.onerror=no; fr.readAsDataURL(b); }))); clips=plan; } }
  }catch(e){ try{ console.warn("clip backdrops skipped:",e); }catch(x){} clips=null; }
  try{ const res=await P.makeSlideshow({cards,seconds:rlSeasonSecs(cards.length),clips:clips||undefined,transition:.6,zoom:.06,width:1080,height:1920}); if(S!==rlSeason||my!==S.seq) return true; rlNativeOut=res.path;
    if(box){ box.innerHTML=rlNativeDemo(res)+`<small>${(res.bytes/1048576).toFixed(1)} MB · MP4 · ${Math.round(res.seconds)} s, ${clips?"with your clips' own sound":"no sound: add music in Instagram"}. Made in ${((Date.now()-t0)/1000).toFixed(1)} s.</small>`; const v=box.querySelector("video"); if(v) v.scrollIntoView({block:"nearest"}); }
    return true; }
  catch(e){ try{ console.warn("native season video failed, using the web recorder:",e); }catch(x){} rlNativeErr=String((e&&(e.message||e.errorMessage))||e).slice(0,240); return false; }   /* any failure (no such function in an older app, a phone whose encoder refuses the settings, ...): the web recorder takes over, so there is always a video */
  finally{ try{ if(h&&h.remove) await h.remove(); }catch(e){} }
}
/* the season VIDEO (Dec 1 2026): the Story-size cards one after another, each with a slow zoom, pushed aside by the next, about 3 seconds each, no sound (the person picks music in Instagram). Recorded in real time from a canvas with MediaRecorder, like the web video card (mp4 where the phone can, else webm). Needs the app open for about 25 seconds. */
async function rlSeasonVideo(){
  const S=rlSeason; if(!S||!S.cards.length) return; const my=S.seq, box=document.getElementById("rlSeasonVid"), say=t=>{ if(box&&S===rlSeason&&my===S.seq) box.innerHTML=`<p class="fine rlProg">${t}</p>`; };
  if(rlShape()<=1500){ say("Switch to Story or Reel size first."); return; }
  rlNativeErr=""; { const NP=rlNative(); if(NP&&typeof NP.makeSlideshow==="function"&&await rlSeasonVideoNative(NP,S,say,box)) return; }
  if(!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream){ say("This phone cannot make a video yet. The cards still share as images."); return; }
  const mime=["video/mp4;codecs=avc1.42E01E","video/mp4","video/webm;codecs=vp9","video/webm;codecs=vp8","video/webm"].find(m=>MediaRecorder.isTypeSupported(m));
  if(!mime){ say("This phone cannot record video here. The cards still share as images."); return; }
  say("Getting ready…"); const W=1080, H=1920; let bm; try{ bm=await Promise.all(S.cards.map(c=>rlBmp(c.blob))); }catch(e){ say("Could not get the cards ready."); return; }
  const cv=document.createElement("canvas"); cv.width=W; cv.height=H; const g=cv.getContext("2d"), n=bm.length, D=rlSeasonSecs(n), TR=.6, start=[]; let total=0; D.forEach(d=>{ start.push(total); total+=d; });
  const ease=u=>u<.5?2*u*u:1-Math.pow(-2*u+2,2)/2, put=(b,x,sc,a)=>{ g.save(); g.globalAlpha=a; g.translate(W/2+x,H/2); g.scale(sc,sc); g.drawImage(b,-W/2,-H/2,W,H); g.restore(); };
  const frame=t=>{ g.fillStyle="#000"; g.fillRect(0,0,W,H); let i=n-1; for(let k=0;k<n;k++){ if(t<start[k]+D[k]){ i=k; break; } } const lt=t-start[i], last=i===n-1, tp=!last&&lt>D[i]-TR?ease((lt-(D[i]-TR))/TR):0;
    const kb=1+.06*Math.min(1,lt/D[i]), pop=i===0&&lt<.45?(1-ease(lt/.45)):0;
    put(bm[i],-tp*W*.38,kb+pop*.07,(1-tp*.65)*(i===0?Math.min(1,.25+lt/.3):1)); if(tp>0) put(bm[i+1],(1-tp)*W,1,1); };
  const stream=cv.captureStream(30), chunks=[]; let rec; try{ rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:8000000}); }catch(e){ say("This phone could not start recording."); return; }
  rec.ondataavailable=e=>{ if(e.data&&e.data.size) chunks.push(e.data); }; const done=new Promise(ok=>{ rec.onstop=ok; });
  frame(0); rec.start(500); const t0=performance.now(); let lastSec=-1;
  await new Promise(ok=>{ const tick=()=>{ const t=(performance.now()-t0)/1000; if(t>=total){ frame(total-.001); setTimeout(()=>{ try{ rec.stop(); }catch(e){} ok(); },250); return; } frame(t); const sec=Math.floor(t); if(sec!==lastSec){ lastSec=sec; say(`Making your season video… ${sec} of ${Math.ceil(total)} s. Keep the app open.`); } requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
  await done; if(S!==rlSeason||my!==S.seq) return;
  const blob=new Blob(chunks,{type:mime.split(";")[0]}); if(blob.size<20000){ say("The recording came out empty on this phone."); return; }
  const ext=blob.type==="video/mp4"?"mp4":"webm"; rlVid={blob,file:new File([blob],"trackside-pass-season-"+S.Y+"."+ext,{type:blob.type}),title:"My "+S.Y+" season"}; if(rlVidUrl) URL.revokeObjectURL(rlVidUrl); rlVidUrl=URL.createObjectURL(blob);
  if(box) box.innerHTML=`<video class="rlVidPrev" src="${rlVidUrl}" controls playsinline loop autoplay muted></video><div class="rcpBtns"><button class="btn primary" onclick="rlShareVideo()">Share video</button><button class="btn quiet" onclick="rlSaveVideo()">Save to my phone</button></div><small>${(blob.size/1048576).toFixed(1)} MB · ${ext.toUpperCase()}, no sound: add music in Instagram.</small>${rlNativeErr?`<small class="fine">The phone's own video maker stopped (${esc(rlNativeErr)}), so this one was made without your clips.</small>`:""}`;
}
function rlSeasonLine(){ const Y=rlSeasonYear(); return Y?`Your ${Y} season cards are ready`:""; }
