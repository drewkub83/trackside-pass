/* ---- Your garage (docs/garage-design.md) ----
   BETA, hidden: only a phone with the developer tools on (tester accounts) and "Garage beta" switched on there sees it; then the Podium tab becomes Garage.
   It replays four real matchups of 2026 (data/garage-beta.json, made by tools/garage_beta.py). It stays on this phone until the person taps "Play online" on the
   friends screen; from then on the server (supabase/garage.sql) decides, every change goes there first, and leagues of friends meet head to head.
   The rules (gr*) know nothing about the page, so tools/test_garage.mjs can check them. */

/* ---- rules ---- */
const GR = { size: 8, evSize: 7, money: 120, evMoney: 100, perSeries: 2, starts: 5, swaps: 6 };
const GR_SERIES = { f1: "Formula 1", nascar: "NASCAR", motogp: "MotoGP", indycar: "IndyCar", imsa: "IMSA", wec: "World Endurance", gtwce: "GT World Europe" };
/* two drivers of one car: in a one-race garage by its number, in the season garage by the crews of the entry lists (mates) */
const grShares = (a, b) => (a.car !== undefined && a.car === b.car) || !!a.mates && a.mates.includes(b.id);
/* why driver d cannot join the garage: "" when he can. got: [{id, s, p price paid}], money: what is left, cheapest: the lowest price there is.
   In a one-race garage (js/rolex.js) drivers have a car, one per car, and cheapest is a function: the least money that fills the other places */
function grWhyNot(d, got, money, cheapest) {
  const open = (d.car === undefined ? GR.size : GR.evSize) - got.length - 1;
  if (got.some(x => x.id === d.id)) return "In your garage";
  if (open < 0) return "Your garage is full";
  if (d.car < 0) return "Not racing";
  const m = got.find(x => grShares(d, x)); if (m) return `Shares a car with ${grLast(m.n)}`;
  if (d.car === undefined && got.filter(x => x.s === d.s).length >= GR.perSeries) return `You have two from ${GR_SERIES[d.s]}`;
  if (d.p > money) return `$${d.p - money} over your budget`;
  if (money - d.p < (typeof cheapest === "function" ? cheapest([...got, d], open) : open * cheapest)) return `Leaves too little for the other ${open === 1 ? "driver" : open}`;
  return "";
}
const grSpent = got => got.reduce((a, x) => a + x.p, 0);
/* a start's score: the share of the class beaten. Winning is 100, last is 0 */
const grScore = (pos, cars) => cars < 2 ? 0 : Math.floor(100 * (cars - pos) / (cars - 1) + .5);
const grPlace = (race, id) => { const r = race.r.find(x => x[1].includes(id)); return r ? r[0] : 0; };
/* may these starts be saved? starts: {driver id: race id} */
function grStartsOk(starts, got, races) {
  const ids = Object.keys(starts); if (!ids.length || ids.length > GR.starts || got.length !== GR.size) return false;
  return ids.every(id => got.some(x => x.id === id) && races.some(r => r.id === starts[id] && grPlace(r, id)));
}
/* [{id, race, pos, pts}] in the order the races were run */
const grScores = (starts, races) => Object.entries(starts).map(([id, rid]) => { const race = races.find(r => r.id === rid), pos = grPlace(race, id); return { id, race, pos, pts: grScore(pos, race.cars) }; }).sort((a, b) => a.race.d.localeCompare(b.race.d));
/* "van der Linde", "Hill", "da Costa": the name people say */
function grLast(n) { const w = n.replace(/\s+(Jr|Sr|II|III)\.?$/, "").split(" "), i = w.findIndex((x, k) => k && /^(van|von|de|di|del|der|da|dos|la|le)$/i.test(x)); return i > 0 ? w.slice(i).join(" ") : w[w.length - 1]; }

/* does what was typed fit this name? Accents do not matter, and the words may come in any order */
const grFold = t => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ø/gi, "o").toLowerCase();
const grFind = (q, name) => { const n = grFold(name); return grFold(q).split(/\s+/).every(w => n.includes(w)); };

/* the page title of a match, from the left side: live: the race is not final yet */
const grTitle = (a, b, live) => a === b ? live ? "Level so far" : "A draw" : a > b ? live ? "You lead" : "You won" : live ? "You trail" : "You lost";

/* the server's garage (garage_view) as this phone keeps it. The matchup on screen stays the one just run until "Next matchup" */
function grFrom(v, uid, old, last) {
  const n = v.run.length, m = old.on === uid && old.m === n - 1 ? old.m : Math.min(n, last);
  return { got: v.got, full: 1, swaps: v.swaps, m, starts: v.starts, shown: Object.fromEntries(v.run.map(k => [k, 1])), on: uid };
}

