/* Classic's look: "Daylight" by day, "Under the lights" at night (chosen by the owner, Dec 23 2026). Home and the hub (litSvg), and the other pages (litPage).
   The series' colours fill the top of the page and melt into it. Day: light around the track, richer further out, dark outline.
   Night: a dark page, the series' deep colour lit up, and an outline that glows (no dots or bulbs). On Home the countdown sits in the
   largest open space. Colour and glow are worked out from the distance to the track, so there are no bands and nothing is blurred live.
   Drawn once per track, series, place and light/dark, then kept. */
const LIT_W=375, LIT_UP=80;   /* drawing width; the picture scales with the page. LIT_UP: extra colour above it, for the status bar */
/* [deep: outline and number, main, light, edge] per series; a support series uses its parent's.
   One matched set (chosen by the owner, Dec 23 2026): one hue per series spread round the colour wheel, close in strength, and the edge is
   the neighbouring hue, never an unrelated one. A new series takes a free hue between two of these. */
const TILE_COLORS={
  imsa:["#17352E","#EFB740","#FBE7C4","#EF9045"], f1:["#3B0D1C","#E96A5D","#FFDED7","#F3813F"], nascar:["#14284B","#E6CE57","#F2EBC5","#ECA842"],
  wec:["#0C1F4A","#589FE0","#D0EDFF","#0098BF"], motogp:["#2E1233","#F38F4E","#FFE1CC","#E2715C"], indycar:["#0B3230","#58B47F","#D0F4DC","#78A352"],
  gtwce:["#2E1240","#E37895","#FFDCE6","#C66BA6"], gtwca:["#1B1D52","#8489DA","#E2E7FF","#6090D8"], gtwcau:["#06302E","#52B8B2","#C4F5F1","#51A383"],
  gtwcasia:["#220A40","#AD7ECE","#F4E1FF","#857ACE"], x:["#122833","#7DA6B6","#D9EEF6","#69979B"]};
const TILE_PARENT={f2:"f1",f3:"f1",f1academy:"f1",moto2:"motogp",moto3:"motogp",oreilly:"nascar",trucks:"nascar",gtamerica:"gtwca",indynxt:"indycar",usfpro2000:"indycar",usf2000:"indycar",usfjuniors:"indycar",igtc:"gtwce"};
const tileColors=id=>TILE_COLORS[TILE_PARENT[id]||id]||TILE_COLORS.x;
const hexRgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
/* OKLab: mixing in it keeps the middle of a blend clean */
function toLab(h){ const [r,g,b]=hexRgb(h).map(v=>{ v/=255; return v<=.04045?v/12.92:((v+.055)/1.055)**2.4; });
  const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b), m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b), s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
  return [.2104542553*l+.793617785*m-.0040720468*s,1.9779984951*l-2.428592205*m+.4505937099*s,.0259040371*l+.7827717662*m-.808675766*s]; }
function fromLab([L,a,b]){ const l=(L+.3963377774*a+.2158037573*b)**3, m=(L-.1055613458*a-.0638541728*b)**3, s=(L-.0894841775*a-1.291485548*b)**3, f=v=>255*(v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055);
  return [f(4.0767416621*l-3.3077115913*m+.2309699292*s),f(-1.2684380046*l+2.6097574011*m-.3413193965*s),f(-.0041960863*l-.7034186147*m+1.707614701*s)]; }
