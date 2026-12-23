/* Classic's map: the land in the series' pale colour, lit by the sun and the weather at the track (chosen by the owner, Dec 2026).
   Low sun warms the side it stands on and gives buildings long shadows, clouds turn the map grey, and after sunset the track glows.
   Works without signal: the sun is worked out on the phone (sunPos in photo.js), the weather is the last saved forecast. */
const ML_W=.72, ML_WN=.62;   /* track line, day and night, as a share of the drawn width */
const ML_AFTER=.33, ML_WARM=.5, ML_COOL=.26;   /* strongest tint of the afterglow, the low sun and the far side: street names stay at 4.5:1 (tools/test_map_light.mjs) */
const mlEase=x=>{ x=Math.min(1,Math.max(0,x)); return x*x*(3-2*x); };
/* {el, az, dull 0-1, wet 0-1} at the open track. Day or Night chosen in Settings: a plain noon or night. The Photo tab's slider brings its own light. */
function mlSky(ms=Date.now()){
  const p=themePref(), fixed=p!=="auto"||(typeof lightState!=="undefined"&&lightState);
  if(fixed||!cur.geo) return {el:isDark()?-30:60,az:180,dull:0,wet:0};
  const s=sunPos(ms,(cur.geo.n+cur.geo.s)/2,(cur.geo.w+cur.geo.e)/2), code=mlCode(ms), k=code===null?"clear":wxInfo(code)[1];
  return {el:s.el,az:s.az,dull:k==="clear"?0:k==="pc"?.3:1,wet:["clear","pc","cloud","fog"].includes(k)?0:1};
}
/* the weather code for now: the live reading while it is fresh, then the saved forecast for this hour, else none */
function mlCode(ms){
  const d=wx&&wx.data; if(!d||!d.current) return null; if(ms-wx.at<36e5) return d.current.weather_code;
  const h=d.hourly, now=new Date(ms).toLocaleString("sv-SE",{timeZone:cur.tz||undefined}).slice(0,13), i=h&&h.time?h.time.findIndex(t=>t.replace("T"," ").slice(0,13)===now):-1;
  return i<0?null:h.weather_code[i];
}
/* every colour of the map for one light */
function mlColors(id,{el,dull,wet}){
  const dark=el<-.833, [a,b,c]=tileColors(id), v=litVars(id,dark), paper=v["--paper"], low=dark?0:(1-mlEase((el-3)/22))*(1-dull*.92), dusk=dark?1-mlEase((-el-1)/8):0, deep=litDeep(a);
  const grey=h=>{ const [r,g,l]=hexRgb(h), y=Math.round(.3*r+.59*g+.11*l); return "#"+[y-2,y+1,y+4].map(x=>Math.max(0,Math.min(255,x)).toString(16).padStart(2,"0")).join(""); };
  const T=h=>mixHex(mixHex(mixHex(h,grey(h),dull*.72),"#6F7F8C",dull*.13+wet*.13),"#F6B27C",low*.16);
  const N=(h,to,u)=>mixHex(h,to,dusk*u), night=N(paper,"#1B2447",.55), land=T(mixHex(c,"#FFFFFF",.62)), rim=T(mixHex(c,"#FFFFFF",.08));
  return {dark,low,dusk,a,b,deep,
    ground:dark?[[0,mixHex(deep,night,.25)],[.45,mixHex(deep,night,.55)],[1,night]]:[[0,land],[.35,land],[1,rim]],
    vars:dark?{...v,"--ink-2":"#D5DDD9","--glass":"rgba(28,38,34,.92)","--glass-strong":"rgba(28,38,34,.95)","--glass-edge":v["--rim"],"--grass":night,"--grass-2":"rgba(255,255,255,.05)","--wood":"rgba(120,190,150,.09)","--water":N(mixHex("#1B4356",paper,.25),"#3B4C86",.45),"--sand":"rgba(240,220,170,.10)","--lot":"rgba(255,255,255,.055)","--bldg":N("#2C3733","#3A4160",.6),"--bldg-2":N("#46534E","#59628A",.6),"--road":N("#36413D","#4A5274",.6),"--road-2":N("#1B2421","#20284A",.6),"--field":"transparent","--dirt":"#4A4B3C","--ltk":"#3C4640","--ltk-e":"#2C3530","--stand":mixHex(deep,"#FFFFFF",.35),"--track":mixHex(b,"#FFFFFF",.3),"--track-edge":"transparent","--pit":mixHex(b,paper,.35),"--asphalt-2":"#8B9A94"}
      :{...v,"--ink-2":mixHex(a,land,.08),"--glass":"rgba(255,255,255,.94)","--glass-strong":"rgba(255,255,255,.96)","--glass-edge":"transparent","--grass":rim,"--grass-2":T(mixHex("#B4CFA4",c,.08)),"--wood":T(mixHex("#A3C296",c,.08)),"--water":T("#A6CBDA"),"--sand":T("#EFE3C6"),"--lot":T(mixHex(c,"#FFFFFF",.72)),"--bldg":T(mixHex(c,a,.17)),"--bldg-2":T(mixHex(c,a,.3)),"--road":T("#FFFFFF"),"--road-2":T(mixHex(c,a,.16)),"--field":"transparent","--dirt":T(mixHex(c,a,.2)),"--ltk":T(mixHex(c,a,.12)),"--ltk-e":T(mixHex(c,a,.2)),"--stand":T(mixHex(b,a,.3)),"--track":a,"--track-edge":"rgba(255,255,255,.6)","--pit":mixHex(a,c,.45),"--asphalt-2":mixHex(a,c,.5)}};
}
/* the glow round the track as one picture: a live blur would be redrawn on every frame of a drag */
function mlGlow(t,color){
  if(t._glow&&t._glow.color===color) return t._glow;
  const w=t.tw||7, m=w*14, b=trackBox(t), W=b[2]+2*m, H=b[3]+2*m, k=1000/Math.max(W,H), cv=document.createElement("canvas"); cv.width=Math.ceil(W*k); cv.height=Math.ceil(H*k);
  const g=cv.getContext("2d"), p=new Path2D(t.path), off=4000; g.lineJoin="round"; g.strokeStyle=g.shadowColor=color; g.shadowOffsetX=off;   /* only the shadow lands on the canvas */
  for(const [line,sd,al] of [[4,3.2,.42],[1.6,1,.6]]){ g.globalAlpha=al; g.shadowBlur=2*sd*w*k; g.lineWidth=line*w; g.setTransform(k,0,0,k,(m-b[0])*k-off,(m-b[1])*k); g.stroke(p); }
  return t._glow={color,url:cv.toDataURL(),x:b[0]-m,y:b[1]-m,w:W,h:H};
}
function mapLight(){
  const s=document.getElementById("mapSvg"), P=document.getElementById("pMap"); if(!s||!cur) return;
  let st=document.getElementById("mlVars"); P.classList.toggle("ml",isClassic()); if(!isClassic()){ if(st) st.textContent=""; return; }
  const t=cur, f=focusAt(t), e=f&&f.first||t.events[t.events.length-1], id=e?(weekendSeries(t,e)[0]||{}).id||"":"", sky=mlSky(), low=sky.el<26&&sky.el>-12;
  const key=[t.id,id,sky.dull,sky.wet,low?Math.round(sky.el*2):sky.el>0?"day":"night",low?Math.round(sky.az/3):""].join("|"); if(s.dataset.ml===key) return; s.dataset.ml=key;
  const C=mlColors(id,sky), {dark,a,b}=C; if(!st){ st=document.createElement("style"); st.id="mlVars"; document.head.appendChild(st); }
  st.textContent=`#pMap>:is(.map-wrap,.fl){${Object.entries(C.vars).map(([k,v])=>k+":"+v).join(";")}}`;
  s.querySelectorAll(".mlg").forEach(x=>x.remove());
  const [X,Y,W,H]=t.vb, box=trackBox(t), cx=box[0]+box[2]/2, cy=box[1]+box[3]/2, big=Math.max(box[2],box[3]), full=`x="${X-W*2}" y="${Y-H*2}" width="${W*5}" height="${H*5}"`;   /* past the edge of the map too, so no seam shows */
  const R=tileRamp(C.ground), rgb=q=>`rgb(${q.map(x=>Math.max(0,Math.min(255,Math.round(x)))).join(",")})`;
  const land=[...s.children].find(x=>x.tagName==="rect"), base=land.nextElementSibling; land.setAttribute("fill","none");
  land.insertAdjacentHTML("beforebegin",`<g class="mlg"><radialGradient id="mlLand" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${big*(dark?.98:1.5)}">${Array.from({length:33},(_,i)=>`<stop offset="${i/32}" stop-color="${rgb(R[i*32])}"/>`).join("")}</radialGradient><rect ${full} fill="url(#mlLand)"/></g>`);
  const sx=Math.sin(sky.az*Math.PI/180), sy=-Math.cos(sky.az*Math.PI/180);   /* towards the sun, on a map with north up */
  if(!dark&&sky.dull<.9&&t.geo){   /* shadows: three copies of each building as ONE shape, so they never darken each other */
    const els=[...base.querySelectorAll(".b-building,.b-grandstand,.b-bleachers")], d=els.map(p=>p.getAttribute("d")).join(" "), len=Math.min(30,9/Math.tan(Math.max(4,sky.el)*Math.PI/180))/((t.geo.n-t.geo.s)*111000/H);
    if(els.length&&d.length<250000) els[0].insertAdjacentHTML("beforebegin",`<path class="mlg" fill="${mixHex(a,"#2B3560",.5)}" opacity="${(.2*(1-sky.dull)).toFixed(2)}" d="${[1,2,3].map(i=>d.replace(/(-?[\d.]+),(-?[\d.]+)/g,(_,x,y)=>(+x-sx*len*i/3).toFixed(1)+","+(+y-sy*len*i/3).toFixed(1))).join(" ")}"/>`);   /* shortcut: cities with very many buildings get no shadows, until the shadow is drawn as a picture */
  }
  const am=dark?C.dusk*(1-sky.dull*.8):C.low; if(am>.02){   /* warm from the sun's side, cool on the far side; after sunset only an afterglow */
    const r=big*.95, stops=Array.from({length:25},(_,i)=>{ const u=i/24, warm=mlEase((u-.42)/.58), cool=mlEase((.5-u)/.5), hot=u>.5;
      return `<stop offset="${u.toFixed(3)}" stop-color="${dark?"#E8744A":hot?mixHex("#FFC98A","#FF9A52",mlEase((u-.5)*2)*(1-mlEase(sky.el/9)*.5)):"#7D86C4"}" stop-opacity="${((dark?warm*warm*ML_AFTER:hot?warm*ML_WARM:cool*ML_COOL)*am).toFixed(3)}"/>`; }).join("");
    base.insertAdjacentHTML("afterend",`<g class="mlg"><linearGradient id="mlSun" gradientUnits="userSpaceOnUse" x1="${cx-sx*r}" y1="${cy-sy*r}" x2="${cx+sx*r}" y2="${cy+sy*r}">${stops}</linearGradient><rect ${full} fill="url(#mlSun)"/></g>`); }
  if(dark){ const g=mlGlow(t,b); document.getElementById("trackPath").insertAdjacentHTML("beforebegin",`<image class="mlg" href="${g.url}" x="${g.x}" y="${g.y}" width="${g.w}" height="${g.h}" opacity="${(1-C.dusk*.35).toFixed(2)}"/>`); }
  s.querySelectorAll(".twx").forEach(p=>{ const w0=p.dataset.w0||(p.dataset.w0=p.dataset.w); p.dataset.w=(w0*(dark?ML_WN:ML_W)).toFixed(2); p.setAttribute("stroke-width",(p.dataset.w*lastTwf).toFixed(2)); });
}