/* ---- state ---- */
const ga = { data: null, err: "", view: "home", series: "", q: "", more: 40, sel: null, out: null, pick: {}, leagues: null, lid: null, lm: 0, lv: {}, vs: ["", ""], lerr: "", ev: true, sn: false, sets: {}, podium: false, busy: false, writes: 0 };
const gaOn = () => { try { return isDev() && localStorage.getItem(K.garageBeta) === "1"; } catch (e) { return false; } };
/* {got: [[id, price paid]], full: 1 once the eight are confirmed, grew: 1 while a garage from before the eighth place is being filled, swaps, m: matchup, starts: {m: {driver: race}}, shown: {m: 1}, on: the account it is kept in} */
function gaState() { if (ga.ev) return rxState(); let s = null; try { s = JSON.parse(localStorage.getItem(K.garage)); } catch (e) {} return Object.assign({ got: [], full: 0, swaps: 0, m: 0, starts: {}, shown: {} }, s); }
function gaSave(s) { try { localStorage.setItem(ga.sn ? K.season : ga.ev ? K.rolex : K.garage, JSON.stringify(s)); return true; } catch (e) { toast("This phone's storage is full, so that was not saved."); return false; } }
const gaD = id => ga.data.by[id], gaGot = s => s.got.map(([id, p]) => ({ ...gaD(id), p })), gaT = r => TRACKS.find(t => t.id === r.t);
const gaRaces = m => { const x = ga.data.matchups[m]; return ga.data.races.filter(r => r.d >= x.from && r.d <= x.to); };
const gaMine = (id, m) => gaRaces(m).filter(r => grPlace(r, id));
const gaWhere = r => gaT(r).short + (r.l ? ", " + r.l : ""), gaDay = d => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
const gaSpan = m => { const x = ga.data.matchups[m]; return `${gaDay(x.from)} to ${gaDay(x.to)}, ${x.to.slice(0, 4)}`; };
const gaNth = n => n + (["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || "th");
const gaSum = L => L.reduce((a, x) => a + x.pts, 0), gaAvg = m => Math.round(Object.values(ga.data.matchups[m].avg).reduce((a, b) => a + b, 0)), GA_N = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight"], gaSize = () => ga.ev && !ga.sn ? GR.evSize : GR.size, gaMoney = () => ga.ev && !ga.sn ? GR.evMoney : GR.money;
async function gaLoad(again) {
  const ev = ga.ev, sn = ga.sn; const key = ev + " " + sn; if ((ga.data && !again) || ga.loading === key) return; ga.loading = key; ga.at = Date.now(); let t;
  try {
    const j = await Promise.race([fetch(sn ? "data/garage-2027.json" : ev ? "data/rolex-garage.json" : "data/garage-beta.json").then(r => { if (!r.ok) throw 0; return r.json(); }), new Promise((_, no) => { t = setTimeout(no, 12000); })]); let d;
    if (ev) d = sn ? snData(j) : rxData(j);
    else {
      const D = j.drivers.map(([id, n, s, p]) => ({ id, n, s, p })); j.races.forEach(x => { x.r = x.r.map(([pos, who]) => [pos, who.map(i => D[i].id)]); });
      d = { ...j, drivers: D, by: Object.fromEntries(D.map(d => [d.id, d])), cheapest: Math.min(...D.map(d => d.p)) };
    }
    ga.sets[sn ? "sn" : ev ? "ev" : "season"] = d; if (ga.ev === ev && ga.sn === sn) { ga.data = d; ga.err = ""; }
  } catch (e) { if (!ga.data && ga.ev === ev && ga.sn === sn) ga.err = "The garage needs a signal the first time."; }
  clearTimeout(t); if (ga.loading === key) ga.loading = false; if (gaTabOn()) gaRender();
}

/* ---- colour: every series in the picture lights its own part of the page, and they melt into each other without an edge ---- */
const gaStroke = s => isDark() ? mixHex(tileColors(s)[1], "#FFFFFF", .3) : tileColors(s)[0];
const gaInk = s => { const [a, b, , e] = tileColors(s); return isDark() ? mixHex(b, "#FFFFFF", .15) : s === "nascar" ? mixHex(e, a, .45) : mixHex(b, a, .42); };
const gaPaper = () => isDark() ? "#0A100E" : mixHex(mixHex(tileColors("f1")[2], tileColors("nascar")[2], .5), "#FFFFFF", .66);
function gaPaint(groups, from, to, reach, glow) {
  const key = "ga" + [isDark(), glow, from, to, reach, groups.map(([s, P]) => [s, P.length, P[0], P[P.length >> 1]])].join("|"); if (litArt.has(key)) return litArt.get(key);
  const dark = isDark(), paper = toLab(gaPaper()), ease = u => u * u * (3 - 2 * u), H = Math.round(to), S = 4, w = Math.ceil(LIT_W / S) + 2, h = Math.ceil((H + LIT_UP) / S) + 2, f = new Float32Array(w * h * 3);
  const G = groups.map(([s, P]) => {
    const [a, b, c, e] = tileColors(s), deep = litDeep(a), n = s === "nascar";
    const R = dark ? [[0, deep], [.45, mixHex(deep, "#0A100E", .55)], [1, "#0A100E"]] : [[0, mixHex(c, "#FFFFFF", .3)], [.14, c], [.6, mixHex(b, c, n ? .58 : .24)], [1, mixHex(e, c, n ? .5 : .12)]];
    return { P: P.filter((_, i) => i % 4 === 0), b: toLab(b), R: R.map(([x, q]) => [x, toLab(q)]) };
  });
  const ramp = (R, x) => { x = Math.min(1, x); let j = 0; while (j < R.length - 2 && x > R[j + 1][0]) j++; let u = (x - R[j][0]) / (R[j + 1][0] - R[j][0]); u = ease(u) * .5 + u * .5; return R[j][1].map((v, k) => v + (R[j + 1][1][k] - v) * u); };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const X = x * S, Y = y * S - LIT_UP, C = [0, 0, 0], hc = [0, 0, 0]; let W = 0, hal = 0;
    const ds = G.map(q => { let s = 0, m = 1e9; for (const r of q.P) { const d = (r[0] - X) ** 2 + (r[1] - Y) ** 2 + 6; s += 1 / (d * d); if (d < m) m = d; } return [Math.pow(s, -.25) * 1.5, Math.sqrt(m)]; });
    const near = Math.pow(ds.reduce((a, d) => a + 1 / d[0] ** 3, 0), -1 / 3);
    G.forEach((q, i) => { const v = 1 / (ds[i][0] + 18) ** 2.4, c = ramp(q.R, near / reach), z = dark && glow ? .42 * Math.exp(-ds[i][1] / 20) + .3 * Math.exp(-ds[i][1] / 7) : 0; W += v; hal += z; for (let k = 0; k < 3; k++) { C[k] += v * c[k]; hc[k] += z * q.b[k]; } });
    const m = ease(Math.min(1, Math.max(0, (Y - from) / (to - from - 4)))), z = Math.min(.8, hal) * (1 - m);
    for (let k = 0; k < 3; k++) { let v = C[k] / W; if (hal) v += (hc[k] / hal - v) * z; f[(y * w + x) * 3 + k] = v + (paper[k] - v) * m; }
  }
  const cw = Math.ceil(LIT_W / 2), ch = Math.ceil((H + LIT_UP) / 2), cv = document.createElement("canvas"); cv.width = cw; cv.height = ch; const g = cv.getContext("2d"), im = g.createImageData(cw, ch); let p = 0;
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    const gx = x * 2 / S, gy = y * 2 / S, i = gx | 0, j = gy | 0, u = gx - i, v = gy - j, o = (j * w + i) * 3, d = w * 3, n = Math.random() - .5;
    const q = fromLab([0, 1, 2].map(k => (f[o + k] * (1 - u) + f[o + 3 + k] * u) * (1 - v) + (f[o + d + k] * (1 - u) + f[o + d + 3 + k] * u) * v)); for (let k = 0; k < 3; k++) im.data[p++] = q[k] + n; im.data[p++] = 255;
  }
  g.putImageData(im, 0, 0); const out = { url: cv.toDataURL(), H, id: "gp" + litArt.size }; litArt.set(key, out); return out;
}
/* the picture at the top. items: [series, points, svg]; one without a series is drawn but gives no colour. glow: the lines shine at night */
const gaField = (s, y = 70) => [s, Array.from({ length: 240 }, (_, k) => [20 + 335 * k / 239, y + 40 * Math.sin(k / 45), 1]), ""];   /* colour without a line: a soft band across the page */
function gaArt(items, { from = 250, to = 440, reach = isDark() ? 160 : 320, extra = "", glow = true } = {}) {
  const el = document.getElementById("play"), by = {}; items.forEach(([s, P]) => { if (s) (by[s] = by[s] || []).push(...P); }); if (!Object.keys(by).length) by.motogp = gaField("motogp")[1];
  litScreen(el, document.getElementById("homeTabs"), "motogp"); const wide = litMode(el).endsWith("w"); if (!wide) el.style.setProperty("--paper", gaPaper());
  const old = el.querySelector(":scope>.litArt"), pic = wide ? { url: "", H: to } : gaPaint(Object.entries(by), from, to, reach, glow); if (old) old.remove();
  el.insertAdjacentHTML("afterbegin", `<svg class="litArt" data-dark="${litMode(el)}" viewBox="0 ${-LIT_UP} ${LIT_W} ${to + LIT_UP}" aria-hidden="true">${litImage(pic)}<g>${items.map(i => i[2]).join("")}${extra}</g></svg>`);
}
const gaPath = (l, stroke, sw, more = "") => `<path d="${l.d}" transform="translate(${l.ox.toFixed(2)} ${l.oy.toFixed(2)}) scale(${l.s.toFixed(5)})" fill="none" stroke="${stroke}" stroke-width="${(sw / l.s).toFixed(2)}" stroke-linejoin="round" stroke-linecap="round"${more}/>`;
function gaTrack(r, s, x, y, w, h, sw = 3.4) { const l = litFit(gaT(r), x, y, w, h); return [s, s ? litPoints(l) : [], s ? gaPath(l, gaStroke(s), sw) : gaPath(l, "var(--ink-2)", sw, ' opacity=".5"')]; }
const GA_SPOTS = [[26, 74, 130, 128], [172, 68, 100, 92], [258, 128, 98, 94], [160, 184, 84, 50]];
/* up to four different tracks, the first one large */
function gaTracks(races) { const seen = new Set(), L = races.filter(r => !seen.has(r.t) && seen.add(r.t)).slice(0, 4); return L.map((r, i) => gaTrack(r, r.s, ...(L.length === 1 ? [100, 70, 175, 160] : GA_SPOTS[i]), i === 3 ? 2.6 : 3.4)); }

