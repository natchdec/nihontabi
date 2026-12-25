"""Append the plans made by engine/gen_sakura_fill.js to data/hub_<hub>.json (ids <hub>-skf-<month><days>), Thai and English together.
usage (repo root): python3 scripts/add_sakura_fill.py <dir with the generator's json>
Running it again replaces the <hub>-skf-* plans. Afterwards: node scripts/plan_costs.mjs > costs.json && python3 scripts/recost_gen_plans.py costs.json &&
python3 scripts/fix_losing_passes.py && python3 scripts/check_plan_text.py && node scripts/stamp_data.mjs"""
import collections, glob, json, pathlib, re, sys
R = pathlib.Path(__file__).resolve().parent.parent; sys.path.insert(0, str(R / "scripts"))
from en_add import En
from en_hash import trh
from short_season import DROP, tidy, compose
MN = {"jan": ("ม.ค.", "Jan"), "feb": ("ก.พ.", "Feb"), "mar": ("มี.ค.", "Mar"), "apr": ("เม.ย.", "Apr"), "may": ("พ.ค.", "May")}; MO = list(MN)
BASE = {"tokyo": ("โตเกียว", "Tokyo"), "osaka": ("โอซาก้า", "Osaka"), "nagoya": ("นาโกย่า", "Nagoya"), "fukuoka": ("ฟุกุโอกะ", "Fukuoka"), "sapporo": ("ซัปโปโร", "Sapporo"), "sendai": ("เซนได", "Sendai"), "okinawa": ("โอกินาวา", "Okinawa")}
THAI = re.compile(r"[\u0e00-\u0e7f]"); y = lambda v: f"¥{round(v):,}"; s_ = lambda k, w: f"{k} {w}{'' if k == 1 else 's'}"; cnt = collections.Counter()
num = lambda v: re.sub(r"\.?0+$", "", f"{v:.2f}")
day = lambda s, i: f"{int(s[3:])} {MN[MO[int(s[:2]) - 1]][i]}"
span = lambda a, b, i: day(a, i) if a == b else f"{int(a[3:])}–{day(b, i)}" if a[:2] == b[:2] else f"{day(a, i)}–{day(b, i)}"
head = lambda s: re.sub(r"\s*\([^)]*\)", "", re.split(r"\s*[:：]", s)[0]).strip()
IC = ("ไม่ใช้พาส: ตั๋วเดี่ยว / IC card", "No pass: single tickets / IC card")
FORE = ("ช่วงบานในแผนเป็นช่วงของปีทั่วไป ซากุระบานเร็ว/ช้าได้ ±1–2 สัปดาห์ เช็คพยากรณ์ล่าสุดตอนใกล้เดินทางที่ https://s.n-kishou.co.jp/w/sp/sakura/sakura_yosou",
        "The planned bloom period is a typical year's timing; cherry blossoms can arrive 1–2 weeks early or late. Check the latest forecast close to travel at https://s.n-kishou.co.jp/w/sp/sakura/sakura_yosou")
