#!/usr/bin/env node
/* The gate the Claude "Repair" routine must pass before it pushes (docs/automation-and-games.md, "Repairs without the owner").
     node tools/repair_check.mjs     exit 0 = may be pushed; 1 = may not
   Compares the commits and edits here with origin/main: refuses files a repair may not touch and repairs that are too big, then runs validate and every self-check. */
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { pathToFileURL } from "node:url";
/* sign-in, accounts, friends, leagues, picks scoring, the database, the native apps, the timed jobs, the checks themselves and the rules */
const OFF = [/^(supabase|ios|android|\.github|\.claude|tools\/routines)\//, /^js\/(account|leagues|social|native|garage|rolex)\.js$/, /^worker\/guard\.js$/, /^CLAUDE\.md$/, /^build\.sh$/, /^wrangler\./, /^package/,
  /^tools\/(validate\.js|test_.*|repair_check\.mjs|health_check\.mjs|start_routines\.mjs|sync_games\.mjs|owner_report\.mjs|feedback_digest\.mjs)$/];
const MAX = 120;   // changed lines, ALERTS.md left out
/* rows: [added, deleted, file, status letter]; returns the reasons to refuse */
export function refusals(rows, patch = "") {
  const out = rows.filter(([, , f]) => OFF.some((r) => r.test(f))).map(([, , f]) => f + ": a repair may not change this file");
  rows.filter(([, , , s]) => s === "D").forEach(([, , f]) => out.push(f + ": a repair may not delete a file"));
  const n = rows.reduce((a, [p, m, f]) => f === "ALERTS.md" ? a : a + (p === "-" ? MAX + 1 : +p + +m), 0);
  if (n > MAX) out.push(`${n} changed lines: more than ${MAX} is not a small repair`);
  if (/^(@@|[-+]).*(gameScore|gameExact|gameNear)\s*\(/m.test(patch)) out.push("the podium scoring is not for a repair");
  rows.filter(([p, m, f]) => f === "data/entries.js" && +m > +p).forEach(() => out.push("data/entries.js: lines taken out (people's picks go with a deleted game)"));
  return out;
}
function main() {
  const git = (...a) => execFileSync("git", a, { encoding: "utf8", maxBuffer: 1 << 26 });
  git("fetch", "-q", "origin", "main");
  git("add", "-N", ".");   // new files count too
  const base = git("merge-base", "HEAD", "origin/main").trim();
  const st = Object.fromEntries(git("diff", "--no-renames", "--name-status", base).split("\n").filter(Boolean).map((l) => l.split("\t").reverse()));
  const rows = git("diff", "--no-renames", "--numstat", base).split("\n").filter(Boolean).map((l) => { const [a, d, f] = l.split("\t"); return [a, d, f, st[f]]; });
  const no = refusals(rows, rows.some((r) => r[2] === "js/app.js") ? git("diff", "-U0", base, "--", "js/app.js") : "");
  if (no.length) { console.error("REFUSED:\n- " + no.join("\n- ")); process.exit(1); }
  for (const t of ["validate.js", ...readdirSync("tools").filter((f) => /^test_.*\.mjs$/.test(f))]) {
    try { execFileSync(process.execPath, ["tools/" + t], { encoding: "utf8", stdio: "pipe" }); }
    catch (e) { console.error(`REFUSED: tools/${t} fails\n` + (e.stdout + e.stderr).slice(-1500)); process.exit(1); }
  }
  console.log("ok: may be pushed (" + rows.map((r) => r[2]).join(", ") + ")");
}
if (import.meta.url === pathToFileURL(process.argv[1] || "").href) main();