/* ---- pieces ---- */
function gaRow(n, sub, right, o = {}) {
  const tag = o.tap ? "button" : "div", at = (o.tap ? ` onclick="${o.tap}"` : "") + (o.off ? " disabled" : "") + (o.on !== undefined ? ` aria-pressed="${!!o.on}"` : "");
  return `<${tag} class="gaRow${o.off ? " off" : ""}${o.on ? " on" : ""}"${at}><span>${esc(n)}${sub ? `<small>${esc(sub)}</small>` : ""}</span><b${o.s ? ` style="color:${gaInk(o.s)}"` : ""}>${right}</b></${tag}>`;
}
const gaBtn = (label, tap, off) => `<button class="btn primary" ${off ? "disabled" : `onclick="${tap}"`}>${esc(label)}</button>`;
const gaBar = (html, under = "") => `<div class="gaBar">${html}${under ? `<small>${esc(under)}</small>` : ""}</div>`;
const gaTop = (y, html) => `<div class="gaTop" style="${litTop(y)}">${html}</div>`;
const gaLink = (label, tap) => `<div class="litLinks"><button onclick="${tap}">${label}</button></div>`;
const gaPills = first => `<input id="gaQ" type="search" placeholder="Search drivers" aria-label="Search drivers" autocomplete="off" autocorrect="off" enterkeyhint="search" value="${esc(ga.q)}" oninput="gaFind(this.value)" onkeydown="if(event.key==='Enter')this.blur()"><div class="gaPills" role="group" aria-label="Series">${[["", first], ...Object.entries(ga.data.names || GR_SERIES)].map(([s, n]) => `<button data-s="${s}" aria-pressed="${!ga.q.trim() && ga.series === s}" onclick="gaSeries('${s}')">${n}</button>`).join("")}</div>`;
function gaSeries(s) { const at = document.querySelector(".gaPills"), x = at ? at.scrollLeft : 0; ga.series = s; ga.q = ""; ga.sel = null; ga.more = 40; gaRender(); const now = document.querySelector(".gaPills"); if (now) now.scrollLeft = x; }
/* typing changes only the list, so the keyboard stays open. It looks in every series, whatever button was on */
function gaFind(q) {
  ga.q = q; ga.series = ""; ga.more = 40; document.getElementById("gaFound").innerHTML = ga.list();
  document.querySelectorAll(".gaPills button").forEach(b => b.setAttribute("aria-pressed", !q.trim() && !b.dataset.s));
}
function gaMore() { ga.more += 60; gaRender(); }
/* the drivers to choose from; got and money are as they stand once an outgoing driver has left */
function gaList(got, money, note, fits) {
  const why = d => grWhyNot(d, got, money, ga.data.cheapest);
  ga.list = () => {
    const q = ga.q.trim(); let L = ga.data.drivers.filter(d => d.id !== ga.out && (q ? d.car !== -1 && grFind(q, d.find || d.n) : !got.some(x => x.id === d.id) && (ga.series ? d.s === ga.series : (!fits && d.car !== -1) || !why(d))));
    if (q || ga.series) L = L.filter(d => !why(d)).concat(L.filter(why));
    const most = ga.series ? L.length : ga.more, rows = L.slice(0, most).map(d => { const w = why(d); return gaRow(d.n, w || note(d), "$" + d.p, { s: d.s, tap: `gaSel('${d.id}')`, off: !!w, on: ga.sel === d.id }); }).join("");
    return `<div class="gaList">${rows || `<p class="gaP">${q ? "No driver by that name." : "Nobody fits. Try another series."}</p>`}</div>${L.length > most ? gaLink("Show more", "gaMore()") : ""}`;
  };
  return `<div id="gaFound">${ga.list()}</div>`;
}
function gaSel(id) { const at = document.querySelector(".gaPills"), x = at ? at.scrollLeft : 0; ga.sel = ga.sel === id ? null : id; gaRender(); const now = document.querySelector(".gaPills"); if (now) now.scrollLeft = x; }

/* ---- screens ---- */
/* where the back button leads; a view that is not here has none */
const GA_UP = { team: "home", game: "home", friends: "home", league: "home", match: "league", pick: "game", swap: "team" }, gaUpTo = () => ga.view === "build" ? ga.ev && "home" : GA_UP[ga.view];   // the replay has no first screen before its garage is full
function gaHead(t) { document.querySelector("#play .ptitle2").textContent = t; const up = document.getElementById("gaUp"); if (up) up.hidden = !ga.sn && (!ga.data || !gaUpTo()); }   // an old index.html has no button yet
function gaRender() {
  rxBoard(); const box = document.getElementById("playBody"); if (!box || ga.podium) return;
  if (!ga.data) { gaHead("Garage"); gaArt([]); box.innerHTML = `<div class="ga"><p class="gaP">${esc(ga.err || "Loading…")}</p>${ga.err ? gaBtn("Try again", "ga.err='';gaRender()") : ""}</div>`; if (!ga.err) gaLoad(); return; }
  /* the account is otherwise only loaded by its own page: without this a signed-in person counts as signed out here */
  if (!ga.asked && !gaUid() && typeof sbSession === "function" && sbSession()) { ga.asked = true; acctLoad().then(() => { if (gaTabOn()) gaRender(); }); }
  if (ga.ev) { const [t, x] = rxRender(); gaHead(t); box.innerHTML = `<div class="ga">${x}</div>`; if (ga.mid) rxMid(); return; }
  if (!ga.synced && gaState().on && gaState().got.length === GR.size) { ga.synced = true; gaSync().then(() => gaState().on && gaLeagues()); }   /* once per start: another phone may have moved on */
  let s = gaState(); if (s.full && s.got.length !== GR.size) { s = gaGrow(s.got); gaSave(s); } if (!s.full) ga.view = "build"; else if (ga.view === "build") ga.view = "home";
  const [title, html] = { build: gaBuild, home: gaHome, team: gaTeam, game: gaGamePage, pick: gaPick, swap: gaSwap, friends: gaFriends, league: gaLeague, match: gaMatchPage }[ga.view](s); gaHead(title); box.innerHTML = `<div class="ga">${html}</div>`;
}
/* a garage from the time of seven places (before Dec 28 2026) goes back to building, with its drivers; the replay starts over with it */
const gaGrow = got => ({ got, full: 0, grew: 1, swaps: 0, m: 0, starts: {}, shown: {} });
/* a new view starts at its top; a tap inside a view stays where it was */
function gaGo(v) { ga.view = v; ga.sel = ga.out = null; ga.series = ga.q = ""; ga.more = 40; ga.top = false; ga.mid = v === "league"; if (v === "friends" && gaUid()) gaLeagues(); scrollTo(0, 0); document.getElementById("play").scrollTop = 0; gaRender(); }
function gaBack() { if (!gaTabOn()) return false; if (ga.podium) { gaNav(); return true; } if (ga.sn) { gaMode(true); return true; } if (!gaUpTo()) return false; const { top, more } = ga; gaGo(gaUpTo()); if (ga.view === "league" && ga.lid === "all") { ga.top = top; ga.more = more; if (top) ga.mid = false; gaRender(); gaPull(); } return true; }

