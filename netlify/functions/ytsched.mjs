/* The streams a channel has SET UP: live now, or scheduled. The Watch screen lists a free YouTube session only when there is a real video for it.
   GET /api/ytsched?ch=UC…  ->  { videos: [{ id, title, start, live, embeddable }] }
   Reads the channel's newest uploads (playlistItems, 1 quota unit per 50, 2 pages: scheduled streams are listed there) and asks videos.list (1 unit per 50)
   which of them are live or upcoming. Needs the YT_API_KEY secret. worker/index.js caches the answer for 15 minutes. */
import { ytFetch } from "../../worker/ytfetch.mjs";
export default async (req, env) => {
  const ch = new URL(req.url).searchParams.get("ch") || "";
  const head = { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*", "cache-control": "public, max-age=600" };
  const json = (o, status) => new Response(JSON.stringify(o), { status, headers: status === 200 ? head : { ...head, "cache-control": "no-store" } });
  if (!/^UC[\w-]{22}$/.test(ch)) return json({ error: "bad request" }, 400);
  const key = (env && env.YT_API_KEY) || (typeof process !== "undefined" && process.env && process.env.YT_API_KEY) || "";
  if (!key) return json({ videos: [], why: "no api key" }, 502);
  const api = "https://www.googleapis.com/youtube/v3/";
  try {
    const ids = []; let token = "";
    for (let page = 0; page < 2; page++) {
      const r = await ytFetch(`${api}playlistItems?part=contentDetails&maxResults=50&playlistId=UU${ch.slice(2)}${token ? "&pageToken=" + token : ""}&key=${key}`);
      if (!r.ok) { if (!page) return json({ videos: [], why: "youtube api answered " + r.status }, 502); break; }
      const j = await r.json(); (j.items || []).forEach((i) => ids.push(i.contentDetails.videoId)); token = j.nextPageToken || ""; if (!token) break;
    }
    const videos = [];
    for (let i = 0; i < ids.length; i += 50) {
      const r = await ytFetch(`${api}videos?part=snippet,liveStreamingDetails,status&id=${ids.slice(i, i + 50).join(",")}&key=${key}`);
      if (!r.ok) return json({ videos: [], why: "youtube api answered " + r.status }, 502);
      ((await r.json()).items || []).forEach((v) => {
        const state = v.snippet && v.snippet.liveBroadcastContent, d = v.liveStreamingDetails || {};
        /* an "upcoming" video with no time, or one that should have started hours ago and never did, is a leftover */
        const stale = state === "upcoming" && !(Date.parse(d.scheduledStartTime || "") > Date.now() - 6 * 36e5);
        if ((state === "live" || state === "upcoming") && !stale && v.status && v.status.privacyStatus === "public")
          videos.push({ id: v.id, title: v.snippet.title, start: d.actualStartTime || d.scheduledStartTime || null, live: state === "live", embeddable: v.status.embeddable !== false });
      });
    }
    return json({ videos }, 200);
  } catch (e) { return json({ videos: [], why: "could not reach YouTube" }, 502); }
};
