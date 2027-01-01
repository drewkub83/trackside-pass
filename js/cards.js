/* Every share card, drawn on a canvas in Classic's look (approved by the owner, Dec 23 2026): the weekend recap (cardRecap), a race you were at with your
   photo or over your clip (cardRace), and the season set (cardSeason). Colours, outlines and glow come from js/hometile.js, stamps from js/passport.js, results from js/recaps.js.
   Everything is laid out 375 units wide, like the app, and drawn 1080 px wide: 468.75 units high for a feed post, 666.7 for a Story, whose words stay out of Instagram's top and bottom 250 px. */
const CARD_K=1080/375, CARD_F="Outfit, 'Helvetica Neue', Arial, sans-serif", cardImg=src=>new Promise(ok=>{ const i=new Image(); i.onload=()=>ok(i); i.onerror=()=>ok(null); i.src=src; });
/* one card. The colour follows the drawn lines (or field) and melts into the page between from and to. over: goes on top of a video clip, so only a veil and always the night look. bare: the photo comes next, no colour */
async function cardBase(id,H,{lines=[],field="M40 60L330 120",from=170,to=0,glow=.8,w=4.2,bare=false,over=false}={}){
  try{ await Promise.all([400,500,600].map(x=>document.fonts.load(`${x} 20px Outfit`))); }catch(e){}
  const dark=over||isDark(), h=H/CARD_K, cv=document.createElement("canvas"); cv.width=1080; cv.height=H; const g=cv.getContext("2d"); g.scale(CARD_K,CARD_K); g.textBaseline="alphabetic"; g.lineJoin=g.lineCap="round"; g.imageSmoothingQuality="high";
  const v=litVars(id,dark), [a,b]=tileColors(id), C={cv,g,h,id,v,b,dark,over,ink:v["--ink"],ink2:over?"rgba(255,255,255,.8)":v["--ink-2"],line:dark?mixHex(b,"#FFFFFF",.3):a,story:H>1500};
  if(over){ if(!bare){ g.globalAlpha=.6; g.fillStyle=cardDeep(id); g.fillRect(0,0,375,h); g.globalAlpha=1; } }
  else { g.fillStyle=v["--paper"]; g.fillRect(0,0,375,h); if(!bare){ to=to||h*.92; const {url,H:ph}=litPaint(["card",h|0,from|0,to|0,field,lines.map(l=>[l.d.length,l.ox|0,l.oy|0])].join("|"),id,(lines.length?lines:[{d:field}]).flatMap(litPoints),{reach:240,from,to,glow:lines.length?glow:0}), im=await cardImg(url); if(im) g.drawImage(im,0,-LIT_UP,LIT_W,ph+LIT_UP); } }
  lines.forEach(l=>cardLine(C,l,w)); return C;
}
function cardLine({g,line,b,dark,over},l,w){ g.save(); if(dark&&(w<3||over)){ g.shadowColor=b; g.shadowBlur=22; } g.translate(l.ox,l.oy); g.scale(l.s,l.s); g.strokeStyle=line; g.lineWidth=w*(dark?.8:1)/l.s; g.stroke(new Path2D(l.d)); g.restore(); }
function cardMini(C,t,id,x,y,s){ const b=tileColors(id)[1]; cardLine({...C,b,line:C.dark?mixHex(b,"#FFFFFF",.3):C.ink},litFit(t,x,y,s,s),1.9); }
const cardFont=(g,w,size)=>{ g.font=`${w} ${size}px ${CARD_F}`; g.letterSpacing=(size>26?-size*.028:0)+"px"; };
/* one line of words: shrinks down to min, then is cut */
function cardTx({g,ink},t,x,y,size,{w=400,c=ink,max=335,al="left",min=size}={}){
  t=String(t); cardFont(g,w,size); while(size>min&&g.measureText(t).width>max){ size-=.5; cardFont(g,w,size); }
  if(g.measureText(t).width>max){ while(g.measureText(t+"…").width>max&&t.length>3) t=t.slice(0,-1); t=t.trim()+"…"; }
  g.textAlign=al; g.fillStyle=c; g.fillText(t,x,y); const wd=g.measureText(t).width; g.textAlign="left"; g.letterSpacing="0px"; return wd;
}
function cardWrap(g,t,size,w,max,n=99){ cardFont(g,w,size); const out=[]; let l=""; String(t).split(/\s+/).forEach(x=>{ const y=l?l+" "+x:x; if(l&&g.measureText(y).width>max){ out.push(l); l=x; } else l=y; }); out.push(l);
  if(out.length>n){ out.length=n; let z=out[n-1]; while(g.measureText(z+"…").width>max) z=z.slice(0,-1); out[n-1]=z.trim()+"…"; } g.letterSpacing="0px"; return out; }