function gaBuild(s) {
  const got = gaGot(s), left = gaMoney() - grSpent(got), open = gaSize() - got.length, r = 138, pt = t => { const a = Math.PI * (1 - t); return [187.5 + r * Math.cos(a), 240 - r * Math.sin(a)]; };
  const line = (a, b, c, w, o = 1) => `<path d="M${pt(a)} A${r} ${r} 0 0 1 ${pt(b)}" fill="none" stroke="${c}" stroke-opacity="${o}" stroke-width="${w}" stroke-linecap="round"/>`, along = (a, b, n) => Array.from({ length: n }, (_, i) => [...pt(a + (b - a) * i / (n - 1)), 1]);
  let at = 0; const all = gaMoney(), items = got.map(d => { const a = at / all + .007, b = (at += d.p) / all - .007; return [d.s, along(a, b, 60), line(a, b, isDark() ? gaStroke(d.s) : gaInk(d.s), 5)]; });
  if (!at) items.push(["motogp", along(0, 1, 160), ""]);
  gaArt(items, { from: 230, to: 430, reach: isDark() ? 165 : 280, extra: at < all - 1 ? line(at / all + (at ? .007 : 0), 1, "var(--ink)", at ? 2 : 3.4, at ? .22 : .5) : "" });
  const ev = ga.ev, sn = ga.sn, n = id => gaMine(id, 0).length, racing = ev ? 0 : got.filter(x => n(x.id)).length, d = ga.sel && gaD(ga.sel), say = open ? `${at ? "left " : ""}for ${GA_N[open]} driver${open > 1 ? "s" : ""}` : "left, and your garage is full";
  const chosen = got.map(x => `<button style="color:${gaInk(x.s)}" onclick="gaDrop('${x.id}')" aria-label="Take ${esc(x.n)} out, $${x.p} back">${esc(grLast(x.n))} $${x.p}</button>`).join("");
  return [sn ? "Your garage" : ev ? "Rolex 24" : "Build your garage", gaTop(152, `<div class="gaMoney"><b>$${left}</b><span>${say}</span></div>`)
    + (chosen ? `<div class="gaGot">${chosen}</div><p class="gaSmall">Tap a name to take that driver out</p>` : `<p class="gaP">${ev && !sn ? "Seven drivers, one from each car. The more of their class they beat at the end, the more they score for you." : `Any driver, any series. They score for you wherever they race, and the closer to the front, the more. At most two from one series, and one from each car.`}</p>`) + (ev ? rxNote(s) : s.grew && open ? `<p class="gaP">A garage now has eight places. Add one more driver; if the money is short, take one out first. The replay then starts again at matchup 1.</p>` : "")
    + (open ? gaPills(got.length ? "Fits" : "All") + (sn ? `<p class="gaSmall">The season is 19 matchups of two weeks each. Every driver shows how many they race in. More drivers join as teams announce them.</p>` : ev ? "" : `<p class="gaSmall">Races counted: ${gaSpan(0)}, your first matchup</p>`) + gaList(got, left, x => ev ? x.sub : `${GR_SERIES[x.s]}, ${n(x.id) || "no"} race${n(x.id) === 1 ? "" : "s"}`, got.length > 0) + (d ? gaBar(gaBtn(`Add ${grLast(d.n)} for $${d.p}`, "gaAdd()")) : "")
      : sn ? `<p class="gaP">Change these eight as often as you like until March 1. That day garages lock, matchups and leagues start, and you have six swaps for the season.</p>` + gaBtn("Save these eight", "gaStart()")
      : ev ? `<p class="gaP">These seven race for you. ${ga.data.lock ? "You can change them until the race starts." : ""}</p>` + gaBtn("Save these seven", "gaStart()")
      : `<p class="gaP">These eight are yours all season. In each matchup you start five and bench three. You can swap a driver six times.</p><p class="gaP">${racing === GR.size ? "All eight race" : `${GA_N[racing][0].toUpperCase() + GA_N[racing].slice(1)} of the eight ${racing === 1 ? "races" : "race"}`} in your first matchup, ${gaSpan(0)}.</p>` + gaBtn("Start with these eight", "gaStart()"))];
}
function gaAdd() {
  const s = gaState(), d = gaD(ga.sel), got = gaGot(s); if (!d || grWhyNot(d, got, gaMoney() - grSpent(got), ga.data.cheapest)) return;
  s.got.push([d.id, d.p]); if (!gaSave(s)) return; ga.sel = null; ga.q = ""; ga.more = 40; gaRender(); if (s.got.length === gaSize()) scrollTo(0, 0);
}
function gaDrop(id) { const s = gaState(); if (s.full) return; s.got = s.got.filter(x => x[0] !== id); if (gaSave(s)) { ga.sel = null; gaRender(); } }
function gaStart() { if (ga.ev) return rxSave(); const s = gaState(); if (s.got.length !== GR.size) return; s.full = 1; delete s.grew; if (gaSave(s)) gaGo(ga.lid ? "friends" : "home"); }

