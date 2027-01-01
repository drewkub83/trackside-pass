// Does the app still open when one of its files does not download? The real app in headless Chrome, from a small server that fails, cuts off or stalls a file on purpose.
//   node tools/launch_check.mjs      ROOT=dist (after bash build.sh: what phones get)  SHOT=<png of the message>  PORT, CDP_PORT
// Prints ok or BAD per case, exits 1 on a BAD, about 40 seconds (six browsers at once). Every https address is blocked. Needs Chrome, so it is not one of the test_ files.
import {launch} from './track-data/headless_chrome.mjs'; import {fileURLToPath} from 'node:url'; import fs from 'node:fs'; import http from 'node:http'; import {gzipSync} from 'node:zlib'; import path from 'node:path'; import {spawn} from 'node:child_process';
const E=process.env, R=path.join(fileURLToPath(new URL('..',import.meta.url)),E.ROOT||''), PORT=+(E.PORT||8391);
const T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png'};
if(!E.PART){ const out=await Promise.all([1,2,3,4,5,6].map(k=>new Promise(r=>{ let t=''; const c=spawn(process.execPath,['--no-warnings',fileURLToPath(import.meta.url)],{env:{...E,PART:k,PORT:PORT+k,CDP_PORT:+(E.CDP_PORT||9391)+k}}); c.stdout.on('data',d=>t+=d); c.stderr.on('data',d=>t+=d); c.on('close',code=>r({t,code})); })));
 process.stdout.write(out.map(o=>o.t).join('')); process.exit(out.some(o=>o.code)?1:0); }
const part=k=>+E.PART===k;
let fault={}, pages=0;   // fault: {"/js/app.js":{how:"503"|"cut"|"hang"|"late" (comes after 23 s), n: how many times}}; "*" = every file
http.createServer((q,s)=>{ const p=decodeURIComponent(new URL(q.url,'http://x').pathname), f=path.join(R,p==='/'?'index.html':p), x=fault[p]||fault['*'];
 if(p==='/'&&q.headers['sec-fetch-mode']==='navigate') pages++;
 let late=false; if(x&&x.how==='late') late=true; else if(x&&x.n-->0){ if(x.how==='hang') return; if(x.how==='cut'){ s.writeHead(200,{'content-type':T[path.extname(f)],'content-length':99999}); s.write('/* '); return setTimeout(()=>s.destroy(),50); } s.statusCode=503; return s.end(); }
 if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){ s.statusCode=404; return s.end(); }
 s.setHeader('content-type',T[path.extname(f)]||'application/octet-stream'); s.setHeader('content-encoding','gzip'); s.setHeader('cache-control','public, max-age=0, must-revalidate'); setTimeout(()=>s.end(gzipSync(fs.readFileSync(f))),late?23000:0); }).listen(PORT,'127.0.0.1');
const URL0=`http://localhost:${PORT}/`, b=await launch(375,812); let bad=0;
await b.send('Network.enable'); await b.send('Network.setBlockedURLs',{urls:['https://*','wss://*']});
await b.pre(`window.__err=[]; addEventListener('error',e=>e.message&&__err.push(e.message)); window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'ios',Plugins:{}}; localStorage.setItem('paddock:onboarded','1');`);
const until=async(js,ms)=>{ const t0=Date.now(); while(Date.now()-t0<ms){ if(await b.ev(js)===true) return Date.now()-t0; await b.sleep(100); } return 0; };
const OPEN=`document.readyState==='complete'&&!document.getElementById('boot')&&!document.getElementById('stuck')&&!__err.length&&getComputedStyle(document.body).margin==='0px'&&document.getElementById('home').innerText.length>150&&typeof openWatch==='function'`;
const ASK=`!!document.querySelector('#stuck button')&&document.querySelector('#stuck button').offsetHeight>=44`, TAP=`document.querySelector('#stuck button').click()`;
const go=async(f,keep)=>{ await b.send('Page.navigate',{url:'about:blank'}); if(!keep) await b.send('Storage.clearDataForOrigin',{origin:URL0.slice(0,-1),storageTypes:'all'}); await b.send('Network.clearBrowserCache'); fault=f; pages=0; 
 if(!keep){ const r=await b.pre(`if(!sessionStorage.getItem('chk')){ sessionStorage.clear(); sessionStorage.setItem('chk','1') }`); await b.send('Page.navigate',{url:URL0}); await b.sleep(50); await b.send('Page.removeScriptToEvaluateOnNewDocument',{identifier:r.result.identifier}); await b.ev(`sessionStorage.removeItem('chk')`); } else await b.send('Page.navigate',{url:URL0}); };