/* a big headline: as large as fits on two lines */
function cardHead(g,t,size,min){ const ok=s=>{ const l=cardWrap(g,t,s,600,335); cardFont(g,600,s); return l.length<3&&l.every(x=>g.measureText(x).width<=340); }; while(size>min&&!ok(size)) size--; return {s:size,L:cardWrap(g,t,size,600,335,2)}; }
function cardBox({g,v,dark},y,h){ g.fillStyle=v["--card"]; g.beginPath(); g.roundRect(12,y,351,h,20); g.fill(); if(dark){ g.strokeStyle="rgba(255,255,255,.09)"; g.lineWidth=.6; g.stroke(); } }
const cardRule=({g,v},y)=>{ g.fillStyle=v["--line"]; g.fillRect(26,y,323,.7); };
async function cardFoot(C,right="tracksidepass.com",c=C.ink){ const g=C.g, y=C.story?C.h-104:C.h-19, im=await cardImg("icons/icon-192.png"); if(im){ g.save(); g.beginPath(); g.roundRect(20,y-15,21,21,5); g.clip(); g.drawImage(im,20,y-15,21,21); g.restore(); } cardTx(C,"Trackside Pass",im?48:20,y,13.5,{w:600,c}); cardTx(C,right,355,y,12.5,{c,al:"right",max:200}); }
/* words along a circle, over the top or under the bottom */
function cardArc(g,t,cx,cy,r,size,top,c){ g.save(); g.translate(cx,cy); g.font=`600 ${size}px ${CARD_F}`; g.fillStyle=c; g.textAlign="center"; const W=[...t].map(x=>g.measureText(x).width+size*.03), all=W.reduce((a,b)=>a+b,0); let q=-all/2; [...t].forEach((x,i)=>{ const m=(q+W[i]/2)/r; g.save(); g.rotate(top?m:-m); g.fillText(x,0,top?-r:r); g.restore(); q+=W[i]; }); g.restore(); }
/* his badge drawings on their discs, as pictures (null for a track stamp: cardSeal draws that itself). Without their words: a picture has no Outfit. The big drawings load on first use, so wait until they stop changing */
async function cardBadges(list){
  const mk=()=>list.map(({d})=>{ if(d.track) return ""; const b=document.createElement("div"); b.innerHTML=sealSvg(d); const el=b.querySelector("svg"); if(!el) return ""; if(el.classList.contains("seal")) [...el.children].forEach(x=>{ if(x.tagName==="text") x.remove(); }); el.setAttribute("xmlns","http://www.w3.org/2000/svg"); el.setAttribute("width","420"); el.setAttribute("height","420"); return new XMLSerializer().serializeToString(el); });
  let now=mk(); if(list.some(x=>!x.d.track)) for(let i=0;i<10;i++){ const sig=now.map(x=>x.length).join(); await new Promise(r=>setTimeout(r,400)); now=mk(); if(i&&now.map(x=>x.length).join()===sig) break; }
  return await Promise.all(now.map(s=>s?cardImg("data:image/svg+xml;charset=utf-8,"+encodeURIComponent(s)):null));
}
/* a passport stamp, s wide. im: from cardBadges. sid: the series that colours a track stamp */
async function cardSeal(C,d,im,cx,cy,s,{top,bottom="",sid,shadow}={}){
  const g=C.g, k=s/100, t=d.track, pal=tileColors(t?(sid===undefined?sealSeries(t):sid):sealFam(d)), night=!!t&&isDark(), ink=night?"#FFFFFF":pal[0], line=night?mixHex(pal[1],"#FFFFFF",.3):pal[0];
  if(shadow){ g.save(); g.shadowColor="rgba(0,0,0,.35)"; g.shadowBlur=36; g.fillStyle=pal[2]; g.beginPath(); g.arc(cx,cy,s*.485,0,7); g.fill(); g.restore(); }
  if(!t){ if(!im) return; g.drawImage(im,cx-s/2,cy-s/2,s,s); if(s>=70) cardArc(g,top||d.name,cx,cy,38*k,6.9*k,true,ink); return; }
  const l=litFit(t,25,22,50,46), disc=await cardImg(sealDisc(t,sid===undefined?sealSeries(t):sid,l)); g.save(); g.translate(cx-s/2,cy-s/2); g.scale(k,k); g.save(); g.beginPath(); g.arc(50,50,49,0,7); g.clip(); if(disc) g.drawImage(disc,0,0,100,100); g.restore();
  g.strokeStyle=line; for(let i=0;i<+d.id.split(":")[2];i++){ g.lineWidth=.6; g.beginPath(); g.arc(50,50,47.7-i*1.35,0,7); g.stroke(); } g.translate(l.ox,l.oy); g.scale(l.s,l.s); g.lineWidth=(night?1.6:1.9)/l.s; g.stroke(new Path2D(l.d)); g.restore();
  if(top) cardArc(g,top,cx,cy,38*k,8*k,true,ink); if(bottom) cardArc(g,bottom,cx,cy,42*k,7.2*k,false,ink);
}
const cardDeep=id=>mixHex(tileColors(id)[0],"#07090B",.45);
/* the race's deep colour rising from the bottom of a photo, and a little at the top; eased, so no edge shows */
function cardVeil({g,h},from,deep){ const rgb=hexRgb(deep), run=(y0,y1,up,most)=>{ const q=g.createLinearGradient(0,y0,0,y1); for(let i=0;i<=20;i++){ const u=up?i/20:1-i/20; q.addColorStop(i/20,`rgba(${rgb},${(u*u*(3-2*u)*most).toFixed(3)})`); } g.fillStyle=q; g.fillRect(0,y0,375,y1-y0); }, solid=Math.round((from+(h-from)*.62)*CARD_K)/CARD_K;   /* on a whole pixel, or a hairline shows where the two meet */ run(0,110,false,.28); run(from,solid,true,.93); g.fillStyle=`rgba(${rgb},.93)`; g.fillRect(0,solid,375,h-solid); }
const cardPhoto=(C,b,pos,x=0,y=0,w=375,h=C.h)=>rlCoverDraw(C.g,b,x,y,w,h,typeof (pos||{}).x==="number"?pos.x:.5,typeof (pos||{}).y==="number"?pos.y:.38);
const cardDates=e=>{ const a=new Date(e.d+"T12:00:00"), b=new Date(eventEnd(e)+"T12:00:00"), m=x=>x.toLocaleDateString("en-US",{month:"long"}); return +a===+b?`${m(a)} ${a.getDate()}`:`${m(a)} ${a.getDate()} to ${m(a)===m(b)?"":m(b)+" "}${b.getDate()}`; };
const cardSid=(t,e)=>(weekendSeries(t,e)[0]||{}).id||"";
const cardPts=games=>[games.reduce((n,x)=>n+x.sc.pts,0),games.reduce((n,x)=>n+x.sc.max,0)];