/* The first screen: where things stand and two doors, my matchup and my garage. Each opens a page of its own, with nothing of the other on it (owner, Dec 27 2026) */
const gaDoor = (name, sub, tap) => `<button class="gaDoor" onclick="${tap}"><span><b>${esc(name)}</b><small>${esc(sub)}</small></span>${LIT_CHEV}</button>`;
const gaDoors = (match, garage) => `<div class="gaDoors">${gaDoor("Matchup", match, "gaGo('game')")}${gaDoor("Your garage", garage, "gaGo('team')")}</div>`;
const gaAgainst = who => `<h3>You against ${esc(who.replace(/^The /, "the "))}</h3>`;
/* a result in one line */
const gaTold = (a, b, who, live) => `${a === b ? live ? "Level with" : "A draw with" : live ? a > b ? "You lead" : "You trail" : a > b ? "You beat" : "You lost to"} ${who.replace(/^The /, "the ")}, ${a} to ${b}`;
const gaRacing = (s, m) => gaGot(s).filter(d => gaMine(d.id, m).length).length;
function gaHome(s) {
  const m = s.m, races = gaRaces(m), st = s.starts[m], left = GR.swaps - s.swaps, [, g] = gaMyGames(s, m, s.shown[m])[0] || [], me = st ? gaSum(grScores(st, races)) : 0, b = g ? g.b : gaAvg(m); gaArt(gaTracks(races));
  const say = s.shown[m] ? b === null ? `You have ${me}, waiting for ${g.B}` : gaTold(me, b, g ? g.B : "The average garage") : (g ? `You face ${g.B.replace(/^The /, "the ")}. ` : "") + (st ? "Your starters are set" : gaRacing(s, m) ? `Pick your ${GA_N[GR.starts]} starters` : "None of your drivers race");
  return ["Garage", gaTop(262, `<h3>Matchup ${m + 1} of ${ga.data.matchups.length}</h3><p>${gaSpan(m)}</p>`) + gaDoors(say, `Eight drivers, ${left} change${left === 1 ? "" : "s"} left`) + gaFoot(s)];
}
/* my seven, and changing them */
function gaTeam(s) {
  const got = gaGot(s); gaLit(got.map(d => ({ race: d })));
  return ["Your garage", `<div class="gaList">${got.map(d => gaRow(d.n, GR_SERIES[d.s], "$" + d.p, { s: d.s, tap: s.swaps < GR.swaps && `gaOut('${d.id}')` })).join("")}</div>`
    + (s.swaps < GR.swaps ? gaBtn("Change a driver", "gaGo('swap')") : "") + `<p class="gaSmall">${GR.swaps - s.swaps} of ${GR.swaps} changes left this season${s.shown[s.m] && s.m < ga.data.matchups.length - 1 ? ". A change now counts from the next matchup" : ""}</p>`];
}
/* my matchup: pick starters, run the races, then the score */
function gaGamePage(s) {
  const m = s.m, races = gaRaces(m), got = gaGot(s), st = s.starts[m]; if (s.shown[m]) return gaDone(s);
  const n = gaRacing(s, m), L = st ? grScores(st, races) : [], [l, g] = gaMyGames(s, m)[0] || []; gaArt(gaTracks(st ? L.map(x => x.race) : races));
  return [`Matchup ${m + 1}`, gaTop(262, (l ? gaTo(l.id, l.name) : "") + gaAgainst(g ? g.B : "The average garage")) + `<p class="gaP">${gaSpan(m)}. ${st ? `Your ${L.length === 1 ? "starter is" : `${GA_N[L.length]} starters are`} set.` : n === GR.size ? "All eight of your drivers race." : `${GA_N[n][0].toUpperCase() + GA_N[n].slice(1)} of your eight drivers ${n === 1 ? "races" : "race"}.`}</p>`
    + (st ? gaBtn("Run the races", "gaRun()") + `<div class="gaList">${L.map(x => gaRow(gaD(x.id).n, `${gaWhere(x.race)}, ${gaDay(x.race.d)}`, "–", { s: x.race.s })).join("")}${got.filter(d => !st[d.id]).map(d => gaRow(d.n, "Benched", "–", { s: d.s })).join("")}</div>` + gaLink("Change starters", "gaOpenPick()")
      : n ? gaBtn("Pick your starters", "gaOpenPick()") : "")];
}
const gaMoreRows = (rows, note) => `<details class="gaElse"><summary>More${LIT_CHEV}</summary><div class="gaList">${rows}</div>${note ? `<p class="gaSmall">${note}</p>` : ""}</details>`;
/* a row for each league, said: {league id: how I did there, null: its name already stands above the score}; without a league, the way to one */
const gaLeagueRows = (on, said = {}) => { const L = on && ga.leagues || []; return L.length ? L.filter(l => said[l.id] !== null).map(l => gaRow(l.name, said[l.id] || `${l.members} member${l.members === 1 ? "" : "s"}`, LIT_CHEV, { tap: `gaOpen('${l.id}')` })).join("") : gaRow("Play friends", on ? "Start a league or join one" : "Head to head, in the same races", LIT_CHEV, { tap: "gaGo('friends')" }); };
const gaJoinRow = on => on && (ga.leagues || []).length ? gaRow("Start or join a league", "", LIT_CHEV, { tap: "gaGo('friends')" }) : "";
const gaFoot = s => `<div class="gaList gaEnd">${gaLeagueRows(s.on)}</div>`
  + gaMoreRows(gaJoinRow(s.on) + gaRow("Leave the replay", "", LIT_CHEV, { tap: "gaMode(true)" }) + gaRow("Start over", "", LIT_CHEV, { tap: "gaAgain()" }), `Beta: real 2026 results, draft prices, ${s.on ? "kept in your account" : "only on this phone"}.`);
async function gaAgain() {
  const on = gaState().on; if (!confirm(on ? "Empty this garage and start over? Its scores go too, also in your leagues." : "Empty this garage and start over? Its scores go too.")) return;
  if (on && gaUid() === on && await gaCall("garage_reset") === undefined) return;
  ga.lv = {}; try { localStorage.removeItem(K.garage); } catch (e) {} gaGo("build");
}

function gaOpenPick() { const s = gaState(); ga.pick = { ...(s.starts[s.m] || {}) }; gaGo("pick"); }
function gaPick(s) {
  const n = Object.keys(ga.pick).length, on = [...new Set(gaGot(s).flatMap(d => gaMine(d.id, s.m).map(r => r.s)))];
  const rows = gaGot(s).map(d => {
    const L = gaMine(d.id, s.m), r = L.find(x => x.id === ga.pick[d.id]);
    const races = L.map(x => { const me = x === r, l = litFit(gaT(x), 4, 4, 56, 40), glow = me && isDark() ? ` style="filter:drop-shadow(0 0 5px ${tileColors(x.s)[1]})"` : "";
      return `<button aria-pressed="${me}" aria-label="${esc(`${d.n} at ${gaWhere(x)}, ${gaDay(x.d)}`)}" onclick="gaTap('${d.id}','${x.id}')"><svg viewBox="0 0 64 48" aria-hidden="true"${glow}>${gaPath(l, me ? gaStroke(x.s) : "var(--ink-2)", me ? 3.2 : 1.6, me ? "" : ' opacity=".65"')}</svg><small>${esc(gaT(x).short)}${x.l ? " " + x.l.slice(-1) : ""}</small></button>`; }).join("");
    return `<div class="gaPick${r ? " on" : ""}"><span>${esc(d.n)}<small>${esc(r ? gaDay(r.d) : L.length ? "Benched" : "No race")}</small></span>${races}</div>`; }).join("");
  gaArt(on.map((q, i) => [q, Array.from({ length: 24 }, (_, k) => [40 + 300 * (i + k / 24) / on.length, 60 + 50 * (i % 2), 1]), ""]), { from: 120, to: 420, reach: isDark() ? 210 : 420, glow: false });
  return [`Pick ${GA_N[GR.starts]} starters`, `<p class="gaP">${gaSpan(s.m)}. Tap the race you want each driver to count. The others are benched and do not score.</p><div class="gaPicks">${rows}</div>` + gaBar(gaBtn(n ? `Save ${GA_N[n]} starter${n > 1 ? "s" : ""}` : "Save starters", "gaSavePick()", !n), n === GR.starts ? `All ${GA_N[GR.starts]} places filled` : `${GA_N[GR.starts - n]} of ${GA_N[GR.starts]} places open`.replace(/^./, c => c.toUpperCase()))];
}
function gaTap(id, rid) {
  if (ga.pick[id] === rid) delete ga.pick[id]; else if (!ga.pick[id] && Object.keys(ga.pick).length >= GR.starts) { toast(`You have ${GA_N[GR.starts]} starters. Tap one again to bench that driver.`); return; } else ga.pick[id] = rid;
  gaRender();
}
async function gaSavePick() {
  const s = gaState(); if (s.shown[s.m] || !grStartsOk(ga.pick, gaGot(s), gaRaces(s.m))) return;
  if (s.on) { if (await gaSend("garage_starters", { p_matchup: s.m, p_starts: ga.pick })) gaGo("game"); return; }
  s.starts[s.m] = { ...ga.pick }; if (gaSave(s)) gaGo("game");
}
async function gaRun() {
  const s = gaState(); if (!s.starts[s.m]) return;
  if (s.on) { if (await gaSend("garage_starters", { p_matchup: s.m, p_starts: s.starts[s.m], p_run: true })) gaGo("game"); return; }
  s.shown[s.m] = 1; if (gaSave(s)) gaGo("game");
}

