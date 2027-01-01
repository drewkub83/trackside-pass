/* Classic's race recaps (approved by the owner, Dec 23 2026): Home after a race weekend, the hub after the race, the weekend recap sheet. The year's recap is openRecap in js/account.js.
   The other three styles keep recapTilesHtml, hubPostHtml and recapHtml in js/app.js, which also hold what both share (recapItems, recapGames, recapPoints, recapFinText). */

/* one line of a result as {pos, n, names, team}, pos only where the published line gives the place: "1. #81 Oscar Piastri (McLaren)", "#24 BMW M Team WRT BMW M Hybrid V8 — Sheldon van der Linde, Dries Vanthoor", "1. #38 Cadillac Hertz Team Jota" */
function rcLine(l){
  const m=/^(?:\d+\.\s*)?(?:#(\S+)\s+)?(.*)$/.exec(String(l).trim()), k=m[2].indexOf(" — "), pos=Number((/^(\d+)\./.exec(l)||/\((\d+)(?:st|nd|rd|th)\b/.exec(l)||[])[1])||0;
  if(k>=0) return {pos,n:m[1]||"",names:m[2].slice(k+3).replace(/\s*\([^)]*\)/g,"").split(/\s*,\s*/).filter(Boolean),team:m[2].slice(0,k)};
  const p=/^(.*?)\s*\((.*)\)$/.exec(m[2]); return {pos,n:m[1]||"",names:[p?p[1]:m[2]],team:p?p[2]:""};
}
const rcRows=g=>(g.order&&g.order.length?g.order:[g.winner].concat(g.podium||[])).filter(Boolean).map((l,i)=>{ const d=rcLine(l); if(!i&&!d.pos) d.pos=1; return d; });
const rcLast=w=>(/(?:^|\s)((?:(?:van|von|der|den|de|di|da|del|la|dos)\s+)*\S+(?:\s+(?:Jr\.?|Sr\.?|II|III|IV))?)$/i.exec(w)||[0,w])[1];
const rcAnd=a=>a.length<2?a.join(""):a.slice(0,-1).join(", ")+" and "+a[a.length-1];
const rcWho=d=>d.names.length<3?d.names.join(" & "):rcAnd(d.names.map(rcLast));   /* a crew of three or more goes by last names */
const rcThen=T=>{ const at=p=>T.find(d=>d.pos===p), more=T.filter(d=>!d.pos).map(rcWho); return [at(2)&&rcWho(at(2))+" second",at(3)&&rcWho(at(3))+" third",more.length&&rcAnd(more)+" also on the podium"].filter(Boolean).join(", "); };
const rcSid=s=>champOf(s)||s;
/* the race that stands for a series' weekend: the last one that is not a sprint */
function rcMain(list){ const s=list.slice().sort((a,b)=>a.d.localeCompare(b.d)||rcRace(a).localeCompare(rcRace(b))); return s.filter(r=>!/sprint/i.test((r.race||"")+" "+r.event)).pop()||s[s.length-1]; }
const rcRace=r=>String(r.race||"").split(" - ")[0].replace(/^Race$/,"")||(/\bRace \d+\b/.exec(r.event)||[""])[0];
const rcRow=(inner,go,tail)=>`<${go?"button":"div"} class="litRow"${go?` onclick="${go}"`:""}>${inner}${tail!==undefined?`<i>${tail}</i>`:""}${go?LIT_CHEV:""}</${go?"button":"div"}>`;

