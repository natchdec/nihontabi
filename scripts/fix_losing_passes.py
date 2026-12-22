"""Generated plans must not be built around a pass that costs more than single tickets.
For every generated plan whose own arithmetic says "→ ขาดทุน ¥N", drop that pass: title, tagline, day labels, pass list, budget (now the single tickets) - Thai and English.
The plan stays. Passes that include sights (Osaka Amazing Pass) stay, with a note, because fares alone do not measure them. Idempotent."""
import json, pathlib, re, sys
R = pathlib.Path(__file__).resolve().parent.parent; sys.path.insert(0, str(R / "scripts"))
from en_add import En
SIGHTS = {"osaka_amazing_pass": ("Osaka Amazing Pass", "รวมค่าเข้าสถานที่ในโอซาก้าหลายสิบแห่ง ถ้าดูแค่ค่ารถจะแพงกว่าตั๋วเดี่ยว ¥{0} จึงคุ้มเมื่อเข้าที่เสียเงินตั้งแต่ 2–3 แห่งขึ้นไป", "Includes entry to dozens of Osaka sights. On fares alone it costs ¥{0} more than single tickets, so it pays off once you enter 2–3 paid sights")}
IC = "ไม่ใช้พาส: ตั๋วเดี่ยว / IC card"; yen = lambda n: f"¥{n:,}"; num = lambda s: int(s.replace(",", ""))
tot = 0
for h in "tokyo osaka nagoya fukuoka sapporo sendai okinawa".split():
    F = R / f"data/hub_{h}.json"; raw = F.read_text(encoding="utf-8"); doc = json.loads(raw); t = En(h); n = 0
    t(IC, "No pass: single tickets / IC card")
    for p in doc["hub"]["plans"]:
        if not p.get("gen"): continue
        bad = [(i, q, num(m.group(1))) for i, q in enumerate(p.get("passes") or []) for m in [re.search(r"→ ขาดทุน ¥([\d,]+)", q.get("note") or "")] if m]
        if not bad: continue
        paid = [q for q in p["passes"] if q.get("adult")]
        if any(x in SIGHTS for x in p.get("xpass") or []):
            for _, q, loss in bad:
                for nm, th, en in SIGHTS.values():
                    if nm in q["name"]: q["note"] = t(th.format(f"{loss:,}"), en.format(f"{loss:,}"))
            b = p["transportBudget"]; s = num(re.search(r"ตั๋วเดี่ยวทั้งหมด ¥([\d,]+)", b["note"]).group(1))
            b["note"] = t(f"ค่ารถถ้าซื้อตั๋วเดี่ยว {yen(s)} · ถ้าใช้พาส {yen(b['adultJPY'])} แต่พาสรวมค่าเข้าสถานที่ด้วย · เป็นค่าประมาณ (ควรเช็คอีกครั้ง)", f"Fares with single tickets {yen(s)} · with the pass {yen(b['adultJPY'])}, which also includes sights · estimates (check again)")
            n += 1; continue
        title0, tag0 = p["title"], p["tagline"]; etitle, etag = t.get(title0) or "", t.get(tag0) or ""
        for _, q, loss in bad:
            nm = re.sub(r"\s*\d+ วัน$", "", q["name"])
            p["title"] = re.sub(r"\s*(?:·|\+)\s*" + re.escape(nm) + r"(?=$| \+)", "", p["title"]); etitle = re.sub(r"\s*(?:·|\+)\s*" + re.escape(nm) + r"(?=$| \+)", "", etitle)
            p["tagline"] = re.sub(re.escape(nm) + r" \([^)]*\)(?: \+ )?", "", p["tagline"]); etag = re.sub(re.escape(nm) + r" \([^)]*\)(?: \+ )?", "", etag)
            for d in p["days"]:
                if str(d.get("passUsed") or "").startswith(nm): d["passUsed"] = IC
            p["transportBudget"]["adultJPY"] -= loss
        keep = [q for q in p["passes"] if not any(q is b for _, b, _ in bad)]; rest = [q for q in keep if q.get("adult")]
        names = " / ".join(re.sub(r"\s*\d+ วัน$", "", q["name"]) for _, q, _ in bad); cost = p["transportBudget"]["adultJPY"]
        ok = lambda s: re.sub(r"· ใช้ +(?=·)", "· ไม่ใช้พาส ", s)
        p["tagline"] = re.sub(r"(ค่าเดินทางประมาณ )¥[\d,]+ ต่อคน \([^)]*\)", lambda m: f"{m.group(1)}{yen(cost)} ต่อคน", ok(p["tagline"]))
        etag = re.sub(r"\b([Uu])ses +(?=·)", lambda m: ("N" if m.group(1) == "U" else "n") + "o pass ", etag)
        etag = re.sub(r"¥[\d,]+ per person \([^)]*\)", f"{yen(cost)} per person", etag)
        t(p["title"], etitle); t(p["tagline"], etag)
        p["passes"] = keep
        ids = p.get("xpass") or []; lost = {re.sub(r"\s*\d+ วัน$", "", q["name"]) for _, q, _ in bad}
        p["xpass"] = [] if not rest else ids[:len(rest)] if len(ids) == len(rest) else [x for i, x in enumerate(ids) if i < len(paid) and paid[i] in rest]
        p["warnings"] = [w for w in p.get("warnings") or [] if not any(str(w).startswith(x) for x in lost)]
        over = sum(l for _, _, l in bad)
        p["transportBudget"]["note"] = t(f"ใช้ตั๋วเดี่ยวถูกที่สุด รวม {yen(cost)} (ลองเทียบ {names} แล้วแพงกว่า {yen(over)}) เป็นค่าประมาณ (ควรเช็คอีกครั้ง)", f"Single tickets are cheapest: {yen(cost)} in total ({names} would cost {yen(over)} more). Estimates (check again)") if not rest else t(f"รวมพาสที่คุ้มแล้ว {yen(cost)} (ลองเทียบ {names} แล้วแพงกว่า {yen(over)}) เป็นค่าประมาณ (ควรเช็คอีกครั้ง)", f"With the pass that pays off: {yen(cost)} in total ({names} would cost {yen(over)} more). Estimates (check again)")
        n += 1
        if n <= 2: print(" ", p["id"], "|", p["title"], "|", etitle, "|", p["tagline"][-120:], "|", etag[-150:], "|", p["xpass"], cost)
    if n:
        sep = (",", ":") if not re.search(r'"(?:: |, )["\[{]', raw[:3000]) else None
        F.write_text(json.dumps(doc, ensure_ascii=False, separators=sep), encoding="utf-8"); t.save()
    print(h, "plans changed", n); tot += n
print("total", tot)