/* ---- the weekend recap: the lead race's winner under its track, the other winners, your picks ---- */
async function cardRecap(sun){
  const by=new Map(); recapItems(sun,null).forEach(it=>{ const k=it.t.id+"|"+it.r.s; by.set(k,by.has(k)?{...it,r:rcMain([by.get(k).r,it.r])}:it); }); const all=[...by.values()], m=all[0]; if(!m) return null;
  const T=rcRows(m.r.groups[0]), games=all.flatMap(it=>recapGames(it.t,it.e,it.r.s)), [pts,max]=cardPts(games), rows=[], name=it=>it.c?it.c.name:watchSeriesName({s:it.r.s})||it.r.event;
  if(all.length>1) all.slice(1,4).forEach(it=>rows.push({t:it.t,id:rcSid(it.r.s),b:rcWho(rcRows(it.r.groups[0])[0]),s:name(it)+(it.t===m.t?"":`, ${it.t.short}`)}));
  else{ const word={hit:"right place",near:"on the podium",miss:"not on the podium"}, L=games.flatMap(({g:gm,sc})=>gm.classes.flatMap(c=>(picksOf(gm)[c.h]||[]).map((n,i)=>{ const car=c.cars.find(r=>String(r[0])===String(n)); return {h:c.h,i,got:(sc.per[c.h+"#"]||[])[i]||0,m:word[(sc.per[c.h]||[])[i]]||"",b:car?rcWho({names:String(entryWho(car,gm.s).driver||"").split(/\s*\/\s*/).filter(Boolean)})||"#"+n:"#"+n}; }))), cls=[...new Set(L.map(x=>x.h))];
    (cls.length<2?L:cls.map(h=>L.filter(x=>x.h===h).sort((a,b)=>b.got-a.got)[0]).slice(0,3)).forEach(x=>{ const s=cls.length<2?x.m:`${x.h}, ${x.m}`; rows.push({no:cls.length<2?x.i+1:"",b:x.b,s:s[0]?s[0].toUpperCase()+s.slice(1):"",r:x.got?"+"+x.got:"0"}); }); }
  if(games.length) rows.push({b:"My picks",s:all.length>1?"This weekend":"",r:`${pts} of ${max}`,sum:1});
  const probe=document.createElement("canvas").getContext("2d"), H=1350, foot=H/CARD_K-46, rh=42, boxY=foot-rows.length*rh, hd=cardHead(probe,rcWho(T[0]),38,26), textY=boxY-(hd.L.length*hd.s*.98+58), was=recapWas(m.t,m.e).stamped, id=rcSid(m.r.s), high=Math.min(textY-40,210);
  const C=await cardBase(id,H,{lines:[litFit(m.t,was?28:46,26+(textY-40-high)/2,was?235:283,high)],from:textY-50,to:foot-rows.length*rh*.5}); let y=textY;
  hd.L.forEach(l=>{ y+=hd.s*.98; cardTx(C,l,20,y,hd.s,{w:600,max:345}); }); const won=`${T[0].names.length>1?"Winners":"Winner"}, ${m.e.e}`, full=`${won}, ${cardDates(m.e)}`; cardFont(C.g,500,12); cardTx(C,C.g.measureText(full).width>335?won:full,20,y+24,15.5,{w:500,min:12});   /* a long race name goes without its dates */
  let then=rcThen(T.slice(0,3)); cardFont(C.g,400,11.5); if(C.g.measureText(then).width>330) then=rcThen(T.slice(0,2)); if(then) cardTx(C,then[0].toUpperCase()+then.slice(1),20,y+42,13,{c:C.ink2,min:11});
  if(rows.length) cardBox(C,boxY,rows.length*rh); rows.forEach((r,i)=>{ const top=boxY+i*rh, mid=top+rh/2; if(i) cardRule(C,top); if(r.t) cardMini(C,r.t,r.id,26,mid-13,26); else if(r.no) cardTx(C,r.no,30,mid+5,14,{w:600}); const x=r.t||r.no?66:28;
    cardTx(C,r.b,x,r.s?mid-1:mid+5,14.5,{w:600,max:(r.r?285:340)-x,min:12}); if(r.s) cardTx(C,r.s,x,mid+13.5,11.5,{c:C.ink2,max:(r.r?285:340)-x}); if(r.r) cardTx(C,r.r,347,mid+5,r.sum?17:15,{w:600,al:"right"}); });
  if(was){ const d=rlEarned({t:m.t,e:m.e,real:true}).find(x=>x.d.track); if(d) await cardSeal(C,d.d,null,313,70,96,{top:"I was there",bottom:m.e.d.slice(0,4),sid:id}); }
  await cardFoot(C,all.length>4?`${all.length-4} more in the app`:undefined); return C.cv;
}

