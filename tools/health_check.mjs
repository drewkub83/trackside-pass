#!/usr/bin/env node
/* Health check (.github/workflows/health.yml: about every hour Thu-Mon, once a day Tue and Wed; no Claude usage). Looks for quiet failures:
     1. Thu-Mon (UTC): the Cloudflare timer must have started "Race weekend data" (event workflow_dispatch) in the last 3 hours. If not, the
        GH_DISPATCH_TOKEN has probably expired (renew it, update the Worker secret) or the Worker's cron stopped. GitHub's own schedule is only a backup.
     2. Thu-Mon: the last 6 "Race weekend data" runs must not all have failed.
     3. https://tracksidepass.com must answer 200 (asked three times).
     4. The newest finished run on main of every other timed job must not have failed in the last 2 days.
   A new problem becomes one line in ALERTS.md (the workflow pushes it, and that push starts the Claude "Repair" routine) and one email to the owner.
   The same problem is not reported again for 24 hours while it is open, nor for 6 hours after it was marked resolved.
     node tools/health_check.mjs [--dry]   (--dry: print the findings, write and send nothing)
   Reads only public GitHub run data and the public site. Needs RESEND_API_KEY and DIGEST_TO to email (without them it only prints). Never prints secrets. */
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
const DRY = process.argv.includes("--dry");
const { RESEND_API_KEY, DIGEST_TO } = process.env;
const REPO = process.env.GITHUB_REPOSITORY || "drewkub83/trackside-pass";
const JOBS = ["validate", "sync-games", "standings", "garage-results", "owner-report", "feedback-digest"];   // race-weekend.yml has its own rule
const now = new Date(), dow = now.getUTCDay(), weekend = dow === 4 || dow === 5 || dow === 6 || dow === 0 || dow === 1;
const problems = [];   // {key, text, owner: true when only the owner can fix it}
const add = (key, text, owner = false) => problems.push({ key, text, owner });

/* may this problem be reported again? `md` is ALERTS.md; the newest line with the same key decides */
export function fresh(md, key, at) {
  const line = md.match(new RegExp(`^- (\\S+) \\| Health check \\| ${key} \\|.*$`, "m")); if (!line) return true;
  const resolved = line.index > md.indexOf("## RESOLVED");
  return at - Date.parse(line[1]) > (resolved ? 6 : 24) * 36e5;
}
/* one new line at the top of its section */
export function note(md, { key, text, owner }, at) {
  const head = owner ? "## NEEDS OWNER\n" : "## OPEN\n"; if (!md.includes(head)) throw new Error("ALERTS.md has no " + head.trim());
  return md.replace(head, () => `${head}\n- ${at.toISOString().slice(0, 16)}Z | Health check | ${key} | ${text.replace(/\s+/g, " ").slice(0, 600)} | emailed the owner`);
}
/* what failed, in the job's own words: the step's name and its ::error:: lines */
async function why(run) {
  try {
    const { jobs } = await getJson(`https://api.github.com/repos/${REPO}/actions/runs/${run.id}/jobs`), j = jobs.find((x) => x.conclusion === "failure"); if (!j) return "";
    const notes = await getJson(`https://api.github.com/repos/${REPO}/check-runs/${j.id}/annotations`).catch(() => []);
    return ` Step "${(j.steps.find((x) => x.conclusion === "failure") || {}).name || "?"}": ${notes.filter((x) => x.annotation_level === "failure").map((x) => x.message).join(" / ").slice(0, 300) || "no message"}.`;
  } catch (e) { return ""; }
}
async function main() {
const getJson = async (u) => { const r = await fetch(u, { headers: { "User-Agent": "trackside-health-check", Accept: "application/vnd.github+json", ...(u.startsWith("https://api.github.com/") && process.env.GITHUB_TOKEN ? { Authorization: "Bearer " + process.env.GITHUB_TOKEN } : {}) } }); if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); };