const mixHex=(p,q,u)=>{ const A=hexRgb(p),B=hexRgb(q); return "#"+A.map((v,i)=>Math.round(v+(B[i]-v)*u).toString(16).padStart(2,"0")).join(""); };
/* 1025 colours from near to far, averaged so no colour stop shows as a ridge */
function tileRamp(stops){
  const S=stops.map(([p,h])=>[p,toLab(h)]); let A=[];
  for(let i=0;i<=1024;i++){ const x=i/1024; let j=0; while(j<S.length-2&&x>S[j+1][0]) j++; const u=Math.min(1,Math.max(0,(x-S[j][0])/(S[j+1][0]-S[j][0]))); A.push(S[j][1].map((v,k)=>v+(S[j+1][1][k]-v)*u)); }
  for(let n=0;n<3;n++) A=A.map((_,i)=>{ const q=[0,0,0]; for(let k=-110;k<=110;k+=5){ const e=A[Math.min(1024,Math.max(0,i+k))]; q[0]+=e[0]; q[1]+=e[1]; q[2]+=e[2]; } return q.map(v=>v/45); });
  return A.map(fromLab);
}
/* the colours of the page, as CSS variables on the screen */
function litVars(id,dark=isDark()){
  const [a,b,c]=tileColors(id), paper=dark?"#0A100E":mixHex(c,"#FFFFFF",.62);
  return dark?{"--paper":paper,"--card":"rgba(255,255,255,.075)","--glass":"rgba(48,58,54,.62)","--ink":"#FFFFFF","--ink-2":"#A9B4AF","--line":"rgba(255,255,255,.10)","--accent":mixHex(b,"#FFFFFF",.3),"--ha":b,"--hi":"#0C0C0D","--lit":litDeep(a),"--rim":"rgba(255,255,255,.09)","--glow-a":"60%","--me":`color-mix(in srgb,${litDeep(a)} 75%,transparent)`,"--nav":"#1E2B27"}
    :{"--paper":paper,"--card":"rgba(255,255,255,.72)","--glass":"rgba(255,255,255,.70)","--ink":a,"--ink-2":mixHex(a,paper,.25),"--line":"rgba(20,30,28,.10)","--accent":mixHex(a,b,.12),"--ha":a,"--hi":"#FFFFFF","--lit":"transparent","--rim":"transparent","--glow-a":"0%","--me":mixHex(c,"#FFFFFF",.1),"--nav":a};
}
/* the series' deep colour, brightened until it reads as light on a dark page */
function litDeep(a){ const q=hexRgb(a), m=Math.min(...q)*.6, k=112/(Math.max(...q)-m); return "#"+q.map(v=>Math.round((v-m)*k).toString(16).padStart(2,"0")).join(""); }
/* where the track sits, and on Home the largest open circle beside or inside it (for the countdown). place: "home" or "hub" */
function litLayout(t,place){
  const memo=t._lit||(t._lit={}); if(memo[place]) return memo[place];
  const home=place==="home", b=trackBox(t), X=home?26:236, Y=home?84:90, W=home?323:122, most=home?318:148, s=Math.min(W/b[2],most/b[3]), h=home?Math.max(236,b[3]*s):b[3]*s, ox=X+(W-b[2]*s)/2-b[0]*s, oy=Y+(h-b[3]*s)/2-b[1]*s;
  const p=document.createElementNS("http://www.w3.org/2000/svg","path"); p.setAttribute("d",t.path); const len=p.getTotalLength(), P=[];
  for(let i=0;i<450;i++){ const q=p.getPointAtLength(len*i/450); P.push([q.x*s+ox,q.y*s+oy,len*s/450]); }
  const best={r:0,x:0,y:0};
  if(home) for(let y=Y+6;y<Y+h-6;y+=5) for(let x=X;x<X+W;x+=5){ let r=Math.min(x-12,LIT_W-12-x,y-Y+10,Y+h-y+10); for(const q of P){ const d=Math.hypot(q[0]-x,q[1]-y)-9; if(d<r) r=d; if(r<best.r) break; } if(r>best.r) Object.assign(best,{r,x,y}); }
  return memo[place]={s,ox,oy,P,bottom:Y+h,...best};
}
const litArt=new Map();
function litPicture(t,id,place,glow,bare){
  const home=place==="home", {P,bottom}=litLayout(t,place);
  return litPaint(t.id+"|"+place,id,P,home?{reach:190,from:bottom-72,to:bottom+158,glow:glow?1:0,bare}:{reach:210,from:200,to:380,glow:glow?.6:0,bare});
}
/* the colour around the points P ([x, y, distance to the next]), melting into the page between from and to. glow: size of the light around them at night, 0 for none. bare: only that light, on nothing (a wide screen has one background behind both pages, js/wide.js) */
function litPaint(name,id,P,{reach:day,from,to,glow,bare=false}){
  const dark=isDark(), key=[name,TILE_PARENT[id]||id,glow,dark,bare].join("|"); if(bare&&!(dark&&glow)) return {url:"",H:Math.round(to),id:""}; if(litArt.has(key)) return litArt.get(key);
  const [a,b,c,e]=tileColors(id), paper=litVars(id)["--paper"], pg=hexRgb(paper), deep=litDeep(a);
  const R=tileRamp(dark?[[0,deep],[.4,mixHex(deep,paper,.5)],[1,paper]]:[[0,mixHex(c,"#FFFFFF",.25)],[.1,c],[.5,mixHex(b,c,.12)],[1,e]]), reach=dark?170:day;
  const H=Math.round(to), G=5, gw=Math.ceil(LIT_W/G)+3, gh=Math.ceil((H+LIT_UP)/G)+3;
  let f=new Float32Array(gw*gh);
  for(let j=0;j<gh;j++) for(let i=0;i<gw;i++){ let m=1e9; for(let k=0;k<P.length;k+=2){ const x=P[k][0]-i*G, y=P[k][1]+LIT_UP-j*G, d=x*x+y*y; if(d<m) m=d; } f[j*gw+i]=Math.sqrt(m); }
  for(let n=0;n<8;n++) for(const [dx,dy] of [[1,0],[0,1]]){ const o=new Float32Array(f.length);
    for(let j=0;j<gh;j++) for(let i=0;i<gw;i++){ let q=0; for(let k=-2;k<=2;k++) q+=f[Math.min(gh-1,Math.max(0,j+k*dy))*gw+Math.min(gw-1,Math.max(0,i+k*dx))]; o[j*gw+i]=q/5; } f=o; }
  const w=Math.ceil(LIT_W/2), h=Math.ceil((H+LIT_UP)/2), halo=new Float32Array(w*h);   /* half size: it is all soft colour */
  if(dark&&glow){ const z=glow;   /* the light from the outline: a line blurred three ways, added up point by point */
    for(const [sd,width,strength,skip] of [[30*z,22*z,.4,8],[12*z,10*z,.55,3],[4*z,6*z,.7,1]]){ const amt=strength*width*skip/(2*Math.PI*sd*sd), rad=Math.ceil(sd*1.5);
      for(let k=0;k<P.length;k+=skip){ const cx=P[k][0]/2, cy=(P[k][1]+LIT_UP)/2, am=amt*P[k][2];
        for(let y=Math.max(0,Math.floor(cy-rad));y<=Math.min(h-1,cy+rad);y++) for(let x=Math.max(0,Math.floor(cx-rad));x<=Math.min(w-1,cx+rad);x++) halo[y*w+x]+=am*Math.exp(-((x-cx)**2+(y-cy)**2)*2/(sd*sd)); } } }
  const cv=document.createElement("canvas"); cv.width=w; cv.height=h; const g=cv.getContext("2d"), im=g.createImageData(w,h), d=im.data, B=hexRgb(b); let p=0;
  for(let y=0;y<h;y++){ let m=Math.min(1,Math.max(0,(y*2-LIT_UP-from)/(to-from-4))); m=m*m*(3-2*m);
    for(let x=0;x<w;x++){ const gx=x*2/G, gy=y*2/G, i=gx|0, j=gy|0, u=gx-i, v=gy-j, o=j*gw+i, near=((f[o]*(1-u)+f[o+1]*u)*(1-v)+(f[o+gw]*(1-u)+f[o+gw+1]*u)*v)/reach;
      const q=R[Math.min(1024,Math.round(near*1024))], l=Math.min(1,halo[y*w+x])*(1-m), n=Math.random()-.5;   /* half a step of noise hides banding on 8-bit screens */
      if(bare){ d[p++]=B[0]; d[p++]=B[1]; d[p++]=B[2]; d[p++]=l*255+n; continue; }
      for(let k=0;k<3;k++){ const v0=q[k]+(pg[k]-q[k])*m; d[p++]=v0+l*B[k]*(1-v0/255)+n; } d[p++]=255; } }
  g.putImageData(im,0,0); const out={url:cv.toDataURL(),H,id:"lp"+litArt.size}; litArt.set(key,out); return out;
}
/* the painted colour, and its last sliver drawn out to the right of it: only seen on an iPhone Duo, whose clock takes a strip of the right side (css: --sar) */
const litImage=({url,H,id})=>{ if(!url) return ""; const h=H+LIT_UP; return `<image id="${id}" y="${-LIT_UP}" width="${LIT_W}" height="${h}" preserveAspectRatio="none" href="${url}"/><svg x="${LIT_W-1}" y="${-LIT_UP}" width="100" height="${h}" viewBox="${LIT_W-2} ${-LIT_UP} 1 ${h}" preserveAspectRatio="none"><use href="#${id}"/></svg>`; };
/* the picture behind the top of the page. place "home": big is the number ("" for none), small the words under it. place "hub": line is false when a card covers the spot */
function litSvg(t,id,place,line,big="",small=""){
  const dark=isDark(), home=place==="home", {s,ox,oy,r,x,y}=litLayout(t,place), pic=litPicture(t,id,place,line,isWide()), {H}=pic, [a,b]=tileColors(id), ink=dark?"#FFFFFF":a, str=String(big), fs=Math.min(r*(str.length>2?1.02:1.32),150), ls=Math.max(13,Math.min(17,fs*.2)), base=y+fs*.26;
  return `<svg class="litArt" data-dark="${litMode()}" viewBox="0 ${-LIT_UP} ${LIT_W} ${H+LIT_UP}" ${str?`role="img" aria-label="${esc(str+" "+small)}"`:'aria-hidden="true"'}>${litImage(pic)}${line?`<path d="${t.path}" transform="translate(${ox.toFixed(2)} ${oy.toFixed(2)}) scale(${s.toFixed(5)})" fill="none" stroke="${dark?mixHex(b,"#FFFFFF",.3):a}" stroke-width="${((dark?4.5:6)*(home?1:.7)/s).toFixed(2)}" stroke-linejoin="round" stroke-linecap="round"/>`:""}${str?`<text x="${x}" y="${base.toFixed(1)}" text-anchor="middle" class="artNum" font-size="${fs.toFixed(1)}" fill="${ink}">${str}</text><text x="${x}" y="${(base+ls+4).toFixed(1)}" text-anchor="middle" class="artLab" font-size="${ls.toFixed(1)}" fill="${ink}">${esc(small)}</text>`:""}</svg>`;
}
const LIT_KEYS=["--paper","--card","--glass","--ink","--ink-2","--line","--accent","--ha","--hi","--lit","--rim","--glow-a","--me","--nav"];
/* which picture a page needs: day or night, and on a wide screen one without its own background */
const litMode=el=>String(isDark())+(isWide()&&(!el||el.closest(".app>.screen"))?"w":"");
/* put a screen (and its tab bar) in the series' colours; id null takes them off again. The home bar follows the page it is on (syncHomeTabs) */
function litScreen(el,bar,id){
  el.classList.toggle("lit",id!==null); if(id===null) delete el.dataset.lit; else el.dataset.lit=id; if(id!==null&&litMode(el).endsWith("w")){ wideTint(); return; } const v=id===null?{}:litVars(id);
  LIT_KEYS.forEach(k=>v[k]?el.style.setProperty(k,v[k]):el.style.removeProperty(k));
  if(bar&&(bar.id!=="homeTabs"||el.classList.contains("on"))) litBar(bar,el);
}
function litBar(bar,el){ const v=el.style.getPropertyValue("--nav"); v?bar.style.setProperty("--nav",v):bar.style.removeProperty("--nav"); }
/* the series whose weekend leads Home: it colours the pages that belong to no single race */
function litBase(){ const c=heroPick(); return c?(weekendSeries(c.t,c.e)[0]||{}).id||"":""; }
/* the series that leads a track's next weekend (or its last one) */
function trackSeries(t){ const f=focusAt(t), e=f&&f.first||t.events[t.events.length-1]; return e?(weekendSeries(t,e)[0]||{}).id||"":""; }
/* the calendar id ("imsa") for a guide or standings id ("weathertech"); "" when the app has no calendar for it */
const champOf=sid=>(CHAMPS.find(c=>c.id===sid||c.guide===sid)||{}).id||"";
/* a sheet or pop-up in the series' colours: one pool of colour at the top that melts into the page (approved by the owner, Dec 23 2026). Classic only.
   Without an id it takes the series of the track that is open, or of Home. */
