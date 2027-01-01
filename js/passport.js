/* Trackside Pass: passport, stamps and badges.
   Everything is kept on this phone (no account yet). A stamp is only earned at a track, on a day inside one of its race weekends. */
const PP_KEY=K.passport, PP_ON_KEY=K.pp;
function ppOn(){ try{ return localStorage.getItem(PP_ON_KEY)==="1"; }catch(e){ return false; } }
function ppLoad(){ try{ const j=JSON.parse(localStorage.getItem(PP_KEY)||"null"); if(j&&Array.isArray(j.stamps)){ const u=j.unlocked||{}; delete u.walklap; return {stamps:j.stamps,unlocked:u}; } }catch(e){} return {stamps:[],unlocked:{}}; }
function ppSave(p){ try{ localStorage.setItem(PP_KEY,JSON.stringify(p)); }catch(e){} }
function ppTracks(){ const o=anyOrder().map(x=>x.t); return o.concat(TRACKS.filter(t=>!o.includes(t))); }

/* ---------------- what counts ---------------- */
function trackToday(t){ return new Date().toLocaleDateString("en-CA",{timeZone:t.tz}); }
/* every event on today; on a day with two, a main series comes before a support or vintage one (the Rolex 24 before the HSR Classic that starts a day earlier). Not headlineOf: that follows your own order in Settings, and friends' stamps must match */
function activeEvents(t){ const today=trackToday(t), main=e=>CHAMPS.some(c=>!c.optIn&&inChamp(c,e)); return t.events.filter(e=>!/test/i.test(e.s||"")&&e.d<=today&&today<=eventEnd(e)).sort((a,b)=>main(b)-main(a)); }
function activeEvent(t){ return activeEvents(t)[0]||null; }
/* events that overlap are one trip to the track: the first day of the earliest of them. Count visits and weekends by this, never by a stamp's `ev` */
function ppTrip(t,ev){ const e=t&&t.events.find(x=>x.d===ev&&!/test/i.test(x.s||"")); return e?t.events.filter(x=>!/test/i.test(x.s||"")&&x.d<=eventEnd(e)&&eventEnd(x)>=e.d).map(x=>x.d).sort()[0]:ev; }
/* a check-in counts for every event on that day, not only the one it is filed under (`ev`) */
function ppAt(t,e,s){ return s.t===t.id&&(s.ev===e.d||(!/test/i.test(e.s||"")&&e.d<=s.day&&s.day<=eventEnd(e))); }
/* an IMSA Endurance Cup round: the WeatherTech Championship races of six hours or more (Rolex 24, Sebring 12, the Glen 6, Road America 6, Petit Le Mans 10) */
const ppIsEndu=(e,min)=>{ const m=/IMSA WeatherTech, (\d+) hours/.exec(e.s||""); return !!m&&+m[1]>=(min||6); };
/* the GT World Challenge series whose stamps an Intercontinental GT Challenge round also earns: add a new series' id here when it is added to the app (and its stamp's `test` is s.series.has(<id>)) */
const PP_IGTC_SERIES=["gtwca","gtwce","gtwcau","gtwcasia"];
function ppStats(p){
  const ids=new Set(TRACKS.map(t=>t.id)), by={}; p.stamps.forEach(s=>{ if(ids.has(s.t)) (by[s.t]=by[s.t]||[]).push(s); });
  const visits={}; let full=false, marathon=false, marDays=0;
  Object.keys(by).forEach(id=>{ const t=TRACKS.find(x=>x.id===id); visits[id]=new Set(by[id].map(s=>ppTrip(t,s.ev))).size;
    /* every day of an event, judged by the days you checked in: one check-in counts for both of two events on that day */
    t.events.filter(e=>!/test/i.test(e.s||"")).forEach(e=>{ const len=e.t||1, n=new Set(by[id].filter(s=>e.d<=s.day&&s.day<=eventEnd(e)).map(s=>s.day)).size;
      if(len>=2&&n>=len) full=true; if(len>=4){ marDays=Math.max(marDays,Math.min(4,n)); if(n>=4) marathon=true; } }); });
  /* which series raced on the days you checked in, and how far you have travelled */
  const series=new Set(), head=new Set(); let bill=false, endu=false, h24=false, b2b=false; const endLong=new Set(); const zones=new Set(), zoneOf=tz=>/^Europe\//.test(tz)?"EU":/Los_Angeles/.test(tz)?"PT":/Phoenix|Denver/.test(tz)?"MT":/Chicago/.test(tz)?"CT":"ET";
  const cont=new Set(); let eu=0; const contOf=t=>{ const z=t.tz||""; return /^Europe\//.test(z)?"EU":/^Asia\//.test(z)?"AS":/^Australia\//.test(z)?"OC":/Sao_Paulo|Argentina/.test(z)?"SA":/^America\//.test(z)?"NA":"XX"; };
  Object.keys(by).forEach(id=>{ const yrs=new Set(by[id].map(s=>+String(s.day).slice(0,4))); yrs.forEach(y=>{ if(yrs.has(y+1)) b2b=true; }); });      /* the same track in two years running */
  Object.keys(by).forEach(id=>{ const t=TRACKS.find(x=>x.id===id); zones.add(zoneOf(t.tz||"")); cont.add(contOf(t)); if(contOf(t)==="EU") eu++;
    by[id].forEach(s=>{ const ids=new Set(); t.events.filter(e=>!/test/i.test(e.s||"")&&e.d<=s.day&&s.day<=eventEnd(e)).forEach(e=>{ CHAMPS.forEach(c=>{ if(inChamp(c,e)) ids.add(c.id); }); if(/NASCAR/i.test(e.s||"")) ids.add("nascar"); if(/Formula 1/i.test(e.s||"")) ids.add("f1"); if(ppIsEndu(e)) endu=true; if(ppIsEndu(e,10)) endLong.add(id); if(/\b24 Hours?\b|Rolex 24 At/i.test(e.e||"")&&!/Roar Before/i.test(e.e||"")) h24=true; });
      const real=[...ids].filter(i=>i!=="igtc").length, direct=new Set(ids); if(ids.has("igtc")){ PP_IGTC_SERIES.forEach(i=>ids.add(i)); }   /* an Intercontinental GT Challenge round has the cars and drivers of every GT World Challenge series, so it counts for GT Fan (America) and GT Europe too, but not as a second series for Double Bill */
      ids.forEach(i=>{ series.add(i); if(!PP_IGTC_NO_HEAD.includes(i)||direct.has(i)) head.add(i); }); if(real>=2) bill=true;      /* the Intercontinental GT Challenge runs inside GT World weekends, so it is not a second series on its own */ }); });
  let called=false, perfect=false;      /* Pick your podium: the right winner, and a whole podium right (your own picks, so not for a friend's passport) */
  if(!(typeof ppView!=="undefined"&&ppView)&&typeof ENTRIES!=="undefined") try{ ENTRIES.forEach(g=>{ const sc=gameScore(g); if(!sc) return; Object.keys(sc.per).forEach(k=>{ if(k.slice(-1)==="#") return; const m=sc.per[k]; if(m[0]==="hit") called=true; if(m.length===3&&m.every(x=>x==="hit")) perfect=true; }); }); }catch(e){}
  /* Formula 1 and NASCAR weekends you checked in at (by track), for the F1 / NASCAR stamps */
  const f1v=new Set(), nv=new Set(), crown=new Set(); let sprint=false, threeSun=false;
  Object.keys(by).forEach(id=>{ const t=TRACKS.find(x=>x.id===id); by[id].forEach(s=>{ t.events.filter(e=>!/test/i.test(e.s||"")&&e.d<=s.day&&s.day<=eventEnd(e)).forEach(e=>{
    if(/Formula 1/i.test(e.s||"")&&!/Academy/i.test(e.s||"")){ f1v.add(id); try{ const end=eventEnd(e); if((typeof RESULTS!=="undefined"&&RESULTS.some(r=>r.t===id&&/\(Sprint\)/.test(r.event||"")&&r.d>=e.d&&r.d<=end))||(typeof ENTRIES!=="undefined"&&ENTRIES.some(g=>g.t===id&&g.label==="Sprint"&&g.d>=e.d&&g.d<=end))) sprint=true; }catch(x){} }
    if(/NASCAR/i.test(e.s||"")){ nv.add(id); const sup=(e.support||[]).join(" | "); if(/O'Reilly/i.test(sup)&&/Truck/i.test(sup)) threeSun=true;
      if(id==="daytona-oval"?/DAYTONA 500/i.test(e.e||""):id==="charlotte"?/Coca-Cola 600/i.test(e.e||""):(id==="darlington"||id==="indianapolis-oval")) crown.add(id); } }); }); });
  const imsa=TRACKS.filter(t=>t.events.some(e=>isImsa(e))); return {walkLaps:!(typeof ppView!=="undefined"&&ppView)&&typeof walkStats==="function"?walkStats().laps:0,walkM:!(typeof ppView!=="undefined"&&ppView)&&typeof walkStats==="function"?walkStats().year:0,f1v,nv,crown,sprint,threeSun,h24,b2b,called,perfect,by,visits,full,series,head,bill,marathon,marDays,endu,endLong,cont,eu,zones:zones.size,zoneSet:zones,weekends:Object.values(visits).reduce((a,b)=>a+b,0),tracks:Object.keys(by).length,total:TRACKS.length,imsaTotal:imsa.length,imsaVisited:imsa.filter(t=>visits[t.id]>0).length};
}
const PP_VINTAGE=["hsr","legendsle","gt3revival","masters"];      /* any vintage / historic series earns the Historic Racing stamp */
const PP_HEAD=["imsa","indycar","gtwca","gtwce","gtwcau","gtwcasia","wec","f1","nascar","motogp"];      /* the headline series: any three of them earn the Series Trifecta */
/* an Intercontinental GT Challenge round gives GT America and Europe credit toward the Trifecta (as before) but not Australia or Asia, or one round would earn it alone */
const PP_IGTC_NO_HEAD=["gtwcau","gtwcasia"];
const ppHeadSeen=s=>PP_HEAD.filter(i=>(s.head||s.series).has(i));
const PP_GLOBAL=[
  {id:"first",name:"First Stamp",desc:"Check in at your first race weekend.",icon:"star",tier:"x",sty:"first",test:s=>s.tracks>=1},
  {id:"hopper",name:"Track Hopper",desc:"Visit 3 different tracks.",icon:"hop",tier:"b",sty:"hopper",test:s=>s.tracks>=3},
  {id:"tripper",name:"Road Tripper",desc:"Visit 6 different tracks.",icon:"sign",tier:"s",sty:"tripper",test:s=>s.tracks>=6},
  {id:"weekend",name:"Full Weekend",desc:"Check in every day of one race weekend.",icon:"cal",tier:"s",sty:"wkend",test:s=>s.full},
  {id:"street",name:"Street Fighter",desc:"Visit two street circuits: Long Beach, Detroit, St. Petersburg or Arlington.",icon:"wall",tier:"s",sty:"street",test:s=>["long-beach","detroit","st-petersburg","arlington"].filter(i=>s.visits[i]>0).length>=2},
  {id:"jungle",name:"Concrete Jungle",desc:"Visit all four street circuits: Long Beach, Detroit, St. Petersburg and Arlington.",icon:"city",tier:"g",sty:"jungle",test:s=>["long-beach","detroit","st-petersburg","arlington"].every(i=>s.visits[i]>0)},
  {id:"endurance",name:"Endurance Triple",desc:"Check in at the Rolex 24, the Sebring 12 Hours and Petit Le Mans: IMSA's three races of 10 hours or more.",icon:"moon",tier:"g",sty:"triple",test:s=>["daytona","sebring","road-atlanta"].every(i=>s.endLong.has(i))},
  {id:"endcup",name:"Endurance Cup",desc:"Check in at an IMSA Endurance Cup weekend: the Rolex 24, Sebring 12 Hours, Six Hours of the Glen, Road America six-hour or Petit Le Mans.",icon:"moon",tier:"s",sty:"endcup",test:s=>s.endu},
  {id:"tour",name:"IMSA Grand Tour",desc:"Visit every venue on the IMSA schedule.",icon:"cup",tier:"g",sty:"imsa",test:s=>s.imsaVisited>=s.imsaTotal},
  /* Formula 1 */
  {id:"f1street",name:"Street Legal",desc:"Check in at a Formula 1 weekend on a street circuit: Monaco, Singapore, Las Vegas, Baku, Jeddah, Miami or Madrid.",icon:"city",tier:"s",sty:"f1street",test:s=>["monaco","marina-bay","las-vegas","baku","jeddah","miami","madrid"].some(i=>s.f1v.has(i))},
  {id:"f1night",name:"Under the Lights",desc:"Check in at a Formula 1 night race: Singapore, Las Vegas, Bahrain, Abu Dhabi, Jeddah or Qatar.",icon:"moon",tier:"s",sty:"f1night",test:s=>["marina-bay","las-vegas","bahrain","yas-marina","jeddah","lusail"].some(i=>s.f1v.has(i))},
  {id:"f1sprint",name:"Sprint Weekend",desc:"Check in at a Formula 1 weekend that has a Sprint race.",icon:"flag",tier:"s",sty:"f1sprint",test:s=>s.sprint},
  {id:"f1classic",name:"The Classics",desc:"Check in at Formula 1 weekends at Silverstone, Monza, Monaco and Suzuka.",icon:"cup",tier:"g",sty:"f1classic",test:s=>["silverstone","monza","monaco","suzuka"].every(i=>s.f1v.has(i))},
  {id:"f1americas",name:"Americas Swing",desc:"Check in at a Formula 1 weekend in the Americas: COTA, Miami, Las Vegas, Mexico City, São Paulo or Montréal.",icon:"globe",tier:"s",sty:"f1americas",test:s=>["cota","miami","las-vegas","mexico-city","interlagos","montreal"].some(i=>s.f1v.has(i))},
  {id:"f1finale",name:"Season Finale",desc:"Check in at the Abu Dhabi Grand Prix, the last race of the season.",icon:"flag",tier:"s",sty:"f1finale",test:s=>s.f1v.has("yas-marina")},
  /* NASCAR */
  {id:"d500",name:"Daytona 500",desc:"Check in at the Daytona 500, NASCAR's biggest race.",icon:"cup",tier:"g",sty:"d500",test:s=>s.crown.has("daytona-oval")},
  {id:"crown",name:"Crown Jewels",desc:"Check in at NASCAR's four biggest races: the Daytona 500, the Coca-Cola 600, Darlington and the Brickyard.",icon:"cup",tier:"g",sty:"crown",test:s=>["daytona-oval","charlotte","darlington","indianapolis-oval"].every(i=>s.crown.has(i))},
  {id:"shorttrack",name:"Short Track Showdown",desc:"Check in at NASCAR on 3 short tracks: Bristol, Martinsville, Richmond, North Wilkesboro or Iowa.",icon:"oval",tier:"s",sty:"shorttrack",test:s=>NASCAR_SHORT.filter(i=>s.nv.has(i)).length>=3},
  {id:"superspeed",name:"Superspeedway",desc:"Check in at NASCAR on 2 superspeedways: Daytona, Talladega or Atlanta.",icon:"oval",tier:"s",sty:"superspeed",test:s=>["daytona-oval","talladega","atlanta"].filter(i=>s.nv.has(i)).length>=2},
  {id:"roadringers",name:"Road Course Ringers",desc:"Check in at NASCAR on 3 road or street courses: COTA, Sonoma, Watkins Glen or the San Diego street race.",icon:"wheel",tier:"s",sty:"roadringers",test:s=>["cota-nascar","sonoma-nascar","watkins-glen-nascar","naval-base-coronado"].filter(i=>s.nv.has(i)).length>=3},
  {id:"threeseries",name:"Three-Series Sunday",desc:"Check in at a NASCAR weekend with Cup, O'Reilly and Truck races together.",icon:"three",tier:"s",sty:"threeseries",test:s=>s.threeSun},
  {id:"titlefight",name:"Title Fight",desc:"Check in at the NASCAR championship weekend at Homestead-Miami.",icon:"cup",tier:"g",sty:"titlefight",test:s=>s.nv.has("homestead-miami")},
  {id:"tracktypes",name:"Track Types",desc:"Check in at NASCAR on a short track, an intermediate and a superspeedway.",icon:"grid",tier:"s",sty:"tracktypes",test:s=>ppTypes(s)>=3},
  /* by series */
  {id:"sportscar",name:"Sports Car Fan",desc:"Check in at an IMSA WeatherTech weekend.",icon:"car",tier:"x",sty:"sportscar",test:s=>s.series.has("imsa")},
  {id:"openwheel",name:"Open Wheel",desc:"Check in at an IndyCar weekend.",icon:"wheel",tier:"x",sty:"openwheel",test:s=>s.series.has("indycar")},
  {id:"gtfan",name:"GT Fan",desc:"Check in at a GT World Challenge America weekend, or at any Intercontinental GT Challenge round.",icon:"gt",tier:"x",sty:"gtwca",test:s=>s.series.has("gtwca")},
  {id:"stock",name:"Stock Car",desc:"Check in at a NASCAR weekend.",icon:"stockcar",tier:"x",sty:"nascar",test:s=>s.series.has("nascar")},
  {id:"grandprix",name:"Grand Prix",desc:"Check in at a Formula 1 weekend.",icon:"flag",tier:"s",sty:"f1",test:s=>s.series.has("f1")},
  {id:"double",name:"Double Bill",desc:"Check in on a day when two series raced at the same track.",icon:"two",tier:"s",sty:"double",test:s=>s.bill},
  {id:"trifecta",name:"Series Trifecta",desc:"Check in at weekends of three different headline series: IMSA, IndyCar, GT World America, Europe, Australia or Asia, NASCAR, Formula 1, WEC or MotoGP.",icon:"three",tier:"g",sty:"trifecta",test:s=>ppHeadSeen(s).length>=3},
  {id:"wec",name:"Endurance World",desc:"Check in at a FIA World Endurance Championship weekend.",icon:"globe",tier:"s",sty:"wec",test:s=>s.series.has("wec")},
  {id:"motogp",name:"MotoGP Fan",desc:"Check in at a MotoGP weekend.",icon:"flag",tier:"s",sty:"motogp",test:s=>s.series.has("motogp")},
  {id:"igtc",name:"Intercontinental",desc:"Check in at an Intercontinental GT Challenge weekend: Bathurst, Texas, the Nürburgring 24 Hours, Spa or Suzuka.",icon:"globe",tier:"s",sty:"igtc",test:s=>s.series.has("igtc")},
  {id:"gteu",name:"GT Europe",desc:"Check in at a GT World Challenge Europe weekend, or at any Intercontinental GT Challenge round.",icon:"gt",tier:"s",sty:"gtwce",test:s=>s.series.has("gtwce")},
  {id:"gtasia",name:"GT World Asia",desc:"Check in at a GT World Challenge Asia weekend, or at any Intercontinental GT Challenge round.",icon:"gt",tier:"s",sty:"gtwcasia",test:s=>s.series.has("gtwcasia")},
  {id:"gtau",name:"GT World Australia",desc:"Check in at a GT World Challenge Australia weekend, or at any Intercontinental GT Challenge round.",icon:"gt",tier:"s",sty:"gtwcau",test:s=>s.series.has("gtwcau")},
  {id:"carrera",name:"Carrera Cup",desc:"Check in at a Porsche Carrera Cup North America weekend.",icon:"car",tier:"x",sty:"carrera",test:s=>s.series.has("carreracup")},
  {id:"supercup",name:"Porsche Supercup",desc:"Check in at a Porsche Supercup weekend.",icon:"car",tier:"x",sty:"supercup",test:s=>s.series.has("supercup")},
  {id:"feeder",name:"Feeder Series",desc:"Check in at a Formula 2 or Formula 3 weekend.",icon:"car",tier:"x",sty:"feeder",test:s=>s.series.has("f2")||s.series.has("f3")},
  {id:"legends",name:"Historic Racing",desc:"Check in at a historic or vintage race weekend: HSR, Legends of Le Mans, GT3 Revival or Masters Historic.",icon:"moon",tier:"x",sty:"legends",test:s=>PP_VINTAGE.some(i=>s.series.has(i))},
  /* abroad */
  {id:"euro",name:"European Tour",desc:"Visit 3 different tracks in Europe.",icon:"globe",tier:"s",sty:"euro",test:s=>s.eu>=3},
  {id:"atlantic",name:"Atlantic Crosser",desc:"Check in at a track in North America and at a track in Europe.",icon:"globe",tier:"s",sty:"atlantic",test:s=>s.cont.has("NA")&&s.cont.has("EU")},
  {id:"worldtour",name:"World Tour",desc:"Check in at tracks on three different continents.",icon:"globe",tier:"g",sty:"world",test:s=>s.cont.size>=3},
  {id:"cathedrals",name:"Cathedrals of Speed",desc:"Visit four European icons: Spa-Francorchamps, Monza, Silverstone and Le Mans.",icon:"cup",tier:"g",sty:"cathedrals",test:s=>["spa-francorchamps","monza","silverstone","le-mans"].every(i=>s.visits[i]>0)},
  /* places */
  {id:"zones",name:"Time Zone Traveler",desc:"Check in at tracks in three different time zones.",icon:"globe2",tier:"s",sty:"zones",test:s=>s.zones>=3},
  {id:"border",name:"Oh Canada",desc:"Visit Canadian Tire Motorsport Park in Canada.",icon:"leaf",tier:"s",sty:"border",test:s=>s.visits["canadian-tire-motorsport-park"]>0},
  {id:"sunshine",name:"Sunshine State",desc:"Visit Daytona, Sebring and St. Petersburg.",icon:"fl",tier:"s",sty:"sunshine",test:s=>["daytona","sebring","st-petersburg"].every(i=>s.visits[i]>0)},
  {id:"lonestar",name:"Lone Star",desc:"Visit Circuit of the Americas and Arlington.",icon:"tx",tier:"s",sty:"lonestar",test:s=>s.visits["cota"]>0&&s.visits["arlington"]>0},
  {id:"lakes",name:"Great Lakes Loop",desc:"Visit Road America, Mid-Ohio and Detroit.",icon:"waves",tier:"s",sty:"lakes",test:s=>["road-america","mid-ohio","detroit"].every(i=>s.visits[i]>0)},
  {id:"golden",name:"Golden State",desc:"Visit Long Beach, Laguna Seca and Sonoma.",icon:"ca",tier:"s",sty:"golden",test:s=>["long-beach","laguna-seca","sonoma"].every(i=>s.visits[i]>0)},
  {id:"peach",name:"Peach and Bama",desc:"Visit Road Atlanta and Barber.",icon:"peach",tier:"b",sty:"peach",test:s=>s.visits["road-atlanta"]>0&&s.visits["barber"]>0},
  {id:"banks",name:"High Banks",desc:"Visit a banked oval: Daytona, Phoenix or the Indy 500 oval.",icon:"tri",tier:"b",sty:"banks",test:s=>s.visits["daytona"]>0||s.visits["phoenix"]>0||s.visits["indianapolis-oval"]>0},
  /* how much */
  {id:"marathon",name:"4 Banger",desc:"Check in every day of a four-day race weekend.",icon:"clock",tier:"g",sty:"marathon",test:s=>s.marathon},
  {id:"ten",name:"Ten Weekends",desc:"Check in at 10 race weekends.",icon:"cal",tier:"s",sty:"ten",test:s=>s.weekends>=10},
  {id:"season",name:"Season Ticket",desc:"Check in at 25 race weekends.",icon:"cup",tier:"g",sty:"season",test:s=>s.weekends>=25},
  {id:"grand",name:"Grand Tourer",desc:"Visit 10 different tracks.",icon:"van",tier:"g",sty:"grand",test:s=>s.tracks>=10},
  /* iconic places */
  {id:"lemans",name:"Le Mans",desc:"Visit the Circuit de la Sarthe, home of the 24 Hours of Le Mans.",icon:"flag",tier:"s",sty:"lemans",test:s=>s.visits["le-mans"]>0},
  {id:"brickyard",name:"The Brickyard",desc:"Visit the Indianapolis Motor Speedway oval, home of the Indy 500.",icon:"flag",tier:"s",sty:"brickyard",test:s=>s.visits["indianapolis-oval"]>0},
  {id:"greenhell",name:"Green Hell",desc:"Visit the Nürburgring.",icon:"flag",tier:"s",sty:"greenhell",test:s=>s.visits["nurburgring"]>0},
  {id:"monaco",name:"Monte Carlo",desc:"Visit the Circuit de Monaco, home of the Monaco Grand Prix.",icon:"flag",tier:"s",sty:"monaco",test:s=>s.visits["monaco"]>0},
  {id:"triplecrown",name:"Triple Crown",desc:"Visit Monaco, the Indianapolis oval and Le Mans: the three biggest races in motorsport.",icon:"cup",tier:"g",sty:"triplecrown",test:s=>["monaco","indianapolis-oval","le-mans"].every(i=>s.visits[i]>0)},
  /* regions */
  {id:"italian",name:"Italian Job",desc:"Visit Monza, Imola, Misano and Mugello.",icon:"flag",tier:"s",sty:"italian",test:s=>["monza","imola","misano","mugello"].every(i=>s.visits[i]>0)},
  {id:"risingsun",name:"Rising Sun",desc:"Visit Suzuka, Fuji and Motegi.",icon:"flag",tier:"s",sty:"risingsun",test:s=>["suzuka","fuji","motegi"].every(i=>s.visits[i]>0)},
  {id:"iberian",name:"Iberian Tour",desc:"Visit Barcelona, Portimão, Jerez and Aragón.",icon:"flag",tier:"s",sty:"iberian",test:s=>["barcelona-catalunya","portimao","jerez","aragon"].every(i=>s.visits[i]>0)},
  {id:"desert",name:"Desert Run",desc:"Visit Bahrain, Jeddah, Lusail and Yas Marina.",icon:"flag",tier:"s",sty:"desert",test:s=>["bahrain","jeddah","lusail","yas-marina"].every(i=>s.visits[i]>0)},
  {id:"downunder",name:"Down Under",desc:"Visit 3 Australian venues: Phillip Island, Bathurst, Adelaide, Sydney Motorsport Park, Queensland Raceway, The Bend or Hidden Valley.",icon:"flag",tier:"s",sty:"downunder",test:s=>["phillip-island","bathurst","adelaide-parklands","sydney-motorsport-park","queensland-raceway","the-bend","hidden-valley"].filter(i=>s.visits[i]>0).length>=3},
  {id:"asiarun",name:"Asia Run",desc:"Visit 3 Asian venues outside Japan and the Gulf: Buriram, Shanghai, Sepang, Mandalika or Marina Bay.",icon:"flag",tier:"s",sty:"asiarun",test:s=>["buriram","shanghai","sepang","mandalika","marina-bay"].filter(i=>s.visits[i]>0).length>=3},
  {id:"tourdefrance",name:"Tour de France",desc:"Visit 3 French circuits: Le Mans (24 Hours or Bugatti), Circuit Paul Ricard or Magny-Cours.",icon:"flag",tier:"s",sty:"tourdefrance",test:s=>["le-mans","paul-ricard","magny-cours","le-mans-bugatti"].filter(i=>s.visits[i]>0).length>=3},
  {id:"centraleurope",name:"Central Europe",desc:"Visit 3 central European circuits: Red Bull Ring, Hungaroring, Brno or Sachsenring.",icon:"flag",tier:"s",sty:"centraleurope",test:s=>["red-bull-ring","hungaroring","brno","sachsenring"].filter(i=>s.visits[i]>0).length>=3},
  {id:"lowcountries",name:"Low Countries",desc:"Visit Zandvoort, Assen and Spa-Francorchamps.",icon:"flag",tier:"s",sty:"lowcountries",test:s=>["zandvoort","assen","spa-francorchamps"].every(i=>s.visits[i]>0)},
  {id:"latin",name:"Latin Lap",desc:"Visit Interlagos, Mexico City, Buenos Aires and Goiânia.",icon:"flag",tier:"s",sty:"latin",test:s=>["interlagos","mexico-city","buenos-aires","goiania"].every(i=>s.visits[i]>0)},
  /* how you race */
  {id:"roundclock",name:"Round the Clock",desc:"Check in at a 24-hour race: the Rolex 24, Le Mans, Spa or the Nürburgring.",icon:"clock",tier:"s",sty:"roundclock",test:s=>s.h24},
  {id:"b2b",name:"Back to Back",desc:"Check in at the same track in two years in a row.",icon:"cal",tier:"s",sty:"b2b",test:s=>s.b2b},
  {id:"pitcrew",name:"Pit Crew",desc:"Check in at the same race weekend as a friend.",icon:"two",tier:"s",sty:"pitcrew",test:s=>false},
  {id:"walk1",name:"Walk the Lap",desc:"Walk the length of the circuit in one race weekend, while you are at the track.",icon:"walker",tier:"s",test:s=>s.walkLaps>=1},
  {id:"walk5",name:"Five Laps",desc:"Walk five times the length of the circuit in one race weekend.",icon:"footlap",tier:"s",test:s=>s.walkLaps>=5},
  {id:"walk50",name:"50 km Year",desc:"Walk 50 km (31 miles) at race tracks in one year.",icon:"shoe",tier:"s",test:s=>s.walkM>=50000},
  {id:"walk100",name:"100 km Year",desc:"Walk 100 km (62 miles) at race tracks in one year.",icon:"hike",tier:"g",test:s=>s.walkM>=100000},
  {id:"called",name:"Called It",desc:"Pick the winner right in Pick your podium.",icon:"cup",tier:"s",sty:"called",test:s=>s.called},
  {id:"perfect",name:"Perfect Podium",desc:"Pick all three podium places right in one class.",icon:"cup",tier:"g",sty:"perfect",test:s=>s.perfect},
  {id:"fullgrid",name:"Full Grid",desc:"Visit every track in the app. The rarest stamp of all.",icon:"grid",tier:"z",test:s=>s.tracks>=s.total}
];
const PP_TIERS=[["First Visit","b","Check in at %s during a race weekend."],["Return Visit","s","Come back for a second race weekend at %s."],["Regular","g","Three race weekends at %s."]];
function ppTrackDefs(){ return TRACKS.flatMap(t=>PP_TIERS.map(([n,tier,d],i)=>({id:`t:${t.id}:${i+1}`,name:`${t.short} · ${n}`,desc:d.replace("%s",t.short),tier,track:t,test:s=>(s.visits[t.id]||0)>=i+1}))); }
function ppEvaluate(p){       /* unlock anything newly earned; returns the new badges (track badges first) */
  const st=ppStats(p), fresh=[]; ppTrackDefs().concat(PP_GLOBAL).forEach(d=>{ if(!p.unlocked[d.id]&&d.test(st)){ p.unlocked[d.id]=Date.now(); fresh.push(d); } }); return fresh;
}

/* ---------------- stamping ---------------- */
function ppMsg(t){ const n=[...new Set(activeEvents(t).map(e=>e.e))]; return n.length?`${t.short}: ${n.join(" and ")}`:t.short; }
function passportStamp(t){       /* {ok, why, fresh, already, ev} */
  const ev=activeEvent(t); if(!ev) return {ok:false,why:"no-event"};
  const day=trackToday(t), p=ppLoad();
  if(p.stamps.some(s=>s.t===t.id&&s.day===day)) return {ok:true,already:true,ev};
  p.stamps.push({t:t.id,ev:ev.d,day,at:Date.now()}); if(typeof uTrack==="function") uTrack("checkin",t.id); const fresh=ppEvaluate(p); ppSave(p); renderPassportCard(); if(document.getElementById("passport").classList.contains("on")) renderPassport();
  if(fresh.length) setTimeout(()=>ppEnqueue(fresh),900); else toast(`Stamped: ${ppMsg(t)}`);
  if(typeof offlineEnsure==="function") setTimeout(()=>offlineEnsure("track",t),5000);
  if(typeof acctPassportSync==="function") acctPassportSync();
  return {ok:true,fresh,ev};
}
/* a check-in proved by a photo or video taken at the track that weekend (Race Log, iPhone app; Dec 21 2026). meta = {lat, lon, taken} read from
   the file by the native picker. Returns {ok} or {ok:false, why}: "none" (no location or time in it), "far", "date". A stamp marked photo:1. */
function passportPhotoProof(t,ev,meta){
  if(!meta||typeof meta.lat!=="number"||typeof meta.lon!=="number"||!meta.taken) return {ok:false,why:"none"};
  const g=t.geo, km=haversine(meta.lat,meta.lon,(g.n+g.s)/2,(g.w+g.e)/2), r=Math.min(8,Math.max(2,haversine(g.n,g.w,g.s,g.e)/2));   /* the map's own area round the circuit, 2 to 8 km */
  if(km>r) return {ok:false,why:"far",km};
  const day=String(meta.taken).slice(0,10); if(day<ev.d||day>eventEnd(ev)) return {ok:false,why:"date",day};
  const p=ppLoad(); if(!p.stamps.some(s=>s.t===t.id&&s.day===day)){ const at=Date.parse(String(meta.taken).slice(0,19))||Date.now();
    p.stamps.push({t:t.id,ev:ev.d,day,at,photo:1}); const fresh=ppEvaluate(p); ppSave(p); renderPassportCard(); if(fresh.length) setTimeout(()=>ppEnqueue(fresh),900);
    if(typeof uTrack==="function") uTrack("checkin",t.id); if(typeof acctPassportSync==="function") acctPassportSync(); }
  return {ok:true,day};
}
let ppBusy=false;
async function passportLaunch(){       /* on launch and after a long break: one cached location fix, no continuous tracking */
  if(!ppOn()||ppBusy) return; ppBusy=true;
  try{ try{ const q=navigator.permissions&&await navigator.permissions.query({name:"geolocation"}); if(q&&q.state==="denied") return; }catch(e){}
    const t=await whereAmI(9000); if(t) passportStamp(t);
  } finally { ppBusy=false; }
}
async function passportManual(){
  const st=document.getElementById("ppStatus"); st.textContent="Checking your location…";
  const t=await whereAmI(15000);
  if(t===undefined){ st.textContent="Location is blocked. Allow it for this app in your phone's settings, then try again."; return; }
  if(!t){ st.textContent="You're not at a track right now. A street circuit only counts in its race week."; return; }
  const r=passportStamp(t);
  st.textContent=!r.ok?`You're at ${t.short}, but there's no race weekend today. Stamps only count during a race weekend.`:r.already?`You're already stamped for today at ${t.short}.`:`Stamped: ${ppMsg(t)}`;
}
async function togglePassportAuto(){
  if(ppOn()){ try{ localStorage.setItem(PP_ON_KEY,"0"); }catch(e){} renderPpSw(); toast("Off. Use Check in here on the passport page."); return; }
  toast("Checking your location…"); const t=await whereAmI(15000);
  if(t===undefined){ toast("Location is blocked. Allow it for this app in your phone's settings, then try again."); return; }
  try{ localStorage.setItem(PP_ON_KEY,"1"); }catch(e){} renderPpSw();
  if(t){ const r=passportStamp(t); if(!r.ok) toast(`On. No race weekend at ${t.short} today.`); } else toast("On. It checks when you open the app at a race weekend.");
}
function renderPpSw(){ const b=document.getElementById("ppSw"); if(!b) return; const on=ppOn(); b.classList.toggle("on",on); b.setAttribute("aria-checked",on); }
/* tapping locate at a track during a race weekend also stamps (only when the switch is on) */
{ const _pp=placeYou; let last=0; placeYou=function(x,y,l){ _pp(x,y,l); if(ppOn()&&userPos&&userPos.inside&&cur&&Date.now()-last>60000){ last=Date.now(); passportStamp(cur); } }; }
passportLaunch();
let ppHidden=0; document.addEventListener("visibilitychange",()=>{ if(document.hidden) ppHidden=Date.now(); else if(ppHidden&&Date.now()-ppHidden>20*60000){ ppHidden=0; passportLaunch(); } });

/* ---------------- badge art ---------------- */
const PP_ICON={
  hike:'<g transform="translate(-2.8,6.1) scale(.29)" color="currentColor"><path d="M31.500 11h.01" stroke-width="16"/><path d="M28.500 28 25 46" stroke-width="13"/><rect x="7" y="22" width="13" height="25" rx="6" fill="currentColor" stroke="none" transform="rotate(10 13.500 34)"/><path d="M30 29 37.500 39.500 46.500 39" stroke-width="6.5"/><path d="M47.500 30 44.500 77" stroke-width="3.6"/><path d="M26 48 34.500 58 36.500 75M24 48 19.500 61 11 74" stroke-width="8.5"/><path d="M55 75C68 75 81 71 79 63C77 55.500 63 57 63 49.500C63 42.500 73 40.500 79.500 37.500" stroke-width="3.8" stroke-dasharray="4 7.400"/><path fill="currentColor" stroke="none" fill-rule="evenodd" d="M82 34C76.500 26 69.500 21 69.500 14A12.500 12.500 0 0 1 94.500 14C94.500 21 87.500 26 82 34ZM82 9.500A4.800 4.800 0 1 0 82 19.100A4.800 4.800 0 1 0 82 9.500Z"/></g>',   /* drawn for the app */
  shoe:'<g transform="translate(1.6,9.6) scale(.248)" fill="currentColor" stroke="none"><g transform="rotate(9 52 34)"><path fill-rule="evenodd" d="M8 37C6 27 8 16 13 8C15 5 19 5 21.5 8C26 14 35 13 40 6C42 3.500 46 4 48 7C54 17 63 23 73 26C85 28.500 95 31 97 38C97.500 40 96 41 94 41H12C9.500 41 8.300 39.500 8 37ZM47.500 13L40 20.500L43 23L50.500 15.500ZM55.500 20L49 26.500L52 28.800L58.500 22.300ZM64 25L58.500 30.500L61.700 32.500L67.200 27ZM9 21C20 22 27 29 28 41H33C32 27 23 17.500 10.500 16.500Z"/><path d="M7 45.500H96C95 52 89 55 79 54.500C66 53.800 60 50.500 46 51.500C34 52.500 27 57 16 56C9 55 6.500 51 7 45.500Z"/></g><path d="M-15 15.500L1 13.200A2.600 2.600 0 0 1 1 18.400ZM-20 30L-1 27.400A3 3 0 0 1-1 33.400ZM-13 44L0 41.800A2.600 2.600 0 0 1 0 47Z"/></g>',   /* drawn for the app */
  footlap:'<g transform="translate(0,2.5)"><g transform="translate(8.29,25.70) rotate(290.0) scale(0.72,0.72)"><path stroke-width="2.1" d="M-.35 -1.05 L.4 -.95"/><path stroke-width="1.65" d="M.4 -.7 Q.6 .3 .15 1.3"/><path stroke-width="2.0" d="M.05 1.5 L.08 1.6"/><path stroke-width="1.0" d="M-.75 -2.95 v.05"/><path stroke-width="0.68" d="M.1 -3.15 h.01"/><path stroke-width="0.6" d="M.75 -2.95 h.01"/><path stroke-width="0.52" d="M1.25 -2.55 h.01"/><path stroke-width="0.46" d="M1.6 -2.0 h.01"/></g><g transform="translate(2.27,23.10) rotate(322.0) scale(-0.72,0.72)"><path stroke-width="2.1" d="M-.35 -1.05 L.4 -.95"/><path stroke-width="1.65" d="M.4 -.7 Q.6 .3 .15 1.3"/><path stroke-width="2.0" d="M.05 1.5 L.08 1.6"/><path stroke-width="1.0" d="M-.75 -2.95 v.05"/><path stroke-width="0.68" d="M.1 -3.15 h.01"/><path stroke-width="0.6" d="M.75 -2.95 h.01"/><path stroke-width="0.52" d="M1.25 -2.55 h.01"/><path stroke-width="0.46" d="M1.6 -2.0 h.01"/></g><g transform="translate(1.21,16.63) rotate(354.0) scale(0.72,0.72)"><path stroke-width="2.1" d="M-.35 -1.05 L.4 -.95"/><path stroke-width="1.65" d="M.4 -.7 Q.6 .3 .15 1.3"/><path stroke-width="2.0" d="M.05 1.5 L.08 1.6"/><path stroke-width="1.0" d="M-.75 -2.95 v.05"/><path stroke-width="0.68" d="M.1 -3.15 h.01"/><path stroke-width="0.6" d="M.75 -2.95 h.01"/><path stroke-width="0.52" d="M1.25 -2.55 h.01"/><path stroke-width="0.46" d="M1.6 -2.0 h.01"/></g><g transform="translate(0.90,10.09) rotate(386.0) scale(-0.72,0.72)"><path stroke-width="2.1" d="M-.35 -1.05 L.4 -.95"/><path stroke-width="1.65" d="M.4 -.7 Q.6 .3 .15 1.3"/><path stroke-width="2.0" d="M.05 1.5 L.08 1.6"/><path stroke-width="1.0" d="M-.75 -2.95 v.05"/><path stroke-width="0.68" d="M.1 -3.15 h.01"/><path stroke-width="0.6" d="M.75 -2.95 h.01"/><path stroke-width="0.52" d="M1.25 -2.55 h.01"/><path stroke-width="0.46" d="M1.6 -2.0 h.01"/></g><g transform="translate(6.25,6.30) rotate(418.0) scale(0.72,0.72)"><path stroke-width="2.1" d="M-.35 -1.05 L.4 -.95"/><path stroke-width="1.65" d="M.4 -.7 Q.6 .3 .15 1.3"/><path stroke-width="2.0" d="M.05 1.5 L.08 1.6"/><path stroke-width="1.0" d="M-.75 -2.95 v.05"/><path stroke-width="0.68" d="M.1 -3.15 h.01"/><path stroke-width="0.6" d="M.75 -2.95 h.01"/><path stroke-width="0.52" d="M1.25 -2.55 h.01"/><path stroke-width="0.46" d="M1.6 -2.0 h.01"/></g><g transform="translate(12.00,3.15) rotate(450.0) scale(-0.72,0.72)"><path stroke-width="2.1" d="M-.35 -1.05 L.4 -.95"/><path stroke-width="1.65" d="M.4 -.7 Q.6 .3 .15 1.3"/><path stroke-width="2.0" d="M.05 1.5 L.08 1.6"/><path stroke-width="1.0" d="M-.75 -2.95 v.05"/><path stroke-width="0.68" d="M.1 -3.15 h.01"/><path stroke-width="0.6" d="M.75 -2.95 h.01"/><path stroke-width="0.52" d="M1.25 -2.55 h.01"/><path stroke-width="0.46" d="M1.6 -2.0 h.01"/></g><g transform="translate(17.75,6.30) rotate(482.0) scale(0.72,0.72)"><path stroke-width="2.1" d="M-.35 -1.05 L.4 -.95"/><path stroke-width="1.65" d="M.4 -.7 Q.6 .3 .15 1.3"/><path stroke-width="2.0" d="M.05 1.5 L.08 1.6"/><path stroke-width="1.0" d="M-.75 -2.95 v.05"/><path stroke-width="0.68" d="M.1 -3.15 h.01"/><path stroke-width="0.6" d="M.75 -2.95 h.01"/><path stroke-width="0.52" d="M1.25 -2.55 h.01"/><path stroke-width="0.46" d="M1.6 -2.0 h.01"/></g><g transform="translate(23.10,10.09) rotate(514.0) scale(-0.72,0.72)"><path stroke-width="2.1" d="M-.35 -1.05 L.4 -.95"/><path stroke-width="1.65" d="M.4 -.7 Q.6 .3 .15 1.3"/><path stroke-width="2.0" d="M.05 1.5 L.08 1.6"/><path stroke-width="1.0" d="M-.75 -2.95 v.05"/><path stroke-width="0.68" d="M.1 -3.15 h.01"/><path stroke-width="0.6" d="M.75 -2.95 h.01"/><path stroke-width="0.52" d="M1.25 -2.55 h.01"/><path stroke-width="0.46" d="M1.6 -2.0 h.01"/></g><g transform="translate(22.79,16.63) rotate(546.0) scale(0.72,0.72)"><path stroke-width="2.1" d="M-.35 -1.05 L.4 -.95"/><path stroke-width="1.65" d="M.4 -.7 Q.6 .3 .15 1.3"/><path stroke-width="2.0" d="M.05 1.5 L.08 1.6"/><path stroke-width="1.0" d="M-.75 -2.95 v.05"/><path stroke-width="0.68" d="M.1 -3.15 h.01"/><path stroke-width="0.6" d="M.75 -2.95 h.01"/><path stroke-width="0.52" d="M1.25 -2.55 h.01"/><path stroke-width="0.46" d="M1.6 -2.0 h.01"/></g><g transform="translate(21.73,23.10) rotate(578.0) scale(-0.72,0.72)"><path stroke-width="2.1" d="M-.35 -1.05 L.4 -.95"/><path stroke-width="1.65" d="M.4 -.7 Q.6 .3 .15 1.3"/><path stroke-width="2.0" d="M.05 1.5 L.08 1.6"/><path stroke-width="1.0" d="M-.75 -2.95 v.05"/><path stroke-width="0.68" d="M.1 -3.15 h.01"/><path stroke-width="0.6" d="M.75 -2.95 h.01"/><path stroke-width="0.52" d="M1.25 -2.55 h.01"/><path stroke-width="0.46" d="M1.6 -2.0 h.01"/></g><g transform="translate(15.71,25.70) rotate(610.0) scale(0.72,0.72)"><path stroke-width="2.1" d="M-.35 -1.05 L.4 -.95"/><path stroke-width="1.65" d="M.4 -.7 Q.6 .3 .15 1.3"/><path stroke-width="2.0" d="M.05 1.5 L.08 1.6"/><path stroke-width="1.0" d="M-.75 -2.95 v.05"/><path stroke-width="0.68" d="M.1 -3.15 h.01"/><path stroke-width="0.6" d="M.75 -2.95 h.01"/><path stroke-width="0.52" d="M1.25 -2.55 h.01"/><path stroke-width="0.46" d="M1.6 -2.0 h.01"/></g><path stroke-width="2.3" d="M15 10.6 H10.2 L9.7 15.2 Q11 14.2 12.6 14.3 Q15.6 14.8 15.5 17.6 Q15.2 20.7 12 20.6 Q10.2 20.6 9.1 19.6"/></g>',   /* drawn for the app */
  walker:'<g transform="translate(-.4,4.8) scale(1.02)"><path stroke-width="4.8" d="M13.6 3.9h.01"/><path stroke-width="2.9" d="M12.4 8.4 11.4 12.6"/><path stroke-width="2.6" d="M11.4 12.8 14 15.8 14.6 20M11.3 12.8 10.1 16.6 7.3 19.8"/><path stroke-width="1.9" d="M12.4 8.5 14.8 10.9 17.3 11.5M12 8.5 9.4 10.1 8.6 13"/><path stroke-width="1.1" d="M2.5 23.6Q12 21.3 21.5 23.6"/></g>',   /* drawn for the app */
  star:'<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  hop:'<path d="M4.6 20.5s-2.6-2.6-2.6-4.7a2.6 2.6 0 0 1 5.2 0c0 2.1-2.6 4.7-2.6 4.7zM12 20.5s-2.6-2.6-2.6-4.7a2.6 2.6 0 0 1 5.2 0c0 2.1-2.6 4.7-2.6 4.7zM19.4 20.5s-2.6-2.6-2.6-4.7a2.6 2.6 0 0 1 5.2 0c0 2.1-2.6 4.7-2.6 4.7z"/><circle cx="4.6" cy="15.8" r=".7"/><circle cx="12" cy="15.8" r=".7"/><circle cx="19.4" cy="15.8" r=".7"/><path d="M5 11.2C6.5 5.5 10 5.5 11.6 11.2M12.4 11.2C14 5.5 17.5 5.5 19 11.2" stroke-dasharray="1.5 2"/>',
  sign:'<path d="M4 21l6.2-13h3.6L20 21z"/><path d="M12 10.5v2M12 15v2M12 19v1.5"/><circle cx="18" cy="5" r="2.2"/><path d="M3 21h18"/>',
  cup:'<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3M12 14v4M8 20h8"/>',
  city:'<path d="M3 21V11h5v10M8 21V4h7v17M15 21v-8h6v8M3 21h18"/><path d="M10.5 8h2M10.5 12h2M10.5 16h2"/>',
  moon:'<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/><path d="M15 5v3M13.5 6.5h3"/>',
  cal:'<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4M9 15l2 2 4-4"/>',
  wall:'<g stroke-width="2.5"><rect x="1.6" y="9.6" width="4.6" height="5.4" rx="2"/><path d="M5.6 6.3c0-1.8 1.4-3.1 3.1-3.1h1.6c2.1 0 3.7 1.8 3.7 4v3.6c0 2.1-1.7 3.9-3.7 3.9H8.7a3.1 3.1 0 0 1-3.1-3.1z"/><rect x="17.8" y="9.6" width="4.6" height="5.4" rx="2"/><path d="M18.4 6.3c0-1.8-1.4-3.1-3.1-3.1h-1.6c-2.1 0-3.7 1.8-3.7 4v3.6c0 2.1 1.7 3.9 3.7 3.9h1.6a3.1 3.1 0 0 0 3.1-3.1z"/></g>',
  car:'<path d="M2 17c0-1.5 1.3-2.4 3.2-3l5.4-1.6 2.6-3.1h3l1.6 3.2 3.4.8c1.2.3 1.8 1.1 1.8 2.5V17z"/><path d="M18.4 12.7l1.3-4.3h1.9"/><path d="M2 17h2.6M9.6 17h5M19.4 17H22"/><circle cx="7.2" cy="17.4" r="2.1"/><circle cx="17" cy="17.4" r="2.1"/>',
  wheel:'<rect x="4" y="2.6" width="16" height="2.4" rx=".9"/><path d="M11 5h2l.8 6c1.2.5 1.7 1.6 1.7 3.4V18h-7v-3.6c0-1.8.5-2.9 1.7-3.4z"/><rect x="4.4" y="6.6" width="3.2" height="5" rx=".9"/><rect x="16.4" y="6.6" width="3.2" height="5" rx=".9"/><rect x="3.9" y="13.6" width="3.8" height="5.8" rx="1"/><rect x="16.3" y="13.6" width="3.8" height="5.8" rx="1"/><path d="M7.6 9h3.6M12.8 9h3.6M7.7 16.5h1.6M14.7 16.5h1.6"/><rect x="5" y="20.4" width="14" height="2" rx=".9"/><circle cx="12" cy="13.6" r="1.3"/>',
  gt:'<path d="M2.5 4.8h19M2.5 3.6v3.6M21.5 3.6v3.6M8 4.8v3.4M16 4.8v3.4"/><path d="M6.5 8.6h11l1.8 4H4.7z"/><path d="M3 12.6h18l.5 5.4H2.5z"/><path d="M5 15.2h3.6M15.4 15.2H19"/><rect x="1.5" y="13.6" width="2.4" height="6" rx=".8"/><rect x="20.1" y="13.6" width="2.4" height="6" rx=".8"/><path d="M8.5 20.5h7"/>',
  oval:'<ellipse cx="12" cy="12" rx="9" ry="5.5"/><ellipse cx="12" cy="12" rx="4.6" ry="2.1"/>',
  flag:'<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3M12 14v4M8 20h8"/><path d="M3.2 2.4l.9 2.2 2.2.9-2.2.9-.9 2.2-.9-2.2-2.2-.9 2.2-.9z"/><path d="M20.3 8l.7 1.7 1.7.7-1.7.7-.7 1.7-.7-1.7-1.7-.7 1.7-.7z"/><circle cx="4.6" cy="18.6" r=".9"/><circle cx="19.4" cy="18.6" r=".9"/>',
  three:'<circle cx="9" cy="10" r="4.5"/><circle cx="15" cy="10" r="4.5"/><circle cx="12" cy="15" r="4.5"/>',
  two:'<circle cx="9" cy="12" r="5"/><circle cx="15" cy="12" r="5"/>',
  globe:'<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c3 3 3 14 0 17M12 3.5c-3 3-3 14 0 17"/>',
  leaf:'<g stroke-width="2.3"><rect x="2.2" y="9.6" width="19.6" height="3" rx="1.3"/><path d="M4 12.6V20M20 12.6V20"/></g><path d="M2 20h20" stroke-width="1.6"/><path d="M6.3 9.6v3M11 9.6v3M15.7 9.6v3" stroke-width="1.3"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>',
  waves:'<path d="M3 8c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 13c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 18c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/>',
  hills:'<path d="M2 19l6-9 4 5 3-4 7 8z"/><circle cx="16" cy="6" r="2"/>',
  grid:'<rect x="4" y="4" width="16" height="16"/><path d="M4 9.3h16M4 14.7h16M9.3 4v16M14.7 4v16"/>',
  stockcar:'<path d="M2 16.6V14l2.6-1.3 3.6-.5 1.9-3.6h6.2l2.3 3.6 3.4.8v3.6z"/><path d="M11.1 9.9L9.7 12.2H17l-1.4-2.3z"/><path d="M20.2 12.6V10h1.8"/><path d="M2 16.6h2.6M9.6 16.6h5.2M19.2 16.6H22"/><circle cx="7" cy="17" r="2.1"/><circle cx="17" cy="17" r="2.1"/>',
  globe2:'<g transform="rotate(20 12 12)"><circle cx="12" cy="12" r="8.6"/><path d="M12 3.4c-3.6 3-3.6 14.2 0 17.2M12 3.4c3.6 3 3.6 14.2 0 17.2M3.4 12h17.2M4.9 7.7c4.6 2 9.6 2 14.2 0M4.9 16.3c4.6-2 9.6-2 14.2 0"/></g><path d="M8 22h8"/>',
  fl:'<circle cx="12" cy="12" r="5.2"/><path d="M20.4 12.0L23.6 12.0M17.94 17.94L20.2 20.2M12.0 20.4L12.0 23.6M6.06 17.94L3.8 20.2M3.6 12.0L0.4 12.0M6.06 6.06L3.8 3.8M12.0 3.6L12.0 0.4M17.94 6.06L20.2 3.8"/>',
  tx:'<path d="M2.5,17 C4.5,15.8 6,14.9 7.5,14.5 C8,8.5 10,6.2 12.1,6.1 C14.3,6 16.3,8.3 16.8,14 C18.5,12.8 20.2,11.3 21.7,9.3"/><path d="M2.5,17 C5,18.6 9,18.6 13,17.6 C16,16.8 18.5,15 21.7,9.3"/><path d="M13.2,8.3 C14.8,9.3 14.6,11.5 12.9,12.1"/>',
  ca:'<path d="M4.2 2.8H11.6V8.6L20.6 17.4L19.6 20.6L15.6 21.6L12.6 20L10.4 18.2L8.4 15.4L6.6 12L5.2 8.4L4.2 5.2Z"/>',
  peach:'<path d="M6.2 9.6c-3.2 0-5.1 2.5-5.1 5.2 0 2.6 2 4.5 5.1 4.5s5.1-1.9 5.1-4.5c0-2.7-1.9-5.2-5.1-5.2z"/><path d="M6.2 9.6c-.7 2.4 0 6.4 0 9.7"/><path d="M6.2 9.4c.3-1.6 1.5-2.6 3.1-2.8-.1 1.5-1.2 2.7-3.1 2.8z"/><path d="M12.5 3H19.6L21 10L21.6 15L20.9 19.4H17.2L17.4 22H16.2L15.8 20.4L14.6 20.6L14.5 21.9L13.3 21.6L12.9 19.6Z"/><path d="M16.4 7.5L16.81 8.63L18.02 8.67L17.07 9.42L17.4 10.58L16.4 9.9L15.4 10.58L15.73 9.42L14.78 8.67L15.99 8.63Z"/>',
  tri:'<path d="M3 11.5c0-3.4 3.2-5.6 7.4-5.6h6.2c3 0 5.4 1.9 5.4 4.7 0 2.2-1.3 3.7-3.4 4.6l-3.6 1.6c-1.7.7-3.6.7-5.3 0L6 16C4 15.1 3 13.7 3 11.5z"/><g transform="translate(12 11.2) scale(.55) translate(-12 -11.2)"><path d="M3 11.5c0-3.4 3.2-5.6 7.4-5.6h6.2c3 0 5.4 1.9 5.4 4.7 0 2.2-1.3 3.7-3.4 4.6l-3.6 1.6c-1.7.7-3.6.7-5.3 0L6 16C4 15.1 3 13.7 3 11.5z"/></g><path d="M8 20.5h8"/>',
  van:'<g transform="rotate(-20 12 12)"><ellipse cx="12" cy="8" rx="5" ry="4.3"/><path d="M9.2 8.9c.7-1.6 2.5-2.6 4.4-2.3" stroke-width="1.4"/><path d="M12 12.1v9.3" stroke-width="2.4"/></g>',
  clock:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/>'
};
/* stamps are ink on paper: blue for a first visit, red for a return, violet for a regular, teal for the specials */
const PP_INK={b:"#2F5FA8",s:"#B23A32",g:"#6A3FA0",x:"#1D6B73",z:"#A87712"};
const PP_MON=["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"];
const ppDate=ms=>{ const d=new Date(ms); return d.getDate()+" "+PP_MON[d.getMonth()]+" "+d.getFullYear(); };
const PP_TILT=0;   /* degrees of random hand-stamp tilt (0 = every stamp sits straight; set 8 to bring the tilt back) */
function ppRot(id){ if(!PP_TILT) return 0; let h=7; for(const c of String(id)) h=(h*31+c.charCodeAt(0))%997; return (h%(2*PP_TILT+1))-PP_TILT; }
/* the date goes into the ring's bottom wording ("EVERY DAY · 16 NOV 2026"): fit the text to the arc by shrinking the size and spacing */
const ppBotText=(bot,o)=>o.date?bot+" · "+ppDate(o.date):bot;
const ppBotFit=(txt,arc,base,ls)=>{ let fs=base, sp=ls; const w=(f,l)=>txt.length*(f*.64+l); while(w(fs,sp)>arc&&sp>.3) sp=Math.max(.3,sp-.2); while(w(fs,sp)>arc&&fs>5.6) fs-=.2; return {fs:fs.toFixed(1),sp:sp.toFixed(1)}; };
const ppFs=(txt,len)=>Math.max(6.4,Math.min(12.5,len/(txt.length*0.74)));
function ppOutline(t,size,sw){ const b=trackBox(t), sc=Math.min(size/b[2],size/b[3]); return `viewBox="${b.join(" ")}"><path d="${t.path}" fill="none" stroke="${sw.c}" stroke-width="${(sw.w/sc).toFixed(1)}" stroke-linejoin="round" stroke-linecap="round"/>`; }
let ppUid=0;
function ppFilter(u,rough){ return rough?`<filter id="st${u}f" x="-4%" y="-4%" width="108%" height="108%"><feTurbulence type="fractalNoise" baseFrequency="0.75" numOctaves="1" seed="${(u%37)+2}" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -4 3.25" result="m"/><feComposite in="SourceGraphic" in2="m" operator="in" result="c"/><feDisplacementMap in="c" in2="n" scale="1.5" xChannelSelector="R" yChannelSelector="G"/></filter>`:""; }
/* ---------------- series stamps: a two-colour bezel stamp per series (IMSA first) ----------------
   The centre is a halftone map of North America with a dot on every venue of the series; a venue you have checked
   in at is filled amber, so the stamp doubles as a progress map. Coastlines: Natural Earth (public domain),
   simplified, as [lon,lat] rings (mainland United States, then southern Canada). */
const PP_SERIES={
  imsa:{champ:"imsa",kind:"tour",band:true,bandInk:"#7A1612",ink:"#4A0E0B",acc:"#EB1B24",top:"IMSA GRAND TOUR",bot:"EVERY VENUE",w:102,g:113,size:9.2,space:1.9},
  sportscar:{kind:"art",art:"protocar",mode:"orig",w:110,g:108,band:true,bandInk:"#B3261E",ink:"#1B1B1F",acc:"#B3261E",top:"SPORTS CAR FAN",bot:"IMSA WEEKEND",size:9.2,space:2.2},
  openwheel:{kind:"art",art:"openwheel",mode:"orig",w:112,g:103,band:true,bandInk:"#7A1612",ink:"#4A0E0B",acc:"#C23B22",top:"OPEN WHEEL",bot:"INDYCAR WEEKEND",size:9.2,space:2.2},
  gtwca:{kind:"art",art:"gt",w:56,g:124,band:true,bandInk:"#1B2A6B",ink:"#1B2A6B",acc:"#C8202A",top:"GT WORLD AMERICA",bot:"GT FAN",size:8.8,space:1.6},
  nascar:{kind:"art",art:"sign",w:84,g:122,band:true,bandInk:"#2F6F3E",ink:"#1F4A2C",acc:"#C28A00",top:"NASCAR",bot:"STOCK CAR WEEKEND",size:10.5,space:2.6},
  endcup:{kind:"art",art:"stopwatch",w:70,g:115,band:true,bandInk:"#2F6F7A",ink:"#1F4F5A",acc:"#C98400",top:"IMSA ENDURANCE CUP",bot:"6 TO 24 HOURS",size:9.2,space:1.9},
  triple:{kind:"triart",band:true,bandInk:"#C98400",bandText:"#1E2238",ink:"#1E2238",acc:"#C98400",top:"ENDURANCE TRIPLE",bot:"10 TO 24 HOURS",size:9.2,space:1.9},
  hopper:{kind:"hopper",mode:"orig",band:true,bandInk:"#C28A00",ink:"#6B4A00",acc:"#6B4A00",top:"TRACK HOPPER",bot:"3 TRACKS",size:9.2,space:2.2},
  tripper:{kind:"bus",band:true,bandInk:"#8A2B22",ink:"#6E2019",acc:"#C28A00",top:"ROAD TRIPPER",bot:"6 TRACKS",size:9.2,space:2.2},
  grand:{kind:"deca",ink:"#23356E",acc:"#23356E",top:"THE GRAND TOURER",bot:"10 TRACKS VISITED"},
  wkend:{kind:"days",band:true,bandInk:"#1B5E5A",ink:"#134B48",acc:"#C28A00",top:"FULL WEEKEND",bot:"EVERY DAY",size:9.2,space:2.2},
  street:{kind:"art",art:"gloves",w:76,g:108,band:true,bandInk:"#23406B",ink:"#1B2F52",acc:"#D9622B",top:"STREET FIGHTER",bot:"2 STREET CIRCUITS",size:8.6,space:1.9},
  jungle:{kind:"art",art:"skyline",w:108,g:106,band:true,bandInk:"#23406B",ink:"#1B2F52",acc:"#D9622B",top:"CONCRETE JUNGLE",bot:"ALL FOUR CIRCUITS",size:8.6,space:1.7},
  sunshine:{kind:"sunart",art:"sun",w:72,g:108,dots:["daytona","sebring","st-petersburg"],band:true,bandInk:"#1F7A8C",ink:"#175F6D",acc:"#E0A100",top:"SUNSHINE STATE",bot:"3 FLORIDA CIRCUITS",size:8.8,space:1.9},
  lonestar:{kind:"sunart",art:"hat",w:78,g:98,dots:["cota","arlington"],dy:110,band:true,bandInk:"#6B4A2A",ink:"#4A3018",acc:"#E0A100",top:"LONE STAR",bot:"TEXAS",size:9.2,space:2.4},
  lakes:{kind:"sunart",art:"ship",w:96,g:95,waves:true,cheese:true,dots:["road-america","detroit","mid-ohio"],dy:112,band:true,bandInk:"#1F4E79",ink:"#173B5C",acc:"#E0A100",top:"GREAT LAKES LOOP",bot:"WI · MI · OH",size:8.6,space:1.7},
  golden:{kind:"sunart",art:"bear",w:92,g:108,stars:true,dots:["long-beach","laguna-seca","sonoma"],dy:57,band:true,bandInk:"#C28A00",bandText:"#4A3200",ink:"#4A3200",acc:"#B23A2A",top:"GOLDEN STATE",bot:"CALIFORNIA",size:9.2,space:2.2},
  peach:{kind:"bama",band:true,bandInk:"#C2553A",ink:"#8C3A26",acc:"#1F5E4A",top:"PEACH AND BAMA",bot:"GEORGIA · ALABAMA",size:8.8,space:1.8},
  border:{kind:"art",art:"leaf",w:62,g:112,band:true,bandInk:"#9C2B2B",ink:"#7A2020",acc:"#E0A100",top:"OH CANADA",bot:"MOSPORT, ONTARIO",size:10.5,space:2.4},
  first:{kind:"cherries",band:true,bandInk:"#9B1C16",ink:"#7A1612",acc:"#C98400",top:"FIRST STAMP",bot:"FIRST CHECK-IN",size:9.2,space:2.2},
  zones:{kind:"art",art:"gmtwatch",mode:"orig",w:80,g:128,band:true,bandInk:"#C98400",ink:"#6B4A00",acc:"#C98400",top:"TIME ZONE TRAVELER",bot:"3 TIME ZONES",size:8.2,space:1.5},
  marathon:{kind:"pistons",band:true,bandInk:"#C28A00",bandText:"#2B2A20",ink:"#2B2A20",acc:"#B23A2A",top:"4 BANGER",bot:"ALL FOUR DAYS",size:10.5,space:2.6},
  ten:{kind:"deca",mode:"weekends",mid:"10",midSize:21,ink:"#3E2A63",acc:"#3E2A63",top:"TEN WEEKENDS",bot:"10 RACE WEEKENDS"},
  season:{kind:"ticket",ink:"#7A5A00",acc:"#C28A00",top:"SEASON TICKET",bot:"25 RACE WEEKENDS"},
  banks:{kind:"art",art:"angle",w:80,g:106,band:true,bandInk:"#2B5D8A",ink:"#1D4263",acc:"#C98400",top:"HIGH BANKS",bot:"DAYTONA · PHOENIX · INDY",size:9.2,space:2.2},
  double:{kind:"art",art:"bill",w:96,g:101,band:true,bandInk:"#2F6F3E",ink:"#1F4A2C",acc:"#E0A100",top:"DOUBLE BILL",bot:"TWO SERIES, ONE DAY",size:9.2,space:2.2},
  lemans:{kind:"art",art:"clock24",mode:"orig",w:86,g:128,band:true,bandInk:"#27408B",ink:"#1B2A66",acc:"#C28A00",top:"CIRCUIT DE LA SARTHE",bot:"FRANCE",size:9,space:2},
  brickyard:{kind:"brickoval",art:"brick",ids:["indianapolis-oval"],band:true,bandInk:"#9B3A22",ink:"#6E2616",acc:"#C28A00",top:"THE BRICKYARD",bot:"INDIANAPOLIS",size:10,space:2.2},
  greenhell:{kind:"art",art:"goblin",w:84,g:122,band:true,bandInk:"#1F5A34",ink:"#143D23",acc:"#C28A00",top:"GREEN HELL",bot:"NÜRBURGRING",size:10.5,space:2.4},
  monaco:{kind:"art",art:"roulette",w:86,g:110,band:true,bandInk:"#B3262B",ink:"#7A1519",acc:"#C28A00",top:"MONTE CARLO",bot:"MONACO",size:10.5,space:2.6},
  triplecrown:{kind:"crownout",art:"crown",ids:["monaco","indianapolis-oval","le-mans"],band:true,bandInk:"#C28A00",bandText:"#2B2A20",ink:"#2B2A20",acc:"#B23A2A",top:"TRIPLE CROWN",bot:"MONTE CARLO · INDY · LE MANS",size:9,space:1.8},
  italian:{kind:"sunart",art:"minis",w:88,g:98,tricolor:true,dots:["monza","imola","misano","mugello"],dy:111,band:true,bandInk:"#2F7A4B",ink:"#1F5233",acc:"#C8202A",top:"ITALIAN JOB",bot:"4 CIRCUITS",size:10,space:2.4},
  risingsun:{kind:"sunart",art:"fuji",w:76,g:100,dots:["suzuka","fuji","motegi"],dy:112,band:true,bandInk:"#BC002D",ink:"#8A0020",acc:"#BC002D",top:"RISING SUN",bot:"JAPAN",size:11,space:2.8},
  iberian:{kind:"sunart",art:"torero",w:46,g:104,cape:true,dots:["barcelona-catalunya","portimao","jerez","aragon"],dy:112,band:true,bandInk:"#B3262B",ink:"#7A1519",acc:"#B3262B",top:"IBERIAN TOUR",bot:"SPAIN · PORTUGAL",size:9.6,space:2},
  desert:{kind:"sunart",art:"camel",w:92,g:98,dots:["bahrain","jeddah","lusail","yas-marina"],dy:112,band:true,bandInk:"#B8873A",ink:"#6B4A1B",acc:"#B23A2A",top:"DESERT RUN",bot:"THE GULF",size:10.5,space:2.6},
  downunder:{kind:"sunart",art:"kangaroo",w:84.7,g:97,dots:["phillip-island","bathurst","adelaide-parklands","sydney-motorsport-park","queensland-raceway","the-bend","hidden-valley"],dy:109,band:true,bandInk:"#1F6B4A",ink:"#14472F",acc:"#C28A00",top:"DOWN UNDER",bot:"AUSTRALIA",size:10.5,space:2.6},
  asiarun:{kind:"sunart",art:"dragon",w:41.0,g:99,dots:["buriram","shanghai","sepang","mandalika","marina-bay"],dy:111,band:true,bandInk:"#B3262B",ink:"#7A1618",acc:"#C28A00",top:"ASIA RUN",bot:"FAR EAST",size:11,space:2.8},
  tourdefrance:{kind:"sunart",art:"cyclist",w:54.5,g:99,dots:["le-mans","paul-ricard","magny-cours","le-mans-bugatti"],dy:111,band:true,bandInk:"#D4B400",ink:"#7A6600",acc:"#1B4F9C",top:"TOUR DE FRANCE",bot:"FRENCH CIRCUITS",size:9.4,space:2},
  centraleurope:{kind:"sunart",art:"cablecar",w:69.9,g:99,dots:["red-bull-ring","hungaroring","brno","sachsenring"],dy:111,band:true,bandInk:"#2F6F7A",ink:"#1F4F5A",acc:"#C28A00",top:"CENTRAL EUROPE",bot:"THE ALPS",size:9.4,space:2},
  lowcountries:{kind:"sunart",art:"windmill",w:50.8,g:99,dots:["zandvoort","assen","spa-francorchamps"],dy:111,band:true,bandInk:"#E07B00",ink:"#8A4A00",acc:"#1B4F9C",top:"LOW COUNTRIES",bot:"BENELUX",size:10,space:2.2},
  latin:{kind:"sunart",art:"llama",w:52,g:100,dots:["interlagos","mexico-city","buenos-aires","goiania"],dy:112,band:true,bandInk:"#1E7B74",ink:"#14514C",acc:"#C28A00",top:"LATIN LAP",bot:"SOUTH AMERICA · MEXICO",size:10.5,space:2.4},
  roundclock:{kind:"art",art:"r24",w:90,g:125,band:true,bandInk:"#B83A26",ink:"#7A2416",acc:"#C28A00",top:"ROUND THE CLOCK",bot:"24 HOURS",size:9.6,space:2.2},
  b2b:{kind:"art",art:"b2b",mode:"ink",w:86,g:112,band:true,bandInk:"#5B3F8C",ink:"#3E2A63",acc:"#C98400",top:"BACK TO BACK",bot:"TWO YEARS RUNNING",size:9.6,space:2.1},
  pitcrew:{kind:"art",art:"pit",w:104,g:132,band:true,bandInk:"#2F8F78",ink:"#2A5F52",acc:"#C28A00",top:"PIT CREW",bot:"WITH A FRIEND",size:11,space:2.6},
  called:{kind:"art",art:"called",w:52,g:124,band:true,bandInk:"#C28A00",bandText:"#2B2A20",ink:"#2B2A20",acc:"#B23A2A",top:"CALLED IT",bot:"RIGHT WINNER",size:11,space:2.6},
  perfect:{kind:"art",art:"perfect",w:62,g:124,band:true,bandInk:"#C28A00",bandText:"#2B2A20",ink:"#2B2A20",acc:"#B23A2A",top:"PERFECT PODIUM",bot:"ALL THREE RIGHT",size:9.6,space:2.1},
  trifecta:{kind:"board",band:true,bandInk:"#C28A00",bandText:"#2B2A20",ink:"#2B2A20",acc:"#B23A2A",top:"SERIES TRIFECTA",bot:"ANY THREE SERIES",size:9.2,space:2},
  wec:{champ:"wec",kind:"img",art:"wec",w:98,g:108,band:true,bandInk:"#1F5FA8",ink:"#143E72",acc:"#C28A00",top:"WEC",bot:"WORLD ENDURANCE",size:12,space:3},
  motogp:{champ:"motogp",kind:"art",art:"moto",w:92,g:115,band:true,bandInk:"#1D1D22",ink:"#1D1D22",acc:"#D8312B",top:"MOTOGP",bot:"GRAND PRIX WEEKEND",size:11,space:2.4},
  f1sprint:{kind:"art",art:"runner",mode:"ink",w:84,g:112,band:true,bandInk:"#B3262B",ink:"#7A1519",acc:"#C28A00",top:"SPRINT WEEKEND",bot:"FORMULA 1",size:9.6,space:2.2},
  f1street:{kind:"art",art:"manhole",w:84,g:122,band:true,bandInk:"#B3262B",ink:"#7A1519",acc:"#C28A00",top:"STREET LEGAL",bot:"F1 STREETS",size:10.5,space:2.4},
  f1night:{kind:"art",art:"lamp",w:74,g:122,band:true,bandInk:"#1B2A6B",ink:"#141F52",acc:"#E0A100",top:"UNDER THE LIGHTS",bot:"NIGHT RACES",size:9.6,space:2},
  f1classic:{kind:"sunart",art:"vcar",w:104,g:90,dots:["silverstone","monza","monaco","suzuka"],dy:104,band:true,bandInk:"#1F5A34",ink:"#143D23",acc:"#C28A00",top:"THE CLASSICS",bot:"FORMULA 1",size:10.5,space:2.6},
  f1americas:{kind:"art",art:"americas",w:66,g:126,band:true,bandInk:"#2B4C7E",ink:"#1D3558",acc:"#C8202A",top:"AMERICAS SWING",bot:"FORMULA 1",size:10,space:2.2},
  f1finale:{kind:"art",art:"wrap",w:80,g:118,band:true,bandInk:"#2B2A20",ink:"#2B2A20",acc:"#C28A00",top:"SEASON FINALE",bot:"ABU DHABI",size:10.5,space:2.4},
  threeseries:{kind:"art",art:"three",w:78,g:119,band:true,bandInk:"#2F6F3E",ink:"#1F4A2C",acc:"#C28A00",top:"THREE-SERIES SUNDAY",bot:"CUP · O'REILLY · TRUCKS",size:8.4,space:1.6},
  tracktypes:{kind:"dolls",w:104,g:114,band:true,bandInk:"#2F6F3E",ink:"#1F4A2C",acc:"#C28A00",top:"TRACK TYPES",bot:"SHORT · MID · SUPER",size:10,space:2.2},
  d500:{kind:"art",art:"speedcar",w:112,g:104,band:true,bandInk:"#2B2A20",bandText:"#E8C25A",ink:"#2B2A20",acc:"#C28A00",top:"DAYTONA 500",bot:"THE GREAT AMERICAN RACE",size:10.5,space:2.4},
  crown:{kind:"sunart",art:"hat2",w:84,g:101,dots:["daytona-oval","charlotte","darlington","indianapolis-oval"],dy:112,band:true,bandInk:"#2B2A20",bandText:"#E8C25A",ink:"#2B2A20",acc:"#C28A00",top:"CROWN JEWELS",bot:"NASCAR'S BIG FOUR",size:10,space:2.2},
  shorttrack:{kind:"sunart",art:"mile",w:46,g:101,dots:["bristol","martinsville","richmond"],dy:112,band:true,bandInk:"#A83225",ink:"#701C14",acc:"#C28A00",top:"SHORT TRACK SHOWDOWN",bot:"THREE OF FIVE",size:8.4,space:1.6},
  superspeed:{kind:"sunart",art:"send",w:104,g:90,dots:["daytona-oval","talladega"],dy:104,band:true,bandInk:"#1F3A5F",ink:"#14253F",acc:"#C28A00",top:"SUPERSPEEDWAY",bot:"TWO OF THREE",size:9.4,space:1.8},
  roadringers:{kind:"sunart",art:"cone",w:62,g:98,dots:["cota-nascar","sonoma-nascar","watkins-glen-nascar"],dy:112,band:true,bandInk:"#2F6F7A",ink:"#1F4F5A",acc:"#C28A00",top:"ROAD COURSE RINGERS",bot:"THREE OF FOUR",size:8.8,space:1.7},
  titlefight:{kind:"art",art:"belt",w:112,g:106,band:true,bandInk:"#8E1F24",ink:"#5C1216",acc:"#C28A00",top:"TITLE FIGHT",bot:"HOMESTEAD-MIAMI",size:10.5,space:2.4},
  igtc:{champ:"igtc",kind:"art",art:"iglobe",w:100,g:130,band:true,bandInk:"#1F3A5F",ink:"#14253F",acc:"#C28A00",top:"GT CHALLENGE",bot:"INTERCONTINENTAL",size:10,space:2.2},
  gtwce:{champ:"gtwce",kind:"art",art:"gte",w:84,g:120,band:true,bandInk:"#1B2A6B",ink:"#1B2A6B",acc:"#C8202A",top:"GT WORLD EUROPE",bot:"GT FAN",size:9,space:1.8},
  gtwcasia:{champ:"gtwcasia",kind:"art",art:"gtasia",w:82,g:114,band:true,bandInk:"#1B2A6B",ink:"#1B2A6B",acc:"#C8202A",top:"GT WORLD ASIA",bot:"GT FAN",size:9,space:1.8},
  gtwcau:{champ:"gtwcau",kind:"art",art:"gtau",w:82,g:114,band:true,bandInk:"#1B2A6B",ink:"#1B2A6B",acc:"#C8202A",top:"GT WORLD AUSTRALIA",bot:"GT FAN",size:8.6,space:1.4},
  carrera:{kind:"art",art:"shifter",w:102,g:131,band:true,bandInk:"#1D1D22",ink:"#1D1D22",acc:"#C28A00",top:"CARRERA CUP",bot:"PORSCHE WEEKEND",size:9.2,space:2.2},
  supercup:{kind:"art",art:"supercup",mode:"orig",w:94,g:127,band:true,bandInk:"#1D1D22",ink:"#1D1D22",acc:"#8E1B1F",top:"PORSCHE SUPERCUP",bot:"SUPER FAN",size:9,space:1.8},
  feeder:{kind:"art",art:"feeder",mode:"orig",w:37.8,g:124,band:true,bandInk:"#3E90D6",ink:"#3E90D6",acc:"#1D1D22",top:"NEXT GENERATION",bot:"F2 AND F3",size:9,space:1.8},
  legends:{kind:"art",art:"old",w:50,g:122,band:true,bandInk:"#3A3F47",ink:"#1F2328",acc:"#C28A00",top:"HISTORIC RACING",bot:"VINTAGE WEEKEND",size:9,space:1.8},
  euro:{kind:"eustars",band:true,bandInk:"#C28A00",ink:"#6B4A00",acc:"#FFCC00",top:"EUROPEAN TOUR",bot:"3 TRACKS IN EUROPE",size:9.2,space:2},
  atlantic:{kind:"atlplane",art:"concorde",band:true,bandInk:"#2F4F8A",ink:"#1F3563",acc:"#B3262B",top:"ATLANTIC CROSSER",bot:"AMERICA · EUROPE",size:9.2,space:2},
  world:{kind:"sunart",art:"globe",w:72,g:99,contDots:3,dy:110,band:true,bandInk:"#2F6F3E",bandText:"#F3EAD2",ink:"#1F4A2C",acc:"#B23A2A",top:"WORLD TOUR",bot:"3 CONTINENTS",size:9.2,space:2.4},
  cathedrals:{kind:"sunart",art:"chapel",w:80,g:102,flags:true,dots:["spa-francorchamps","monza","silverstone","le-mans"],dy:112,band:true,bandInk:"#C28A00",bandText:"#2B2A20",ink:"#2B2A20",acc:"#B23A2A",top:"CATHEDRALS OF SPEED",bot:"4 EUROPEAN ICONS",size:9.2,space:2.2},
  f1:{match:/Formula 1/i,kind:"lights",band:true,bandInk:"#1D1D22",ink:"#1D1D22",acc:"#D0202A",top:"FORMULA 1",bot:"GRAND PRIX",size:9.5,space:1.6},
};
const PP_LAND=[[[-122.8,49],[-95.2,49],[-95.2,49.4],[-94.8,49.4],[-94.6,48.8],[-94.3,48.7],[-92.6,48.5],[-91.6,48.1],[-90.8,48.3],[-89.3,48.0],[-88.4,48.3],[-84.9,46.9],[-84.8,46.6],[-84.5,46.5],[-84.6,46.4],[-84.1,46.5],[-83.9,46.1],[-83.5,46.0],[-83.6,45.8],[-82.6,45.3],[-82.1,43.6],[-83.1,42.1],[-83.0,41.8],[-82.7,41.7],[-78.9,42.9],[-79.2,43.5],[-78.7,43.6],[-76.8,43.6],[-76.5,44.0],[-74.9,45.0],[-71.5,45.0],[-71.4,45.3],[-70.7,45.5],[-70.0,46.7],[-69.2,47.4],[-68.9,47.2],[-68.2,47.4],[-67.8,47.1],[-67.8,45.7],[-67.0,44.8],[-70.1,43.7],[-70.8,42.9],[-70.8,42.3],[-70.5,41.8],[-70.1,41.8],[-70.2,42.1],[-69.9,41.9],[-70.0,41.6],[-72.9,41.2],[-73.7,40.9],[-72.2,41.1],[-71.9,40.9],[-73.3,40.6],[-74.0,40.6],[-74.0,40.8],[-74.3,40.5],[-74.0,40.4],[-74.2,39.7],[-74.9,38.9],[-75.0,39.2],[-75.5,39.5],[-75.3,39.0],[-75.1,38.8],[-75.1,38.4],[-75.9,37.2],[-75.7,37.9],[-76.2,38.3],[-76.3,39.1],[-76.5,38.7],[-76.3,38.1],[-77.0,38.2],[-76.3,37.9],[-76.3,37.0],[-76.0,36.9],[-75.7,35.6],[-76.4,34.8],[-77.4,34.5],[-78.1,33.9],[-78.6,33.9],[-79.1,33.5],[-79.2,33.2],[-80.9,32.0],[-81.3,31.4],[-81.5,30.7],[-81.3,30.0],[-80.5,28.5],[-80.5,28.0],[-80.1,26.9],[-80.1,25.8],[-80.4,25.2],[-80.7,25.1],[-81.2,25.2],[-81.3,25.6],[-81.7,25.9],[-82.9,27.9],[-82.7,28.6],[-82.9,29.1],[-83.7,29.9],[-84.1,30.1],[-85.1,29.6],[-85.8,30.2],[-86.4,30.4],[-87.5,30.3],[-88.4,30.4],[-89.6,30.2],[-89.4,29.9],[-89.4,29.5],[-89.2,29.3],[-89.4,29.2],[-89.8,29.3],[-90.2,29.1],[-90.9,29.1],[-91.6,29.7],[-92.5,29.6],[-93.2,29.8],[-94.7,29.5],[-95.6,28.7],[-96.6,28.3],[-97.1,27.8],[-97.4,27.4],[-97.4,26.7],[-97.1,25.9],[-97.5,25.8],[-99.0,26.4],[-99.5,27.5],[-100.1,28.1],[-101.0,29.4],[-101.7,29.8],[-102.5,29.8],[-103.1,29.0],[-103.9,29.3],[-104.5,29.6],[-105.0,30.6],[-106.5,31.8],[-108.2,31.8],[-108.2,31.3],[-111.0,31.3],[-114.8,32.5],[-114.7,32.7],[-117.1,32.5],[-117.3,33.0],[-117.9,33.6],[-118.4,33.7],[-118.5,34.0],[-119.1,34.1],[-119.4,34.3],[-120.4,34.4],[-120.6,34.6],[-120.7,35.2],[-121.7,36.2],[-122.5,37.6],[-122.5,37.8],[-123.7,39.0],[-123.9,39.8],[-124.4,40.3],[-124.2,41.1],[-124.2,42.0],[-124.5,42.8],[-124.1,43.7],[-123.9,45.5],[-124.1,46.9],[-124.7,48.2],[-124.6,48.4],[-123.1,48.0],[-122.6,47.1],[-122.3,47.4]],[[-122.8,49],[-125.6,50.4],[-127.4,50.8],[-128.0,51.7],[-127.9,52],[-81.2,52],[-79.9,51.2],[-79.1,51.5],[-78.9,52],[-56.0,52],[-57.1,51.4],[-58.8,51.1],[-60.0,50.2],[-61.7,50.1],[-63.9,50.3],[-66.4,50.2],[-67.2,49.5],[-68.5,49.1],[-71.1,46.8],[-70.3,47.0],[-68.7,48.3],[-66.6,49.1],[-65.1,49.2],[-64.2,48.7],[-65.1,48.1],[-64.5,46.2],[-63.2,45.7],[-61.5,45.9],[-60.5,47.0],[-60.4,46.3],[-59.8,45.9],[-61.0,45.3],[-64.2,44.3],[-65.4,43.5],[-66.1,43.6],[-66.2,44.5],[-64.4,45.3],[-67.1,45.1],[-67.8,45.7],[-67.8,47.1],[-68.2,47.4],[-68.9,47.2],[-69.2,47.4],[-70.0,46.7],[-70.7,45.5],[-71.4,45.3],[-71.5,45.0],[-74.9,45.0],[-76.5,44.0],[-76.8,43.6],[-78.7,43.6],[-79.2,43.5],[-78.9,42.9],[-82.7,41.7],[-83.0,41.8],[-83.1,42.1],[-82.1,43.6],[-82.6,45.3],[-83.6,45.8],[-83.5,46.0],[-83.9,46.1],[-84.1,46.5],[-84.6,46.4],[-84.5,46.5],[-84.8,46.6],[-84.9,46.9],[-88.4,48.3],[-89.3,48.0],[-90.8,48.3],[-91.6,48.1],[-92.6,48.5],[-94.3,48.7],[-94.6,48.8],[-94.8,49.4],[-95.2,49.4],[-95.2,49]]];
/* Albers equal-area conic, the usual projection for maps of the United States; returns screen-oriented x,y */
function ppAlbers(lon,lat){
  const R=Math.PI/180, p1=29.5*R, p2=45.5*R, p0=37.5*R, n=(Math.sin(p1)+Math.sin(p2))/2, C=Math.cos(p1)**2+2*n*Math.sin(p1), r0=Math.sqrt(C-2*n*Math.sin(p0))/n;
  const r=Math.sqrt(C-2*n*Math.sin(lat*R))/n, th=n*(lon+96)*R; return [r*Math.sin(th),r*Math.cos(th)-r0];
}
let ppMapFit=null;
function ppMapProj(){      /* fits the lower 48 into a box 98 x 57, centred on (80,72.5) */
  if(ppMapFit) return ppMapFit;
  const pts=PP_LAND[0].map(([x,y])=>ppAlbers(x,y)), xs=pts.map(p=>p[0]), ys=pts.map(p=>p[1]), x0=Math.min(...xs), x1=Math.max(...xs), y0=Math.min(...ys), y1=Math.max(...ys), k=Math.min(98/(x1-x0),57/(y1-y0));
  return ppMapFit=(lon,lat)=>{ const p=ppAlbers(lon,lat); return [80+(p[0]-(x0+x1)/2)*k,72.5+(p[1]-(y0+y1)/2)*k]; };
}
/* the series' mapped venues, one dot per place: layouts that share a site (Indianapolis road course and oval) merge */
function ppVenues(sp){
  const c=sp.champ&&champ(sp.champ), hit=e=>c?inChamp(c,e):sp.endu?ppIsEndu(e,sp.endu):sp.match&&(sp.match.test(e.s||"")||(e.support||[]).some(x=>sp.match.test(x))), out=[];
  const inUS=t=>{ const la=(t.geo.n+t.geo.s)/2, lo=(t.geo.w+t.geo.e)/2; return la>24&&la<50&&lo>-126&&lo<-66; };
  (sp.all||sp.kind==="tracks"?TRACKS.filter(sp.region?(t=>ppInRegion(t,sp.region)):inUS):TRACKS.filter(t=>t.events.some(hit)&&(!sp.region||ppInRegion(t,sp.region)))).forEach(t=>{ const lat=(t.geo.n+t.geo.s)/2, lon=(t.geo.w+t.geo.e)/2, key=(t.events.filter(hit).map(e=>e.d.slice(5)).sort()[0])||"", g=out.find(v=>Math.abs(v.lat-lat)<.05&&Math.abs(v.lon-lon)<.05); if(g) g.ids.push(t.id); else out.push({ids:[t.id],lat,lon,key}); });
  if(sp.route) out.sort((a,b)=>a.key.localeCompare(b.key));      /* calendar order, for the dotted route between venues */
  return out;
}
/* Crossed chequered flags, generated: each flag is a grid of squares pushed through a wave, hung from a staff; the two
   staffs cross below the flags. Everything is centred on x=80 and sits between y=40 and y=104. */
function ppFlags(ink,acc,skin){
  const COLS=7, ROWS=4; let out="";
  const flag=sd=>{      /* sd -1: the left flag, 1: the right flag (a mirror image) */
    const T=[80+sd*16,47], B=[80-sd*17,101], H=0.48;
    const P=(u,v)=>{ const a=[T[0]+(B[0]-T[0])*H*v/ROWS, T[1]+(B[1]-T[1])*H*v/ROWS], t=u/COLS, w=Math.sin(Math.PI*2*(0.95*t)+0.5)*t;
      return [a[0]+sd*(36*t-2.2*Math.sin(Math.PI*2*(0.95*t)+0.5)*t), a[1]-3*t+5.2*w+2.6*t*t+(v/ROWS)*1.5*t]; };
    const f=n=>n.toFixed(1); let cells="", edge="";
    for(let i=0;i<COLS;i++) for(let j=0;j<ROWS;j++){ const c=[P(i,j),P(i+1,j),P(i+1,j+1),P(i,j+1)], on=(i+j)%2===0;
      cells+=`<path d="M${c.map(q=>f(q[0])+" "+f(q[1])).join("L")}Z" fill="${on?ink:skin}" stroke="${on?ink:skin}" stroke-width=".35" stroke-linejoin="round"/>`; }
    const ring=[]; for(let i=0;i<=COLS;i++) ring.push(P(i,0)); for(let j=1;j<=ROWS;j++) ring.push(P(COLS,j)); for(let i=COLS-1;i>=0;i--) ring.push(P(i,ROWS)); for(let j=ROWS-1;j>0;j--) ring.push(P(0,j));
    edge=`<path d="M${ring.map(q=>f(q[0])+" "+f(q[1])).join("L")}Z" fill="none" stroke="${ink}" stroke-width="1.15" stroke-linejoin="round"/>`;
    const dx=T[0]-B[0], dy=T[1]-B[1], L=Math.hypot(dx,dy), tip=[T[0]+dx/L*5,T[1]+dy/L*5];
    return {staff:`<path d="M${f(B[0])} ${f(B[1])}L${f(tip[0])} ${f(tip[1])}" stroke="${ink}" stroke-width="2.3" stroke-linecap="round"/><circle cx="${f(tip[0])}" cy="${f(tip[1])}" r="2" fill="${acc}" stroke="${ink}" stroke-width=".7"/>`,flag:cells+edge};
  };
  const l=flag(-1), r=flag(1);
  return l.staff+r.staff+l.flag+r.flag;
}
/* A generic open-wheel (IndyCar-style) race car, built as a small 3D model (about 4.9 m long, 3.04 m wheelbase, 1.9 m wide over
   the wheels) and projected to flat-shaded polygons, painter's algorithm. Geometry is built once; colours are applied per stamp. */
const PP_OF=(function(){
  const lerp=(a,b,t)=>a+(b-a)*t, clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const pw=(pts,x)=>{ if(x<=pts[0][0]) return pts[0][1]; for(let i=1;i<pts.length;i++){ if(x<=pts[i][0]){ const [x0,y0]=pts[i-1],[x1,y1]=pts[i]; const t=(x-x0)/(x1-x0); const s=t*t*(3-2*t)*.4+t*.6; return lerp(y0,y1,s); } } return pts[pts.length-1][1]; };
  const TOP=[[0,470],[300,500],[900,610],[1500,650],[2100,665],[2600,650],[3100,640],[3500,590],[4000,470],[4500,380],[4890,300]];
  const BOT=[[0,200],[500,120],[1300,70],[4200,70],[4600,110],[4890,170]];
  const HW =[[0,230],[500,300],[1000,340],[1500,470],[2100,530],[2700,490],[3100,330],[3500,290],[4200,210],[4890,100]];
  const T=x=>pw(TOP,x), B=x=>pw(BOT,x), W=x=>pw(HW,x);
  const section=x=>{ const t=T(x), b=B(x), w=W(x), h=t-b; return [[0,b],[w*.78,b],[w,b+h*.2],[w,b+h*.62],[w*.7,t-h*.07],[w*.3,t],[0,t]]; };
  function build(opt){
    const φ=(opt.yaw||40)*Math.PI/180, θ=(opt.pitch||11)*Math.PI/180, cx=2450;
    const proj=(x,y,z)=>{ const sx=(x-cx)*Math.cos(φ)-z*Math.sin(φ), t=(x-cx)*Math.sin(φ)+z*Math.cos(φ), su=y*Math.cos(θ)-t*Math.sin(θ), d=t*Math.cos(θ)+y*Math.sin(θ); return [sx,-su,d]; };
    const view=[Math.sin(φ)*Math.cos(θ),Math.sin(θ),Math.cos(φ)*Math.cos(θ)];
    const light=(()=>{ const v=[0.5,0.85,0.5]; const n=Math.hypot(...v); return v.map(a=>a/n); })();
    const polys=[], dec=[];
    const add=(pts,kind,axis,both)=>{
      const a=pts[0],b=pts[1],c=pts[2]; const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]], v=[c[0]-a[0],c[1]-a[1],c[2]-a[2]]; let n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]]; const nl=Math.hypot(...n)||1; n=n.map(q=>q/nl);
      if(axis){ const cc=[0,1,2].map(k=>pts.reduce((s,p)=>s+p[k],0)/pts.length); if(n[0]*(cc[0]-axis[0])+n[1]*(cc[1]-axis[1])+n[2]*(cc[2]-axis[2])<0) n=n.map(q=>-q); }
      const facing=n[0]*view[0]+n[1]*view[1]+n[2]*view[2]; if(!both&&facing<=0.001) return;
      const lam=Math.max(0,n[0]*light[0]+n[1]*light[1]+n[2]*light[2]);
      const pp=pts.map(p=>proj(p[0],p[1],p[2])); polys.push({pp,depth:pp.reduce((s,q)=>s+q[2],0)/pp.length,kind,lam});
    };
    // tub / nose / engine cover loft
    const xs=[]; for(let x=0;x<4890;x+=120) xs.push(x); xs.push(4890);
    const secs=xs.map(x=>({x,s:section(x)}));
    for(let i=0;i<secs.length-1;i++){ const A=secs[i], Bs=secs[i+1], xm=(A.x+Bs.x)/2, ax=[xm,(T(xm)+B(xm))/2,0];
      for(const sd of [1,-1]) for(let j=0;j<A.s.length-1;j++){ const P=(p,x)=>[x,p[1],p[0]*sd]; const q=[P(A.s[j],A.x),P(A.s[j+1],A.x),P(Bs.s[j+1],Bs.x),P(Bs.s[j],Bs.x)]; add(q,j===0?"under":"body",ax); } }
    const cap=(sec,x)=>{ const r=sec.s.map(([hw,y])=>[x,y,hw]), l=sec.s.slice().reverse().map(([hw,y])=>[x,y,-hw]); const pts=r.concat(l); for(let i=1;i<pts.length-1;i++) add([pts[0],pts[i],pts[i+1]],"body",[2450,300,0]); };
    cap(secs[0],0); cap(secs[secs.length-1],4890);
    // helpers
    const prism=(prof,z0,z1,kind)=>{ const ax=[prof.reduce((s,p)=>s+p[0],0)/prof.length,prof.reduce((s,p)=>s+p[1],0)/prof.length,(z0+z1)/2];
      add(prof.map(([x,y])=>[x,y,z0]),kind,ax); add(prof.map(([x,y])=>[x,y,z1]),kind,ax);
      for(let i=0;i<prof.length;i++){ const a=prof[i], b=prof[(i+1)%prof.length]; add([[a[0],a[1],z0],[b[0],b[1],z0],[b[0],b[1],z1],[a[0],a[1],z1]],kind,ax); } };
    const box=(x0,x1,y0,y1,z0,z1,kind)=>prism([[x0,y0],[x1,y0],[x1,y1],[x0,y1]],z0,z1,kind);
    // airbox / roll structure behind the driver
    prism([[1750,640],[2000,1000],[2380,1010],[2560,700]],-190,190,"body");
    // cockpit opening (dark) on the top deck
    { const y=T(2800)+4, o=[]; for(let i=0;i<20;i++){ const a=i/20*Math.PI*2; o.push(proj(2800+380*Math.cos(a),y,230*Math.sin(a))); } dec.push({pp:o,fill:"cockpit"}); }
    // helmet (sphere) and visor
    { const cxh=2760, cyh=790, r=172, rows=7, cols=14, pt=(la,lo)=>[cxh+r*Math.cos(la)*Math.cos(lo), cyh+r*Math.sin(la), r*Math.cos(la)*Math.sin(lo)];
      for(let i=0;i<rows;i++){ const la0=-Math.PI/2+i/rows*Math.PI, la1=-Math.PI/2+(i+1)/rows*Math.PI;
        for(let j=0;j<cols;j++){ const lo0=j/cols*Math.PI*2, lo1=(j+1)/cols*Math.PI*2; const q=[pt(la0,lo0),pt(la0,lo1),pt(la1,lo1),pt(la1,lo0)]; const mid=(lo0+lo1)/2, mla=(la0+la1)/2;
          let kind="helmet"; if(Math.abs(Math.cos(mid))>0.2&&Math.cos(mid)>0&&mla>-0.45&&mla<0.28) kind="visor"; if(Math.abs(Math.sin(mid))<0.3&&mla>0.2&&Math.cos(mid)>-0.2&&kind==="helmet") kind="hstripe";
          add(q,kind,[cxh,cyh,0]); } } }
    // sidepod inlet (dark) and a stripe on each side of the tub
    for(const sd of [1,-1]){ const zz=x=>sd*(W(x)+4); dec.push({pp:[[2620,175],[2980,215],[2980,400],[2620,410]].map(([x,y])=>proj(x,y,zz(x))),fill:"cockpit"}); }
    // front wing + nose pylon
    box(4640,4900,70,105,-900,900,"wing"); box(4560,4790,125,155,-850,850,"wing"); box(4700,4770,100,270,-45,45,"wing");
    for(const sd of [1,-1]) prism([[4520,40],[4960,40],[4960,330],[4720,270],[4520,200]],sd>0?880:-905,sd>0?905:-880,"plate");
    // rear wing + pylon
    box(100,620,830,875,-650,650,"wing"); box(40,400,935,975,-650,650,"wing"); box(380,460,520,835,-70,70,"wing");
    for(const sd of [1,-1]) prism([[-20,540],[740,540],[740,790],[640,1040],[-20,1050]],sd>0?650:-675,sd>0?675:-650,"plate");
    dec.push({pp:[[60,900],[640,915],[650,985],[50,975]].map(([x,y])=>proj(x,y,678)),fill:"acc"});
    // wheels and suspension
    const ell=(xc,yc,zc,r,n)=>{ const o=[]; for(let i=0;i<n;i++){ const a=i/n*Math.PI*2; o.push(proj(xc+r*Math.cos(a),yc+r*Math.sin(a),zc)); } return o; };
    const WH=[{x:4090,r:330,zi:670,zo:980},{x:1050,r:350,zi:610,zo:990}];
    const wheels=[];
    for(const sd of [1,-1]) WH.forEach(w=>{
      const zin=sd*w.zi, zout=sd*w.zo, yc=w.r, grp=[]; const dep=proj(w.x,yc,(zin+zout)/2)[2];
      for(let k=0;k<=5;k++){ const z=zin+(zout-zin)*k/5; grp.push({pp:ell(w.x,yc,z,w.r,26),fill:"tire"}); }
      if(sd>0){ grp.push({pp:ell(w.x,yc,zout+4,w.r-14,26),fill:"tire2"}); grp.push({pp:ell(w.x,yc,zout+8,w.r-70,26),fill:"cover"}); grp.push({pp:ell(w.x,yc,zout+10,w.r-82,26),fill:"coverIn"}); grp.push({pp:ell(w.x,yc,zout+14,w.r-190,18),fill:"cover"}); grp.push({pp:ell(w.x,yc,zout+18,34,12),fill:"acc"}); }
      else { grp.push({pp:ell(w.x,yc,zin-4,w.r-30,26),fill:"tire2"}); }
      wheels.push({dep,grp,sd}); });
    // suspension arms: thin quads from tub to hub
    const arm=(p0,p1,wd)=>{ const a=proj(...p0), b=proj(...p1), dx=b[0]-a[0], dy=b[1]-a[1], L=Math.hypot(dx,dy)||1, nx=-dy/L*wd, ny=dx/L*wd; return {pp:[[a[0]+nx,a[1]+ny,0],[b[0]+nx,b[1]+ny,0],[b[0]-nx,b[1]-ny,0],[a[0]-nx,a[1]-ny,0]],fill:"arm",dep:(a[2]+b[2])/2}; };
    const arms=[]; for(const sd of [1,-1]) for(const [x,w] of [[4090,WH[0]],[1050,WH[1]]]){ const yc=w.r, zb=sd*Math.min(W(x)*.9,520), zh=sd*w.zi;
      for(const [y0,y1] of [[170,yc-60],[420,yc+90]]) for(const dx of [-200,200]) arms.push(arm([x+dx*0.55,y0,zb],[x,y1,zh],24)); }
    // decals: amber stripe down the nose and tub
    const stripe=[]; for(let x=1500;x<=4800;x+=150){ const t=T(x)+3; stripe.push([x,t,34]); }
    const top=stripe.map(([x,t,z])=>proj(x,t,z)), bot=stripe.slice().reverse().map(([x,t,z])=>proj(x,t,-z)); dec.push({pp:top.concat(bot),fill:"acc"});
    return {polys,dec,wheels,arms};
  }
  return {build};
})();
let ppOfMesh=null;
function ppOfShapes(){
  if(ppOfMesh) return ppOfMesh;
  const m=PP_OF.build({yaw:40,pitch:11}); m.polys.sort((a,b)=>a.depth-b.depth); const list=[];
  const bk=p=>p.kind==="body"?(p.lam>.62?"b3":p.lam>.4?"b2":p.lam>.2?"b1":"b0"):p.kind;
  m.wheels.filter(w=>w.sd<0).forEach(w=>w.grp.forEach(g=>list.push({pp:g.pp,k:g.fill})));
  m.polys.forEach(p=>list.push({pp:p.pp,k:bk(p)})); m.arms.forEach(a=>list.push({pp:a.pp,k:"arm"})); m.dec.forEach(d=>list.push({pp:d.pp,k:d.fill}));
  m.wheels.filter(w=>w.sd>0).sort((a,b)=>a.dep-b.dep).forEach(w=>w.grp.forEach(g=>list.push({pp:g.pp,k:g.fill})));
  let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9; list.forEach(p=>p.pp.forEach(q=>{ x0=Math.min(x0,q[0]); x1=Math.max(x1,q[0]); y0=Math.min(y0,q[1]); y1=Math.max(y1,q[1]); }));
  return ppOfMesh={list,x0,x1,y0,y1};
}
const ppMix=(a,b,t)=>{ const h=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)); const A=h(a),B=h(b); return "#"+A.map((v,i)=>Math.round(v+(B[i]-v)*t).toString(16).padStart(2,"0")).join(""); };
/* the car as an svg group: width w, centred on cx, wheels resting on y=ground */
function ppOfCar(ink,acc,skin,w,cx,ground){
  const m=ppOfShapes(), s=w/(m.x1-m.x0), n=v=>v.toFixed(1).replace(/\.0$/,""), P=q=>`${n((q[0]-m.x0)*s)} ${n((q[1]-m.y1)*s)}`, lt="#C9D6CC", blk="#000000";
  const col={b3:ppMix(ink,lt,.5),b2:ppMix(ink,lt,.22),b1:ink,b0:ppMix(ink,blk,.3),under:ppMix(ink,blk,.45),plate:ppMix(ink,lt,.06),wing:ppMix(ink,lt,.12),helmet:skin,visor:ppMix(ink,blk,.6),hstripe:acc,cockpit:ppMix(ink,blk,.55),tire:"#13181A",tire2:"#232A2C",cover:ppMix(skin,ink,.12),coverIn:ink,acc:acc,arm:ppMix(ink,blk,.35)};
  return `<ellipse cx="${n(cx+w*.02)}" cy="${n(ground-w*.05)}" rx="${n(w*.4)}" ry="${n(w*.03)}" fill="${ink}" opacity=".18"/><g transform="translate(${n(cx-w/2)} ${n(ground)})" stroke-linejoin="round" stroke-width=".4">`+m.list.map(p=>{ const c=col[p.k]||ink; return `<path d="M${p.pp.map(P).join("L")}Z" fill="${c}" stroke="${c}"/>`; }).join("")+`</g>`;
}

