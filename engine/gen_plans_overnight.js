"use strict";
// overnight plans
const fs = require("fs"), path = require("path");
const PE = require("./plan_engine.js");
const hub = process.argv[2];
const ROOT = path.resolve(__dirname, ".."), DATA = path.join(ROOT, "data");
const readJ = f => JSON.parse(fs.readFileSync(path.join(DATA, f), "utf8"));
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const PASSCAT = JSON.parse(html.match(/<script[^>]*id="passcat"[^>]*>([\s\S]*?)<\/script>/)[1]);
const PASSWIN = JSON.parse(html.match(/const PASSWIN = (\{.*?\});\r?\n/)[1]);
const PAIRS = JSON.parse(html.match(/const PAIRS = (\{[\s\S]*?\});/)[1]);
const NORTH_ORDER = JSON.parse(html.match(/const NORTH_ORDER = (\[[^\]]*\]);/)[1]);
const popularity = Object.assign({}, readJ("popularity.json"), fs.existsSync(path.join(DATA, "popularity_v3.json")) ? readJ("popularity_v3.json") : {});
const hubJson = readJ("hub_" + hub + ".json");
const data = PE.fromHubFiles({ hubId: hub, hubJson, modules: readJ("modules.json"), passcat: PASSCAT, passwin: PASSWIN, xpass: readJ("xpass.json"), popularity, pairs: PAIRS, northOrder: NORTH_ORDER, plans: readJ("plans.json"), events: readJ("events.json"), only: fs.existsSync(path.join(DATA, "plan_fix.json")) ? (readJ("plan_fix.json").only || {}) : {}, aiThemes: fs.existsSync(path.join(DATA, "plan_fix.json")) ? (readJ("plan_fix.json").themes || null) : null });
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MN = { jan: "ม.ค.", feb: "ก.พ.", mar: "มี.ค.", apr: "เม.ย.", may: "พ.ค.", jun: "มิ.ย.", jul: "ก.ค.", aug: "ส.ค.", sep: "ก.ย.", oct: "ต.ค.", nov: "พ.ย.", dec: "ธ.ค." };
const TH = { sakura: "ซากุระ", shop: "ช้อปปิ้ง", food: "สายกิน", nature: "ธรรมชาติ", onsen: "ออนเซ็น", snow: "หิมะ & ฤดูหนาว", photo: "ถ่ายรูป/วิวสวย", festival: "เทศกาล/อีเวนต์", culture: "ประวัติศาสตร์/วัฒนธรรม", night: "ไนต์ไลฟ์/ซาเก", anime: "อนิเมะ/ป๊อปคัลเจอร์", park: "สวนสนุก", chill: "ชิลๆ เดินน้อย" };
const LENS = [3, 4, 5, 6, 7, 8, 9, 10];
const THEME_SETS = (mo) => {
  const sets = [[], ["food"], ["culture"], ["nature"], ["onsen"], ["shop"], ["photo"], ["night"], ["chill"], ["festival"], ["park"], ["anime"]];
  if (["dec", "jan", "feb", "mar"].includes(mo)) sets.push(["snow"]);
  if (["mar", "apr", "may"].includes(mo)) sets.push(["sakura"]);
  return sets;
};
const isEnd = id => id === "arrival" || id === "departure" || /arrival$|departure$/.test(id);
const MODS0 = data.MOD;
const isFar = m => m && m.kind !== "arrival" && m.kind !== "departure" && m.kind !== "city" && !/^away-/.test(m.id) && (m.overnight === true || ((m.fromHub || m.fromUeno || {}).minutes || 0) >= 170);
const farIds = process.env.MODS ? process.env.MODS.split(",").filter(id => MODS0[id]) : Object.keys(MODS0).filter(id => isFar(MODS0[id]));
const scoreMo = (m, mo) => (((m.months || {})[mo]) || {}).score || 0;
const sim = (A, B) => { let i = 0; A.forEach(x => { if (B.has(x)) i++; }); return i / (A.size + B.size - i); };
const picked = [];
const LENS_O = [4, 5, 6, 7, 8, 10];
for (const fid of farIds) {
  const m = MODS0[fid];
  const months = MONTHS.filter(mo => scoreMo(m, mo) >= 4).sort((a, b) => scoreMo(m, b) - scoreMo(m, a));
  if (!months.length) continue;
  const cands = [];
  for (const mo of months.slice(0, 4)) for (const n of LENS_O) for (const th of [[], (m.themes || []).slice(0, 1)]) {
    let r; try { r = PE.generate({ hub, month: mo, days: n, themes: th, passStrategy: "auto", maxPasses: 2, pace: "normal", maxOneWayMin: 300, allowOvernight: true, mustInclude: [fid] }, data); } catch (e) { continue; }
    if (!r || !r.ok) continue;
    const ids = r.days.map(d => d.mod).filter(x => !isEnd(x)); if (!ids.includes(fid)) continue;
    cands.push({ mo, n, th, r, ids: new Set(ids), score: (r.stats.meanMonthScore || 3) * 2 + scoreMo(m, mo) + Math.min(10, (r.cost.saving || 0) / 5000) });
  }
  cands.sort((a, b) => b.score - a.score);
  const mine = [];
  for (const c of cands) {
    if (mine.length >= 3) break;
    const bucket = c.n <= 5 ? 0 : c.n <= 7 ? 1 : 2;
    if (mine.some(p => p.bucket === bucket)) continue;
    if (mine.some(p => sim(p.ids, c.ids) >= 0.6) || picked.some(p => p.months.includes(c.mo) && Math.abs(p.n - c.n) <= 2 && sim(p.ids, c.ids) >= 0.6)) continue;
    mine.push({ bucket, n: c.n, ids: c.ids, months: [c.mo], th: c.th, r: c.r, far: fid });
  }
  mine.forEach(p => picked.push(p));
}
const MOD = data.MOD, refBase = hubJson.hub.plans.find(p => p.base && p.base.length);
const y = v => "¥" + Math.round(v).toLocaleString();
const out = picked.map((p, i) => {
  const r = p.r, mn = p.months.length > 3 ? "หลายเดือน" : p.months.map(m => MN[m]).join("/");
  const days = r.days.map(d => { const o = { n: d.n, optional: false, mod: d.mod }; 
    o.passUsed = d.passId ? ((r.passes.find(x => x.id === d.passId) || {}).name || "Pass") + (d.covered ? " (ใช้คุ้ม)" : " (อยู่ในช่วงพาส)") : "ไม่ใช้พาส: ตั๋วเดี่ยว / IC card"; if ((d.why || []).length) o.season = d.why.join(" · "); return o; });
  const places = r.days.filter(d => d.kind !== "arrival" && d.kind !== "departure" && d.kind !== "city").slice(0, 3).map(d => (d.short || d.title || "").split(/[:：(（]/)[0].trim()).filter(Boolean);
  const themeTxt = p.th.length ? p.th.map(t => TH[t]).join(" + ") : "เที่ยวครบรส";
  const cnt = {}; r.days.forEach(d => ((MOD[d.mod] || {}).themes || []).forEach(t => { cnt[t] = (cnt[t] || 0) + 1; }));
  const themes = (p.th.length ? p.th : Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])).filter(t => TH[t]).slice(0, 4); if (!themes.length) themes.push("culture");
  return { id: hub + "-g-" + String(i + 1).padStart(2, "0"), mode: hub, hub, gen: true, title: `${themeTxt} ${r.totalDays} วัน (${mn}): ${places.join(" · ")}${r.passes.length ? " · " + r.passes.map(x => x.name).join(" + ") : ""}`, tagline: r.summary || "",
    who: `แผนที่ระบบจัดให้สำหรับเดือน ${mn} จากที่เที่ยวที่เหมาะกับเดือนนั้นและช่วงวันที่ใช้ Pass ให้คุ้ม ปรับจำนวนวันและเงื่อนไขเองได้ที่หน้า “เมือง” (จัดแพลนอัตโนมัติ)`,
    base: refBase ? refBase.base : [], passes: r.passes.map(x => ({ name: x.name + " " + x.days + " วัน", days: "D" + x.startDay + "–D" + x.endDay, adult: x.price, child: 0, note: (x.arithmetic || "") + " · ประหยัดราว " + y(x.saving) })).concat([{ name: "Suica / PASMO / ICOCA", days: "ทุกวัน", adult: 0, child: 0, note: "ใช้กับรถไฟ/รถเมล์ส่วนที่นอกพาส" }]),
    xpass: r.passes.map(x => x.id), transportBudget: { adultJPY: Math.round(r.cost.withPasses), note: `ตั๋วเดี่ยวทั้งหมด ${y(r.cost.payPerRide)} → ใช้พาสแล้ว ${y(r.cost.withPasses)} (ประหยัด ${y(r.cost.saving)}) ค่าเดินทางต่อวันเป็นค่าประมาณจากข้อมูลโมดูล (ควรเช็คอีกครั้ง)` },
    bestSeason: `${mn}: คะแนนเดือนเฉลี่ย ${(r.stats.meanMonthScore || 0).toFixed(2)}/5`, warnings: (r.warnings || []).slice(0, 6), sources: [], themes, months: p.months, nDays: r.totalDays, days };
});
fs.writeFileSync(path.join(DATA, "gen_plans_" + hub + (process.env.MODS ? "_extra" : "_overnight") + ".json"), JSON.stringify(out));
console.log(hub, "far modules", farIds.length, "overnight plans", out.length);