let site = "";
for (let i = 0; i < 3; i++) {
  if (i) await new Promise((r) => setTimeout(r, 20000));
  try { const s = await fetch("https://tracksidepass.com/", { redirect: "follow", signal: AbortSignal.timeout(15000) }); site = s.status === 200 ? "" : `The site answered HTTP ${s.status} instead of 200.`; } catch (e) { site = "The site could not be reached: " + e.message; }
  if (!site) break;
}
if (site) add("site", site);

for (const w of JOBS) {
  try {
    const r = (await getJson(`https://api.github.com/repos/${REPO}/actions/workflows/${w}.yml/runs?branch=main&status=completed&per_page=5`)).workflow_runs.find((x) => x.conclusion !== "cancelled" && x.conclusion !== "skipped");
    if (r && r.conclusion !== "success" && now - new Date(r.created_at) < 2 * 864e5) add(w + ".yml", `The job "${r.name}" failed at ${r.created_at} on commit ${r.head_sha.slice(0, 7)}.${await why(r)} ${r.html_url}`);
  } catch (e) { console.log(`Could not read the runs of ${w}.yml (${e.message}); skipped.`); }
}

if (weekend) {
  try {
    const d = await getJson(`https://api.github.com/repos/${REPO}/actions/workflows/race-weekend.yml/runs?per_page=12`);
    const runs = d.workflow_runs || [];
    const recent = runs.filter((r) => r.event === "workflow_dispatch" && now - new Date(r.created_at) < 3 * 36e5);
    if (!recent.length) add("timer", "The Cloudflare timer has not started the race-weekend update in the last 3 hours. The GH_DISPATCH_TOKEN has probably expired: make a new fine-grained token (repo trackside-pass only, Actions read and write), put it in the Worker secret GH_DISPATCH_TOKEN, and note the new expiry date. Until then updates only run on GitHub's own, much slower schedule.", true);
    const last = runs.slice(0, 6);
    if (last.length === 6 && last.every((r) => r.conclusion === "failure")) add("race-weekend.yml", `The last 6 race-weekend updates all failed.${await why(last[0])} ${last[0].html_url}`);
  } catch (e) { console.log("Could not read GitHub run history (" + e.message + "); skipping the timer check."); }
}

let md = readFileSync("ALERTS.md", "utf8");
const news = problems.filter((p) => fresh(md, p.key, now));
problems.forEach((p) => console.log(`${news.includes(p) ? "NEW" : "already reported"}: ${p.key}: ${p.text}`));
if (!problems.length) console.log("Health check: all good" + (weekend ? "" : " (timer check skipped: not Thu-Mon UTC)") + ".");
if (DRY || !news.length) return;
news.forEach((p) => { md = note(md, p, now); });
writeFileSync("ALERTS.md", md);
if (!RESEND_API_KEY || !DIGEST_TO) return;
const esc = (p) => p.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
const next = news.some((p) => !p.owner) ? "Claude has been asked to repair what it can and will send you a notification either way." : "Only you can fix this one.";
const html = `<div style="font:15px/1.45 -apple-system,Segoe UI,sans-serif;color:#111;max-width:560px"><h2 style="margin:0 0 12px">Trackside Pass has a problem</h2>${[...news.map((p) => p.text), next].map((p) => `<p style="margin:0 0 12px">${esc(p)}</p>`).join("")}</div>`;
const res = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: "Bearer " + RESEND_API_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ from: "Trackside Pass <onboarding@resend.dev>", to: [DIGEST_TO], subject: "Trackside Pass: " + (news.some((p) => p.owner) ? "needs attention" : "a problem, being repaired"), text: [...news.map((p) => p.text), next].join("\n\n"), html }) });
console.log(res.ok ? "Alert email sent." : "Resend refused the alert: HTTP " + res.status);
}
if (import.meta.url === pathToFileURL(process.argv[1] || "").href) main().catch((e) => { console.error("::error::" + e.message); process.exit(1); });
