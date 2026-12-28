#!/usr/bin/env node
/* The owner's daily job (Dec 21 2026; .github/workflows/owner-report.yml, 12:30 UTC). Three parts, each skipped quietly when its secrets are missing:
   1. App Store: Apple's daily Sales report for the last 10 days -> table app_store_daily (first downloads, re-downloads, updates, countries).
      Secrets ASC_KEY_ID, ASC_ISSUER_ID, ASC_PRIVATE_KEY (the whole .p8 text), ASC_VENDOR (vendor number). Apple publishes a day about a day late.
   2. Meta ads: spend per campaign from the Marketing API -> table ad_spend (matched by campaign name; a new campaign gets its own row).
      Secrets META_TOKEN (system user token, ads_read) and META_AD_ACCOUNT (the number after act_).
   3. Mondays: the weekly check-in email (key numbers, the ads, and a "needs you" list) through Resend. Any day: an email only when a feed
      broke, every day until it is fixed (a dead key is noticed within a day), and the run turns red.
   Also needs SUPABASE_URL, SUPABASE_SERVICE_KEY, RESEND_API_KEY, DIGEST_TO (already set for the feedback digest).
     node tools/owner_report.mjs [--dry] [--monday]     --dry: write nothing, send nothing, print the email text
   The repository and its Action logs are public: only counts are printed, never keys or names. Tests: node tools/test_owner_report.mjs */
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import zlib from "node:zlib";
import { pathToFileURL } from "node:url";

export const DL = new Set(["1", "1F", "1T"]), RE = new Set(["3", "3F", "3T"]), UP = new Set(["7", "7F", "7T"]);
export const APP_ID = "6824341947";
export const day = (d) => d.toISOString().slice(0, 10);

// a campaign's row, hidden ones included; the table holds the first 60 characters of the name
export const cut60 = (name) => [...name].slice(0, 60).join("");
export const findCampaign = (rows, name) => rows.find((x) => x.campaign.toLowerCase() === cut60(name).toLowerCase());

/* Apple's Sales report is tab-separated with a header row; only our app's rows count */
export function parseSales(tsv) {
  const lines = tsv.trim().split(/\r?\n/), head = lines.shift().split("\t");
  const col = (n) => head.indexOf(n), iT = col("Product Type Identifier"), iU = col("Units"), iA = col("Apple Identifier"), iC = col("Country Code");
  if (iT < 0 || iU < 0) throw new Error("Sales report has an unexpected header");
  const out = { downloads: 0, redownloads: 0, updates: 0, countries: {} };
  for (const l of lines) {
    const c = l.split("\t"); if (iA >= 0 && c[iA] !== APP_ID) continue;
    const t = c[iT], u = Number(c[iU]) || 0;
    if (DL.has(t)) { out.downloads += u; const k = c[iC] || "?"; out.countries[k] = (out.countries[k] || 0) + u; }
    else if (RE.has(t)) out.redownloads += u; else if (UP.has(t)) out.updates += u;
  }
  return out;
}
export function ascToken(keyId, issuer, pem, now = Date.now()) {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const data = b64({ alg: "ES256", kid: keyId, typ: "JWT" }) + "." + b64({ iss: issuer, iat: Math.floor(now / 1000), exp: Math.floor(now / 1000) + 1200, aud: "appstoreconnect-v1" });
  return data + "." + crypto.sign("sha256", Buffer.from(data), { key: pem, dsaEncoding: "ieee-p1363" }).toString("base64url");
}

/* race weekends that start within a week and whose times the cloud routine could not find or compare (many track sites open only in a real browser) */
export const openWeekends = (due, now) => due.filter((x) => Date.parse(x.d) - now < 7 * 864e5)
  .map((x) => `${x.event} (${x.t}, starts ${x.d}): session times ${x.why === "missing" ? "are missing" : "were not compared with the official timetable"}. On the Mac, ask Claude: "check the times for ${x.event}".`);

