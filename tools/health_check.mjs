#!/usr/bin/env node
/* Daily health check (runs in feedback-digest.yml right after the digest, 13:00 UTC). Looks for quiet failures and emails the owner through Resend
   when it finds one (and exits 1 so GitHub also shows a red run):
     1. Thu-Mon (UTC): the Cloudflare timer must have started "Race weekend data" (event workflow_dispatch) in the last 3 hours. If not, the
        GH_DISPATCH_TOKEN has probably expired (renew it, update the Worker secret) or the Worker's cron stopped. GitHub's own schedule is only a backup.
     2. Thu-Mon: the last 6 "Race weekend data" runs must not all have failed.
     3. https://tracksidepass.com must answer 200.
     node tools/health_check.mjs [--dry]   (--dry: print the findings, send nothing)
   Reads only public GitHub run metadata and the public site. Needs RESEND_API_KEY and DIGEST_TO to email (without them it only prints). Never prints secrets. */
const DRY = process.argv.includes("--dry");
const { RESEND_API_KEY, DIGEST_TO } = process.env;
const REPO = process.env.GITHUB_REPOSITORY || "drewkub83/trackside-pass";
const now = new Date(), dow = now.getUTCDay(), weekend = dow === 4 || dow === 5 || dow === 6 || dow === 0 || dow === 1;
const problems = [];
const getJson = async (u) => { const r = await fetch(u, { headers: { "User-Agent": "trackside-health-check", Accept: "application/vnd.github+json" } }); if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); };

try {
  const s = await fetch("https://tracksidepass.com/", { redirect: "follow" });
  if (s.status !== 200) problems.push(`The site answered HTTP ${s.status} instead of 200.`);
} catch (e) { problems.push("The site could not be reached: " + e.message); }

if (weekend) {
  try {
    const d = await getJson(`https://api.github.com/repos/${REPO}/actions/workflows/race-weekend.yml/runs?per_page=12`);
    const runs = d.workflow_runs || [];
    const recent = runs.filter((r) => r.event === "workflow_dispatch" && now - new Date(r.created_at) < 3 * 36e5);
    if (!recent.length) problems.push("The Cloudflare timer has not started the race-weekend update in the last 3 hours. The GH_DISPATCH_TOKEN has probably expired: make a new fine-grained token (repo trackside-pass only, Actions read and write), put it in the Worker secret GH_DISPATCH_TOKEN, and note the new expiry date. Until then updates only run on GitHub's own, much slower schedule.");
    const last = runs.slice(0, 6);
    if (last.length === 6 && last.every((r) => r.conclusion === "failure")) problems.push("The last 6 race-weekend updates all failed. Open the Actions tab and read the newest run.");
  } catch (e) { console.log("Could not read GitHub run history (" + e.message + "); skipping the timer check."); }
}

if (!problems.length) { console.log("Health check: all good" + (weekend ? "" : " (timer check skipped: not Thu-Mon UTC)") + "."); process.exit(0); }
console.log("Health check found " + problems.length + " problem(s):\n- " + problems.join("\n- "));
if (!DRY && RESEND_API_KEY && DIGEST_TO) {
  const html = `<div style="font:15px/1.45 -apple-system,Segoe UI,sans-serif;color:#111;max-width:560px"><h2 style="margin:0 0 12px">Trackside Pass needs attention</h2>${problems.map((p) => `<p style="margin:0 0 12px">${p.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]))}</p>`).join("")}</div>`;
  const res = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: "Bearer " + RESEND_API_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ from: "Trackside Pass <onboarding@resend.dev>", to: [DIGEST_TO], subject: "Trackside Pass: needs attention", text: problems.join("\n\n"), html }) });
  console.log(res.ok ? "Alert email sent." : "Resend refused the alert: HTTP " + res.status);
}
process.exit(1);