/* ---- Home: the weekend's winner under the track, the other races as rows, then your weekend ---- */
function rcWeekends(wk){
  const ids=orderedChamps().map(c=>c.id), rank=s=>{ const c=recapChampFor(s); return c?ids.indexOf(c.id)+(c.optIn?100:0):99; };
  return wk.flatMap(({t,e,res})=>[...new Set(res.map(r=>r.s))].map(s=>{ const list=res.filter(r=>r.s===s); return {t,e,s,list,r:rcMain(list)}; })).sort((a,b)=>rank(a.s)-rank(b.s));
}
function rcHomeRows(items){ return `<div class="litBox">${items.map(x=>rcRow(`${litMini(x.t,rcSid(x.s))}<span><b>${esc(rcWho(rcRows(x.r.groups[0])[0]))}</b><small>${esc(watchSeriesName({s:x.s})||x.s)}, ${esc(x.t.short)}</small></span>`,`openTrack('${x.t.id}','home')`)).join("")}</div>`; }
function litRecapHome(wk){
  const [a,...rest]=rcWeekends(wk), g=a.r.groups[0], T=rcRows(g), hl=headlinesList(a.r)[0], big=rcWho(T[0]);
  const also=a.list.filter(r=>r!==a.r).map(r=>`${rcRace(r)||"Sprint"}: ${rcWho(rcRows(r.groups[0])[0])}`).concat(a.r.groups.slice(1,4).map(x=>`${x.h}: ${rcWho(rcRows(x)[0])}`));
  const sun=sunOf(eventEnd(a.e)), {items,pts,games}=recapPoints(sun);
  document.getElementById("hero").innerHTML=`<div class="ltHome" style="${litTop(278,70)}"><p class="ltKick">${esc([a.e.e,rcRace(a.r),a.r.groups.length>1?g.h:""].filter(Boolean).join(", "))} winner</p><h2${big.length>26?' class="long"':""}>${esc(big)}</h2>${rcThen(T)?`<p class="ltThen">${esc(rcThen(T))}.</p>`:""}${also.map(x=>`<p>${esc(x)}</p>`).join("")}${hl?`<p>${esc(hl)}</p>`:""}
      <button class="btn primary" onclick="openTrack('${a.t.id}','home')">See the recap</button>
      ${rest.length?`<h4>Also this weekend</h4>${rcHomeRows(rest)}`:""}
      ${items.length?`<h4>Your weekend</h4><div class="litBox">${rcRow(`<span><b>${games.length?`${pts} point${pts===1?"":"s"} from your picks`:"Every race in one place"}</b><small>Results, picks and championships</small></span>`,`openWkRecap('${sun}')`)}</div>`:""}</div>`;
  litPage(document.getElementById("home"),document.getElementById("homeTabs"),rcSid(a.s),{lines:[litFit(a.t,96,74,184,176)],from:150,to:460,w:4.6});
}

