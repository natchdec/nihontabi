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


const clipped = async (pg, tag) => { const r = await pg.evaluate(() => { const out = []; for (const e of document.querySelectorAll("#app *")) { const b = e.getBoundingClientRect(); if (b.width === 0 || b.height === 0) continue; let hidden = null; for (let p = e.parentElement; p && p.id !== "app"; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o === "auto" || o === "scroll") { hidden = null; break; } if (!hidden && (o === "hidden" || o === "clip")) hidden = p; } if (!hidden) continue; const pb = hidden.getBoundingClientRect(); if (b.right > pb.right + 2 && (e.innerText || "").trim().length > 2 && getComputedStyle(e).position !== "absolute") out.push(e.tagName + "." + String(e.className || "").slice(0, 22) + " over=" + Math.round(b.right - pb.right) + " in " + hidden.tagName + "." + String(hidden.className || "").slice(0, 18) + " | " + (e.innerText || "").trim().slice(0, 26).split(String.fromCharCode(10))[0]); } return out.slice(0, 5); }); if (r.length) console.log("CLIPPED", tag, JSON.stringify(r)); return r.length; };
let cbad = 0;
for (const hub of (process.argv[3] || "tokyo,osaka,nagoya,sendai,fukuoka,sapporo,okinawa").split(",")) {
  const pg = await b.newPage(); await pg.setViewport({ width: +(process.argv[2] || 390), height: 844, isMobile: true, hasTouch: true });
  await pg.goto(`${BASE}/?hub=${hub}`, { waitUntil: "domcontentloaded", timeout: 120000 }); await sl(4500);
  const click = (sel, i = 0) => pg.evaluate((s, i) => { const e = document.querySelectorAll(s)[i]; if (e) { e.click(); return true; } return false; }, sel, i);
  for (const t of ["pick", "lib", "season", "px", "info", "trip"]) { await click(`.tab[data-tab="${t}"]`); await sl(900); cbad += await clipped(pg, `${hub}/${t}`); }
  for (const idx of [0, 6, 14]) {
    await click('.tab[data-tab="pick"]'); await sl(400); await click('[data-act="open"]', idx); await sl(1400);
    for (const k of ["money", "prep", "stay", "days"]) { await click(`[data-act="ptab"][data-v="${k}"]`); await sl(500); cbad += await clipped(pg, `${hub}/plan${idx}-${k}`); }
  }
  await click('[data-act="useplan"]'); await sl(1500); cbad += await clipped(pg, `${hub}/trip-days`);
  for (const k of ["money", "prep"]) { await click(`[data-act="ttab"][data-v="${k}"]`); await sl(500); cbad += await clipped(pg, `${hub}/trip-${k}`); }
  await pg.close();
}
console.log("views with clipped content:", cbad); await b.close(); server.close();
