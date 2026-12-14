// After a deploy: check that the LIVE site serves a working page, so a broken deploy (for example a missing js/app.<hash>.js,
// which leaves a blank page) is noticed at once instead of by visitors.
//   node scripts/live_check.mjs                 check https://nihontabi.web.app
//   node scripts/live_check.mjs --expect-local  also require the live page to be the build in this checkout (index.web.html)
//   BASE=https://<channel>.web.app node scripts/live_check.mjs   check another URL (a preview channel)
// Exit 1 on any failure. Retries a few times because the CDN can take a moment after a release.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASE = (process.env.BASE || "https://nihontabi.web.app").replace(/\/+$/, "");
const EXPECT = process.argv.includes("--expect-local");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const jsOf = html => (/<script src="(\/js\/app\.[0-9a-f]{10}\.js)"/.exec(html) || [])[1];

async function once() {
  const bad = [];
  const r = await fetch(BASE + "/?live_check=" + Date.now(), { headers: { "cache-control": "no-cache" } });
  const html = r.ok ? await r.text() : "";
  if (!r.ok) return ["page: HTTP " + r.status];
  const js = jsOf(html);
  if (!js) bad.push("page: no <script src=\"/js/app.<hash>.js\"> found");
  if (EXPECT) {
    const local = jsOf(fs.readFileSync(path.join(ROOT, "index.web.html"), "utf8"));
    if (js !== local) bad.push(`page serves ${js || "?"} but this checkout built ${local}`);
  }
  if (js) {
    const j = await fetch(BASE + js);
    const len = j.ok ? (await j.arrayBuffer()).byteLength : 0;
    if (!j.ok) bad.push(js + ": HTTP " + j.status);
    else if (!/javascript/.test(j.headers.get("content-type") || "")) bad.push(js + ": content-type " + j.headers.get("content-type"));
    else if (len < 300000) bad.push(js + ": only " + len + " bytes");
    const v = await fetch(BASE + "/version.json?live_check=" + Date.now()); // open tabs reload when this names a newer build: it must match the page
    const vj = v.ok ? await v.json().catch(() => null) : null;
    if (!vj || "/js/" + vj.app !== js) bad.push("version.json: " + (v.ok ? JSON.stringify(vj) : "HTTP " + v.status) + " does not match " + js);
  }
  const dv = /\/\*DV\*\/(\{[^]*?\})\/\*DVEND\*\//.exec(html);
  if (!dv) bad.push("page: data stamps /*DV*/ missing");
  else {
    const stamps = JSON.parse(dv[1]);
    for (const f of ["data/hub_tokyo.json", "data/modules.json"]) {
      if (!stamps[f]) { bad.push(f + ": no stamp"); continue; }
      const d = await fetch(BASE + "/" + f + "?v=" + stamps[f], { method: "HEAD" });
      if (!d.ok) bad.push(f + ": HTTP " + d.status);
    }
  }
  return bad;
}

let bad = [];
for (let i = 0; i < 4; i++) {
  try { bad = await once(); } catch (e) { bad = ["fetch failed: " + e.message]; }
  if (!bad.length) break;
  if (i < 3) await sleep(20000);
}
if (bad.length) { console.error("LIVE CHECK FAILED (" + BASE + "):\n  " + bad.join("\n  ")); process.exit(1); }
console.log("live check ok: " + BASE);
