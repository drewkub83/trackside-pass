/* Trackside Pass service worker: makes the app work with no signal.
   - First visit: downloads the app and every track's info first (small), then each track's map one at a time
     (about 15 MB in all for the 93 tracks, so the first visit is best done on Wi-Fi). A dropped signal only skips the maps it missed; the app tops them up on later launches.
   - After that: opens instantly from the phone, then quietly refreshes files in the background
     when there is a connection, so edits show up on the next launch.
   Bump VERSION to force a clean re-download of everything. */
const VERSION = "v285";
const CACHE = "paddock-" + VERSION;
const FONT_CACHE = "paddock-fonts";
const TRACKS = ["daytona","sebring","laguna-seca","watkins-glen","road-america","vir","indianapolis","road-atlanta","mid-ohio","long-beach","detroit","canadian-tire-motorsport-park","phoenix","barber","st-petersburg","arlington","cota","sonoma","indianapolis-oval","spa-francorchamps","paul-ricard","nurburgring","barcelona-catalunya","portimao","brands-hatch","imola","misano","magny-cours","zandvoort","hungaroring","interlagos","lusail","mexico-city","yas-marina","las-vegas","miami","montreal","lime-rock","bahrain","jeddah","suzuka","silverstone","shanghai","red-bull-ring","monza","istanbul","melbourne","monaco","marina-bay","baku","madrid","milwaukee-mile","wwt-raceway","portland","fuji","le-mans","markham","daytona-oval","atlanta","las-vegas-motor-speedway","darlington","bristol","martinsville","talladega","texas-motor-speedway","kansas","dover","charlotte","nashville-superspeedway","pocono","michigan","chicagoland","iowa","richmond","new-hampshire","homestead-miami","north-wilkesboro","watkins-glen-nascar","sonoma-nascar","cota-nascar","buriram","sepang","valencia","goiania","mugello","motegi","mandalika","aragon","jerez","assen","sachsenring","brno","le-mans-bugatti","naval-base-coronado","adelaide","buenos-aires","bathurst","nurburgring-nordschleife","phillip-island","sydney-motorsport-park","queensland-raceway","the-bend","hidden-valley","adelaide-parklands","beijing-street-circuit"];
const SHELL = [
  "./", "index.html", "css/styles.css", "js/native.js", "js/hometile.js", "js/wide.js", "js/flags.js", "js/recaps.js", "js/maplight.js", "js/app.js", "js/account.js", "js/usage.js", "js/trial.js", "js/avatar.js", "js/leagues.js", "js/rolex.js", "js/garage.js", "js/social.js", "js/photo.js", "js/spotphotos.js", "js/passport.js", "js/cards.js", "js/racelog.js", "js/walk.js", "js/watchscreen.js", "js/onboard.js", "data/series.js", "data/champs.js", "data/watch.js", "data/results.js", "data/news.js", "data/standings.js", "data/entries.js", "manifest.webmanifest",
  "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-192.png", "icons/icon-maskable-512.png", "icons/apple-touch-icon.png", "icons/favicon.svg", "icons/favicon-32.png", "icons/pin.svg",
  ...TRACKS.map(t => "data/" + t + ".js")
];
const MAPS = TRACKS.map(t => "data/maps/" + t + ".js");   /* base map + walking grid + elevation, fetched when a track is opened */

/* Saves any track maps not on the phone yet, three at a time. Returns true once every map is saved. */
async function saveMaps(cache) {
  const todo = [];
  for (const u of MAPS) if (!(await cache.match(u))) todo.push(u);
  let i = 0;
  await Promise.all([0, 1, 2].map(async () => {
    while (i < todo.length) {
      const u = todo[i++];
      try { const r = await fetch(new Request(u, { cache: "no-cache" })); if (r.ok) await cache.put(u, r);   /* same: an unchanged map is a 304, so a new app version does not re-download the maps */ } catch (_) { /* offline: try again next launch */ }
    }
  }));
  for (const u of MAPS) if (!(await cache.match(u))) return false;
  return true;
}
async function tellClients(type) { (await self.clients.matchAll({ includeUncontrolled: true })).forEach(c => c.postMessage({ type })); }

