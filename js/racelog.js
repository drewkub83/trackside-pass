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
    const key=rlKey(t,e), added=!!(log[key]&&log[key].added), real=stamps.some(s=>s.t===t.id&&s.ev===e.d)||(typeof walkHas==="function"&&walkHas(key)), was=real||added, going=isGoing(t,e); if(was||going) out.push({t,e,key,was,real,added});   /* real = checked in (a photo check-in too) or walked there; added by hand alone = "Added later": no I WAS THERE or stamps on its cards, not in the season cards */ }));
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
  const sun=sunOf(eventEnd(r.e)), items=recapItems(sun,null).filter(i=>i.t.id===r.t.id), it=items[0], top=it?recapTop(it.r.groups[0],3):[];
  const games=it?recapGames(r.t,r.e,it.r.s):[], pts=games.reduce((n,x)=>n+x.sc.pts,0), mx=games.reduce((n,x)=>n+x.sc.max,0);
  setInfo(`<div class="mkick">${rlState(r)}</div><h3 id="infoTitle">${esc(r.e.e)}</h3><p class="plRules">${esc(r.t.short)} · ${esc(fmtRange(r.e))}</p>${r.real?"":rlProofHint(r)}
    <div class="rlPhoto">${vdWeb&&rlCurVid?`<video class="rlMedia" src="${rlCurVid}" controls playsinline muted preload="metadata"></video>`:rlCurUrl?`<img src="${rlCurUrl}" alt="${vid?"First frame of your clip":"Your photo"}">${vid?`<div class="rlClipTag">Video clip${vid.dur?" · "+Math.round(vid.dur)+" s":""}</div>`:""}`:`<div class="rlNo">No photo or video yet</div>`}</div>
    ${ph&&!vd?rlPosHtml(log.pos):""}
    <div class="rcpBtns"><button class="btn quiet" onclick="rlAddMedia()">${ph||vd?"Change photo or video":"Add photo or video"}</button>${ph||vd?`<button class="btn quiet" onclick="rlRemoveMedia()">Remove</button>`:""}</div>
    <input type="file" id="rlFile" accept="image/*,video/*" hidden onchange="rlPickMedia(this)">
    <label class="f" for="rlNote">Your note</label><textarea id="rlNote" class="rlNote" rows="3" maxlength="500" placeholder="Where you sat, what you remember" onblur="rlSaveNote()">${esc(log.note||"")}</textarea>
    <label class="f">Who went with you</label><div id="rlWith">${rlWithHtml(log.with||[])}</div>
    ${typeof walkWeekendHtml==="function"?walkWeekendHtml(r):""}
    ${top.length?`<div class="rcpStory"><h5>${esc(watchSeriesName(it.r)||it.r.event)}</h5>${top.map((l,i)=>`<p>${esc(String(l).replace(/^Winner:\s*/,"Winner: "))}</p>`).join("")}${games.length?`<p class="rcpAsOf">Your picks scored ${pts} of ${mx}.</p>`:""}</div>`:""}
    <div class="rlSeg" id="rlSeg">${rlSegHtml()}</div>${vd?`<div class="rlSeg" id="rlLen">${rlLenHtml()}</div>`:""}
    <div class="rcpBtns"><button class="btn primary" onclick="${vd?"rlMakeVideo()":ph?"rlShare()":"toast('Add a photo or video first')"}">${vd?"Share video card":"Share photo card"}</button></div>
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
/* the card: the photo full-bleed (a little above centre), a gradient at the top and a longer one at the bottom for the text, the stamp at the top right */
/* the card's overlay (gradients, stamp and all the text) on a transparent canvas: the photo or each video frame is drawn under it. Story size (tall) keeps the text out of Instagram's top and bottom 250 px. */

/* stamps and badges earned at this weekend: the track stamp (tier by how many weekends there so far) and every badge unlocked between the first day and the day after the last, drawn from the Passport's own SVG on a paper disc */
function rlEarned(r){
  if(typeof ppLoad!=="function"||typeof stampSvg!=="function") return [];
  const p=ppLoad(), out=[]; if(!r.real) return out;
  const evs=new Set(p.stamps.filter(x=>x.t===r.t.id&&x.ev<=r.e.d).map(x=>x.ev)); const n=Math.max(1,evs.size), tier=ppTier(n);
  const tdef=ppTrackDefs().find(d=>d.track===r.t&&d.id.endsWith(":"+tier)); const stamp=p.stamps.filter(x=>x.t===r.t.id&&x.ev===r.e.d).reduce((m,x)=>Math.max(m,x.at||0),0);
  if(tdef) out.push({d:tdef,at:stamp||undefined});
  /* the badges this weekend earned: the ones your stamps up to and including this weekend satisfy that the stamps before it did not. Worked out from the stamps (not from the unlock date, which is later when a passport was rebuilt or restored). */
  const mk=list=>({stamps:list,unlocked:{}}), after=ppStats(mk(p.stamps.filter(x=>x.ev<=r.e.d))), before=ppStats(mk(p.stamps.filter(x=>x.ev<r.e.d))), order={z:0,g:1,s:2,b:3,x:4};
  const got=d=>{ try{ return !!d.test(after)&&!d.test(before); }catch(e){ return false; } };
  PP_GLOBAL.filter(got).sort((a,b)=>(order[a.tier]??5)-(order[b.tier]??5)).forEach(d=>out.push({d,at:stamp||p.unlocked[d.id]||undefined}));
  return out;
}
async function rlStampImages(list){
  /* the stamps are HTML-parsed inline SVG (some repeat an attribute, which a standalone SVG image refuses): parse as HTML and serialise as XML */
  const mk=()=>list.map(x=>{ const d=document.createElement("div"); d.innerHTML=stampSvg(x.d,{date:x.at}); const el=d.querySelector("svg"); if(!el) return ""; el.setAttribute("xmlns","http://www.w3.org/2000/svg"); el.setAttribute("width","300"); el.setAttribute("height","300"); return new XMLSerializer().serializeToString(el); });
  /* the big pieces of art load on first use: ask once, then wait until the stamps stop changing (a slow phone needs seconds, not half a second) */
  let sig=mk().map(x=>x.length).join(","); for(let i=0;i<10;i++){ await new Promise(r=>setTimeout(r,400)); const n=mk().map(x=>x.length).join(","); if(n===sig&&i>=1) break; sig=n; }
  return await Promise.all(mk().map(svg=>new Promise(ok=>{ const i=new Image(); i.onload=()=>ok(i); i.onerror=()=>ok(null); i.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg); })));
}
/* how the earned stamps sit on the photo: paper = the disc behind (0 for none), shadow, ring = a pale rim, ink = the stamp's own opacity, blend = how the ink mixes with what is under it */
let rlStampLook={paper:.95,shadow:.5,ring:.65,ink:1,blend:"source-over"};      /* solid paper again (Nov 27 2026: frosted .28/.3 was hard to see); tried: frosted (.28, shadow .3), soft paper (.55, no shadow, ring .5) and ink on photo (paper .18, multiply)  */
function rlShape(){ return LSget(K.rlShape,"feed")==="story"?1920:1350; }
async function rlOverlay(r,W,H){
  try{ await document.fonts.ready; }catch(x){}
  const story=H>1500, cv=document.createElement("canvas"); cv.width=W; cv.height=H; const g=cv.getContext("2d"), P=recapPalette(g); g.textBaseline="alphabetic";
  const earnedAll=rlEarned(r).slice(0,12), imgsAll=earnedAll.length?await rlStampImages(earnedAll):[], stamps=imgsAll.filter(Boolean), ns=stamps.length;
  /* the stamps sit in one tidy row along the bottom (above Instagram's bottom 250 px at Story size); the text moves up to make room */
  const ssize=ns?Math.min(150,Math.floor((W-140)/ns)):0, sBottom=story?H-270:H-36, sTop=sBottom-ssize;
  let textMaxX=70, firstTextY=H; { const ft=g.fillText.bind(g); g.fillText=(t,x,yy,mw)=>{ if(x>=60&&x<=200){ textMaxX=Math.max(textMaxX,x+g.measureText(String(t)).width+(x>70?30:0)); firstTextY=Math.min(firstTextY,yy); } return ft(t,x,yy,mw); }; }
  let gr=g.createLinearGradient(0,0,0,H*.22); gr.addColorStop(0,"rgba(10,10,12,.55)"); gr.addColorStop(1,"rgba(10,10,12,0)"); g.fillStyle=gr; g.fillRect(0,0,W,H*.22);
  const gt=(story?.5:.38)-(ns?.09:0); gr=g.createLinearGradient(0,H,0,H*gt); gr.addColorStop(0,"rgba(10,10,12,.93)"); gr.addColorStop(.55,"rgba(10,10,12,.78)"); gr.addColorStop(1,"rgba(10,10,12,0)"); g.fillStyle=gr; g.fillRect(0,H*gt,W,H*(1-gt));
  const acc="#F6A04D", light="#FFFFFF", fit=(t,wd)=>{ t=String(t); if(g.measureText(t).width<=wd) return t; while(g.measureText(t+"…").width>wd&&t.length>4) t=t.slice(0,-1); return t.trim()+"…"; };
  const sun=sunOf(eventEnd(r.e)), it=recapItems(sun,null).find(i=>i.t.id===r.t.id), log=rlLoad()[r.key]||{};
  if(r.real){ g.save(); g.translate(W-165,story?340:165); g.rotate(-8*Math.PI/180); g.fillStyle="rgba(10,10,12,.38)"; g.beginPath(); g.arc(0,0,98,0,7); g.fill(); g.strokeStyle=acc; g.lineWidth=8; g.stroke();
    g.fillStyle=acc; g.textAlign="center"; g.font=`800 33px ${P.fontD}`; g.fillText("I WAS",0,-10); g.fillText("THERE",0,28); g.font=`700 21px ${P.fontB}`; g.fillText(String(r.e.d).slice(0,4),0,62); g.restore(); g.textAlign="left"; }
  let y=ns?sTop-44:H-(story?270:70); g.fillStyle="rgba(255,255,255,.72)"; g.font=`600 26px ${P.fontB}`; g.fillText("TRACKSIDE PASS  ·  TRACKSIDEPASS.COM",70,y); y-=56;
  if(log.note){ g.fillStyle="rgba(255,255,255,.9)"; g.font=`italic 400 32px ${P.fontB}`; const words=log.note.split(/\s+/); let line="", lines=[]; words.forEach(wd=>{ const t=line?line+" "+wd:wd; if(g.measureText(t).width>W-160){ lines.push(line); line=wd; } else line=t; }); if(line) lines.push(line);
    const cut=lines.length>2; lines=lines.slice(0,2); if(cut) lines[1]=fit(lines[1]+"…",W-160); lines[0]="“"+lines[0]; lines[lines.length-1]+="”";
    for(let i=lines.length-1;i>=0;i--){ g.fillText(lines[i],70,y); y-=44; } y-=10; }
  if(it){ const games=recapGames(r.t,r.e,it.r.s), pts=games.reduce((n,x)=>n+x.sc.pts,0), mx=games.reduce((n,x)=>n+x.sc.max,0);
    if(games.length){ g.fillStyle=acc; g.font=`600 36px ${P.fontD}`; g.fillText(`My picks: ${pts} of ${mx} points`,70,y); y-=62; }
    const clean=l=>String(l).replace(/^Winner:\s*/,"").replace(/^\d+\.\s*/,"").replace(/\s*[—-]\s*.*$/,"").replace(/\s*\([^)]*\)\s*$/,"");
    const top=recapTop(it.r.groups[0],3).map((l,i)=>(i+1)+". "+clean(l)); g.font=`600 28px ${P.fontB}`; const rows=[[]]; let rw=0; const items=top.map(t=>{ const tx=fit(t,W-190), wd=g.measureText(tx).width+52; return {tx,wd}; });
    items.forEach(o=>{ if(rw+o.wd>W-140&&rows[rows.length-1].length){ rows.push([]); rw=0; } rows[rows.length-1].push(o); rw+=o.wd+16; });
    for(let ri=rows.length-1;ri>=0;ri--){ let x=70; rows[ri].forEach(o=>{ g.strokeStyle="rgba(255,255,255,.7)"; g.lineWidth=3; g.beginPath(); g.roundRect(x,y-38,o.wd,54,27); g.stroke(); g.fillStyle=light; g.fillText(o.tx,x+26,y); x+=o.wd+16; }); y-=70; } y-=26; }
  if((log.with||[]).length){ g.fillStyle="rgba(255,255,255,.85)"; g.font=`500 30px ${P.fontB}`; g.fillText(fit("With "+log.with.map(x=>x.n).join(", "),W-140),70,y); y-=48; }
  g.fillStyle=light; g.font=`500 36px ${P.fontB}`; g.fillText(fit(`${r.t.short} · ${fmtRange(r.e)}`,W-140),70,y); y-=64;
  { const words=String(r.e.e).toUpperCase().split(" "); let fs=118, l1=words.join(" "), l2="";
    g.font=`800 ${fs}px ${P.fontD}`;
    if(g.measureText(l1).width>W-140){ let best=null; for(let i=1;i<words.length;i++){ const a=words.slice(0,i).join(" "), b2=words.slice(i).join(" "), m=Math.max(g.measureText(a).width,g.measureText(b2).width); if(!best||m<best.m) best={a,b:b2,m}; } if(best){ l1=best.a; l2=best.b; } }
    while((g.measureText(l1).width>W-140||g.measureText(l2).width>W-140)&&fs>56){ fs-=6; g.font=`800 ${fs}px ${P.fontD}`; }
    g.fillStyle=light; if(l2){ g.fillText(l2,70,y); y-=fs*1.02; } g.fillText(l1,70,y); y-=fs+26; }
  g.fillStyle=acc; g.font=`700 28px ${P.fontB}`; g.fillText(r.was?"MY RACE WEEKEND":"RACE WEEKEND",70,y);
  /* every stamp earned that weekend, in one row along the bottom (up to 12, shrunk to fit), left-aligned with the text */
  if(ns){ const L=rlStampLook, gap=ns>1?Math.min(16,(W-140-ns*ssize)/(ns-1)):0;
    stamps.forEach((im,i)=>{ const cx=70+ssize/2+i*(ssize+gap), cy=sBottom-ssize/2; g.save(); g.translate(cx,cy);
      if(L.paper>0){ if(L.shadow){ g.shadowColor=`rgba(0,0,0,${L.shadow})`; g.shadowBlur=14; g.shadowOffsetY=3; } g.fillStyle=`rgba(243,237,224,${L.paper})`; g.beginPath(); g.arc(0,0,ssize/2,0,7); g.fill(); g.shadowColor="transparent";
        if(L.ring){ g.strokeStyle=`rgba(243,237,224,${L.ring})`; g.lineWidth=3; g.stroke(); } }
      g.globalAlpha=L.ink; g.globalCompositeOperation=L.blend||"source-over"; g.drawImage(im,-ssize/2+ssize*.05,-ssize/2+ssize*.05,ssize*.9,ssize*.9); g.restore(); }); }
  return cv;
}
async function rlCardBlob(r,photo,H){
  H=H||rlShape(); const W=1080, ov=await rlOverlay(r,W,H), cv=document.createElement("canvas"); cv.width=W; cv.height=H; const g=cv.getContext("2d");
  let bmp; try{ bmp=await createImageBitmap(photo); }catch(e){ bmp=await new Promise((ok,no)=>{ const i=new Image(); i.onload=()=>ok(i); i.onerror=no; i.src=URL.createObjectURL(photo); }); }
  const bw=bmp.width||bmp.naturalWidth, bh=bmp.height||bmp.naturalHeight, sc=Math.max(W/bw,H/bh), w=bw*sc, h=bh*sc; const ps=(rlLoad()[r.key]||{}).pos||{}, px=typeof ps.x==="number"?ps.x:.5, py=typeof ps.y==="number"?ps.y:.38; g.drawImage(bmp,(W-w)*px,(H-h)*py,w,h); g.drawImage(ov,0,0);
  return await new Promise(ok=>cv.toBlob(ok,"image/png"));
}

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
function rlWithSet(list){ if(!rlCur) return; const o=rlLoad(); o[rlCur.key]=Object.assign({},o[rlCur.key],{with:list}); if(!list.length) delete o[rlCur.key].with; rlSave(o); const el=document.getElementById("rlWith"); if(el) el.innerHTML=rlWithHtml(list); }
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
/* an optional video clip per race (IndexedDB key "<race>#v"), kept as picked; "Make video card" records it with the card's text over it, 1080x1920, at most 15 seconds, in real time */
async function rlMakeVideo(){
  if(!rlCur) return; rlSaveNote(); const r=rlCur, vb=await rlGetPhoto(r.key+"#v"), prog=document.getElementById("rlProg"), say=t=>{ if(prog){ prog.hidden=false; prog.textContent=t; } };
  { const nv=(rlLoad()[r.key]||{}).vid, NP=rlNative(); if(nv&&NP) return rlMakeNative(r,nv,NP,say); }
  if(!vb){ toast("Add a video clip first"); return; }
  if(!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream){ say("This phone cannot make a video card yet. The photo card still works."); return; }
  const mime=["video/mp4;codecs=avc1.42E01E,mp4a.40.2","video/mp4","video/webm;codecs=vp9,opus","video/webm;codecs=vp8,opus","video/webm"].find(m=>MediaRecorder.isTypeSupported(m));
  if(!mime){ say("This phone cannot record video here. The photo card still works."); return; }
  say("Getting ready…"); const W=1080, H=1920, ov=await rlOverlay(r,W,H), cv=document.createElement("canvas"); cv.width=W; cv.height=H; const g=cv.getContext("2d");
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
function rlSetLen(n){ LSset(K.rlLen,String(n)); const el=document.getElementById("rlLen"); if(el) el.innerHTML=rlLenHtml(); }

let rlNativeOut=null, rlNativeErr="";
async function rlMakeNative(r,vid,P,say){
  const len=+LSget(K.rlLen,"6")||6, t0=Date.now(); say("Getting ready…");
  let b64; try{ const ov=await rlOverlay(r,1080,1920); b64=await new Promise(ok=>ov.toBlob(b=>{ const fr=new FileReader(); fr.onload=()=>ok(String(fr.result).split(",")[1]); fr.readAsDataURL(b); },"image/png")); }catch(e){ say("Could not draw the card."); return; }
  let h=null; try{ h=await P.addListener("progress",e=>say(`Making your video card… ${Math.round(Math.min(1,e.p||0)*100)}%`)); }catch(e){}
  try{ const res=await P.makeVideoCard({id:vid.id,overlay:b64,seconds:len,width:1080,height:1920}); rlNativeOut=res.path;
    const prog=document.getElementById("rlProg"); if(prog){ prog.hidden=false; prog.innerHTML=rlNativeDemo(res)+`<small>${(res.bytes/1048576).toFixed(1)} MB · MP4 · ${Math.round(res.seconds)} s, made in ${((Date.now()-t0)/1000).toFixed(1)} s.</small>`; const v=prog.querySelector("video"); if(v) v.scrollIntoView({block:"nearest"}); } }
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
  const all=rlEntries(), rows=all.filter(r=>r.real&&r.e.d.slice(0,4)===String(Y)).sort((a,b)=>a.e.d.localeCompare(b.e.d)), logged=all.filter(r=>r.was&&!r.real&&r.e.d.slice(0,4)===String(Y)).length, tracks=[...new Set(rows.map(r=>r.t.id))];
  let gs={rows:[],pts:0,max:0,winners:0}; try{ gs=gameSeason(Y); }catch(e){}
  const stampsAll=[], badgesAll=[]; let days=0;
  try{ const p=ppLoad(), mk=l=>({stamps:l,unlocked:{}}), after=ppStats(mk(p.stamps.filter(x=>x.ev<=Y+"-12-31"))), before=ppStats(mk(p.stamps.filter(x=>x.ev<Y+"-01-01"))), order={z:0,g:1,s:2,b:3,x:4};
    tracks.map(id=>({id,n:(after.visits||{})[id]||1})).sort((a,b)=>b.n-a.n).forEach(o=>{ const t=TRACKS.find(x=>x.id===o.id), tier=ppTier(o.n), d=ppTrackDefs().find(x=>x.track===t&&x.id.endsWith(":"+tier)); if(d) stampsAll.push({d,at:undefined}); });
    PP_GLOBAL.filter(d=>{ try{ return !!d.test(after)&&!d.test(before); }catch(e){ return false; } }).sort((a,b)=>(order[a.tier]??5)-(order[b.tier]??5)).forEach(d=>badgesAll.push({d,at:undefined}));
    days=new Set(p.stamps.filter(s=>String(s.day||"").startsWith(String(Y))).map(s=>s.day)).size; }catch(e){}
  /* the fun facts for the "year in numbers" card */
  const count=(arr)=>{ const m=new Map(); arr.filter(Boolean).forEach(k=>m.set(k,(m.get(k)||0)+1)); let best=null; m.forEach((n,k)=>{ if(!best||n>best.n) best={k,n}; }); return best; };
  const fav=count(rows.map(r=>{ const c=champsAt(r.t,r.e)[0]||CHAMPS.find(x=>!x.optIn&&inChamp(x,r.e)); return c?c.name:null; })), top=count(rows.map(r=>r.t.short)), mon=count(rows.map(r=>new Date(r.e.d+"T12:00:00").toLocaleString("en-US",{month:"long"})));
  return {Y,rows,tracks,gs,walk:typeof walkYear==="function"?walkYear(Y):null,stampsAll,badgesAll,earned:[...stampsAll.slice(0,6),...badgesAll].slice(0,12),facts:{days,logged,fav:fav&&{name:fav.k,n:fav.n},top:top&&{name:top.k,n:top.n},month:mon&&{name:mon.k,n:mon.n}}};
}
async function rlSeasonCardBlob(D,photo,pos,H,overlay){
  try{ await document.fonts.ready; }catch(x){}
  H=H||rlShape(); const W=1080, story=H>1500, cv=document.createElement("canvas"); cv.width=W; cv.height=H; const g=cv.getContext("2d"), P=recapPalette(g), acc="#F6A04D"; g.textBaseline="alphabetic";
  if(!overlay){ g.fillStyle="#15161a"; g.fillRect(0,0,W,H); }
  if(photo&&!overlay){ let bmp; try{ bmp=await createImageBitmap(photo); }catch(e){ bmp=await new Promise((ok,no)=>{ const i=new Image(); i.onload=()=>ok(i); i.onerror=no; i.src=URL.createObjectURL(photo); }); }
    const bw=bmp.width||bmp.naturalWidth, bh=bmp.height||bmp.naturalHeight, sc=Math.max(W/bw,H/bh), w=bw*sc, h=bh*sc, ps=pos||{}, px=typeof ps.x==="number"?ps.x:.5, py=typeof ps.y==="number"?ps.y:.38; g.drawImage(bmp,(W-w)*px,(H-h)*py,w,h); }
  const imgs=D.earned.length?(await rlStampImages(D.earned)).filter(Boolean):[], n=imgs.length, rowsN=n>7?2:1, per=Math.ceil(n/rowsN), ssize=n?Math.min(150,Math.floor((W-140)/per)):0, sBottom=story?H-270:H-36, blockH=n?rowsN*ssize+(rowsN-1)*12:0;
  let gt=story?.34:.2; let gr=g.createLinearGradient(0,0,0,H*.2); gr.addColorStop(0,"rgba(10,10,12,.5)"); gr.addColorStop(1,"rgba(10,10,12,0)"); g.fillStyle=gr; g.fillRect(0,0,W,H*.2);
  gr=g.createLinearGradient(0,H,0,H*gt); gr.addColorStop(0,"rgba(10,10,12,.94)"); gr.addColorStop(.6,"rgba(10,10,12,.82)"); gr.addColorStop(1,"rgba(10,10,12,0)"); g.fillStyle=gr; g.fillRect(0,H*gt,W,H*(1-gt));
  const fit=(t,wd)=>{ t=String(t); if(g.measureText(t).width<=wd) return t; while(g.measureText(t+"…").width>wd&&t.length>4) t=t.slice(0,-1); return t.trim()+"…"; };
  let y=n?sBottom-blockH-34:(story?H-270:H-70);
  g.fillStyle="rgba(255,255,255,.72)"; g.font=`600 26px ${P.fontB}`; g.fillText("TRACKSIDE PASS  ·  TRACKSIDEPASS.COM",70,y); y-=64;
  if(n){ /* the stamps row sits below; its label goes above the footer line */ }
  const rows=D.rows, first=rows[0], last=rows[rows.length-1];
  if(first){ g.fillStyle="rgba(255,255,255,.85)"; g.font=`500 30px ${P.fontB}`; g.fillText(fit(rows.length>1?`First: ${first.e.e}  ·  Last: ${last.e.e}`:first.e.e,W-140),70,y); y-=112; }
  const stats=[[String(rows.length),rows.length===1?"RACE WEEKEND":"RACE WEEKENDS"],[String(D.tracks.length),D.tracks.length===1?"TRACK":"TRACKS"]]; if(D.gs.rows.length) stats.push([String(D.gs.pts),`PICK POINTS (OF ${D.gs.max})`]);
  const colW=(W-140)/stats.length; stats.forEach((st,i)=>{ const x=70+i*colW; g.fillStyle="#fff"; g.font=`800 120px ${P.fontD}`; g.fillText(st[0],x,y); g.fillStyle=acc; g.font=`700 24px ${P.fontB}`; g.fillText(fit(st[1],colW-20),x,y+40); }); y-=170;
  g.fillStyle="#fff"; let fs=150; const title="MY "+D.Y+" SEASON"; g.font=`800 ${fs}px ${P.fontD}`; while(g.measureText(title).width>W-140&&fs>70){ fs-=6; g.font=`800 ${fs}px ${P.fontD}`; } g.fillText(title,70,y); y-=fs+18;
  g.fillStyle=acc; g.font=`700 28px ${P.fontB}`; g.fillText("SEASON RECAP",70,y);
  if(n){ const L=rlStampLook; imgs.forEach((im,i)=>{ const r=Math.floor(i/per), c=i%per, inRow=Math.min(per,n-r*per), gap=inRow>1?Math.min(16,(W-140-inRow*ssize)/(inRow-1)):0, cx=70+ssize/2+c*(ssize+gap), cy=sBottom-blockH+r*(ssize+12)+ssize/2; g.save(); g.translate(cx,cy);
      if(L.paper>0){ if(L.shadow){ g.shadowColor=`rgba(0,0,0,${L.shadow})`; g.shadowBlur=14; g.shadowOffsetY=3; } g.fillStyle=`rgba(243,237,224,${L.paper})`; g.beginPath(); g.arc(0,0,ssize/2,0,7); g.fill(); g.shadowColor="transparent"; if(L.ring){ g.strokeStyle=`rgba(243,237,224,${L.ring})`; g.lineWidth=3; g.stroke(); } }
      g.globalAlpha=L.ink; g.drawImage(im,-ssize/2+ssize*.05,-ssize/2+ssize*.05,ssize*.9,ssize*.9); g.restore(); }); }
  return await new Promise(ok=>cv.toBlob(ok,"image/png"));
}
/* ---- the season STORY (Dec 1 2026): the season card became a set of swipeable cards, all drawn on this phone from the Race Log, Passport and picks: cover (the old card), where I went (a map with a dot at every track), stamps and badges, Pick your podium, the moments (a collage of the photos and the first frames of clips), the year in numbers, and see-you-next-year. Each card's backdrop is one of the person's own photos, blurred and darkened. A card without data (no picks, no stamps, fewer than two photos) is left out. ---- */
const rlFit=(g,t,wd)=>{ t=String(t); if(g.measureText(t).width<=wd) return t; while(g.measureText(t+"…").width>wd&&t.length>3) t=t.slice(0,-1); return t.trim()+"…"; };
const rlPl=(n,one,many)=>n+" "+(n===1?one:many);
async function rlBmp(blob){ try{ return await createImageBitmap(blob); }catch(e){ return await new Promise((ok,no)=>{ const i=new Image(); i.onload=()=>ok(i); i.onerror=no; i.src=URL.createObjectURL(blob); }); } }
const rlDim=b=>[b.width||b.naturalWidth,b.height||b.naturalHeight];
function rlCoverDraw(g,src,x,y,w,h,px,py){ const [bw,bh]=rlDim(src), sc=Math.max(w/bw,h/bh), dw=bw*sc, dh=bh*sc; g.save(); g.beginPath(); g.rect(x,y,w,h); g.clip(); g.drawImage(src,x+(w-dw)*px,y+(h-dh)*py,dw,dh); g.restore(); }
function rlSoft(b){   /* a blur that does not depend on the phone's canvas smoothing (some phones stretch a tiny canvas into visible squares): halve the photo down to a tiny image, then enlarge it ourselves with smooth interpolation in code, so what reaches the card is already soft and only a 4x stretch is left */
  let [w,h]=rlDim(b), src=b;
  while(w>64){ const tw=Math.max(32,Math.round(w/2)), th=Math.max(16,Math.round(h/2)), c=document.createElement("canvas"); c.width=tw; c.height=th; const g=c.getContext("2d"); g.imageSmoothingEnabled=true; g.imageSmoothingQuality="high"; g.drawImage(src,0,0,tw,th); src=c; w=tw; h=th; }
  const sc=document.createElement("canvas"); sc.width=w; sc.height=h; sc.getContext("2d").drawImage(src,0,0,w,h);
  const sd=sc.getContext("2d").getImageData(0,0,w,h).data, ow=288, oh=Math.max(64,Math.round(ow*h/w)), out=document.createElement("canvas"); out.width=ow; out.height=oh;
  const og=out.getContext("2d"), od=og.createImageData(ow,oh), sm=t=>t*t*(3-2*t);
  for(let y=0;y<oh;y++){ const fy=Math.min(h-1,Math.max(0,(y+.5)*h/oh-.5)), y0=Math.floor(fy), y1=Math.min(h-1,y0+1), ty=sm(fy-y0);
    for(let x=0;x<ow;x++){ const fx=Math.min(w-1,Math.max(0,(x+.5)*w/ow-.5)), x0=Math.floor(fx), x1=Math.min(w-1,x0+1), tx=sm(fx-x0), o=(y*ow+x)*4;
      for(let k=0;k<3;k++){ const a=sd[(y0*w+x0)*4+k]*(1-tx)+sd[(y0*w+x1)*4+k]*tx, c2=sd[(y1*w+x0)*4+k]*(1-tx)+sd[(y1*w+x1)*4+k]*tx; od.data[o+k]=a*(1-ty)+c2*ty; } od.data[o+3]=255; } }
  og.putImageData(od,0,0); return out;
}
const rlRR=(g,x,y,w,h,r)=>{ g.beginPath(); g.roundRect(x,y,w,h,r); };
function rlStoryBase(W,H,back,dim,overlay){   /* overlay: no backdrop at all (only a dark veil), for a card that goes over one of the person's video clips in the season video */
  const cv=document.createElement("canvas"); cv.width=W; cv.height=H; const g=cv.getContext("2d"), P=recapPalette(g), story=H>1500; g.textBaseline="alphabetic";
  if(overlay){ g.fillStyle="rgba(10,10,12,.5)"; g.fillRect(0,0,W,H); }
  else { g.fillStyle="#15161a"; g.fillRect(0,0,W,H); }
  if(overlay){}
  else if(back){ g.imageSmoothingEnabled=true; g.imageSmoothingQuality="high"; rlCoverDraw(g,rlSoft(back),0,0,W,H,.5,.4); g.fillStyle=`rgba(10,10,12,${dim})`; g.fillRect(0,0,W,H); }
  else { const gr=g.createLinearGradient(0,0,W,H); gr.addColorStop(0,"#262932"); gr.addColorStop(1,"#101114"); g.fillStyle=gr; g.fillRect(0,0,W,H); }
  const gl=g.createRadialGradient(W*.92,H*.06,10,W*.92,H*.06,W*.75); gl.addColorStop(0,"rgba(246,160,77,.30)"); gl.addColorStop(1,"rgba(246,160,77,0)"); g.fillStyle=gl; g.fillRect(0,0,W,H);
  return {cv,g,P,story,W,H,acc:"#F6A04D",top:story?270:96,bot:story?H-300:H-120};     /* Story size keeps the text out of Instagram's top and bottom 250 px */
}
function rlStoryHead(B,kicker,big){
  const {g,W,P,acc}=B; g.textAlign="left"; g.fillStyle=acc; g.font=`700 28px ${P.fontB}`; g.fillText(kicker,70,B.top);
  let fs=150; g.font=`800 ${fs}px ${P.fontD}`; while(g.measureText(big).width>W-140&&fs>60){ fs-=6; g.font=`800 ${fs}px ${P.fontD}`; }
  g.fillStyle="#fff"; g.fillText(big,70,B.top+fs*.92+16); return B.top+fs+46;
}
function rlStoryFoot(B,i,n){ const {g,W,H,P}=B; g.fillStyle="rgba(255,255,255,.72)"; g.font=`600 26px ${P.fontB}`; const y=B.story?H-270:H-52; g.textAlign="left"; g.fillText("TRACKSIDE PASS  ·  TRACKSIDEPASS.COM",70,y); g.textAlign="right"; g.fillText(i+" / "+n,W-70,y); g.textAlign="left"; }
const rlBlob=cv=>new Promise(ok=>cv.toBlob(ok,"image/png"));
function rlDisc(g,im,cx,cy,size){ const L=rlStampLook; g.save(); g.translate(cx,cy);
  if(L.paper>0){ if(L.shadow){ g.shadowColor=`rgba(0,0,0,${L.shadow})`; g.shadowBlur=14; g.shadowOffsetY=3; } g.fillStyle=`rgba(243,237,224,${L.paper})`; g.beginPath(); g.arc(0,0,size/2,0,7); g.fill(); g.shadowColor="transparent"; if(L.ring){ g.strokeStyle=`rgba(243,237,224,${L.ring})`; g.lineWidth=3; g.stroke(); } }
  g.globalAlpha=L.ink; g.drawImage(im,-size/2+size*.05,-size/2+size*.05,size*.9,size*.9); g.restore(); }

function rlCardTracks(B,D,world){
  const {g,W,P,acc}=B, n=D.tracks.length; let y=rlStoryHead(B,"WHERE I WENT",rlPl(n,"TRACK","TRACKS"));
  const x0=70, mw=W-140, nr=Math.min(B.story?7:4,Math.ceil(n/2)), listH=nr*52+(n>nr*2?52:0)+20, mh=Math.max(280,B.bot-y-listH-20);
  rlRR(g,x0,y,mw,mh,34); g.fillStyle="rgba(8,8,10,.62)"; g.fill();   /* dark glass (Dec 20 2026): the old light panel washed out over a bright clip or photo */
  const pts=D.tracks.map(id=>TRACKS.find(t=>t.id===id)).filter(t=>t&&t.geo).map(t=>({t,lat:(t.geo.n+t.geo.s)/2,lon:(t.geo.e+t.geo.w)/2}));
  if(pts.length){
    const lat0=pts.reduce((a,p)=>a+p.lat,0)/pts.length, k=Math.cos(lat0*Math.PI/180), xs=pts.map(p=>p.lon*k), ys=pts.map(p=>-p.lat);
    const bx0=Math.min(...xs), bx1=Math.max(...xs), by0=Math.min(...ys), by1=Math.max(...ys), cx=(bx0+bx1)/2, cy=(by0+by1)/2, spanX=Math.max((bx1-bx0)*1.4,26*k), spanY=Math.max((by1-by0)*1.4,26), s=Math.min(mw/spanX,mh/spanY);
    const pr=(lon,lat)=>[x0+mw/2+(lon*k-cx)*s, y+mh/2+(-lat-cy)*s];
    g.save(); rlRR(g,x0,y,mw,mh,34); g.clip();
    if(world){ g.fillStyle="rgba(255,255,255,.20)"; world.forEach(ring=>{ g.beginPath(); ring.forEach(([lo,la],i)=>{ const [px,py]=pr(lo,la); if(i) g.lineTo(px,py); else g.moveTo(px,py); }); g.closePath(); g.fill(); }); }
    pts.forEach(p=>{ const [px,py]=pr(p.lon,p.lat); g.fillStyle="rgba(246,160,77,.30)"; g.beginPath(); g.arc(px,py,28,0,7); g.fill(); g.fillStyle=acc; g.strokeStyle="#fff"; g.lineWidth=4; g.beginPath(); g.arc(px,py,12,0,7); g.fill(); g.stroke(); });
    g.restore(); }
  const names=D.tracks.map(id=>(TRACKS.find(t=>t.id===id)||{}).short).filter(Boolean), shown=names.slice(0,nr*2), colW=(W-140)/2;
  g.font=`600 32px ${P.fontB}`; shown.forEach((nm,i)=>{ const cx=70+(i%2)*colW, cy=y+mh+54+Math.floor(i/2)*52; g.fillStyle=acc; g.beginPath(); g.arc(cx+8,cy-11,7,0,7); g.fill(); g.fillStyle="#fff"; g.fillText(rlFit(g,nm,colW-50),cx+30,cy); });
  if(names.length>shown.length){ g.fillStyle="rgba(255,255,255,.7)"; g.font=`600 30px ${P.fontB}`; g.fillText("+ "+(names.length-shown.length)+" more",100,y+mh+54+nr*52); }
}
async function rlCardStamps(B,D){
  const {g,W,P}=B, list=[...D.badgesAll,...D.stampsAll], n=list.length; let y=rlStoryHead(B,"STAMPS & BADGES",n+" EARNED");
  g.fillStyle="rgba(255,255,255,.88)"; g.font=`500 34px ${P.fontB}`; g.fillText(rlPl(D.stampsAll.length,"track stamp","track stamps")+"  ·  "+rlPl(D.badgesAll.length,"badge","badges"),70,y); y+=44;
  const cols=B.story?4:5, gap=16, size=Math.floor((W-140-(cols-1)*gap)/cols), rowsMax=Math.max(1,Math.floor((B.bot-y+gap)/(size+gap))), cap=rowsMax*cols, more=n>cap, shown=list.slice(0,more?cap-1:cap), imgs=await rlStampImages(shown);
  imgs.forEach((im,i)=>{ if(!im) return; rlDisc(g,im,70+size/2+(i%cols)*(size+gap),y+size/2+Math.floor(i/cols)*(size+gap),size); });
  if(more){ const i=shown.length, cx=70+size/2+(i%cols)*(size+gap), cy=y+size/2+Math.floor(i/cols)*(size+gap); g.fillStyle="rgba(255,255,255,.14)"; g.beginPath(); g.arc(cx,cy,size/2,0,7); g.fill(); g.fillStyle="#fff"; g.textAlign="center"; g.font=`800 ${Math.round(size*.3)}px ${P.fontD}`; g.fillText("+"+(n-shown.length),cx,cy+size*.1); g.textAlign="left"; }
}
function rlCardPicks(B,D){
  const {g,W,P,acc}=B, gs=D.gs; let y=rlStoryHead(B,"PICK YOUR PODIUM",gs.pts+(gs.pts===1?" POINT":" POINTS"));
  g.fillStyle="rgba(255,255,255,.88)"; g.font=`500 34px ${P.fontB}`; g.fillText(`out of ${gs.max} possible over ${rlPl(gs.rows.length,"weekend","weekends")}`,70,y); y+=36;
  const best=gs.rows.slice().sort((a,b)=>b.sc.pts-a.sc.pts)[0], stats=[[String(gs.winners),gs.winners===1?"WINNER CALLED":"WINNERS CALLED"],[String(gs.rows.length),"WEEKENDS PLAYED"],[String(best?best.sc.pts:0),"BEST WEEKEND"]], colW=(W-140)/3;
  stats.forEach((st,i)=>{ const x=70+i*colW; g.fillStyle="#fff"; g.font=`800 96px ${P.fontD}`; g.fillText(st[0],x,y+96); g.fillStyle=acc; g.font=`700 22px ${P.fontB}`; g.fillText(rlFit(g,st[1],colW-16),x,y+134); }); y+=190;
  const list=gs.rows.slice().sort((a,b)=>b.sc.pts-a.sc.pts), rowH=96, cap=Math.max(1,Math.floor((B.bot-y)/rowH)); list.slice(0,cap).forEach((r,i)=>{ const yy=y+i*rowH, bw=W-140;
    g.fillStyle="#fff"; g.font=`600 30px ${P.fontB}`; g.textAlign="left"; g.fillText(rlFit(g,r.name,bw-200),70,yy+30); g.textAlign="right"; g.fillStyle=acc; g.font=`700 30px ${P.fontB}`; g.fillText(r.sc.pts+" / "+r.sc.max,W-70,yy+30); g.textAlign="left";
    g.fillStyle="rgba(255,255,255,.14)"; rlRR(g,70,yy+46,bw,20,10); g.fill(); const f=r.sc.max?Math.max(.02,Math.min(1,r.sc.pts/r.sc.max)):0; g.fillStyle=acc; rlRR(g,70,yy+46,Math.max(20,bw*f),20,10); g.fill(); });
}
async function rlCardMoments(B,D,photos,bm){
  const {g,W,P}=B; let y=rlStoryHead(B,"THE MOMENTS","MY RACES"); const R={x:70,y:y,w:W-140,h:B.bot-y};
  const len=photos.length, pick=len<=5?photos.map((_,i)=>i):Array.from({length:5},(_,i)=>Math.round(i*(len-1)/4)), n=pick.length, spec=n===2?[2]:n===3?[2,1]:n===4?[2,2]:[2,3], gap=14, rh=(R.h-(spec.length-1)*gap)/spec.length; let k=0;
  spec.forEach((cnt,ri)=>{ const tw=(R.w-(cnt-1)*gap)/cnt; for(let c=0;c<cnt;c++){ const ph=photos[pick[k++]], b=bm[ph.key], x=R.x+c*(tw+gap), yy=R.y+ri*(rh+gap); if(!b) continue;
    g.save(); rlRR(g,x,yy,tw,rh,26); g.clip(); const ps=ph.pos||{}; rlCoverDraw(g,b,x,yy,tw,rh,typeof ps.x==="number"?ps.x:.5,typeof ps.y==="number"?ps.y:.38);
    const gr=g.createLinearGradient(0,yy+rh*.6,0,yy+rh); gr.addColorStop(0,"rgba(10,10,12,0)"); gr.addColorStop(1,"rgba(10,10,12,.82)"); g.fillStyle=gr; g.fillRect(x,yy+rh*.6,tw,rh*.4);
    g.fillStyle="#fff"; g.font=`700 ${tw<420?22:28}px ${P.fontB}`; g.fillText(rlFit(g,ph.name,tw-34),x+18,yy+rh-20); g.restore(); } });
}
function rlCardNumbers(B,D){
  const {g,W,P,acc}=B, f=D.facts, rows=D.rows, first=rows[0], last=rows[rows.length-1]; let y=rlStoryHead(B,"THE YEAR IN NUMBERS","MY "+D.Y);
  const items=[]; if(f.days) items.push([f.days===1?"DAY AT THE TRACK":"DAYS AT THE TRACK",String(f.days)]);
  if(f.fav) items.push(["MY FAVOURITE SERIES  ·  "+rlPl(f.fav.n,"WEEKEND","WEEKENDS"),f.fav.name]);
  if(f.top&&f.top.n>1) items.push(["MOST VISITED  ·  "+f.top.n+" TIMES",f.top.name]);
  if(f.month) items.push(["BUSIEST MONTH  ·  "+rlPl(f.month.n,"WEEKEND","WEEKENDS"),f.month.name.toUpperCase()]);
  if(first) items.push([rows.length>1?"FIRST RACE OF THE YEAR":"MY RACE",first.e.e]);
  if(last&&last!==first) items.push(["LAST RACE OF THE YEAR",last.e.e]);
  if(f.logged) items.push(["ALSO IN MY RACE LOG",rlPl(f.logged,"RACE","RACES")]);
  const room=B.bot-y, rowH=Math.min(210,room/Math.max(1,items.length)); items.slice(0,Math.max(1,Math.floor(room/130))).forEach((it,i)=>{ const yy=y+i*rowH;
    g.fillStyle=acc; g.font=`700 24px ${P.fontB}`; g.fillText(rlFit(g,it[0],W-140),70,yy+24);
    let fs=88; g.font=`800 ${fs}px ${P.fontD}`; while(g.measureText(it[1]).width>W-140&&fs>40){ fs-=4; g.font=`800 ${fs}px ${P.fontD}`; } g.fillStyle="#fff"; g.fillText(it[1],70,yy+24+fs*.95+10);
    if(i<items.length-1){ g.fillStyle="rgba(255,255,255,.14)"; g.fillRect(70,yy+rowH-22,W-140,2); } });
}
async function rlCardClose(B,D){
  const {g,W,H,P,acc}=B; let y=B.top+(B.story?40:10); g.fillStyle=acc; g.font=`700 28px ${P.fontB}`; g.fillText("THANKS FOR THE RIDE",70,y);
  let fs=290; const next=String(+D.Y+1); g.font=`800 ${fs}px ${P.fontD}`; while((g.measureText("SEE YOU IN").width>W-140||g.measureText(next).width>W-140)&&fs>110){ fs-=10; g.font=`800 ${fs}px ${P.fontD}`; }
  g.fillStyle="#fff"; y+=fs*.9+24; g.fillText("SEE YOU IN",70,y); y+=fs*.95; g.fillText(next,70,y); y+=64;
  let nx=null; try{ nx=anyOrder()[0]; }catch(e){}
  if(nx){ g.fillStyle="rgba(255,255,255,.7)"; g.font=`700 24px ${P.fontB}`; g.fillText("NEXT UP",70,y); y+=50; g.fillStyle="#fff"; g.font=`600 46px ${P.fontB}`; g.fillText(rlFit(g,nx.e.e,W-140),70,y); y+=50; g.fillStyle="rgba(255,255,255,.85)"; g.font=`500 34px ${P.fontB}`; g.fillText(rlFit(g,nx.t.short+" · "+fmtRange(nx.e),W-140),70,y); }
  const icon=await new Promise(ok=>{ const i=new Image(); i.onload=()=>ok(i); i.onerror=()=>ok(null); i.src="icons/icon-192.png"; });
  const by=B.bot-130; if(icon){ g.save(); rlRR(g,70,by,120,120,28); g.clip(); g.drawImage(icon,70,by,120,120); g.restore(); }
  g.fillStyle="#fff"; g.font=`800 52px ${P.fontD}`; g.fillText("Trackside Pass",icon?214:70,by+62); g.fillStyle="rgba(255,255,255,.75)"; g.font=`500 30px ${P.fontB}`; g.fillText("tracksidepass.com",icon?214:70,by+104);
}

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
/* one season card as a PNG. overlay=true draws it without a backdrop (a dark veil only) so it can go over a video clip */
async function rlSeasonCardFor(D,cx,id,i,N,W,H,overlay){
  if(id==="cover") return await rlSeasonCardBlob(D,cx.ph&&cx.ph.blob,cx.ph&&cx.ph.pos,H,overlay);
  const B=rlStoryBase(W,H,id==="close"?cx.coverBmp:cx.back(i),id==="close"?.6:.8,overlay);
  if(id==="tracks") rlCardTracks(B,D,cx.world); else if(id==="stamps") await rlCardStamps(B,D); else if(id==="picks") rlCardPicks(B,D); else if(id==="moments") await rlCardMoments(B,D,cx.photos,cx.bm); else if(id==="numbers") rlCardNumbers(B,D); else if(id==="walk") rlCardWalk(B,D); else await rlCardClose(B,D);
  rlStoryFoot(B,i+1,N); return await rlBlob(B.cv);
}
async function rlSeasonDraw(){
  const S=rlSeason; if(!S) return; const my=++S.seq, H=rlShape(), W=1080, D=S.D, box=()=>document.getElementById("rlStory"), live=()=>S===rlSeason&&my===S.seq;
  S.cards.forEach(c=>URL.revokeObjectURL(c.url)); S.cards=[]; { const a=document.getElementById("rlSeasonAct"); if(a) a.innerHTML=""; const vv=document.getElementById("rlSeasonVid"); if(vv) vv.innerHTML=""; } if(box()) box().innerHTML='<div class="rlNo">Making your cards…</div>'; const dots=document.getElementById("rlDots"); if(dots) dots.innerHTML="";
  let world=null; try{ world=ppArt("world"); for(let i=0;i<10&&!world;i++){ await new Promise(r=>setTimeout(r,250)); world=ppArt("world"); } }catch(e){}
  for(const ph of S.photos){ if(!S.bm[ph.key]) S.bm[ph.key]=await rlBmp(ph.blob).catch(()=>null); } if(!live()) return;
  const ph=S.photos[S.i], back=k=>{ const L=S.photos.filter(p=>S.bm[p.key]); return L.length?S.bm[L[(S.i+1+k)%L.length].key]:null; }, coverBmp=ph&&S.bm[ph.key];
  const plan=[["cover",null]]; plan.push(["tracks",null]); if(D.stampsAll.length||D.badgesAll.length) plan.push(["stamps",null]); if(D.gs.rows.length) plan.push(["picks",null]); if(S.photos.length>1) plan.push(["moments",null]); if(D.walk&&D.walk.m>0) plan.push(["walk",null]); plan.push(["numbers",null],["close",null]);
  const cx={world,ph,back,coverBmp,photos:S.photos,bm:S.bm}; S.cx=cx; S.plan=plan.map(x=>x[0]);
  for(let i=0;i<plan.length;i++){ const id=plan[i][0]; let blob=null;
    try{ blob=await rlSeasonCardFor(D,cx,id,i,plan.length,W,H,false); }catch(e){ blob=null; }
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
    ?`<button class="btn primary" onclick="rlSeasonVideo()">Make season video</button><button class="btn quiet" onclick="rlSeasonShare(1)">Share ${n>1?"cards":"card"} as images</button>`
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
  const t0=Date.now(); say("Getting ready…"); let cards;
  try{ cards=await Promise.all(S.cards.map(c=>new Promise((ok,no)=>{ const fr=new FileReader(); fr.onload=()=>ok(String(fr.result).split(",")[1]); fr.onerror=no; fr.readAsDataURL(c.blob); }))); }catch(e){ say("Could not get the cards ready."); return true; }
  let h=null; try{ h=await P.addListener("progress",e=>say(`Making your season video… ${Math.round(Math.min(1,e.p||0)*100)}%`)); }catch(e){}
  let clips=null;   /* the person's own clips under the cards, when there is enough footage: the cards are drawn again without a backdrop and the phone lays them over the clip */
  try{ const plan=S.cx&&rlSeasonClipPlan(rlSeasonClipList(S.Y),rlSeasonSecs(cards.length));
    if(plan&&plan.length===cards.length){ say("Drawing your cards over your clips…");
      const ids=S.plan||[], ov=[]; for(let i=0;i<ids.length;i++){ const b=await rlSeasonCardFor(S.D,S.cx,ids[i],i,ids.length,1080,1920,true); if(!b) throw new Error("card"); ov.push(b); }
      if(ov.length===cards.length){ cards=await Promise.all(ov.map(b=>new Promise((ok,no)=>{ const fr=new FileReader(); fr.onload=()=>ok(String(fr.result).split(",")[1]); fr.onerror=no; fr.readAsDataURL(b); }))); clips=plan; } }
  }catch(e){ try{ console.warn("clip backdrops skipped:",e); }catch(x){} clips=null; }
  try{ const res=await P.makeSlideshow({cards,seconds:rlSeasonSecs(cards.length),clips:clips||undefined,transition:.6,zoom:.06,width:1080,height:1920}); rlNativeOut=res.path;
    if(box){ box.innerHTML=rlNativeDemo(res)+`<small>${(res.bytes/1048576).toFixed(1)} MB · MP4 · ${Math.round(res.seconds)} s, ${clips?"with your clips' own sound":"no sound: add music in Instagram"}. Made in ${((Date.now()-t0)/1000).toFixed(1)} s.</small>`; const v=box.querySelector("video"); if(v) v.scrollIntoView({block:"nearest"}); }
    return true; }
  catch(e){ try{ console.warn("native season video failed, using the web recorder:",e); }catch(x){} rlNativeErr=String((e&&(e.message||e.errorMessage))||e).slice(0,240); return false; }   /* any failure (no such function in an older app, a phone whose encoder refuses the settings, ...): the web recorder takes over, so there is always a video */
  finally{ try{ if(h&&h.remove) await h.remove(); }catch(e){} }
}
/* the season VIDEO (Dec 1 2026): the Story-size cards one after another, each with a slow zoom, pushed aside by the next, about 3 seconds each, no sound (the person picks music in Instagram). Recorded in real time from a canvas with MediaRecorder, like the web video card (mp4 where the phone can, else webm). Needs the app open for about 25 seconds. */
async function rlSeasonVideo(){
  const S=rlSeason; if(!S||!S.cards.length) return; const box=document.getElementById("rlSeasonVid"), say=t=>{ if(box) box.innerHTML=`<p class="fine rlProg">${t}</p>`; };
  if(rlShape()<=1500){ say("Switch to Story or Reel size first."); return; }
  rlNativeErr=""; { const NP=rlNative(); if(NP&&typeof NP.makeSlideshow==="function"&&await rlSeasonVideoNative(NP,S,say,box)) return; }
  if(!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream){ say("This phone cannot make a video yet. The cards still share as images."); return; }
  const mime=["video/mp4;codecs=avc1.42E01E","video/mp4","video/webm;codecs=vp9","video/webm;codecs=vp8","video/webm"].find(m=>MediaRecorder.isTypeSupported(m));
  if(!mime){ say("This phone cannot record video here. The cards still share as images."); return; }
  say("Getting ready…"); const my=S.seq, W=1080, H=1920; let bm; try{ bm=await Promise.all(S.cards.map(c=>rlBmp(c.blob))); }catch(e){ say("Could not get the cards ready."); return; }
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
