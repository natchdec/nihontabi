// Generated plans must not go to the same places on two days. Finds the days that repeat (the same day page twice, or two pages that share 2+ stops
// within 80 m) and picks another day page for one of them, with the page's own engine rules (month score, season, theme, distance, pass coverage).
// node scripts/pick_repeat_days.mjs > picks.json && python3 scripts/apply_repeat_days.py picks.json      then the fare loop in recost_gen_plans.py
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const R = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), J = f => JSON.parse(fs.readFileSync(path.join(R, f), "utf8")), H = fs.readFileSync(path.join(R, "index.html"), "utf8");
const src = fs.readFileSync(path.join(R, "engine/plan_engine.js"), "utf8").replace("_internal: {", "_internal: { normalizeOpts, buildCandidates, redundant, areaPenalty,"), mod = { exports: {} };
new Function("module", "exports", src)(mod, mod.exports); const PE = mod.exports, I = PE._internal;
const emb = id => { const t = `<script type="application/json" id="${id}">`, i = H.indexOf(t); return JSON.parse(H.slice(i + t.length, H.indexOf("</script>", i))); };
const passcat = emb("passcat"), xp = emb("xpass"), passwin = PE.TABLES.PASSWIN, FIX = J("data/plan_fix.json"), POP = (() => { const i = H.indexOf("const POPULARITY = ") + 19; let d = 0, j = i; for (; ; j++) { if (H[j] === "{") d++; if (H[j] === "}" && --d === 0) break; } return JSON.parse(H.slice(i, j + 1)); })(), out = {}, stat = {};
// pages an AI-written title or tagline refers to without their name
const PT = J("data/plan_text.json"), AIN = { "rainy-day-indoor-okinawa": /ฝน|ในร่ม/, "sapporo-ekimae-indoor-day": /ในร่ม|ใต้ดิน/, "sapporo-sakura-hokkaido-shrine": /ซากุระ/ },
  KEEP = new Set(["sendai-g-30858"]) /* the Tanabata festival on two of its three days; no other page fits the theme, and the page labels the shared stops */;
