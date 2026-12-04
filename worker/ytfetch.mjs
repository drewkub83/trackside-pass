/* A YouTube Data API call whose good answer is kept for 5 minutes per Cloudflare data centre, keyed without the API key. However a caller varies
   our own URL (another date, a junk parameter), the same YouTube question is only paid for once. */
export async function ytFetch(url) {
  const cache = typeof caches !== "undefined" && caches.default ? caches.default : null;
  if (!cache) return fetch(url);
  const u = new URL(url); u.searchParams.delete("key");
  const key = new Request("https://tracksidepass.com/__yt" + u.pathname + u.search);
  const hit = await cache.match(key);
  if (hit) return hit;
  const r = await fetch(url);
  if (!r.ok) return r;
  const body = await r.text(), head = { "content-type": "application/json", "cache-control": "public, max-age=300" };
  await cache.put(key, new Response(body, { headers: head }));
  return new Response(body, { headers: head });
}
