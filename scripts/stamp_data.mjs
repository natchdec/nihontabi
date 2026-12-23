// Writes a content hash for every big, rarely changing data file into index.html (between /*DV*/ and /*DVEND*/).
// The page appends ?v=<hash> to those URLs (shim in index.html), and firebase.json gives them a long max-age, so a visitor
// downloads a 7-14 MB hub file once per CONTENT change instead of revalidating on every load.
//   node scripts/stamp_data.mjs          rewrite index.html when stamps changed
//   node scripts/stamp_data.mjs --check  exit 1 when index.html is out of date (used by smoke_test.mjs)
// MUST run before every deploy (the GitHub daily workflow does it). Prices, fx, seasons, hotel prices, telegram stay unstamped and no-cache.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { writeEventDays } from "./event_days.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHECK = process.argv.includes("--check");
{ const L = writeEventDays(ROOT, CHECK); if (L.length && CHECK) { console.error("festival calendar days are out of date in " + L.join(", ") + ": run  node scripts/stamp_data.mjs"); process.exit(1); } if (L.length) console.log("festival calendar days written: " + L.join(", ")); }
// ---------- derived per-hub files (generated here so they can never drift from their sources)
//  data/plan_text_<hub>.json  : the part of data/plan_text.json (all hubs, checked by scripts/check_plan_text.py) for one hub; the page loads only its own hub's part
//  data/hubmap_<hub>.json     : what the page needs about the OTHER hubs (overview map, pass coverage, popups): hub data without plans and with slim modules (~3-4 % of hub_<hub>.json)
//  data/en/hubmap_<hub>.json  : the English dictionary entries for that summary only
{
  const HUBS = ["tokyo", "osaka", "nagoya", "sendai", "fukuoka", "sapporo", "okinawa"], rd = f => JSON.parse(fs.readFileSync(path.join(ROOT, f), "utf8"));
  const enc = new TextEncoder(), TH = /[\u0E00-\u0E3E\u0E40-\u0E7F]/;
  const trH = str => { const b = enc.encode(str); let a = 0x811c9dc5, x = 0xdeadbeef; for (let i = 0; i < b.length; i++) { const v = b[i]; a = Math.imul(a ^ v, 0x01000193) >>> 0; x = Math.imul(x ^ v, 0x5bd1e995) >>> 0; x = (x ^ (x >>> 15)) >>> 0; } return a.toString(36) + x.toString(36); }; // same as window.__trH in index.html
  const outs = [], PT = fs.existsSync(path.join(ROOT, "data/plan_text.json")) ? rd("data/plan_text.json") : null;
  for (const h of HUBS) {
    const full = rd(`data/hub_${h}.json`), hub = full.hub;
    if (PT) { const ids = new Set(hub.plans.map(p => p.id)); if (h === "tokyo") rd("data/plans.json").forEach(p => ids.add(p.id)); const o = {}; Object.keys(PT).sort().forEach(k => { if (ids.has(k)) o[k] = PT[k]; }); outs.push([`data/plan_text_${h}.json`, JSON.stringify(o)]); }
    const slim = m => { const o = {}; ["id", "kind", "title", "jp", "region", "themes", "passes", "overnight"].forEach(k => { if (k in m) o[k] = m[k]; }); if (m.pitch) o.pitch = String(m.pitch).slice(0, 160);
      o.day = { stops: ((m.day || {}).stops || []).map(st => { const r = {}; ["name", "star", "gps"].forEach(k => { if (k in st) r[k] = st[k]; }); return r; }) }; return o; };
    const sm = {}; Object.keys(hub).forEach(k => { if (!["plans", "mods", "starters", "decide", "events", "monthsExtra"].includes(k)) sm[k] = hub[k]; }); sm.mods = (h === "tokyo" ? rd("data/modules.json").concat(hub.mods) : hub.mods).map(slim); // Tokyo: its city list is data/modules.json plus the hub file's extra modules
    const names = new Set(sm.mods.flatMap(m => m.day.stops.map(x => x.name))), ph = {}; Object.keys(full.photos || {}).forEach(k => { if (names.has(k)) ph[k] = full.photos[k]; });
    const summary = { hub: sm, photos: ph, dmaps: {} };
    outs.push([`data/hubmap_${h}.json`, JSON.stringify(summary)]);
    const dictF = `data/en/hub_${h}.json`;
    if (fs.existsSync(path.join(ROOT, dictF))) { const D = rd(dictF), need = {}; const walk = o => { if (typeof o === "string") { if (o.length > 1 && TH.test(o)) { const k = trH(o); if (k in D) need[k] = D[k]; } } else if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === "object") Object.keys(o).forEach(k => { if (k.length > 1 && TH.test(k)) { const kk = trH(k); if (kk in D) need[kk] = D[kk]; } walk(o[k]); }); };
      walk(summary); const sorted = {}; Object.keys(need).sort().forEach(k => { sorted[k] = need[k]; }); outs.push([`data/en/hubmap_${h}.json`, JSON.stringify(sorted)]); }
  }
  let stale = 0;
  for (const [f, txt] of outs) { const fp = path.join(ROOT, f); if (fs.existsSync(fp) && fs.readFileSync(fp, "utf8") === txt) continue; stale++; if (!CHECK) fs.writeFileSync(fp, txt); }
  if (stale && CHECK) { console.error(stale + " derived per-hub file(s) (plan_text_<hub>, hubmap_<hub>) are OUT OF DATE: run  node scripts/stamp_data.mjs"); process.exit(1); }
  if (stale) console.log("derived per-hub files written: " + stale);
}
const STAMPED = /^(hub_[a-z]+|hubmap_[a-z]+|modules|plans|i18n_en|car_geo|car_rules|photos|aerial|events|xpass|flowers|stations|elev|exits|plan_text_[a-z]+|plan_fix)\.json$/;
const rel = [];
for (const f of fs.readdirSync(path.join(ROOT, "data")).sort()) if (STAMPED.test(f)) rel.push("data/" + f);
if (fs.existsSync(path.join(ROOT, "data/en"))) for (const f of fs.readdirSync(path.join(ROOT, "data/en")).sort()) if (f.endsWith(".json")) rel.push("data/en/" + f);
const map = {};
// line endings are normalised: a Windows checkout (CRLF) and the Linux runner (LF) must give the same stamp
for (const r of rel) map[r] = crypto.createHash("md5").update(fs.readFileSync(path.join(ROOT, r), "utf8").split(String.fromCharCode(13, 10)).join(String.fromCharCode(10))).digest("hex").slice(0, 10);
const json = JSON.stringify(map);

