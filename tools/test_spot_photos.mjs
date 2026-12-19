#!/usr/bin/env node
/* Tests for photos pinned to viewing spots (js/spotphotos.js; plan docs/superpowers/plans/2026-12-19-spot-photos.md).
   Loads js/spotphotos.js in a sandbox with a stand-in localStorage and photo store; no browser.
   Run: node tools/test_spot_photos.mjs   (exit 0 = all passed) */
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = fs.readFileSync(path.join(root, "js/spotphotos.js"), "utf8");
const photoSrc = fs.readFileSync(path.join(root, "js/photo.js"), "utf8");
const sunPosSrc = photoSrc.slice(photoSrc.indexOf("function sunPos("), photoSrc.indexOf("const photoGeo"));

function sandbox() {
  const store = new Map(), photos = new Map();
  const ctx = {
    K: new Proxy({}, { get: (_, k) => "paddock:" + String(k) }),
    localStorage: { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
    LSget: (k, d) => (store.has(k) ? store.get(k) : d), LSset: (k, v) => store.set(k, String(v)),
    rlPutPhoto: async (k, b) => { photos.set(k, b); }, rlGetPhoto: async k => photos.get(k) || null, rlDelPhoto: async k => { photos.delete(k); },
    rlShrink: async f => f, toast: () => {}, console, Intl, Date, Math, JSON, ArrayBuffer, DataView, Uint8Array, TextDecoder,
    document: { getElementById: () => null, querySelectorAll: () => [] }, window: {}, URL: { createObjectURL: () => "blob:x", revokeObjectURL() {} },
    esc: s => String(s),
  };
  vm.createContext(ctx);
  vm.runInContext(sunPosSrc, ctx);
  vm.runInContext(src, ctx, { filename: "spotphotos.js" });
  return { ctx, store, photos };
}

/* a minimal JPEG: SOI, APP1 Exif with IFD0 -> ExifIFD (DateTimeOriginal, optional OffsetTimeOriginal), EOI */
function jpeg(dt, { big = false, offset = null } = {}) {
  const ascii = s => [...Buffer.from(s + "\0", "latin1")];
  const tags = [[0x9003, ascii(dt)]]; if (offset) tags.push([0x9011, ascii(offset)]);
  const u16 = v => big ? [v >> 8 & 255, v & 255] : [v & 255, v >> 8 & 255];
  const u32 = v => big ? [v >>> 24 & 255, v >> 16 & 255, v >> 8 & 255, v & 255] : [v & 255, v >> 8 & 255, v >> 16 & 255, v >>> 24 & 255];
  const ifd0 = 8, exifIfd = ifd0 + 2 + 12 + 4, dataStart = exifIfd + 2 + tags.length * 12 + 4;
  const t = [...(big ? [0x4d, 0x4d] : [0x49, 0x49]), ...u16(42), ...u32(ifd0)];
  t.push(...u16(1), ...u16(0x8769), ...u16(4), ...u32(1), ...u32(exifIfd), ...u32(0));
  t.push(...u16(tags.length)); let off = dataStart; const data = [];
  for (const [tag, bytes] of tags) { t.push(...u16(tag), ...u16(2), ...u32(bytes.length), ...u32(off)); data.push(...bytes); off += bytes.length; }
  t.push(...u32(0), ...data);
  const app1 = [...Buffer.from("Exif\0\0", "latin1"), ...t];
  return new Uint8Array([0xff, 0xd8, 0xff, 0xe1, (app1.length + 2) >> 8, (app1.length + 2) & 255, ...app1, 0xff, 0xd9]).buffer;
}
const fileOf = buf => ({ arrayBuffer: async () => buf, type: "image/jpeg", size: buf.byteLength });

let failed = 0;
async function test(name, fn) { try { await fn(); console.log("ok   " + name); } catch (e) { failed++; console.log("FAIL " + name + "\n     " + (e && e.message)); } }
function eq(a, b, what) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); }
const OCT3 = Date.parse("2026-10-03T23:02:00Z");

