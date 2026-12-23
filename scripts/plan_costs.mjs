// Travel cost of every generated plan, with the page's own engine (index.html) and today's fares/coverage. Prints JSON for scripts/recost_gen_plans.py.
// node scripts/plan_costs.mjs > out.json      out = { planId: { base, total, own: [{name,price,start,end,days:[..],val}], best: {total, set:[name]} } }
import fs from "node:fs"; import { fileURLToPath } from "node:url"; import path from "node:path";
const R = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), H = fs.readFileSync(path.join(R, "index.html"), "utf8"), J = f => JSON.parse(fs.readFileSync(path.join(R, f), "utf8"));
const a = H.indexOf("(function (root, factory) {"), m = { exports: {} }; new Function("module", "exports", H.slice(a, H.indexOf("</script>", a)))(m, m.exports); const PE = m.exports;
const emb = id => { const t = `<script type="application/json" id="${id}">`, i = H.indexOf(t); if (i < 0) return []; return JSON.parse(H.slice(i + t.length, H.indexOf("</script>", i))); };
const i0 = H.indexOf("const PASSWIN = ") + 16; let d = 0, j = i0; for (; ; j++) { if (H[j] === "{") d++; if (H[j] === "}" && --d === 0) break; }
const passwin = JSON.parse(H.slice(i0, j + 1)), passcat = emb("passcat"), xp = emb("xpass"), out = {};
// cheap = the cheapest set of passes for these days, for scripts/best_gen_passes.py
const w1 = w => ({ id: w.id, name: w.name, L: w.L, price: w.price, start: w.s + 1, end: w.e, days: w.days, val: w.val, gain: w.gain }), pick = t => ({ total: t.cheap.total, set: t.cheap.set.map(w1) });
for (const h of ["tokyo", "osaka", "nagoya", "fukuoka", "sapporo", "sendai", "okinawa"]) {
  const hub = J(`data/hub_${h}.json`), D = PE.fromHubFiles({ hubId: h, hubJson: hub, modules: h === "tokyo" ? J("data/modules.json") : null, passcat, passwin, xpass: Array.isArray(xp) ? xp : xp.passes || [] });
  for (const p of hub.hub.plans) { if (!p.gen || p.car) continue; const ids = p.days.map(x => x.mod); if (ids.some(x => !D.MOD[x])) { out[p.id] = { skip: ids.filter(x => !D.MOD[x]) }; continue; }
    const own = (p.passes || []).filter(q => q.adult).map(q => { const w = String(q.days).match(/D(\d+)(?:\s*[–-]\s*D(\d+))?/) || [], id = (p.passes || []).filter(z => z.adult).length === (p.xpass || []).length ? p.xpass[(p.passes || []).filter(z => z.adult).indexOf(q)] : (p.xpass || []).find(x => { const c = passcat.find(y => y.id === x); return c && (q.name.indexOf(c.n.replace(/\s*[(/].*$/, "")) === 0 || q.name.replace(/\s*\d+ วัน$/, "") === PE.listPassOptions(h, D).find(o => o.id === x)?.name); }); return { name: q.name, id, price: q.adult, start: +w[1], end: +(w[2] || w[1]) }; });
    const t = PE.passTable(ids, D, own); out[p.id] = { hub: h, base: t.base, total: t.own ? t.own.total : t.base, own: t.own ? t.own.list : [], best: pick(t) }; } }
process.stdout.write(JSON.stringify(out));
