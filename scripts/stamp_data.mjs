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

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const STAMPED = /^(hub_[a-z]+|modules|plans|i18n_en|car_geo|car_rules|photos|aerial|events|xpass|flowers|plan_text|plan_fix)\.json$/;
const rel = [];
for (const f of fs.readdirSync(path.join(ROOT, "data")).sort()) if (STAMPED.test(f)) rel.push("data/" + f);
if (fs.existsSync(path.join(ROOT, "data/en"))) for (const f of fs.readdirSync(path.join(ROOT, "data/en")).sort()) if (f.endsWith(".json")) rel.push("data/en/" + f);
const map = {};
// line endings are normalised: a Windows checkout (CRLF) and the Linux runner (LF) must give the same stamp
for (const r of rel) map[r] = crypto.createHash("md5").update(fs.readFileSync(path.join(ROOT, r), "utf8").split(String.fromCharCode(13, 10)).join(String.fromCharCode(10))).digest("hex").slice(0, 10);
const json = JSON.stringify(map);

const idx = path.join(ROOT, "index.html");
const html = fs.readFileSync(idx, "utf8");
const re = /\/\*DV\*\/[\s\S]*?\/\*DVEND\*\//;
if (!re.test(html)) { console.error("stamp markers /*DV*/.../*DVEND*/ not found in index.html"); process.exit(2); }
const next = html.replace(re, () => "/*DV*/" + json + "/*DVEND*/");
if (next === html) { console.log("stamps up to date (" + rel.length + " files)"); process.exit(0); }
if (process.argv.includes("--check")) { console.error("index.html data stamps are OUT OF DATE: run  node scripts/stamp_data.mjs"); process.exit(1); }
fs.writeFileSync(idx, next);
console.log("stamps rewritten (" + rel.length + " files)");