/* ---- Task 1 ---- */
await test("capture time read in the track's time zone", () => { const { ctx } = sandbox(); eq(ctx.spExifTime(jpeg("2026:10:03 19:02:00"), "America/New_York"), OCT3, "ms"); });
await test("big-endian EXIF reads the same", () => { const { ctx } = sandbox(); eq(ctx.spExifTime(jpeg("2026:10:03 19:02:00", { big: true }), "America/New_York"), OCT3, "ms"); });
await test("an offset tag wins over the track's zone", () => { const { ctx } = sandbox(); eq(ctx.spExifTime(jpeg("2026:10:03 19:02:00", { offset: "-04:00" }), "Europe/London"), OCT3, "ms"); });
await test("no EXIF, empty or broken file gives null", () => {
  const { ctx } = sandbox();
  eq(ctx.spExifTime(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]).buffer, "UTC"), null, "png");
  eq(ctx.spExifTime(new ArrayBuffer(0), "UTC"), null, "empty");
  eq(ctx.spExifTime(jpeg("2026:10:03 19:02:00").slice(0, 30), "UTC"), null, "truncated");
});
await test("light labels at Road Atlanta", () => {
  const { ctx } = sandbox();
  eq(ctx.spLight(OCT3, 34.15, -83.81), "Evening gold", "19:02");
  eq(ctx.spLight(Date.parse("2026-10-01T16:00:00Z"), 34.15, -83.81), "Daylight", "noon");
  eq(ctx.spLight(Date.parse("2026-10-04T01:30:00Z"), 34.15, -83.81), "After dark", "21:30");
});
await test("12 photos per spot, the 13th refused; removing all clears the spot", async () => {
  const { ctx, photos } = sandbox(); ctx.cur = { id: "road-atlanta", tz: "America/New_York" };
  const ids = [];
  for (let i = 0; i < 12; i++) { const r = await ctx.spAdd("road-atlanta", "t67", fileOf(jpeg("2026:10:03 19:02:00"))); ids.push(r.id); }
  eq(await ctx.spAdd("road-atlanta", "t67", fileOf(jpeg("2026:10:03 19:02:00"))), null, "13th");
  eq(ctx.spList("road-atlanta", "t67").length, 12, "count");
  eq(ctx.spList("road-atlanta", "t67")[0].taken, OCT3, "taken stored");
  for (const id of ids) await ctx.spRemove("road-atlanta", "t67", id);
  eq((ctx.spLoad()["road-atlanta"] || {}).t67, undefined, "entry gone");
  eq([...photos.keys()].filter(k => k.startsWith("spot|")).length, 0, "bytes gone");
});

/* ---- Task 2 ---- */
await test("thumbnails and the map dot follow the list", async () => {
  const { ctx } = sandbox(); ctx.cur = { id: "road-atlanta", tz: "America/New_York" };
  eq(ctx.spHas("road-atlanta", "t67"), false, "none yet");
  eq(await ctx.spThumbsHtml("road-atlanta", "t67"), "", "empty html");
  await ctx.spAdd("road-atlanta", "t67", fileOf(jpeg("2026:10:03 19:02:00")));
  await ctx.spAdd("road-atlanta", "t67", fileOf(new ArrayBuffer(4)));
  eq(ctx.spHas("road-atlanta", "t67"), true, "has");
  eq(((await ctx.spThumbsHtml("road-atlanta", "t67")).match(/<img/g) || []).length, 2, "two imgs");
  eq(ctx.spList("road-atlanta", "t67")[0].taken, null, "no-EXIF photo kept, newest first, time unknown");
});

/* ---- Task 3 ---- */
await test("weekend filter uses track-time days, inclusive, and skips unknown times", () => {
  const { ctx, store } = sandbox();
  const ms = s => Date.parse(s);
  store.set("paddock:spotPhotos", JSON.stringify({ "road-atlanta": {
    a: [{ id: "1", taken: ms("2026-09-30T03:30:00Z"), added: 1 }],          /* Sep 29 23:30 ET: before */
    b: [{ id: "2", taken: ms("2026-10-04T03:50:00Z"), added: 2 },           /* Oct 3 23:50 ET: in */
        { id: "3", taken: null, added: 3 }],
    c: [{ id: "4", taken: ms("2026-10-04T16:00:00Z"), added: 4 }] } }));    /* Oct 4: after */
  eq(ctx.spWeekend("road-atlanta", "2026-09-30", "2026-10-03", "America/New_York").map(x => x.id), ["2"], "ids");
});

if (failed) { console.log(failed + " failed"); process.exit(1); } else console.log("all passed");
