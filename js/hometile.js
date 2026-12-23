/* Classic's big Home tile: the track on a smooth blend of the series' colours, light around the track and richer towards the edges,
   with the countdown in the largest open space (chosen by the owner, Dec 22 2026). Every colour is worked out from its distance to the
   track, so there are no bands. Drawn once per track, series and light/dark, then kept. */
const TILE_W=347;   /* drawing size; the picture scales with the tile */
/* [deep: outline and number, main, light, edge] per series; a support series uses its parent's */
const TILE_COLORS={
  imsa:["#17352E","#F2B233","#FCE7B0","#E27C44"], f1:["#3B0D1C","#E5382B","#FFD0BF","#F09A3C"], nascar:["#14284B","#EBC021","#FBEDB0","#E58A3A"],
  wec:["#0C1F4A","#3F7FE6","#CFE0FF","#45C4D2"], motogp:["#2E1233","#F2780C","#FFDDB8","#EE5A78"], indycar:["#0B3230","#1FAE70","#C6EFD6","#C9CC4A"],
  gtwce:["#2E1240","#E84A5A","#FFD0CC","#F29A4A"], gtwca:["#1B1D52","#6577E0","#D9DEFF","#C793F2"], gtwcau:["#06302E","#26A898","#C4EDE6","#9CCB5C"],
  gtwcasia:["#220A40","#A45FE6","#EBDAFF","#F08AB8"], x:["#122833","#6A9DB8","#D5E5EC","#6CC0BE"]};
const TILE_PARENT={f2:"f1",f3:"f1",f1academy:"f1",moto2:"motogp",moto3:"motogp",oreilly:"nascar",trucks:"nascar",gtamerica:"gtwca",igtc:"gtwce"};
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
/* where the track sits in the tile, and the largest open circle beside or inside it (for the countdown) */
function tileLayout(t){
  if(t._tile) return t._tile;
  const b=trackBox(t), pad=24, W=TILE_W, H=Math.round(Math.min(340,Math.max(260,W*b[3]/b[2]))), s=Math.min((W-2*pad)/b[2],(H-2*pad)/b[3]), ox=(W-b[2]*s)/2-b[0]*s, oy=(H-b[3]*s)/2-b[1]*s;
  const p=document.createElementNS("http://www.w3.org/2000/svg","path"); p.setAttribute("d",t.path); const len=p.getTotalLength(), P=[];
  for(let i=0;i<450;i++){ const q=p.getPointAtLength(len*i/450); P.push([q.x*s+ox,q.y*s+oy]); }
  let best={r:0};
  for(let y=24;y<H-24;y+=5) for(let x=24;x<W-24;x+=5){ let r=Math.min(x,W-x,y,H-y); for(const q of P){ const d=Math.hypot(q[0]-x,q[1]-y)-7; if(d<r) r=d; if(r<best.r) break; } if(r>best.r) best={r,x,y}; }
  return t._tile={W,H,s,ox,oy,P,...best};
}
const tileArt=new Map();
function tileBlend(t,id,dark){
  const key=t.id+"|"+(TILE_PARENT[id]||id)+"|"+dark; if(tileArt.has(key)) return tileArt.get(key);
  const {W,H,P}=tileLayout(t), [a,b,c,e]=tileColors(id), reach=dark?120:150, R=tileRamp(dark?[[0,mixHex(a,b,.42)],[.45,mixHex(a,b,.16)],[1,a]]:[[0,c],[.1,c],[.52,b],[1,e]]);
  const G=4, gw=Math.ceil(W/G)+2, gh=Math.ceil(H/G)+2; let f=new Float32Array(gw*gh);
  for(let j=0;j<gh;j++) for(let i=0;i<gw;i++){ let m=1e9; for(const q of P){ const x=q[0]-i*G, y=q[1]-j*G, d=x*x+y*y; if(d<m) m=d; } f[j*gw+i]=Math.sqrt(m); }
  for(let n=0;n<9;n++) for(const [dx,dy] of [[1,0],[0,1]]){ const o=new Float32Array(f.length);
    for(let j=0;j<gh;j++) for(let i=0;i<gw;i++){ let q=0; for(let k=-2;k<=2;k++) q+=f[Math.min(gh-1,Math.max(0,j+k*dy))*gw+Math.min(gw-1,Math.max(0,i+k*dx))]; o[j*gw+i]=q/5; } f=o; }
  const cv=document.createElement("canvas"); cv.width=W; cv.height=H; const g=cv.getContext("2d"), im=g.createImageData(W,H), d=im.data; let p=0;
  for(let y=0;y<H;y++) for(let x=0;x<W;x++){ const i=x>>2, j=y>>2, u=x/G-i, v=y/G-j, o=j*gw+i, z=((f[o]*(1-u)+f[o+1]*u)*(1-v)+(f[o+gw]*(1-u)+f[o+gw+1]*u)*v)/reach;
    const q=R[Math.min(1024,Math.round(z*1024))], n=Math.random()-.5;   /* half a step of noise hides banding on 8-bit screens */
    d[p++]=q[0]+n; d[p++]=q[1]+n; d[p++]=q[2]+n; d[p++]=255; }
  g.putImageData(im,0,0); const url=cv.toDataURL(); tileArt.set(key,url); return url;
}
/* the picture: big is the number ("" for none), small the words under it */
function homeTileArt(t,id,big,small){
  const dark=isDark(), {W,H,s,ox,oy,r,x,y}=tileLayout(t), [a,b]=tileColors(id), line=dark?b:a, ink=dark?"#FFFFFF":a, str=String(big), fs=Math.min(r*(str.length>2?1.02:1.32),150), ls=Math.max(13,Math.min(17,fs*.2)), base=y+fs*.26;
  return `<svg class="art" data-dark="${dark}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(str?str+" "+small:t.short)}"><image width="${W}" height="${H}" preserveAspectRatio="none" href="${tileBlend(t,id,dark)}"/><path d="${t.path}" transform="translate(${ox.toFixed(2)} ${oy.toFixed(2)}) scale(${s.toFixed(5)})" fill="none" stroke="${line}" stroke-width="${(6/s).toFixed(2)}" stroke-linejoin="round" stroke-linecap="round"/>${str?`<text x="${x}" y="${base.toFixed(1)}" text-anchor="middle" class="artNum" font-size="${fs.toFixed(1)}" fill="${ink}">${str}</text><text x="${x}" y="${(base+ls+4).toFixed(1)}" text-anchor="middle" class="artLab" font-size="${ls.toFixed(1)}" fill="${ink}">${esc(small)}</text>`:""}</svg>`;
}
