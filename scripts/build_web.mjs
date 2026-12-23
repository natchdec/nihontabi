// Builds the deploy copy of the page: index.web.html (what visitors get) + js/app.<hash>.js (the big inline app script, moved out).
// index.html stays the single source that all tools read; this file is generated from it and committed.
// Why: an external, content-hashed script can be cached by the browser (file AND compiled code), an inline one cannot.
//   node scripts/build_web.mjs          rewrite index.web.html and js/app.<hash>.js (run by stamp_data.mjs)
//   node scripts/build_web.mjs --check  exit 1 when they are out of date (run by stamp_data.mjs --check)
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHECK = process.argv.includes("--check");
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const MIN = 50000; // only the big plain classic scripts (PlanEngine copy + app) are moved out; small ones and JSON blocks stay inline
const blocks = [];
for (let i = 0; ;) {
  const s = html.indexOf("<script>", i); if (s < 0) break;
  const e = html.indexOf("</script>", s); if (e < 0) { console.error("unclosed <script> in index.html"); process.exit(2); }
  if (e - s > MIN) blocks.push([s, e + "</script>".length, html.slice(s + "<script>".length, e)]);
  i = e + 9;
}
if (blocks.length !== 2) { console.error("expected 2 big inline scripts (PlanEngine + app) in index.html, found " + blocks.length); process.exit(2); }
if (html.slice(blocks[0][1], blocks[1][0]).trim() !== "") { console.error("the two big scripts are no longer adjacent: adapt scripts/build_web.mjs"); process.exit(2); }
if (blocks[1][2].includes("document.currentScript")) { console.error("app script uses document.currentScript: it cannot be moved out"); process.exit(2); }
const code = blocks[0][2].replace(/^[\r\n]+/, "") + "\n;\n" + blocks[1][2].replace(/^[\r\n]+/, "");
const hash = crypto.createHash("md5").update(code.split("\r\n").join("\n")).digest("hex").slice(0, 10);
const name = `app.${hash}.js`;
const page = html.slice(0, blocks[0][0]) + `<script src="/js/${name}" charset="utf-8"></script>` + html.slice(blocks[1][1]);
// Content-Security-Policy for scripts: our own files, the inline scripts of this very page (by hash) and the services in use; an injected <script> or onclick= does not run.
// A new outside script host must be added here, or the browser blocks it. Styles, images and data requests are not restricted.
const HOSTS = ["https://www.gstatic.com", "https://apis.google.com", "https://www.googletagmanager.com"]; // Firebase SDK, Google sign-in, Analytics
const hashes = [...page.matchAll(/<script(?: type="module")?>([\s\S]*?)<\/script>/g)].map(m => "'sha256-" + crypto.createHash("sha256").update(m[1].replace(/\r\n?/g, "\n")).digest("base64") + "'");
const csp = `<meta http-equiv="Content-Security-Policy" content="script-src 'self' ${[...new Set(hashes)].join(" ")} ${HOSTS.join(" ")}; worker-src 'self' blob:; object-src 'none'; base-uri 'self'">`;
if ((page.match(/<meta charset=utf8>/g) || []).length !== 1) { console.error("<meta charset=utf8> not found once: the security policy has no place"); process.exit(2); }
const web = page.replace("<meta charset=utf8>", () => "<meta charset=utf8>" + csp);

const jsDir = path.join(ROOT, "js"), wf = path.join(ROOT, "index.web.html"), vf = path.join(ROOT, "version.json"), ver = JSON.stringify({ app: name }) + "\n"; // version.json: the page compares its own build with this to reload a stale tab
const olds = fs.existsSync(jsDir) ? fs.readdirSync(jsDir).filter(f => /^app\.[0-9a-f]{10}\.js$/.test(f)) : [];
const same = fs.existsSync(wf) && fs.readFileSync(wf, "utf8") === web && fs.existsSync(path.join(jsDir, name)) && fs.readFileSync(path.join(jsDir, name), "utf8") === code && olds.length === 1 && fs.existsSync(vf) && fs.readFileSync(vf, "utf8") === ver;
if (same) { console.log("index.web.html and js/" + name + " up to date"); process.exit(0); }
if (CHECK) { console.error("index.web.html / js/app.*.js are OUT OF DATE: run  node scripts/stamp_data.mjs"); process.exit(1); }
fs.mkdirSync(jsDir, { recursive: true });
fs.writeFileSync(path.join(jsDir, name), code);
for (const f of olds) if (f !== name) fs.unlinkSync(path.join(jsDir, f));
fs.writeFileSync(wf, web);
fs.writeFileSync(vf, ver);
console.log("wrote index.web.html and js/" + name + " (" + Math.round(code.length / 1024) + " KB script moved out of the page)");
