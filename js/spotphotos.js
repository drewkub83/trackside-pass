/* Trackside Pass: photos pinned to viewing spots (Dec 19 2026; design docs/superpowers/specs/2026-12-19-spot-photos-design.md).
   On a viewing spot (its map sheet while the Photo tab is on) "Add a photo" keeps a shrunk copy ON THIS PHONE ONLY, labelled with when it was
   taken (the photo's own EXIF time) and the light then. Nothing is uploaded. Bytes: the Race Log's IndexedDB (rlPutPhoto), key spot|<track>|<spot>|<id>.
   List: K.spotPhotos = { <track>: { <spot key = pid(p)>: [ {id, taken (ms|null), added (ms)} ] } }, newest first. Up to SP_MAX per spot. */
const SP_MAX=12;

/* ---- capture time from the photo's EXIF (DateTimeOriginal, else DateTime). The camera's clock is local where it was taken, so without an
   OffsetTimeOriginal tag the wall time is read in the track's time zone. Anything unreadable gives null ("Time not known"), never a guess. ---- */
function spExifTime(buf,tz){
  try{
    const v=new DataView(buf); if(v.byteLength<4||v.getUint16(0)!==0xFFD8) return null;
    let p=2;
    while(p+4<=v.byteLength){
      if(v.getUint8(p)!==0xFF) return null;
      const m=v.getUint8(p+1), len=v.getUint16(p+2);
      if(m===0xDA||m===0xD9) return null;
      if(m===0xE1&&p+10<=v.byteLength&&v.getUint32(p+4)===0x45786966) return spTiffTime(v,p+10,Math.min(v.byteLength,p+2+len),tz);
      p+=2+len;
    }
  }catch(e){}
  return null;
}
function spTiffTime(v,t0,end,tz){
  if(t0+8>end) return null;
  const le=v.getUint16(t0)===0x4949, u16=o=>v.getUint16(t0+o,le), u32=o=>v.getUint32(t0+o,le);
  const str=(o,n)=>{ let s=""; for(let i=0;i<n&&t0+o+i<end;i++){ const c=v.getUint8(t0+o+i); if(!c) break; s+=String.fromCharCode(c); } return s; };
  const read=ifd=>{ const out={}; if(t0+ifd+2>end) return out; const n=u16(ifd);
    for(let i=0;i<n;i++){ const e=ifd+2+i*12; if(t0+e+12>end) break; const tag=u16(e), cnt=u32(e+4); out[tag]=tag===0x8769?u32(e+8):str(cnt<=4?e+8:u32(e+8),cnt); }
    return out; };
  const i0=read(u32(4)), ex=i0[0x8769]?read(i0[0x8769]):{};
  const dt=ex[0x9003]||i0[0x0132]; if(typeof dt!=="string") return null;
  const m=dt.match(/^(\d{4}):(\d\d):(\d\d)[ T](\d\d):(\d\d):(\d\d)/); if(!m) return null;
  const wall=Date.UTC(+m[1],+m[2]-1,+m[3],+m[4],+m[5],+m[6]); if(!isFinite(wall)||+m[1]<1990) return null;
  const off=typeof ex[0x9011]==="string"&&ex[0x9011].match(/^([+-])(\d\d):(\d\d)/);
  if(off) return wall-(off[1]==="-"?-1:1)*(+off[2]*60+ +off[3])*60000;
  return spWallToMs(wall,tz);
}
/* a wall-clock time (given as if it were UTC) in time zone tz -> the real moment */
function spWallToMs(wall,tz){
  const offAt=ms=>{ const f=new Intl.DateTimeFormat("en-US",{timeZone:tz||"UTC",hourCycle:"h23",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit"}).formatToParts(new Date(ms)), g=k=>+f.find(x=>x.type===k).value;
    return Date.UTC(g("year"),g("month")-1,g("day"),g("hour"),g("minute"),g("second"))-ms; };
  let ms=wall-offAt(wall); ms=wall-offAt(ms); return ms;
}

/* ---- the light at that moment: the Photo tab's thresholds (gold under 6 degrees, dark under -4); morning or evening by the sun's side of the sky ---- */
function spLight(ms,lat,lon){
  const s=sunPos(ms,lat,lon);
  return s.el< -4?"After dark":s.el< -0.8?"Blue hour":s.el<6?(s.az<180?"Morning gold":"Evening gold"):"Daylight";
}

/* ---- storage ---- */
function spLoad(){ try{ return JSON.parse(LSget(K.spotPhotos,"{}"))||{}; }catch(e){ return {}; } }
function spSave(o){ LSset(K.spotPhotos,JSON.stringify(o)); }
function spList(tid,key){ return ((spLoad()[tid]||{})[key])||[]; }
const spPhotoKey=(tid,key,id)=>"spot|"+tid+"|"+key+"|"+id;
function spHas(tid,key){ return spList(tid,key).length>0; }
async function spAdd(tid,key,file){
  if(spList(tid,key).length>=SP_MAX) return null;
  let taken=null; try{ taken=spExifTime(await file.arrayBuffer(),(typeof cur!=="undefined"&&cur&&cur.tz)||"UTC"); }catch(e){}
  const id=Date.now().toString(36)+Math.random().toString(36).slice(2,6);
  await rlPutPhoto(spPhotoKey(tid,key,id),await rlShrink(file));
  const o=spLoad(); o[tid]=o[tid]||{}; o[tid][key]=[{id,taken,added:Date.now()}].concat(o[tid][key]||[]).slice(0,SP_MAX); spSave(o);
  return {id,taken};
}
async function spRemove(tid,key,id){
  await rlDelPhoto(spPhotoKey(tid,key,id));
  const o=spLoad(), l=((o[tid]||{})[key]||[]).filter(x=>x.id!==id);
  if(o[tid]){ if(l.length) o[tid][key]=l; else delete o[tid][key]; if(!Object.keys(o[tid]).length) delete o[tid]; }
  spSave(o);
}
const spBlob=(tid,key,id)=>rlGetPhoto(spPhotoKey(tid,key,id));
/* photos at a track taken during a weekend: track-time days d0..d1 inclusive, newest first; photos with no time are left out */
function spWeekend(tid,d0,d1,tz){
  const day=ms=>new Date(ms).toLocaleDateString("en-CA",{timeZone:tz}), out=[];
  Object.entries(spLoad()[tid]||{}).forEach(([key,l])=>l.forEach(x=>{ if(x.taken==null) return; const d=day(x.taken); if(d>=d0&&d<=d1) out.push({key,id:x.id,taken:x.taken}); }));
  return out.sort((a,b)=>b.taken-a.taken);
}

/* ---- words ---- */
function spWhen(x){
  if(x.taken==null) return "Time not known";
  const d=new Date(x.taken), [lat,lon]=photoGeo();
  return d.toLocaleDateString("en-US",{timeZone:timesPref()==="mine"?undefined:cur.tz,weekday:"short"})+" "+fmtTime(d,cur.tz)+" · "+spLight(x.taken,lat,lon);
}

/* ---- UI: object URLs live until the next redraw of the same place ---- */
const spUrls={};
function spUrlsFor(place){ (spUrls[place]||[]).forEach(u=>URL.revokeObjectURL(u)); spUrls[place]=[]; return u=>{ spUrls[place].push(u); return u; }; }
async function spThumbsHtml(tid,key,place){
  const l=spList(tid,key); if(!l.length) return "";
  const keep=spUrlsFor(place||"row:"+key), imgs=[];
  for(const x of l){ const b=await spBlob(tid,key,x.id); if(b) imgs.push(`<img src="${keep(URL.createObjectURL(b))}" alt="">`); }
  return imgs.join("");
}
let spCurSpot=null;   /* {tid,key,name,i} of the sheet that is open */
const spKeyOf=i=>pid(cur.pois[i]);   /* the ORIGINAL badge's key, so a renamed badge keeps its photos */
/* the "Your photos" block on a viewing spot's map sheet (called from photoSheet) */
async function spSheet(p,i){
  const box=document.getElementById("spPh"); if(!box) return;
  const show=photoOn()&&p&&p.k==="view"&&i<cur.pois.length&&!!cur.geo; box.hidden=!show; if(!show){ spCurSpot=null; return; }
  const key=spKeyOf(i), tid=cur.id, l=spList(tid,key); spCurSpot={tid,key,name:p.n,i};
  const keep=spUrlsFor("sheet"), tiles=[];
  for(const x of l){ const b=await spBlob(tid,key,x.id); if(b) tiles.push(`<button class="spT" onclick="spOpen('${x.id}')" aria-label="${esc(spWhen(x))}"><img src="${keep(URL.createObjectURL(b))}" alt=""></button>`); }
  if(!spCurSpot||spCurSpot.key!==key) return;
  box.innerHTML=`<h5>Your photos</h5><div class="spStrip">${tiles.join("")}${l.length<SP_MAX?`<button class="spAdd" onclick="spPick()"><b>+</b>Add a photo</button>`:""}</div>
    <div class="spMeta">${l.length?esc(spWhen(l[0])):"Pin your shots from this spot. They stay on this phone."}</div>`;
}
function spPick(){ if(!spCurSpot) return; if(spList(spCurSpot.tid,spCurSpot.key).length>=SP_MAX){ toast(`This spot has ${SP_MAX} photos. Remove one to add another.`); return; } const f=document.getElementById("spFile"); if(f){ f.value=""; f.click(); } }
async function spPicked(inp){
  const f=inp.files&&inp.files[0]; if(!f||!spCurSpot) return; const s=spCurSpot;
  let r; try{ r=await spAdd(s.tid,s.key,f); }catch(e){ toast("Could not save that photo (is the phone full?)"); return; }
  if(!r){ toast(`This spot has ${SP_MAX} photos. Remove one to add another.`); return; }
  toast(`Photo pinned to ${s.name}`); spRefresh();
}
function spRefresh(){
  if(spCurSpot&&typeof popPoi!=="undefined"&&popPoi) spSheet(popPoi,spCurSpot.i);
  spMarkMap(); if(document.getElementById("photoBody")) spFillRows();
}
async function spOpen(id){
  const s=spCurSpot; if(!s) return; const x=spList(s.tid,s.key).find(y=>y.id===id); if(!x) return;
  const b=await spBlob(s.tid,s.key,id); if(!b) return; const keep=spUrlsFor("big");
  setInfo(`<div class="spBig"><img src="${keep(URL.createObjectURL(b))}" alt="Your photo"><b>${esc(spWhen(x))}</b><small>${esc(s.name)}</small></div>
    <div class="rcpBtns"><button class="btn quiet" onclick="spDel('${id}')">Remove</button><button class="btn primary" onclick="closeInfo()">Done</button></div>
    <p class="fine">Kept on this phone only.${x.taken==null?" This photo carries no time, so its light is not shown.":""}</p>`);
}
async function spDel(id){ const s=spCurSpot; if(!s) return; if(!confirm("Remove this photo from the spot? It stays in your camera roll.")) return; await spRemove(s.tid,s.key,id); closeInfo(); spRefresh(); }

/* a camera dot on viewing-spot badges that have photos, only while the Photo tab is on */
function spMarkMap(){
  if(typeof cur==="undefined"||!cur) return; const on=typeof photoOn==="function"&&photoOn();
  document.querySelectorAll('.poi[data-k="view"]').forEach(el=>{
    const i=+el.dataset.i, has=on&&i<cur.pois.length&&spHas(cur.id,spKeyOf(i)), sc=el.querySelector(".sc"), dot=el.querySelector(".spDot");
    if(has&&!dot&&sc) sc.insertAdjacentHTML("beforeend",`<g class="spDot" transform="translate(8,-8)"><circle r="5.2" fill="#141414" stroke="#fff" stroke-width="1.4"/><circle r="1.9" fill="none" stroke="#fff" stroke-width="1.1"/></g>`);
    else if(!has&&dot) dot.remove();
  });
}
/* thumbnails on the Photo tab's viewing-spot rows (placeholders written by renderPhoto) */
async function spFillRows(){
  for(const el of document.querySelectorAll("#photoBody .spThumbs[data-i]")){ const key=spKeyOf(+el.dataset.i); el.innerHTML=await spThumbsHtml(cur.id,key,"row:"+key); }
}

/* ---- Race Log: photos pinned at that track during that weekend ---- */
const spFrom={};
async function spFromHtml(r){
  const l=spWeekend(r.t.id,r.e.d,eventEnd(r.e),r.t.tz||"UTC"); if(!l.length) return "";
  const keep=spUrlsFor("race"), tiles=[]; spFrom.r=r; spFrom.l=l;
  for(const [n,x] of l.entries()){ const b=await spBlob(r.t.id,x.key,x.id); if(b) tiles.push(`<button class="spT" onclick="spUseForRace(${n})" aria-label="Use this photo"><img src="${keep(URL.createObjectURL(b))}" alt=""></button>`); }
  return tiles.length?`<div class="spFrom"><h5>From your viewing spots</h5><div class="spStrip">${tiles.join("")}</div><div class="spMeta">Tap one to use it for this race's card.</div></div>`:"";
}
async function spUseForRace(n){
  const r=spFrom.r, x=spFrom.l&&spFrom.l[n]; if(!r||!x) return; const b=await spBlob(r.t.id,x.key,x.id); if(!b) return;
  const key=r.key; await rlPutPhoto(key,b); await rlDelPhoto(key+"#v");
  const o=rlLoad(); if(o[key]){ const v=o[key].vid, P=rlNative(); if(v&&P&&v.id) P.deleteVideo({id:v.id}).catch(()=>{}); delete o[key].vid; delete o[key].pos; rlSave(o); }
  toast("Card photo set"); await rlOpen(key); rlRender();
}
