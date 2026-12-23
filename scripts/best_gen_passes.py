"""Generated plans use the cheapest tickets for their days. When another pass (or none) is more than MIN yen cheaper than what the plan uses, switch the plan to it:
title, tagline, pass list, day labels and budget, Thai and English. Plans with a pass that includes sights (Osaka Amazing Pass) stay. Idempotent.
Also repairs days whose module no longer exists (FIXMOD) and broken "uses  ·" English taglines.
  node scripts/plan_costs.mjs > /tmp/costs.json && python3 scripts/best_gen_passes.py /tmp/costs.json, then recost_gen_plans.py as described there."""
import json, pathlib, re, sys
R = pathlib.Path(__file__).resolve().parent.parent; sys.path.insert(0, str(R / "scripts"))
from en_add import En
MIN = 300; C = json.load(open(sys.argv[1], encoding="utf-8")); y = lambda n: f"¥{n:,}"; IC = "ไม่ใช้พาส: ตั๋วเดี่ยว / IC card"
FIXMOD = {"osaka": {"away-tottori": "tottori-uradome-coast-v10"}, "fukuoka": {"away-kirishima": "kirishima-ebino-v10"}}
base_name = lambda q: re.sub(r"\s*\d+ (?:วัน|days?)$", "", q["name"])
PASSY = re.compile(r"pass|kippu|ticket|\busing\b|\buses?\b", re.I)
span = lambda w: f"วันที่ {w['start']}" + (f"–{w['end']}" if w["end"] != w["start"] else "")
espan = lambda w: (f"days {w['start']}–{w['end']}" if w["end"] != w["start"] else f"day {w['start']}")
tot = 0
for h in "tokyo osaka nagoya fukuoka sapporo sendai okinawa".split():
    F = R / f"data/hub_{h}.json"; raw = F.read_text(encoding="utf-8"); doc = json.loads(raw); t = En(h); n = fm = er = 0
    for p in doc["hub"]["plans"]:
        if not p.get("gen") or p.get("car"): continue
        for d in p["days"]:
            if d.get("mod") in FIXMOD.get(h, {}): d["mod"] = FIXMOD[h][d["mod"]]; fm += 1
        e0 = t.get(p["tagline"])
        if e0:
            e1 = re.sub(r"\b([Uu])s(?:ing|es) +(?=·)", lambda m: ("N" if m.group(1) == "U" else "n") + "o pass ", re.sub(r" \+ +(?=·)", " ", e0))
            if e1 != e0: t(p["tagline"], e1); er += 1
        c = C.get(p["id"])
        if not c or c.get("skip") or "osaka_amazing_pass" in (p.get("xpass") or []) or c["total"] - c["best"]["total"] <= MIN: continue
        best = c["best"]["set"]; old = [base_name(q) for q in p["passes"] if q.get("adult")]; title0, tag0 = p["title"], p["tagline"]; et, eg = t.get(title0) or "", t.get(tag0) or ""
        suf = "".join((" · " if i == 0 else " + ") + w["name"] for i, w in enumerate(best))
        for nm in old:
            p["title"] = re.sub(r"\s*(?:·|\+)\s*" + re.escape(nm) + r"(?=$| \+| ·)", "", p["title"]); et = re.sub(r"\s*(?:·|\+)\s*" + re.escape(nm) + r"(?=$| \+| ·)", "", et)
        p["title"] += suf
        seg = p["tagline"].split(" · "); k = next(i for i, s in enumerate(seg) if s.startswith("ค่าเดินทางประมาณ")); assert seg[k - 1].startswith(("ใช้ ", "ไม่ใช้พาส")), p["tagline"]
        seg[k - 1] = "ใช้ " + " + ".join(f"{w['name']} ({span(w)})" for w in best) if best else "ไม่ใช้พาส"; p["tagline"] = " · ".join(seg)
        if eg:
            es = eg.split(" · "); j = next(i for i, s in enumerate(es) if "¥" in s)
            assert PASSY.search(es[j - 1]), eg
            nw = "uses " + " + ".join(f"{w['name']} ({espan(w)})" for w in best) if best else "no pass"; es[j - 1] = nw[0].upper() + nw[1:] if es[j - 1][0].isupper() else nw; t(p["tagline"], " · ".join(es))
        if et: t(p["title"], et + suf)
        elif suf and re.search(r"[\u0e00-\u0e7f]", p["title"]): print("  no English title", p["id"], p["title"])
        rest = [q for q in p["passes"] if not q.get("adult")]
        p["passes"] = [{"name": f"{w['name']} {w['L']} วัน", "days": f"D{w['start']}" + (f"–D{w['end']}" if w["end"] != w["start"] else ""), "adult": w["price"], "child": 0, "note": ""} for w in best] + rest
        for q, w in zip(p["passes"], best): t(q["name"], f"{w['name']} {w['L']} day" + ("s" if w["L"] > 1 else ""))
        p["xpass"] = [w["id"] for w in best]
        for i, d in enumerate(p["days"], 1):
            w = next((w for w in best if w["start"] <= i <= w["end"]), None)
            d["passUsed"] = IC if not w else t(f"{w['name']} (ใช้คุ้ม)", f"{w['name']} (covers this day)") if i in w["days"] else t(f"{w['name']} (อยู่ในช่วงพาส แต่วันนี้จ่ายตั๋วแยก)", f"{w['name']} (within the pass period, but today needs separate tickets)")
        p["warnings"] = [x for x in p.get("warnings") or [] if not any(str(x).startswith(nm) for nm in old)]
        p["transportBudget"] = {"adultJPY": c["best"]["total"], "note": ""}; n += 1
        if n <= 1: print(" ", p["id"], y(c["total"]), "->", y(c["best"]["total"]), "|", title0, "|", p["title"], "|", t.get(p["title"]), "|", (t.get(p["tagline"]) or "")[-170:])
    if n or fm or er:
        F.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":") if not re.search(r'"(?:: |, )["\[{]', raw[:3000]) else None), encoding="utf-8"); t.save()
    print(h, "switched", n, "days repaired", fm, "English repaired", er); tot += n
print("total", tot)
