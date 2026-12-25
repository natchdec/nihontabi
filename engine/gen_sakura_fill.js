"use strict";
// Sakura plans for every trip length (3-15 days) in every month the cherry trees bloom at a hub, where data/hub_<hub>.json has none yet.
// usage: node engine/gen_sakura_fill.js <hub> <out dir> [month]   -> <out dir>/<hub>[_month].json ; then python3 scripts/add_sakura_fill.py <out dir>
// A "sakura day" is a day page listed by hand in engine/sakura_days.json for that month. A plan is kept only when one departure date exists that puts
// EVERY sakura day inside the usual viewing window of its place (JMA full-bloom normals in data/seasons.json, -4/+8 days), so Tokyo's 1 April and
// Hirosaki's 25 April never end up in one 5-day plan. The departure range is stored in plan.bloom (shown in the plan header).
const fs = require("fs"), path = require("path"), PE = require("./plan_engine.js");
const ROOT = path.resolve(__dirname, ".."), DATA = path.join(ROOT, "data"), hub = process.argv[2], OUT = process.argv[3];
const J = f => JSON.parse(fs.readFileSync(path.join(DATA, f), "utf8")), html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const PASSCAT = JSON.parse(html.match(/<script[^>]*id="passcat"[^>]*>([\s\S]*?)<\/script>/)[1]), { PASSWIN, PAIRS, NORTH_ORDER } = PE.TABLES, PF = J("plan_fix.json");
const hubJson = J("hub_" + hub + ".json"), popularity = Object.assign({}, J("popularity.json"), J("popularity_v3.json"));
const data = PE.fromHubFiles({ hubId: hub, hubJson, modules: J("modules.json"), passcat: PASSCAT, passwin: PASSWIN, xpass: J("xpass.json"), popularity, pairs: PAIRS, northOrder: NORTH_ORDER, plans: J("plans.json"), events: J("events.json"), only: PF.only || {}, aiThemes: PF.themes || null });
const SK = JSON.parse(fs.readFileSync(path.join(__dirname, "sakura_days.json"), "utf8")), ST = {}; J("seasons.json").stations.forEach(s => { ST[s.jp] = s; });
const Y = 2027, DAY = 864e5, dt = s => Date.UTC(Y, +s.slice(0, 2) - 1, +s.slice(3)), iso = t => new Date(t).toISOString().slice(5, 10);
const win = id => { const w = SK.w[hub + "/" + id] || SK.w[id]; if (!w) throw new Error("no window for " + hub + "/" + id); if (w.includes("..")) return w.split("..").map(dt);
  const f = ST[w].full, a = [f.r10, f.n].filter(Boolean).map(dt); return [Math.min(...a) - 4 * DAY, Math.max(...a) + 8 * DAY]; };
const isEnd = id => id === "arrival" || id === "departure" || /arrival$|departure$/.test(id);
// departure range (first day) that puts day n of every sakura page inside its window and puts at least half of the trip in the plan's month (or starts in it)
const startRange = (days, mo, sk) => { const m = ["jan", "feb", "mar", "apr", "may"].indexOf(mo); let a = Date.UTC(Y, m, 1) - Math.floor((days.length - 1) / 2) * DAY, b = Date.UTC(Y, m + 1, 0);      // half of the trip may lie in the month before
  days.forEach(d => { if (sk.has(d.mod)) { const [x, z] = win(d.mod); a = Math.max(a, x - (d.n - 1) * DAY); b = Math.min(b, z - (d.n - 1) * DAY); } }); return b - a >= DAY ? [a, b] : null; };
