#!/usr/bin/env node
/* Starts the Claude "Results" routine only when there is something for it to do (last step of race-weekend.yml, every few minutes on race weekends). The check costs nothing: it reads
   tools/due_updates.js --results and compares the clock with the previous run's. Each item gets a few tries, at the minutes in MARKS after its session ended, until it is written.
   Needs the secret RESULTS_ROUTINE_TOKEN (claude.ai/code/routines, the Results routine, API trigger); without it, it only prints what it would do.
   A refused token fails this run (red in GitHub) once per try, not every five minutes. */
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
export const MARKS = { unofficial: [10, 30, 60, 120], results: [20, 60, 120, 240, 720], headlines: [120, 240, 720] };
/* the due items with a mark that passed after `prev` and not later than `now` */
export const crossed = (due, prev, now) => due.filter((x) => x.sessions.some((s) => (MARKS[x.why] || []).some((m) => { const at = Date.parse(s.ended) + m * 60e3; return at > prev && at <= now; })));

const FIRE = "https://api.anthropic.com/v1/claude_code/routines/trig_01LrLAvszrL3PJp8azZ1VFHy/fire";
export async function start(token) {
  const f = await fetch(FIRE, { method: "POST", headers: { Authorization: "Bearer " + token, "anthropic-version": "2023-06-01" } });
  if (!f.ok) throw new Error(`routine not started: HTTP ${f.status} ${(await f.text()).slice(0, 200)}`);
}
async function main() {
  const { GITHUB_REPOSITORY = "drewkub83/trackside-pass", GITHUB_TOKEN, GITHUB_RUN_ID, RESULTS_ROUTINE_TOKEN } = process.env;
  const { now, due } = JSON.parse(execFileSync(process.execPath, ["tools/due_updates.js", "--results"], { encoding: "utf8" }));
  if (!due.length) return console.log("nothing due");
  const r = await fetch(`https://api.github.com/repos/${GITHUB_REPOSITORY}/actions/workflows/race-weekend.yml/runs?status=completed&per_page=10`, { headers: { Accept: "application/vnd.github+json", "User-Agent": "trackside-pass", ...(GITHUB_TOKEN ? { Authorization: "Bearer " + GITHUB_TOKEN } : {}) } });
  if (!r.ok) throw new Error("GitHub run list: HTTP " + r.status);
  const last = (await r.json()).workflow_runs.find((x) => String(x.id) !== GITHUB_RUN_ID && x.conclusion !== "cancelled");   // a cancelled run never looked
  let go = crossed(due, last ? Date.parse(last.run_started_at) : Date.parse(now) - 6e5, Date.parse(now));
  /* Formula 1's own feed may have the order by now: then Claude has nothing to add */
  const has = await Promise.all(go.map(async (x) => { if (x.why !== "unofficial" || x.s !== "f1") return false; const [, date, field] = x.key.split("|");
    try { return !!(await (await fetch(`https://tracksidepass.com/api/session?s=f1&date=${date}`, { signal: AbortSignal.timeout(8000) })).json())[field]; } catch (_) { return false; } }));
  go = go.filter((_, i) => !has[i]);
  if (!go.length) return console.log(`${due.length} due, none at a mark`);
  console.log("start for: " + go.map((x) => `${x.t} ${x.s} ${x.why}`).join(", "));
  if (!RESULTS_ROUTINE_TOKEN) return console.log("RESULTS_ROUTINE_TOKEN is not set: the routine's own schedule will pick it up");
  await start(RESULTS_ROUTINE_TOKEN);
  console.log("routine started");
}
if (import.meta.url === pathToFileURL(process.argv[1] || "").href) main().catch((e) => { console.error("::error::" + e.message); process.exit(1); });