/* Must match the <link> in index.html exactly. Saved up front so the fonts also work offline. */
const FONT_CSS = "https://fonts.googleapis.com/css2?family=Outfit:wght@200;300;400;500;600&family=Barlow+Condensed:wght@600;700;800&family=Barlow:wght@400;500;600&display=swap";

async function saveFonts() {
  try {
    const fc = await caches.open(FONT_CACHE);
    const css = await fetch(FONT_CSS);
    if (!css.ok) return;
    await fc.put(FONT_CSS, css.clone());
    const urls = [...(await css.text()).matchAll(/url\((https:[^)]+)\)/g)].map(m => m[1]);
    await Promise.all(urls.map(async u => { const r = await fetch(u); if (r.ok) await fc.put(u, r); }));
  } catch (_) { /* fonts are nice-to-have; the app falls back to system fonts */ }
}

self.addEventListener("install", e => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(SHELL.map(u => new Request(u, { cache: "no-cache" })));   /* no-cache = ask the server "has it changed?": an unchanged file costs a tiny 304 reply, not a download (a data-only deploy used to re-download the whole app on every phone) */
    await saveFonts();
    self.skipWaiting();
    if (await saveMaps(cache)) await tellClients("offline-ready");
  })());
});

/* The page asks for this on launch (when online), so a first visit that lost signal still ends up fully saved. */
self.addEventListener("message", e => {
  if (!e.data || e.data.type !== "topup") return;
  e.waitUntil((async () => { if (await saveMaps(await caches.open(CACHE))) await tellClients("offline-ready"); })());
});

self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    for (const k of await caches.keys()) if (k.startsWith("paddock-") && k !== CACHE && k !== FONT_CACHE) {
      /* a map (or stamp picture) the new version could not fetch before the signal went stays from the old one: a deploy must never take a saved map off the phone. It is refreshed the next time it is opened with signal */
      const old = await caches.open(k);
      for (const r of await old.keys()) if (!new URL(r.url).search && !(await cache.match(r))) await cache.put(r, await old.match(r));
      await caches.delete(k);
    }
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const isFont = url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com";
  if (url.origin !== location.origin && !isFont) return;
  if (url.origin === location.origin && (url.pathname.startsWith("/.netlify/") || url.pathname.startsWith("/api/"))) return;   /* live results: always straight from the network */
  if (url.origin === location.origin && url.pathname.startsWith("/downloads/")) return;   /* the Android installer: a plain download, never cached by the app */
  /* results are posted minutes after a race ends, so try the network first (cached copy only when offline) */
  if (url.origin === location.origin && /\/data\/(results|entries)\.js$/.test(url.pathname)) {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE), saved = await cache.match(req, { ignoreSearch: true });
      const net = fetch(req).then(res => { if (res && res.ok) { cache.put(url.origin + url.pathname, res.clone()); return res; }   /* saved without the "?t=" of a live check: otherwise the older copy is the one found with no signal */ return null; }).catch(() => null);
      e.waitUntil(net);
      /* the app cannot start without these files, and a weak signal can hang for a minute: after 4 s the saved copy is used (the new one is still saved when it comes) */
      const res = await (saved ? Promise.race([net, new Promise(r => setTimeout(r, 4000, null))]) : net);
      return res || saved || new Response("Offline", { status: 503 });
    })());
    return;
  }
  e.respondWith((async () => {
    const cache = await caches.open(isFont ? FONT_CACHE : CACHE);
    const hit = await cache.match(req, { ignoreSearch: !isFont, ignoreVary: true });
    const refresh = fetch(req).then(res => {
      if (res && (res.ok || res.type === "opaque")) cache.put(isFont ? req : url.origin + url.pathname, res.clone());
      return res;
    }).catch(() => null);
    if (hit) { e.waitUntil(refresh); return hit; }
    const res = await refresh;
    if (res) return res;
    if (req.mode === "navigate") { const home = await cache.match("index.html"); if (home) return home; }
    return new Response("Offline", { status: 503, statusText: "Offline" });
  })());
});
