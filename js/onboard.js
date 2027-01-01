/* First-run walkthrough: a short full-screen tour for a new install (Welcome, what the app does, series you follow, the
   at-the-track switches, an optional account). It appears once, only on a fresh install (index.html records `window.__fresh`
   before anything is saved), and can be replayed from Settings > About. Each step wears
   a track's colours, by day and night (approved by the owner, Dec 23 2026), and the choices it offers are the real
   settings (toggleFollow, toggleAuto, toggleAlerts, the lock screen card, openAccount): nothing is stored twice. */
let obStep = 0;
let obLive = null, obLiveYes = false;   /* the lock screen card's switch: null where the phone cannot show it by itself, else on or off; obLiveYes: turned on in this tour */
const obIcon = p => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const OB_TICK = `<i class="obTick">${obIcon('<path d="M5 12.5l4.5 4.5L19 7.5"/>')}</i>`;
/* step: the track drawn on it, the series that colours it, and the room its picture takes (of 375 wide) */
const OB_ART = { welcome: ["daytona", "imsa", 330], series: ["", "f1", 0], features: ["spa-francorchamps", "gtwce", 212], track: ["indianapolis", "indycar", 262], account: ["", "motogp", 296] };
const obGarage = () => typeof garageHere === "function" && garageHere();   /* the garage instead of Podium, once it is there */
const obSteps = () => ["welcome", "series", "features", "track"].concat(typeof SB !== "undefined" && SB && SB.url ? "account" : []);
const obCount = () => CHAMPS.filter(c => !c.optIn && followed(c)).length;
const obSwitch = (id, on, name, text, tap) => `<div class="litRow"><span><b>${name}</b><small>${text}</small></span><button class="sw${on ? " on" : ""}" id="${id}" role="switch" aria-checked="${on}" aria-label="${name}" onclick="${tap}"><i></i></button></div>`;
function obHtml(name) {
  switch (name) {
    case "welcome": return `<h2>Welcome to Trackside Pass</h2><p class="obLead">Maps, session times, weather and walking directions for race weekends. Made to use at the track, even with no signal.</p>`;
    case "series": return `<h2>What do you follow?</h2><p class="obLead">Home shows the next race of each.</p><div class="litBox">${CHAMPS.filter(c => !c.optIn).map(c => { const o = allOrderOf(c)[0];
      return `<button class="litRow" role="switch" aria-checked="${followed(c)}" data-c="${c.id}" onclick="obFollow(this.dataset.c)">${o ? litMini(o.t, c.id) : ""}<span><b>${esc(c.name)}</b><small>${o ? `Next: ${esc(o.t.short)}` : esc(c.full || "")}</small></span>${OB_TICK}</button>`; }).join("")}</div>`;
    case "features": return `<h2>Your day, start to finish</h2><div class="litBox">${[
      ["Get there", "Your gate, parking and seat, with walking directions", '<path d="M12 21s-6.5-5.2-6.5-10.5a6.5 6.5 0 0 1 13 0C18.5 15.8 12 21 12 21z"/><circle cx="12" cy="10.5" r="2.4"/>'],
      ["Know what's on", "Every session, what to watch and the rain coming", '<path d="M5 21V4M5 4h11l-2.2 3.5L16 11H5"/>'],
      obGarage() ? ["Build your garage", "Pick your drivers and play against friends", '<path d="M3 21V9.5L12 4l9 5.5V21M7 21v-8.5h10V21M7 15.5h10M7 18.2h10"/>'] : ["Call the podium", "Pick the top three and play against friends", '<path d="M4 20v-7h5V8h6v8h5v4z"/>'],
      ["Keep the stamp", "One in your Passport for each track you visit", '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 12.3l2.4 2.4 4.6-5"/>']
    ].map(([a, b, p]) => `<div class="litRow">${obIcon(p)}<span><b>${a}</b><small>${b}</small></span></div>`).join("")}</div>`;
    case "track": return `<h2>When you're at the track</h2><p class="obLead">${obLive === null ? "Your location is used only while the app is open." : "Your phone checks where you are. We only learn the name of the track."}</p><div class="litBox">${obSwitch("obAuto", autoOn(), "Open on that track", "Straight to its page for the day", "obAuto()")}${obSwitch("obAlert", alertsOn(), "Tell me what's on track", "A card when a session starts", "obAlert()")}${obLive === null ? "" : obSwitch("obLive", obLive, "Lock screen card", "By itself when you arrive, even with the app closed. Choose Always when your phone asks", "obLiveTap()")}</div>`;
    case "account": return `<h2>Bring your friends</h2><p class="obLead">With an account you can ${obGarage() ? "play your garage against friends" : "play Pick your podium together"}, and your Passport is safe if you change phones. Everything else works without one.</p>`;
  }
  return "";
}
/* the picture: its drawing is 375 wide and scales with the screen (520 at most), smaller on a short phone and left out when the phone lies on its side */
function obArt(v, name) {
  const [tid, sid, room] = OB_ART[name], W = Math.min(innerWidth, 520), k = innerHeight < 480 ? 0 : innerHeight < 700 ? .62 : 1, dark = isDark(), t = TRACKS.find(x => x.id === tid), lines = [];
  let text = "", o = { field: "M40 30L230 60", from: 60, to: 330 };
  if (k && name === "account" && obGarage()) { lines.push({ d: "M3 21V9.5L12 4l9 5.5V21M7 21v-8.5h10V21M7 15.5h10M7 18.2h10", s: 9 * k, ox: 187.5 - 108 * k, oy: 74 * k - 10 }); o = { from: 150, to: 430 }; }   // the tab's garage, large
  else if (k && name === "account") { const y = 74 * k + 10; lines.push({ d: "M14 210H130V152H246V236H361", ox: 0, oy: y - 60 }); o = { from: 170, to: 446 };
    text = [["2", 72, 210], ["1", 188, 152], ["3", 304, 236]].map(([s, x, h]) => `<text x="${x}" y="${h + y - 78}" text-anchor="middle" class="artNum" font-size="${s === "1" ? 64 : 48}">${s}</text>`).join(""); }
  else if (k && t) { const l = litFit(t, tid === "daytona" ? 42 : 70, 66, tid === "daytona" ? 291 : 235, (room - 86) * k); lines.push(l); o = { from: 200, to: Math.max(330, room * k + 150) };
    if (name === "track") { const q = litPoints(l), [x, y] = q[Math.round(q.length * .2)], c = dark ? "#fff" : "#1c6b45"; text = `<circle cx="${x}" cy="${y}" r="30" fill="${c}" opacity=".16"/><circle cx="${x}" cy="${y}" r="12" fill="${dark ? tileColors(sid)[0] : "#fff"}"/><circle cx="${x}" cy="${y}" r="8" fill="${c}"/>`; } }
  litPage(v, null, sid, { lines, text, w: 4.6, ...o });
  return Math.max(8, Math.round((name === "account" ? 74 * k + 222 : room * k) * (k ? W / 375 : 0) - 60 + (name === "welcome" ? 30 * k : 0)));
}
function obRender() {
  const steps = obSteps(), name = steps[obStep], last = obStep === steps.length - 1, v = document.getElementById("obv"); if (!v) return;
  const room = obArt(v, name), body = v.querySelector(".obBody");
  body.className = "obBody" + (name === "welcome" ? " obWelcome" : ""); body.innerHTML = `<div style="height:${room}px"></div>` + obHtml(name); v.scrollTop = 0;
  v.querySelector(".obDots").innerHTML = steps.map((_, i) => `<i class="${i <= obStep ? "on" : ""}"></i>`).join("");
  v.querySelector(".obDots").setAttribute("aria-label", `Step ${obStep + 1} of ${steps.length}`);
  v.querySelector(".obSkip").hidden = last;
  const back = v.querySelector(".obBack"); back.hidden = !obStep; back.textContent = name === "account" ? "Not now" : "Back"; back.onclick = name === "account" ? obClose : () => obGo(-1);
  v.querySelector(".obNext").onclick = name === "account" ? obAccount : () => obGo(1); obNextLabel();
}
function obNextLabel() {
  const steps = obSteps(), name = steps[obStep], n = obCount();
  document.querySelector("#obv .obNext").textContent = name === "welcome" ? "Get started" : name === "series" && n ? `Follow ${n} series` : name === "account" ? "Create an account or sign in" : obStep === steps.length - 1 ? "Done" : "Next";
}
function obOpen() {
  if (document.getElementById("obv")) return;
  obStep = 0; obLive = null; obLiveYes = false;
  const v = document.createElement("div");
  v.id = "obv"; v.setAttribute("role", "dialog"); v.setAttribute("aria-modal", "true"); v.setAttribute("aria-label", "Welcome to Trackside Pass");
  v.innerHTML = `<div class="obTop"><div class="obDots" role="img"></div><button class="obSkip" onclick="obClose()">Skip</button></div><div class="obBody"></div><div class="obBar"><button class="obNext btn primary"></button><button class="obBack"></button></div>`;
  document.body.appendChild(v); document.body.style.overflow = "hidden"; window.addEventListener("resize", obRender);
  obRender(); obLiveRead().then(() => { if (obSteps()[obStep] === "track") obRender(); });
}
/* going on from the switch, on or off, answers the lock screen question: it is not asked again */
function obGo(d) { const n = obSteps().length; if (d > 0 && obSteps()[obStep] === "track" && obLive !== null) LSset(K.liveAuto, "1"); if (d > 0 && obStep === n - 1) { obClose(); return; } obStep = Math.max(0, Math.min(n - 1, obStep + d)); obRender(); }
function obClose() { LSset(K.onboarded, "1"); window.removeEventListener("resize", obRender); const v = document.getElementById("obv"); if (v) v.remove(); document.body.style.overflow = ""; }
/* every tick again: turning the last one off follows them all */
function obFollow(id) { toggleFollow(id); document.querySelectorAll("#obv [data-c]").forEach(b => b.setAttribute("aria-checked", followed(CHAMPS.find(c => c.id === b.dataset.c)))); obNextLabel(); }
function obSet(id, on) { const b = document.getElementById(id); if (b) { b.classList.toggle("on", on); b.setAttribute("aria-checked", on); } }
async function obAuto() { await toggleAuto(); obSet("obAuto", autoOn()); }
async function obAlert() { await toggleAlerts(); obSet("obAlert", alertsOn()); }
/* what the phone allows now ("always", "inuse", "ask" or "off"). "While Using" counts as on only after a yes here: it gives a notification on arrival */
async function obLiveRead() {
  const P = liveSessionPlugin(); let loc = "", on = null;
  try { const sup = P && P.requestAuto && await P.supported(); if (sup && sup.auto) { loc = (await P.autoStatus()).location; on = liveActOn() && (loc === "always" || (loc === "inuse" && obLiveYes)); } } catch (e) {}
  obLive = on; obSet("obLive", !!on); return loc;
}
async function obLiveTap() {
  if (obLive) { obLiveYes = false; toggleLiveAct(); obLive = false; obSet("obLive", false); return; }
  const blocked = () => toast("Location is blocked. Allow it for this app in your phone's settings, then try again.");
  let loc = await obLiveRead(); if (loc === "off") return blocked();
  obLiveYes = true; LSset(K.liveAct, "1"); renderSettingsMore(); await liveAutoAccept(); loc = await obLiveRead();
  /* the phone's own question is open: follow it until it is answered */
  for (let i = 0; i < 60 && loc === "ask" && document.getElementById("obv"); i++) { await new Promise(r => setTimeout(r, 1000)); loc = await obLiveRead(); }
  if (loc === "off") blocked();
}
function obAccount() { obClose(); if (typeof openAccount === "function") openAccount(); }
if (window.__fresh && !LSget(K.onboarded, "")) setTimeout(obOpen, 700);