/* my match in each league, the first one is the one on the matchup page: [league, match] */
const gaMyGames = (s, m, done) => s.on && s.on === gaUid() ? gaMatches(m, !!done).map(([l, v]) => [l, gaGames(v, m, s).find(g => g.mine)]).filter(x => x[1]) : [];
/* after the races: against my opponent in the first league, or the average garage */
function gaDone(s) {
  const m = s.m, L = gaBest(grScores(s.starts[m], gaRaces(m))), me = gaSum(L), all = Object.keys(s.shown).map(k => [gaSum(grScores(s.starts[k], gaRaces(+k))), gaAvg(+k)]);
  const F = gaMyGames(s, m, true), [l, g] = F[0] || [], b = g ? g.b : gaAvg(m), R = g ? g.R : [];
  const said = Object.fromEntries(F.slice(1).map(([l, g]) => [l.id, g.b === null ? `Waiting for ${g.B}` : `You ${g.a}, ${g.B} ${g.b}`])); if (l) said[l.id] = null; gaLit([...L, ...R]);
  return [b === null ? "Your score" : grTitle(me, b), (l ? gaTo(l.id, `${l.name}, matchup ${m + 1}`) : `<p class="gaSub">Matchup ${m + 1}</p>`) + gaVs(me, b, "You", g ? g.B : "The average garage") + (b === null ? gaWaits(g) : "")
    + (b !== null && R.length ? gaDuel(L, gaBest(R), gaRan) : `<div class="gaList">${L.map(x => gaRow(gaD(x.id).n, `${gaWhere(x.race)}, ${x.pos === 1 ? "won" : `${gaNth(x.pos)} of ${x.race.cars}`}`, x.pts, { s: x.race.s })).join("")}</div>`)
    + (m === ga.data.matchups.length - 1 ? `<p class="gaP">That was the last matchup of the replay.</p>` : gaBtn("Next matchup", "gaNext()"))
    + (F.length ? "" : `<div class="gaList gaEnd">${gaRow("Your season", `${all.filter(([x, y]) => x > y).length} of ${all.length} matchup${all.length > 1 ? "s" : ""} won`, all.reduce((t, x) => t + x[0], 0) + " points")}</div>`)
    + gaOthers(s.on, said)];
}
/* under the match: how I did in my other leagues */
const gaOthers = (on, said) => on && (ga.leagues || []).length ? `<div class="gaList gaEnd">${gaLeagueRows(on, said)}</div>` : "";
function gaNext() { const s = gaState(); if (!s.shown[s.m] || s.m >= ga.data.matchups.length - 1) return; s.m++; if (gaSave(s)) gaGo("game"); }

/* a swap made after a matchup has been run is for the next one */
function gaSwap(s) {
  const got = gaGot(s), m = Math.min(s.m + (s.shown[s.m] ? 1 : 0), ga.data.matchups.length - 1), says = id => { const L = gaMine(id, m); return L.length ? "Races at " + L.map(gaWhere).join(" and ") : "No race in these two weeks"; };
  const o = ga.out && gaD(ga.out), i = ga.sel && gaD(ga.sel), cancel = gaLink("Keep my garage as it is", "gaGo('team')");
  if (!o) { gaArt(gaTracks(gaRaces(m))); return ["Swap a driver", gaTop(262, `<h3>Who goes out?</h3><p>You get back what you paid.</p>`) + `<div class="gaList">${got.map(d => gaRow(d.n, says(d.id), "$" + d.p, { s: d.s, tap: `gaOut('${d.id}')` })).join("")}</div>${cancel}`]; }
  const paid = got.find(x => x.id === o.id).p, rest = got.filter(x => x.id !== o.id), money = gaMoney() - grSpent(rest), ro = gaMine(o.id, m)[0], ri = i && gaMine(i.id, m)[0];
  const col = (d, what, off) => `<div${off ? ' class="off"' : ""}><small>${what}</small><b>${d ? esc(d.n) : "Pick below"}</b><small>${d ? esc(says(d.id)) : ""}</small></div>`;
  gaArt([ro && gaTrack(ro, "", 40, 76, 110, 110, 2), ri ? gaTrack(ri, ri.s, 222, 72, 122, 118, 4) : gaField((i || o).s)].filter(Boolean), { reach: isDark() ? 170 : 330, glow: !!ri });
  return ["Swap a driver", gaTop(204, `<div class="gaTwo">${col(o, `Out, gives you $${paid}`, 1)}${col(i, i ? `In, costs $${i.p}` : `In, up to $${money}`)}</div>`) + gaPills("Fits") + gaList(rest, money, x => says(x.id), true) + cancel
    + (i ? gaBar(gaBtn(`Swap ${grLast(o.n)} for ${grLast(i.n)}`, "gaDoSwap()"), `Your ${gaNth(s.swaps + 1)} of ${GR.swaps} swaps this season`) : "")];
}
function gaOut(id) { gaGo("swap"); ga.out = id; gaRender(); }
async function gaDoSwap() {
  const s = gaState(), o = ga.out, d = gaD(ga.sel), rest = gaGot(s).filter(x => x.id !== o);
  if (!d || s.swaps >= GR.swaps || rest.length !== GR.size - 1 || grWhyNot(d, rest, gaMoney() - grSpent(rest), ga.data.cheapest)) return;
  if (s.on) { if (await gaSend("garage_swap", { p_out: o, p_in: d.id })) { gaGo("team"); toast(`${d.n} is in your garage`); } return; }
  s.got = s.got.map(x => x[0] === o ? [d.id, d.p] : x); s.swaps++;
  if (s.starts[s.m] && !s.shown[s.m]) { delete s.starts[s.m][o]; if (!Object.keys(s.starts[s.m]).length) delete s.starts[s.m]; }
  if (gaSave(s)) { gaGo("team"); toast(`${d.n} is in your garage`); }
}

