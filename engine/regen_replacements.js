"use strict";
// Rebuild replacements for the generated plans deleted on 2026-12-07 (docs/ai_pilot/deleted_plans.json), with the fixed engine.
// For every deleted plan: same hub, same length, same theme(s) (from its title), each of its months; keep a candidate only when
// it uses no module outside its "only" months, at least 60% of its days serve the theme (theme plans), the mean month score is >= 3,
// and it does not repeat an existing plan (same length and month, >= 50% the same places). One replacement per deleted plan at most.
// usage: node engine/regen_replacements.js            -> docs/ai_pilot/replacements_<hub>.json (ids <hub>-r-NNN); then
//        python scripts/audit_gen_plans.py --add-replacements  appends them to data/hub_<hub>.json
//        node engine/regen_replacements.js --dry      -> only prints what it would add
const fs = require("fs"), path = require("path"), cp = require("child_process");
const PE = require("./plan_engine.js");
const ROOT = path.resolve(__dirname, ".."), DATA = path.join(ROOT, "data");
const readJ = f => JSON.parse(fs.readFileSync(path.join(DATA, f), "utf8"));
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const PASSCAT = JSON.parse(html.match(/<script[^>]*id="passcat"[^>]*>([\s\S]*?)<\/script>/)[1]);
const PASSWIN = JSON.parse(html.match(/const PASSWIN = (\{.*?\});\r?\n/)[1]);
const PAIRS = JSON.parse(html.match(/const PAIRS = (\{[\s\S]*?\});/)[1]);
const NORTH_ORDER = JSON.parse(html.match(/const NORTH_ORDER = (\[[^\]]*\]);/)[1]);
const popularity = Object.assign({}, readJ("popularity.json"), fs.existsSync(path.join(DATA, "popularity_v3.json")) ? readJ("popularity_v3.json") : {});
const PF = readJ("plan_fix.json");
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MN = { jan: "ม.ค.", feb: "ก.พ.", mar: "มี.ค.", apr: "เม.ย.", may: "พ.ค.", jun: "มิ.ย.", jul: "ก.ค.", aug: "ส.ค.", sep: "ก.ย.", oct: "ต.ค.", nov: "พ.ย.", dec: "ธ.ค." };
const TH = { sakura: "ซากุระ", shop: "ช้อปปิ้ง", food: "สายกิน", nature: "ธรรมชาติ", onsen: "ออนเซ็น", snow: "หิมะ & ฤดูหนาว", photo: "ถ่ายรูป/วิวสวย", festival: "เทศกาล/อีเวนต์", culture: "ประวัติศาสตร์/วัฒนธรรม", night: "ไนต์ไลฟ์/ซาเก", anime: "อนิเมะ/ป๊อปคัลเจอร์", park: "สวนสนุก", chill: "ชิลๆ เดินน้อย", foliage: "ใบไม้เปลี่ยนสี" };
const isEnd = id => id === "arrival" || id === "departure" || /arrival$|departure$/.test(id);
const y = v => "¥" + Math.round(v).toLocaleString();
const sim = (A, B) => { let i = 0; A.forEach(x => { if (B.has(x)) i++; }); return i / (A.size + B.size - i); };
const dry = process.argv.includes("--dry");

const deleted = JSON.parse(fs.readFileSync(path.join(ROOT, "docs/ai_pilot/deleted_plans.json"), "utf8"));
const byHub = {};
deleted.forEach(d => { (byHub[d.hub] = byHub[d.hub] || []).push(d); });
const themesOfTitle = t => { const head = String(t || "").split(/\s\d+\s*วัน/)[0].trim(); if (!head || head.startsWith("เที่ยวครบรส")) return []; return Object.keys(TH).filter(k => head.split(" + ").includes(TH[k])); };

