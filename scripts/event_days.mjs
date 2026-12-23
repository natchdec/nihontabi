// Works out the calendar days of every festival from its Thai date text and stores them as numbers in "r":
//   r: [[month0, day, month0, day], ...]   (calendar year 2027)
// The page cannot do this itself in English mode: the texts are translated first, and English dates are written in many ways.
// "on" (["1-23/1-24", "2-23"], month-day) is written by hand for an event that is not on every day of its period or whose text would mislead the reader below, and wins over the text.
// Called by stamp_data.mjs; with --check it only reports files that are out of date.
import fs from "node:fs";
import path from "node:path";
const M = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
const MRE = "(" + M.map(x => x.replace(/\./g, "\\.")).join("|") + ")", ix = s => M.indexOf(s);
export function eventDays(e) {
  if (Array.isArray(e.on)) return e.on.map(x => { const [a, b] = x.split("/"), [m1, d1] = a.split("-").map(Number), [m2, d2] = (b || a).split("-").map(Number); return [m1 - 1, d1, m2 - 1, d2]; });
  const t = String(((e.confirmed2027 || e.yr) && e.dates2027) || e.datesTypical || ""), out = []; let m;
  const r1 = new RegExp("(\\d{1,2})\\s*" + MRE + "?(?:\\s*20\\d\\d)?\\s*[–-]\\s*(\\d{1,2})\\s*" + MRE, "g");
  while ((m = r1.exec(t))) { const m2 = ix(m[4]), m1 = m[2] ? ix(m[2]) : m2; out.push(m1 > m2 ? [0, 1, m2, +m[3]] : [m1, +m[1], m2, +m[3]]); } // starts in the year before: show it from 1 January
  if (!out.length) { const r2 = new RegExp("(\\d{1,2})\\s*" + MRE, "g"); while ((m = r2.exec(t))) out.push([ix(m[2]), +m[1], ix(m[2]), +m[1]]); }
  return out;
}
export function writeEventDays(root, check) {
  const bad = [], put = (L, f) => { let n = 0; for (const e of L || []) { const r = eventDays(e); if (JSON.stringify(e.r) !== JSON.stringify(r)) { e.r = r; n++; } } if (n) bad.push(f); return n; };
  const p0 = path.join(root, "data/events.json"), s0 = fs.readFileSync(p0, "utf8"), d0 = JSON.parse(s0);
  if (put(d0, "data/events.json") && !check) fs.writeFileSync(p0, JSON.stringify(d0));
  for (const f of fs.readdirSync(path.join(root, "data")).filter(x => /^hub_[a-z]+\.json$/.test(x))) {
    const p = path.join(root, "data", f), d = JSON.parse(fs.readFileSync(p, "utf8"));
    if (put(d.hub.events, "data/" + f) && !check) fs.writeFileSync(p, JSON.stringify(d));
  }
  const pi = path.join(root, "index.html"), h = fs.readFileSync(pi, "utf8"), m = h.match(/id="events">([\s\S]*?)<\/script>/), L = JSON.parse(m[1]);
  if (put(L, "index.html") && !check) { const i = m.index + 'id="events">'.length; fs.writeFileSync(pi, h.slice(0, i) + JSON.stringify(L).replace(/<\//g, "<\\/") + h.slice(i + m[1].length)); }
  return bad;
}