const gps = s => { const m = /^\s*(-?\d+\.\d+),\s*(-?\d+\.\d+)/.exec(String(s.gps || "")); return m && [+m[1], +m[2]]; }, SKIP = /→|สถานี|Station|駅|สนามบิน|Airport|โรงแรม|Hotel|กลับ|พักที่|Terminal|ターミナル/;
const km = (a, b) => 111.2 * Math.hypot(a[0] - b[0], (a[1] - b[1]) * Math.cos(a[0] * Math.PI / 180));
const MO = { "ม.ค.": "jan", "ก.พ.": "feb", "มี.ค.": "mar", "เม.ย.": "apr", "พ.ค.": "may", "มิ.ย.": "jun", "ก.ค.": "jul", "ส.ค.": "aug", "ก.ย.": "sep", "ต.ค.": "oct", "พ.ย.": "nov", "ธ.ค.": "dec" };
const moOf = d => MO[(/^เดือน(\S+?\.\S*\.|\S+?\.) /.exec(d.season || "") || [])[1]];
for (const h of ["tokyo", "osaka", "nagoya", "fukuoka", "sapporo", "sendai", "okinawa"]) {
  const hub = J(`data/hub_${h}.json`), D = PE.fromHubFiles({ hubId: h, hubJson: hub, modules: h === "tokyo" ? J("data/modules.json") : null, passcat, passwin, xpass: Array.isArray(xp) ? xp : xp.passes || [], plans: h === "tokyo" ? J("data/plans.json") : null, only: FIX.only, aiThemes: FIX.themes, popularity: POP });
  const P = I.prep(D), gen = hub.hub.plans.filter(p => p.gen && !p.car), S = stat[h] = { bad: 0, fixed: 0, left: 0, dYen: 0 };
  const pts = {}; Object.values(D.MOD).forEach(m => { pts[m.id] = ((m.day && m.day.stops) || []).filter(s => gps(s) && !SKIP.test(String(s.name))).map(gps); });
  const share = (a, b) => pts[a].filter(x => pts[b].some(y => km(x, y) < 0.08)).length, clash = (a, b) => a === b || share(a, b) >= 2;
  // day texts exist (in both languages) for the page/month pairs other plans already use; the name used in titles comes from the warnings
  const text = {}, name = {}, sig = new Set(), key = (ids, p) => ids.slice().sort().join(",") + "|" + p.months.join() + "|" + (p.xpass || []).join();
  gen.forEach(p => { sig.add(key(p.days.map(d => d.mod), p)); p.days.forEach((d, i) => { const mo = moOf(d); if (mo) text[d.mod + "|" + mo] = d.season; (p.warnings || []).forEach(w => { const m = new RegExp("^วันที่ " + (i + 1) + " (.+?): ").exec(w); if (m) name[d.mod] = m[1]; }); }); });
  const candCache = {};
  for (const p of gen) {
    const ids = p.days.map(d => d.mod), N = ids.length; if (ids.some(x => !D.MOD[x])) continue;
    const mids = [...ids.keys()].filter(i => moOf(p.days[i])), pairs = () => { const r = []; mids.forEach((i, a) => mids.slice(a + 1).forEach(j => { if (clash(ids[i], ids[j])) r.push([i, j]); })); return r; };
    if (!pairs().length || KEEP.has(p.id)) continue; S.bad++;
    const themes = (FIX.relabel || {})[p.id] || p.themes || [], serve = (id, mo) => themes.some(t => (FIX.themes[id] || []).includes(t)) && (!FIX.only[id] || FIX.only[id].includes(mo));
    const own = (p.passes || []).filter(q => q.adult).map((q, k) => { const w = /D(\d+)(?:\s*[–-]\s*D(\d+))?/.exec(String(q.days)) || []; return { id: (p.xpass || [])[k], name: q.name, price: q.adult, start: +w[1], end: +(w[2] || w[1]) }; }).filter(q => q.id && q.start);
    const cost = x => { const t = PE.passTable(x, D, own, P); return t.own ? t.own.total : t.base; }, ch = {}; let guard = 0;
    while (pairs().length && guard++ < 8) {
      const all = pairs(), [i, j] = all[0], c0 = cost(ids), titled = k => { const n = name[ids[k]]; return (n && p.title.includes(n)) || (AIN[ids[k]] && AIN[ids[k]].test(((PT[p.id] || {}).th || {}).title + ((PT[p.id] || {}).th || {}).tagline)); }; let best = null;
      // which of the two days stays: the one the title names, then the page of a festival or season
      const fest = k => !!FIX.only[ids[k]], spots = ids[i] === ids[j] ? [j] : titled(i) !== titled(j) && ids[titled(i) ? i : j] !== "hakata-old-town" ? [titled(i) ? j : i] : fest(i) !== fest(j) ? [fest(i) ? j : i] : [j, i];
      for (const k of spots) {
        const mo = moOf(p.days[k]), o = { hub: h, month: mo, days: N, themes, strategy: "none" }, ck = mo + N + themes.join(), cs = candCache[ck] || (candCache[ck] = I.buildCandidates(D, P, I.normalizeOpts(o, D).o).cands);
        const rest = mids.filter(x => x !== k), long = x => { const m = D.MOD[ids[x]]; return m && m.kind !== "city" && ((m.fromHub || m.fromUeno || {}).minutes || 0) >= 120; };
        const need = Math.min(0.6 * mids.length, mids.filter(x => serve(ids[x], mo)).length), have = rest.filter(x => serve(ids[x], mo)).length;
        for (const strict of [1, 0, -1]) { if (strict < 1 && best) break; /* -1: nothing else fits, so the theme is not required, one shared stop is allowed (the page labels it) and the trip may cost more */ for (const c of cs) {
          if (!text[c.id + "|" + mo] || c.m.overnight || c.s < 3 || rest.some(x => ids[x] === c.id || share(ids[x], c.id) > (strict < 0 ? 1 : 0) || strict >= 0 && I.redundant(P, { id: c.id, city: c.city, pos: c.pos, away: c.away }, { id: ids[x], city: D.MOD[ids[x]].kind === "city", pos: P.pos[ids[x]] || null, away: D.MOD[ids[x]].away || null }))) continue;
          if (p.months.some(q => ((c.m.months || {})[q] || {}).score < 3 || (FIX.only[c.id] && !FIX.only[c.id].includes(q)))) continue;
          if (have + (serve(c.id, mo) ? 1 : 0) < (strict < 0 ? 0 : strict ? ((FIX.relabel || {})[p.id] && themes.length === 2 ? 0.75 : 0.6) * mids.length : need) - 1e-9) continue;
          const nx = ids.slice(); nx[k] = c.id; const dy = cost(nx) - c0, nearLong = [k - 1, k + 1].filter(long).length; if (dy > (strict < 0 ? 20000 : 6000)) continue;
          const v = c.q * I.areaPenalty(P, c, rest.map(x => ({ c: { id: ids[x], city: D.MOD[ids[x]].kind === "city", pos: P.pos[ids[x]] || null } }))) * (c.long ? (nearLong ? 0.35 : 0.6) : c.mins <= 45 ? 1.2 : c.mins <= 75 ? 1 : 0.8) - dy / 2500 - (sig.has(key(nx, p)) ? 8 : 0);
          if (!best || v > best.v || (v === best.v && c.id < best.id)) best = { v, k, id: c.id, dy, mo };
        } }
      }
      if (!best) break;
      ids[best.k] = best.id; ch[best.k + 1] = { mod: best.id, mo: best.mo }; S.dYen += best.dy;
    }
    if (pairs().length) S.left++; else S.fixed++;
    sig.add(key(ids, p));
    if (Object.keys(ch).length) out[p.id] = { days: ch, left: pairs().length };
    else out[p.id] = { days: {}, left: pairs().map(([a, b]) => ids[a] + "+" + ids[b]) };
  }
}
console.error(JSON.stringify(stat)); process.stdout.write(JSON.stringify(out));
