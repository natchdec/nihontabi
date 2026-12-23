// Lists what needs a fresh look: rail passes used by plans whose price was checked more than 90 days ago (or never), and festivals in the next 60 days without a confirmed date.
// node scripts/stale_prices.mjs            print the list (also into the GitHub run summary)
// On Mondays (or with --send) the list goes to the owner's own Telegram chat when TELEGRAM_BOT_TOKEN and TELEGRAM_OWNER_CHAT are set; nothing is sent to subscribers.
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const R = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), J = f => JSON.parse(fs.readFileSync(path.join(R, f), "utf8")), DAYS = 90, now = new Date(), iso = /^\d{4}-\d{2}-\d{2}$/;
const html = fs.readFileSync(path.join(R, "index.html"), "utf8"), cat = JSON.parse(html.match(/<script[^>]*id="passcat"[^>]*>([\s\S]*?)<\/script>/)[1]), age = d => Math.floor((now - new Date(d)) / 864e5);
const HUBS = ["tokyo", "osaka", "nagoya", "fukuoka", "sapporo", "sendai", "okinawa"], used = {}, ev = [];
const plans = J("data/plans.json"); HUBS.forEach(h => { const H = J(`data/hub_${h}.json`).hub; (H.plans || []).concat(h === "tokyo" ? plans : []).forEach(p => (p.xpass || []).forEach(x => { used[x] = (used[x] || 0) + 1; })); (H.events || []).forEach(e => ev.push(e)); });
const E0 = J("data/events.json"); ev.push(...(Array.isArray(E0) ? E0 : E0.events || []));
const old = cat.filter(p => used[p.id]).map(p => ({ p, d: iso.test(p.ck || "") ? p.ck : iso.test(p.pd || "") ? p.pd : "" })).filter(x => !x.d || age(x.d) > DAYS).sort((a, b) => used[b.p.id] - used[a.p.id]);
const MK = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], next = [0, 1, 2].map(i => MK[(now.getMonth() + i) % 12]).slice(0, 2 + (now.getDate() > 1 ? 1 : 0)), seen = new Set();
const evs = ev.filter(e => !e.confirmed2027 && !e.yr && (e.months || []).some(m => next.includes(m)) && !seen.has(e.id || e.name) && seen.add(e.id || e.name));
const src = p => ((p.src || [])[0] || "").split(" ")[0], lines = [`ราคาพาสที่ควรตรวจใหม่ (เกิน ${DAYS} วันหรือไม่เคยตรวจ): ${old.length} ใบ`, ...old.slice(0, 15).map(x => `• ${x.p.n.replace(/\s*\(.*$/, "")} — ${x.d ? "ตรวจ " + x.d + " (" + age(x.d) + " วัน)" : "ไม่มีวันที่ตรวจ"} · ใช้ใน ${used[x.p.id]} แพลน ${src(x.p)}`), old.length > 15 ? `… และอีก ${old.length - 15} ใบ` : "", "", `งานเทศกาลช่วงใกล้นี้ที่ยังไม่ยืนยันวัน: ${evs.length}`, ...evs.slice(0, 15).map(e => `• ${e.th || e.name} (${(e.months || []).join(", ")})`)].filter((x, i, a) => x || a[i - 1]);
const text = lines.join("\n"); console.log(text); if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, text.replace(/\n/g, "  \n") + "\n");
const { TELEGRAM_BOT_TOKEN: T, TELEGRAM_OWNER_CHAT: C } = process.env;
if ((now.getUTCDay() === 1 || process.argv.includes("--send")) && T && C) { const r = await fetch(`https://api.telegram.org/bot${T}/sendMessage`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ chat_id: C, text: text.slice(0, 3900), disable_web_page_preview: true }) }); console.log("telegram", r.status); }
else console.log(C ? "not sent (only on Mondays)" : "not sent (TELEGRAM_OWNER_CHAT is not set)");