function litSheet(el,id){
  const on=isClassic(), dark=isDark(), v={}; el.classList.toggle("litS",on);
  if(on){ id=id||(inDetail()&&cur?trackSeries(cur):litBase()); Object.assign(v,litVars(id,dark)); const [a,b]=tileColors(id), p=v["--paper"], lit=mixHex(p,dark?litDeep(a):b,.62);
    v["--pool"]=`radial-gradient(130% 300px at 82% -30px,${Array.from({length:17},(_,i)=>{ const u=i/16; return `${mixHex(lit,p,u*u*(3-2*u))} ${(u*100).toFixed(1)}%`; }).join(",")})`;
    v["--draw"]=dark?v["--accent"]:a; v["--halo"]=dark?b:"transparent"; }
  LIT_KEYS.concat("--pool","--draw","--halo").forEach(k=>v[k]?el.style.setProperty(k,v[k]):el.style.removeProperty(k));
}
/* a track drawn into a box; and any path as points */
function litFit(t,x,y,w,h){ const b=trackBox(t), s=Math.min(w/b[2],h/b[3]); return {d:t.path,s,ox:x+(w-b[2]*s)/2-b[0]*s,oy:y+(h-b[3]*s)/2-b[1]*s}; }
function litPoints({d,s=1,ox=0,oy=0}){ const p=document.createElementNS("http://www.w3.org/2000/svg","path"); p.setAttribute("d",d); const len=p.getTotalLength(), n=Math.max(24,Math.round(len*s/3)); return Array.from({length:n},(_,i)=>{ const q=p.getPointAtLength(len*i/n); return [q.x*s+ox,q.y*s+oy,len*s/n]; }); }
/* the colour behind the top of a page (Series, Podium, Leaderboard, Account, Events, Passport), with lines and words drawn on it.
   lines: drawn, and the colour follows them; without any it follows `field`. back: svg drawn under the lines. text: svg text, coloured by the page. Only Classic; every other style takes it off */