/* ---- online: the garage in the account, and leagues of friends (supabase/garage.sql) ---- */
const gaUid = () => { const s = typeof sbSession === "function" && sbSession(); return s && typeof acct !== "undefined" && acct.profile ? s.uid : ""; };
/* one call to the server, given up after 15 s; changes go one at a time. undefined: it did not work, and the person has been told unless quiet */
async function gaCall(name, args, quiet) {
  const box = document.getElementById("playBody"); let t; if (!quiet) { if (ga.busy) return; ga.busy = box.inert = true; ga.writes++; }
  try { return await Promise.race([sbRpc(name, args), new Promise((_, no) => { t = setTimeout(() => no(new Error("slow")), 15000); })]); }
  catch (e) { ga.said = e.status ? e.message : "No signal"; if (!quiet) toast(e.status ? e.message : "No signal, so that was not saved. Try again."); }
  finally { clearTimeout(t); if (!quiet) ga.busy = box.inert = false; }
}
function gaTake(v) { const s = gaState(), uid = gaUid(); return gaSave(v && v.got.length !== GR.size ? gaGrow(v.got) : v ? grFrom(v, uid, s, ga.data.matchups.length - 1) : { got: [], full: 0 }); }   // none in the account any more: none here either
/* a change: the server first, then this phone. Refused or unsure: read what the server has */
async function gaSend(name, args) {
  if (ga.busy) return false; if (gaUid() !== gaState().on) { toast("Sign in with the account this garage is kept in."); return false; }
  const v = await gaCall(name, args); if (v) return gaTake(v); await gaSync(); return false;
}
async function gaSync() { if (ga.ev || gaUid() !== gaState().on) return; const w = ga.writes, v = await gaCall("garage_view", {}, true); if (v !== undefined && w === ga.writes && !ga.ev) { gaTake(v); if (gaTabOn()) gaRender(); } }
async function gaLeagues() {
  const r = await gaCall("my_leagues", { p_year: new Date().getFullYear() }, true); ga.lerr = r ? "" : "Your leagues need a signal."; if (r) { ga.leagues = r.leagues; Object.keys(ga.lv).forEach(k => k[0] === "?" && !k.startsWith("?all") && delete ga.lv[k]); } if (gaTabOn()) gaRender();
}
/* someone joined (js/account.js acctPoll): the member count and an open league */
function gaJoined() { if (!gaTabOn() || !ga.leagues) return; gaLeagues(); if (ga.view === "league" || ga.view === "match") gaPull(); }
async function gaOnline() {
  let v = await gaCall("garage_view"); if (v === undefined) return;
  if (v && v.got.length === GR.size) { if (!confirm("Your account already has a garage. Use that one on this phone?")) return; }
  else { if (Object.keys(gaState().shown).length && !confirm("The replay starts again at matchup 1. Your eight drivers come along, your scores so far do not.")) return; v = await gaCall("garage_save", { p_drivers: gaState().got.map(x => x[0]) }); if (!v) return; }
  if (gaTake(v)) { ga.synced = true; ga.leagues = null; ga.lid ? gaOpen(ga.lid) : gaRender(); gaLeagues(); }
}
async function gaNewLeague() { const n = prompt("Name your league (3 to 24 characters)"), r = n && await gaCall("create_league", { p_name: n }); if (r) { await gaLeagues(); gaOpen(r.id); lgOfferPush(); } }
async function gaJoin() { const c = prompt("Enter the 8 character league code"), r = c && await gaCall("join_league", { p_code: c.trim() }); if (r) { await gaLeagues(); gaOpen(r.id); } }
function gaFriends(s) {
  gaArt([gaField("motogp"), gaField("wec", 150)], { from: 110, to: 330, glow: false }); const say = (h, p, b) => ["Play friends", `<p class="gaP">${h}</p><p class="gaP">${p}</p>${b}`];
  if (!gaUid()) return say(ga.ev ? "Your seven against your friends' seven, in the same race." : "Meet a friend head to head: your five starters against theirs, on the same races.", "Sign in and choose a name first, so your friend knows who they are up against.", gaBtn("Sign in", "openAccount()"));
  if (!ga.ev && s.on !== gaUid()) return say(ga.ev ? "Your seven against your friends' seven, in the same race." : "Meet a friend head to head: your five starters against theirs, on the same races.", "Your garage moves into your account with these eight drivers, and the replay starts at matchup 1 so everyone runs the same races.", gaBtn("Play online with these eight", "gaOnline()"));
  if (!ga.leagues) { if (!ga.lerr) return ["Play friends", `<p class="gaP">Loading…</p>`]; return ["Play friends", `<p class="gaP">${ga.lerr}</p>${gaBtn("Try again", "ga.lerr='';gaRender();gaLeagues()")}`]; }
  return ["Play friends", (ga.leagues.length ? `<div class="gaList">${ga.leagues.map(l => gaRow(l.name, `${l.members} member${l.members === 1 ? "" : "s"}`, LIT_CHEV, { tap: `gaOpen('${l.id}')` })).join("")}</div>` : `<p class="gaP">Start a league and send your friends the invite. ${ga.ev ? "The highest score wins it." : "Every matchup pairs you with someone in it; with an odd number, one of you meets the average garage. The most points over the whole season wins the league."}</p>`)
    + gaBtn("Start a league", "gaNewLeague()") + gaLink("Join with a code", "gaJoin()")];
}
/* an invite link was taken (js/leagues.js): straight to that league, or to the step still missing (a full garage, play online), which then leads there */
function gaInvited(id) { if (ga.sn) gaMode(true); ga.lid = id; ga.podium = false; homeTab("play"); if (ga.ev) { if (ga.data && !gaState().full && !rxLocked(gaState(), ga.data)) return gaGo("build"); gaOpen(id); gaLeagues(); return; } const s = gaState(); if (!s.full) return; if (s.on !== gaUid()) return gaGo("friends"); gaOpen(id); gaLeagues(); }
function gaOpen(id) { ga.lid = id; ga.lm = ga.ev ? "rx" : gaState().m; gaGo("league"); gaPull(); }
function gaMatch(m) { ga.lm = m; gaRender(); gaPull(); }
async function gaPull(id = ga.lid, m = ga.lm) {
  if (ga.ev && !ga.data) return;   // js/rolex.js asks again once the field is here
  const key = id + m, v = await (id === "all" ? gaCall("event_public", { p_event: ga.data.id }, true) : ga.ev ? gaCall("event_league", { p_league: id, p_event: ga.data.id }, true) : gaCall("garage_league", { p_league: id, p_matchup: m }, true));
  if (v) ga.lv[key] = v; else if (!ga.lv[key]) ga.lv[key] = { err: ga.said === "No signal" ? `This ${id === "all" ? "table" : "league"} needs a signal.` : ga.said || "That did not load." };
  if (gaTabOn() && (["home", "game"].includes(ga.view) || (["league", "match"].includes(ga.view) && ga.lid === id && ga.lm === m))) gaRender();
}
/* ---- a match: two garages side by side. ga.vs = [name, name] says whose (names are unique; "" is the average garage) ---- */
const gaVs = (a, b, A, B) => `<div class="gaVs"><div><b>${a === null ? "–" : a}</b><span>${esc(A)}</span></div><div><b>${b === null ? "–" : b}</b><span>${esc(B)}</span></div></div>`;
/* the drivers of two garages in rows, best against best; the lower score is the quiet one */
const gaBest = L => L.slice().sort((a, b) => b.pts - a.pts), gaLow = (x, y) => x !== null && y !== null && x < y ? ' class="lo"' : "";
const gaDuel = (L, R, side) => `<div class="gaList">${Array.from({ length: Math.max(L.length, R.length) }, (_, i) => { const [x, y] = [L[i], R[i]], [a, b] = [x, y].map(z => !z || z.open ? null : z.pts), n = v => v === null ? "–" : v;
  return `<div class="gaDuel">${x ? side(x) : "<span></span>"}<b${gaLow(a, b)}>${n(a)}</b><b${gaLow(b, a)}>${n(b)}</b>${y ? side(y) : "<span></span>"}</div>`; }).join("")}</div>`;