emb = En("emb"); ev = json.loads((R / "data/events.json").read_text(encoding="utf-8")); ev = ev if isinstance(ev, list) else ev["events"]; docs = collections.defaultdict(list)
for f in sorted(glob.glob(sys.argv[1] + "/*.json")): docs[pathlib.Path(f).stem.split("_")[0]] += json.load(open(f, encoding="utf-8"))
for h, L in docs.items():
    F = R / f"data/hub_{h}.json"; raw = F.read_text(encoding="utf-8"); doc = json.loads(raw); H = doc["hub"]; t = En(h); tm = En("modules") if h == "tokyo" else None
    M = {m["id"]: m for m in H["mods"]}
    if h == "tokyo": J = json.loads((R / "data/modules.json").read_text(encoding="utf-8")); M.update({m["id"]: m for m in (J if isinstance(J, list) else J["modules"])})
    en = dict(tm.d if tm else {}); en.update(t.d); get = lambda s: s if not THAI.search(s) else en.get(trh(s))
    EV = sorted({(v, (emb.get(v) or get(v) or v)) for x in ev + (H.get("events") or []) for v in (x.get("dates2027"), x.get("datesTypical"), x.get("name")) if v and THAI.search(v)}, key=lambda x: -len(x[0]))
    short = {}
    for o in L:
        for d in o["r"]["days"]: short[d["short"]] = head(get(M[d["mod"]]["title"]) or "")
    H["plans"] = [p for p in H["plans"] if not p["id"].startswith(h + "-skf-")]
    base = next((p["base"] for p in H["plans"] if p.get("gen") and not p.get("car") and p.get("base")), [])
    def name(i):
        th = head(M[i].get("short") or M[i]["title"]); e = get(M[i]["title"]); assert e, ("no English title", i)
        return th, head(e)
    for o in sorted(L, key=lambda o: (MO.index(o["month"]), o["n"])):
        r, mo, n = o["r"], o["month"], o["n"]
        if any("-sk9-" in p["id"] and mo in (p.get("months") or []) and len(p["days"]) == n for p in H["plans"]): cnt["skip: the hand-written 9-day sakura plans cover it"] += 1; continue      # their own day pages (sk9-*) are not in sakura_days.json
        mt, me = MN[mo]; mids = [d for d in r["days"] if d["kind"] not in ("arrival", "departure")]; a = sum(d["kind"] != "city" for d in mids); b = len(mids) - a; sk = o["sakura"]
        P = r["passes"]; pn = [x["name"] for x in P]; W = lambda x: f"{x['startDay']}–{x['endDay']}" if x["endDay"] > x["startDay"] else str(x["startDay"])
        nm = [name(i) for i in sk]; assert all(not THAI.search(e) for _, e in nm), nm
        base_yen, tot = r["cost"]["payPerRide"], r["cost"]["withPasses"]; save = base_yen - tot; sc = num(r["stats"]["meanMonthScore"])
        title = t(f"ซากุระ {n} วัน ({mt}): " + " · ".join([x for x, _ in nm[:3]] + pn), f"Cherry blossoms {n} days ({me}): " + " · ".join([x for _, x in nm[:3]] + pn))
        single = lambda i: "" if not P else (f" (ตั๋วเดี่ยวทั้งหมด {y(base_yen)} ประหยัด {y(save)})" if i == 0 else f" (all single tickets {y(base_yen)}, saves {y(save)})")
        tag = t(f"ดูซากุระ {len(sk)} จาก {len(mids)} วันเที่ยว: " + " · ".join(x for x, _ in nm) + f" · แผน {n} วัน ฐาน{BASE[h][0]} เดือน{mt} จังหวะปกติ: เดย์ทริป {a} วัน วันในเมือง {b} วัน + วันมาถึง + วันกลับ · ธีม ซากุระ · "
                + ("ใช้ " + " + ".join(f"{x['name']} (วันที่ {W(x)})" for x in P) if P else "ไม่ใช้พาส") + f" · ค่าเดินทางประมาณ {y(tot)} ต่อคน{single(0)} · คะแนนเดือนเฉลี่ย {sc}/5",
                f"Cherry blossoms on {len(sk)} of {len(mids)} sightseeing days: " + " · ".join(x for _, x in nm) + f" · {n}-day plan, {BASE[h][1]} base, {me}, normal pace: {s_(a, 'day trip')}, {s_(b, 'city day')} + arrival day + departure day · Theme: cherry blossoms · "
                + ("Uses " + " + ".join(f"{x['name']} (day{'s' if '–' in W(x) else ''} {W(x)})" for x in P) if P else "No pass") + f" · Travel cost about {y(tot)} per person{single(1)} · Monthly average score {sc}/5")
        days = []
        for d in r["days"]:
            q = next((x["name"] for x in P if x["id"] == d["passId"]), None) if d["passId"] else None
            u = t(*IC) if not q else t(f"{q} (ใช้คุ้ม)", f"{q} (covers this day)") if d["covered"] else t(f"{q} (อยู่ในช่วงพาส)", f"{q} (within the pass period)")
            x = {"n": d["n"], "mod": d["mod"], "passUsed": u}
            if d["kind"] == "arrival": x["season"] = t("วันแรก: เดินทางจากสนามบินเข้าที่พัก เที่ยวเบา ๆ ใกล้ที่พัก", "Day 1: travel from the airport to the hotel, light sightseeing near the hotel")
            elif d["kind"] == "departure": x["season"] = t("วันสุดท้าย: เดินทางไปสนามบิน เผื่อเวลาเช็คอิน", "Last day: travel to the airport, allow time for check-in")
            else:
                T, E = [], []
                for g in (tidy(w) if w.startswith("ข้อจำกัด") else w for w in d["why"] if not DROP.match(w) and not w.startswith("หมายเหตุ: ปกติจะถูกคัดออก")):
                    m = re.match(r"^เดือน(\S+?) (เหมาะ|ได้แค่) (\d)/5(?:: (.*))?$", g, re.S)
                    if m:
                        note = (m[4] or "").strip(); e = get(note) if note else ""
                        if e is None: cnt["month note without English"] += 1; continue
                        e = f"{me} fit {m[3]}/5" + (": " + e if e else "")
                    elif g.startswith("มีอีเวนต์เดือนนี้: "):
                        e = g.replace("มีอีเวนต์เดือนนี้: ", "Events this month: ")
                        for a_, b_ in EV:
                            if a_ in e: e = e.replace(a_, b_)
                    elif (q := re.match(r"^เช้าวันนี้ต้องเดินทางกลับฐานจาก (.+?) \(~(\d+) นาที\) จึงเป็นวันเบา(.*)$", g)):
                        e = f"This morning you travel back to the base from {short.get(q[1], q[1])} (~{q[2]} min), so the day is light" + (": cut it to half a day if you are tired" if q[3] else "")
                    else: e = get(g) or compose([g], M[d["mod"]], en)
                    if not e or THAI.search(e): cnt["dropped, no English: " + re.sub(r"[\d,.]+", "#", g)[:26]] += 1; continue
                    T.append(g); E.append(e)
                if T: x["season"] = t(" · ".join(T), " · ".join(E))
            days.append(x)
        a0, b0 = o["range"]
        warn = [t(f"วันแรกของทริปที่ตรงช่วงซากุระบานของทุกจุดในแผน: ราว {span(a0, b0, 0)} (คิดจากวันบานเต็มที่เฉลี่ยของสถานีกรมอุตุฯ ญี่ปุ่นที่ใกล้ที่สุด หรือช่วงบานที่ระบุของจุดนั้น) ถ้าไปนอกช่วงนี้บางจุดอาจยังไม่บานหรือร่วงแล้ว",
                  f"First day of the trip that fits the bloom at every sakura stop in this plan: about {span(a0, b0, 1)} (from the average full-bloom dates of the nearest Japan Meteorological Agency station, or the bloom period stated for the place). Outside it some places may not be open yet or already over"), t(*FORE)]
        warn += [w for w in r["warnings"] if t.get(w)][:3]
        H["plans"].append({"id": f"{h}-skf-{mo}{n:02d}", "sakura": True, "bloom": o["range"], "mode": h, "hub": h, "gen": True, "title": title, "tagline": tag,
            "who": t(f"แผนที่ระบบจัดให้สำหรับเดือน {mt} จากที่เที่ยวที่เหมาะกับเดือนนั้นและช่วงวันที่ใช้ Pass ให้คุ้ม ปรับจำนวนวันและเงื่อนไขเองได้ที่หน้า “เมือง” (จัดแพลนอัตโนมัติ)",
                     f"A plan the system made for {me} from places that suit the month, with pass days used well; change the number of days and conditions yourself on the “City” page (auto-plan)"),
            "base": base, "passes": [{"name": t(f"{x['name']} {x['days']} วัน", f"{x['name']} {x['days']} days"), "days": f"D{x['startDay']}–D{x['endDay']}", "adult": x["price"], "child": 0, "note": ""} for x in P]
                + [{"name": "Suica / PASMO / ICOCA", "days": t("ทุกวัน", "Daily"), "adult": 0, "child": 0, "note": t("ใช้กับรถไฟ/รถเมล์ส่วนที่นอกพาส", "Covers train/bus legs outside the pass")}],
            "xpass": [x["id"] for x in P], "transportBudget": {"adultJPY": round(tot), "note": t(f"ตั๋วเดี่ยวทั้งหมด {y(base_yen)}" + (f" → ใช้พาสแล้ว {y(tot)} (ประหยัด {y(save)})" if P else "") + " ค่าเดินทางต่อวันเป็นค่าประมาณ (ควรเช็คอีกครั้ง)",
                f"All single tickets {y(base_yen)}" + (f" → with the pass {y(tot)} (saves {y(save)})" if P else "") + ". Daily fares are estimates (check again)")},
            "bestSeason": t(f"{mt}: คะแนนเดือนเฉลี่ย {r['stats']['meanMonthScore']:.2f}/5", f"{me}: monthly average score {r['stats']['meanMonthScore']:.2f}/5"),
            "warnings": warn, "sources": [], "themes": ["sakura"], "months": [mo], "nDays": n, "days": days}); cnt[h] += 1
    F.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":") if not re.search(r'"(?:: |, )["\[{]', raw[:3000]) else None) + ("\n" if raw.endswith("\n") else ""), encoding="utf-8"); t.save()
