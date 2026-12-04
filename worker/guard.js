/* Who /api/* answers (Dec 4 2026): only the YouTube channels and track locations the app itself uses, so a stranger cannot spend our daily YouTube
   quota or weather allowance on their own channels and places. The lists are read from the deployed site's own files, so a new series, stream or
   track is allowed as soon as it ships; nothing to maintain here. If the files cannot be read, requests are let through (never break the app). */
const CHANNEL_FILES = ["/data/series.js", "/data/tracks.js", "/js/watchscreen.js"];
const NEAR = 0.02;   // degrees (~2 km): the app asks for the middle of the track
let memo = null;

export function parseAllow(texts, tracksText) {
  const channels = new Set(texts.join("\n").match(/UC[\w-]{22}/g) || []), points = [], zones = new Set();
  for (const m of tracksText.matchAll(/"geo":\s*\{\s*"n":(-?[\d.]+),\s*"s":(-?[\d.]+),\s*"w":(-?[\d.]+),\s*"e":(-?[\d.]+)/g)) points.push([(+m[1] + +m[2]) / 2, (+m[3] + +m[4]) / 2]);
  for (const m of tracksText.matchAll(/"tz":\s*"([^"]+)"/g)) zones.add(m[1]);
  return { channels, points, zones };
}

async function allowList(env, origin) {
  if (memo) return memo;
  const texts = await Promise.all(CHANNEL_FILES.map(async (f) => { const r = await env.ASSETS.fetch(new Request(origin + f)); if (!r.ok) throw new Error(f); return r.text(); }));
  const a = parseAllow(texts, texts[1]);
  if (!a.channels.size || !a.points.length) throw new Error("empty allow list");
  return (memo = a);
}

const no = () => new Response(JSON.stringify({ error: "not one of ours" }), { status: 403, headers: { "content-type": "application/json", "access-control-allow-origin": "*", "cache-control": "no-store" } });

/* null = let it through, otherwise the refusal */
export async function refuse(request, env) {
  const u = new URL(request.url), p = u.pathname, yt = p === "/api/ytlive" || p === "/api/ytsched" || p === "/api/recap";
  if (!yt && p !== "/api/weather") return null;
  let a; try { a = await allowList(env, u.origin); } catch (e) { console.log("guard off:", String(e).slice(0, 100)); return null; }
  if (yt) return a.channels.has(u.searchParams.get("ch") || "") ? null : no();
  const lat = +u.searchParams.get("lat"), lon = +u.searchParams.get("lon"), tz = u.searchParams.get("tz") || "auto";
  const near = a.points.some(([y, x]) => Math.abs(y - lat) <= NEAR && Math.abs(x - lon) <= NEAR);
  return near && (tz === "auto" || a.zones.has(tz)) ? null : no();
}
