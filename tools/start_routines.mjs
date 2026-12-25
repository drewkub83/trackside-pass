#!/usr/bin/env node
/* Starts the Claude routines "Results" and "What to watch dispatcher" only when there is something for them to do (last step of race-weekend.yml, every few minutes on race weekends).
   The check costs nothing: it reads tools/due_updates.js and compares the clock with the previous run's. Each item gets a few tries, at the minutes in MARKS, until it is written.
   Each routine needs its own secret (claude.ai/code/routines, the routine's API trigger); without it, this only prints what it would do and the routine's own schedule does the work.
   A refused token fails this run (red in GitHub) once per try, not every five minutes. */
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
const H = 60;
/* minutes after the session ended (refresh: after the previous event's last race; preview and entries: after the item became due, 8 days before the event) */
export const MARKS = { unofficial: [10, 30, 60, 120], results: [20, 60, 120, 4 * H, 12 * H], headlines: [120, 4 * H, 12 * H],
  after: [20, 60, 120, 4 * H, 12 * H, 25 * H], refresh: [6 * H, 8 * H, 12 * H, 24 * H, 48 * H], preview: [0, 6 * H, 24 * H, 48 * H], entries: Array.from({ length: 36 }, (_, i) => i * 6 * H) };
/* slot: at most one start per so many minutes. What to watch needs 3 to 7 minutes to write; a second start meanwhile would write the same entry twice */
export const ROUTINES = [
  { name: "results", args: ["--results"], id: "trig_01LrLAvszrL3PJp8azZ1VFHy", secret: "RESULTS_ROUTINE_TOKEN", slot: 0 },
  { name: "what to watch", args: [], id: "trig_01BkUHrv9US24RQnYHfaJ167", secret: "WATCH_ROUTINE_TOKEN", slot: 15 }];
const AHEAD_MS = 8 * 864e5;   // --ahead in tools/due_updates.js
const since = (x) => x.why === "preview" || x.why === "entries" ? [Date.parse(x.d) - AHEAD_MS] : x.why === "refresh" ? [Date.parse(x.previous.ended)] : x.sessions.map((s) => Date.parse(s.ended));
/* the due items with a mark that passed after `prev` and not later than `now` */
export function crossed(due, prev, now, slot = 0) {
  if (slot) { const f = (t) => Math.floor(t / (slot * 60e3)) * slot * 60e3; prev = f(prev); now = f(now); }
  return due.filter((x) => since(x).some((t) => (MARKS[x.why] || []).some((m) => t + m * 60e3 > prev && t + m * 60e3 <= now)));
}

export async function start(id, token) {
  const f = await fetch(`https://api.anthropic.com/v1/claude_code/routines/${id}/fire`, { method: "POST", headers: { Authorization: "Bearer " + token, "anthropic-version": "2023-06-01" } });
  if (!f.ok) throw new Error(`HTTP ${f.status} ${(await f.text()).slice(0, 200)}`);
}
/* Formula 1's own feed may have the order by now: then Claude has nothing to add */
async function feedHas(x) {
  if (x.why !== "unofficial" || x.s !== "f1") return false;
  const [, date, field] = x.key.split("|");
  try { return !!(await (await fetch(`https://tracksidepass.com/api/session?s=f1&date=${date}`, { signal: AbortSignal.timeout(8000) })).json())[field]; } catch (_) { return false; }
}
async function main() {
  const { GITHUB_REPOSITORY = "drewkub83/trackside-pass", GITHUB_TOKEN, GITHUB_RUN_ID } = process.env;
  const lists = ROUTINES.map((r) => ({ ...r, ...JSON.parse(execFileSync(process.execPath, ["tools/due_updates.js", ...r.args], { encoding: "utf8" })) })).filter((r) => r.due.length);
  if (!lists.length) return console.log("nothing due");
  const r = await fetch(`https://api.github.com/repos/${GITHUB_REPOSITORY}/actions/workflows/race-weekend.yml/runs?status=completed&per_page=10`, { headers: { Accept: "application/vnd.github+json", "User-Agent": "trackside-pass", ...(GITHUB_TOKEN ? { Authorization: "Bearer " + GITHUB_TOKEN } : {}) } });
  if (!r.ok) throw new Error("GitHub run list: HTTP " + r.status);
  const last = (await r.json()).workflow_runs.find((x) => String(x.id) !== GITHUB_RUN_ID && x.conclusion !== "cancelled");   // a cancelled run never looked
  for (const { name, id, secret, slot, now, due } of lists) {
    const at = Date.parse(now), marked = crossed(due, last ? Date.parse(last.run_started_at) : at - 6e5, at, slot);
    const has = await Promise.all(marked.map(feedHas)), go = marked.filter((_, i) => !has[i]);
    if (!go.length) { console.log(`${name}: ${due.length} due, none at a mark`); continue; }
    console.log(`${name}: start for ` + go.map((x) => `${x.t} ${x.s} ${x.why}`).join(", "));
    if (!process.env[secret]) { console.log(`${secret} is not set: the routine's own schedule will pick it up`); continue; }
    /* one routine's refused token must not keep the other from starting */
    try { await start(id, process.env[secret]); console.log(name + ": started"); } catch (e) { console.error(`::error::${name} routine not started: ${e.message}`); process.exitCode = 1; }
  }
}
if (import.meta.url === pathToFileURL(process.argv[1] || "").href) main().catch((e) => { console.error("::error::" + e.message); process.exit(1); });