/* ---- a race of yours. photo: a bitmap, or null for the see-through picture that goes over a video clip ---- */
async function cardRace(r,photo,H){
  const {t,e}=r, id=cardSid(t,e), log=rlLoad()[r.key]||{}, C=await cardBase(id,H,{bare:true,over:!photo}), g=C.g, W="#FFFFFF", soft="rgba(255,255,255,.84)"; if(photo) cardPhoto(C,photo,log.pos);
  const it=recapItems(sunOf(eventEnd(e)),null).find(i=>i.t.id===t.id&&i.e===e), games=it?recapGames(t,e,it.r.s):[], [pts,max]=cardPts(games), earned=rlEarned(r), mine=earned.find(x=>x.d.track), badges=earned.filter(x=>!x.d.track).slice(0,8), pics=await cardBadges(badges);
  const hd=cardHead(g,e.e,46,28), pals=(log.with||[]).map(x=>x.n), L=[[`${t.short}, ${cardDates(e)}${pals.length&&pals.length<3?`, with ${rcAnd(pals)}`:""}`,16,500,W,23]]; if(pals.length>2) L.push([`With ${rcAnd(pals)}`,14.5,500,W,20]);
  if(it) L.push([`Won by ${rcWho(rcRows(it.r.groups[0])[0])}`,14,400,soft,20]); if(games.length) L.push([`My picks: ${pts} of ${max} points`,14,400,soft,19]); if(log.note) cardWrap(g,"“"+log.note+"”",14.5,400,335,2).forEach((l,i)=>L.push([l,14.5,400,W,i?19:27]));
  const foot=C.story?C.h-134:C.h-42, n=badges.length, bs=n?Math.min(58,(335-(n-1)*7)/n):0, top=foot-(n?bs+12:4)-hd.L.length*hd.s-L.reduce((a,l)=>a+l[4],0); cardVeil(C,top-95,cardDeep(id));
  let y=top; hd.L.forEach(l=>{ y+=hd.s; cardTx(C,l,20,y-hd.s*.12,hd.s,{w:600,c:W,max:345}); }); L.forEach(([s,z,w,c,up])=>{ y+=up; cardTx(C,s,20,y,z,{w,c,min:12}); });
  for(let i=0;i<n;i++) await cardSeal(C,badges[i].d,pics[i],20+bs/2+i*(bs+7),foot-bs/2+2,bs);
  if(mine) await cardSeal(C,mine.d,null,307,C.story?150:74,112,{top:"I was there",bottom:new Date(mine.at||e.d+"T12:00:00").toLocaleDateString("en-US",{month:"long",day:"numeric",year:"numeric"}),sid:id,shadow:true});
  await cardFoot(C,undefined,W); return C.cv;
}