const gaRan = x => `<span>${esc(grLast(gaD(x.id).n))}<small>${esc(gaWhere(x.race).replace(/ \([^)]*\)/, ""))}, ${x.pos === 1 ? "won" : gaNth(x.pos)}</small></span>`;
const gaTo = (id, name) => `<button class="gaTo" onclick="gaOpen('${id}')">${esc(name)}${LIT_CHEV}</button>`;   // the league a match belongs to, above its score
const gaH = t => `<h3 class="gaH">${esc(t)}</h3>`;
const gaName = p => !p ? "The average garage" : p.is_me ? "You" : p.name;
const gaLeagueName = v => v && v.name || ga.lid === "all" && "Everyone" || ((ga.leagues || []).find(l => l.id === ga.lid) || {}).name || "League";
/* a match on one line; a tap opens it */
const gaGame = (A, a, B, b, tap, mine) => `<${tap ? `button onclick="${tap}"` : "div"} class="gaDuel${mine ? " me" : ""}"><span>${esc(A)}</span><b${gaLow(a, b)}>${a === null ? "–" : a}</b><b${gaLow(b, a)}>${b === null ? "–" : b}</b><span>${esc(B)}</span></${tap ? "button" : "div"}>`;
function gaMeet(a, b) { const { top, more } = ga; ga.vs = [a, b]; gaGo("match"); ga.top = top; ga.more = more; }   // kept for the way back
const gaTapMeet = (a, b) => esc(`gaMeet(${JSON.stringify(a)},${JSON.stringify(b)})`);
/* the leagues' matches for the garage's home page: asked for once before the scores are out, once after, and again when the leagues are (gaLeagues) */
function gaMatches(m, done) {
  return (ga.leagues || []).slice(0, 6).map(l => { const k = l.id + m, q = "?" + k + !!done, old = m === "rx" && done && !(ga.lv[k] || {}).locked; if (!ga.lv[q] || old && Date.now() - ga.lv[q] > 1e4) { ga.lv[q] = Date.now(); gaPull(l.id, m); if (old) setTimeout(() => { if (gaTabOn() && !ga.podium && ga.ev && !ga.sn && ["home", "game"].includes(ga.view)) gaRender(); }, 11000); } return [l, ga.lv[k]]; }).filter(x => x[1] && !x[1].err);
}
/* the season's matches of one matchup, mine first: {A, B, a, b: the scores, null while hidden or not run, L, R: the starts, mine} */
function gaGames(v, m, s) {
  const ran = !!s.shown[m], races = gaRaces(m), me = v.table.find(r => r.is_me), G = v.games || [{ a: { ...me, run: ran }, b: v.opp && { ...v.opp } }];
  const side = p => { const own = p && p.is_me, st = own ? s.starts[m] : p && p.starts, L = st ? grScores(st, races) : []; return [L, !ran ? null : !p ? gaAvg(m) : st && (own || p.run) ? gaSum(L) : null]; };
  return G.map(g => { let { a, b } = g; if (b && b.is_me) [a, b] = [b, a]; const [L, x] = side(a), [R, y] = side(b); return { A: gaName(a), B: gaName(b), key: [a.name, b ? b.name : ""], a: x, b: y, L, R, mine: !!a.is_me, run: b && b.run }; }).sort((x, y) => y.mine - x.mine);
}
const gaWaits = g => `<p class="gaP">Waiting for ${esc([g.a === null && g.A, g.b === null && g.B].filter(Boolean).join(" and "))} to run these races.</p>`;
const gaWait = v => { gaArt([gaField("motogp")], { from: 110, to: 330, glow: false }); return [gaLeagueName(v), `<p class="gaP">${esc(v ? v.err : "Loading…")}</p>${v ? gaBtn("Try again", "delete ga.lv[ga.lid+ga.lm];gaRender();gaPull()") : ""}`]; };
function gaLit(L) { const cols = [...new Set(L.map(x => x.race.s))]; gaArt(cols.length ? cols.map((q, i) => gaField(q, 60 + 300 * i / cols.length)) : [gaField("motogp")], { from: 200, to: 560, reach: isDark() ? 200 : 420, glow: false }); }
function gaMatchPage(s) {
  const v = ga.lv[ga.lid + ga.lm], m = ga.lm; if (!v || v.err) return gaWait(v);
  const g = s.shown[m] && gaGames(v, m, s).find(x => x.key.join("|") === ga.vs.join("|")); if (!g) return gaWait({ err: "This match has changed." });
  gaLit([...g.L, ...g.R]);
  return [g.mine && g.b !== null ? grTitle(g.a, g.b) : "The match", `<p class="gaSub">${esc(v.name)}, matchup ${m + 1}</p>` + gaVs(g.a, g.b, g.A, g.B) + (g.a === null || g.b === null ? gaWaits(g) : "") + gaDuel(gaBest(g.L), gaBest(g.R), gaRan)];
}
/* the league's home: this matchup's matches, then the standings */
function gaLeague(s) {
  const v = ga.lv[ga.lid + ga.lm], m = ga.lm; if (!v || v.err) return gaWait(v);
  const ran = !!s.shown[m], G = gaGames(v, m, s), me = G.find(g => g.mine); gaLit(me ? [...me.L, ...me.R] : []);
  const rows = v.table.map((r, i) => `<div class="gaRow${r.is_me ? " me" : ""}"><i>${i + 1}</i><span>${r.is_me ? "You" : esc(r.name)}<small>${r.has ? `${r.won} won, ${r.lost} lost${r.drawn ? `, ${r.drawn} drawn` : ""}` : "No garage yet"}</small></span><b aria-label="${r.points} points">${r.points.toLocaleString("en-US")}</b></div>`).join("");
  return [gaLeagueName(v), (s.m ? `<div class="gaPills" role="group" aria-label="Matchup">${Array.from({ length: s.m + 1 }, (_, k) => `<button aria-pressed="${k === m}" onclick="gaMatch(${k})">Matchup ${k + 1}</button>`).join("")}</div>` : "")
    + gaH(gaSpan(m).replace(/, \d+$/, "")) + `<div class="gaList">${G.map(g => gaGame(g.A, g.a, g.B, g.b, ran ? gaTapMeet(...g.key) : "", g.mine)).join("")}</div>${ran ? "" : `<p class="gaSmall">Scores show once you have run these races.</p>`}`
    + gaH("Season points") + `<div class="gaList">${rows}</div>` + gaInvite(v)];
}
const gaInvite = v => `<div class="gaList gaEnd">${gaRow("Invite a friend", "Join code " + v.code, LIT_CHEV, { tap: "lgInvite(ga.lv[ga.lid+ga.lm])" })}</div>`;

/* ---- the switch: Settings, About, Developer ---- */
const GA_ICON = '<svg viewBox="0 0 24 24"><path d="M3 21V9.5L12 4l9 5.5V21M7 21v-8.5h10V21M7 15.5h10M7 18.2h10"/></svg>';
let gaPodium = "";
function gaTab() {   /* the tab is Garage or Podium */
  const b = document.querySelector('#homeTabs [data-t="play"]'), sw = document.getElementById("gaSwitch"), on = gaTabOn(); if (sw) sw.textContent = gaOn() ? "Turn the garage off" : "Turn the garage on"; if (!b) return;
  if (!gaPodium) gaPodium = b.innerHTML; if (b.dataset.ga === String(on)) return;
  if (on || b.dataset.ga) b.innerHTML = on ? GA_ICON + "Garage" : gaPodium; b.dataset.ga = on;
  if (!on) document.querySelector("#play .ptitle2").textContent = "Pick your podium";
}
/* a tap on the tab: the garage, also when Pick your podium was opened from it */
function gaNav() { ga.podium = false; if (ga.sn) gaMode(true); ga.view = "home"; homeTab("play"); }
function gaToggle() { ga.podium = false; const on = !gaOn(); try { on ? localStorage.setItem(K.garageBeta, "1") : localStorage.removeItem(K.garageBeta); } catch (e) {} gaTab(); renderPlay(); toast(on ? "The Podium tab is now Garage." : "The Podium tab is back."); }
gaTab();
