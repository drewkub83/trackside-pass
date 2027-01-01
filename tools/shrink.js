#!/usr/bin/env node
/* Build step (build.sh, last, after the version stamp): takes comments and spaces out of dist's scripts and style sheet with esbuild (Jan 1 2027), so a first opening
   on a weak signal is 10 to 16 s shorter. Names and code stay as written, so an error on a phone still names the right function. The repo keeps the readable files.
   Never stops a deploy: without esbuild (package.json, devDependencies) or for a file it cannot read, the full file ships and the build log says so.
   Left alone because others read them as text: data/tracks.js and the track files (worker/guard.js), sw.js (its version).   Usage: node tools/shrink.js [distDir]   (default: dist) */
const fs = require("fs"), path = require("path"), vm = require("vm");
const dist = path.resolve(process.argv[2] || path.join(__dirname, "..", "dist"));
let esbuild; try { esbuild = require("esbuild"); } catch (e) { console.warn("shrink: esbuild is not installed, the full files ship"); process.exit(0); }
const files = [...fs.readdirSync(path.join(dist, "js")).map((f) => "js/" + f), "css/styles.css", ...["series", "champs", "results", "standings", "entries", "watch", "news"].map((n) => "data/" + n + ".js")].filter((f) => /\.(js|css)$/.test(f));
let was = 0, is = 0;
for (const f of files) {
  const p = path.join(dist, f), src = fs.readFileSync(p, "utf8"); let out = src;
  try { out = esbuild.transformSync(src, { loader: f.endsWith(".css") ? "css" : "js", minifyWhitespace: true, charset: "utf8", logLevel: "silent" }).code; if (f.endsWith(".js")) new vm.Script(out); if (!out.trim()) throw new Error("came out empty"); }
  catch (e) { out = src; console.warn("shrink: " + f + " ships as it is: " + String(e.message).slice(0, 200)); }
  if (out !== src) fs.writeFileSync(p, out);
  was += Buffer.byteLength(src); is += Buffer.byteLength(out);
}
console.log("shrink: " + files.length + " files, " + Math.round(was / 1024) + " KB -> " + Math.round(is / 1024) + " KB");