/* ---- stamp art loads on demand ----
   The big pieces of stamp art (world coastlines, the camper van, grasshopper and cherries drawings) are separate files that are fetched the first time the passport
   needs them, then kept for offline use by the service worker like any other file. Nothing on Home or the track pages pays for them. While a file is on its way the
   stamp is drawn without its picture and redrawn as soon as it arrives. */
const PP_ART_FILES={world:"js/worldland.js",openwheel:"js/openwheel.js",protocar:"js/protocar.js",gloves:"js/gloves.js",gmtwatch:"js/gmtwatch.js",clock24:"js/clock24.js",shifter:"js/shifter.js",iglobe:"js/iglobe.js",torero:"js/torero.js",llama:"js/llama.js",r24:"js/r24.js",b2b:"js/b2b.js",called:"js/called.js",perfect:"js/perfect.js",pit:"js/pit.js",camel:"js/camel.js",goblin:"js/goblin.js",lamp:"js/lamp.js",runner:"js/runner.js",americas:"js/americas.js",wrap:"js/wrap.js",hat2:"js/hat2.js",mile:"js/mile.js",send:"js/send.js",three:"js/three.js",belt:"js/belt.js",vcar:"js/vcar.js",manhole:"js/manhole.js",cone:"js/cone.js",dolls:"js/dolls.js",speedcar:"js/speedcar.js",fuji:"js/fuji.js",minis:"js/minis.js",crown:"js/crown.js",roulette:"js/roulette.js",brick:"js/brick.js",concorde:"js/concorde.js",chapel:"js/chapel.js",globe:"js/globe.js",leaf:"js/leaf.js",angle:"js/angle.js",cheese:"js/cheese.js",ship:"js/ship.js",bear:"js/bear.js",hat:"js/hat.js",sun:"js/sun.js",old:"js/old.js",wec:"js/wec.js",gte:"js/gte.js",gtasia:"js/gtasia.js",gtau:"js/gtaus.js",supercup:"js/supercup.js",feeder:"js/feeder.js",kangaroo:"js/kangaroo.js",dragon:"js/dragon.js",cyclist:"js/cyclist.js",cablecar:"js/cablecar.js",windmill:"js/windmill.js",gt:"js/gt.js",sign:"js/sign.js",moto:"js/moto.js",tour:"js/tour.js",bill:"js/bill.js",stopwatch:"js/stopwatch.js",triple:"js/triple.js",skyline:"js/skyline.js",hopper:"js/hopper.js",cherries:"js/cherries.js",bus:"js/bus.js"};
const PP_ART_GET={openwheel:()=>typeof PP_OPENWHEEL!=="undefined"?PP_OPENWHEEL:null,protocar:()=>typeof PP_PROTOCAR!=="undefined"?PP_PROTOCAR:null,gmtwatch:()=>typeof PP_GMTWATCH!=="undefined"?PP_GMTWATCH:null,clock24:()=>typeof PP_CLOCK24!=="undefined"?PP_CLOCK24:null,shifter:()=>typeof PP_SHIFTER!=="undefined"?PP_SHIFTER:null,iglobe:()=>typeof PP_IGLOBE!=="undefined"?PP_IGLOBE:null,world:()=>typeof PP_WORLD!=="undefined"?PP_WORLD:null,skyline:()=>typeof PP_SKYLINE!=="undefined"?PP_SKYLINE:null,triple:()=>typeof PP_TRIPLE!=="undefined"?PP_TRIPLE:null,stopwatch:()=>typeof PP_STOPWATCH!=="undefined"?PP_STOPWATCH:null,bill:()=>typeof PP_BILL!=="undefined"?PP_BILL:null,tour:()=>typeof PP_TOUR!=="undefined"?PP_TOUR:null,moto:()=>typeof PP_MOTO!=="undefined"?PP_MOTO:null,sign:()=>typeof PP_SIGN!=="undefined"?PP_SIGN:null,gt:()=>typeof PP_GT!=="undefined"?PP_GT:null,gte:()=>typeof PP_GTE!=="undefined"?PP_GTE:null,gtasia:()=>typeof PP_GTASIA!=="undefined"?PP_GTASIA:null,gtau:()=>typeof PP_GTAU!=="undefined"?PP_GTAU:null,supercup:()=>typeof PP_SUPERCUP!=="undefined"?PP_SUPERCUP:null,feeder:()=>typeof PP_FEEDER!=="undefined"?PP_FEEDER:null,kangaroo:()=>typeof PP_KANGAROO!=="undefined"?PP_KANGAROO:null,dragon:()=>typeof PP_DRAGON!=="undefined"?PP_DRAGON:null,cyclist:()=>typeof PP_CYCLIST!=="undefined"?PP_CYCLIST:null,cablecar:()=>typeof PP_CABLECAR!=="undefined"?PP_CABLECAR:null,windmill:()=>typeof PP_WINDMILL!=="undefined"?PP_WINDMILL:null,wec:()=>typeof PP_WEC!=="undefined"?PP_WEC:null,old:()=>typeof PP_OLD!=="undefined"?PP_OLD:null,sun:()=>typeof PP_SUN!=="undefined"?PP_SUN:null,hat:()=>typeof PP_HAT!=="undefined"?PP_HAT:null,bear:()=>typeof PP_BEAR!=="undefined"?PP_BEAR:null,ship:()=>typeof PP_SHIP!=="undefined"?PP_SHIP:null,cheese:()=>typeof PP_CHEESE!=="undefined"?PP_CHEESE:null,angle:()=>typeof PP_ANGLE!=="undefined"?PP_ANGLE:null,leaf:()=>typeof PP_LEAF!=="undefined"?PP_LEAF:null,globe:()=>typeof PP_GLOBE!=="undefined"?PP_GLOBE:null,chapel:()=>typeof PP_CHAPEL!=="undefined"?PP_CHAPEL:null,concorde:()=>typeof PP_CONCORDE!=="undefined"?PP_CONCORDE:null,brick:()=>typeof PP_BRICK!=="undefined"?PP_BRICK:null,roulette:()=>typeof PP_ROULETTE!=="undefined"?PP_ROULETTE:null,crown:()=>typeof PP_CROWN!=="undefined"?PP_CROWN:null,minis:()=>typeof PP_MINIS!=="undefined"?PP_MINIS:null,fuji:()=>typeof PP_FUJI!=="undefined"?PP_FUJI:null,torero:()=>typeof PP_TORERO!=="undefined"?PP_TORERO:null,llama:()=>typeof PP_LLAMA!=="undefined"?PP_LLAMA:null,r24:()=>typeof PP_R24!=="undefined"?PP_R24:null,b2b:()=>typeof PP_B2B!=="undefined"?PP_B2B:null,called:()=>typeof PP_CALLED!=="undefined"?PP_CALLED:null,perfect:()=>typeof PP_PERFECT!=="undefined"?PP_PERFECT:null,pit:()=>typeof PP_PIT!=="undefined"?PP_PIT:null,camel:()=>typeof PP_CAMEL!=="undefined"?PP_CAMEL:null,goblin:()=>typeof PP_GOBLIN!=="undefined"?PP_GOBLIN:null,lamp:()=>typeof PP_LAMP!=="undefined"?PP_LAMP:null,runner:()=>typeof PP_RUNNER!=="undefined"?PP_RUNNER:null,americas:()=>typeof PP_AMERICAS!=="undefined"?PP_AMERICAS:null,wrap:()=>typeof PP_WRAP!=="undefined"?PP_WRAP:null,hat2:()=>typeof PP_HAT2!=="undefined"?PP_HAT2:null,mile:()=>typeof PP_MILE!=="undefined"?PP_MILE:null,send:()=>typeof PP_SEND!=="undefined"?PP_SEND:null,three:()=>typeof PP_THREE!=="undefined"?PP_THREE:null,belt:()=>typeof PP_BELT!=="undefined"?PP_BELT:null,vcar:()=>typeof PP_VCAR!=="undefined"?PP_VCAR:null,manhole:()=>typeof PP_MANHOLE!=="undefined"?PP_MANHOLE:null,cone:()=>typeof PP_CONE!=="undefined"?PP_CONE:null,dolls:()=>typeof PP_DOLLS!=="undefined"?PP_DOLLS:null,speedcar:()=>typeof PP_SPEEDCAR!=="undefined"?PP_SPEEDCAR:null,gloves:()=>typeof PP_GLOVES!=="undefined"?PP_GLOVES:null,hopper:()=>typeof PP_HOPPER!=="undefined"?PP_HOPPER:null,cherries:()=>typeof PP_CHERRIES!=="undefined"?PP_CHERRIES:null,bus:()=>typeof PP_BUS!=="undefined"?PP_BUS:null};
const ppArtState={};
let ppCur=null, ppLastFor=null;
function ppArt(name){
  const a=PP_ART_GET[name]&&PP_ART_GET[name](); if(a){ return a; }
  if(PP_ART_FILES[name]&&!ppArtState[name]){ ppArtState[name]=1; const sc=document.createElement("script"); sc.src=PP_ART_FILES[name];
    sc.onload=()=>{ clearTimeout(window._ppAD); window._ppAD=setTimeout(ppArtRedraw,50); };
    sc.onerror=()=>{ setTimeout(()=>{ delete ppArtState[name]; },30000); };      /* offline or a hiccup: try again later */
    document.head.appendChild(sc); }
  return null;
}
function ppArtRedraw(){
  try{ const pe=document.getElementById("passport"); if(pe&&pe.classList.contains("on")&&typeof renderPassport==="function") renderPassport(); }catch(e){}
  try{ const fp=document.getElementById("friendPass"); if(fp&&fp.classList.contains("on")&&ppLastFor) renderPassportFor(ppLastFor); }catch(e){}
  try{ const el=document.getElementById("unlock"); if(ppCur&&el&&!el.hidden) document.getElementById("ulMedal").innerHTML=sealSvg(ppCur,{date:ppCur.when||Date.now()}); }catch(e){}
}
/* State and region stamps: real state outlines (Natural Earth, public domain, simplified, [lon,lat] rings) in halftone, with a dot on each circuit */
const PP_STATES={"Ontario":[[[-95.16,49.37],[-95.15,52.82],[-88.95,56.85],[-88.08,56.47],[-87.48,56.02],[-85.68,55.6],[-85.22,55.35],[-85.37,55.08],[-85.06,55.29],[-83.91,55.31],[-82.99,55.23],[-82.39,55.07],[-82.22,54.81],[-82.42,54.24],[-82.14,53.82],[-82.16,53.26],[-82.29,53.03],[-81.6,52.43],[-81.61,52.32],[-81.83,52.22],[-81.47,52.2],[-80.66,51.76],[-80.44,51.39],[-80.85,51.13],[-80.27,51.32],[-79.84,51.17],[-79.52,50.92],[-79.56,47.48],[-79.36,47.02],[-78.78,46.39],[-77.68,46.19],[-77.03,45.81],[-76.82,45.88],[-76.55,45.54],[-75.9,45.42],[-74.58,45.63],[-74.4,45.57],[-74.48,45.32],[-74.34,45.21],[-74.71,45.0],[-75.18,44.9],[-76.15,44.3],[-76.82,43.63],[-78.85,43.58],[-79.17,43.47],[-78.92,42.91],[-79.04,42.8],[-80.25,42.37],[-81.28,42.21],[-82.44,41.67],[-82.69,41.68],[-83.03,41.83],[-83.15,42.14],[-83.07,42.3],[-82.55,42.62],[-82.14,43.57],[-82.55,45.35],[-83.59,45.82],[-83.47,45.99],[-83.62,46.12],[-83.98,46.08],[-84.15,46.54],[-84.56,46.46],[-84.78,46.64],[-84.88,46.9],[-88.38,48.3],[-89.46,48.0],[-89.9,48.0],[-90.09,48.12],[-90.74,48.1],[-90.92,48.21],[-91.52,48.06],[-92.01,48.3],[-92.41,48.28],[-92.5,48.44],[-93.0,48.61],[-93.71,48.53],[-94.62,48.74],[-94.8,49.0],[-94.85,49.3]]],"Alabama":[[[-87.49,30.38],[-87.62,30.26],[-88.01,30.23],[-87.79,30.29],[-87.92,30.45],[-87.92,30.56],[-88.01,30.69],[-88.14,30.37],[-88.4,30.37],[-88.49,31.89],[-88.08,34.93],[-88.2,35.02],[-86.75,35.01],[-85.62,35.0],[-85.2,32.96],[-84.92,32.29],[-85.03,32.15],[-85.12,31.88],[-85.05,31.57],[-85.09,31.3],[-85.01,31.0],[-87.59,31.0],[-87.6,30.86],[-87.41,30.64]]],"California":[[[-114.61,34.99],[-114.37,34.49],[-114.13,34.32],[-114.42,34.05],[-114.52,33.61],[-114.7,33.42],[-114.7,33.17],[-114.47,32.91],[-114.52,32.77],[-117.13,32.53],[-117.47,33.3],[-118.08,33.72],[-118.41,33.74],[-118.51,34.02],[-119.14,34.11],[-119.61,34.42],[-120.48,34.47],[-120.64,34.58],[-120.66,35.12],[-120.86,35.21],[-120.9,35.43],[-121.28,35.68],[-121.88,36.33],[-121.92,36.57],[-121.79,36.73],[-121.81,36.85],[-122.16,36.99],[-122.39,37.21],[-122.51,37.77],[-122.38,37.79],[-122.37,37.66],[-122.07,37.48],[-122.39,37.96],[-122.22,38.04],[-121.53,38.06],[-122.39,38.14],[-122.48,38.11],[-122.52,37.83],[-122.93,38.06],[-123.0,37.99],[-122.98,38.23],[-122.91,38.2],[-123.7,38.91],[-123.83,39.78],[-124.36,40.37],[-124.07,41.38],[-124.24,41.79],[-124.23,42.0],[-120.0,42.0],[-120.0,39.0],[-118.13,37.69]]],"Florida":[[[-87.49,30.38],[-87.41,30.64],[-87.6,30.86],[-87.59,31.0],[-85.01,31.0],[-84.88,30.72],[-82.24,30.57],[-82.19,30.39],[-82.11,30.37],[-82.03,30.48],[-82.04,30.73],[-81.96,30.81],[-81.5,30.73],[-81.25,29.79],[-81.1,29.46],[-80.52,28.49],[-80.58,28.27],[-80.46,27.9],[-80.61,28.18],[-80.61,28.52],[-80.69,28.34],[-80.73,28.46],[-80.69,28.58],[-80.81,28.76],[-80.82,28.64],[-80.75,28.38],[-80.09,26.99],[-80.04,26.57],[-80.13,25.83],[-80.16,25.88],[-80.3,25.62],[-80.37,25.33],[-80.48,25.23],[-80.74,25.16],[-81.11,25.14],[-81.17,25.23],[-81.14,25.31],[-80.97,25.22],[-80.94,25.26],[-81.11,25.37],[-81.35,25.73],[-81.36,25.83],[-81.72,25.98],[-81.81,26.15],[-81.87,26.43],[-81.96,26.49],[-81.83,26.69],[-81.97,26.55],[-82.04,26.55],[-82.07,26.89],[-82.01,26.96],[-82.18,26.94],[-82.18,26.84],[-82.29,26.87],[-82.71,27.5],[-82.64,27.52],[-82.4,27.84],[-82.64,27.98],[-82.68,27.96],[-82.6,27.87],[-82.66,27.72],[-82.74,27.71],[-82.84,27.85],[-82.66,28.49],[-82.65,28.89],[-82.77,29.05],[-83.29,29.45],[-83.69,29.93],[-84.04,30.1],[-84.31,30.06],[-84.38,29.91],[-85.32,29.68],[-85.41,29.77],[-85.41,29.84],[-85.31,29.76],[-85.35,29.88],[-85.68,30.12],[-85.62,30.12],[-85.66,30.19],[-85.6,30.29],[-85.74,30.24],[-85.79,30.17],[-86.45,30.4],[-86.12,30.41],[-86.26,30.49],[-87.2,30.34],[-86.99,30.43],[-87.0,30.57],[-87.07,30.5],[-87.17,30.54],[-87.28,30.34],[-87.48,30.29],[-87.45,30.39]]],"Georgia":[[[-85.01,31.0],[-85.09,31.3],[-85.05,31.57],[-85.12,31.88],[-85.03,32.15],[-84.92,32.29],[-85.2,32.96],[-85.62,35.0],[-83.11,35.0],[-83.36,34.71],[-82.85,34.44],[-82.59,34.02],[-82.01,33.52],[-81.78,33.2],[-81.58,33.07],[-81.38,32.61],[-81.29,32.56],[-81.13,32.27],[-81.07,32.11],[-80.87,32.03],[-80.92,31.94],[-81.11,31.88],[-81.07,31.79],[-81.2,31.7],[-81.17,31.61],[-81.26,31.54],[-81.18,31.53],[-81.29,31.37],[-81.38,31.35],[-81.29,31.26],[-81.36,31.17],[-81.44,31.2],[-81.52,30.87],[-81.5,30.73],[-81.96,30.81],[-82.04,30.73],[-82.03,30.48],[-82.11,30.37],[-82.19,30.39],[-82.24,30.57],[-84.88,30.72]]],"Michigan":[[[-89.5,48.0],[-89.27,48.02],[-88.61,48.26],[-88.38,48.3],[-88.16,48.23],[-84.88,46.9],[-84.78,46.64],[-84.56,46.46],[-84.15,46.54],[-84.09,46.23],[-83.98,46.08],[-83.62,46.12],[-83.47,45.99],[-83.59,45.82],[-82.55,45.35],[-82.14,43.57],[-82.41,43.07],[-82.55,42.62],[-83.11,42.25],[-83.15,42.14],[-83.12,41.95],[-83.46,41.74],[-84.8,41.7],[-84.8,41.76],[-85.71,41.76],[-87.22,41.76],[-87.04,42.49],[-87.16,43.33],[-87.14,43.66],[-87.03,44.09],[-86.71,44.85],[-86.26,45.23],[-86.77,45.45],[-87.12,45.45],[-87.24,45.29],[-87.42,45.18],[-87.46,45.07],[-87.65,45.12],[-87.72,45.24],[-87.66,45.37],[-87.87,45.39],[-87.81,45.69],[-88.12,45.82],[-88.1,45.88],[-88.15,45.95],[-88.84,46.04],[-89.12,46.15],[-90.12,46.34],[-90.23,46.51],[-90.39,46.55],[-90.41,46.59]]],"Ohio":[[[-83.12,41.95],[-83.03,41.83],[-82.69,41.68],[-82.44,41.67],[-81.28,42.21],[-80.52,42.32],[-80.52,40.65],[-80.66,40.56],[-80.6,40.36],[-80.67,40.19],[-80.87,39.66],[-81.26,39.39],[-81.44,39.39],[-81.66,39.27],[-81.8,39.09],[-81.78,38.95],[-81.84,38.93],[-81.9,38.89],[-82.0,39.01],[-82.07,38.96],[-82.2,38.77],[-82.2,38.61],[-82.39,38.43],[-82.5,38.41],[-82.76,38.54],[-82.88,38.71],[-83.2,38.64],[-83.36,38.63],[-83.54,38.7],[-83.69,38.65],[-84.23,38.87],[-84.43,39.09],[-84.71,39.13],[-84.82,39.09],[-84.8,41.7],[-83.46,41.74]]],"Texas":[[[-94.48,33.65],[-94.05,33.55],[-94.04,32.0],[-93.85,31.79],[-93.53,31.05],[-93.72,30.56],[-93.71,30.11],[-93.95,29.82],[-93.89,29.69],[-94.76,29.38],[-94.53,29.55],[-94.78,29.55],[-94.74,29.75],[-95.02,29.7],[-94.89,29.37],[-95.27,28.96],[-95.85,28.64],[-96.23,28.49],[-96.01,28.63],[-96.45,28.59],[-96.64,28.71],[-96.42,28.46],[-96.68,28.34],[-96.77,28.42],[-96.84,28.19],[-97.16,28.14],[-97.14,28.06],[-97.03,28.09],[-97.07,27.99],[-97.17,27.88],[-97.43,27.84],[-97.29,27.67],[-97.44,27.33],[-97.77,27.46],[-97.69,27.29],[-97.49,27.24],[-97.55,26.97],[-97.44,26.49],[-97.15,25.96],[-97.38,25.87],[-99.11,26.45],[-99.46,27.06],[-99.51,27.55],[-100.3,28.33],[-100.75,29.18],[-101.44,29.78],[-102.34,29.86],[-102.73,29.64],[-102.89,29.22],[-103.17,29.0],[-103.99,29.32],[-104.5,29.68],[-104.98,30.65],[-106.15,31.45],[-106.67,32.0],[-103.07,32.0],[-103.04,36.5],[-100.0,36.5],[-100.0,34.59],[-99.69,34.42],[-99.36,34.46],[-99.16,34.22],[-98.45,34.08],[-98.1,34.15],[-97.92,33.88],[-97.64,33.99],[-97.4,33.83],[-97.19,33.89],[-97.15,33.74],[-96.93,33.95],[-96.75,33.85],[-96.61,33.91],[-96.32,33.71],[-95.94,33.88],[-95.59,33.95],[-95.37,33.87],[-95.22,33.96]]],"Wisconsin":[[[-90.65,42.51],[-90.69,42.61],[-91.07,42.79],[-91.12,42.88],[-91.16,43.1],[-91.11,43.28],[-91.24,43.44],[-91.32,43.94],[-91.84,44.19],[-92.06,44.4],[-92.77,44.73],[-92.79,45.07],[-92.68,45.43],[-92.76,45.54],[-92.89,45.59],[-92.9,45.66],[-92.69,45.91],[-92.29,46.08],[-92.29,46.66],[-92.13,46.76],[-91.96,46.73],[-90.65,47.31],[-89.96,47.29],[-90.3,46.76],[-90.41,46.59],[-90.23,46.51],[-90.12,46.34],[-89.12,46.15],[-88.84,46.04],[-88.15,45.95],[-88.1,45.88],[-88.12,45.82],[-87.81,45.69],[-87.87,45.39],[-87.66,45.37],[-87.72,45.24],[-87.65,45.12],[-87.46,45.07],[-87.42,45.18],[-87.24,45.29],[-87.12,45.45],[-86.77,45.45],[-86.26,45.23],[-86.71,44.85],[-87.03,44.09],[-87.14,43.66],[-87.16,43.33],[-87.04,42.49]]]};
const PP_LAKES=[[[-83.1,42.29],[-83.11,42.07],[-82.83,42.0],[-82.65,42.04],[-82.51,41.93],[-82.41,42.1],[-81.87,42.32],[-81.87,42.26],[-81.73,42.45],[-81.4,42.63],[-81.04,42.66],[-80.09,42.55],[-80.45,42.61],[-80.22,42.77],[-79.75,42.86],[-79.06,42.86],[-78.92,42.92],[-79.07,43.11],[-78.9,43.03],[-78.88,42.8],[-79.51,42.39],[-80.33,42.04],[-81.23,41.77],[-81.72,41.51],[-82.12,41.49],[-82.48,41.4],[-82.64,41.47],[-83.03,41.45],[-82.7,41.53],[-82.83,41.58],[-82.96,41.54],[-83.46,41.74],[-83.18,42.05]],[[-75.79,44.48],[-75.83,44.4],[-76.35,44.11],[-76.31,44.04],[-76.17,44.08],[-76.19,44.0],[-76.07,44.0],[-76.2,43.87],[-76.28,43.87],[-76.2,43.57],[-76.96,43.26],[-77.53,43.27],[-78.17,43.39],[-78.69,43.36],[-79.34,43.2],[-79.73,43.25],[-79.77,43.32],[-79.48,43.64],[-78.99,43.86],[-78.33,43.94],[-77.68,44.04],[-77.5,43.96],[-77.19,43.95],[-77.21,43.88],[-77.05,43.88],[-76.88,43.94],[-77.04,43.95],[-76.86,44.1],[-77.1,44.05],[-77.12,44.17],[-77.3,44.1],[-77.33,44.15],[-77.55,44.12],[-76.91,44.2],[-77.06,44.11],[-76.99,44.07]],[[-84.76,45.79],[-84.98,45.77],[-85.09,45.61],[-85.09,45.51],[-84.93,45.41],[-85.38,45.28],[-85.39,45.03],[-85.55,44.77],[-85.49,44.99],[-85.59,44.82],[-85.65,44.84],[-85.57,45.21],[-85.86,44.96],[-86.06,44.92],[-86.13,44.75],[-86.26,44.7],[-86.3,44.33],[-86.52,44.07],[-86.44,43.81],[-86.54,43.64],[-86.25,43.03],[-86.23,42.65],[-86.35,42.31],[-86.69,41.85],[-87.16,41.65],[-87.36,41.64],[-87.51,41.72],[-87.8,42.21],[-87.82,42.85],[-87.9,43.29],[-87.7,43.72],[-87.7,43.98],[-87.53,44.17],[-87.53,44.39],[-87.34,44.78],[-87.42,44.87],[-87.6,44.85],[-87.93,44.56],[-88.03,44.62],[-87.83,44.94],[-87.63,45.03],[-87.59,45.18],[-87.11,45.69],[-87.01,45.9],[-86.94,45.7],[-86.75,45.86],[-86.56,45.88],[-86.56,45.81],[-86.69,45.7],[-86.62,45.62],[-86.27,45.94],[-85.91,45.94],[-85.39,46.11],[-84.97,45.99],[-84.76,45.86]],[[-84.43,46.52],[-84.36,46.5],[-84.53,46.44],[-85.03,46.51],[-84.97,46.77],[-85.01,46.78],[-85.62,46.69],[-86.13,46.69],[-86.64,46.45],[-87.03,46.54],[-87.36,46.52],[-87.64,46.83],[-87.78,46.89],[-88.22,46.95],[-88.45,46.8],[-88.47,47.01],[-88.65,47.23],[-89.35,46.88],[-89.86,46.79],[-90.34,46.6],[-90.47,46.58],[-90.74,46.69],[-90.92,46.6],[-90.77,46.91],[-90.84,46.96],[-91.5,46.77],[-91.99,46.7],[-92.1,46.79],[-90.85,47.59],[-89.55,48.01],[-89.35,48.12],[-89.22,48.31],[-89.22,48.42],[-89.09,48.5],[-88.77,48.58],[-88.92,48.36],[-88.73,48.38],[-88.5,48.83],[-88.4,48.84],[-88.32,48.74],[-88.57,48.53],[-88.56,48.45],[-88.44,48.56],[-88.23,48.6],[-88.14,48.68],[-88.11,48.78],[-88.22,48.87],[-88.25,48.99],[-88.02,49.0],[-87.22,48.78],[-86.69,48.81],[-86.43,48.76],[-86.28,48.6],[-86.1,48.21],[-85.91,48.03],[-85.61,47.94],[-84.85,47.95],[-85.01,47.64],[-84.59,47.32],[-84.78,47.0],[-84.62,46.92],[-84.39,46.91],[-84.38,46.85],[-84.55,46.81],[-84.54,46.7],[-84.44,46.72],[-84.57,46.54],[-84.5,46.48]],[[-84.34,46.53],[-84.17,46.56],[-84.09,46.51],[-84.09,46.36],[-83.46,46.24],[-82.35,46.19],[-81.77,46.1],[-81.77,46.06],[-81.62,46.12],[-81.54,46.07],[-81.64,46.04],[-81.6,45.97],[-81.17,46.02],[-81.1,45.94],[-80.82,45.95],[-80.51,45.59],[-80.41,45.62],[-80.35,45.4],[-80.18,45.34],[-80.18,45.4],[-80.06,45.37],[-80.12,45.22],[-80.01,45.15],[-80.09,45.11],[-79.83,44.94],[-79.77,44.82],[-79.7,44.88],[-79.68,44.77],[-79.83,44.77],[-79.93,44.86],[-80.11,44.81],[-80.0,44.65],[-80.08,44.49],[-80.46,44.58],[-80.67,44.73],[-80.91,44.62],[-80.9,44.78],[-81.13,44.77],[-80.97,44.97],[-81.13,44.92],[-81.31,45.16],[-81.3,45.25],[-81.7,45.25],[-81.36,44.98],[-81.28,44.64],[-81.71,44.13],[-81.74,43.39],[-82.09,43.13],[-82.42,43.02],[-82.66,43.85],[-82.88,44.05],[-82.99,44.06],[-83.38,43.92],[-83.35,43.88],[-83.47,43.73],[-83.62,43.64],[-83.85,43.66],[-83.94,43.74],[-83.88,43.96],[-83.61,44.06],[-83.51,44.27],[-83.33,44.38],[-83.3,44.79],[-83.45,44.99],[-83.43,45.06],[-83.28,45.05],[-83.48,45.34],[-84.76,45.79],[-84.72,45.96],[-84.63,46.05],[-84.52,45.99],[-83.9,45.98],[-84.05,46.16],[-84.25,46.2],[-84.2,46.28]]];   /* Superior, Michigan, Huron, Erie, Ontario: cut out of the state shapes, which run out into the water */
function ppStateArt(sp,ink,acc,skin,u,visits,locked){
  const f=n=>n.toFixed(1), main=sp.states.flatMap(n=>PP_STATES[n]||[]), ctx=(sp.ctx||[]).flatMap(n=>PP_STATES[n]||[]);
  const pts=main.concat(sp.fit==="ctx"?ctx:[]).flat().map(([x,y])=>ppAlbers(x,y)), xs=pts.map(p=>p[0]), ys=pts.map(p=>p[1]), x0=Math.min(...xs), x1=Math.max(...xs), y0=Math.min(...ys), y1=Math.max(...ys), k=Math.min(84/(x1-x0),58/(y1-y0));
  const P=(lon,lat)=>{ const q=ppAlbers(lon,lat); return [80+(q[0]-(x0+x1)/2)*k, 70+(q[1]-(y0+y1)/2)*k]; };
  const path=r=>"M"+r.map(([x,y])=>P(x,y).map(f).join(" ")).join("L")+"Z";
  const W=(x1-x0)*k, H=(y1-y0)*k, clip=`<clipPath id="st${u}q"><rect x="${f(80-W/2-3)}" y="${f(70-H/2-3)}" width="${f(W+6)}" height="${f(H+6)}"/></clipPath>`;
  const base=clip+`<g clip-path="url(#st${u}q)">`+ctx.map(r=>`<path d="${path(r)}" fill="none" stroke="${ink}" stroke-width=".7" stroke-dasharray="1.6 1.4" opacity=".6"/>`).join("")
    +main.map(r=>`<path d="${path(r)}" fill="url(#st${u}h)" stroke="${ink}" stroke-width="1" stroke-linejoin="round"/>`).join("")
    +(sp.lakes?PP_LAKES.map(r=>`<path d="${path(r)}" fill="${skin}" stroke="${ink}" stroke-width=".8" stroke-linejoin="round"/>`).join(""):"")+"</g>";
  const dots=(sp.ids||[]).map(id=>{ const t=TRACKS.find(x=>x.id===id); if(!t) return ""; const [x,y]=P((t.geo.w+t.geo.e)/2,(t.geo.n+t.geo.s)/2), on=visits[id]>0;
    return on?`<circle cx="${f(x)}" cy="${f(y)}" r="4.4" fill="${skin}" stroke="${acc}" stroke-width="1.2"/><circle cx="${f(x)}" cy="${f(y)}" r="2.5" fill="${acc}" stroke="${ink}" stroke-width=".8"/>`
      :`<circle cx="${f(x)}" cy="${f(y)}" r="1.9" fill="${skin}" stroke="${ink}" stroke-width=".7"/>`; }).join("");
  return base+dots;
}
/* ---- emblems for the count / clock / overlap badges ---- */
function ppStarArt(ink,acc,skin){
  const star=(R,r,cx,cy)=>{ let d=""; for(let i=0;i<10;i++){ const a=-Math.PI/2+i*Math.PI/5, rr=i%2?r:R; d+=(i?"L":"M")+(cx+rr*Math.cos(a)).toFixed(1)+" "+(cy+rr*Math.sin(a)).toFixed(1); } return d+"Z"; };
  let rays=""; for(let i=0;i<20;i++){ const a=i*Math.PI/10+Math.PI/20; rays+=`M${(80+32*Math.cos(a)).toFixed(1)} ${(65+32*Math.sin(a)).toFixed(1)}L${(80+(i%2?35:37)*Math.cos(a)).toFixed(1)} ${(65+(i%2?35:37)*Math.sin(a)).toFixed(1)}`; }
  return `<path d="${rays}" stroke="${acc}" stroke-width="1.1" stroke-linecap="round" fill="none"/><path d="${star(27,11.6,80,65)}" fill="${ink}" stroke="${ink}" stroke-width="1.6" stroke-linejoin="round"/><path d="${star(18.6,8,80,65)}" fill="${skin}"/><path d="${star(10.2,4.4,80,65)}" fill="${acc}"/>`;
}
/* four clocks, one hour apart: the four US time zones; a zone you have checked in at is lit */
function ppClocksArt(ink,acc,skin,zones){
  const Z=[["ET",3],["CT",2],["MT",1],["PT",12]], xs=[42.5,67.8,93.2,118.5]; let out=""; const f=n=>n.toFixed(1);
  Z.forEach(([z,h],i)=>{ const cx=xs[i], cy=65, r=10.8, on=zones&&zones.has(z), a=((h%12)/12)*Math.PI*2-Math.PI/2, tk=[0,1,2,3].map(q=>{ const t=q*Math.PI/2; return `M${f(cx+(r-3)*Math.cos(t))} ${f(cy+(r-3)*Math.sin(t))}L${f(cx+(r-1.4)*Math.cos(t))} ${f(cy+(r-1.4)*Math.sin(t))}`; }).join("");
    out+=`<g opacity="${on?1:.36}"><circle cx="${cx}" cy="${cy}" r="${r}" fill="${on?skin:"none"}" stroke="${on?acc:ink}" stroke-width="${on?2.4:1.5}"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${ink}" stroke-width="1.1"/><path d="${tk}" stroke="${ink}" stroke-width=".9"/><path d="M${cx} ${cy}L${f(cx+6.2*Math.cos(a))} ${f(cy+6.2*Math.sin(a))}" stroke="${ink}" stroke-width="1.7" stroke-linecap="round"/><path d="M${cx} ${cy}V${f(cy-8.6)}" stroke="${ink}" stroke-width="1.1" stroke-linecap="round"/><circle cx="${cx}" cy="${cy}" r="1.3" fill="${on?acc:ink}"/><text x="${cx}" y="87" font-size="6.2" font-weight="800" letter-spacing=".8" text-anchor="middle" fill="${ink}">${z}</text></g>`; });
  if(zones&&zones.has("EU")) out+=`<text x="80" y="98" font-size="5.6" font-weight="800" letter-spacing=".8" text-anchor="middle" fill="${acc}">+ EUROPE</text>`;
  return out;
}
/* a stopwatch with four quarters, one per day of a four-day weekend */
function ppStopwatchArt(ink,acc,skin,done){
  const cx=80, cy=73, f=n=>n.toFixed(1), pt=(r,a)=>f(cx+r*Math.cos(a))+" "+f(cy+r*Math.sin(a)); let q="", t="";
  for(let i=0;i<4;i++){ const a0=-Math.PI/2+i*Math.PI/2+.07, a1=a0+Math.PI/2-.14; q+=`<path d="M${pt(10,a0)}L${pt(21,a0)}A21 21 0 0 1 ${pt(21,a1)}L${pt(10,a1)}A10 10 0 0 0 ${pt(10,a0)}Z" fill="${done?acc:"none"}" stroke="${ink}" stroke-width="1"/><text x="${f(cx+15.5*Math.cos(a0+Math.PI/4))}" y="${f(cy+15.5*Math.sin(a0+Math.PI/4)+2)}" font-size="6.6" font-weight="800" text-anchor="middle" fill="${done?skin:ink}">${i+1}</text>`; }
  for(let i=0;i<60;i++){ const a=i*Math.PI/30, r0=i%5?24:22.2; t+=`M${pt(r0,a)}L${pt(26,a)}`; }
  return `<g transform="translate(80 69) scale(1.1) translate(-80 -73)"><rect x="${cx-5}" y="${cy-39}" width="10" height="6.5" rx="1.6" fill="${ink}"/><rect x="${cx-2.4}" y="${cy-34}" width="4.8" height="4" fill="${ink}"/><path d="M${pt(30,-Math.PI/4)}l4.6-4.6" stroke="${ink}" stroke-width="3.4" stroke-linecap="round"/><circle cx="${cx}" cy="${cy}" r="29" fill="none" stroke="${ink}" stroke-width="2.6"/><circle cx="${cx}" cy="${cy}" r="26.4" fill="none" stroke="${ink}" stroke-width=".8"/><path d="${t}" stroke="${ink}" stroke-width=".7"/>${q}<circle cx="${cx}" cy="${cy}" r="3.2" fill="${ink}"/></g>`;
}
/* tally marks, five to a group (four strokes and a slash); one mark per race weekend checked in, the rest faint */
function ppTallyArt(ink,acc,N,have){
  const groups=N/5, f=n=>n.toFixed(1); let out="", idx=0;
  const lay=groups<=2?[[58,48,82],[102,48,82]].slice(0,groups):[[48,46,68],[80,46,68],[112,46,68],[64,76,96],[96,76,96]].slice(0,groups);
  lay.forEach(([cx,y0,y1])=>{ const sw=groups<=2?2.7:2.3, gap=groups<=2?6.2:5.2; let d="";
    for(let j=0;j<4;j++){ const on=idx++<have; d=`<path d="M${f(cx-1.5*gap+j*gap)} ${y0}V${y1}" stroke="${on?ink:ink}" stroke-width="${sw}" stroke-linecap="round" opacity="${on?1:.2}"/>`; out+=d; }
    const on=idx++<have; out+=`<path d="M${f(cx-2.6*gap)} ${y1-3}L${f(cx+2.6*gap)} ${y0+3}" stroke="${on?acc:ink}" stroke-width="${sw}" stroke-linecap="round" opacity="${on?1:.2}"/>`; });
  return out;
}
/* overlapping circles: two series on one day (Double Bill), or the three IMSA / IndyCar / GT weekends (Series Trifecta) */
function ppVennArt(ink,acc,kind){
  const K=kind==="trio"?[[68,60,17,"#E0A100","IMSA",62,57],[92,60,17,"#2E7D5B","INDY",98,57],[80,81,17,"#3452D9","GTWC",80,92]]:[[67,70,20,ink,"",0,0],[93,70,20,acc,"",0,0]];
  return (kind==="trio"?"":"")+K.map(([x,y,r,c])=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" fill-opacity="${kind==="trio"?.55:.5}" stroke="${ink}" stroke-width="1.3"/>`).join("")+(kind==="trio"?K.map(([x,y,r,c,t,tx,ty])=>`<text x="${tx}" y="${ty}" font-size="5.4" font-weight="800" letter-spacing=".5" text-anchor="middle" fill="${ink}">${t}</text>`).join(""):`<text x="80" y="73.6" font-size="10" font-weight="800" text-anchor="middle" fill="${ink}">2</text>`);
}
/* track ids in the order you first checked in at them (for the Road Tripper route) */
function ppVisitOrder(){ const seen=[]; ppLoad().stamps.slice().sort((a,b)=>(a.at||0)-(b.at||0)).forEach(x=>{ if(!seen.includes(x.t)) seen.push(x.t); }); return seen; }
/* world / Europe maps for the series that race abroad (coastlines: js/worldland.js, Natural Earth). Returns a projection into the stamp's 160 box. */
let ppRegFit={};
function ppRegionProj(region){
  if(ppRegFit[region]) return ppRegFit[region];
  if(region==="europe"){ const k=3.0, c=Math.cos(48*Math.PI/180); return ppRegFit[region]=(lon,lat)=>[80+(lon-10)*c*k,61-(lat-48.25)*k]; }
  const A1=1.340264,A2=-0.081106,A3=0.000893,A4=0.003796, ee=(lon,lat)=>{ const th=Math.asin(Math.sqrt(3)/2*Math.sin(lat*Math.PI/180)), t2=th*th, t6=t2*t2*t2;
    return [2*Math.sqrt(3)*(lon*Math.PI/180)*Math.cos(th)/(3*(9*A4*t6*t2+7*A3*t6+3*A2*t2+A1)), th*(A1+A2*t2+A3*t6+A4*t6*t2)]; };
  const w=ee(180,0)[0]*2, k=118/w; return ppRegFit[region]=(lon,lat)=>{ const p=ee(lon,lat); return [80+p[0]*k,72-(p[1]-0.07)*k]; };
}
const ppInRegion=(t,region)=>{ const la=(t.geo.n+t.geo.s)/2, lo=(t.geo.w+t.geo.e)/2; return region==="europe"?(la>35.5&&la<61&&lo>-11&&lo<31):true; };
/* the grasshopper for the Track Hopper stamp (js/hopper.js): its own colours, or recoloured into the stamp's ink */
function ppHopArt(art,mode,ink,skin,w,cx,ground){
  if(!art) return "";
  const [vx,vy,vw,vh]=art.vb, s=w/vw, n=v=>v.toFixed(1).replace(/\.0$/,""), h=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)), pale=ppMix(ink,skin,.88);
  const col=c=>{ if(mode!=="ink") return c; const [r,g,b]=h(c), L=(.299*r+.587*g+.114*b)/255; return ppMix(ink,pale,Math.min(1,Math.max(0,(L-.15)/.7))); };
  return `<ellipse cx="${n(cx+w*.04)}" cy="${n(ground-w*.02)}" rx="${n(w*.34)}" ry="${n(w*.03)}" fill="${ink}" opacity=".15"/><g transform="translate(${n(cx-w/2)} ${n(ground-vh*s)}) scale(${s.toFixed(4)}) translate(${-vx} ${-vy})" stroke-linejoin="round">`
    +art.p.map(q=>{ const c=col(q[1]), o=q[2]&&q[2]<1?` fill-opacity="${q[2]}"`:""; return `<path d="${q[0]}" fill="${c}"${o} fill-rule="evenodd" stroke="${c}"${o} stroke-width=".4"/>`; }).join("")+`</g>`;
}
/* Grand Tourer: a ten-sided stamp, an X (ten) in the middle and ten wedges. Wedge n holds the outline of the nth track you
   visited (in order); an unvisited wedge is an empty dot. o.order overrides the visit order (previews). */
