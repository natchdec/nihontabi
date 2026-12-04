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
const b = await pp.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/chromium", headless: "new", protocolTimeout: 240000, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"], defaultViewport: { width: +(process.env.W || 390), height: 844, isMobile: +(process.env.W || 390) < 700, hasTouch: +(process.env.W || 390) < 700 } });
const sl = ms => new Promise(r => setTimeout(r, ms));
const hubs = (process.argv[2] || "tokyo").split(",");
const found = new Map();
const scan = async (pg, where) => {
  const r = await pg.evaluate(() => {
    const lum = c => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(",").map(x => parseFloat(x)); if (p.length > 3 && p[3] < 0.5) return null; const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(p[0]) + 0.7152 * f(p[1]) + 0.0722 * f(p[2]); };
    const out = [];
    for (const e of document.querySelectorAll("#app *, header.top, .tabbar .inner")) {
      const r = e.getBoundingClientRect(); if (r.width < 60 || r.height < 24) continue;
      const cs = getComputedStyle(e); let l = lum(cs.backgroundColor); let gradDark = false;
      if (cs.backgroundImage && cs.backgroundImage.startsWith("linear-gradient")) { const cols = cs.backgroundImage.match(/rgba?\([^)]+\)/g) || []; const ls = cols.map(lum).filter(x => x !== null); if (ls.length && Math.max(...ls) < 0.2) gradDark = true; }
      if ((l !== null && l < 0.2) || gradDark) { if (e.tagName === "IMG" || e.closest("canvas, .maplibregl-map, svg, figure.pic, .rmc, .smc, .btn.pri, .chip[aria-pressed=true], .tab[aria-selected=true], .dchip, .st-time, .ph .cover, .pcard-img, .cover")) continue; out.push({ tag: e.tagName, cls: String(e.className).slice(0, 40), w: Math.round(r.width), h: Math.round(r.height), bg: gradDark ? "gradient" : cs.backgroundColor, txt: (e.innerText || "").trim().slice(0, 30).split(String.fromCharCode(10))[0] }); }
    }
    return out.slice(0, 40);
  });
  for (const x of r) { const key = x.tag + "." + x.cls; if (!found.has(key)) found.set(key, { ...x, where: [] }); const e = found.get(key); if (!e.where.includes(where)) e.where.push(where); }
};
for (const hub of hubs) {
  const pg = await b.newPage();
  await pg.evaluateOnNewDocument(() => { try { localStorage.setItem("jp:theme", "light"); } catch (e) { } });
  await pg.goto(`${BASE}/?hub=${hub}`, { waitUntil: "domcontentloaded", timeout: 120000 }); await sl(4500);
  const click = (sel, i = 0) => pg.evaluate((s, i) => { const e = document.querySelectorAll(s)[i]; if (e) { e.click(); return true; } return false; }, sel, i);
  for (const t of ["pick", "lib", "season", "px", "info", "trip"]) { await click(`.tab[data-tab="${t}"]`); await sl(1200); await scan(pg, `${hub}/${t}`);
    if (t === "info") for (const k of ["phr", "pass", "more"]) { await click(`[data-act="itab"][data-v="${k}"]`); await sl(500); await scan(pg, `${hub}/info-${k}`); } }
  await click('.tab[data-tab="pick"]'); await sl(400); await click('[data-act="pgo"]'); await sl(300); await click('[data-act="open"]', 3); await sl(1400);
  for (const k of ["money", "prep", "stay", "days"]) { await click(`[data-act="ptab"][data-v="${k}"]`); await sl(600); await scan(pg, `${hub}/plan-${k}`); }
  await click('[data-act="useplan"]'); await sl(1500); await scan(pg, `${hub}/trip-days`);
  for (const k of ["money", "prep"]) { await click(`[data-act="ttab"][data-v="${k}"]`); await sl(600); await scan(pg, `${hub}/trip-${k}`); }
  await pg.close();
}
for (const [k, v] of found) console.log(k.padEnd(44), v.w + "x" + v.h, v.bg.slice(0, 26).padEnd(26), "|", v.txt, "|", v.where.slice(0, 3).join(","));
await b.close(); server.close();