const say=async(ok,what)=>{ console.log((ok?'ok   ':'BAD  ')+what+(ok?'':'  '+await b.ev(`JSON.stringify({err:window.__err,stuck:(document.getElementById('stuck')||{}).innerText,boot:!!document.getElementById('boot')})`)+' pages '+pages)); if(!ok) bad++; };
if(part(1)) for(const [p,how,n] of [['/js/hometile.js','503',1],['/js/app.js','cut',2],['/css/styles.css','503',1],['/js/walk.js','cut',1],[E.ROOT==='dist'?'/data/tracks.js':'/data/daytona.js','cut',1]]){ await go({[p]:{how,n}}); const t=await until(OPEN,15000); await say(t&&pages===2,`first opening, ${p} fails ${n}x: opens by itself${t?' after '+(t/1000).toFixed(1)+' s':''}`); }
if(part(2)){ await go({'/data/champs.js':{how:'503',n:1e9}}); const t=await until(ASK,30000); await say(t,'a file that never comes: says so, with a button'); if(E.SHOT) await b.shot(E.SHOT);
 const was=pages; await b.sleep(6000); await say(t&&pages===was&&was<=4,'  and does not keep reloading'); await b.ev(TAP); await b.sleep(300); await say(await until(ASK,30000),'  and the button asks again while it still fails'); fault={}; await b.ev(TAP); await say(await until(OPEN,15000),'  and the button opens the app once the file comes'); }
if(part(3)){ await go({'/js/flags.js':{how:'hang',n:1e9}}); const t=await until(ASK,30000); await say(t,'a file that hangs: says so, with a button'); fault={}; await b.ev(TAP); await say(await until(OPEN,15000),'  and the button opens the app'); }
if(part(4)){ await go({'/css/styles.css':{how:'hang',n:1}}); await say(await until(ASK,30000),'the style file hangs: the message can still be seen');
 await go({}); const extra=await b.pre(`document.addEventListener('readystatechange',()=>{ if(document.readyState==='interactive'){ const s=document.createElement('script'); s.src='/none.js'; document.head.appendChild(s); } })`); await b.send('Page.navigate',{url:URL0}); await until(OPEN,15000); await b.sleep(1500); await say(await b.ev(OPEN)===true,'a picture or map file fetched later fails: no message'); }
if(part(6)){ await go({'/js/flags.js':{how:'late'}}); const t=await until(`!!document.getElementById('stuck')&&document.getElementById('stuck').innerText.includes('still downloading')`,30000); await say(t&&await until(OPEN,15000)&&pages===1,'a file that takes 23 s: says so, then opens by itself') }
if(part(5)){ await go({}); await until(OPEN,15000); await b.ev(`navigator.serviceWorker.ready.then(()=>new Promise(r=>setTimeout(r,2500)))`);
 await go({'*':{how:'503',n:1e9}},true); await say(await until(OPEN,15000),'saved on the phone, nothing downloads: opens');
 await go({'*':{how:'hang',n:1e9}},true); const t=await until(OPEN,15000); await say(t&&t<8000,`saved on the phone, everything hangs: opens${t?' after '+(t/1000).toFixed(1)+' s':''}`); }
b.close(); process.exit(bad?1:0);
