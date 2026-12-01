import {spawn} from 'node:child_process'; import fs from 'node:fs';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
export async function launch(w=390,h=798){
  const dir=fs.mkdtempSync('/tmp/chr-'); const p=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new','--remote-debugging-port='+(process.env.CDP_PORT||9333),'--user-data-dir='+dir,'--no-first-run','--hide-scrollbars','about:blank'],{stdio:'ignore'});
  let tabs; for(let i=0;i<40;i++){ try{ tabs=await (await fetch('http://127.0.0.1:'+(process.env.CDP_PORT||9333)+'/json')).json(); if(tabs.length) break; }catch(e){} await sleep(250); }
  const ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl); await new Promise(r=>ws.onopen=r);
  let id=0; const pend={}; ws.onmessage=m=>{ const d=JSON.parse(m.data); if(d.id&&pend[d.id]){ pend[d.id](d); delete pend[d.id]; } };
  const send=(method,params={})=>new Promise(r=>{ pend[++id]=r; ws.send(JSON.stringify({id,method,params})); });
  await send('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:3,mobile:true});
  await send('Emulation.setTouchEmulationEnabled',{enabled:true});
  await send('Page.enable'); const pre=js=>send('Page.addScriptToEvaluateOnNewDocument',{source:js});
  return {pre,send, ev:async js=>{ const r=await send('Runtime.evaluate',{expression:js,awaitPromise:true,returnByValue:true}); return r.result&&r.result.result?r.result.result.value:r; },
    shot:async f=>{ const r=await send('Page.captureScreenshot',{format:'png'}); fs.writeFileSync(f,Buffer.from(r.result.data,'base64')); },
    nav:async u=>{ await send('Page.navigate',{url:u}); await sleep(3000); }, close:()=>{ ws.close(); p.kill(); }, sleep};
}
