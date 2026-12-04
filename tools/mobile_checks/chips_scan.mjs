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
const b = await pp.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/chromium", headless: "new", protocolTimeout: 240000, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"], defaultViewport: { width: 390, height: 844, isMobile: true, hasTouch: true } });
const sl = ms => new Promise(r => setTimeout(r, ms));
const hubs = (process.argv[2] || "tokyo,osaka").split(",");
const seen = new Map();
const scan = async (pg, where) => {
  const r = await pg.evaluate(() => {
    const out = [];
    for (const c of document.querySelectorAll("#app .chips, #app .seg, #app .opts, #app .ptabs")) {
      const bs = [...c.querySelectorAll(":scope > button[data-act]")]; if (bs.length < 5) continue;
      const acts = [...new Set(bs.map(x => x.dataset.act))]; const pressed = bs.filter(x => x.getAttribute("aria-pressed") === "true").length;
      out.push({ cls: c.className.slice(0, 16), n: bs.length, acts: acts.join(","), pressed, sample: bs.slice(0, 3).map(x => x.textContent.trim().slice(0, 12)).join("/"), visible: !!c.offsetParent });
    }
    return out;
  });
  for (const x of r) { if (!x.visible) continue; const key = x.acts + "|" + x.cls; if (!seen.has(key)) seen.set(key, { ...x, where: [] }); const e = seen.get(key); if (!e.where.includes(where)) e.where.push(where); }
};
for (const hub of hubs) {
  const pg = await b.newPage();
  await pg.goto(`${BASE}/?hub=${hub}`, { waitUntil: "domcontentloaded", timeout: 120000 }); await sl(4500);
  const click = (sel, i = 0) => pg.evaluate((s, i) => { const e = document.querySelectorAll(s)[i]; if (e) { e.click(); return true; } return false; }, sel, i);
  for (const t of ["pick", "lib", "season", "px", "info"]) { await click(`.tab[data-tab="${t}"]`); await sl(1000); await scan(pg, `${hub}/${t}`);
    if (t === "info") for (const k of ["phr", "pass", "more"]) { await click(`[data-act="itab"][data-v="${k}"]`); await sl(500); await scan(pg, `${hub}/info-${k}`); } }
  await click('.tab[data-tab="pick"]'); await sl(400); await click('[data-act="pgo"]'); await sl(300); await click('[data-act="open"]', 3); await sl(1300);
  for (const k of ["money", "prep", "stay", "days"]) { await click(`[data-act="ptab"][data-v="${k}"]`); await sl(500); await scan(pg, `${hub}/plan-${k}`); }
  await click('[data-act="useplan"]'); await sl(1500); await scan(pg, `${hub}/trip-days`);
  for (const k of ["money", "prep"]) { await click(`[data-act="ttab"][data-v="${k}"]`); await sl(600); await scan(pg, `${hub}/trip-${k}`); }
  await pg.close();
}
for (const [k, v] of seen) console.log(v.acts.padEnd(34), "n=" + v.n, "pressed=" + v.pressed, v.cls.padEnd(14), "e.g. " + v.sample, "|", v.where.slice(0, 3).join(","));
await b.close(); server.close();
