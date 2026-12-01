#!/usr/bin/env node
/* Build step (build.sh, after dist/ is copied): ship only the "What to watch" entries the app can still read (Dec 1 2026).
   data/watch.js gets a new entry (often several) per series per weekend and old ones "stay as history", so the file grows all season and every phone
   loads all of it at startup (415 KB raw in Dec 2026). The app only reads entries for weekends that are coming up or on now (the Home storylines look
   forward from tomorrow; the hub reads the weekend in progress: renderStorylines / watchLines in js/app.js). Nothing reads the entries of a weekend that ended.
   This writes dist/data/watch.js without the entries whose weekend STARTED more than KEEP days ago (default 21: the weekend itself, the 14 days the
   Postrace hub lasts, and a week of margin). The REPO's data/watch.js is NOT touched: it keeps every entry as history, the dispatcher routine and the
   tools (due_updates.js) keep reading and appending to the full file.
   Proof before it writes: the slim file is evaluated and must equal the full file filtered by the same rule, entry for entry, in order; any difference fails the build.
   Usage: node tools/slim_watch.js [distDir] [--today YYYY-MM-DD] [--keep-days N] */
const fs = require("fs"), path = require("path"), vm = require("vm");
const args = process.argv.slice(2), opt = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const dist = path.resolve(args.find((a) => !a.startsWith("--") && args[args.indexOf(a) - 1] !== "--today" && args[args.indexOf(a) - 1] !== "--keep-days") || path.join(__dirname, "..", "dist"));
const KEEP = +opt("--keep-days", 21), today = opt("--today", new Date().toISOString().slice(0, 10));
const fail = (m) => { console.error("slim_watch: " + m); process.exit(1); };
const file = path.join(dist, "data", "watch.js"); if (!fs.existsSync(file)) fail("missing " + file);
const src = fs.readFileSync(file, "utf8");
const evalWatch = (code) => { const ctx = {}; vm.runInNewContext(code + "\n;__W = WATCH;", ctx, { timeout: 20000 }); return ctx.__W; };
const cutDay = (() => { const d = new Date(today + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() - KEEP); return d.toISOString().slice(0, 10); })();

/* entries are the top-level objects of the array, each starting a line with `{ t:"` (or `,{ t:"`); the text before the first one is the file's header comment */
const parts = src.split(/\n(?=\s*,?\{\s*t:")/), head = parts[0], chunks = parts.slice(1);
if (chunks.length < 10) fail("found only " + chunks.length + " entries: the file layout changed");
const dayOf = (c) => { const m = /\bd:"(\d{4}-\d{2}-\d{2})"/.exec(c); if (!m) fail("an entry has no d:\"YYYY-MM-DD\""); return m[1]; };
const keepers = chunks.filter((c) => dayOf(c) >= cutDay);
/* the last entry carries the array's closing `];` after it: keep that tail whatever happens to the last entry */
const lastChunk = chunks[chunks.length - 1], tailAt = lastChunk.lastIndexOf("\n];"); if (tailAt < 0) fail("cannot find the closing ]; of the array");
const tail = lastChunk.slice(tailAt);
const clean = (c, isLast) => (isLast ? c.slice(0, c.lastIndexOf("\n];")) : c).replace(/\s+$/, "");
let body = keepers.map((c, i) => clean(c, c === lastChunk)).map((c) => c.replace(/^(\s*),(\{)/, "$1$2"));   /* entries are separated by `,{` at the start of the next line or a comma at the end of the previous: normalise below */
const full = evalWatch(src);
if (full.length !== chunks.length) fail("split " + chunks.length + " entries but the file holds " + full.length);

/* rebuild: first entry plain, the others separated by commas on the preceding entry */
const joined = body.map((c) => c.replace(/,\s*$/, "")).join(",\n");
const out = head + "\n" + joined + tail + (src.endsWith("\n") ? "\n" : "");
const slim = evalWatch(out);
const expect = full.filter((w) => w.d >= cutDay);
if (JSON.stringify(slim) !== JSON.stringify(expect)) fail("the slim file does not equal the full file filtered by date (" + slim.length + " vs " + expect.length + ")");
/* nothing the app can read may be missing: every entry of a weekend that starts today or later is kept */
if (full.filter((w) => w.d >= today).some((w) => !slim.some((x) => JSON.stringify(x) === JSON.stringify(w)))) fail("an upcoming entry is missing from the slim file");
fs.writeFileSync(file, out);
console.log(`slim_watch: kept ${slim.length} of ${full.length} entries (weekends starting ${cutDay} or later), ${(src.length / 1024).toFixed(0)} KB -> ${(out.length / 1024).toFixed(0)} KB`);
