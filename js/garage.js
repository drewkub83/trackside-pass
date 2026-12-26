/* ---- Your garage (docs/garage-design.md) ----
   BETA, hidden: only a phone with the developer tools on (tester accounts) and "Garage beta" switched on there sees it; then the Podium tab becomes Garage.
   It replays four real matchups of 2026 (data/garage-beta.json, made by tools/garage_beta.py). It stays on this phone until the person taps "Play online" on the
   friends screen; from then on the server (supabase/garage.sql) decides, every change goes there first, and leagues of friends meet head to head.
   The rules (gr*) know nothing about the page, so tools/test_garage.mjs can check them. */

/* ---- rules ---- */
const GR = { size: 7, money: 100, perSeries: 2, starts: 4, swaps: 6 };
const GR_SERIES = { f1: "Formula 1", nascar: "NASCAR", motogp: "MotoGP", indycar: "IndyCar", imsa: "IMSA", wec: "World Endurance", gtwce: "GT World Europe" };
/* why driver d cannot join the garage: "" when he can. got: [{id, s, p price paid}], money: what is left, cheapest: the lowest price there is.
   In a one-race garage (js/rolex.js) drivers have a car, one per car, and cheapest is a function: the least money that fills the other places */
function grWhyNot(d, got, money, cheapest) {
  const open = GR.size - got.length - 1;
  if (got.some(x => x.id === d.id)) return "In your garage";
  if (open < 0) return "Your garage is full";
  if (d.car !== undefined) { if (d.car < 0) return "Not racing"; const m = got.find(x => x.car === d.car); if (m) return `Shares a car with ${grLast(m.n)}`; }
  else if (got.filter(x => x.s === d.s).length >= GR.perSeries) return `You have two from ${GR_SERIES[d.s]}`;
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

/* the server's garage (garage_view) as this phone keeps it. The matchup on screen stays the one just run until "Next matchup" */
function grFrom(v, uid, old, last) {
  const n = v.run.length, m = old.on === uid && old.m === n - 1 ? old.m : Math.min(n, last);
  return { got: v.got, full: 1, swaps: v.swaps, m, starts: v.starts, shown: Object.fromEntries(v.run.map(k => [k, 1])), on: uid };
}

/* ---- state ---- */
const ga = { data: null, err: "", view: "home", series: "", q: "", more: 40, sel: null, out: null, pick: {}, leagues: null, lid: null, lm: 0, lv: {}, lerr: "", ev: true, sets: {}, podium: false, busy: false, writes: 0 };
const gaOn = () => { try { return isDev() && localStorage.getItem(K.garageBeta) === "1"; } catch (e) { return false; } };
/* {got: [[id, price paid]], full: 1 once the seven are confirmed, swaps, m: matchup, starts: {m: {driver: race}}, shown: {m: 1}, on: the account it is kept in} */
function gaState() { if (ga.ev) return rxState(); let s = null; try { s = JSON.parse(localStorage.getItem(K.garage)); } catch (e) {} return Object.assign({ got: [], full: 0, swaps: 0, m: 0, starts: {}, shown: {} }, s); }
function gaSave(s) { try { localStorage.setItem(ga.ev ? K.rolex : K.garage, JSON.stringify(s)); return true; } catch (e) { toast("This phone's storage is full, so that was not saved."); return false; } }
const gaD = id => ga.data.by[id], gaGot = s => s.got.map(([id, p]) => ({ ...gaD(id), p })), gaT = r => TRACKS.find(t => t.id === r.t);
const gaRaces = m => { const x = ga.data.matchups[m]; return ga.data.races.filter(r => r.d >= x.from && r.d <= x.to); };
const gaMine = (id, m) => gaRaces(m).filter(r => grPlace(r, id));
const gaWhere = r => gaT(r).short + (r.l ? ", " + r.l : ""), gaDay = d => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
const gaSpan = m => { const x = ga.data.matchups[m]; return `${gaDay(x.from)} to ${gaDay(x.to)}, ${x.to.slice(0, 4)}`; };
const gaNth = n => n + (["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || "th");
const gaSum = L => L.reduce((a, x) => a + x.pts, 0), gaAvg = m => Math.round(Object.values(ga.data.matchups[m].avg).reduce((a, b) => a + b, 0)), GA_N = ["no", "one", "two", "three", "four", "five", "six", "seven"];
async function gaLoad(again) {
  const ev = ga.ev; if ((ga.data && !again) || ga.loading) return; ga.loading = true; ga.at = Date.now();
  try {
    const r = await fetch(ev ? "data/rolex-garage.json" : "data/garage-beta.json"); if (!r.ok) throw 0; const j = await r.json(); let d;
    if (ev) d = rxData(j);
    else {
      const D = j.drivers.map(([id, n, s, p]) => ({ id, n, s, p })); j.races.forEach(x => { x.r = x.r.map(([pos, who]) => [pos, who.map(i => D[i].id)]); });
      d = { ...j, drivers: D, by: Object.fromEntries(D.map(d => [d.id, d])), cheapest: Math.min(...D.map(d => d.p)) };
    }
    ga.sets[ev ? "ev" : "season"] = d; if (ga.ev === ev) { ga.data = d; ga.err = ""; }
  } catch (e) { if (!ga.data) ga.err = "The garage needs a signal the first time."; }
  ga.loading = false; if (gaTabOn()) gaRender();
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
function gaRender() {
  const box = document.getElementById("playBody"), h = document.querySelector("#play .ptitle2"); if (!box || ga.podium) return;
  if (!ga.data) { h.textContent = "Garage"; gaArt([]); box.innerHTML = `<div class="ga"><p class="gaP">${esc(ga.err || "Loading…")}</p>${ga.err ? gaBtn("Try again", "ga.err='';gaRender()") : ""}</div>`; if (!ga.err) gaLoad(); return; }
  /* the account is otherwise only loaded by its own page: without this a signed-in person counts as signed out here */
  if (!ga.asked && !gaUid() && typeof sbSession === "function" && sbSession()) { ga.asked = true; acctLoad().then(() => { if (gaTabOn()) gaRender(); }); }
  if (ga.ev) { const [t, x] = rxRender(); h.textContent = t; box.innerHTML = `<div class="ga">${x}</div>`; return; }
  if (!ga.synced && gaState().on) { ga.synced = true; gaSync().then(() => gaState().on && gaLeagues()); }   /* once per start: another phone may have moved on */
  const s = gaState(); if (!s.full) ga.view = "build"; else if (ga.view === "build") ga.view = "home";
  const [title, html] = { build: gaBuild, home: gaHome, pick: gaPick, swap: gaSwap, friends: gaFriends, league: gaLeague }[ga.view](s); h.textContent = title; box.innerHTML = `<div class="ga">${html}</div>`;
}
/* a new view starts at its top; a tap inside a view stays where it was */
function gaGo(v) { ga.view = v; ga.sel = ga.out = null; ga.series = ga.q = ""; ga.more = 40; if (v === "friends" && gaUid()) gaLeagues(); gaRender(); scrollTo(0, 0); document.getElementById("play").scrollTop = 0; }
function gaBack() { if (ga.podium || !gaTabOn() || !["pick", "swap", "friends", "league"].includes(ga.view)) return false; gaGo(ga.view === "league" ? "friends" : "home"); return true; }

function gaBuild(s) {
  const got = gaGot(s), left = GR.money - grSpent(got), open = GR.size - got.length, r = 138, pt = t => { const a = Math.PI * (1 - t); return [187.5 + r * Math.cos(a), 240 - r * Math.sin(a)]; };
  const line = (a, b, c, w, o = 1) => `<path d="M${pt(a)} A${r} ${r} 0 0 1 ${pt(b)}" fill="none" stroke="${c}" stroke-opacity="${o}" stroke-width="${w}" stroke-linecap="round"/>`, along = (a, b, n) => Array.from({ length: n }, (_, i) => [...pt(a + (b - a) * i / (n - 1)), 1]);
  let at = 0; const items = got.map(d => { const a = at / 100 + .007, b = (at += d.p) / 100 - .007; return [d.s, along(a, b, 60), line(a, b, isDark() ? gaStroke(d.s) : gaInk(d.s), 5)]; });
  if (!at) items.push(["motogp", along(0, 1, 160), ""]);
  gaArt(items, { from: 230, to: 430, reach: isDark() ? 165 : 280, extra: at < 99 ? line(at / 100 + (at ? .007 : 0), 1, "var(--ink)", at ? 2 : 3.4, at ? .22 : .5) : "" });
  const ev = ga.ev, n = id => gaMine(id, 0).length, racing = ev ? 0 : got.filter(x => n(x.id)).length, d = ga.sel && gaD(ga.sel), say = open ? `${at ? "left " : ""}for ${GA_N[open]} driver${open > 1 ? "s" : ""}` : "left, and your garage is full";
  const chosen = got.map(x => `<button style="color:${gaInk(x.s)}" onclick="gaDrop('${x.id}')" aria-label="Take ${esc(x.n)} out, $${x.p} back">${esc(grLast(x.n))} $${x.p}</button>`).join("");
  return [ev ? "Rolex 24 garage" : "Build your garage", gaTop(152, `<div class="gaMoney"><b>$${left}</b><span>${say}</span></div>`)
    + (chosen ? `<div class="gaGot">${chosen}</div><p class="gaSmall">Tap a name to take that driver out</p>` : `<p class="gaP">${ev ? "Seven drivers, one from each car. The more of their class they beat at the end, the more they score for you." : `Any driver, any series. They score for you wherever they race, and the closer to the front, the more. At most two from one series.`}</p>`) + (ev ? rxNote(s) : "")
    + (open ? gaPills(got.length ? "Fits" : "All") + (ev ? "" : `<p class="gaSmall">Races counted: ${gaSpan(0)}, your first matchup</p>`) + gaList(got, left, x => ev ? x.sub : `${GR_SERIES[x.s]}, ${n(x.id) || "no"} race${n(x.id) === 1 ? "" : "s"}`, got.length > 0) + (d ? gaBar(gaBtn(`Add ${grLast(d.n)} for $${d.p}`, "gaAdd()")) : "")
      : ev ? `<p class="gaP">These seven race for you. ${ga.data.lock ? "You can change them until the race starts." : ""}</p>` + gaBtn("Save these seven", "gaStart()")
      : `<p class="gaP">These seven race for you all season. You can swap a driver six times.</p><p class="gaP">${racing === 7 ? "All seven race" : `${GA_N[racing][0].toUpperCase() + GA_N[racing].slice(1)} of the seven ${racing === 1 ? "races" : "race"}`} in your first matchup, ${gaSpan(0)}.</p>` + gaBtn("Start with these seven", "gaStart()"))];
}
function gaAdd() {
  const s = gaState(), d = gaD(ga.sel), got = gaGot(s); if (!d || grWhyNot(d, got, GR.money - grSpent(got), ga.data.cheapest)) return;
  s.got.push([d.id, d.p]); if (!gaSave(s)) return; ga.sel = null; ga.q = ""; ga.more = 40; gaRender(); if (s.got.length === GR.size) scrollTo(0, 0);
}
function gaDrop(id) { const s = gaState(); if (s.full) return; s.got = s.got.filter(x => x[0] !== id); if (gaSave(s)) { ga.sel = null; gaRender(); } }
function gaStart() { if (ga.ev) return rxSave(); const s = gaState(); if (s.got.length !== GR.size) return; s.full = 1; if (gaSave(s)) gaGo(ga.lid ? "friends" : "home"); }

function gaHome(s) {
  const m = s.m, races = gaRaces(m), got = gaGot(s), st = s.starts[m], head = `Matchup ${m + 1} of ${ga.data.matchups.length}`; if (s.shown[m]) return gaDone(s);
  if (!st) {
    const n = got.filter(d => gaMine(d.id, m).length).length; gaArt(gaTracks(races));
    return ["Your garage", gaTop(262, `<h3>${head}</h3><p>${gaSpan(m)}. ${n === 7 ? "All seven of your drivers race." : `${GA_N[n][0].toUpperCase() + GA_N[n].slice(1)} of your seven drivers ${n === 1 ? "races" : "race"}.`}</p>`) + (n ? gaBtn(`Pick your starters`, "gaOpenPick()") : "")
      + `<div class="gaList">${got.map(d => { const L = gaMine(d.id, m); return gaRow(d.n, L.length ? L.map(gaWhere).join(" and ") : "No race", "$" + d.p, { s: d.s }); }).join("")}</div>` + gaFoot(s)];
  }
  const L = grScores(st, races); gaArt(gaTracks(L.map(x => x.race)));
  return ["Your garage", gaTop(262, `<h3>${L.length === 1 ? "Your starter is" : `Your ${GA_N[L.length]} starters are`} set</h3><p>${head}, ${gaSpan(m)}. This is a replay, so the results are ready when you are.</p>`) + gaBtn("Run the races", "gaRun()")
    + `<div class="gaList">${L.map(x => gaRow(gaD(x.id).n, `${gaWhere(x.race)}, ${gaDay(x.race.d)}`, "–", { s: x.race.s })).join("")}</div>` + gaLink("Change starters", "gaOpenPick()") + gaFoot(s)];
}
const gaFoot = (s, label = "Swap a driver") => `<div class="gaList gaEnd">${gaRow(label, `${GR.swaps - s.swaps} of ${GR.swaps} swaps left`, LIT_CHEV, { tap: "gaGo('swap')", off: s.swaps >= GR.swaps })}${gaRow("Play friends", s.on ? (ga.leagues || []).map(l => l.name).join(", ") || "Start a league or join one" : "Head to head, on the same races", LIT_CHEV, { tap: "gaGo('friends')" })}</div>` + gaBeta();
const gaBeta = () => gaLink("The Rolex 24 garage", "gaMode(true)") + `<p class="gaSmall">Beta: real 2026 results, draft prices, ${gaState().on ? "kept in your account" : "only on this phone"}.</p>` + gaLink("Start over", "gaAgain()");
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
    return `<div class="gaPick${r ? " on" : ""}"><span>${esc(d.n)}<small>${esc(r ? gaDay(r.d) : L.length ? "Resting" : "No race")}</small></span>${races}</div>`; }).join("");
  gaArt(on.map((q, i) => [q, Array.from({ length: 24 }, (_, k) => [40 + 300 * (i + k / 24) / on.length, 60 + 50 * (i % 2), 1]), ""]), { from: 120, to: 420, reach: isDark() ? 210 : 420, glow: false });
  return ["Pick four starters", `<p class="gaP">${gaSpan(s.m)}. Tap the race you want each driver to count.</p><div class="gaPicks">${rows}</div>` + gaBar(gaBtn(n ? `Save ${GA_N[n]} starter${n > 1 ? "s" : ""}` : "Save starters", "gaSavePick()", !n), n === GR.starts ? "All four places filled" : `${GA_N[GR.starts - n]} of four places open`.replace(/^./, c => c.toUpperCase()))];
}
function gaTap(id, rid) {
  if (ga.pick[id] === rid) delete ga.pick[id]; else if (!ga.pick[id] && Object.keys(ga.pick).length >= GR.starts) { toast("You have four starters. Tap one again to rest that driver."); return; } else ga.pick[id] = rid;
  gaRender();
}
async function gaSavePick() {
  const s = gaState(); if (s.shown[s.m] || !grStartsOk(ga.pick, gaGot(s), gaRaces(s.m))) return;
  if (s.on) { if (await gaSend("garage_starters", { p_matchup: s.m, p_starts: ga.pick })) gaGo("home"); return; }
  s.starts[s.m] = { ...ga.pick }; if (gaSave(s)) gaGo("home");
}
async function gaRun() {
  const s = gaState(); if (!s.starts[s.m]) return;
  if (s.on) { if (await gaSend("garage_starters", { p_matchup: s.m, p_starts: s.starts[s.m], p_run: true })) gaGo("home"); return; }
  s.shown[s.m] = 1; if (gaSave(s)) gaGo("home");
}

function gaDone(s) {
  const m = s.m, L = grScores(s.starts[m], gaRaces(m)), me = gaSum(L), avg = gaAvg(m), by = ga.data.matchups[m].avg, days = Object.keys(by), top = L.slice().sort((a, b) => b.pts - a.pts)[0], max = Math.max(me, avg, 1), step = 319 / days.length;
  const run = f => days.reduce((a, d) => [...a, a[a.length - 1] + f(d)], [0]), Y = v => 254 - v / max * 78, curve = c => c.map((v, i) => i ? `C${28 + (i - .5) * step},${Y(c[i - 1])} ${28 + (i - .5) * step},${Y(v)} ${28 + i * step},${Y(v)}` : `M28,${Y(v)}`).join(" ");
  const a = curve(run(d => gaSum(L.filter(x => x.race.d === d)))), b = curve(run(d => by[d]));
  gaArt([["motogp", litPoints({ d: a }), `<path d="${b}" fill="none" stroke="var(--ink)" stroke-opacity=".45" stroke-width="2.4" stroke-linecap="round"/><path d="${a}" fill="none" stroke="${gaStroke("motogp")}" stroke-width="5" stroke-linecap="round"/>`]], { from: 280, to: 460, reach: isDark() ? 170 : 260 });
  const all = Object.keys(s.shown).map(k => [gaSum(grScores(s.starts[k], gaRaces(+k))), gaAvg(+k)]), won = all.filter(([x, y]) => x > y).length, total = all.reduce((t, x) => t + x[0], 0);
  return [me > avg ? "You won" : me < avg ? "You lost" : "A draw", gaTop(82, `<div class="gaScore"><b>${me}</b><span>to ${avg} for the average garage</span></div><div class="gaChart"></div>`)
    + `<p class="gaP">${esc(grLast(gaD(top.id).n))} ${top.pos === 1 ? "won" : "came " + gaNth(top.pos)} at ${esc(gaWhere(top.race))}, your best score of the two weeks.</p>`
    + `<div class="gaList">${L.map(x => gaRow(gaD(x.id).n, `${gaWhere(x.race)}, ${x.pos === 1 ? "won" : `${gaNth(x.pos)} of ${x.race.cars}`}`, x.pts, { s: x.race.s })).join("")}</div>`
    + `<div class="gaList gaEnd">${gaRow("Your season", `${won} of ${all.length} matchup${all.length > 1 ? "s" : ""} won`, total + " points")}</div>`
    + (m === ga.data.matchups.length - 1 ? `<p class="gaP">That was the last matchup of the replay.</p>` + gaFoot(s) : gaBtn("Next matchup", "gaNext()") + gaFoot(s, "Swap a driver for the next one"))];
}
function gaNext() { const s = gaState(); if (!s.shown[s.m] || s.m >= ga.data.matchups.length - 1) return; s.m++; if (gaSave(s)) gaGo("home"); }

/* a swap made after a matchup has been run is for the next one */
function gaSwap(s) {
  const got = gaGot(s), m = Math.min(s.m + (s.shown[s.m] ? 1 : 0), ga.data.matchups.length - 1), says = id => { const L = gaMine(id, m); return L.length ? "Races at " + L.map(gaWhere).join(" and ") : "No race in these two weeks"; };
  const o = ga.out && gaD(ga.out), i = ga.sel && gaD(ga.sel), cancel = gaLink("Keep my garage as it is", "gaGo('home')");
  if (!o) { gaArt(gaTracks(gaRaces(m))); return ["Swap a driver", gaTop(262, `<h3>Who goes out?</h3><p>You get back what you paid.</p>`) + `<div class="gaList">${got.map(d => gaRow(d.n, says(d.id), "$" + d.p, { s: d.s, tap: `gaOut('${d.id}')` })).join("")}</div>${cancel}`]; }
  const paid = got.find(x => x.id === o.id).p, rest = got.filter(x => x.id !== o.id), money = GR.money - grSpent(rest), ro = gaMine(o.id, m)[0], ri = i && gaMine(i.id, m)[0];
  const col = (d, what, off) => `<div${off ? ' class="off"' : ""}><small>${what}</small><b>${d ? esc(d.n) : "Pick below"}</b><small>${d ? esc(says(d.id)) : ""}</small></div>`;
  gaArt([ro && gaTrack(ro, "", 40, 76, 110, 110, 2), ri ? gaTrack(ri, ri.s, 222, 72, 122, 118, 4) : gaField((i || o).s)].filter(Boolean), { reach: isDark() ? 170 : 330, glow: !!ri });
  return ["Swap a driver", gaTop(204, `<div class="gaTwo">${col(o, `Out, gives you $${paid}`, 1)}${col(i, i ? `In, costs $${i.p}` : `In, up to $${money}`)}</div>`) + gaPills("Fits") + gaList(rest, money, x => says(x.id), true) + cancel
    + (i ? gaBar(gaBtn(`Swap ${grLast(o.n)} for ${grLast(i.n)}`, "gaDoSwap()"), `Your ${gaNth(s.swaps + 1)} of ${GR.swaps} swaps this season`) : "")];
}
function gaOut(id) { gaGo("swap"); ga.out = id; gaRender(); }
async function gaDoSwap() {
  const s = gaState(), o = ga.out, d = gaD(ga.sel), rest = gaGot(s).filter(x => x.id !== o);
  if (!d || s.swaps >= GR.swaps || rest.length !== GR.size - 1 || grWhyNot(d, rest, GR.money - grSpent(rest), ga.data.cheapest)) return;
  if (s.on) { if (await gaSend("garage_swap", { p_out: o, p_in: d.id })) { gaGo("home"); toast(`${d.n} is in your garage`); } return; }
  s.got = s.got.map(x => x[0] === o ? [d.id, d.p] : x); s.swaps++;
  if (s.starts[s.m] && !s.shown[s.m]) { delete s.starts[s.m][o]; if (!Object.keys(s.starts[s.m]).length) delete s.starts[s.m]; }
  if (gaSave(s)) { gaGo("home"); toast(`${d.n} is in your garage`); }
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
function gaTake(v) { const s = gaState(), uid = gaUid(); return gaSave(v ? grFrom(v, uid, s, ga.data.matchups.length - 1) : { ...s, on: undefined }); }
/* a change: the server first, then this phone. Refused or unsure: read what the server has */
async function gaSend(name, args) {
  if (ga.busy) return false; if (gaUid() !== gaState().on) { toast("Sign in with the account this garage is kept in."); return false; }
  const v = await gaCall(name, args); if (v) return gaTake(v); await gaSync(); return false;
}
async function gaSync() { if (ga.ev || gaUid() !== gaState().on) return; const w = ga.writes, v = await gaCall("garage_view", {}, true); if (v !== undefined && w === ga.writes && !ga.ev) { gaTake(v); if (gaTabOn()) gaRender(); } }
async function gaLeagues() {
  const r = await gaCall("my_leagues", { p_year: new Date().getFullYear() }, true); ga.lerr = r ? "" : "Your leagues need a signal."; if (r) ga.leagues = r.leagues; if (gaTabOn()) gaRender();
}
/* someone joined (js/account.js acctPoll): the member count and an open league */
function gaJoined() { if (!gaTabOn() || !ga.leagues) return; gaLeagues(); if (ga.view === "league") gaPull(); }
async function gaOnline() {
  let v = await gaCall("garage_view"); if (v === undefined) return;
  if (v) { if (!confirm("Your account already has a garage. Use that one on this phone?")) return; }
  else { if (Object.keys(gaState().shown).length && !confirm("The replay starts again at matchup 1. Your seven drivers come along, your scores so far do not.")) return; v = await gaCall("garage_save", { p_drivers: gaState().got.map(x => x[0]) }); if (!v) return; }
  if (gaTake(v)) { ga.synced = true; ga.leagues = null; ga.lid ? gaOpen(ga.lid) : gaRender(); gaLeagues(); }
}
async function gaNewLeague() { const n = prompt("Name your league (3 to 24 characters)"), r = n && await gaCall("create_league", { p_name: n }); if (r) { await gaLeagues(); gaOpen(r.id); } }
async function gaJoin() { const c = prompt("Enter the 8 character league code"), r = c && await gaCall("join_league", { p_code: c.trim() }); if (r) { await gaLeagues(); gaOpen(r.id); } }
function gaFriends(s) {
  gaArt([gaField("motogp"), gaField("wec", 150)], { from: 110, to: 330, glow: false }); const back = gaLink("Back to your garage", "gaGo('home')"), say = (h, p, b) => ["Play friends", `<p class="gaP">${h}</p><p class="gaP">${p}</p>${b}${back}`];
  if (!gaUid()) return say(ga.ev ? "Your seven against your friends' seven, in the same race." : "Meet a friend head to head: your four starters against theirs, on the same races.", "Sign in and choose a name first, so your friend knows who they are up against.", gaBtn("Sign in", "openAccount()"));
  if (!ga.ev && s.on !== gaUid()) return say(ga.ev ? "Your seven against your friends' seven, in the same race." : "Meet a friend head to head: your four starters against theirs, on the same races.", "Your garage moves into your account with these seven drivers, and the replay starts at matchup 1 so everyone runs the same races.", gaBtn("Play online with these seven", "gaOnline()"));
  if (!ga.leagues) { if (!ga.lerr) return ["Play friends", `<p class="gaP">Loading…</p>${back}`]; return ["Play friends", `<p class="gaP">${ga.lerr}</p>${gaBtn("Try again", "ga.lerr='';gaRender();gaLeagues()")}${back}`]; }
  return ["Play friends", (ga.leagues.length ? `<div class="gaList">${ga.leagues.map(l => gaRow(l.name, `${l.members} member${l.members === 1 ? "" : "s"}`, LIT_CHEV, { tap: `gaOpen('${l.id}')` })).join("")}</div>` : `<p class="gaP">Start a league and send your friends the invite. ${ga.ev ? "The highest score wins it." : "Every matchup pairs you with someone in it; with an odd number, one of you meets the average garage."}</p>`)
    + gaBtn("Start a league", "gaNewLeague()") + gaLink("Join with a code", "gaJoin()") + back];
}
/* an invite link was taken (js/leagues.js): straight to that league, or to the step still missing (seven drivers, play online), which then leads there */
function gaInvited(id) { ga.lid = id; ga.podium = false; homeTab("play"); if (ga.ev) { if (ga.data && !gaState().full) return; gaOpen(id); gaLeagues(); return; } const s = gaState(); if (!s.full) return; if (s.on !== gaUid()) return gaGo("friends"); gaOpen(id); gaLeagues(); }
function gaOpen(id) { ga.lid = id; ga.lm = ga.ev ? "rx" : gaState().m; ga.who = null; gaGo("league"); gaPull(); }
function gaMatch(m) { ga.lm = m; gaRender(); gaPull(); }
async function gaPull() {
  if (ga.ev && !ga.data) return;   // js/rolex.js asks again once the field is here
  const id = ga.lid, m = ga.lm, key = id + m, v = await (ga.ev ? gaCall("event_league", { p_league: id, p_event: ga.data.id }, true) : gaCall("garage_league", { p_league: id, p_matchup: m }, true));
  if (v) ga.lv[key] = v; else if (!ga.lv[key]) ga.lv[key] = { err: ga.said === "No signal" ? "This league needs a signal." : ga.said || "That did not load." };
  if (gaTabOn() && ga.view === "league" && ga.lid === id && ga.lm === m) gaRender();
}
/* one side of a head to head: the starts in the order they were run */
const gaSide = (L, show) => L.map(x => {
  const l = litFit(gaT(x.race), 4, 4, 58, 46), glow = isDark() ? ` style="filter:drop-shadow(0 0 5px ${tileColors(x.race.s)[1]})"` : "";
  return `<div><div><svg viewBox="0 0 66 54" aria-hidden="true"${glow}>${gaPath(l, gaStroke(x.race.s), 3)}</svg><b>${show ? x.pts : "–"}</b></div>${esc(grLast(gaD(x.id).n))}<small>${esc(gaWhere(x.race))}${show ? ", " + (x.pos === 1 ? "won" : gaNth(x.pos)) : ""}</small></div>`; }).join("");
function gaLeague(s) {
  const v = ga.lv[ga.lid + ga.lm], m = ga.lm, name = v && v.name || ((ga.leagues || []).find(l => l.id === ga.lid) || {}).name || "League", back = gaLink("All leagues", "gaGo('friends')");
  if (!v || v.err) { gaArt([gaField("motogp")], { from: 110, to: 330, glow: false }); return [name, `<p class="gaP">${esc(v ? v.err : "Loading…")}</p>${v ? gaBtn("Try again", "delete ga.lv[ga.lid+ga.lm];gaRender();gaPull()") : ""}${back}`]; }
  const ran = !!s.shown[m], o = v.opp, who = o ? esc(o.name) : "The average garage", races = gaRaces(m), mine = s.starts[m] ? grScores(s.starts[m], races) : [], his = o && o.starts ? grScores(o.starts, races) : [];
  const a = ran ? gaSum(mine) : null, b = !ran ? null : o ? (o.starts ? gaSum(his) : null) : gaAvg(m), n = b === null ? "–" : b;
  const say = !ran ? (o ? `${o.run ? `${who} has run these races.` : "Neither of you has run these races yet."} You see each other's starters once you both have.` : "There is nobody to pair you with in this matchup, so you meet the average garage.")
    : b === null ? `Waiting for ${who} to run these races.` : a > b ? `You won by ${a - b}.` : a < b ? `${who} won by ${b - a}.` : "A draw.";
  const on = [...mine, ...his].map(x => x.race.s), cols = [...new Set(on)]; gaArt(cols.length ? cols.map((q, i) => gaField(q, 60 + 300 * i / cols.length)) : [gaField("motogp")], { from: 200, to: 560, reach: isDark() ? 200 : 420, glow: false });
  const rows = v.table.map((r, i) => `<div class="gaRow${r.is_me ? " me" : ""}"><i>${i + 1}</i><span>${r.is_me ? "You" : esc(r.name)}<small>${r.has ? `${r.points.toLocaleString("en-US")} points` : "No garage yet"}</small></span><em>${r.won} won, ${r.lost} lost${r.drawn ? `, ${r.drawn} drawn` : ""}</em></div>`).join("");
  return [name, (s.m ? `<div class="gaPills" role="group" aria-label="Matchup">${Array.from({ length: s.m + 1 }, (_, k) => `<button aria-pressed="${k === m}" onclick="gaMatch(${k})">Matchup ${k + 1}</button>`).join("")}</div>` : `<p class="gaP">Matchup 1, ${gaSpan(0)}</p>`)
    + `<div class="gaVs"><div><b>${a === null ? "–" : a}</b><span>You</span></div><div><b>${n}</b><span>${who}</span></div></div><p class="gaP">${say}</p>`
    + (mine.length ? `<div class="gaSides"><div>${gaSide(mine, ran)}</div><div>${gaSide(his, true)}</div></div>` : "")
    + (!ran && m === s.m ? gaBtn(mine.length ? "To your garage to run them" : "Pick your starters", mine.length ? "gaGo('home')" : "gaOpenPick()") : "")
    + `<div class="gaList gaEnd">${rows}</div><p class="gaSmall">Counts the matchups you have run yourself.</p>` + gaBtn("Invite a friend", "lgInvite(ga.lv[ga.lid+ga.lm])") + `<p class="gaSmall">Join code: ${esc(v.code)}</p>` + back];
}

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
function gaNav() { ga.podium = false; homeTab("play"); }
function gaToggle() { ga.podium = false; const on = !gaOn(); try { on ? localStorage.setItem(K.garageBeta, "1") : localStorage.removeItem(K.garageBeta); } catch (e) {} gaTab(); renderPlay(); toast(on ? "The Podium tab is now Garage." : "The Podium tab is back."); }
gaTab();
