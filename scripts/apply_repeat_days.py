"""Apply the day changes found by scripts/pick_repeat_days.mjs to the generated plans, Thai and English: day page, month text, warnings, day counts and month score.
python3 scripts/apply_repeat_days.py picks.json      then restate the fares: see recost_gen_plans.py. Texts are reused from other plans that already have the same page in the same month."""
import collections, json, pathlib, re, sys
R = pathlib.Path(__file__).resolve().parent.parent; sys.path.insert(0, str(R / "scripts"))
from en_add import En
PICK = json.load(open(sys.argv[1], encoding="utf-8")); PF = R / "data/plan_text.json"; praw = PF.read_text(encoding="utf-8"); PT = json.loads(praw); N = collections.Counter()
SC = re.compile(r"เหมาะ (\d)/5"); EST = re.compile(r"ประมาณ|estimate", re.I); num = lambda x: re.sub(r"\.?0+$", "", f"{x:.2f}") if "." in f"{x:.2f}" else str(x)
SAME = re.compile(r"ซ้ำสอง|ซ้ำ 2|ถูกจัดซ้ำ|appears? twice|repeat on two|จัดสองครั้ง|สองรอบ")
src = (R / "engine/plan_engine.js").read_text(encoding="utf-8"); m = re.search(r"RX_EST = /(.+?)/(i?)[;,]", src); EST = re.compile(m[1], re.I if m[2] else 0)