/* ---- the season set. Each card takes the colours of another series you saw that year. cx: {ph: the cover photo, photos, bm: their bitmaps}. over: for a video clip underneath ---- */
async function cardSeason(D,cx,kind,i,N,H,over){
  const S=H>1500, h=H/CARD_K, T=S?100:30, B=S?h-140:h-46, sids=[...new Set(D.rows.map(r=>cardSid(r.t,r.e)))], id=sids[i%sids.length]||"", tr=k=>TRACKS.find(t=>t.id===k), W="#FFFFFF";
  const base=(o={},k=id)=>cardBase(k,H,{...o,over}), title=(C,t,sub)=>{ cardTx(C,t,20,T+36,42,{w:600,max:328,min:26}); if(sub) cardTx(C,sub,20,T+60,15.5,{min:12}); return T+(sub?76:52); };
  let C;
  if(kind==="cover"){
    const photo=!over&&cx.ph&&cx.bm[cx.ph.key], bare=!!photo||over, best=D.tracks.slice(0,3).map(tr), n=Math.min(6,D.badgesAll.length), s=52, y=B-(n?s+16:6)-66;
    C=await base(bare?{bare:true}:{lines:best.map((t,k)=>{ const [x,q,w,hh]=RC_FIT[best.length][k], z=(y-110-T)/190; return litFit(t,x,T+(q-70)*z,w,hh*z); }),from:h*.45,to:h*.95}); if(photo) cardPhoto(C,photo,cx.ph.pos); if(bare) cardVeil(C,B-240,cardDeep(id)); const c=bare?W:C.ink, c2=bare?"rgba(255,255,255,.85)":C.ink2;
    cardTx(C,`My ${D.Y}`,18,y-20,76,{w:600,c,max:345,min:50}); let x=20; [[D.trips,D.trips===1?"race weekend":"race weekends"],[D.tracks.length,D.tracks.length===1?"track":"tracks"]].concat(D.gs.rows.length?[[D.gs.pts,D.gs.pts===1?"podium point":"podium points"]]:[]).forEach(([a,b])=>{ x+=Math.max(cardTx(C,a,x,y+32,34,{w:600,c}),cardTx(C,b,x,y+50,13,{c:c2}))+26; });
    const L=D.badgesAll.slice(0,n), P=await cardBadges(L); for(let k=0;k<n;k++) await cardSeal(C,L[k].d,P[k],20+s/2+k*(s+4.6),B-s/2+2,s); await cardFoot(C,`${i+1} of ${N}`,c); return C.cv;
  }
  if(kind==="tracks"){   /* every track, drawn; the last row stands in the middle */
    const all=D.tracks.map(k=>({t:tr(k),n:new Set(D.rows.filter(r=>r.t.id===k).map(r=>ppTrip(r.t,r.e.d))).size})), cap=S?16:12, show=all.slice(0,cap), n=show.length, more=all.length-n, cols=n===1?1:n<5?2:n<10?3:4, rn=Math.ceil(n/cols), last=n%cols||cols, y0=T+80, cw=335/cols, ch=Math.min((B-y0)/rn,cw*1.12), sz=Math.min(cw*.72,ch-26), y1=y0+(B-y0-ch*rn)/2, px=k=>20+(k%cols)*cw+(k>=n-last?(cols-last)*cw/2:0), py=k=>y1+Math.floor(k/cols)*ch;
    C=await base({lines:show.map((o,k)=>litFit(o.t,px(k)+(cw-sz)/2,py(k),sz,sz)),from:h*.5,to:h*1.25,glow:.45,w:n<5?3.6:2.9}); title(C,"Where I went",rlPl(all.length,"track","tracks")+` in ${D.Y}`+(more>0?`, ${more} not shown here`:"")); show.forEach((o,k)=>cardTx(C,o.t.short+(o.n>1?`, ${o.n===2?"twice":o.n+" times"}`:""),px(k)+cw/2,py(k)+sz+17,12.5,{w:500,al:"center",max:cw-4,min:9.5}));
  }
  else if(kind==="stamps"){
    const list=[...D.badgesAll,...D.stampsAll], n=list.length, y0=T+82, cols=n<7?Math.min(3,n):4, sz=Math.min(150,(335-(cols-1)*10)/cols), cap=Math.max(1,Math.floor((B-y0+10)/(sz+10)))*cols, more=n>cap, show=list.slice(0,more?cap-1:cap), rn=Math.ceil((show.length+more)/cols), y1=y0+Math.max(0,(B-y0-rn*(sz+10)+10)/2), x0=(375-cols*sz-(cols-1)*10)/2, at=k=>[x0+sz/2+(k%cols)*(sz+10),y1+sz/2+Math.floor(k/cols)*(sz+10)], P=await cardBadges(show), nb=D.badgesAll.length, ns=D.stampsAll.length;
    C=await base({field:"M300 20L360 120",from:60,to:h*.95}); title(C,"What I earned",[nb&&rlPl(nb,"badge","badges"),ns&&rlPl(ns,"track stamp","track stamps")].filter(Boolean).join(" and ")); for(let k=0;k<show.length;k++) await cardSeal(C,show[k].d,P[k],...at(k),sz,{top:show[k].d.track&&show[k].d.track.short});
    if(more){ const [x,y]=at(show.length); C.g.fillStyle=C.v["--card"]; C.g.beginPath(); C.g.arc(x,y,sz*.49,0,7); C.g.fill(); cardTx(C,"+"+(n-show.length),x,y+8,24,{w:600,al:"center"}); }
  }
  else if(kind==="picks"){   /* the three best weekends stand on the podium */
    const gs=D.gs, best=gs.rows.slice().sort((a,b)=>b.sc.pts-a.sc.pts).slice(0,3), end=B-4, s=S?84:62; C=await base({field:"M60 200L320 260",from:h*.45,to:h*1.05}); title(C,rlPl(gs.pts,"point","points"),`Pick your podium, ${rlPl(gs.rows.length,"weekend","weekends")}, ${rlPl(gs.winners,"winner","winners")} called`);
    best.forEach((r,k)=>{ const x=[131,20,242][k], sh=(S?[170,130,100]:[120,92,70])[k], top=end-sh, g=C.g, q=g.createLinearGradient(0,top,0,end), t=tr(r.g.t); q.addColorStop(0,`rgba(255,255,255,${C.dark?.17:.88})`); q.addColorStop(1,`rgba(255,255,255,${C.dark?.04:.35})`); g.fillStyle=q; g.beginPath(); g.roundRect(x,top,113,sh,[16,16,4,4]); g.fill();
      cardTx(C,r.sc.pts,x+56,top+38,30,{w:600,al:"center"}); cardTx(C,`of ${r.sc.max}`,x+56,top+55,12,{al:"center",c:C.ink2}); if(t){ cardLine(C,litFit(t,x+56-s/2,top-s-32,s,s),2.8); cardTx(C,t.short,x+56,top-12,13,{w:600,al:"center",max:102,min:9}); } });
  }
  else if(kind==="moments"){
    C=await base({field:"M40 20L330 40",from:50,to:h*.7}); const g=C.g, y0=title(C,"The moments"), P=cx.photos.filter(p=>cx.bm[p.key]), len=P.length, pick=len<6?P:Array.from({length:5},(_,k)=>P[Math.round(k*(len-1)/4)]), spec={1:[1],2:[1,1],3:[1,2],4:[2,2],5:[2,3]}[pick.length]||[], rh=(B-y0-(spec.length-1)*8)/spec.length; let k=0;
    spec.forEach((c,ri)=>{ const w=(351-(c-1)*8)/c; for(let q=0;q<c;q++){ const p=pick[k++], r=D.rows.find(x=>x.key===p.key), x=12+q*(w+8), y=y0+ri*(rh+8), rgb=hexRgb(cardDeep(r?cardSid(r.t,r.e):id)), gr=g.createLinearGradient(0,y+rh*.5,0,y+rh); g.save(); g.beginPath(); g.roundRect(x,y,w,rh,18); g.clip(); cardPhoto(C,cx.bm[p.key],p.pos,x,y,w,rh); for(let j=0;j<=10;j++){ const u=j/10; gr.addColorStop(u,`rgba(${rgb},${(u*u*(3-2*u)*.85).toFixed(3)})`); } g.fillStyle=gr; g.fillRect(x,y+rh*.5,w,rh*.5); cardTx(C,r?r.t.short:p.name,x+12,y+rh-12,c>2?12.5:15,{w:600,c:W,max:w-22,min:10}); g.restore(); } });
  }
  else if(kind==="walk"){   /* the distance, and the track it was that many laps of */
    const y=D.walk, n=y.laps.length, low=B-8-Math.max(0,n-1)*22, t=n?y.lapT[0]:null; C=await base(t?{lines:[litFit(t,50,T+92,275,low-T-126)],from:h*.55,to:h*1.2}:{}); title(C,walkDist(y.m),`on foot at race tracks, ${rlPl(y.s.toLocaleString(),"step","steps")}${y.f?` and ${rlPl(y.f,"floor","floors")}`:""}`); y.laps.forEach((l,k)=>cardTx(C,(k?"or ":"Like ")+l,187.5,low+k*22,k?14.5:17,{w:k?400:600,al:"center",min:11}));
  }
  else if(kind==="numbers"){
    const f=D.facts, a=D.rows[0], z=D.rows[D.rows.length-1], L=[f.days&&["At the track",rlPl(f.days,"day","days")],f.fav&&["Saw most",f.fav.name],f.top&&f.top.n>1&&["Went back to",f.top.name],f.month&&["Busiest month",f.month.name],a&&[a===z?"My race":"First race",a.e.e],a!==z&&["Last race",z.e.e],f.logged&&["Also in my Race Log",rlPl(f.logged,"race","races")]].filter(Boolean);
    C=await base({field:"M40 20L330 40",from:50,to:h*.8}); const y0=title(C,"The year in numbers"), rh=Math.min(64,(B-y0)/L.length); cardBox(C,y0,rh*L.length); L.forEach(([k,v],j)=>{ const m=y0+j*rh+rh/2; if(j) cardRule(C,y0+j*rh); cardTx(C,k,28,m+5,13.5,{c:C.ink2}); cardTx(C,v,347,m+6,18,{w:600,al:"right",max:185,min:12}); });
  }
  else { const nx=anyOrder()[0]; C=await base(nx?{lines:[litFit(nx.t,40,T+76,295,B-T-160)],from:h*.5,to:h*1.1}:{},nx?cardSid(nx.t,nx.e):id); title(C,`See you in ${+D.Y+1}`); if(nx){ cardTx(C,nx.e.e,20,B-32,24,{w:600,min:15}); cardTx(C,`${nx.t.short}, ${cardDates(nx.e)}`,20,B-10,15.5); } }
  await cardFoot(C,`${i+1} of ${N}`); return C.cv;
}