for (const hub of Object.keys(byHub).sort()) {
  const file = path.join(DATA, "hub_" + hub + ".json"), raw = fs.readFileSync(file, "utf8"), hubJson = JSON.parse(raw);
  // the deleted plans as they were (git main), for nDays / months / xpass
  const old = JSON.parse(cp.execFileSync("git", ["show", "main:data/hub_" + hub + ".json"], { cwd: ROOT, maxBuffer: 1 << 28 }).toString());
  const OLD = {}; old.hub.plans.forEach(p => { OLD[p.id] = p; });
  const data = PE.fromHubFiles({ hubId: hub, hubJson, modules: readJ("modules.json"), passcat: PASSCAT, passwin: PASSWIN, xpass: readJ("xpass.json"), popularity, pairs: PAIRS, northOrder: NORTH_ORDER, plans: readJ("plans.json"), events: readJ("events.json"), only: PF.only || {}, aiThemes: PF.themes || null });
  const existing = hubJson.hub.plans.map(p => ({ ids: new Set(p.days.map(d => d.mod).filter(x => x && !isEnd(x))), months: new Set(p.months || MONTHS), n: p.days.length }));
  const picked = [];
  let tried = 0, noCand = 0; const R = { fail: 0, season: 0, theme: 0, month: 0, dupExisting: 0, dupNew: 0 };
  for (const d of byHub[hub]) {
    const o = OLD[d.id]; if (!o) { noCand++; continue; }
    const th0 = themesOfTitle(o.title), n = o.nDays || o.days.length;
    let best = null;
    for (const th of (th0.length ? [th0, []] : [[]])) { if (best) break;  // theme of the deleted plan first; if no month has enough places for it, an honest "เที่ยวครบรส" plan (no theme) for the same month and length
    for (const mo of (o.months || MONTHS)) for (const tier of [150, 100]) {
      tried++;
      const r = PE.generate({ hub, month: mo, days: n, themes: th, passStrategy: "auto", maxPasses: 2, pace: "normal", maxOneWayMin: tier }, data);
      if (!r || !r.ok) { R.fail++; continue; }
      const ids = r.days.map(x => x.mod).filter(x => !isEnd(x)), set = new Set(ids);
      if (ids.some(i => PF.only && PF.only[i] && PF.only[i].indexOf(mo) < 0)) { R.season++; continue; }
      if (th.length && (!r.themeFit || r.themeFit.hit / r.themeFit.days < 0.6)) { R.theme++; continue; }
      if ((r.stats.meanMonthScore || 0) < 3) { R.month++; continue; }
      if (existing.some(e => e.months.has(mo) && e.n === r.days.length && e.ids.size >= 2 && sim(e.ids, set) >= 0.5)) { R.dupExisting++; continue; }
      if (picked.some(p => p.months.includes(mo) && p.n === r.days.length && sim(p.ids, set) >= 0.5)) { R.dupNew++; continue; }
      const score = (r.stats.meanMonthScore || 3) * 2 + (r.themeFit ? r.themeFit.hit / r.themeFit.days * 3 : 0);
      if (!best || score > best.score) best = { r, mo, th, ids: set, n: r.days.length, score, from: d.id };
    } }
    if (!best) { noCand++; continue; }
    const same = picked.find(p => sim(p.ids, best.ids) >= 0.8 && p.n === best.n);
    if (same) { if (!same.months.includes(best.mo)) same.months.push(best.mo); continue; }
    picked.push({ r: best.r, th: best.th, ids: best.ids, n: best.n, months: [best.mo], from: best.from, fallback: th0.length > 0 && best.th.length === 0 });
  }
  const MOD = data.MOD, refBase = hubJson.hub.plans.find(p => p.base && p.base.length);
  let k = 0;
  const used = new Set(hubJson.hub.plans.map(p => p.id));
  const out = picked.map(p => {
    const r = p.r, months = p.months.sort((a, b) => MONTHS.indexOf(a) - MONTHS.indexOf(b)), mn = months.length > 3 ? "หลายเดือน" : months.map(m => MN[m]).join("/");
    const days = r.days.map(d => { const o = { n: d.n, optional: false, mod: d.mod };
      o.passUsed = d.passId ? ((r.passes.find(x => x.id === d.passId) || {}).name || "Pass") + (d.covered ? " (ใช้คุ้ม)" : " (อยู่ในช่วงพาส)") : "ไม่ใช้พาส: ตั๋วเดี่ยว / IC card"; if ((d.why || []).length) o.season = d.why.join(" · "); return o; });
    const places = r.days.filter(d => d.kind !== "arrival" && d.kind !== "departure" && d.kind !== "city").slice(0, 3).map(d => (d.short || d.title || "").split(/[:：(（]/)[0].trim()).filter(Boolean);
    const themeTxt = p.th.length ? p.th.map(t => TH[t]).join(" + ") : "เที่ยวครบรส";
    const cnt = {}; r.days.forEach(d => (((PF.themes || {})[d.mod]) || (MOD[d.mod] || {}).themes || []).forEach(t => { cnt[t] = (cnt[t] || 0) + 1; }));
    const themes = (p.th.length ? p.th : Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])).filter(t => TH[t]).slice(0, 4); if (!themes.length) themes.push("culture");
    let id; do { id = hub + "-r-" + String(++k).padStart(3, "0"); } while (used.has(id)); used.add(id);
    return { id, mode: hub, hub, gen: true, regen: p.from, title: `${themeTxt} ${r.totalDays} วัน (${mn}): ${places.join(" · ")}${r.passes.length ? " · " + r.passes.map(x => x.name).join(" + ") : ""}`, tagline: r.summary || "",
      who: `แผนที่ระบบจัดให้สำหรับเดือน ${mn} จากที่เที่ยวที่เหมาะกับเดือนนั้นและช่วงวันที่ใช้ Pass ให้คุ้ม ปรับจำนวนวันและเงื่อนไขเองได้ที่หน้า “เมือง” (จัดแพลนอัตโนมัติ)`,
      base: refBase ? refBase.base : [], passes: r.passes.map(x => ({ name: x.name + " " + x.days + " วัน", days: "D" + x.startDay + "–D" + x.endDay, adult: x.price, child: 0, note: (x.arithmetic || "") + " · ประหยัดราว " + y(x.saving) })).concat([{ name: "Suica / PASMO / ICOCA", days: "ทุกวัน", adult: 0, child: 0, note: "ใช้กับรถไฟ/รถเมล์ส่วนที่นอกพาส" }]),
      xpass: r.passes.map(x => x.id), transportBudget: { adultJPY: Math.round(r.cost.withPasses), note: `ตั๋วเดี่ยวทั้งหมด ${y(r.cost.payPerRide)} → ใช้พาสแล้ว ${y(r.cost.withPasses)} (ประหยัด ${y(r.cost.saving)}) ค่าเดินทางต่อวันเป็นค่าประมาณจากข้อมูลโมดูล (ควรเช็คอีกครั้ง)` },
      bestSeason: `${mn}: คะแนนเดือนเฉลี่ย ${(r.stats.meanMonthScore || 0).toFixed(2)}/5`, warnings: (r.warnings || []).slice(0, 6), sources: [], themes, months, nDays: r.totalDays, days };
  });
  console.log(hub, "deleted", byHub[hub].length, "engine runs", tried, "no valid replacement", noCand, "replacements", out.length, "(of which no-theme fallback", picked.filter(p => p.fallback).length + ")", "| rejected engine runs:", JSON.stringify(R));
  if (!dry) fs.writeFileSync(path.join(ROOT, "docs/ai_pilot/replacements_" + hub + ".json"), JSON.stringify(out));  // appended to data/hub_<hub>.json by scripts/audit_gen_plans.py --add-replacements (same serializer as the hub files)
}
