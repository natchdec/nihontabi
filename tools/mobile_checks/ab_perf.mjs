import { fileURLToPath } from "node:url";
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import zlib from "node:zlib"; import { createRequire } from "node:module";
const ROOT = process.env.NIHON_ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SCR = (process.env.OLD_INDEX_DIR || "/tmp") + "/";
const MIME = { ".html": "text/html; charset=utf-8", ".json": "application/json", ".js": "text/javascript", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json" };
const cache = new Map();
const mk = indexFile => {
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split("?")[0]); if (p.endsWith("/")) p += "index.html";
    const f = p === "/index.html" ? indexFile : path.join(ROOT, p);
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
    const ext = path.extname(f), text = /\.(html|json|js|svg|webmanifest)$/.test(ext);
    const h = { "content-type": MIME[ext] || "application/octet-stream", "cache-control": p === "/index.html" ? "no-cache" : "public, max-age=31536000, immutable" };
    if (text && /\bbr\b/.test(req.headers["accept-encoding"] || "")) { let b = cache.get(f); if (!b) { b = zlib.brotliCompressSync(fs.readFileSync(f), { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }); cache.set(f, b); } res.writeHead(200, { ...h, "content-encoding": "br", "content-length": b.length }); res.end(b); }
    else { res.writeHead(200, h); fs.createReadStream(f).pipe(res); }
  });
  return new Promise(r => srv.listen(0, "127.0.0.1", () => r({ srv, base: `http://127.0.0.1:${srv.address().port}` })));
};
const A = await mk(SCR + "index_old.html"), B = await mk(process.env.NEW_INDEX || (ROOT + "/index.html"));
const pp = createRequire((process.env.PUPPETEER_BASE || process.cwd()).replace(/[\\/]*$/, "/"))("puppeteer-core");
const b = await pp.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/chromium", headless: "new", protocolTimeout: 300000, args: ["--no-sandbox"], defaultViewport: { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } });
const sl = ms => new Promise(r => setTimeout(r, ms));
async function once(base, hub) {
  const ctx = await b.createBrowserContext(); if (process.env.WARM) { const w = await ctx.newPage(); await w.goto(`${base}/?hub=${hub}`, { waitUntil: "load", timeout: 240000 }).catch(() => { }); await sl(4000); await w.close(); await sl(1500); } /* WARM=1: measure a repeat visit (HTTP + code cache filled) */ const pg = await ctx.newPage(); const cdp = await pg.createCDPSession();
  await cdp.send("Network.enable"); await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 }); await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await pg.evaluateOnNewDocument(() => { window.__t = { lt: [] }; try { new PerformanceObserver(l => { for (const e of l.getEntries()) window.__t.lt.push(Math.round(e.duration)); }).observe({ type: "longtask", buffered: true }); } catch (e) { } try { new PerformanceObserver(l => { for (const e of l.getEntries()) window.__t[e.name] = Math.round(e.startTime); }).observe({ type: "paint", buffered: true }); } catch (e) { } });
  const t0 = Date.now();
  await pg.goto(`${base}/?hub=${hub}`, { waitUntil: "domcontentloaded", timeout: 240000 });
  await pg.waitForFunction(() => document.querySelector("#app .hero, #app .pgrp"), { timeout: 240000 }).catch(() => { });
  const ready = Date.now() - t0; await sl(1200);
  const m = await pg.evaluate(() => window.__t); const lt = m.lt || [];
  await ctx.close();
  return { ready, fcp: m["first-contentful-paint"] || 0, lt: lt.reduce((a, x) => a + x, 0), max: Math.max(0, ...lt) };
}
const med = a => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const N = +(process.argv[3] || 4), hub = process.argv[2] || "tokyo";
const R = { old: [], new: [] };
for (let i = 0; i < N; i++) { for (const [k, base] of (i % 2 ? [["new", B.base], ["old", A.base]] : [["old", A.base], ["new", B.base]])) { const r = await once(base, hub); R[k].push(r); console.log(`run ${i + 1} ${k.padEnd(3)} ready ${r.ready} ms | FCP ${r.fcp} | longtasks ${r.lt} ms (max ${r.max})`); } }
for (const k of ["old", "new"]) console.log(`MEDIAN ${k.padEnd(3)} (${hub}) ready ${med(R[k].map(x => x.ready))} ms | FCP ${med(R[k].map(x => x.fcp))} | longtask sum ${med(R[k].map(x => x.lt))} ms | max ${med(R[k].map(x => x.max))} ms`);
A.srv.close(); B.srv.close(); await b.close();
