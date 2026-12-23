"""One pass over all visitor text (Thai and its English together): no internal words ("module", slugs, field names), no check dates in the future,
no "saves ¥-1,234". Idempotent. Changes the Thai string and moves its English to the new key, so nothing loses its translation.
Files: data/hub_*.json, data/plans.json, data/modules.json, data/en/*.json, data/en/tpl.json, data/i18n_en.json.  Usage: python3 scripts/clean_text.py [--dry]"""
import collections, json, pathlib, re, sys
R = pathlib.Path(__file__).resolve().parent.parent; sys.path.insert(0, str(R / "scripts"))
from en_hash import trh
DRY = "--dry" in sys.argv; THAI = re.compile(r"[\u0e00-\u0e7f]")
HUBS = "tokyo osaka nagoya fukuoka sapporo sendai okinawa".split()
docs = {f"hub_{h}": json.loads((R / f"data/hub_{h}.json").read_text(encoding="utf-8")) for h in HUBS}
docs["plans"] = json.loads((R / "data/plans.json").read_text(encoding="utf-8")); docs["modules"] = json.loads((R / "data/modules.json").read_text(encoding="utf-8"))
allmods = {m["id"]: m for d in docs.values() for m in (d["hub"]["mods"] if isinstance(d, dict) and "hub" in d else d if isinstance(d, list) else d.get("modules", [])) if isinstance(m, dict) and "id" in m and "day" in m}
short = lambda t: re.split(r"[:：(（]", str(t))[0].strip()
SLUG = r"([a-z]+(?:-[a-z0-9]+)+)"
def th_name(m): i = m.group(1); return "“" + short(allmods[i]["title"]) + "”" if i in allmods else i
def en_name(slug): return slug.replace("-", " ").title()

