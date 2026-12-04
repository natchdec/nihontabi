import { fileURLToPath } from "node:url";
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module";
const ROOT = process.env.NIHON_ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const MIME = { ".html": "text/html; charset=utf-8", ".json": "application/json", ".js": "text/javascript", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml" };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split("?")[0]); if (p.endsWith("/")) p += "index.html";
  const f = path.join(ROOT, p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const BASE = `http://127.0.0.1:${server.address().port}`;
const pp = createRequire((process.env.PUPPETEER_BASE || process.cwd()).replace(/[\\/]*$/, "/"))("puppeteer-core");
const b = await pp.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/chromium", headless: "new", protocolTimeout: 240000, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"], defaultViewport: { width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true } });
const sl = ms => new Promise(r => setTimeout(r, ms));
const TH = /[ก-ฺเ-๛][ก-ฺเ-๛ะ-์\s\w·,.()'’%/–~-]{0,60}/g;




const W = +(process.argv[2] || 390); const hubs = (process.argv[3] || "tokyo,osaka,nagoya,sendai,fukuoka,sapporo,okinawa").split(",");
let bad = 0;
const audit = async (pg, tag) => { const r = await pg.evaluate(() => { const de = document.documentElement, vw = de.clientWidth; const over = [...document.querySelectorAll("body *")].filter(e => { const b = e.getBoundingClientRect(); if (!(b.width > 0 && b.right > vw + 1)) return false; for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o === "auto" || o === "scroll" || o === "hidden") return false; } return getComputedStyle(e).position !== "fixed"; }).slice(0, 4).map(e => e.tagName + "." + String(e.className || "").slice(0, 24) + " r=" + Math.round(e.getBoundingClientRect().right) + " " + String(e.innerText || "").slice(0, 20)); return over.length ? { sw: de.scrollWidth, vw, over } : null; }); if (r) { bad++; console.log("OVERFLOW", tag, JSON.stringify(r)); } };
for (const hub of hubs) {
  const pg = await b.newPage(); await pg.setViewport({ width: W, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  await pg.evaluateOnNewDocument(() => { try { localStorage.setItem("jp:theme", "dark"); } catch (e) { } });
  await pg.goto(`${BASE}/?hub=${hub}`, { waitUntil: "domcontentloaded", timeout: 120000 }); await sl(4500);
  const click = (sel, i = 0) => pg.evaluate((s, i) => { const e = document.querySelectorAll(s)[i]; if (e) { e.click(); return true; } return false; }, sel, i);
  for (const t of ["pick", "lib", "season", "px", "info", "trip"]) { await click(`.tab[data-tab="${t}"]`); await sl(1200); await audit(pg, `${hub}/${t}`); }
  await click('.tab[data-tab="pick"]'); await sl(500); await click('[data-act="open"]'); await sl(1500);
  for (const k of ["money", "prep", "stay", "days"]) { await click(`[data-act="ptab"][data-v="${k}"]`); await sl(600); await audit(pg, `${hub}/plan-${k}`); }
  await click('[data-act="useplan"]'); await sl(1800); await audit(pg, `${hub}/trip-days`);
  for (const k of ["money", "prep"]) { await click(`[data-act="ttab"][data-v="${k}"]`); await sl(600); await audit(pg, `${hub}/trip-${k}`); }
  await pg.close();
}
console.log("width", W, "overflowing views:", bad); await b.close(); server.close();