# generated plans that carry the "sakura" theme without one day page that has cherry blossom in the plan's months (August, October, snow trips in February ...): drop the tag
SK = json.loads((R / "engine/sakura_days.json").read_text(encoding="utf-8")); PF = R / "data/plan_fix.json"; praw = PF.read_text(encoding="utf-8"); fix = json.loads(praw); fx = fix["relabel"]
for h in BASE:
    F = R / f"data/hub_{h}.json"; raw = F.read_text(encoding="utf-8"); doc = json.loads(raw); k = 0
    for p in doc["hub"]["plans"]:
        if not p.get("gen") or p.get("car") or any(d.get("mod") in SK[h].get(m, []) or (h, m, d.get("mod")) == ("sendai", "mar", "tokyo") for m in p.get("months") or [] for d in p["days"]): continue
        if "sakura" in (p.get("themes") or []) and len(p["themes"]) > 1: p["themes"].remove("sakura"); k += 1
        if "sakura" in fx.get(p["id"], []) and len(fx[p["id"]]) > 1: fx[p["id"]].remove("sakura"); k += 1
    if k: F.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":") if not re.search(r'"(?:: |, )["\[{]', raw[:3000]) else None) + ("\n" if raw.endswith("\n") else ""), encoding="utf-8"); cnt["sakura tag dropped " + h] = k
new = json.dumps(fix, ensure_ascii=False, separators=(",", ":") if not re.search(r'"(?:: |, )["\[{]', praw[:3000]) else None, indent=1 if praw.startswith("{\n \"") else None) + ("\n" if praw.endswith("\n") else "")
if json.loads(new) != json.loads(praw): PF.write_text(new, encoding="utf-8")
print(dict(cnt))
