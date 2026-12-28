// node tools/test_owner_report.mjs : checks the Apple Sales report parser and the App Store Connect token signature
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { parseSales, ascToken, APP_ID, cut60, findCampaign, openWeekends } from "./owner_report.mjs";
const head = ["Provider","Provider Country","SKU","Developer","Title","Version","Product Type Identifier","Units","Developer Proceeds","Begin Date","End Date","Customer Currency","Country Code","Currency of Proceeds","Apple Identifier"].join("\t");
const row = (t, u, cc, id = APP_ID) => ["APPLE","US","tp","x","Trackside Pass","1.1",t,u,"0","12/20/2026","12/20/2026","USD",cc,"USD",id].join("\t");
const s = parseSales([head, row("1", 3, "US"), row("1F", 1, "GB"), row("3", 2, "US"), row("7", 5, "US"), row("1", 9, "US", "999")].join("\n") + "\n");
assert.deepEqual(s, { downloads: 4, redownloads: 2, updates: 5, countries: { US: 3, GB: 1 } });
assert.throws(() => parseSales("nope\nx"));
const { privateKey, publicKey } = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
const t = ascToken("KEY1", "ISS1", privateKey.export({ type: "pkcs8", format: "pem" }), 1.7e12), [h, p, sig] = t.split(".");
assert.equal(JSON.parse(Buffer.from(h, "base64url")).kid, "KEY1");
assert.equal(JSON.parse(Buffer.from(p, "base64url")).aud, "appstoreconnect-v1");
assert.ok(crypto.verify("sha256", Buffer.from(h + "." + p), { key: publicKey, dsaEncoding: "ieee-p1363" }, Buffer.from(sig, "base64url")));
// a long name finds the shortened row it was saved as, so it is not added again every morning
const long = "Instagram post: " + "🏁 racing ".repeat(12), saved = [{ id: 1, campaign: "Rolex 24" }, { id: 2, campaign: cut60(long) }];
assert.equal([...cut60(long)].length, 60); assert.deepEqual([findCampaign(saved, long)?.id, findCampaign(saved, "rolex 24")?.id, findCampaign(saved, "Other")], [2, 1, undefined]);
const wk = [{ t: "daytona", d: "2027-01-28", event: "Rolex 24", why: "verify" }, { t: "sebring", d: "2027-02-10", event: "HSR", why: "missing" }];
assert.deepEqual(openWeekends(wk, Date.parse("2027-01-25T12:30:00Z")).map((x) => /^Rolex 24 .* not compared/.test(x)), [true]);
console.log("owner_report tests: ok");
