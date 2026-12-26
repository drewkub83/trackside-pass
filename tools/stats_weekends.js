#!/usr/bin/env node
/* Race weekends for the owner's stats page ("Do people come back for the next race weekend?"): every event in data/<track>.js, with events that
   overlap joined into one weekend. build.sh writes the result to dist/stats/weekends.json: [{from, to, names:[...]}], oldest first.
     node tools/stats_weekends.js [out.json]     without a path: print it */
const fs = require("fs"), vm = require("vm"), path = require("path"), dir = path.join(__dirname, "../data");
const addDays = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const tracks = [];
for (const f of fs.readdirSync(dir)) {
  if (!f.endsWith(".js")) continue; const src = fs.readFileSync(path.join(dir, f), "utf8");
  if (src.startsWith("TRACKS.push")) vm.runInNewContext(src, { TRACKS: tracks, TRACK_MAPS: {} });
}
const events = tracks.flatMap((t) => (t.events || []).map((e) => ({ from: e.d, to: addDays(e.d, (e.t || 1) - 1), name: e.e }))).sort((a, b) => (a.from + a.to < b.from + b.to ? -1 : 1));
const out = [];
for (const e of events) {
  const w = out[out.length - 1];
  if (w && e.from <= w.to) { if (e.to > w.to) w.to = e.to; w.names.push(e.name); } else out.push({ from: e.from, to: e.to, names: [e.name] });
}
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(out)); else console.log(out.map((w) => `${w.from} ${w.to} ${w.names.join(" + ")}`).join("\n"));