EM = dict(zip("ม.ค. ก.พ. มี.ค. เม.ย. พ.ค. มิ.ย. ก.ค. ส.ค. ก.ย. ต.ค. พ.ย. ธ.ค.".split(), "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()))


def en_counts(s, a, b):
    """'5 day trips, 3 days in the city' in any of its wordings -> the new numbers"""
    out, n = re.subn(r"\bday trips \d+ days, city days \d+ days", f"day trips {a} days, city days {b} days", s, count=1)
    if n: return out
    out, n = re.subn(r"\d+[- ](?:full[- ])?day[- ]?trip(?:s|\(s\))?,? (?:\+ |and |· |plus )?\d+ (?:(?:in-)?(?:city|town) day(?:s|\(s\))?|in-(?:city|town) day(?:s|\(s\))?|days? in (?:the )?(?:city|town))",
                     f"{a} day trip{'' if a == 1 else 's'}, {b} city day{'' if b == 1 else 's'}", s, count=1)
    return out if n else None


def last_score(s, v): return re.sub(r"\d(?:\.\d+)?/5(?!.*\d/5)", f"{v}/5", s, count=1, flags=re.S)


for h in "tokyo osaka nagoya fukuoka sapporo sendai okinawa".split():
    F = R / f"data/hub_{h}.json"; raw = F.read_text(encoding="utf-8"); doc = json.loads(raw); t = En(h); H = doc["hub"]
    M = {x["id"]: x for x in H["mods"] + (json.loads((R / "data/modules.json").read_text(encoding="utf-8")) if h == "tokyo" else [])}
    gen = [p for p in H["plans"] if p.get("gen") and not p.get("car")]; season, warn = {}, collections.defaultdict(dict)
    mo = lambda d: (re.match(r"เดือน(\S+) ", d.get("season") or "") or [0, ""])[1]
    seen = set()
    for p in gen:
        for d in p["days"]:
            k = (d["mod"], mo(d))
            if not k[1] or not SC.search(d["season"]): continue
            season.setdefault(k, d["season"])
            if k in seen: continue
            seen.add(k)
            for w in p.get("warnings") or []:                 # "วันที่ 3 <name>: …" of this page in this month
                if w.startswith(f"วันที่ {d['n']} ") and t.get(w): warn[k][w[len(f"วันที่ {d['n']} "):]] = (w, d["n"])
    for p in gen:
        c = PICK.get(p["id"])
        if not c or not c["days"]: continue
        gone = {p["days"][int(n) - 1]["mod"] for n in c["days"]}
        for n, ch in c["days"].items():
            d = p["days"][int(n) - 1]; k = (ch["mod"], mo(d)); assert d["n"] == int(n) and k in season, (p["id"], n, k)
            d["mod"] = ch["mod"]; d["season"] = season[k]
            p["warnings"] = [w for w in p.get("warnings") or [] if not w.startswith(f"วันที่ {n} ")]
            for body, (w, dn) in warn[k].items():
                e = t.get(w); e2 = re.sub(rf"\b(Day|day) {dn}\b", rf"\g<1> {n}", e, count=1)
                if e2 == e and int(n) != dn: N["warning english without day number"] += 1; continue
                p["warnings"].append(t(f"วันที่ {n} {body}", e2))
        if not c["left"]: p["warnings"] = [w for w in p["warnings"] if "ใช้วันในเมืองซ้ำ" not in w]
        p["warnings"].sort(key=lambda w: int((re.match(r"วันที่ (\d+) ", w) or [0, 99])[1]))
        mids = [d for d in p["days"] if SC.search(d.get("season") or "")]; v = sum(int(SC.search(d["season"])[1]) for d in mids) / len(mids); city = sum(M[d["mod"]]["kind"] == "city" for d in mids); trip = len(mids) - city
        est = sum(bool(EST.search(str((M[d["mod"]].get("fare") or {}).get("note") or ""))) for d in mids)
        for i, w in enumerate(p["warnings"]):
            if re.match(r"ค่าโดยสาร \d+ จาก \d+ วันเป็นค่าประมาณจากฐานข้อมูล", w):
                p["warnings"][i] = t(re.sub(r"\d+ จาก \d+", f"{est} จาก {len(mids)}", w, count=1), f"Fares for {est} of {len(mids)} days are database estimates (round trip per adult); check with Jorudan/Navitime before buying a pass")
        cnt = lambda s: re.sub(r"เดย์ทริป \d+ วัน วันในเมือง \d+ วัน", f"เดย์ทริป {trip} วัน วันในเมือง {city} วัน", s, count=1)
        if "hakata-old-town" in gone and "Hakata Old Town" in p["title"]:   # the day kept there in July is the Gion Yamakasa festival
            e = t.get(p["title"]); p["title"] = t(p["title"].replace("Hakata Old Town", "Hakata Gion Yamakasa"), re.sub(r"Hakata [Oo]ld [Tt]own", "Hakata Gion Yamakasa", e))
        old = p["tagline"]; e = t.get(old); e2 = en_counts(e, trip, city)
        if not e2: N["tagline english not matched"] += 1; print("  EN?", p["id"], e[:160]); e2 = e
        p["tagline"] = t(last_score(cnt(old), num(v)), last_score(e2, num(v)))
        if p.get("bestSeason"):
            e = t.get(p["bestSeason"]) or re.sub("|".join(map(re.escape, EM)), lambda q: EM[q[0]], p["bestSeason"].split(":")[0]).replace("หลายเดือน", "Multiple months") + ": average monthly score 0/5"; p["bestSeason"] = t(re.sub(r"\d(?:\.\d+)?/5", f"{v:.2f}/5", p["bestSeason"]), re.sub(r"\d(?:\.\d+)?/5", f"{v:.2f}/5", e))
        x = PT.get(p["id"])
        if x:
            x["th"]["tagline"] = last_score(cnt(x["th"]["tagline"]), num(v)); e2 = en_counts(x["en"]["tagline"], trip, city)
            if not e2: N["text english not matched"] += 1; print("  PT?", p["id"], x["en"]["tagline"][-200:]); e2 = x["en"]["tagline"]
            x["en"]["tagline"] = last_score(e2, num(v))
            if not c["left"]:
                for l in ("th", "en"): x[l]["who"] = " · ".join(q for q in x[l]["who"].split(" · ") if not SAME.search(q))
            lost = gone - {d["mod"] for d in p["days"]}
            if "hakata-old-town" in lost: x["th"]["title"] = x["th"]["title"].replace("ฮากาตะเมืองเก่า", "Hakata Gion Yamakasa"); x["en"]["title"] = re.sub(r"(?:Hakata Old Town|[Oo]ld Hakata|Hakata old town)", "Hakata Gion Yamakasa", x["en"]["title"])
            if lost: print("  CHECK", p["id"], sorted(lost), "|", x["th"]["title"], "|", x["th"]["tagline"][:150])
        N["plans"] += 1; N["days"] += len(c["days"])
    F.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":") if not re.search(r'"(?:: |, )["\[{]', raw[:3000]) else None), encoding="utf-8"); t.save()
PF.write_text(json.dumps(PT, ensure_ascii=False, indent=0), encoding="utf-8")
print(dict(N))
