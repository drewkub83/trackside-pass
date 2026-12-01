import {launch} from './headless_chrome.mjs'; import fs from 'node:fs';
const SIZES=[[390,844,'phone'],[844,940,'fold'],[768,1024,'tablet'],[1024,768,'tablet-land']];
const only=process.argv[2]?process.argv[2].split(','):null; const rows=[];
const CHECK=`(id=>{ const E0=1; (0,eval)('limits=null'); computeLimits(); if(!limits) return {id,err:'no limits'}; const f=frame(), t=cur, E=limits.E, fv=fitView(); const HKv=HK;
  const ov=clampView(fitView()); const vw0=ov[2]/HKv, vh0=ov[3]/HKv, cx0=ov[0]+ov[2]/2, cy0=ov[1]+ov[3]/2;
  const open={x0:cx0-vw0/2,y0:cy0-vh0/2,x1:cx0+vw0/2,y1:cy0+vh0/2};
  const tol=2, openFits=open.x0>=E.x0-tol&&open.y0>=E.y0-tol&&open.x1<=E.x1+tol&&open.y1<=E.y1+tol;
  const s=f.cw/(fv[2]/HKv); const trackPx=(t.tw||7)*s, roadPx=(t.lw||1)*7*s;
  const res=[]; let minKept=9, footOK=true, maxOut=0;
  for(const hd of [0,30,45,60,90]){ (0,eval)('heading='+hd); (0,eval)('limits=null'); computeLimits(); const w=limits.maxW, hh=w*f.ch/f.cw; const cx=limits.E.x0+(limits.E.x1-limits.E.x0)/2, cy=limits.E.y0+(limits.E.y1-limits.E.y0)/2;
    const v=clampView([cx-w/2,cy-hh/2,w,hh]); const kept=v[2]/w; minKept=Math.min(minKept,kept);
    const vw=v[2]/HKv, vh=v[3]/HKv, a=hd*Math.PI/180, bw=Math.abs(Math.cos(a))*vw+Math.abs(Math.sin(a))*vh, bh=Math.abs(Math.sin(a))*vw+Math.abs(Math.cos(a))*vh, ccx=v[0]+v[2]/2, ccy=v[1]+v[3]/2;
    const ok=ccx-bw/2>=limits.E.x0-tol&&ccx+bw/2<=limits.E.x1+tol&&ccy-bh/2>=limits.E.y0-tol&&ccy+bh/2<=limits.E.y1+tol; if(!ok) footOK=false; if(hd===0) maxOut=w/ (fv[2]); }
  (0,eval)('heading=0'); (0,eval)('limits=null');
  return {id,cov:!!t.cov,openFits,minKept:+minKept.toFixed(3),footOK,maxOut:+maxOut.toFixed(2),trackPx:+trackPx.toFixed(1),roadPx:+roadPx.toFixed(1),eInVb:(E.x0>=t.vb[0]-1&&E.y0>=t.vb[1]-1&&E.x1<=t.vb[0]+t.vb[2]+1&&E.y1<=t.vb[1]+t.vb[3]+1)}; })`;
for(const [w,h,name] of SIZES){
  const b=await launch(w,h); await b.nav(''+(process.env.APP||'http://localhost:8080/')+''); await b.sleep(1200); await b.ev(`obClose()`); await b.sleep(1500);
  const ids=JSON.parse(await b.ev(`JSON.stringify(TRACKS.map(t=>t.id))`));
  for(const id of ids){ if(only&&!only.includes(id)) continue;
    try{ await b.ev(`openTrack('${id}')`); await b.sleep(500);
      await b.ev(`[...document.querySelectorAll('button')].filter(x=>(x.getAttribute('onclick')||'').match(/^tab/))[1].click()`); await b.sleep(1100);
      const r=await b.ev(`JSON.stringify((${CHECK})('${id}'))`); const o=JSON.parse(r); o.dev=name; rows.push(o);
    }catch(e){ rows.push({id,dev:name,err:String(e).slice(0,80)}); }
    await b.ev(`goHome&&goHome()`); await b.sleep(150);
  }
  b.close(); await new Promise(r=>setTimeout(r,500)); console.log(name,'done',rows.length);
}
fs.writeFileSync((process.env.TMPDIR||'/tmp')+'/verify_maps.json',JSON.stringify(rows)); console.log('saved',rows.length);