function litPage(el,bar,id,{lines=[],field="M40 30L230 60",from=60,to=330,glow=.8,w=4.5,text="",back=""}={}){
  const old=el.querySelector(":scope>.litArt"); if(!isClassic()){ litScreen(el,bar,null); if(old) old.remove(); return; }
  litScreen(el,bar,id); const dark=isDark(), shape=[from,to,lines.length?lines.map(l=>[l.d,l.ox,l.oy]):field].join("|"), key=[id,litMode(el),w,shape,back,text].join("|"); if(old&&old.dataset.key===key) return;
  const pic=litPaint(shape,id,(lines.length?lines:[{d:field}]).flatMap(litPoints),{reach:220,from,to,glow:lines.length?glow:0,bare:litMode(el).endsWith("w")}), {H}=pic, [a,b]=tileColors(id);
  if(old) old.remove();
  el.insertAdjacentHTML("afterbegin",`<svg class="litArt" data-dark="${litMode(el)}" viewBox="0 ${-LIT_UP} ${LIT_W} ${H+LIT_UP}" aria-hidden="true">${litImage(pic)}${back}${lines.map(({d,s=1,ox=0,oy=0})=>`<path d="${d}" transform="translate(${ox} ${oy}) scale(${s})" fill="none" stroke="${dark?mixHex(b,"#FFFFFF",.3):a}" stroke-width="${(w*(dark?.8:1)/s).toFixed(2)}" stroke-linejoin="round" stroke-linecap="round"/>`).join("")}<g fill="${dark?"#FFFFFF":a}" class="artTx">${text}</g></svg>`);
  el.firstElementChild.dataset.key=key;
}
/* room above the first words of a page, so they start at y (of 375 wide) whatever the screen's width. 68: the header, 28: the page's side margins */
const litTop=(y,used=68)=>`padding-top:max(0px,calc((100% + 28px)*${(y/LIT_W).toFixed(4)} - ${used}px))`;
/* a small track outline in its own series' colour; at night it glows */
function litMini(t,id){
  const b=tileColors(id)[1], l=litFit(t,4,4,76,76), dark=isDark();
  return `<svg class="litMini" viewBox="0 0 84 84" aria-hidden="true"${dark?` style="filter:drop-shadow(0 0 3px ${b}) drop-shadow(0 0 7px ${b}99)"`:""}><path d="${l.d}" transform="translate(${l.ox.toFixed(2)} ${l.oy.toFixed(2)}) scale(${l.s.toFixed(5)})" fill="none" stroke="${dark?mixHex(b,"#FFFFFF",.3):"currentColor"}" stroke-width="${((dark?2.4:2.8)/l.s).toFixed(2)}" stroke-linejoin="round"/></svg>`;
}
/* the header is clear over the colour, and glass again once you scroll */
document.addEventListener("scroll",e=>{ const page=e.target===document, on=(page?scrollY:e.target.scrollTop)>6; (page?[...document.querySelectorAll(".lit:not(#hubView)")]:[e.target]).forEach(el=>{ if(el.classList.contains("lit")) el.classList.toggle("scrolled",on); }); },{passive:true,capture:true});