function ppDecagon(d,o){
  const sp=PP_SERIES[d.sty], locked=!!o.locked, ink=locked?"rgba(110,98,72,.5)":sp.ink, u=++ppUid, rough=!locked&&o.rough!==false, f=n=>n.toFixed(1);
  const st=o.stats||(locked?null:ppStats(ppLoad())), vs=o.visits||(st?st.visits:{});
  const nWk=o.order?o.order.length:(st?st.weekends:0), wk=sp.mode==="weekends", order=(o.order||(wk?Array(Math.min(10,nWk)).fill("x"):(typeof ppView!=="undefined"&&ppView||locked?Object.keys(vs).filter(id=>vs[id]>0):ppVisitOrder()))).filter(id=>wk||(vs[id]>0&&TRACKS.some(x=>x.id===id))).slice(0,10);
  const poly=r=>{ let s=""; for(let k=0;k<10;k++){ const a=(-72+36*k)*Math.PI/180; s+=(k?"L":"M")+f(80+r*Math.cos(a))+" "+f(80+r*Math.sin(a)); } return s+"Z"; };
  let wedges="", spokes="";
  for(let i=0;i<10;i++){
    const a=(-90+36*i)*Math.PI/180, ad=a+Math.PI/10, cx=80+33*Math.cos(a), cy=80+33*Math.sin(a), id=order[i], t=id&&TRACKS.find(x=>x.id===id);
    spokes+=`M${f(80+16*Math.cos(ad))} ${f(80+16*Math.sin(ad))}L${f(80+50*Math.cos(ad))} ${f(80+50*Math.sin(ad))}`;
    if(wk){ const got=i<order.length, a0=a-Math.PI/10, a1=a+Math.PI/10, P=(r,b)=>f(80+r*Math.cos(b))+" "+f(80+r*Math.sin(b));
      wedges+=`<path d="M${P(17,a0)}L${P(50,a0)}A50 50 0 0 1 ${P(50,a1)}L${P(17,a1)}A17 17 0 0 0 ${P(17,a0)}Z" fill="${got?sp.ink:"none"}" opacity="${got?.88:1}"/><text x="${f(cx)}" y="${f(cy+3.6)}" font-size="10.5" font-weight="800" text-anchor="middle" fill="${got?"#F3EAD2":ink}" opacity="${got?1:locked?.35:.3}">${i+1}</text>`; continue; }
    wedges+=t?`<svg x="${f(cx-9.5)}" y="${f(cy-9.5)}" width="19" height="19" ${ppOutline(t,19,{c:sp.ink,w:1.5})}</svg>`
      :`<circle cx="${f(cx)}" cy="${f(cy)}" r="1.5" fill="${ink}" opacity="${locked?.5:.3}"/>`;
  }
  const filt=ppFilter(u,rough);
  return `<svg class="stamp${locked?" locked":""}" viewBox="0 0 160 160" aria-hidden="true"><defs><path id="st${u}t" d="M 21.5,80 A 58.5,58.5 0 0 1 138.5,80"/><path id="st${u}b" d="M 14.5,80 A 65.5,65.5 0 0 0 145.5,80"/>${filt}</defs>
    <g${rough?` filter="url(#st${u}f)"`:""} opacity="${locked?1:.93}"><path d="${poly(77)}" fill="none" stroke="${ink}" stroke-width="3.2" stroke-linejoin="round"${locked?' stroke-dasharray="5 4"':""}/><path d="${poly(72)}" fill="none" stroke="${ink}" stroke-width="1" stroke-linejoin="round"/>
    <circle cx="80" cy="80" r="50.5" fill="none" stroke="${ink}" stroke-width="1.6"/><path d="${spokes}" stroke="${ink}" stroke-width="1" fill="none" stroke-linecap="round"/>${wedges}
    ${locked?"":`<text font-size="9.6" font-weight="800" letter-spacing="1.6" fill="${ink}"><textPath href="#st${u}t" startOffset="50%" text-anchor="middle">${sp.top}</textPath></text><text font-size="8.2" font-weight="800" letter-spacing="1.3" fill="${ink}"><textPath href="#st${u}b" startOffset="50%" text-anchor="middle">${sp.bot}</textPath></text>`}
    <text x="80" y="${locked?87:88}" font-family="Georgia,'Times New Roman',serif" font-size="${sp.mid?sp.midSize||21:26}" font-weight="900" text-anchor="middle" fill="${ink}" ${locked?'opacity=".5"':""}>${sp.mid||"X"}</text></g></svg>`;
}
/* Season Ticket: a ticket with a perforated stub each side and a 5 x 5 grid of numbered punches, one punched per race weekend. */
function ppTicket(d,o){
  const sp=PP_SERIES[d.sty], locked=!!o.locked, ink=locked?"rgba(110,98,72,.5)":sp.ink, acc=locked?"rgba(110,98,72,.5)":(sp.acc||sp.ink), u=++ppUid, rough=!locked&&o.rough!==false, f=n=>n.toFixed(1);
  const st=o.stats||(locked?null:ppStats(ppLoad())), got=Math.min(25,o.order?o.order.length:(st?st.weekends:0)), real=sp.acc||sp.ink;   /* a stamp you do not hold yet still shows your punches so far */
  const shape="M10 22H150V68A9 9 0 0 0 150 86V138H10V86A9 9 0 0 0 10 68Z", inner="M15 27H145V70.5A6 6 0 0 0 145 83.5V133H15V83.5A6 6 0 0 0 15 70.5Z";
  let punch=""; for(let i=0;i<25;i++){ const x=80+((i%5)-2)*14.5, y=63+Math.floor(i/5)*12.6, on=i<got;
    punch+=on?`<circle cx="${f(x)}" cy="${f(y)}" r="5.3" fill="${real}"/><text x="${f(x)}" y="${f(y+2.2)}" font-size="6.4" font-weight="800" text-anchor="middle" fill="#F3EAD2">${i+1}</text>`
      :`<circle cx="${f(x)}" cy="${f(y)}" r="5.3" fill="none" stroke="${ink}" stroke-width=".9" opacity="${locked?.45:.5}"/><text x="${f(x)}" y="${f(y+2.2)}" font-size="6.4" font-weight="800" text-anchor="middle" fill="${ink}" opacity="${locked?.3:.35}">${i+1}</text>`; }
  const filt=ppFilter(u,rough);
  return `<svg class="stamp${locked?" locked":""}" viewBox="0 0 160 160" aria-hidden="true"><defs>${filt}</defs>
    <g${rough?` filter="url(#st${u}f)"`:""} opacity="${locked?1:.93}"><path d="${shape}" fill="none" stroke="${ink}" stroke-width="3" stroke-linejoin="round"${locked?' stroke-dasharray="5 4"':""}/><path d="${inner}" fill="none" stroke="${ink}" stroke-width=".9"/>
    <path d="M30 46V121M130 46V121" stroke="${ink}" stroke-width="1" stroke-dasharray="1.6 2.2" fill="none"/><path d="M20 49H140M20 122H140" stroke="${ink}" stroke-width=".9" fill="none"/>
    ${locked?"":`<text x="80" y="43" font-size="11.5" font-weight="800" letter-spacing="2.4" text-anchor="middle" fill="${ink}">${sp.top}</text><text x="80" y="129.6" font-size="8" font-weight="800" letter-spacing="1.6" text-anchor="middle" fill="${ink}">${sp.bot}</text>`}
    ${punch}</g></svg>`;
}
/* the centre picture sits in the middle of the ring now that the date is in the ring's wording: [dx,dy] in stamp units, measured from the drawn picture, to centre the whole group (picture plus its dots/flags) */
const PP_NUDGE={tracktypes:[0,3],roadringers:[0,3],f1street:[0,4],f1classic:[0,5],superspeed:[0,3],crown:[0,4],f1night:[6,0],desert:[0,5],latin:[0,6],risingsun:[0,5],grandprix:[0,3],cathedrals:[0,2],border:[0,2],lakes:[0,-2],italian:[0,-3],iberian:[0,-4]};
const ppNudge=(d,c)=>{ const n=PP_NUDGE[d.id]; return n?`<g transform="translate(${n[0]} ${n[1]})">${c}</g>`:c; };
function seriesStamp(d,o){
  o=o||{}; if(PP_SERIES[d.sty].kind==="ticket") return ppTicket(d,o); if(PP_SERIES[d.sty].kind==="deca") return ppDecagon(d,o); const sp=PP_SERIES[d.sty], locked=!!o.locked, ink=locked?"rgba(110,98,72,.55)":sp.ink, acc=locked?"rgba(110,98,72,.55)":sp.acc, u=++ppUid;
  const top=sp.top, bot=sp.bot, rough=!locked&&o.rough!==false, proj=sp.region?ppRegionProj(sp.region):ppMapProj();
  const st=o.stats||(locked?null:ppStats(ppLoad())), lsrc=PP_LIST_SRC[d.id], visits=PP_COUNT_DOTS[d.id]&&st&&st[lsrc]?ppCountVisits(d.id,sp,st):(lsrc&&st&&st[lsrc])?ppSetVisits(st[lsrc]):(o.visits||(st?st.visits:{})), path=r=>"M"+r.map(([x,y])=>proj(x,y).map(v=>v.toFixed(1)).join(" ")).join("L")+"Z";
  let ticks=""; for(let i=0;i<72;i++){ const a=i*Math.PI/36, r0=i%6===0?65:66.5, r1=69; ticks+=`M${(80+r0*Math.cos(a)).toFixed(2)} ${(80+r0*Math.sin(a)).toFixed(2)}L${(80+r1*Math.cos(a)).toFixed(2)} ${(80+r1*Math.sin(a)).toFixed(2)}`; }
  const venues=sp.kind&&sp.kind!=="tracks"?[]:ppVenues(sp), at=v=>proj(v.lon,v.lat).map(n=>n.toFixed(1)).join(" ");
  const stops=sp.route==="visited"?(o.order||(locked?[]:ppVisitOrder())).map(id=>venues.find(v=>v.ids.includes(id))).filter(v=>v&&v.ids.some(i=>visits[i]>0)):(sp.route?venues:[]);
  const route=stops.length>1?`<path d="M${stops.map(at).join("L")}" fill="none" stroke="${acc}" stroke-width="1.1" stroke-dasharray="2.6 2" stroke-linecap="round" stroke-linejoin="round"/>`:"";
  const dots=venues.map(v=>{ const [x,y]=proj(v.lon,v.lat).map(n=>n.toFixed(1)), on=v.ids.some(i=>visits[i]>0);
    return on?`<circle cx="${x}" cy="${y}" r="4" fill="#F3EAD2" stroke="${acc}" stroke-width="1.1"/><circle cx="${x}" cy="${y}" r="2.2" fill="${acc}" stroke="${ink}" stroke-width=".8"/>`
      :`<circle cx="${x}" cy="${y}" r="1.5" fill="#F3EAD2" stroke="${ink}" stroke-width=".6" opacity=".9"/>`; }).join("");
  const map=sp.region?`<g clip-path="url(#st${u}c)"><path d="${(ppArt("world")||[]).map(r=>"M"+r.map(([x,y])=>proj(x,y).map(v=>v.toFixed(1)).join(" ")).join("L")+"Z").join("")}" fill="url(#st${u}h)" stroke="${ink}" stroke-width=".5" stroke-linejoin="round"/></g>${route}${dots}`:`<g clip-path="url(#st${u}k)"><path d="${path(PP_LAND[1])}" fill="url(#st${u}hl)"/></g><g clip-path="url(#st${u}c)"><path d="${path(PP_LAND[0])}" fill="url(#st${u}h)" stroke="${ink}" stroke-width=".6" stroke-linejoin="round"/></g>${route}${dots}`;
  const abroad=sp.kind==="tracks"?Object.keys(visits).filter(id=>visits[id]>0&&!venues.some(v=>v.ids.includes(id))).length:0;
  const vis4=id=>visits[id]>0, nO=(sp.ids||[]).length, cells=nO===1?[[46,44]]:nO===6?[[22,40],[61,40],[100,40],[22,70],[61,70],[100,70]]:nO===2?[[40,48],[82,48]]:nO===3?[[22,50],[61,50],[100,50]]:nO===5?[[43,36],[83,36],[24,68],[61,68],[98,68]]:[[42,36],[80,36],[42,69],[80,69]], cw=nO===1?68:nO>=5?36:38, ch=nO===1?58:nO===5?28:nO===6?28:nO>=4?31:34;
  const any=sp.any;      /* any: lit as soon as one of the circuits is visited */
  const centre=sp.kind==="flags"?ppFlags(ink,acc,"#F3EAD2")
    :sp.kind==="states"?ppStateArt(sp,ink,acc,"#F3EAD2",u,visits,locked)
    :sp.kind==="ofcar"?(locked?`<g opacity=".5">${ppOfCar("#8E8670","#8E8670","#F3EAD2",104,80,92)}</g>`:ppOfCar(ink,acc,"#F3EAD2",104,80,92))
        :sp.kind==="dolls"?(function(){ const D=ppArt("dolls"); if(!D) return ""; const nv=st&&st.nv, got=l=>nv?l.some(i=>nv.has(i)):!!o.visits&&!locked; const on=[got(NASCAR_SUPER),got(NASCAR_MID),got(NASCAR_SHORT)];   /* big doll = superspeedway, middle = intermediate, small = short track */
          return [0,1,2].map(g=>'<g opacity="'+(on[g]?1:locked?.45:.3)+'">'+ppHopArt({vb:D.vb,p:D.p.filter(r=>r[3]===g)},on[g]?"orig":"ink",on[g]?ink:"#8E8670","#F3EAD2",104,80,114)+'</g>').join(""); })()
        :sp.kind==="triart"?(function(){ const T=ppArt("triple"); if(!T) return ""; const at=id=>st&&st.endLong?st.endLong.has(id):vis4(id), on={a:at("daytona"),b:at("sebring"),c:at("road-atlanta")}; const one=(k,cx,w)=>'<g opacity="'+(on[k]?1:locked?.45:.28)+'">'+ppHopArt(T[{a:"stop",b:"prop",c:"skel"}[k]],on[k]?"orig":"ink",on[k]?ink:"#8E8670","#F3EAD2",w,cx,102)+'</g>'; return one("a",40,22)+one("b",80,40)+one("c",120,26); })()
        :sp.kind==="tour"?(function(){ const T=ppArt("tour"); if(!T) return ""; const [vx,vy,vw,vh]=T.vb, w=sp.w||102, s=w/vw, gx=80-w/2, gy=(sp.g||113)-vh*s, k=2.5, pk=T.pin[0];
      const pins=T.pins.map(([id,x,y])=>{ const on=!locked&&visits[id]>0; return `<g transform="translate(${(gx+(x-vx)*s).toFixed(1)} ${(gy+(y-vy)*s).toFixed(1)}) scale(${(s*k).toFixed(4)})"><path d="${pk[0]}" fill="${on?'#EB1B24':locked?'#B9B2A0':'#9AA3AD'}" fill-opacity="${on?1:.8}" fill-rule="evenodd" stroke="${on?'#7A0E14':'#5C6470'}" stroke-width="${on?9:7}" stroke-linejoin="round"/></g>`; }).join("");
      return (locked?'<g opacity=".45">'+ppHopArt(T,"ink","#8E8670","#F3EAD2",w,80,sp.g||113)+'</g>':ppHopArt(T,"orig",ink,"#F3EAD2",w,80,sp.g||113))+pins; })()
    :sp.kind==="pistons"?(function(){ const lit=locked?Math.min(4,(st&&st.marDays)||0):4, f=n=>n.toFixed(1); let s=`<rect x="35" y="49" width="90" height="62" rx="6" fill="none" stroke="${ink}" stroke-width="1.8"/><path d="M40 108H120" stroke="${ink}" stroke-width="3.4" stroke-linecap="round"/>`;
      for(let k=0;k<4;k++){ const cx=80+(k-1.5)*21, on=k<lit, y=on?54:77;
        s+=`<rect x="${f(cx-8.5)}" y="53" width="17" height="46" rx="2" fill="none" stroke="${ink}" stroke-width=".9" opacity=".45"/>`
          +`<path d="M${f(cx)} ${y+13}V106" stroke="${ink}" stroke-width="2.2" stroke-linecap="round" opacity="${on?1:.5}"/><circle cx="${f(cx)}" cy="106" r="3.2" fill="#F3EAD2" stroke="${ink}" stroke-width="1.5"/>`
          +`<rect x="${f(cx-7)}" y="${y}" width="14" height="13" rx="2.2" fill="${on?sp.acc:"none"}" stroke="${on?sp.ink:ink}" stroke-width="1.5" opacity="${on?1:.55}"/><path d="M${f(cx-7)} ${y+3.6}H${f(cx+7)}M${f(cx-7)} ${y+6.2}H${f(cx+7)}" stroke="${on?ink:ink}" stroke-width=".8" opacity="${on?.85:.55}"/>`
          +`<text x="${f(cx)}" y="${y+11.8}" font-size="5.6" font-weight="800" text-anchor="middle" fill="${on?"#F3EAD2":ink}" opacity="${on?1:.55}">${k+1}</text>`; }
      return s; })()
    :sp.kind==="lights"?(function(){ const on=!locked, f=n=>n.toFixed(1); let s=`<path d="M52 43V51M108 43V51" stroke="${ink}" stroke-width="2.4" stroke-linecap="round"/><rect x="33" y="50" width="94" height="6" rx="3" fill="${ink}"/>`;
      for(let k=0;k<5;k++){ const cx=80+(k-2)*18.5;
        s+=`<rect x="${f(cx-7.8)}" y="55" width="15.6" height="42" rx="4.5" fill="${on?ink:"none"}" stroke="${ink}" stroke-width="${on?0:1.6}"/>`;
        [69,84].forEach(cy=>{ s+=on?`<circle cx="${f(cx)}" cy="${cy}" r="7.6" fill="#E8202A" opacity=".28"/><circle cx="${f(cx)}" cy="${cy}" r="5.2" fill="#E8202A"/><circle cx="${f(cx-1.6)}" cy="${cy-1.7}" r="1.5" fill="#FFD9D6" opacity=".85"/>`
          :`<circle cx="${f(cx)}" cy="${cy}" r="5" fill="none" stroke="${ink}" stroke-width="1.2" opacity=".6"/>`; }); }
      return s+(on?`<text x="80" y="111" font-size="6.8" font-weight="800" letter-spacing="2.2" text-anchor="middle" fill="${ink}">LIGHTS OUT</text>`:""); })()
            :sp.kind==="board"?(function(){ const f=n=>n.toFixed(1), seen=locked&&!st?[]:ppHeadSeen(st||ppStats(ppLoad())), got=o.order||seen;
      const NAME={imsa:"IMSA",indycar:"INDYCAR",gtwca:"GT AMERICA",gtwce:"GT EUROPE",gtwcau:"GT AUS",gtwcasia:"GT ASIA",nascar:"NASCAR",f1:"FORMULA 1",wec:"WEC",motogp:"MOTOGP"};
      return [0,1,2].map(i=>{ const c=54+i*26, sid=got[i], on=!!sid, rk=locked&&!on?"#8E8670":sp.ink, k=on?1:.3;
        return `<g><rect x="31" y="${f(c-11)}" width="98" height="22" rx="11" fill="none" stroke="${rk}" stroke-width="1.5" opacity="${k}"${on?"":' stroke-dasharray="3 3"'}/><circle cx="42.5" cy="${f(c)}" r="7" fill="${on?sp.ink:"none"}" stroke="${rk}" stroke-width="1.3" opacity="${k}"/><text x="42.5" y="${f(c+3.4)}" font-size="9.4" font-weight="800" text-anchor="middle" fill="${on?"#F3EAD2":rk}" opacity="${on?1:.45}">${i+1}</text>${on?`<text x="88" y="${f(c+3.4)}" font-size="9.4" font-weight="800" letter-spacing="1.1" text-anchor="middle" fill="${rk}" opacity="${locked?.8:1}">${NAME[sid]||sid.toUpperCase()}</text>`:""}</g>`; }).join(""); })()
    :sp.kind==="img"?(function(){ const A=ppArt(sp.art); if(!A) return ""; const w=sp.w||98, h=A.vb[3]*w/A.vb[2], y=(sp.g||108)-h;
      return `<ellipse cx="82" cy="${(sp.g||108)-1}" rx="${(w*.36).toFixed(1)}" ry="2.4" fill="${ink}" opacity="${locked?.08:.15}"/><image href="${A.img}" x="${(80-w/2).toFixed(1)}" y="${y.toFixed(1)}" width="${w}" height="${h.toFixed(1)}"${locked?' opacity=".4" style="filter:grayscale(1)"':""}/>`; })()
    :sp.kind==="hero"?(function(){ const tk=TRACKS.find(x=>x.id===sp.ids[0]); if(!tk) return ""; const f=n=>n.toFixed(1); let m="";
      if(sp.motif==="bricks") for(let r=0;r<3;r++) for(let c=0;c<7;c++){ const x=47+c*9.4+(r%2?4.7:0), y=98+r*5.4; if(x+8.6<=113&&x>=47) m+=`<rect x="${f(x)}" y="${f(y)}" width="8.6" height="4.4" rx=".6" fill="${acc}" opacity=".85"/>`; }
      else if(sp.motif==="waves") for(let r=0;r<2;r++){ let d=`M48 ${103+r*6}`; for(let k=0;k<8;k++) d+=`q4 ${k%2?3:-3} 8 0`; m+=`<path d="${d}" fill="none" stroke="${acc}" stroke-width="1.8" stroke-linecap="round" opacity=".9"/>`; }
      else if(sp.motif==="trees") for(let k=0;k<8;k++){ const x=49+k*8.8, h=7+(k%3)*2; m+=`<path d="M${f(x)} 112l4-${h}l4 ${h}z" fill="${acc}" opacity=".9"/>`; }
      else m=`<path d="M48 106H66M94 106H112" stroke="${ink}" stroke-width="1.2" stroke-linecap="round"/><text x="80" y="110" font-size="11" font-weight="800" letter-spacing="1.5" text-anchor="middle" fill="${acc}">24H</text>`;
      return `<svg x="45" y="38" width="70" height="56" ${ppOutline(tk,62,{c:ink,w:2.8})}</svg>`+(locked?`<g opacity=".4">${m}</g>`:m); })()
    :sp.kind==="clock24"?(function(){ const f=n=>n.toFixed(1); let s=`<circle cx="80" cy="80" r="30" fill="${acc}" fill-opacity="${locked?0:.18}" stroke="${ink}" stroke-width="2.2"/>`;
      for(let i=0;i<24;i++){ const a=i*Math.PI/12, big=i%6===0, r0=big?22:25, r1=28; s+=`<path d="M${f(80+r0*Math.sin(a))} ${f(80-r0*Math.cos(a))}L${f(80+r1*Math.sin(a))} ${f(80-r1*Math.cos(a))}" stroke="${ink}" stroke-width="${big?2:1}" stroke-linecap="round"/>`; }
      return s+`<text x="80" y="87.5" font-size="21" font-weight="800" text-anchor="middle" fill="${ink}">24</text><path d="M80 80V54" stroke="${acc}" stroke-width="2.4" stroke-linecap="round" opacity="${locked?.4:1}"/>`; })()
    :sp.kind==="pair"?(function(){ let s=""; [[40,"1"],[88,"2"]].forEach(([x,n])=>{ s+=`<rect x="${x}" y="62" width="34" height="38" rx="6" fill="none" stroke="${ink}" stroke-width="2.2"/><text x="${x+17}" y="76" font-size="6.6" font-weight="800" letter-spacing="1.4" text-anchor="middle" fill="${ink}">YEAR</text><text x="${x+17}" y="94" font-size="19" font-weight="800" text-anchor="middle" fill="${ink}">${n}</text>`; });
      return s+`<path d="M60 56Q80 36 100 56" fill="none" stroke="${acc}" stroke-width="2.4" stroke-linecap="round"/><path d="M95 49l6 7l-9 2.6" fill="none" stroke="${acc}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`; })()
    :sp.kind==="crew"?`<circle cx="65" cy="80" r="24" fill="${acc}" fill-opacity="${locked?0:.3}" stroke="${ink}" stroke-width="2.2"/><circle cx="95" cy="80" r="24" fill="${ink}" fill-opacity="${locked?0:.22}" stroke="${ink}" stroke-width="2.2"/><text x="54" y="83" font-size="7.4" font-weight="800" letter-spacing=".8" text-anchor="middle" fill="${ink}">YOU</text><text x="106" y="83" font-size="6.2" font-weight="800" letter-spacing=".4" text-anchor="middle" fill="${ink}">FRIEND</text><path d="M74.5 80l4.2 4.6l8-10.4" fill="none" stroke="${locked?ink:acc}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>`
    :sp.kind==="podium"?(function(){ const f=n=>n.toFixed(1), all=sp.n===3; let s="";
      [[42,20,"2",all],[64,32,"1",true],[86,14,"3",all]].forEach(([x,h,n,on])=>{ const y=112-h; s+=`<rect x="${x}" y="${y}" width="22" height="${h}" fill="${on?ink:"none"}" stroke="${ink}" stroke-width="1.8" ${on?"":'opacity=".45"'}/><text x="${x+11}" y="${f(y+Math.min(h-3,13))}" font-size="${h>25?14:10}" font-weight="800" text-anchor="middle" fill="${on?"#F3EAD2":ink}" ${on?"":'opacity=".5"'}>${n}</text>`; });
      const ck=(cx,cy)=>`<path d="M${cx-4} ${cy}l3.4 3.8l6.2-8" fill="none" stroke="${acc}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>`;
      return s+(all?ck(53,84)+ck(75,72)+ck(97,90):ck(75,72))+(all?`<path d="M75 40l2.6 5.4l5.9.8l-4.3 4.1l1 5.8l-5.2-2.8l-5.2 2.8l1-5.8l-4.3-4.1l5.9-.8z" fill="${acc}" ${locked?'opacity=".5"':""}/>`:""); })()
    :sp.kind==="sunart"?(function(){ const a=ppArt(sp.art), art=locked?'<g opacity=".45">'+ppHopArt(a,"ink","#8E8670","#F3EAD2",sp.w,80,sp.g)+'</g>':ppHopArt(a,"orig",ink,"#F3EAD2",sp.w,80,sp.g);
      const wv=sp.waves?[0,1].map(r=>{ let d=`M${40+r*7} ${(sp.g-9+r*6).toFixed(1)}`; for(let k=0;k<(r?6:7);k++) d+=`q3.4 ${k%2?2.6:-2.6} 6.8 0`; return `<path d="${d}" fill="none" stroke="${locked?"#8E8670":sp.bandInk}" stroke-width="1.6" stroke-linecap="round" opacity="${locked?.4:.85}"/>`; }).join(""):"";
      if(sp.contDots){ const n=(st&&st.cont)?st.cont.size:0; return art+[0,1,2].map(i=>{ const on=i<n; return `<circle cx="${64+i*16}" cy="${sp.dy||116}" r="4.2" fill="${on?acc:"none"}" stroke="${ink}" stroke-width="1.3" opacity="${on?1:.5}"/>`; }).join(""); }
      return art+wv+sp.dots.map((id,i)=>{ const on=vis4(id); const cx=80+(i-(sp.dots.length-1)/2)*(sp.stars?24:sp.cheese?23:sp.flags?20:sp.tricolor?20:sp.cape?20:16), cy=sp.dy||116;
        if(sp.stars){ const R=7, pts=[]; for(let k=0;k<10;k++){ const a=-Math.PI/2+k*Math.PI/5, r=k%2?R*.4:R; pts.push((cx+r*Math.cos(a)).toFixed(1)+" "+(cy+r*Math.sin(a)).toFixed(1)); } return `<path d="M${pts.join("L")}Z" fill="${on?"#B8202A":"none"}" stroke="${on?"#7A1018":ink}" stroke-width="1.3" stroke-linejoin="round" opacity="${on?1:.5}"/>`; }
        if(sp.cape){ return `<g opacity="${on?1:.45}"><path d="M${cx-6} ${cy-5}C${cx-1} ${cy-8} ${cx+4} ${cy-6} ${cx+6} ${cy-3}L${cx+4} ${cy+5}C${cx} ${cy+3} ${cx-3} ${cy+6} ${cx-6} ${cy+3}Z" fill="${on?"#C8202A":"none"}" stroke="${on?"#7A0A12":ink}" stroke-width="1.2" stroke-linejoin="round"/></g>`; }
        if(sp.tricolor){ const x=cx-6, y=cy-4.5; return `<g opacity="${on?1:.45}"><rect x="${x}" y="${y}" width="4" height="9" fill="${on?"#2E8B57":"none"}"/><rect x="${x+4}" y="${y}" width="4" height="9" fill="${on?"#F7F2E6":"none"}"/><rect x="${x+8}" y="${y}" width="4" height="9" fill="${on?"#C8202A":"none"}"/><rect x="${x}" y="${y}" width="12" height="9" fill="none" stroke="${ink}" stroke-width="1.1"/></g>`; }
        if(sp.flags){ const x=cx-5, y=cy-7, ck=[0,1].map(r=>[0,1,2].map(c=>`<rect x="${(x+c*3.3).toFixed(1)}" y="${(y+r*3.3).toFixed(1)}" width="3.3" height="3.3" fill="${(r+c)%2?(on?"#F7F2E6":"none"):(on?ink:"none")}"/>`).join("")).join(""); return `<g opacity="${on?1:.5}"><path d="M${x} ${y-1}V${y+14}" stroke="${ink}" stroke-width="1.4" stroke-linecap="round"/>${ck}<rect x="${x}" y="${y}" width="9.9" height="6.6" fill="none" stroke="${ink}" stroke-width="1"/></g>`; }
        if(sp.cheese){ const CH=ppArt("cheese"); if(CH) return `<image href="${CH.img}" x="${(cx-9).toFixed(1)}" y="${(cy-8).toFixed(1)}" width="18" height="${(18*CH.vb[3]/CH.vb[2]).toFixed(1)}"${on?"":' opacity=".4" style="filter:grayscale(1)"'}/>`; const c=on?"#F2B722":"none"; return `<path d="M${cx-8} ${cy+4}L${cx+8} ${cy+4}L${cx+8} ${cy-5.5}L${cx-8} ${cy+1.5}Z" fill="${c}" stroke="${on?"#7A5A00":ink}" stroke-width="1.3" stroke-linejoin="round" opacity="${on?1:.5}"/><circle cx="${cx-3}" cy="${cy+2.2}" r="1.1" fill="${on?"#C98400":"none"}" stroke="${on?"none":ink}" stroke-width=".7" opacity="${on?1:.5}"/><circle cx="${cx+3.4}" cy="${cy-.8}" r="1.5" fill="${on?"#C98400":"none"}" stroke="${on?"none":ink}" stroke-width=".7" opacity="${on?1:.5}"/>`; }
        return `<circle cx="${cx}" cy="${cy}" r="4.2" fill="${on?acc:"none"}" stroke="${on?ink:ink}" stroke-width="1.3" opacity="${on?1:.5}"/>`; }).join(""); })()
    :sp.kind==="bama"?(function(){ const f=n=>n.toFixed(1), S=[["Alabama","barber","#2F7A5F"],["Georgia","road-atlanta","#E8845A"]];      /* the two states side by side; each fills in once you have visited its track */
      const all=S.flatMap(([n])=>PP_STATES[n]).flat().map(([x,y])=>ppAlbers(x,y)), xs=all.map(p=>p[0]), ys=all.map(p=>p[1]), x0=Math.min(...xs), x1=Math.max(...xs), y0=Math.min(...ys), y1=Math.max(...ys), k=Math.min(90/(x1-x0),78/(y1-y0));
      const P=(lon,lat)=>{ const q=ppAlbers(lon,lat); return [80+(q[0]-(x0+x1)/2)*k, 80+(q[1]-(y0+y1)/2)*k]; };
      return S.map(([n,id,c])=>PP_STATES[n].map(r=>`<path d="M${r.map(([x,y])=>P(x,y).map(f).join(" ")).join("L")}Z" fill="${vis4(id)?c:`url(#st${u}h)`}" stroke="${ink}" stroke-width="1.5" stroke-linejoin="round"/>`).join("")).join("")
        +S.map(([n,id])=>{ const t=TRACKS.find(x=>x.id===id); if(!t) return ""; const [x,y]=P((t.geo.w+t.geo.e)/2,(t.geo.n+t.geo.s)/2);
          return vis4(id)?`<circle cx="${f(x)}" cy="${f(y)}" r="4.6" fill="#F3EAD2" stroke="${ink}" stroke-width="1.2"/><circle cx="${f(x)}" cy="${f(y)}" r="2.2" fill="${ink}"/>`:`<circle cx="${f(x)}" cy="${f(y)}" r="2.6" fill="#F3EAD2" stroke="${ink}" stroke-width="1"/>`; }).join(""); })()
    :sp.kind==="eustars"?(function(){ const f=n=>n.toFixed(2), eu=new Set(TRACKS.filter(x=>/^Europe\//.test(x.tz||"")).map(x=>x.id));
      const src=o.order||(locked||(typeof ppView!=="undefined"&&ppView)?Object.keys(visits):ppVisitOrder()), mine=[...new Set(src)].filter(id=>eu.has(id)&&visits[id]>0), n=Math.min(3,mine.length), lit=locked?n*4:12, tr=mine.slice(0,3).map(id=>TRACKS.find(x=>x.id===id));
      let s=`<circle cx="80" cy="80" r="50" fill="${locked?"#8E8670":"#1F3F8F"}" fill-opacity="${locked?.18:1}" stroke="${ink}" stroke-width="1.6"/>`;
      for(let i=0;i<12;i++){ const a=-Math.PI/2+i*Math.PI/6, cx=80+41*Math.cos(a), cy=80+41*Math.sin(a), R=4.4, on=i<lit, pts=[]; for(let k=0;k<10;k++){ const b=-Math.PI/2+k*Math.PI/5, r=k%2?R*.4:R; pts.push(f(cx+r*Math.cos(b))+" "+f(cy+r*Math.sin(b))); }
        s+=`<path d="M${pts.join("L")}Z" fill="${on?"#FFCC00":"none"}" stroke="${on?"#FFCC00":(locked?"#8E8670":"#9DB0E0")}" stroke-width=".8" stroke-linejoin="round" opacity="${on?1:.55}"/>`; }
      const slot=[[80,62],[63,91],[97,91]];
      slot.forEach(([x,y],i)=>{ const t=tr[i]; s+=t?`<svg x="${x-14}" y="${y-11.5}" width="28" height="23" ${ppOutline(t,23,{c:locked?"#8E8670":"#F3EAD2",w:1.7})}</svg>`:`<circle cx="${x}" cy="${y}" r="2" fill="none" stroke="${locked?"#8E8670":"#9DB0E0"}" stroke-width="1" opacity=".7"/>`; });
      return s; })()
    :sp.kind==="atlplane"?(function(){ const A=ppArt(sp.art); if(!A) return ""; const f=n=>n.toFixed(1), na=!!(st&&st.cont&&st.cont.has("NA")), eu=!!(st&&st.cont&&st.cont.has("EU")), ln=locked?"#8E8670":ink;
      const dot=(x,on,l)=>`<g opacity="${on?1:.55}"><circle cx="${x}" cy="97" r="4.6" fill="${on?"#FFD27A":"none"}" stroke="${on?"#F3EAD2":"#9DB0E0"}" stroke-width="1.3"/><text x="${x}" y="110" font-size="5.6" font-weight="800" letter-spacing=".8" text-anchor="middle" fill="${locked?"#8E8670":"#F3EAD2"}">${l}</text></g>`;
      return `<circle cx="80" cy="80" r="50" fill="${locked?"#8E8670":"#2F5F9F"}" fill-opacity="${locked?.18:1}" stroke="${ln}" stroke-width="1.6"/><g${locked?' opacity=".7"':""}>${ppHopArt(A,"orig",ink,"#F3EAD2",80,80,82)}</g>
        <path d="M64 97H96" stroke="${locked?"#8E8670":"#F3EAD2"}" stroke-width="1.2" stroke-dasharray="1.6 2.6" stroke-linecap="round" opacity=".8"/>${dot(57,na,"AMERICA")}${dot(103,eu,"EUROPE")}`; })()
    :sp.kind==="brickoval"?(function(){ const A=ppArt(sp.art), tk=TRACKS.find(x=>x.id===sp.ids[0]); if(!A||!tk) return ""; const f=n=>n.toFixed(1), w=72, h=w*A.vb[3]/A.vb[2], x=80-w/2, y=80-h/2, s=w/A.vb[2];
      const wall=`<g clip-path="url(#bk${ppUid})"><g transform="translate(${f(x)} ${f(y)}) scale(${s.toFixed(4)}) translate(${-A.vb[0]} ${-A.vb[1]})">${A.p.map(q=>`<path d="${q[0]}" fill="${q[1]}"${q[2]<1?` fill-opacity="${q[2]}"`:""} fill-rule="evenodd"/>`).join("")}</g></g>`;
      return `<clipPath id="bk${ppUid}"><rect x="${f(x)}" y="${f(y)}" width="${w}" height="${f(h)}" rx="5"/></clipPath><g${locked?' opacity=".4" style="filter:grayscale(1)"':""}>${wall}</g><rect x="${f(x)}" y="${f(y)}" width="${w}" height="${f(h)}" rx="5" fill="none" stroke="${ink}" stroke-width="1.6"/>`
        +`<svg x="${f(x+6)}" y="${f(y+8)}" width="${w-12}" height="${f(h-16)}" ${ppOutline(tk,h-16,{c:"#3A1A10",w:5.6})}</svg><svg x="${f(x+6)}" y="${f(y+8)}" width="${w-12}" height="${f(h-16)}" ${ppOutline(tk,h-16,{c:locked?"#8E8670":"#F3EAD2",w:3})}</svg>`; })()
    :sp.kind==="crownout"?(function(){ const A=ppArt(sp.art); if(!A) return ""; const f=n=>n.toFixed(1), n=sp.ids.filter(vis4).length;
      const crown=locked?'<g opacity=".4" style="filter:grayscale(1)">'+ppHopArt(A,"orig",ink,"#F3EAD2",70,80,87)+'</g>':ppHopArt(A,"orig",ink,"#F3EAD2",70,80,87);
      const outs=sp.ids.map((id,i)=>{ const tk=TRACKS.find(x=>x.id===id); if(!tk) return ""; const on=vis4(id), x=80+(i-1)*33-14.5; return `<g opacity="${on?1:.3}"><svg x="${f(x)}" y="91" width="29" height="25" ${ppOutline(tk,25,{c:on?ink:(locked?"#8E8670":ink),w:2.2})}</svg></g>`; }).join("");
      return crown+outs; })()
    :sp.kind==="art"?(locked?'<g opacity=".45">'+ppHopArt(ppArt(sp.art),"ink","#8E8670","#F3EAD2",sp.w||72,80,sp.g||102)+'</g>':ppHopArt(ppArt(sp.art),sp.mode||"orig",ink,"#F3EAD2",sp.w||72,80,sp.g||102))
    :sp.kind==="bus"?(locked?'<g opacity=".45">'+ppHopArt(ppArt("bus"),"ink","#8E8670","#F3EAD2",86,80,105)+'</g>':ppHopArt(ppArt("bus"),"orig",ink,"#F3EAD2",86,80,105))
    :sp.kind==="cherries"?(locked?`<g opacity=".45">${ppHopArt(ppArt("cherries"),"ink","#8E8670","#F3EAD2",70,80,115)}</g>`:ppHopArt(ppArt("cherries"),"orig",ink,"#F3EAD2",70,80,115))
    :sp.kind==="hopper"?(locked?`<g opacity=".45">${ppHopArt(ppArt("hopper"),"ink","#8E8670","#F3EAD2",70,80,114)}</g>`:ppHopArt(ppArt("hopper"),sp.mode,ink,"#F3EAD2",70,80,114))
    :sp.kind==="star"?ppStarArt(ink,acc,"#F3EAD2")
    :sp.kind==="clocks"?ppClocksArt(ink,acc,"#F3EAD2",st?st.zoneSet:null)
    :sp.kind==="stopwatch"?ppStopwatchArt(ink,acc,"#F3EAD2",!locked&&(o.done!==false))
    :sp.kind==="tally"?ppTallyArt(ink,acc,sp.n,locked?0:Math.min(sp.n,st?st.weekends:(o.have||0)))
    :sp.kind==="venn"?ppVennArt(ink,acc,sp.venn)
    :sp.kind==="outlines"?(nO===4?`<path d="M80,38V102M42,70H118" stroke="${ink}" stroke-width=".6" opacity=".3"/>`:"")+sp.ids.map((id,i)=>{ const t=TRACKS.find(x=>x.id===id); if(!t) return ""; const on=any?sp.ids.some(vis4):vis4(id);
        return `<g opacity="${on||locked?1:.3}"><svg x="${cells[i][0]}" y="${cells[i][1]}" width="${cw}" height="${ch}" ${ppOutline(t,Math.min(cw,ch),{c:ink,w:on?2.2:1.5})}</svg></g>`; }).join("")
    :sp.kind==="days"?`<g transform="translate(80 80) scale(1.42) translate(-81.5 -67)">${["FRI","SAT","SUN"].map((dn,i)=>{ const x=44+i*25; return `<rect x="${x}" y="50" width="22" height="34" rx="3.5" fill="none" stroke="${ink}" stroke-width="1.5"/><path d="M${x},50.5h22v8.5h-22z" fill="${ink}"/><text x="${x+11}" y="57" font-size="5.6" font-weight="800" letter-spacing=".6" text-anchor="middle" fill="#F3EAD2">${dn}</text><path d="M${x+5.5},70.5l4.6,4.8l7-8.6" fill="none" stroke="${acc}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`; }).join("")}</g>`
    :map+(abroad?`<text x="36" y="104" font-size="5.2" font-weight="800" letter-spacing=".4" fill="${acc}">+${abroad} ABROAD</text>`:"");
  const defs=`<path id="st${u}t" d="M 30,80 A 50,50 0 0 1 130,80"/><path id="st${u}bt" d="M 13.8,80 A 66.2,66.2 0 0 1 146.2,80"/><path id="st${u}bb" d="M 6.2,80 A 73.8,73.8 0 0 0 153.8,80"/><path id="st${u}b" d="M 20,80 A 60,60 0 0 0 140,80"/><clipPath id="st${u}c"><circle cx="80" cy="80" r="58"/></clipPath><clipPath id="st${u}k"><circle cx="80" cy="80" r="49"/></clipPath>
    <pattern id="st${u}h" width="2.6" height="2.6" patternUnits="userSpaceOnUse"><circle cx="1.3" cy="1.3" r=".6" fill="${ink}"/></pattern><pattern id="st${u}hl" width="2.6" height="2.6" patternUnits="userSpaceOnUse"><circle cx="1.3" cy="1.3" r=".26" fill="${ink}" opacity=".5"/></pattern>`;
  if(locked) return `<svg class="stamp locked" viewBox="0 0 160 160" aria-hidden="true"><defs>${defs}</defs><circle cx="80" cy="80" r="76" fill="none" stroke="${ink}" stroke-width="2.4" stroke-dasharray="5 5"/><g opacity=".85">${ppNudge(d,centre)}</g></svg>`;
  return `<svg class="stamp" viewBox="0 0 160 160" aria-hidden="true"><defs>${defs}${rough?`<filter id="st${u}f" x="-4%" y="-4%" width="108%" height="108%"><feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="1" seed="${(u%37)+2}" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -4 3.75" result="m"/><feComposite in="SourceGraphic" in2="m" operator="in" result="c"/><feDisplacementMap in="c" in2="n" scale="1" xChannelSelector="R" yChannelSelector="G"/></filter>`:""}</defs>
    <g${rough?` filter="url(#st${u}f)"`:""} opacity=".94">
      ${sp.band?`<circle cx="80" cy="80" r="70" fill="none" stroke="${sp.bandInk||ink}" stroke-width="12"/><circle cx="80" cy="80" r="78" fill="none" stroke="${sp.bandInk?ink:acc}" stroke-width="1.5"/><circle cx="80" cy="80" r="63" fill="none" stroke="${ink}" stroke-width="1"/>
      <text font-size="${sp.size}" font-weight="800" letter-spacing="${sp.space}" fill="${sp.bandText||'#F3EAD2'}"><textPath href="#st${u}bt" startOffset="50%" text-anchor="middle">${top}</textPath></text>
      ${(()=>{ const bt=ppBotText(bot,o), f=ppBotFit(bt,205,sp.size,sp.space); return `<text font-size="${f.fs}" font-weight="800" letter-spacing="${f.sp}" fill="${sp.bandText||'#F3EAD2'}"><textPath href="#st${u}bb" startOffset="50%" text-anchor="middle">${bt}</textPath></text>`; })()}`
      :`      <circle cx="80" cy="80" r="76" fill="none" stroke="${ink}" stroke-width="3.4"/>
      <circle cx="80" cy="80" r="71.5" fill="none" stroke="${acc}" stroke-width="1.6"/>
      <path d="${ticks}" fill="none" stroke="${ink}" stroke-width=".9"/>
      <circle cx="80" cy="80" r="63" fill="none" stroke="${ink}" stroke-width="1"/>
      <text font-size="${sp.size||14}" font-weight="800" letter-spacing="${sp.space||5}" fill="${ink}"><textPath href="#st${u}t" startOffset="50%" text-anchor="middle">${top}</textPath></text>
      ${(()=>{ const bt=ppBotText(bot,o), f=ppBotFit(bt,172,9.6,1.8); return `<text font-size="${f.fs}" font-weight="800" letter-spacing="${f.sp}" fill="${ink}"><textPath href="#st${u}b" startOffset="50%" text-anchor="middle">${bt}</textPath></text>`; })()}
`}
      ${ppNudge(d,centre)}${sp.word?ppHopArt(ppArt(sp.word),"orig",ink,"#F3EAD2",sp.ww||92,80,sp.wg||111):""}
          </g></svg>`;
}
/* ---------------- series logos ----------------
   Where a series logo goes (home tile, series page, About sheet, hub labels). Until a logo is licensed there is
   nothing here and each spot just shows the series name as text. When a licence arrives, put the file in logos/ and
   add it to SERIES_LOGOS: those spots then show the logo (read the licence for size and placement rules first). */
const SERIES_LOGOS={ /* imsa:"logos/imsa.svg", pilot:"logos/pilot.svg", vp:"logos/vp.svg" */ };
const MARK_KEY={imsa:"imsa",weathertech:"imsa",pilotchallenge:"pilot",pilot:"pilot",vp:"vp"};
function seriesMark(id,px){
  const k=MARK_KEY[id], f=k&&SERIES_LOGOS[k]; if(!f) return "";
  return `<span class="smark logo" style="--sz:${px||44}px"><img src="${f}" alt="" loading="lazy"></span>`;
}
function stampSvg(d,o){
  if(d.sty) return seriesStamp(d,o);
  if(d.tier==="z") return legendStamp(d,o);
  o=o||{}; const locked=!!o.locked, ink=locked?"rgba(110,98,72,.5)":(PP_INK[d.tier]||PP_INK.x), u=++ppUid, isT=!!d.track;
  const lapAt=!locked&&(d.id==="walk1"||d.id==="walk5")&&typeof walkFirstTrack==="function"&&!(typeof ppView!=="undefined"&&ppView)?walkFirstTrack(d.id==="walk5"?5:1):null;   /* the lap badges name the track they were walked at */
  const top=(isT?d.track.name:d.name).toUpperCase(), bot=isT?PP_TIERS[+String(d.id).split(":")[2]-1][0].toUpperCase():lapAt?lapAt.short.toUpperCase():"TRACKSIDE PASS";
  const ft=ppFs(top,150), fb=ppFs(bot,168), tier=d.tier, esc2=s=>s.replace(/&/g,"&amp;");
  const centre=isT?`<svg x="38" y="48" width="84" height="64" ${ppOutline(d.track,84,{c:ink,w:2.3})}</svg>`
    :`<g transform="translate(50,35) scale(2.5)" color="${ink}" fill="none" stroke="${ink}" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round">${PP_ICON[d.icon]||""}</g>`;
  const rings=locked?`<circle cx="80" cy="80" r="76" fill="none" stroke="${ink}" stroke-width="2.4" stroke-dasharray="5 5"/>`
    :`<circle cx="80" cy="80" r="76" fill="none" stroke="${ink}" stroke-width="3.2"/>`+(tier==="b"||tier==="x"?`<circle cx="80" cy="80" r="69.5" fill="none" stroke="${ink}" stroke-width="1.1"/>`:`<circle cx="80" cy="80" r="72" fill="none" stroke="${ink}" stroke-width="1"/><circle cx="80" cy="80" r="68" fill="none" stroke="${ink}" stroke-width="1"/>`)+`<circle cx="80" cy="80" r="46" fill="none" stroke="${ink}" stroke-width="1.3"/>`;
  const stars=locked?"":(tier==="g"?`<text x="21" y="84.5" font-size="11" text-anchor="middle" fill="${ink}">★</text><text x="139" y="84.5" font-size="11" text-anchor="middle" fill="${ink}">★</text>`:`<circle cx="21" cy="80" r="2" fill="${ink}"/><circle cx="139" cy="80" r="2" fill="${ink}"/>`);
  const text=locked?"":`<text font-size="${ft.toFixed(1)}" font-weight="700" letter-spacing="1.2" fill="${ink}"><textPath href="#st${u}t" startOffset="50%" text-anchor="middle">${esc2(top)}</textPath></text>
     ${(()=>{ const bt=ppBotText(bot,o), f=ppBotFit(bt,176,Math.min(fb,10.5),1.2); return `<text font-size="${f.fs}" font-weight="700" letter-spacing="${f.sp}" fill="${ink}"><textPath href="#st${u}b" startOffset="50%" text-anchor="middle">${esc2(bt)}</textPath></text>`; })()}`;
  const date="";
  const rough=!locked&&o.rough!==false;
  const filt=ppFilter(u,rough);
  return `<svg class="stamp${locked?" locked":""}" viewBox="0 0 160 160" aria-hidden="true"><defs><path id="st${u}t" d="M 28,80 A 52,52 0 0 1 132,80"/><path id="st${u}b" d="M 18,80 A 62,62 0 0 0 142,80"/>${filt}</defs>
    <g${rough?` filter="url(#st${u}f)"`:""} opacity="${locked?1:.93}">${rings}${text}${stars}${centre}${date}</g></svg>`;
}
/* Full Grid: a scalloped gold seal with a chequered band, the trophy and the number of tracks */
function legendStamp(d,o){
  o=o||{}; const locked=!!o.locked, ink=locked?"rgba(110,98,72,.5)":PP_INK.z, u=++ppUid, n=TRACKS.length, pt=(r,a)=>`${(80+r*Math.cos(a)).toFixed(2)} ${(80+r*Math.sin(a)).toFixed(2)}`;
  let edge="M", band=""; const N=40, M=48;
  for(let i=0;i<N*2;i++) edge+=(i?"L":"")+pt(i%2?73.5:78.5,i*Math.PI/N); edge+="Z";
  for(let i=0;i<M;i+=2){ const a0=i*2*Math.PI/M, a1=(i+1)*2*Math.PI/M; band+=`M${pt(55.5,a0)}L${pt(63.5,a0)}A63.5 63.5 0 0 1 ${pt(63.5,a1)}L${pt(55.5,a1)}A55.5 55.5 0 0 0 ${pt(55.5,a0)}Z`; }
  const rough=!locked&&o.rough!==false, filt=ppFilter(u,rough);
  const frame=locked?`<path d="${edge}" fill="none" stroke="${ink}" stroke-width="2.2" stroke-dasharray="5 4"/><circle cx="80" cy="80" r="55" fill="none" stroke="${ink}" stroke-width="1.6" stroke-dasharray="3 4"/>`
    :`<path d="${edge}" fill="none" stroke="${ink}" stroke-width="2.6" stroke-linejoin="round"/><circle cx="80" cy="80" r="68.5" fill="none" stroke="${ink}" stroke-width="1.6"/><path d="${band}" fill="${ink}"/><circle cx="80" cy="80" r="55.5" fill="none" stroke="${ink}" stroke-width="1.6"/><circle cx="80" cy="80" r="52" fill="none" stroke="${ink}" stroke-width=".8"/>`;
  /* a progress ring with one tick per track in the app (inked as you collect them) and the count in the middle */
  const st=o.stats||(locked?null:ppStats(ppLoad())), vs=o.visits||(st?st.visits:{}), got=locked?0:TRACKS.filter(t=>vs[t.id]>0).length;
  let ticks=""; for(let i=0;i<n;i++){ const a=-Math.PI/2+i*2*Math.PI/n, on=i<got, r0=on?43:44.5, r1=51;
    ticks+=`<path d="M${(80+r0*Math.cos(a)).toFixed(2)} ${(80+r0*Math.sin(a)).toFixed(2)}L${(80+r1*Math.cos(a)).toFixed(2)} ${(80+r1*Math.sin(a)).toFixed(2)}" stroke="${ink}" stroke-width="${on?1.7:1.1}" opacity="${on?1:.3}" fill="none" stroke-linecap="round"/>`; }
  const trophy=ticks+`<text x="80" y="88" font-size="${n>99?24:28}" font-weight="800" text-anchor="middle" fill="${ink}" ${locked?'opacity=".5"':""}>${locked?n:got}</text><text x="80" y="99" font-size="6.6" font-weight="800" letter-spacing="1.2" text-anchor="middle" fill="${ink}" ${locked?'opacity=".6"':""}>${locked?"TRACKS":"OF "+n+" TRACKS"}</text>`;
  const text=locked?"":`<text font-size="8.4" font-weight="800" letter-spacing="2" fill="${ink}"><textPath href="#st${u}t" startOffset="50%" text-anchor="middle">FULL GRID</textPath></text>`;
  const date="";
  return `<svg class="stamp legend${locked?" locked":""}" viewBox="0 0 160 160" aria-hidden="true"><defs><path id="st${u}t" d="M 47,80 A 33,33 0 0 1 113,80"/>${filt}</defs>
    <g${rough?` filter="url(#st${u}f)"`:""} opacity="${locked?1:.95}">${frame}${text}${trophy}${date}</g></svg>`;
}
/* ---------------- Classic's stamps (chosen by the owner, Dec 23 2026) ----------------
   A round seal in the matched series colours (js/hometile.js). A badge is his own drawing, lifted out of stampSvg by its viewBox, on a disc in the family
   nearest its old colour; the disc stays light at night because his drawings have dark outlines. A track is its outline on the colour of the series
   you saw there last, one thin ring per visit, three at most. Shown on the passport and in the unlock animation; share cards keep the inked stamps. */
const SEAL_HUES={f1:28,motogp:50,imsa:80,nascar:104,indycar:155,gtwcau:188,wec:245,gtwca:278,gtwcasia:312,gtwce:352};
const SEAL_FAM={border:"wec",f1sprint:"imsa",openwheel:"wec",roundclock:"gtwca",risingsun:"imsa",titlefight:"gtwca",monaco:"gtwcau",walk1:"gtwcau",walk5:"wec",walk50:"motogp",double:"imsa"};   /* where the nearest hue would hide the drawing */
const SEAL_ZOOM={season:166,superspeed:118,weekend:118,shorttrack:116,threeseries:108};   /* how much of the old stamp's 160 units the drawing needs */
function sealFam(d){
  if(SEAL_FAM[d.id]) return SEAL_FAM[d.id]; const sp=PP_SERIES[d.sty]||{}, q=toLab(sp.bandInk||sp.ink||PP_INK[d.tier]||PP_INK.x), h=(Math.atan2(q[2],q[1])*180/Math.PI+360)%360, off=v=>Math.min(Math.abs(v-h),360-Math.abs(v-h));
  return Object.keys(SEAL_HUES).sort((a,b)=>off(SEAL_HUES[a])-off(SEAL_HUES[b]))[0];
}
/* the series seen there on the last visit; a weekend no longer in the calendar falls back to the track's main series */
function sealSeries(t){ const l=(ppView&&ppLastFor?ppLastFor.stamps||[]:ppLoad().stamps).filter(x=>x.t===t.id).sort((a,b)=>(b.at||0)-(a.at||0))[0], of=e=>(weekendSeries(t,e)[0]||{}).id, e=l&&t.events.find(x=>x.d===l.ev); return (e?of(e):t.events.map(of).find(i=>TILE_COLORS[TILE_PARENT[i]||i]))||""; }
const sealDay=([a,b,c,e])=>[[0,mixHex(c,"#FFFFFF",.35)],[.15,c],[.62,mixHex(b,c,.2)],[1,e]];
/* the colour round a track, inside the circle: from the distance to the outline, kept per track and series */
const sealDiscs=new Map();
function sealDisc(t,id,l){
  const dark=isDark(), key=[t.id,TILE_PARENT[id]||id,dark].join("|"); if(sealDiscs.has(key)) return sealDiscs.get(key);
  const N=100, pal=tileColors(id), deep=litDeep(pal[0]), R=tileRamp(dark?[[0,mixHex(deep,pal[1],.12)],[.45,mixHex(deep,"#0A100E",.45)],[1,"#101916"]]:sealDay(pal)), P=litPoints(l);
  let f=new Float32Array(N*N); for(let y=0;y<N;y++) for(let x=0;x<N;x++){ let m=1e9; for(const q of P){ const d=(q[0]-x)**2+(q[1]-y)**2; if(d<m) m=d; } f[y*N+x]=Math.sqrt(m); }
  for(let n=0;n<8;n++) for(const [dx,dy] of [[1,0],[0,1]]){ const o=new Float32Array(N*N); for(let y=0;y<N;y++) for(let x=0;x<N;x++){ let q=0; for(let k=-2;k<=2;k++) q+=f[Math.min(N-1,Math.max(0,y+k*dy))*N+Math.min(N-1,Math.max(0,x+k*dx))]; o[y*N+x]=q/5; } f=o; }
  const cv=document.createElement("canvas"); cv.width=cv.height=N; const g=cv.getContext("2d"), im=g.createImageData(N,N);
  for(let k=0;k<N*N;k++){ const q=R[Math.min(1024,Math.round(f[k]/42*1024))]; for(let j=0;j<3;j++) im.data[k*4+j]=q[j]; im.data[k*4+3]=255; } g.putImageData(im,0,0);
  if(dark){ g.shadowColor=pal[1]; g.shadowBlur=7; g.strokeStyle=pal[1]; g.globalAlpha=.75; g.lineWidth=2; g.lineJoin="round"; g.beginPath(); P.forEach((q,i)=>i?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1])); g.closePath(); g.stroke(); }
  const url=cv.toDataURL(); sealDiscs.set(key,url); return url;
}
function sealSvg(d,o){
  o=o||{}; if(!isClassic()) return stampSvg(d,o);
  const u="sl"+(++ppUid), t=d.track, lock=!!o.locked, id=t?sealSeries(t):sealFam(d), pal=tileColors(id), night=!!t&&isDark(), ink=night?"#FFFFFF":pal[0], line=night?mixHex(pal[1],"#FFFFFF",.3):pal[0], rings=t?+d.id.split(":")[2]:1;
  let back, art;
  if(t){ const l=litFit(t,25,o.date?22:27,50,46); back=`<image width="100" height="100" preserveAspectRatio="none" href="${sealDisc(t,id,l)}" clip-path="url(#${u}c)"/>`;
    art=`<path d="${l.d}" transform="translate(${l.ox.toFixed(2)} ${l.oy.toFixed(2)}) scale(${l.s.toFixed(5)})" fill="none" stroke="${line}" stroke-width="${((night?1.6:1.9)/l.s).toFixed(2)}" stroke-linejoin="round"/>`; }
  else { const b=SEAL_ZOOM[d.id]||104, R=tileRamp(sealDay(pal)), hex=q=>"#"+q.map(v=>Math.round(Math.min(255,Math.max(0,v))).toString(16).padStart(2,"0")).join("");
    back=lock?`<circle cx="50" cy="50" r="49" class="sealOff"/>`:`<radialGradient id="${u}r" gradientUnits="userSpaceOnUse" cx="50" cy="50" r="49">${[0,.2,.32,.44,.56,.68,.8,.9,1].map(p=>`<stop offset="${p}" stop-color="${hex(R[Math.min(1024,Math.round(Math.max(3,p*49-10)/42*1024))])}"/>`).join("")}</radialGradient><circle cx="50" cy="50" r="49" fill="url(#${u}r)"/>`;
    art=`<g clip-path="url(#${u}a)"${lock?' opacity=".85"':""}>${stampSvg(d,{...o,date:undefined,rough:false}).replace("<svg ",'<svg x="16" y="16" width="68" height="68" ').replace('viewBox="0 0 160 160"',`viewBox="${80-b/2} ${80-b/2} ${b} ${b}"`)}</g>`; }
  const arc=(w,to,path)=>w?`<text font-size="6.6" font-weight="600" letter-spacing=".15" fill="${ink}"><textPath href="#${u}${to}" startOffset="50%" text-anchor="middle">${esc(w)}</textPath></text>`:"";
  return `<svg class="stamp seal" viewBox="0 0 100 100" aria-hidden="true"><defs><clipPath id="${u}c"><circle cx="50" cy="50" r="49"/></clipPath><clipPath id="${u}a"><circle cx="50" cy="50" r="${d.id==="season"?36:34}"/></clipPath><path id="${u}t" d="M12 50A38 38 0 0 1 88 50"/><path id="${u}b" d="M8 50A42 42 0 0 0 92 50"/></defs>${back}${lock?"":Array.from({length:rings},(_,i)=>`<circle cx="50" cy="50" r="${47.7-i*1.35}" fill="none" stroke="${line}" stroke-width=".6"/>`).join("")}${lock||t?"":arc(d.name,"t")}${lock||!o.date?"":arc(new Date(o.date).toLocaleDateString("en-US",{month:"long",day:"numeric",year:"numeric"}),"b")}${art}</svg>`;
}
/* ---------------- the unlock animation ---------------- */
let ppQ=[];
function ppEnqueue(list){ ppQ.push(...list); if(document.getElementById("unlock").hidden) ppNext(); }
function ppNext(){
  const d=ppQ.shift(), el=document.getElementById("unlock"); ppCur=d||null; if(!d){ closeUnlock(); return; }
  const legend=d.tier==="z", ink=PP_INK[d.tier]||PP_INK.x, n=legend?46:16, gold=["#A87712","#E0B84C","#14171A","#FFFFFF","#E0B84C"];
  document.getElementById("ulBurst").innerHTML=Array.from({length:n},(_,i)=>{ const a=(i/n)*Math.PI*2+Math.random()*.5, r=88+Math.random()*44;
    return `<i style="--dx:${Math.round(Math.cos(a)*r)}px;--dy:${Math.round(Math.sin(a)*r)}px;--c:${legend?gold[i%gold.length]:ink};--s:${(3+Math.random()*(legend?6:4)).toFixed(1)}px;${legend?"border-radius:1px;":""}"></i>`; }).join("");
  document.getElementById("ulMedal").innerHTML=sealSvg(d,{date:d.when||Date.now()});
  document.getElementById("ulMedal").style.setProperty("--rot",ppRot(d.id)+"deg"); el.querySelector(".ul-card").style.setProperty("--stampink",ink);
  document.getElementById("ulName").textContent=d.name; document.getElementById("ulDesc").textContent=d.desc;
  document.getElementById("ulBtn").textContent=ppQ.length?`Next stamp (${ppQ.length} more)`:"Nice";
  el.querySelector(".ul-kick").textContent=legend?"Legendary stamp":d.when?"Your stamp":"New stamp";
  const card=el.querySelector(".ul-card"); card.classList.toggle("legend",legend); card.classList.remove("go"); void card.offsetWidth; card.classList.add("go");   /* restart the animation */
  el.hidden=false; document.body.style.overflow="hidden";
  clearTimeout(window._ppThud); window._ppThud=setTimeout(()=>{ try{ LSget(K.haptics,"1")==="1"&&navigator.vibrate&&navigator.vibrate(d.tier==="z"?[40,50,40,50,160]:[26,40,12]); }catch(e){} },930);   /* the thud when the stamp lands */
}
function closeUnlock(){ const el=document.getElementById("unlock"); el.hidden=true; document.body.style.overflow=""; ppQ=[]; }
document.addEventListener("keydown",e=>{ if(e.key==="Escape"&&!document.getElementById("unlock").hidden) closeUnlock(); });
function ppReplay(id,when){ const d=ppTrackDefs().concat(PP_GLOBAL).find(x=>x.id===id); if(d) ppEnqueue([when?{...d,when}:d]); }      /* tapping a stamp you hold plays its animation again, dated when you earned it */

/* ---------------- passport screen and home card ---------------- */
function ppTier(n){ return n>=3?3:n; }
function renderPassportCard(){
  const m=document.getElementById("ppMeta"); if(!m) return; const p=ppLoad(), st=ppStats(p), n=Object.keys(p.unlocked).filter(k=>!k.startsWith("t:")).length;
  const h=document.getElementById("ppTitle");   /* Dec 19 2026: the card says where you stand; the "Your passport" heading above already names it */
  if(h) h.textContent=st.tracks?`${st.tracks} of ${st.total} tracks`:"No stamps yet";
  m.textContent=st.tracks?`${n} badge${n===1?"":"s"} · tap for your passport`:`Check in at a race weekend.`;
  if(isClassic()){ if(h) h.textContent="Passport"; m.textContent=st.tracks?`${st.tracks} of ${st.total} tracks, ${n} badge${n===1?"":"s"}`:"No stamps yet"; }
  try{ const l=typeof rlPendingLine==="function"?rlPendingLine():""; if(l) m.textContent=l; else { const sl=typeof rlSeasonLine==="function"?rlSeasonLine():""; if(sl) m.textContent=sl; } }catch(e){}
}
/* ---- passport layout: tracks grouped by region or by series, badges grouped with a "next up" list ---- */
const PP_GROUP_KEY=K.ppGroup;
function ppGroupMode(){ try{ return localStorage.getItem(PP_GROUP_KEY)==="series"?"series":"region"; }catch(e){ return "region"; } }
function ppGroup(m){ try{ localStorage.setItem(PP_GROUP_KEY,m); }catch(e){} renderPassport(); }
function ppMenu(force){ const m=document.getElementById("ppMenu"); if(m) m.hidden=force===undefined?!m.hidden:!force; }
document.addEventListener("click",e=>{ if(!e.target.closest("#ppMenu,.ppmore")) ppMenu(false); });
/* continents for the passport: from each track's time zone (Mexico City stays in North America) */
const PP_REGIONS={na:"North America",sa:"South America",eu:"Europe",me:"Middle East",as:"Asia",au:"Australia"};
const ppRegionOf=t=>{ const z=t.tz||""; return /^Europe\//.test(z)?"eu":/^Asia\/(Dubai|Qatar|Riyadh|Bahrain|Kuwait|Muscat|Baghdad|Tehran|Jerusalem)/.test(z)?"me":/^America\/(Sao_Paulo|Argentina|Bogota|Santiago|Lima|Montevideo|Caracas)/.test(z)?"sa":/^Asia\//.test(z)?"as":/^Australia\//.test(z)?"au":"na"; };
const PP_BADGE_GROUPS=[
  ["By series",["sportscar","endcup","openwheel","stock","grandprix","motogp","wec","carrera","supercup","feeder","legends","double","trifecta","tour"]],
  ["Formula 1",["f1street","f1night","f1sprint","f1classic","f1americas","f1finale"]],
  ["NASCAR",["d500","crown","shorttrack","superspeed","roadringers","threeseries","titlefight","tracktypes"]],
  ["GT World Challenge",["gtfan","gteu","gtasia","gtau","igtc"]],      /* America first, Europe next to it: the two marks spell GT */
  ["Abroad and the world",["euro","atlantic","worldtour","cathedrals"]],
  ["Iconic places",["lemans","brickyard","greenhell","monaco","triplecrown"]],
  ["Regions",["italian","risingsun","iberian","desert","downunder","asiarun","tourdefrance","centraleurope","lowcountries","latin"]],
  ["On foot",["walk1","walk5","walk50","walk100"]],
  ["How you race",["roundclock","b2b","pitcrew","called","perfect"]],
  ["Places",["street","jungle","endurance","zones","border","sunshine","lonestar","lakes","golden","peach","banks"]],
  ["Milestones",["first","hopper","tripper","grand","weekend","marathon","ten","season","fullgrid"]]];
/* how close each unearned badge is: [have, need] (only for the ones that are a count of something) */
const NASCAR_SHORT=["bristol","martinsville","richmond","north-wilkesboro","iowa"], NASCAR_MID=["charlotte","kansas","texas-motor-speedway","las-vegas-motor-speedway","michigan","chicagoland","nashville-superspeedway","homestead-miami","darlington"], NASCAR_SUPER=["daytona-oval","talladega"];
const ppSetVisits=(set)=>{ const v={}; set.forEach(i=>v[i]=1); return v; };
/* Short Track Showdown, Superspeedway and Road Course Ringers show only as many dots as visits needed: the first K dots fill as you collect venues */
const PP_COUNT_DOTS={shorttrack:3,roadringers:3,superspeed:2};
const ppCountVisits=(id,sp,st)=>{ const l=PP_LISTS[id][0], k=Math.min(PP_COUNT_DOTS[id],l.filter(i=>st[PP_LIST_SRC[id]].has(i)).length), v={}; sp.dots.slice(0,k).forEach(i=>v[i]=1); return v; };
const ppTypes=s=>[NASCAR_SHORT,NASCAR_MID,NASCAR_SUPER].filter(l=>l.some(i=>s.nv.has(i))).length;
const PP_LISTS={f1classic:[["silverstone","monza","monaco","suzuka"],4],crown:[["daytona-oval","charlotte","darlington","indianapolis-oval"],4],shorttrack:[NASCAR_SHORT,3],superspeed:[["daytona-oval","talladega","atlanta"],2],roadringers:[["cota-nascar","sonoma-nascar","watkins-glen-nascar","naval-base-coronado"],3],triplecrown:[["monaco","indianapolis-oval","le-mans"],3],italian:[["monza","imola","misano","mugello"],4],risingsun:[["suzuka","fuji","motegi"],3],iberian:[["barcelona-catalunya","portimao","jerez","aragon"],4],desert:[["bahrain","jeddah","lusail","yas-marina"],4],lowcountries:[["zandvoort","assen","spa-francorchamps"],3],centraleurope:[["red-bull-ring","hungaroring","brno","sachsenring"],3],tourdefrance:[["le-mans","paul-ricard","magny-cours","le-mans-bugatti"],3],asiarun:[["buriram","shanghai","sepang","mandalika","marina-bay"],3],downunder:[["phillip-island","bathurst","adelaide-parklands","sydney-motorsport-park","queensland-raceway","the-bend","hidden-valley"],3],latin:[["interlagos","mexico-city","buenos-aires","goiania"],4],street:[["long-beach","detroit","st-petersburg","arlington"],2],jungle:[["long-beach","detroit","st-petersburg","arlington"],4],endurance:[["daytona","sebring","road-atlanta"],3],
  sunshine:[["daytona","sebring","st-petersburg"],3],lonestar:[["cota","arlington"],2],lakes:[["road-america","mid-ohio","detroit"],3],golden:[["long-beach","laguna-seca","sonoma"],3],peach:[["road-atlanta","barber"],2]};
const PP_COUNTS={tracktypes:[ppTypes,3],hopper:[s=>s.tracks,3],tripper:[s=>s.tracks,6],grand:[s=>s.tracks,10],ten:[s=>s.weekends,10],trifecta:[s=>Math.min(3,ppHeadSeen(s).length),3],euro:[s=>s.eu,3],worldtour:[s=>s.cont.size,3],marathon:[s=>Math.min(4,s.marDays||0),4],season:[s=>s.weekends,25],zones:[s=>s.zones,3],tour:[s=>s.imsaVisited,s=>s.imsaTotal],fullgrid:[s=>s.tracks,s=>s.total]};
/* lists whose venues only count when you were there for that series' weekend: the stat set that holds them */
const PP_LIST_SRC={f1classic:"f1v",f1finale:"f1v",crown:"crown",shorttrack:"nv",superspeed:"nv",roadringers:"nv",titlefight:"nv"};
function ppProg(d,st){
  const l=PP_LISTS[d.id]; if(l){ const src=PP_LIST_SRC[d.id]; return [Math.min(l[1],l[0].filter(i=>d.id==="endurance"?st.endLong.has(i):src&&st[src]?st[src].has(i):st.visits[i]>0).length),l[1]]; }
  const c=PP_COUNTS[d.id]; if(c){ const need=typeof c[1]==="function"?c[1](st):c[1]; return [Math.min(need,c[0](st)),need]; }
  return null;
}
const ppChev=`<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>`;
const ppSec=(title,count,inner,open,sid)=>`<details class="ppSec"${open?" open":""}${sid?` data-s="${sid}"`:""}><summary><span class="ppSecT">${title}</span><span class="ppSecN">${count}</span>${ppChev}</summary>${inner}</details>`;
let ppView=false;    /* true while another player's passport is being drawn: their tracks open back to their page, no replay, no "next up" */
/* the stamps you have earned (newest visit first) and, separately, the circuits still to collect */
function ppStampTile(t,p,st,defs){
  const n=st.visits[t.id], tier=ppTier(n), def=defs.find(d=>d.track===t&&d.id.endsWith(":"+tier)), last=p.stamps.filter(s=>s.t===t.id).reduce((m,s)=>Math.max(m,s.at||0),0);
  return `<button class="pt t${tier}" onclick="${ppView?`toast(${esc(JSON.stringify(def.desc))})`:`ppReplay('${def.id}',${last||0})`}"><span class="sbox" style="--r:${ppRot(t.id)}deg">${sealSvg(def,{date:last||undefined})}</span><b>${esc(t.short)}</b><small>${n} ${isClassic()?"visit":"race weekend"}${n>1?"s":""}</small></button>`;
}
const ppEmptyTile=t=>`<button class="pt mini" onclick="openTrack('${t.id}','${ppView?"friendPass":"passport"}')"><span class="sbox empty"><svg ${ppOutline(t,34,{c:isClassic()?"currentColor":"rgba(90,75,45,.38)",w:1.8})}</svg></span><b>${esc(t.short)}</b></button>`;
function ppEarnedHtml(p,st){
  const defs=ppTrackDefs(), last=t=>p.stamps.filter(s=>s.t===t.id).reduce((m,s)=>Math.max(m,s.at||0),0);
  const got=TRACKS.filter(t=>st.visits[t.id]).sort((a,b)=>last(b)-last(a)||a.short.localeCompare(b.short));
  return got.length?`<div class="pgrid${got.length>6?" many":""}">${got.map(t=>ppStampTile(t,p,st,defs)).join("")}</div>`:`<p class="ppNone">${ppView?"No stamps yet.":"Your stamps appear here: one for every track you check in at during a race weekend."}</p>`;
}
function ppMoreHtml(p,st){        /* each continent (or series) with the circuits not yet stamped, closed until you tap it */
  const mode=ppGroupMode(), left=l=>l.filter(t=>!st.visits[t.id]).sort((a,b)=>a.short.localeCompare(b.short)), cnt=l=>`${l.filter(t=>st.visits[t.id]).length} of ${l.length} visited`;
  const sec=(title,l,sid)=>{ const nv=left(l); return nv.length?ppSec(title,cnt(l),`<div class="pgrid mini">${nv.map(ppEmptyTile).join("")}</div>`,false,sid):""; };
  const html=mode==="series"
    ?orderedChamps().filter(c=>!c.optIn||followed(c)).map(c=>({c,l:TRACKS.filter(t=>t.events.some(e=>inChamp(c,e)))})).filter(x=>x.l.length).map(x=>sec(esc(x.c.name),x.l,x.c.id)).join("")
    :Object.keys(PP_REGIONS).map(r=>({r,l:TRACKS.filter(t=>ppRegionOf(t)===r)})).filter(x=>x.l.length).map(x=>sec(esc(PP_REGIONS[x.r]),x.l)).join("");
  return html||`<p class="ppNone">You have a stamp from every track. Nothing left to collect.</p>`;
}
/* the walking badges can only be earned in an app that reads walking (the Walk plugin), so elsewhere they are listed only once held */
function ppShown(p){ const can=typeof walkPlugin==="function"&&!!walkPlugin(); return PP_GLOBAL.filter(d=>can||p.unlocked[d.id]||!/^walk\d/.test(d.id)); }
/* walking sits with Next up (Dec 20 2026): it is stamp progress too. Inside the box when there is one, else on its own; never on a friend's passport */
function ppWithWalk(next){ const w=!ppView&&typeof walkCardHtml==="function"?walkCardHtml():""; if(!w) return next; return next?next.replace(/<\/div>$/,w+"</div>"):`<div class="ppNextBox"><h4>Next up</h4>${w}</div>`; }
function ppNextUp(p,st){
  return ppShown(p).filter(d=>!p.unlocked[d.id]).map((d,i)=>{ const g=ppProg(d,st); return {d,g,i,score:g?g[0]/g[1]:(d.tier==="x"?0.01:0)}; })
    .filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.i-b.i).slice(0,3);
}
function ppBadgeParts(p,st){
  const next=ppView?[]:ppNextUp(p,st), byId=Object.fromEntries(ppShown(p).map(d=>[d.id,d]));
  const need=x=>x.g?`<span class="ppbar"><i style="width:${Math.round(x.g[0]/x.g[1]*100)}%"></i></span>`:"";
  const nextHtml=next.length&&isClassic()?`<div class="ppNextBox"><h4>Next up</h4><div class="bgrid three">${next.map(x=>`<button class="pb lock" onclick="toast(${esc(JSON.stringify(x.d.desc))})"><span class="sbox mid">${sealSvg(x.d,{locked:true,stats:st})}</span><b>${esc(x.d.name)}</b>${x.g?`<small>${x.g[0]} of ${x.g[1]}</small>`:""}</button>`).join("")}</div></div>`:next.length?`<div class="ppNextBox"><h4>Next up</h4>${next.map(x=>`<button class="ppnx" onclick="toast(${esc(JSON.stringify(x.d.desc))})"><span class="sbox sm">${sealSvg(x.d,{locked:true,stats:st})}</span><div><b>${esc(x.d.name)}</b><small>${esc(x.d.desc)}</small>${need(x)}</div>${x.g?`<em>${x.g[0]} of ${x.g[1]}</em>`:""}</button>`).join("")}</div>`:"";
  const big=d=>{ const at=p.unlocked[d.id]; return `<button class="pb${d.tier==="z"?" legend":""}" onclick="${ppView?`toast(${esc(JSON.stringify(d.desc))})`:`ppReplay('${d.id}',${at||0})`}"><span class="sbox mid" style="--r:${ppRot(d.id)}deg">${sealSvg(d,{date:at})}</span><b>${esc(d.name)}</b><small>${new Date(at).toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"})}</small></button>`; };
  const small=d=>{ const g=ppProg(d,st), tip=d.desc+(g?(ppView?` ${g[0]} of ${g[1]} so far.`:` You have ${g[0]} of ${g[1]}.`):""); return `<button class="pb lock mini${d.tier==="z"?" legend":""}" onclick="toast(${esc(JSON.stringify(tip))})"><span class="sbox sm">${sealSvg(d,{locked:true,stats:st})}</span><b>${esc(d.name)}</b></button>`; };
  /* the badges you hold, by kind; every badge you do not hold yet sits in one closed block below */
  const sets=PP_BADGE_GROUPS.map(([title,ids])=>{ const ds=ids.map(i=>byId[i]).filter(Boolean); return {title,ds,got:ds.filter(d=>p.unlocked[d.id]),lock:ds.filter(d=>!p.unlocked[d.id])}; }).filter(x=>x.ds.length);
  const all=sets.flatMap(x=>x.got).sort((a,b)=>p.unlocked[b.id]-p.unlocked[a.id]), grid=l=>`<div class="bgrid three">${l.map(big).join("")}</div>`;
  const earned=isClassic()&&all.length?grid(all.slice(0,9))+(all.length>9?ppSec("Earlier badges",all.length-9,grid(all.slice(9)),false):""):sets.filter(x=>x.got.length).map(x=>ppSec(x.title,`${x.got.length} of ${x.ds.length}`,`<div class="bgrid three">${x.got.map(big).join("")}</div>`,true)).join("")||`<p class="ppNone">${ppView?"No badges yet.":"Badges you earn appear here."}</p>`;
  const nLock=sets.reduce((n,x)=>n+x.lock.length,0);
  const locked=nLock?ppSec("Not yet earned",`${nLock} to go`,sets.filter(x=>x.lock.length).map(x=>`<div class="ppSub">${esc(x.title)}</div><div class="bgrid mini">${x.lock.map(small).join("")}</div>`).join(""),false):"";
  return {next:nextHtml,earned,locked};
}
/* the pieces, for the page order: next up, badges earned, and (at the very bottom) badges not yet earned */

function renderPassport(){
  const p=ppLoad(), st=ppStats(p), total=ppShown(p).length, got=PP_GLOBAL.filter(d=>p.unlocked[d.id]).length, nx=ppNextUp(p,st).find(x=>x.g);
  document.getElementById("ppSum").innerHTML=`<div class="ppn">${st.tracks}<small>of ${st.total} tracks</small></div><div class="ppbar big"><i style="width:${Math.round(st.tracks/st.total*100)}%"></i></div>
    <div class="ppb">${got} of ${total} badges${nx?` · next: ${esc(nx.d.name)}, ${nx.g[0]} of ${nx.g[1]}`:""}</div>${typeof walkSummary==="function"?walkSummary():""}`;
  const lit=isClassic(), scr=document.getElementById("passport"), n=(k,w)=>`${k} ${w}${k===1?"":"s"}`; litPage(scr,null,litBase());
  if(lit) document.getElementById("ppSum").innerHTML=`<div class="litHero"><h3>${st.tracks?n(st.tracks,"track"):"No stamps yet"}</h3><p>${st.tracks?`and ${n(got,"badge")}`:"Check in at a track during a race weekend and its stamp appears here."}</p></div>${typeof walkSummary==="function"?walkSummary():""}`;
  const live=TRACKS.some(t=>activeEvent(t)), cb=document.getElementById("ppCheckBtn"); if(cb) cb.className="btn "+(live?"primary":"quiet"); scr.classList.toggle("ppLive",live); scr.classList.toggle("ppNew",!st.tracks);
  const mode=ppGroupMode(); document.getElementById("ppgRegion").classList.toggle("on",mode==="region"); document.getElementById("ppgSeries").classList.toggle("on",mode==="series");
  document.getElementById("ppTracks").innerHTML=ppEarnedHtml(p,st); document.getElementById("ppMore").innerHTML=ppMoreHtml(p,st);
  const bp=ppBadgeParts(p,st); if(typeof rlRender==="function") rlRender(); document.getElementById("ppNext").innerHTML=ppWithWalk(bp.next); document.getElementById("ppBadges").innerHTML=bp.earned; document.getElementById("ppLocked").innerHTML=bp.locked;
}
/* another player's passport (from the leaderboard or the friends list): d = {name, stamps, unlocked} from the server. Which badges they hold is worked out here
   from their stamps with today's rules, so a change to the badges needs no change to what was saved; the server only supplies the dates. */
function renderPassportFor(d){
  ppLastFor=d;
  const p={stamps:d.stamps||[],unlocked:{}}, st=ppStats(p), at=d.unlocked||{}, lastAt=p.stamps.reduce((m,s)=>Math.max(m,s.at||0),0)||Date.now();
  ppEvaluate(p); Object.keys(p.unlocked).forEach(k=>{ p.unlocked[k]=at[k]||lastAt; });
  const total=ppShown(p).length, got=PP_GLOBAL.filter(x=>p.unlocked[x.id]).length;
  ppView=true; litPage(document.getElementById("friendPass"),null,litBase());
  try{
    document.getElementById("fpTitle").innerHTML=(typeof avatarHtml==="function"?avatarHtml(d.id||"x",d.name,34):"")+"<span>"+esc(d.name)+"</span>";
    document.getElementById("fpSum").innerHTML=isClassic()?`<div class="litHero"><h3>${st.tracks} track${st.tracks===1?"":"s"}</h3><p>and ${got} badge${got===1?"":"s"}</p></div>`:`<div class="ppn">${st.tracks}<small>of ${st.total} tracks</small></div><div class="ppbar big"><i style="width:${Math.round(st.tracks/st.total*100)}%"></i></div><div class="ppb">${got} of ${total} badges · ${st.weekends} race weekend${st.weekends===1?"":"s"}</div>`;
    const bp=ppBadgeParts(p,st); document.getElementById("fpTracks").innerHTML=ppEarnedHtml(p,st); document.getElementById("fpBadges").innerHTML=bp.earned;
    document.getElementById("fpMore").innerHTML=ppMoreHtml(p,st); document.getElementById("fpLocked").innerHTML=bp.locked;
  } finally { ppView=false; }
  showScreen("friendPass");
}
function openPassport(){ renderPassport(); ppMenu(false); document.getElementById("ppStatus").textContent=""; showScreen("passport"); }
function ppBackup(){ const code=btoa(unescape(encodeURIComponent(JSON.stringify({...ppLoad(),going:goingList(),v:2})))); try{ navigator.clipboard.writeText(code).then(()=>toast("Backup code copied. Keep it somewhere safe.")); }catch(e){ prompt("Copy this backup code:",code); } }
function ppRestore(){
  const code=prompt("Paste your backup code:"); if(!code) return;
  try{ const j=JSON.parse(decodeURIComponent(escape(atob(code.trim())))); if(!j||!Array.isArray(j.stamps)) throw 0;
    const cur2=ppLoad(), seen=new Set(cur2.stamps.map(s=>s.t+"|"+s.day)); j.stamps.forEach(s=>{ if(!seen.has(s.t+"|"+s.day)) cur2.stamps.push(s); }); cur2.unlocked={...(j.unlocked||{}),...cur2.unlocked}; if(Array.isArray(j.going)){ LSset(GO_KEY,JSON.stringify([...new Set([...goingList(),...j.going])])); renderHero(); }
    ppEvaluate(cur2); ppSave(cur2); renderPassport(); renderPassportCard(); toast("Restored."); if(typeof acctPassportSync==="function") acctPassportSync(); }
  catch(e){ toast("That code did not work."); }
}
renderPassportCard(); renderPpSw();
if(typeof renderChampList==="function") renderChampList();     /* app.js drew the home list before the series marks existed */

/* Badges that can be earned away from a check-in. ppAward: a badge a server fact decides (Pit Crew: a friend was at the same weekend, see acctPassportSync).
   ppCatchUp: re-run the rules now and then, so new or changed badges reach people who already qualify, and Pick your podium badges appear once a result is in. */
function ppAward(id){
  const p=ppLoad(); if(p.unlocked[id]) return false; const d=PP_GLOBAL.find(x=>x.id===id); if(!d) return false;
  p.unlocked[id]=Date.now(); ppSave(p); renderPassportCard(); if(document.getElementById("passport").classList.contains("on")) renderPassport();
  setTimeout(()=>ppEnqueue([d]),600); if(typeof acctPassportSync==="function") acctPassportSync(); return true;
}
function ppCatchUp(){
  try{ const p=ppLoad(); if(!p.stamps.length&&!Object.keys(p.unlocked).length) return;
    const fresh=ppEvaluate(p); if(!fresh.length) return;
    ppSave(p); renderPassportCard(); if(document.getElementById("passport").classList.contains("on")) renderPassport(); setTimeout(()=>ppEnqueue(fresh),700);
    if(typeof acctPassportSync==="function") acctPassportSync(); }catch(e){}
}
setTimeout(ppCatchUp,4500);
document.addEventListener("visibilitychange",()=>{ if(document.visibilityState==="visible") setTimeout(ppCatchUp,1500); });
