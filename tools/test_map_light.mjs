/* Classic's map: street names keep 4.5:1 on the land in every light, for every series (js/maplight.js). */
import fs from "node:fs"; import vm from "node:vm";
const read=f=>fs.readFileSync(new URL("../js/"+f,import.meta.url),"utf8");
const ctx=vm.createContext({console,document:{addEventListener(){}}}); vm.runInContext(read("hometile.js")+"\n"+read("maplight.js")+`
const lum=h=>{ const v=hexRgb(h).map(x=>{ x/=255; return x<=.03928?x/12.92:((x+.055)/1.055)**2.4; }); return .2126*v[0]+.7152*v[1]+.0722*v[2]; };
const ratio=(p,q)=>{ const a=lum(p), b=lum(q); return (Math.max(a,b)+.05)/(Math.min(a,b)+.05); };
var worst=99, where="", n=0;
for(const id of Object.keys(TILE_COLORS)) for(let el=-30;el<=60;el+=el<-10||el>25?5:.5) for(const [dull,wet] of [[0,0],[.3,0],[1,0],[1,1]]){
  const C=mlColors(id,{el,dull,wet}), tints=C.dark?[["#E8744A",ML_AFTER*C.dusk*(1-dull*.8)]]:[["#FF9A52",ML_WARM*C.low],["#7D86C4",ML_COOL*C.low]];
  for(const [,land] of C.ground) for(const q of [land,...tints.map(([h,u])=>mixHex(land,h,u))]){ n++; const r=ratio(C.vars["--ink-2"],q); if(!(r>=worst)){ worst=r; where=[id,"sun "+el,"cloud "+dull,"rain "+wet].join(", "); } }
}`,ctx);
const {worst,where,n}=ctx;
if(!(worst>=4.5)){ console.error(`map light: street names only ${worst.toFixed(2)}:1 (${where})`); process.exit(1); }
const solid=/:is\(\.sheet,[^{]*\{background:var\(--paper\)!important\}/.exec(fs.readFileSync(new URL("../css/styles.css",import.meta.url),"utf8"));
if(!solid||!solid[0].includes(".fab:not(.on,.pin)")||!solid[0].includes(".pill:not(.on)")){ console.error("map light: with Reduce Transparency on, lit map buttons turn into black circles at night"); process.exit(1); }
console.log(`map light: ok, ${n} checks, lowest ${worst.toFixed(2)}:1 (${where})`);
