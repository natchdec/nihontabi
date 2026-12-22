"""Okinawa: two places our text named could not be found in any open or official source (checked 2026-12-22), so the text now names the real place.
  "Kitanakagusuku Castle Ruins (北中城城跡)" -> Nakagusuku Castle (中城城跡), which stands on the border of both villages (Agency for Cultural Affairs database)
  "Kayo Bay Mangroves (嘉陽湾マングローブ)" -> the mangrove boardwalk at Wansaka Oura Park (Nago City natural monument)
Idempotent. Run scripts/add_tabelog_links.py and scripts/stamp_data.mjs afterwards."""
import json, pathlib, sys
R = pathlib.Path(__file__).resolve().parent.parent; sys.path.insert(0, str(R / "scripts"))
from en_add import En
F = R / "data/hub_okinawa.json"; raw = F.read_text(encoding="utf-8"); doc = json.loads(raw); M = {m["id"]: m for m in doc["hub"]["mods"]}; t = En("okinawa")
G = lambda la, lo: dict(gps=f"{la:.5f}, {lo:.5f}", gpsSrc="osm", map=f"https://www.google.com/maps/search/?api=1&query={la:.5f},{lo:.5f}")
CASTLE = G(26.28393, 127.80116); HOURS = t("รับเข้าชม 8:30–17:00 (ถึง 18:00 พ.ค.–ก.ย.); ที่จอดรถฟรีราว 57 คัน (ควรเช็คอีกครั้ง)", "Last entry 17:00, open from 8:30 (until 18:00 May–Sep); free parking for about 57 cars (check again)")
PARK = dict(name=t("สวนนากากุสุกุ (中城公園)", "Nakagusuku Park (中城公園)"), hi=t("สวนสาธารณะของจังหวัดรอบปราสาทนากากุสุกุ คร่อมสองหมู่บ้าน มีทางเดินชมวิวทะเล", "The prefectural park around Nakagusuku Castle, spanning both villages, with sea-view paths"),
            dur=t("1 ชม.", "1 hr"), cost=t("เข้าฟรี", "Free entry"), book=t("ไม่ต้องจอง", "No booking needed"), tip=t("เดินต่อจากปราสาทได้เลย", "Easy to add right after the castle"), **CASTLE)
BAD = "北中城城跡"
m = M["kitanakagusuku-castle"]
m["title"] = t("ปราสาทนากากุสุกุ + บ้านนากามูระ: ครึ่งวันในหมู่บ้านคิตานากากุสุกุ (Kitanakagusuku)", "Nakagusuku Castle + Nakamura House: half a day in Kitanakagusuku village")
m["jp"] = "中城城跡・中村家住宅"
m["pitch"] = t("ปราสาทนากากุสุกุ มรดกโลก ตั้งคร่อมเขตหมู่บ้านคิตานากากุสุกุกับหมู่บ้านนากากุสุกุ เดินชมกำแพงหินกับวิวทะเล แล้วต่อบ้านนากามูระที่อยู่ใกล้กันได้ในครึ่งวัน", "Nakagusuku Castle, a World Heritage site, stands on the border of Kitanakagusuku and Nakagusuku villages. See its stone walls and sea views, then the nearby Nakamura House, in half a day")
m["passes"]["note"] = t("ไม่มีพาสที่คุ้มสำหรับการเที่ยวนี้ จ่ายค่ารถบัสตามจริง", "No pass pays off for this trip; pay the bus fare as you go")
m["closures"][0] = t("ปราสาทนากากุสุกุรับเข้าชม 8:30–17:00 (ถึง 18:00 พ.ค.–ก.ย.) (ควรเช็คอีกครั้ง)", "Nakagusuku Castle admits visitors 8:30–17:00 (until 18:00 May–Sep) (check again)")
m["fromHub"]["route"] = m["fromHub"]["route"].replace("แล้วเดินขึ้นเนินไปยังซากปราสาท", "แล้วเดินขึ้นเนินไปยังปราสาทนากากุสุกุ")
t(m["fromHub"]["route"], "From Naha Bus Terminal take a bus towards Nakagusuku/Kitanakagusuku (Toyo Bus or Okinawa Bus), get off in Kitanakagusuku village and walk uphill to Nakagusuku Castle; about 60 min (check again: route numbers and stops are not confirmed from the latest timetable)")
d = m["day"]; d["title"] = t("ปราสาทนากากุสุกุ → สวนนากากุสุกุ → บ้านนากามูระ", "Nakagusuku Castle → Nakagusuku Park → Nakamura House")
d["must"] = t("ถ่ายรูปกำแพงหินโค้งกับวิวทะเลบนปราสาทนากากุสุกุ แล้วต่อบ้านนากามูระ", "Photograph the curved stone walls and sea views at Nakagusuku Castle, then see the Nakamura House")
old = {s["name"]: s for s in d["stops"]}
if any(BAD in s["name"] for s in d["stops"]):
    castle = next(s for s in d["stops"] if "中城城跡" in s["name"] and BAD not in s["name"]); view = d["stops"][1]
    castle.update(time="09:30", tip=HOURS, hi=t("ซากปราสาทหินที่เป็นมรดกโลก กำแพงโค้งหลายชั้นบนเนินและวิวทะเล", "World Heritage castle ruins: tiers of curved stone walls on a hill with sea views")); castle["dur"] = t("1.5 ชม.", "1.5 hr")
    park = dict(PARK, time="11:15", star=False)
    d["stops"] = [castle, park] + [s for s in d["stops"] if BAD not in s["name"] and s is not castle and s is not view]
m["more"] = [s for s in m["more"] if "中城城跡" not in s["name"]]
for mid in ("nakamura-house-nakijin", "aeon-rycom-kitanakagusuku"):
    for L in (M[mid]["day"]["stops"], M[mid].get("more") or []):
        for i, s in enumerate(L):
            if BAD in s["name"]: L[i] = {**{k: v for k, v in s.items() if k in ("time", "star")}, **PARK}
    names = {s["name"] for s in M[mid]["day"]["stops"]}
    M[mid]["more"] = [s for s in M[mid].get("more") or [] if not (s["name"] == PARK["name"] and s["name"] in names)]
for s in M["yanbaru-hedo-kunigami"]["day"]["stops"]:
    if "嘉陽湾" in s["name"]:
        s.update(name=t("ทางเดินป่าโกงกาง Wansaka Oura Park (わんさか大浦パーク)", "Wansaka Oura Park mangrove boardwalk (わんさか大浦パーク)"), hi=t("ทางเดินไม้ยาวราว 700 ม. ในป่าโกงกางปากแม่น้ำโออุระ อนุสรณ์ธรรมชาติของเมืองนาโกะ อยู่บนทางกลับฝั่งตะวันออก", "A boardwalk of about 700 m through the mangroves at the Oura river mouth, a Nago City natural monument, on the east-coast way back"),
                 tip=t("ดูเวลาน้ำลงก่อนไป และไปถึงก่อนเย็นเพราะร้านในสวนปิดเร็ว (ควรเช็คอีกครั้ง)", "Check low tide first and arrive before evening, as the park shop closes early (check again)"), **G(26.55466, 128.0406))
left = [m["id"] for m in doc["hub"]["mods"] if BAD in json.dumps(m, ensure_ascii=False) or "嘉陽湾" in json.dumps(m, ensure_ascii=False)]
print("still named:", left, "| new English", t.n)
F.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":") if '": "' not in raw[:2000] else None), encoding="utf-8"); t.save()
