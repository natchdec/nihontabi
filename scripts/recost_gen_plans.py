"""Write today's travel cost into every generated plan (budget, pass arithmetic, tagline), Thai and English, from scripts/plan_costs.mjs.
Run after fares, pass prices or coverage change:  node scripts/plan_costs.mjs > /tmp/costs.json && python3 scripts/recost_gen_plans.py /tmp/costs.json && python3 scripts/fix_losing_passes.py"""
import collections, json, pathlib, re, sys
R = pathlib.Path(__file__).resolve().parent.parent; sys.path.insert(0, str(R / "scripts"))
from en_add import En
C = json.load(open(sys.argv[1], encoding="utf-8")); y = lambda n: f"¥{n:,}"; n_all = collections.Counter()
for h in "tokyo osaka nagoya fukuoka sapporo sendai okinawa".split():
    F = R / f"data/hub_{h}.json"; raw = F.read_text(encoding="utf-8"); doc = json.loads(raw); t = En(h); ch = 0
    for p in doc["hub"]["plans"]:
        c = C.get(p["id"])
        if not p.get("gen") or p.get("car") or not c or c.get("skip"): continue
        b = p["transportBudget"]; B, T = c["base"], c["total"]
        if not c["own"] and "ถูกที่สุด รวม" in b["note"]:          # already turned into a single-ticket plan
            if b["adultJPY"] != B: b["adultJPY"] = B; n_all["single"] += 1; ch += 1
            old = p["tagline"]; new = re.sub(r"(ค่าเดินทางประมาณ )¥[\d,]+", rf"\g<1>{y(B)}", old); e = t.get(old)          # the card's line follows the budget
            if new != old: p["tagline"] = t(new, re.sub(r"¥[\d,]+(?= ?(?:per person|/ ?person|pp))", y(B), e, count=1))
            old = b["note"]; new = re.sub(r"(ถูกที่สุด รวม )¥[\d,]+", rf"\g<1>{y(B)}", old)
            if new != old: b["note"] = t(re.sub(r"แล้วแพงกว่า ¥[\d,]+", "แล้วแพงกว่า", new), re.sub(r"would cost ¥[\d,]+ more", "would cost more", re.sub(r"¥[\d,]+", y(B), t.get(old), count=1)))
            continue
        if "รวมค่าเข้าสถานที่ด้วย" in b["note"]: continue
        old = p["tagline"]; s = B - T; word = f" ประหยัด {y(s)}" if s > 0 else f" แพงกว่าตั๋วเดี่ยว {y(-s)}" if s < 0 else ""
        new = re.sub(r"ค่าเดินทางประมาณ ¥[\d,]+ ต่อคน(?: \([^)]*\))?", f"ค่าเดินทางประมาณ {y(T)} ต่อคน" + (f" (ตั๋วเดี่ยวทั้งหมด {y(B)}{word})" if c["own"] else ""), old)
        note = f"ตั๋วเดี่ยวทั้งหมด {y(B)}" + (f" → ใช้พาสแล้ว {y(T)} ({'ประหยัด ' + y(s) if s >= 0 else 'แพงกว่าตั๋วเดี่ยว ' + y(-s)})" if c["own"] else "") + " ค่าเดินทางต่อวันเป็นค่าประมาณ (ควรเช็คอีกครั้ง)"
        en_note = f"All single tickets {y(B)}" + (f" → with the pass {y(T)} ({'saves ' + y(s) if s >= 0 else y(-s) + ' more than single tickets'})" if c["own"] else "") + ". Daily fares are estimates (check again)"
        touched = b["adultJPY"] != T or note != b["note"] or new != old
        if b["adultJPY"] != T: n_all["cost"] += 1
        b["adultJPY"] = T; b["note"] = t(note, en_note)
        if new != old:
            e = t.get(old) or ""
            tail = f"{y(T)} per person" + (f" (all single tickets {y(B)}" + (f", saves {y(s)}" if s > 0 else f", {y(-s)} more than single tickets" if s < 0 else "") + ")" if c["own"] else "")
            e2 = re.sub(r"¥[\d,]+ (?:per person|/ ?person|pp)(?: \([^)]*\))?", lambda m: tail, e, count=1)
            if e and e2 == e and y(T) not in e: n_all["english not matched"] += 1; print("  EN?", p["id"], e[-160:])
            p["tagline"] = t(new, e2) if e else new
        for q, o in zip([q for q in p.get("passes") or [] if q.get("adult")], c["own"]):
            g = o["gain"]; k = len(o["days"])
            q["note"] = t(f"ราคา {y(o['price'])} เทียบค่าตั๋วไป-กลับที่พาสครอบคลุม {k} วัน รวม {y(o['val'])} → {'ประหยัด ' + y(g) if g >= 0 else 'ขาดทุน ' + y(-g)}", f"Price {y(o['price'])} vs {y(o['val'])} of single fares it covers on {k} day{'s' if k != 1 else ''} → {'saves ' + y(g) if g >= 0 else 'loses ' + y(-g)}")
            nm = re.sub(r"\s*\d+ วัน$", "", q["name"])
            for i, d in enumerate(p["days"], 1):
                u = str(d.get("passUsed") or "")
                if o["start"] <= i <= o["end"] and u.startswith(nm):
                    d["passUsed"] = t(f"{nm} (ใช้คุ้ม)" if i in o["days"] else f"{nm} (อยู่ในช่วงพาส แต่วันนี้จ่ายตั๋วแยก)", f"{nm} (covers this day)" if i in o["days"] else f"{nm} (within the pass period, but today needs separate tickets)")
            p["warnings"] = [w for w in p.get("warnings") or [] if not re.match(re.escape(nm) + r" ไม่คุ้มในแผนนี้", str(w))]
        ch += touched
    F.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":") if not re.search(r'"(?:: |, )["\[{]', raw[:3000]) else None), encoding="utf-8"); t.save(); print(h, "plans updated", ch)
print(dict(n_all))
