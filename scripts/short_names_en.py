"""Short place names ("เกาะเคราม่า" from "เกาะเคราม่า: ...") are used in titles and notes that code puts together. This adds their English to
data/i18n_en.json so those lines are translated too. Takes the part before the first ":" or "(" of a module title in both languages.
Usage: python3 scripts/short_names_en.py   (idempotent; prints names it could not pair)"""
import json, pathlib, re, sys
R = pathlib.Path(__file__).resolve().parent.parent; sys.path.insert(0, str(R / "scripts"))
from en_hash import trh
THAI = re.compile(r"[\u0e01-\u0e3a\u0e40-\u0e59]"); CJK = re.compile(r"[\u3040-\u30ff\u4e00-\u9fff]")
FIX = {"มื้อเย็นอากูบุตะ": "Agu pork dinner", "ฯลฯ": "etc.", "นาโก้": "Nago", "ไคจูโดโระ": "Kaichu-doro causeway", "ภาคเหนือโอกินาวา": "Northern Okinawa", "เกาะเหนือนาโกะ": "Islands north of Nago",
       "ว่ายน้ำถ้ำสีน้ำเงินที่มาเอดะ และชมหินช้างที่มันซาโมะ": "Maeda Blue Cave and Cape Manzamo", "นาฮะสายกิน": "Naha food day", "นาฮะสายชิล": "Easy day in Naha", "วันแรก": "Day 1", "วันสุดท้าย": "Last day"}
short = lambda t: re.split(r"\s*[:：(（]|\s[–—]\s", t)[0].strip()
p = R / "data/i18n_en.json"; raw = p.read_text(encoding="utf-8"); I = json.loads(raw); n = 0; bad = []
def add(k, v, force=False):
    global n
    k = re.sub(r"\d[\d,.]*", "#", k)
    if "#" in k or (k in I and not force) or I.get(k) == v: return
    I[k] = v; n += 1
for k, v in FIX.items(): add(k, v, k not in I)
for h in "tokyo osaka nagoya fukuoka sapporo sendai okinawa".split():
    en = json.loads((R / f"data/en/hub_{h}.json").read_text(encoding="utf-8")); mods = json.loads((R / f"data/hub_{h}.json").read_text(encoding="utf-8"))["hub"]["mods"]
    if h == "tokyo":
        en.update(json.loads((R / "data/en/modules.json").read_text(encoding="utf-8"))); mm = json.loads((R / "data/modules.json").read_text(encoding="utf-8")); mods = mods + (mm if isinstance(mm, list) else mm.get("modules", []))
    for m in mods:
        th = short(m["title"]); e = en.get(trh(m["title"]))
        if not THAI.search(th) or not e: continue
        s = short(e)
        if THAI.search(s) or CJK.search(s) or len(s) < 3: bad.append((h, m["id"], th, s)); continue
        add(th, s)
sep = (",", ":") if '": "' not in raw[:400] else None
ind = 1 if raw[:3] == "{\n " and raw[3] != " " else 2 if raw[:4] == "{\n  " else None
p.write_text(json.dumps(I, ensure_ascii=False, separators=sep, indent=ind) + ("\n" if raw.endswith("\n") else ""), encoding="utf-8"); print("added", n, "of", len(I), "| not paired", bad)
