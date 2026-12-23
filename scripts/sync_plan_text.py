"""Rewrite the numbers at the end of the AI-written plan taglines (day counts, passes, fare, saving, month score) from the plan itself, Thai and English.
The sentence the AI wrote stays; only the part from "เดย์ทริป N วัน" / "N day trips" on is replaced. Run after recost_gen_plans.py / fix_losing_passes.py, then check_plan_text.py. Idempotent."""
import json, pathlib, re
R = pathlib.Path(__file__).resolve().parent.parent; F = R / "data/plan_text.json"; raw = F.read_text(encoding="utf-8"); PT = json.loads(raw); G = {}; n = bad = 0; W = []
for f in sorted((R / "data").glob("hub_*.json")):
    for p in json.loads(f.read_text(encoding="utf-8"))["hub"]["plans"]: G[p["id"]] = p
WT = "ศูนย์ หนึ่ง สอง สาม สี่ ห้า หก เจ็ด แปด เก้า สิบ สิบเอ็ด สิบสอง สิบสาม".split(); WE = "zero one two three four five six seven eight nine ten eleven twelve thirteen".split()
y = lambda v: f"¥{v:,}"; s_ = lambda k, w: f"{k} {w}{'' if k == 1 else 's'}"
for pid, x in PT.items():
    p = G.get(pid)
    if not p or not p.get("gen"): continue
    m = re.search(r"เดย์ทริป (\d+) วัน วันในเมือง (\d+) วัน", p["tagline"]); a, b = int(m[1]), int(m[2]); score = re.search(r"คะแนนเดือนเฉลี่ย ([\d.]+)/5", p["tagline"])[1]
    paid = [(re.sub(r"\s*\d+ วัน$", "", q["name"]), re.sub(r"\s*[–-]\s*", "–", str(q["days"]).replace("D", ""))) for q in p.get("passes") or [] if q.get("adult")]
    T = p["transportBudget"]["adultJPY"]; note = p["transportBudget"]["note"]; sg = re.search(r"(?:ตั๋วเดี่ยวทั้งหมด|ถ้าซื้อตั๋วเดี่ยว) ¥([\d,]+)", note); B = int(sg[1].replace(",", "")) if sg and paid else None
    th = " + ".join(f"{q} (วันที่ {d})" for q, d in paid); en = " + ".join(f"{q} (day{'s' if '–' in d else ''} {d})" for q, d in paid); save = B - T if B else 0
    tail_th = f"เดย์ทริป {a} วัน วันในเมือง {b} วัน · {'ใช้ ' + th if paid else 'ไม่ใช้พาส'} · ค่าเดินทางราว {y(T)}/คน" + (f" (ตั๋วเดี่ยวทั้งหมด {y(B)}{' ประหยัด ' + y(save) if save > 0 else ''})" if B else "") + f" · คะแนนเดือนเฉลี่ย {score}/5"
    tail_en = f"{s_(a, 'day trip')}, {s_(b, 'city day')} · {'uses ' + en if paid else 'no pass needed'} · about {y(T)} per person in transport" + (f" (single tickets {y(B)}{', saves ' + y(save) if save > 0 else ''})" if B else "") + f" · month score {score}/5"
    # the "who" line: its own day count follows the plan; a clause with an amount or pass dates is dropped (the page shows both live)
    w = x["th"]["who"]; e = x["en"]["who"]; val = lambda v, L: int(v) if v.isdigit() else L.index(v.lower())
    alt = lambda L: "|".join(sorted(L, key=len, reverse=True))
    w2 = re.sub(r"(เดย์ทริป(?:มี|ถึง|เยอะ)?) ?(\d+|" + alt(WT) + r") ?วัน", lambda m: m[0] if val(m[2], WT) == a else f"{m[1]} {a} วัน", w)
    e2 = re.sub(r"\b(\d+|" + alt(WE) + r") day trips?\b(?! in a row)", lambda m: m[0] if val(m[1], WE) == a else s_(a, "day trip"), e, flags=re.I)
    cut = lambda v: " · ".join(q for q in v.split(" · ") if not re.search(r"¥|\d+[–-]\d+", q)); w2, e2 = cut(w2), cut(e2)
    if (w2, e2) != (w, e): x["th"]["who"], x["en"]["who"] = w2, e2; n += 1; W.append((pid, w, w2, e, e2))
    for l, rx, tail in (("th", r"เดย์ทริป \d+ วัน(?: วันในเมือง \d+ วัน)?(?!.*เดย์ทริป \d+ วัน).*$", tail_th), ("en", r"\d+ day (?:trips?|out)\b(?!.*\d+ day trips?).*$", tail_en)):
        old = x[l]["tagline"]; new, k = re.subn(rx, lambda _: tail, old, count=1, flags=re.S)
        if not k: bad += 1; print("no match", pid, l, old[-160:]); continue
        if new != old: x[l]["tagline"] = new; n += 1
F.write_text(json.dumps(PT, ensure_ascii=False, indent=0), encoding="utf-8")
import sys
if "-v" in sys.argv: [print(*q, sep="\n   ") for q in W]
print("texts rewritten", n, "not matched", bad)