/* ---- the hub after the race: the top three on the podium steps, what happened, highlights, your picks, the finishing order, the championship ---- */
let postCls={at:"",i:0};
function postClass(i){ postCls={at:cur.id,i}; renderHub(); }
/* your picks in one class of a result, a row each */
function litPicks(t,e,s,cls){
  return recapGames(t,e,s).map(({g,sc})=>g.classes.filter(c=>c.h.toLowerCase()===cls.toLowerCase()&&(picksOf(g)[c.h]||[]).length).map(c=>{ const gain=sc.per[c.h+"#"]||[], per=sc.per[c.h]||[];
    return `<h4>Your picks${g.label?", "+esc(g.label):""}</h4><div class="litBox">${picksOf(g)[c.h].map((n,i)=>{ const car=c.cars.find(r=>r[0]===n), fin=recapFinText(recapFinish(sc,c.h,n)), got=gain[i]||0;
      return rcRow(`<span class="ltNo">${["1st","2nd","3rd"][i]}</span><span><b>${esc(car?shortWho(car,g.s):"#"+n)}</b><small>${per[i]==="hit"?"You had this one right":fin?esc(fin[0].toUpperCase()+fin.slice(1)):"Not in the published order"}</small></span>`,"",per[i]==="open"?"Not settled":got?"+"+got:"0"); }).join("")}</div>`; }).join("")).join("");
}
function litPost(c,{ev,res,races}){
  const v=document.getElementById("hubView"), body=document.getElementById("hubBody"), end=eventEnd(ev), sids=[...new Set(res.slice().sort((a,b)=>(a.s===c.sid?0:1)-(b.s===c.sid?0:1)||a.d.localeCompare(b.d)).map(r=>r.s))].filter(s=>SERIES.some(x=>x.id===s));
  const s=sids[0]||res[0].s, r=rcMain(res.filter(x=>x.s===s)), rest=res.filter(x=>x!==r&&sids.includes(x.s)), i=postCls.at===cur.id&&postCls.i<r.groups.length?postCls.i:0, g=r.groups[i], T=rcRows(g), top=[1,2,3].map(p=>T.find(d=>d.pos===p)), many=r.groups.length>1;
  fullRes=[r].concat(rest); postPicks=fullRes.map(x=>recapPicksHtml({t:cur,e:ev,r:x}));
  const ago=daysBetween(end,localToday()), done=`${rcRace(r)?esc(rcRace(r))+", finished":"Finished"} ${new Date(end+"T12:00:00").toLocaleDateString("en-US",ago<7?{weekday:"long"}:{month:"long",day:"numeric"})}`;
  const hl=headlinesList(r), videos=sids.map(x=>hubVideoCard(SERIES.find(q=>q.id===x),races.filter(q=>(seriesFor(q.n)||{}).id===x).map(q=>q.d).sort().pop()||ev.d)).join("");
  const std=standingsFor(s), sc=std&&(std.classes.find(x=>x.h.toLowerCase()===g.h.toLowerCase())||std.classes[0]), [p1,p2]=sc&&sc.rows||[], gap=p1&&p2&&typeof p1.pts==="number"&&typeof p2.pts==="number"?p1.pts-p2.pts:null, sun=sunOf(end);
  const next=sids.map(x=>({x,n:nextOfSid(x,end)})).filter(q=>q.n).map(({x,n})=>rcRow(`<span><b>Next: ${esc(n.e.e)}</b><small>${esc(SERIES.find(q=>q.id===x).name)}, ${esc(fmtRange(n.e))}</small></span>`,n.t.id===cur.id?"hubFullFor=cur.id;renderHub()":`openTrack('${n.t.id}')`)).join("");
  body.innerHTML=`<div class="ltPost"><div class="ltHead"><h3>${esc(ev.e)}</h3><p>${done}</p>${many?`<div class="gmTabs">${r.groups.map((x,k)=>`<button class="gmTab${k===i?" on":""}" aria-pressed="${k===i}" onclick="postClass(${k})">${esc(x.h)}</button>`).join("")}</div>`:""}</div>
      <div class="ltSteps" role="img" aria-label="${esc(top.map((d,k)=>d?["First","Second","Third"][k]+": "+rcWho(d):"").filter(Boolean).join(". "))}"></div>
      ${hl.length?`<h4>What happened</h4><div class="ltTale">${hl.map(h=>`<p>${esc(h)}</p>`).join("")}</div>`:""}
      ${videos.replace(/ &rsaquo;/g,"")}
      ${litPicks(cur,ev,s,g.h)}
      <h4>Finishing order</h4><div class="litBox">${T.slice(0,5).map((d,k)=>rcRow(`<span class="ltNo">${d.pos||""}</span><span><b>${esc(rcWho(d))}</b>${d.team?`<small>${esc(d.team)}</small>`:""}</span>`,"",d.n&&d.names[0]!==""?"#"+esc(d.n):undefined)).join("")}${rcRow(`<span><b>${T.length>5?`All ${T.length} places`:"Full results and source"}</b></span>`,"openPostRes(0)")}</div>
      ${rest.length?`<h4>Also raced here</h4><div class="litBox">${rest.map((x,k)=>rcRow(`<span><b>${esc(rcWho(rcRows(x.groups[0])[0]))}</b><small>${esc([SERIES.find(q=>q.id===x.s).name,rcRace(x)].filter(Boolean).join(", "))}</small></span>`,`openPostRes(${k+1})`)).join("")}</div>`:""}
      ${p1?`<h4>Championship</h4><div class="litBox">${rcRow(`<span><b>${esc(recapShort(p1.who))}</b><small>${esc([std.classes.length>1?sc.h:"",p2?recapShort(p2.who)+(gap!==null?` ${gap} point${gap===1?"":"s"} behind`:" second"):""].filter(Boolean).join(", "))}</small></span>`,`openStandings('${std.s}',${std.classes.indexOf(sc)})`,p1.pts||undefined)}</div><p class="ltNote">${esc(std.asOf.replace(/\d{4}-\d\d-\d\d/g,d=>new Date(d+"T12:00:00").toLocaleDateString("en-US",{month:"short",day:"numeric"})))}</p>`:""}
      ${hubFriendsCard()}
      <h4>More</h4><div class="litBox">${next}${recapItems(sun,cur.id).length?rcRow(`<span><b>Your weekend recap</b><small>Every race you follow, and your picks</small></span>`,`openWkRecap('${sun}','${cur.id}')`):""}${rcRow(`<span><b>Show the full weekend hub</b></span>`,"hubFullFor=cur.id;renderHub()")}</div>
      ${hubActionTiles()}</div>`;
  /* the steps are drawn on the page's own picture, so they start under the title however many lines it takes */
  v.classList.remove("leads"); const k=v.offsetWidth/LIT_W, a=v.querySelector(".ltHead"), up=k?Math.round((a.getBoundingClientRect().bottom-v.getBoundingClientRect().top+v.scrollTop-(parseFloat(getComputedStyle(v).paddingTop)||0))/k)-74:62;
  const X=[188,72,304], Y=[166,210,234], short=d=>{ const w=rcLast(d.names[0])+(d.names.length>1?" +"+(d.names.length-1):""), x=d.names.length===1&&!d.team?d.names[0]:w; return x.length>16?x.slice(0,15).trim()+"…":x; };
  litPage(v,document.querySelector("#detail .tabs"),rcSid(s),{lines:[{d:"M14 210H130V166H246V234H361",ox:0,oy:up}],from:up+178,to:up+398,w:4,
    text:top.map((d,q)=>!d?"":`${d.n?`<text x="${X[q]}" y="${Y[q]+up-34}" text-anchor="middle" class="artNum" font-size="${(q?44:58)*(d.n.length>2?.8:1)}">${esc(d.n)}</text>`:""}<text x="${X[q]}" y="${Y[q]+up-13}" text-anchor="middle" font-size="${short(d).length>12?14:d.n?16:19}">${esc(short(d))}</text><text x="${X[q]}" y="${Y[q]+up+24}" text-anchor="middle" font-size="15">${["1st","2nd","3rd"][q]}</text>`).join("")});
}