KANJI = {"石垣島・竹富島": "เกาะอิชิงากิและทาเคโตมิ", "宮古島": "เกาะมิยาโกะ", "久米島": "เกาะคุเมจิมะ", "周防大島": "เกาะซูโอะโอชิมะ", "友ヶ島": "โทโมกาชิมะ", "赤湯温泉・南陽市": "อาคายุออนเซ็น"}
KANJI_EN = {"石垣島・竹富島": "Ishigaki and Taketomi", "宮古島": "Miyako Island", "久米島": "Kumejima", "周防大島": "Suo-Oshima", "友ヶ島": "Tomogashima", "赤湯温泉・南陽市": "Akayu Onsen"}
RX_KEN = re.compile(r"(^|: | · |[Ff]rom |[Tt]o |Day \d+ )(" + "|".join(KANJI_EN) + r")(?=$|:| · | ~|,| \(~| to | and )")
def kanji_en(s): return RX_KEN.sub(lambda m: m.group(1) + KANJI_EN[m.group(2)], s) if re.search("[A-Za-z]", s) else s
def kanji_name(m): return m.group(1) + KANJI[m.group(2)]
TH = [
 (r"จึงประหยัดได้น้อยกว่าที่แสดง", "(รวมในค่าเดินทางแล้ว)"), (r"(?<=\) )regular ticket price", "ค่าตั๋วปกติ"),
 (r"มันซาม\u0c4bโม|มันซามโมะ", "มันซาโมะ"),
 (r"(^|: | · |วันที่ \d+ |จาก |ไป |“)(" + "|".join(KANJI) + r")(?: \((?:โทโมกาชิมะ|Akayu Onsen / Nanyo)\))?(?=$|[:：”]| · | ~| ไป| และ| \(~| \(#| ถึง)", kanji_name),
 (r"\s*\(\s*(?:ข้อมูล\s*)?cover\.partial\s*\)", ""), (r"\s*\(cover\.confidence = unverified\)", ""), (r"\s*\(xpass\)", ""),
 (r"รถเอกชนช่วงท้ายต้องจ่ายเอง ส่วนที่ประหยัดจริงจะน้อยกว่าที่แสดงตามค่ารถช่วงนั้น", "รถเอกชนช่วงท้ายต้องจ่ายเอง จึงประหยัดได้น้อยกว่าที่แสดง"),
 (r"ข้อมูลพาสในแคตตาล็อกมีความมั่นใจระดับ \S+ ควรตรวจราคา/เงื่อนไขอีกครั้ง", "ควรตรวจราคาและเงื่อนไขกับเว็บทางการอีกครั้ง"),
 (r"เป็นค่าประมาณจากข้อมูลโมดูล", "เป็นค่าประมาณ"), (r"เป็นค่าประมาณจากโมดูล", "เป็นค่าประมาณ"), (r"ประมาณจากข้อมูลโมดูล", "ประมาณการ"),
 (r"\s*ตามข้อมูลโมดูล(?=\))", " โดยประมาณ"), (r"ตามข้อมูลโมดูล\s*;?\s*", "ค่าประมาณ "), (r"ใช้โมดูลในเมืองนี้ซ้ำเป็น", "กลับมาเมืองนี้อีกครั้งเป็น"),
 (r"อนุมานจากธง (\S+) ของโมดูล", r"อนุมานจากเส้นทาง \1"), (r"ระบบอนุมานจากธง JR East/Tokyo Wide ของโมดูล \(เส้นทาง JR\)", "จึงประเมินจากเส้นทาง JR"),
 (r"ใช้เส้นทางในโมดูล", "ใช้เส้นทางหลัก"), (r"ตามเส้นทางในโมดูล", "ตามเส้นทางของฐานนี้"), (r"โมดูลนี้แนะนำให้ค้างคืน", "ที่นี่แนะนำให้ค้างคืน"),
 (r"\[?ค่าโดยสารทั้งหมดในโมดูลนี้เป็นเที่ยวเดียว", "[ค่าโดยสารในหน้านี้เป็นเที่ยวเดียว"), (r"ค่าโดยสารทั้งโมดูลเป็นเที่ยวเดียว", "ค่าโดยสารในหน้านี้เป็นเที่ยวเดียว"),
 (r"โมดูล(?:แยก|หลัก)?\s*" + SLUG, lambda m: "หน้า " + th_name(m)), (r"(?<![\w/=%.-])" + SLUG + r"(?![\w/=%.-])", th_name),
 (r"ดูโมดูลของแต่ละวัน", "ดูในแต่ละวัน"), (r"ไม่มีเทศกาลหลัก(?:ของ|ใน)โมดูลนี้", "ไม่มีเทศกาลหลักที่นี่"), (r"ค่ารถรายโมดูล", "ค่ารถรายวัน"), (r"รายโมดูล", "รายวัน"),
 (r"ทุกโมดูล", "ทุกวันเที่ยว"), (r"แต่ละโมดูล", "แต่ละวันเที่ยว"), (r"ค่าโดยสารตามโมดูล", "ค่าโดยสารประมาณการ"), (r"\(ตามโมดูล\s*", "(ข้อมูล "), (r"\s*\(โมดูลอื่น\)", " (อีกหน้า)"),
 (r"(?:ใน|ของ|จาก)โมดูลนี้", "ในหน้านี้"), (r"โมดูลนี้", "หน้านี้"), (r"โมดูลหลัก", "หน้าหลัก"), (r"ดูโมดูล\s*", "ดูหน้า "), (r"โมดูล\s*(?=[A-Za-z])", "หน้า "), (r"โมดูล\s*(?=[;,)]|$)", "หน้านี้"), (r"โมดูล\s*", "หน้า"),
 (r"Jorudan ม\.ค\. 2027 ยืนยัน", "Jorudan ค้นล่วงหน้าสำหรับเดินทาง ม.ค. 2027"), (r"Jorudan ยืนยัน ม\.ค\. 2027", "Jorudan ค้นล่วงหน้าสำหรับเดินทาง ม.ค. 2027"),
 (r"Jorudan ม\.ค\. 2027", "Jorudan ค้นล่วงหน้าสำหรับเดินทาง ม.ค. 2027"), (r"วันค้น 19 ม\.ค\. 2027", "ค้นล่วงหน้าสำหรับเดินทาง 19 ม.ค. 2027"),
 (r"→ (ประหยัด ¥[\d,]+) · ประหยัดราว ¥[\d,]+", r"→ \1"), (r"→ (ขาดทุน ¥[\d,]+) · ประหยัดราว ¥-[\d,]+", r"→ \1"), (r"\(ประหยัด ¥-([\d,]+)\)", r"(แพงกว่าตั๋วเดี่ยว ¥\1)"), (r"ประหยัดราว ¥-([\d,]+)", r"แพงกว่าตั๋วเดี่ยว ¥\1"),
]
EN = [
 (r"[,;.]?\s*(?:so|thus|therefore)?,?\s*(?:the )?(?:actual|real) savings? (?:will|may|are|is) (?:be )?(?:less|lower|smaller) than [^.·]*\.?", " (already counted in the transport cost)"),
 (r"友ヶ島 \((Tomogashima)\)", r"\1"), (r"赤湯温泉・南陽市 \(Akayu Onsen / Nanyo\)", "Akayu Onsen"), (r"赤湯温泉・南陽市", "Akayu Onsen"), (r"(^|: | · |from |to |Day \d+ )友ヶ島", r"\1Tomogashima"),
 (r"\s*\((?:data:? ?)?cover\.partial(?: data)?\)", ""), (r"\s*\(cover\.confidence ?=? ?unverified\)", ""), (r"\s*\(xpass\)", ""),
 (r"(estimates?) (?:based on|from|using) (?:the )?module(?:'s)? data", r"\1"), (r",?\s*(?:per|from|based on|according to|using|by) (?:the )?module(?:'s)? data(?=\))", ", estimated"), (r"module data", "our estimates"),
 (r"\bmodule " + SLUG, lambda m: "“" + en_name(m.group(1)) + "”"), (SLUG + r" module\b", lambda m: "“" + en_name(m.group(1)) + "”"),
 (r"\b(this|the|a|an|another|each|every|main|same|separate|other) module\b", lambda m: m.group(1) + " page"), (r"\bin (this|the) page\b", r"on \1 page"), (r"\b(see|via) the “", r"\1 “"), (r"\bmodules\b", "pages"), (r"\bmodule\b", "page"), (r"(?<![\w/=%.-])" + SLUG + r"(?![\w/=%.-])", lambda m: "“" + en_name(m.group(1)) + "”" if m.group(1) in allmods else m.group(1)), (r"\bModules\b", "Pages"), (r"\bModule\b", "Page"),
 (r"(?<=Jorudan)[, ]*\(?(?:confirmed|verified),? (?:in )?(Jan(?:uary)?\.? 2027)", r" searched ahead for travel in \1"), (r"Jorudan,? (Jan(?:uary)?\.? 2027),? (?:confirmed|verified)", r"Jorudan, searched ahead for travel in \1"),
 (r"Jorudan( route search)?,? \(?(?:in )?(Jan(?:uary)?\.? 2027)", r"Jorudan\1, searched ahead for travel in \2"), (r"search(?:ed)?(?: date)?:? (?:on )?(?:19 Jan|Jan(?:uary)? 19),? 2027", "searched ahead for travel on 19 Jan 2027"),
 (r"(savings? (?:of )?¥[\d,]+|saves? (?:about )?¥[\d,]+) · (?:approx\.?|about|roughly|around)[^·]*?¥[\d,]+[^·]*$", r"\1"), (r" · (?:approx\.?|about|roughly|around|saves?|savings?)[^·]*¥ ?[-−][\d,]+[^·]*$", ""),
 (r"(?:saves?|savings?(?: of)?) (?:about |approx\.? |~)?(?:¥ ?[-−]|[-−]¥)([\d,]+)", r"costs ¥\1 more than single tickets"),
]
TH = [(re.compile(a), b) for a, b in TH]; EN = [(re.compile(a, re.I if "Jorudan" in a or "sav" in a else 0), b) for a, b in EN]
def sub(rules, s):
    if s.startswith("http"): return s
    for rx, b in rules: s = rx.sub(b, s)
    return s