async function main() {
  const DRY = process.argv.includes("--dry"), env = process.env;
  const { SUPABASE_URL, SUPABASE_SERVICE_KEY, RESEND_API_KEY, DIGEST_TO } = env;
  if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) { console.log("Owner report: no Supabase secrets, nothing to do."); return; }
  const H = { apikey: SUPABASE_SERVICE_KEY, Authorization: "Bearer " + SUPABASE_SERVICE_KEY, "Content-Type": "application/json" };
  const sb = async (path, opt = {}) => { const r = await fetch(SUPABASE_URL + path, { headers: H, ...opt }); if (!r.ok) throw new Error("Supabase " + path.split("?")[0] + ": " + r.status); const t = await r.text(); return t ? JSON.parse(t) : null; };
  const now = new Date(), monday = process.argv.includes("--monday") || now.getUTCDay() === 1, broken = [];

  // 1. App Store
  if (env.ASC_KEY_ID && env.ASC_ISSUER_ID && env.ASC_PRIVATE_KEY && env.ASC_VENDOR) {
    let got = 0, skipped = 0;
    try {
      const tok = ascToken(env.ASC_KEY_ID, env.ASC_ISSUER_ID, env.ASC_PRIVATE_KEY.replace(/\\n/g, "\n"));
      for (let i = 1; i <= 10; i++) {
        const d = day(new Date(now - i * 864e5));
        let r;
        for (const ver of ["1_1", "1_0"]) {   // Apple refuses (400) a report version it does not offer for this report; try the older one
          const q = new URLSearchParams({ "filter[frequency]": "DAILY", "filter[reportType]": "SALES", "filter[reportSubType]": "SUMMARY", "filter[vendorNumber]": env.ASC_VENDOR.trim(), "filter[reportDate]": d, "filter[version]": ver });
          r = await fetch("https://api.appstoreconnect.apple.com/v1/salesReports?" + q, { headers: { Authorization: "Bearer " + tok, Accept: "application/a-gzip" } });
          if (r.status !== 400) break;
        }
        if (r.status === 404) continue;   // not published yet, or a day with no sales rows at all
        if (!r.ok) {
          let why = ""; try { const j = await r.json(); why = (j.errors || []).map((x) => x.detail || x.title).join("; ").slice(0, 200); } catch (e) {}
          if (got) { skipped++; continue; }   // older days can be refused (before the app's first sale); only a feed that reads nothing is broken
          throw new Error("Apple answered " + r.status + (why ? ": " + why : ""));
        }
        const s = parseSales(zlib.gunzipSync(Buffer.from(await r.arrayBuffer())).toString("utf8"));
        if (!DRY) await sb("/rest/v1/app_store_daily?on_conflict=day", { method: "POST", headers: { ...H, Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ day: d, ...s, fetched_at: new Date().toISOString() }) });
        got++;
      }
      console.log(`App Store: ${got} day(s) read${skipped ? `, ${skipped} older day(s) refused by Apple` : ""}.`);
    } catch (e) { broken.push("The App Store feed failed (" + e.message + "). The key may have been revoked: check Users and Access > Integrations in App Store Connect."); }
  } else console.log("App Store: no ASC secrets yet, skipped.");

  // 2. Meta ad spend
  if (env.META_TOKEN && env.META_AD_ACCOUNT) {
    try {
      const q = new URLSearchParams({ level: "campaign", fields: "campaign_name,spend,date_start", time_increment: "1", date_preset: "maximum", limit: "500", access_token: env.META_TOKEN });
      // Meta retires each API version after about a year (error 2635) and the app's default version is old: try the newest
      // versions first and use the first one Meta answers; a version that does not exist yet or is retired is skipped.
      const acct = env.META_AD_ACCOUNT.trim().replace(/^act_/, ""), top = 22 + Math.max(4, new Date().getUTCFullYear() - 2024) * 3;
      let r, j;
      for (let v = top; v >= 22; v--) {
        r = await fetch(`https://graph.facebook.com/v${v}.0/act_${acct}/insights?` + q); j = await r.json();
        const e = j.error; if (!e) break;
        if (!(e.code === 2635 || e.code === 2500 || /version|unknown path/i.test(e.message || ""))) break;   // a real error (token, access): report it
      }
      if (!r.ok || j.error) throw new Error("Meta answered " + (j.error ? `${j.error.code}${j.error.error_subcode ? "/" + j.error.error_subcode : ""}: ${String(j.error.message || "").slice(0, 200)}` : r.status));
      const by = {}; for (const x of j.data || []) { const b = by[x.campaign_name] ||= { spent: 0, start: x.date_start }; b.spent += Number(x.spend) || 0; if (x.date_start < b.start) b.start = x.date_start; }
      const rows = await sb("/rest/v1/ad_spend?select=id,campaign");
      for (const [name, b] of Object.entries(by)) {
        const row = findCampaign(rows, name), body = { spent: Math.round(b.spent * 100) / 100, updated_at: new Date().toISOString() };
        if (DRY) continue;
        if (row) await sb("/rest/v1/ad_spend?id=eq." + row.id, { method: "PATCH", headers: { ...H, Prefer: "return=minimal" }, body: JSON.stringify(body) });
        else await sb("/rest/v1/ad_spend", { method: "POST", headers: { ...H, Prefer: "return=minimal" }, body: JSON.stringify({ campaign: cut60(name), start_day: b.start, ...body }) });
      }
      console.log(`Meta: ${Object.keys(by).length} campaign(s) updated.`);
    } catch (e) { broken.push("The Meta ad spend feed failed (" + e.message + "). The token may have expired: make a new one in Business settings > System users."); }
  } else console.log("Meta: no META secrets yet, skipped.");

  if (!monday && !broken.length) { console.log("Owner report: not Monday, nothing broken, no email."); return; }

  // 3. the email
  const rpc = (fn, a) => sb("/rest/v1/rpc/" + fn, { method: "POST", body: JSON.stringify(a) });
  const to = day(new Date(now - 864e5)), from = day(new Date(now - 7 * 864e5)), pfrom = day(new Date(now - 14 * 864e5)), pto = day(new Date(now - 8 * 864e5));
  const [w, p, more, cohort2] = await Promise.all([rpc("owner_stats", { p_from: from, p_to: to }), rpc("owner_stats", { p_from: pfrom, p_to: pto }), rpc("owner_stats_more", { p_from: from, p_to: to }), rpc("owner_stats_more", { p_from: pfrom, p_to: pto })]);
  const ch = (a, b) => b ? ` (${a >= b ? "+" : ""}${Math.round(100 * (a - b) / b)}% on the week before)` : "";
  const sumAS = (m, a, b) => m.appstore.filter((x) => x.day >= a && x.day <= b).reduce((t, x) => t + x.downloads, 0);
  const lines = [], needs = [...broken];
  const wd = w.days.filter((x) => x.day >= from), peak = Math.max(0, ...wd.map((x) => x.people));
  lines.push(`People who used the app: ${w.people}${ch(w.people, p.people)}`, `New people: ${w.new}${ch(w.new, p.new)}`);
  if (more.appstore_last) lines.push(`App Store first downloads: ${sumAS(more, from, to)}${ch(sumAS(more, from, to), sumAS(more, pfrom, pto))} (Apple's numbers up to ${more.appstore_last})`);
  const c = cohort2.cohort; if (c.n) lines.push(`Of the ${c.n} new people the week before: ${Math.round(100 * c.day1 / c.n)}% did something real on day one, ${Math.round(100 * c.back7 / c.n)}% came back within a week`);
  const al = more.perms["alerts:granted"] || 0, at = Object.entries(more.perms).filter(([k]) => k.startsWith("alerts:")).reduce((t, [, n]) => t + n, 0);
  if (at) lines.push(`Alerts allowed on ${Math.round(100 * al / at)}% of phones`);
  if (more.attrack.length) lines.push("At a track: " + more.attrack.map((x) => `${x[0]} ${x[1]} people`).join(", "));
  const ads = [];
  for (const s of w.spend.filter((x) => !x.ignored)) {   // ignored = another business's campaign in the same ad account
    const end = s.end && s.end < to ? s.end : to; if (s.start > to || (s.end && s.end < pfrom)) continue;
    const a = await rpc("owner_stats", { p_from: s.start, p_to: end }), inAd = a.days.filter((x) => x.day >= s.start && x.day <= end), before = a.days.filter((x) => x.day < s.start && x.day >= day(new Date(Date.parse(s.start) - 14 * 864e5)));
    const n = inAd.reduce((t, x) => t + x.new_ios, 0), base = before.length ? before.reduce((t, x) => t + x.new_ios, 0) / before.length : 0, extra = n - base * inAd.length, spent = Number(s.spent);
    const views = a.lp.filter((x) => /:view/.test(x[0])).reduce((t, x) => t + x[1], 0), taps = a.lp.filter((x) => /:tap/.test(x[0])).reduce((t, x) => t + x[1], 0);
    ads.push(`${s.campaign}: $${spent.toFixed(2)} spent, ${views} opened the ad page, ${taps} tapped App Store, ${n} new iPhone users (${extra >= 0 ? "+" : ""}${extra.toFixed(1)} on the usual)` + (extra > 0.5 && spent ? `, $${(spent / extra).toFixed(2)} per extra user` : ""));
    if (!env.META_TOKEN && (!s.end || s.end >= to) && Date.now() - Date.parse(s.updated) > 7 * 864e5) needs.push(`Update what "${s.campaign}" has spent on the stats page (last typed in ${s.updated.slice(0, 10)}).`);
    if (s.end && s.end >= from && s.end <= to) needs.push(`"${s.campaign}" ended ${s.end}: decide whether to run it again (its numbers are above).`);
  }
  if (!more.appstore_last && !(env.ASC_KEY_ID)) needs.push("App Store downloads are not connected yet (see docs/owner-setup.md).");
  else if (more.appstore_last && Date.parse(more.appstore_last) < now - 4 * 864e5) needs.push(`No App Store numbers since ${more.appstore_last}.`);
  try { needs.push(...openWeekends(JSON.parse(execFileSync(process.execPath, ["tools/due_schedules.js"], { encoding: "utf8" })).due, now)); } catch (e) { needs.push("The list of unchecked session times could not be made: " + e.message.split("\n")[0]); }
  if (peak >= 75) needs.push(`${peak} people on the busiest day: time to look at Cloudflare Workers Paid ($5/mo) before race weekends.`);
  const subject = broken.length && !monday ? "Trackside Pass: a feed needs you" : `Trackside Pass weekly check-in ${from} to ${to}` + (needs.length ? ` (${needs.length} for you)` : "");
  const text = (needs.length ? "NEEDS YOU\n" + needs.map((x) => "- " + x).join("\n") + "\n\n" : "Nothing needs you this week.\n\n") + "THE WEEK\n" + lines.map((x) => "- " + x).join("\n") + (ads.length ? "\n\nADS\n" + ads.map((x) => "- " + x).join("\n") : "") + "\n\nEverything else: https://tracksidepass.com/stats/";
  const esc = (s) => s.replace(/[&<>]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[ch]));
  const html = `<div style="font:15px/1.5 -apple-system,Segoe UI,sans-serif;max-width:620px">` + text.split("\n\n").map((b) => { const [h, ...r] = b.split("\n"); return r.length ? `<h3 style="font-size:13px;letter-spacing:.08em;color:#666;margin:18px 0 6px">${esc(h)}</h3><ul style="padding-left:18px;margin:0">${r.map((x) => `<li>${esc(x.slice(2))}</li>`).join("")}</ul>` : `<p>${esc(h).replace(/https:\S+/, (u) => `<a href="${u}">${u}</a>`)}</p>`; }).join("") + "</div>";
  if (DRY || !RESEND_API_KEY || !DIGEST_TO) { console.log(DRY ? text : "Owner report: no email secrets, not sent."); return; }
  const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: "Bearer " + RESEND_API_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ from: "Trackside Pass <onboarding@resend.dev>", to: [DIGEST_TO], subject, text, html }) });
  if (!r.ok) { console.error("Resend refused the email: HTTP " + r.status); process.exit(1); }
  console.log(`Owner report sent (${needs.length} item(s) needing the owner).`);
  if (broken.length) process.exit(1);   // a red run as well, so GitHub's own failure email is a second nudge
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((e) => { console.error("Owner report failed: " + e.message); process.exit(1); });