/* ---- the weekend recap sheet: your points, then every race with its winner and what you got right ---- */
function rcYou(games){
  const pts=games.reduce((n,x)=>n+x.sc.pts,0), hit=[], near=[]; let all=0, open=false;
  games.forEach(({g,sc})=>g.classes.forEach(c=>(picksOf(g)[c.h]||[]).forEach((n,i)=>{ const m=(sc.per[c.h]||[])[i], car=c.cars.find(r=>r[0]===n), w=car?shortWho(car,g.s):"#"+n; all++; if(m==="hit") hit.push(w+" "+["first","second","third"][i]); else if(m==="near") near.push(w+" on the podium"); else if(m==="open") open=true; })));
  const ok=hit.concat(near); return `<p><b>${pts} point${pts===1?"":"s"}.</b> ${ok.length>3?`${ok.length} of your ${all} picks scored.`:ok.length?`You had ${esc(rcAnd(ok))}.`:open?"Some places are not settled yet.":"None of your picks reached the podium."}</p>`;
}
function litWeek(sun,firstTrack){
  const {items,games,pts,max}=recapPoints(sun,firstTrack); if(!items.length) return "";
  return `<h3 id="infoTitle" class="ltSpan">${esc(recapSpan(items))}</h3>${games.length?`<div class="ltPts"><b>${pts}</b><span>point${pts===1?"":"s"} from your picks<br>out of a possible ${max}</span></div>`:""}
    <div class="ltRaces">${items.map((it,k)=>{ const {t,e,r}=it, G=r.groups, T=rcRows(G[0]), story=recapStory(it), mine=recapGames(t,e,r.s), last=items.map(x=>x.r.s+x.t.id).lastIndexOf(r.s+t.id)===k;
      return `<div class="ltRace"><div class="ltRaceTop"><span><small>${esc([watchSeriesName(r)||r.event,rcRace(r)||(/sprint/i.test(r.event)?"Sprint":""),t.short].filter(Boolean).join(", "))}</small><h5>${esc(rcWho(T[0]))}</h5>${G.length>1?`<small>${esc(G[0].h)} winner</small>`:""}${rcThen(T)?`<p>${esc(rcThen(T))}</p>`:""}</span>${litMini(t,rcSid(r.s))}</div>
        ${G.slice(1).map(g=>`<p>${esc(g.h)}: ${esc(rcWho(rcRows(g)[0]))}</p>`).join("")}${last&&mine.length?rcYou(mine):""}${last&&story?`<p>${esc(rcAnd(recapShort(story.rows[0].lead).split(/\s*[,&]\s*/)))} ${/[,&]/.test(recapShort(story.rows[0].lead))?"lead":"leads"} ${story.rows.length>1&&!/^drivers$/i.test(story.rows[0].h)?"the championship in "+esc(story.rows[0].h):"the championship"}${story.rows[0].gap!==null?` by ${story.rows[0].gap} point${story.rows[0].gap===1?"":"s"}`:""}.</p>`:""}</div>`; }).join("")}</div>
    <div class="ltTwo"><button class="btn primary" onclick="shareRecap('${sun}')">Share</button><button class="btn quiet" onclick="shareRecapCard('${sun}')">Share as a picture</button></div>`;
}