let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const good = (p, mo, sk) => p.days.filter(d => sk.has(d.mod)).length;
const sim = (A, B) => { let i = 0; A.forEach(x => { if (B.has(x)) i++; }); return i / (A.size + B.size - i); };
const out = [], log = [];
for (const mo of (process.argv[4] ? [process.argv[4]] : Object.keys(SK[hub]))) for (let n = 3; n <= 15; n++) {
  const list = SK[hub][mo], sk = new Set(list), free = n - 2, best = [];
  const have = hubJson.hub.plans.filter(p => !p.car && (p.nDays || p.days.length) === n && (p.months || []).includes(mo) && (p.sakura || (p.themes || []).includes("sakura") || /ซากุระ/.test(p.title || "")));
  const haveBest = Math.max(0, ...have.map(p => startRange(p.days.map((d, i) => ({ n: d.n || i + 1, mod: d.mod })), mo, sk) ? good(p, mo, sk) : 0));
  // about two thirds of the free days are sakura days (at most 7): a trip that is only cherry trees means long trains every day and pages whose bloom does not overlap
  let tries = 0; const kmax = Math.min(list.length, 7, free <= 2 ? free : Math.ceil(free * 0.65));
  if (haveBest >= Math.max(1, Math.ceil(kmax * 0.6))) { log.push(`${mo} ${n}d: covered by ${have.length} existing (best ${haveBest} sakura days)`); continue; }
  for (let k = kmax; k >= 1 && !best.length; k--) {
    const seen = new Set();
    for (let a = 0; a < 7; a++) {
      const pool = list.map((id, i) => [id, a === 0 ? i : i * 0.7 + rnd() * list.length]).sort((x, y) => x[1] - y[1]).map(x => x[0]), must = pool.slice(0, k), key = must.slice().sort().join();
      if (seen.has(key)) continue; seen.add(key);
      const w = must.map(win); if (Math.max(...w.map(x => x[0])) - Math.min(...w.map(x => x[1])) > (n - 2) * DAY) continue;      // these never bloom within one trip of this length
      for (const mins of [120, 240]) {
        tries++; let r; try { r = PE.generate({ hub, month: mo, days: n, themes: ["sakura"], mustInclude: must, avoid: list.filter(i => !must.includes(i)), passStrategy: "auto", maxPasses: 2, pace: "normal", maxOneWayMin: mins, allowOvernight: true, noReuse: true }, data); } catch (e) { continue; }
        if (!r || !r.ok || r.days.length !== n) continue;
        const ids = r.days.map(d => d.mod).filter(x => !isEnd(x)); if (new Set(ids).size !== ids.length) continue;      // no place twice
        if (ids.some(i => PF.only && PF.only[i] && !PF.only[i].includes(mo)) || (r.stats.meanMonthScore || 0) < 3) continue;
        const range = startRange(r.days, mo, sk); if (!range) continue;
        const hit = ids.filter(i => sk.has(i)).length, cost = r.cost.withPasses / Math.max(1, n);
        best.push({ k: hit, r, range, ids: new Set(ids), score: hit * 10 + r.stats.meanMonthScore * 3 - cost / 500 + Math.min(4, (range[1] - range[0]) / DAY / 2) }); break;
      }
    }
    best.sort((x, y) => y.score - x.score);
  }
  const top = best.find(b => !out.some(o => o.n === n && o.months[0] !== mo && sim(o.ids, b.ids) >= 0.99)) || best[0];
  if (!top) { log.push(`${mo} ${n}d: NO PLAN (have ${have.length}, ${haveBest} sakura days)`); continue; }
  const need = haveBest < Math.max(1, Math.ceil(top.k * 0.6));
  log.push(`${mo} ${n}d: existing ${have.length} (best ${haveBest}) | new ${top.k}/${free} sakura days${need ? "" : "  -> skip, covered"}  start ${iso(top.range[0])}..${iso(top.range[1])} ¥${Math.round(top.r.cost.withPasses)} tries ${tries}`);
  if (need) out.push({ n, months: [mo], ids: top.ids, r: top.r, range: top.range.map(iso), sk: top.r.days.filter(d => sk.has(d.mod)).map(d => d.mod) });
}
fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, hub + (process.argv[4] ? "_" + process.argv[4] : "") + ".json"), JSON.stringify(out.map(o => ({ n: o.n, month: o.months[0], range: o.range, sakura: o.sk, r: o.r }))));
console.log("== " + hub + " new " + out.length + "\n" + log.join("\n"));
