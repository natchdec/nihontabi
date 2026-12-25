"""Month notes said "บานเต็มราว .–. (ช่วงปีทั่วไป ...)": the dates were lost long ago. Put them back from data/seasons.json (JMA full-bloom normals of the
nearest station: 10-year normal – 30-year normal), Thai and English, in the day pages and in the plans that copied the note. Idempotent.
usage (repo root): python3 scripts/fix_bloom_dates.py"""
import json, pathlib, re, sys
R = pathlib.Path(__file__).resolve().parent.parent; sys.path.insert(0, str(R / "scripts"))
from en_hash import trh
ST = {x["jp"]: x for x in json.loads((R / "data/seasons.json").read_text(encoding="utf-8"))["stations"]}
MT = {"03": ("มี.ค.", "Mar"), "04": ("เม.ย.", "Apr"), "05": ("พ.ค.", "May")}
def span(st):
    a, b = sorted({ST[st]["full"].get("r10") or ST[st]["full"]["n"], ST[st]["full"]["n"]})[0], max(ST[st]["full"].get("r10") or "", ST[st]["full"]["n"])
    d = lambda x: str(int(x[3:]))
    f = lambda i: (f"{d(a)} {MT[a[:2]][i]}" if a == b else f"{d(a)}–{d(b)} {MT[a[:2]][i]}" if a[:2] == b[:2] else f"{d(a)} {MT[a[:2]][i]}–{d(b)} {MT[b[:2]][i]}")
    return f(0), f(1)
# start of the place name in the note -> nearest JMA station (same as data/flowers.json); two mountain/basin places bloom later than their station, so words from their own notes
WHERE = {"ปราสาทฮิเมจิ": "神戸", "อาราชิยามะ": "京都", "สวนนารา": "奈良", "สวนปราสาทโอซาก้า": "大阪", "สวนเค็นโรคุเอ็น": "金沢", "สวนสาธารณะอาคาชิ": "神戸", "วัดไดโงจิ": "京都", "สวนโฮ เมืองนางาฮามะ": "彦根",
         "สวนปราสาทโอกาซากิ": "名古屋", "ปราสาทคุมาโมโตะ": "熊本", "คันดินแม่น้ำฮิโนกิไน": "秋田", "สวนปราสาทฟุนาโอกะ": "仙台", "สวนสาธารณะฮิโรซากิ": "青森", "สวนเซนชู": "秋田", "สวนเทนโชจิ": "盛岡"}
FIXED = {"ภูเขาโยชิโนะ": ("ต้น–กลาง เม.ย.", "early to mid Apr"), "สวนปราสาทซึรุงะ": ("กลาง–ปลาย เม.ย.", "mid to late Apr")}
RX = re.compile(r"(ซากุระ Top 100: )([^·]*?)( บานเต็มราว )\.–\."); DOT = re.compile(r"\.\s?[–-]\s?\.(?=\s|$|\))"); n = miss = 0
def when(place):
    for k, v in FIXED.items():
        if place.startswith(k): return v
    for k, v in WHERE.items():
        if place.startswith(k): return span(v)
    raise SystemExit("no station for " + place)
for h in "osaka nagoya fukuoka sendai".split():
    F, E = R / f"data/hub_{h}.json", R / f"data/en/hub_{h}.json"; raw, eraw = F.read_text(encoding="utf-8"), E.read_text(encoding="utf-8"); doc, en = json.loads(raw), json.loads(eraw); old = set()
    def walk(o):
        global n, miss
        if isinstance(o, str):
            m = RX.search(o)
            if not m: return o
            th, e_ = when(m[2]); new = RX.sub(lambda q: q[1] + q[2] + q[3] + th, o, count=1); e = en.get(trh(o)); n += 1
            if e:
                e2 = DOT.sub(e_, e, count=1)          # some English versions never had the bloom sentence: they keep their text
                if e2 == e and re.search("full bloom", e, re.I): print("  EN without date:", e[-200:])
                en[trh(new)] = e2; old.add(trh(o))
            else: miss += 1
            return new
        return [walk(x) for x in o] if isinstance(o, list) else {k: walk(v) for k, v in o.items()} if isinstance(o, dict) else o
    doc = walk(doc)
    for k in old: en.pop(k, None)
    s = lambda r: (",", ":") if not re.search(r'"(?:: |, )["\[{]', r[:3000]) else None
    assert ".–." not in json.dumps(doc, ensure_ascii=False)
    F.write_text(json.dumps(doc, ensure_ascii=False, separators=s(raw)) + ("\n" if raw.endswith("\n") else ""), encoding="utf-8"); E.write_text(json.dumps(en, ensure_ascii=False, separators=s(eraw)) + ("\n" if eraw.endswith("\n") else ""), encoding="utf-8")
    print(h, "left in English", sum(bool(DOT.search(v)) for v in en.values()))
print("notes fixed", n, "without English", miss); print({k: span(v) for k, v in WHERE.items()})