/* ---- the year: the tracks you went to drawn at the top, the season in a sentence, where you were, and points against friends (openRecap in js/account.js gives the numbers) ---- */
const RC_FIT=[[],[[96,70,184,170]],[[34,72,150,166],[214,80,130,146]],[[24,70,150,150],[186,60,72,120],[270,92,84,120]]];
function litSeason(y,done,st,stamps,shared,rows){
  const box=document.getElementById("rcBody"), tr=id=>TRACKS.find(x=>x.id===id), pl=(n,w)=>`${n} ${w}${n===1?"":"s"}`, mine=stamps.filter(s=>String(s.day).startsWith(String(y))&&tr(s.t));
  const wk=[...new Map(mine.map(s=>[s.t+"|"+ppTrip(tr(s.t),s.ev),{t:tr(s.t),ev:s.ev}])).values()].sort((a,b)=>a.ev.localeCompare(b.ev)), visits=id=>wk.filter(w=>w.t.id===id).length;
  const drawn=[...new Set(wk.map(w=>w.t.id))].sort((a,b)=>visits(b)-visits(a)).slice(0,3).map(tr), fresh=st.newT.filter(tr);
  const news=!fresh.length||fresh.length===st.tracks.length?"":fresh.length<3?rcAnd(fresh.map(id=>tr(id).short))+(fresh.length>1?" were":" was")+" new to you":`${fresh.length} of the tracks were new to you`, most=st.top&&st.top.n>1&&tr(st.top.t)?`you went to ${tr(st.top.t).short} ${st.top.n===2?"twice":st.top.n+" times"}`:"";
  const more=[news,most].filter(Boolean).join(", and "), say=wk.length?`${pl(st.tracks.length,"track")}, ${pl(st.weekends,"race weekend")} and ${pl(st.days,"day")} at the races.${more?` ${more[0].toUpperCase()+more.slice(1)}.`:""}`:"No check-ins yet this year. You get a stamp at a track during a race weekend.";
  const withWho=w=>[...new Set((shared||[]).filter(r=>r.t===w.t.id&&ppTrip(w.t,r.ev)===ppTrip(w.t,w.ev)).map(r=>r.display_name))], seen=new Set(), top=Math.max(1,...(rows||[]).map(r=>Number(r.points)||0)), me=(rows||[]).find(r=>r.is_me), lead=(rows||[])[0], gap=me&&lead?Number(lead.points)-Number(me.points):0;
  const bars=(rows||[]).filter((r,i)=>i<8||r.is_me), clear=me&&rows[1]?Number(me.points)-Number(rows[1].points):0;
  box.innerHTML=`<div class="ltYear" style="${litTop(wk.length?248:96)}"><h2>Your ${y}${done?"":"<br>so far"}</h2><p class="ltSay">${esc(say)}</p>
    ${wk.length?`<h4>Where you were</h4><div class="litBox">${wk.map(w=>{ const e=w.t.events.find(x=>x.d===w.ev), pals=withWho(w), first=st.newT.includes(w.t.id)&&!seen.has(w.t.id)&&news; seen.add(w.t.id);
      return rcRow(`${litMini(w.t,(weekendSeries(w.t,e||{d:w.ev,s:"",e:"",t:3})[0]||{}).id||"")}<span><b>${esc(e?e.e:w.t.short)}</b><small>${esc([new Date(w.ev+"T12:00:00").toLocaleDateString("en-US",{month:"long"}),pals.length?"with "+rcAnd(pals):"",first?"a new track":""].filter(Boolean).join(", "))}</small></span>`,`openTrack('${w.t.id}','home')`); }).join("")}</div>`:""}
    ${shared===null&&wk.length?`<p class="ltNote">${sbSession()?"Friends you met there need a signal.":"Sign in to see which friends were there too."}</p>`:""}
    ${me&&Number(lead.points)>0?`<h4>Podium points</h4><div class="litBox">${bars.map(r=>`<div class="litRow ltBar${r.is_me?" me":""}"><span><b>${r.is_me?"You":esc(r.display_name)}</b><u><i style="width:${Math.max(2,Math.round((Number(r.points)||0)/top*100))}%"></i></u></span><em>${r.points}</em></div>`).join("")}</div>
      <p class="ltNote">${rows.length<2?"Add friends from your account to compare.":me.rank===1?clear?`${pl(clear,"point")} ahead of ${esc(rows[1].display_name)}.`:`Level with ${esc(rows[1].display_name)}.`:`${pl(gap,"point")} behind ${esc(lead.display_name)}.`}</p>`:""}
    <button class="btn primary" onclick="rcShare()">Share my ${y}</button></div>`;
  const el=document.getElementById("recap"), sid=drawn.length?trackSeries(drawn[0]):litBase();
  litPage(el,null,sid,{lines:drawn.map((t,i)=>litFit(t,...RC_FIT[drawn.length][i])),from:drawn.length?150:90,to:430,w:4});
}
