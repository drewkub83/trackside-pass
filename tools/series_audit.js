/* Series audit (Nov 29 2026): does every series carry everything the new-series checklist asks for (docs/new-series-checklist.md)?
   Usage: node tools/series_audit.js [--strict]   Prints one row per series; --strict exits 1 if a MAIN series misses a required item.
   tools/validate.js runs it in strict mode, so a new main series cannot ship half-wired. Support series only need the basics. */
const fs = require("fs"), path = require("path"), ROOT = path.join(__dirname, "..");
const load = (f, n) => new Function(fs.readFileSync(path.join(ROOT, f), "utf8") + ";return " + n)();
const CHAMPS = load("data/champs.js", "CHAMPS"), SERIES = load("data/series.js", "SERIES"), STAND = load("data/standings.js", "STANDINGS");
const pass = fs.readFileSync(path.join(ROOT, "js/passport.js"), "utf8"), css = fs.readFileSync(path.join(ROOT, "css/styles.css"), "utf8");
const standIds = new Set((Array.isArray(STAND) ? STAND : Object.values(STAND)).map(s => s.s || s.id).filter(Boolean));
const rows = [], strict = process.argv.includes("--strict"); let bad = 0;
for (const c of CHAMPS) {
  const g = c.guide || c.id, sr = SERIES.find(s => s.id === g), main = !c.viaSupport, r = { id: c.id, main, miss: [], note: [] };
  const need = (ok, what, required = main) => { if (!ok) (required ? r.miss : r.note).push(what); };
  need(!!sr, "series guide in data/series.js", true);
  if (sr) {
    need(!!(sr.rc || sr.yt), "recap/live channel (rc or yt)", false);
    if (sr.rc || sr.yt) need(!!sr.rq || sr.noWatch, "rq title filter for the shared channel", false);
    need(!!sr.timing || sr.noWatch, "live timing link", false);
    need(sr.noWatch || !!sr.blurb, "blurb");
  }
  need(pass.includes('"' + c.id + '"') || pass.includes('"' + g + '"'), "passport stamp or headline entry");
  need([c.id, g].every(i => css.includes('data-wk="' + i + '"]')) && [c.id, g].every(i => css.includes('data-s="' + i + '"]')), "Pit Board colour (--wk and --rc for the series id and the guide id)", true);
  need(standIds.has(g) || standIds.has(c.id) || !main, "standings entry", false);
  rows.push(r); if (r.miss.length) bad++;
}
for (const r of rows) console.log((r.miss.length ? "MISSING " : "ok      ") + r.id.padEnd(16) + (r.main ? "main    " : "support ") + (r.miss.length ? "needs: " + r.miss.join("; ") : "") + (r.note.length ? "  (optional: " + r.note.join("; ") + ")" : ""));
console.log(rows.length + " series, " + bad + " with required items missing");
if (strict && bad) process.exit(1);