cnt = collections.Counter(); left = collections.Counter()
def walk(o, name, D, moves):
    if isinstance(o, str):
        if not THAI.search(o): return kanji_en(o)
        n = sub(TH, o)
        if n != o:
            cnt[name] += 1; moves[trh(o)] = n
        for m in re.finditer(r".{0,20}โมดูล.{0,15}|ประหยัด\S* ¥-\S+|Jorudan[^)]{0,30}2027 ยืนยัน", n): left[m.group(0)] += 1
        return n
    if isinstance(o, list): return [walk(x, name, D, moves) for x in o]
    if isinstance(o, dict): return {walk(k, name, D, moves) if THAI.search(k) else k: walk(v, name, D, moves) for k, v in o.items()}
    return o
def dump(p, o):
    raw = p.read_text(encoding="utf-8"); sep = (",", ":") if not re.search(r'"(?:: |, )["\[{]', raw[:3000]) else None
    p.write_text(json.dumps(o, ensure_ascii=False, separators=sep), encoding="utf-8")
eleft = collections.Counter()
if __name__ == "__main__":
    for name, d in docs.items():
        ep = R / f"data/en/{name}.json"; D = json.loads(ep.read_text(encoding="utf-8")); moves = {}
        new = walk(d, name, D, moves); nen = 0
        for k, n in moves.items():
            e = D.get(k)
            if e is not None: D[trh(n)] = sub(EN, e)
        keep = set()
        def lv(o):
            if isinstance(o, str):
                if THAI.search(o): keep.add(trh(o))
            elif isinstance(o, list): [lv(x) for x in o]
            elif isinstance(o, dict): [(lv(k), lv(v)) for k, v in o.items()]
        lv(new)
        for k in moves:
            if k not in keep: D.pop(k, None)
        for k in list(D):
            v = kanji_en(sub(EN, D[k]))
            if v != D[k]: D[k] = v; nen += 1
            for m in re.finditer(r".{0,25}\bmodule.{0,15}|sav\w+ ¥ ?[-−]\S+|Jorudan.{0,25}(?:confirmed|verified).{0,10}2027", D[k], re.I): eleft[m.group(0)] += 1
        print(name, "thai", cnt[name], "| english", nen, "| without English:", sum(1 for k in keep if k not in D))
        if not DRY: dump(R / f"data/{name}.json", new); dump(ep, D)
    tp = R / "data/en/tpl.json"; T = json.loads(tp.read_text(encoding="utf-8")); T2 = [[sub(TH, a), sub(EN, b)] for a, b in T]; print("templates", sum(a != b for a, b in zip(T, T2)))
    ip = R / "data/i18n_en.json"; I = json.loads(ip.read_text(encoding="utf-8")); I2 = {sub(TH, k): sub(EN, v) if isinstance(v, str) else v for k, v in I.items()}; print("ui strings", sum(1 for k in I if k not in I2))
    if not DRY: dump(tp, T2); dump(ip, I2)
    print("left thai", sum(left.values()), left.most_common(25)); print("left english", sum(eleft.values()), eleft.most_common(25))