const idx = path.join(ROOT, "index.html");
let html = fs.readFileSync(idx, "utf8");
// index.html embeds a copy of engine/plan_engine.js (engine/ is not deployed). Keep the copy identical to the file:
// --check fails when they differ, a normal run copies the file in. (The 2026-12-07 engine fix first reached only the file.)
{
  const key = "  function buildCandidates(data, P, o) {", i = html.indexOf(key);
  if (i < 0) { console.error("embedded PlanEngine not found in index.html"); process.exit(2); }
  const s = html.lastIndexOf("<script>", i) + "<script>".length, e = html.indexOf("</script>", i), block = html.slice(s, e);
  const norm = x => x.split(String.fromCharCode(13, 10)).join(String.fromCharCode(10)).replace(/^\n+|\n+$/g, "");
  const eng = norm(fs.readFileSync(path.join(ROOT, "engine/plan_engine.js"), "utf8"));
  if (norm(block) !== eng) {
    if (process.argv.includes("--check")) { console.error("index.html embedded PlanEngine differs from engine/plan_engine.js: run  node scripts/stamp_data.mjs"); process.exit(1); }
    const crlf = block.includes(String.fromCharCode(13, 10)), lead = block.match(/^[\r\n]*/)[0], tail = block.match(/[\r\n]*$/)[0];
    html = html.slice(0, s) + lead + (crlf ? eng.split(String.fromCharCode(10)).join(String.fromCharCode(13, 10)) : eng) + tail + html.slice(e);
    fs.writeFileSync(idx, html);
    console.log("embedded PlanEngine updated from engine/plan_engine.js");
  }
}
// the deploy copy (index.web.html + js/app.<hash>.js) is generated from index.html; same --check / write modes
const web = () => { try { process.stdout.write(execFileSync(process.execPath, [path.join(ROOT, "scripts/build_web.mjs"), ...process.argv.slice(2)], { encoding: "utf8" })); } catch (e) { process.stdout.write(e.stdout || ""); process.stderr.write(e.stderr || ""); process.exit(e.status || 1); } };
const re = /\/\*DV\*\/[\s\S]*?\/\*DVEND\*\//;
if (!re.test(html)) { console.error("stamp markers /*DV*/.../*DVEND*/ not found in index.html"); process.exit(2); }
const next = html.replace(re, () => "/*DV*/" + json + "/*DVEND*/");
if (next === html) { console.log("stamps up to date (" + rel.length + " files)"); web(); process.exit(0); }
if (process.argv.includes("--check")) { console.error("index.html data stamps are OUT OF DATE: run  node scripts/stamp_data.mjs"); process.exit(1); }
fs.writeFileSync(idx, next);
console.log("stamps rewritten (" + rel.length + " files)");
web();
