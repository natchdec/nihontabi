"""Shortens the "this month" note of generated plan days. The planner used to store its whole scoring text there (theme match, popularity,
fare, pass period ...); a visitor only needs the month note, events, closures and overnight notes. Same choice as seasonShort() in index.html.
Moves the English along. Idempotent. Usage: python3 scripts/short_season.py [--dry]"""
import collections, json, pathlib, re, sys
R = pathlib.Path(__file__).resolve().parent.parent; sys.path.insert(0, str(R / "scripts"))
from en_hash import trh
DRY = "--dry" in sys.argv; THAI = re.compile(r"[\u0e01-\u0e3a\u0e40-\u0e59]")
DROP = re.compile(r"^(ไม่)?ตรงธีม|^ความนิยม|^เดินทางเที่ยวเดียว|^อยู่นอกช่วงพาส|^อยู่ในช่วง |^ค่าใช้จ่ายเพิ่มที่พาส|^วันในเมือง|^ผู้ใช้กำหนด|^วันแรกหลังลงเครื่อง|^วันก่อนกลับ|^วันพัก/วันเบา|^ค่าตั๋ว")
CLOSE = re.compile(r"^(ข้อจำกัด/วันปิด: |[Rr]estrictions?/clos\w+: |[Cc]losures?/restrictions?: |[Rr]estrictions? or clos\w+: |[Rr]estrictions? and clos\w+: )")
def tidy(s):  # a closure note that was cut in the middle of a word: go back to the last complete part
    s = s.rstrip()
    if s.endswith("…"): return s
    m = CLOSE.match(s); h = m.end() if m else 0; body = s[h:]
    if len(body) < 120 or (re.search(r"[)”.]$", body) and not THAI.search(body[-3:]) and body.count("(") == body.count(")")): return s
    if body.count("(") > body.count(")"): body = body[:body.rfind("(")].rstrip(" ;,")
    else:
        k = max(body.rfind("; "), body.rfind(" / ")); k = k if k > 60 else body.rfind(" ")
        body = body[:k].rstrip(" ;,/")
    return s[:h] + body.rstrip("…").rstrip() + " …"
MON = dict(zip("ม.ค. ก.พ. มี.ค. เม.ย. พ.ค. มิ.ย. ก.ค. ส.ค. ก.ย. ต.ค. พ.ย. ธ.ค.".split(), "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()))
def compose(seg, m, en):  # English built from the page's own month notes and closures, for plans that never had a translation
    out = []; notes = {str(v.get("note", "")).strip(): 1 for v in (m.get("months") or {}).values() if isinstance(v, dict)}
    for g in seg:
        a = re.match(r"^เดือน(\S+?) (?:เหมาะ|ได้แค่) (\d)/5(?:: (.*))?$", g, re.S); c = CLOSE.match(g); e = None
        if a and a.group(1) in MON:
            note = (a.group(3) or "").strip(); en_note = en.get(trh(note)) if note in notes and THAI.search(note) else note if not THAI.search(note) else None
            if en_note is not None: e = f"{MON[a.group(1)]} fit {a.group(2)}/5" + (": " + en_note if en_note else "")
        elif c:
            body = g[c.end():].rstrip(" …")
            for x in m.get("closures") or []:
                if str(x).startswith(body[:100]) and en.get(trh(x)): e = tidy("Restrictions/closures: " + en[trh(x)][:170]) if len(en[trh(x)]) > 170 else "Restrictions/closures: " + en[trh(x)]; break
        elif (b := re.match(r"^ทริปค้างคืนต่อเนื่อง วันที่ (\d+)[–-](\d+): คืนนี้(.*)$", g)): e = f"Overnight trip, days {b.group(1)}–{b.group(2)}: " + ("last night away, back to base next morning" if "คืนสุดท้าย" in b.group(3) else "tonight you sleep away from base (leave the big luggage at the base hotel)")
        if e is None: miss[g[:60]] += 1; return None
        out.append(e)
    return " · ".join(out)
miss = collections.Counter()
st = collections.Counter(); other = collections.Counter()
if __name__ == "__main__":
    for h in "tokyo osaka nagoya fukuoka sapporo sendai okinawa".split():
        p = R / f"data/hub_{h}.json"; ep = R / f"data/en/hub_{h}.json"; raw = p.read_text(encoding="utf-8"); eraw = ep.read_text(encoding="utf-8"); D = json.loads(raw); en = json.loads(eraw); moved = {}; mods = {m["id"]: m for m in D["hub"]["mods"]}
        for pl in D["hub"]["plans"]:
            for d in pl["days"]:
                s = d.get("season") or ""
                if " · " not in s or not (s.startswith("เดือน") or "ความนิยม" in s): continue
                seg = s.split(" · "); keep = [i for i, g in enumerate(seg) if not DROP.match(g)]
                for i in keep[1:]: other[re.sub(r"[\d,.]+", "#", seg[i])[:14]] += 1
                n = " · ".join(tidy(seg[i]) for i in keep)
                if n == s: continue
                e = en.get(trh(s)); d["season"] = n; st["thai"] += 1; moved[trh(s)] = 1
                if en.get(trh(n)): continue
                if not e:
                    ne = compose([tidy(seg[i]) for i in keep], mods.get(d.get("mod") or d.get("mid"), {}), en); st["english composed" if ne else "no english"] += 1
                    if ne: en[trh(n)] = ne
                    continue
                es = e.split(" · ")
                if len(es) != len(seg):
                    ek = [0] + [i for i, g in enumerate(es) if i and (CLOSE.match(g) or re.match(r"(?i)event|there is an event", g))]
                    st["english rebuilt"] += 1
                else: ek = keep
                ne = " · ".join(tidy(es[i]) for i in ek)
                if THAI.search(ne): st["thai in english"] += 1; print(ne[:300]); continue
                en[trh(n)] = ne
        used = set()
        def lv(o):
            if isinstance(o, str):
                if THAI.search(o): used.add(trh(o))
            elif isinstance(o, list): [lv(x) for x in o]
            elif isinstance(o, dict): [(lv(k), lv(v)) for k, v in o.items()]
        lv(D)
        for k in moved:
            if k not in used: en.pop(k, None)
        sep = lambda r: (",", ":") if not re.search(r'"(?:: |, )["\[{]', r[:3000]) else None
        if not DRY: p.write_text(json.dumps(D, ensure_ascii=False, separators=sep(raw)), encoding="utf-8"); ep.write_text(json.dumps(en, ensure_ascii=False, separators=sep(eraw)), encoding="utf-8")
        print(h, len(raw) // 1000, "->", len(json.dumps(D, ensure_ascii=False, separators=sep(raw))) // 1000, "k chars")
    print(dict(st)); print(other.most_common(20)); print("not composed", miss.most_common(15))
