#!/usr/bin/env python3
"""Add the 9-day sakura plan (27 Mar - 4 Apr 2027, base Namba, JR West Sanyo-San'in 7-day pass) to data/hub_osaka.json as a normal plan
(hub.plans) with its own day stops and photos (hub photos, keyed by stop name). Idempotent: replaces the plan with the same id.
Stops/timings come from scripts/build_trip_page.py (DAYS); photos from tools/sakura/photos.json. Run, then `node scripts/stamp_data.mjs` and build_credits.py.
usage (repo root): python3 scripts/build_sakura_plan.py"""
import json, datetime, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import build_trip_page as T

PID = "osaka-sk9-top100-namba"
HUBF = ROOT / "data/hub_osaka.json"
WD = ["จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์", "อาทิตย์"]


def gmap(lat, lon):
    return f"https://www.google.com/maps/search/?api=1&query={lat:.5f},{lon:.5f}"


def bloom_line(dd):
    if not dd["st"]:
        return ""
    s = T.ST[dd["st"]]
    n = T.mdv(s["full"]["n"])
    r10 = T.mdv(s["full"]["r10"]) if s["full"].get("r10") else None
    td = datetime.date(T.YEAR, *dd["d"])
    diff = (td - n).days
    rel = f"ก่อนช่วงเฉลี่ย {-diff} วัน" if diff < 0 else ("ตรงช่วงเฉลี่ย" if diff == 0 else f"หลังช่วงเฉลี่ย {diff} วัน")
    return (f"🌸 ใกล้สุดคือสถานี JMA {s['en']}: บานเต็มที่เฉลี่ย {n.day}/{n.month}" + (f" · 10 ปีหลัง {r10.day}/{r10.month}" if r10 else "")
            + f" · วันนี้{rel} (ไม่ใช่พยากรณ์ ปี 2027 ยังไม่ออก)")


def build():
    hub_doc = json.loads(HUBF.read_text(encoding="utf-8"))
    hub = hub_doc["hub"]
    photos = hub_doc["photos"]
    # drop an earlier run
    names_old = [k for k, v in photos.items() if isinstance(v, dict) and v.get("_sk9")]
    for k in names_old:
        del photos[k]
    hub["plans"] = [p for p in hub["plans"] if p["id"] != PID]

    days, spots = [], []
    for dd in T.DAYS:
        td = datetime.date(T.YEAR, *dd["d"])
        stops, tops = [], []
        for t, th, en, ja, ov, what, tip in dd["stops"]:
            c = T.ll(ja, ov) if (ja or ov) else None
            sp = T.SPOTS.get(ja) if ja else None
            top = bool(sp and sp.get("top100"))
            name = f"{th} ({en})"
            st = {"time": t, "name": name, "star": top, "hi": what + (" · ติด Top 100 日本さくら名所100選" if top else ""), "tip": tip, "dur": "", "cost": "", "book": ""}
            if c:
                st.update({"gps": f"{c[0]:.5f}, {c[1]:.5f}", "gpsSrc": "wiki" if sp else "manual", "map": gmap(*c)})
            stops.append(st)
            ph = T.PH.get(ja) if ja else None
            if ph:
                photos[name] = {"f": ph["f"], "a": ph["a"], "l": ph["l"], "p": ph["p"], "_sk9": 1}
            if top:
                tops.append(th)
                spots.append(th)
        season = bloom_line(dd)
        days.append({
            "n": dd["n"], "optional": False, "mod": f"sk9-d{dd['n']}",
            "title": f"{WD[td.weekday()]} {td.day}/{td.month} · {dd['title']}",
            "area": " · ".join(s[1] for s in dd["stops"][:3] if s[1]),
            "transit": f"รวมเดินทางราว {dd['hrs']:g} ชม. (ประมาณ ผมยังไม่ได้ตรวจตารางรถ)",
            "passUsed": dd["pass_"],
            "must": ("จุด Top 100 วันนี้: " + " · ".join(tops)) if tops else "วันเดินทางเบา ๆ",
            "planB": "ผมยังไม่ได้เขียนแผนสำรองเมื่อฝนตกรายวัน: ถ้าฝนหนัก ให้ตัดจุดที่ต้องเดินริมน้ำ/ขึ้นเขา แล้วเก็บไว้วันที่เหลือเวลา",
            "season": season,
            "stops": stops,
        })

    plan = {
        "id": PID, "mode": "osaka", "hub": "osaka", "xpass": ["sanyo_sanin_area_pass"], "sakura": True, "sakuraSpots": spots, "nDays": 9, "cat": ["far", "nature", "culture"], "months": ["mar", "apr"],
        "title": "ซากุระ Top 100 · 9 วัน 8 คืน (27 มี.ค.–4 เม.ย. 2027) ฐานนัมบะ + JR West Sanyo-San'in 7 วัน",
        "tagline": "ฮิโรชิมา · อิวาคุนิ · เกียวโต · โอโนมิจิ · วากายามะ · โกเบ · โคริยามะ เรียงตามวันบานเฉลี่ยของ JMA พร้อมปราสาทโอซาก้าวันสุดท้าย",
        "who": "คนที่มีเวลา 9 วัน ลงสนามบินคันไซ 18:30 วันที่ 27 มี.ค. และบินกลับ 18:30 วันที่ 4 เม.ย. อยากไล่ดูซากุระจุดติด Top 100 ที่ยังไม่เคยไป (ตัด Himeji, Hikone, Arashiyama, Uji, ปราสาทวากายามะ, ปราสาทโอคายามะ ตามที่เคยไปแล้ว) ใช้พาส JR West วันที่ 28 มี.ค.–3 เม.ย.",
        "base": [{"area": "Osaka (Namba)", "nights": "8 คืน", "why": "นัมบะต่อ Nankai ไปสนามบินคันไซได้ตรง และไปชินโอซาก้า/โอซาก้า/เทนโนจิ เพื่อต่อ JR ได้ (ผมยังไม่ได้ตรวจเวลาต่อรถจริง)", "hotelTip": "วันที่ 4 เม.ย. ฝากกระเป๋าที่พักได้ถ้าเช็กเอาต์เช้า ถามที่พักล่วงหน้า"}],
        "passes": [{"name": "JR West Sanyo-San'in Area Pass 7 วัน", "days": "28 มี.ค.–3 เม.ย. (7 วันติด)", "adult": 23000, "child": 11500,
                    "note": "ราคา ¥23,000 ผู้ใหญ่ / ¥11,500 เด็ก ตามหน้า JR West ที่ระบุ 'ณ สิงหาคม 2024' ราคาปี 2027 ยังไม่ได้ตรวจ · ไม่รวมชินคันเซ็น Tokaido (ชินโอซาก้า–โตเกียว), ชินคันเซ็น Kyushu, บัสทางด่วน, และห้องกรีน/ที่นั่งพิเศษต้องซื้อเพิ่ม · ไม่รวม Kintetsu, Nankai, Hankyu, Hanshin, Keihan, Osaka Metro ซึ่งบางวันต้องใช้ · ผมยังไม่ได้ตรวจการจองที่นั่งชินคันเซ็นและวิธีแลกพาส"}],
        "transportBudget": {"adultJPY": 23000, "note": "นับเฉพาะราคาพาส JR West 7 วัน ยังไม่รวม Nankai ไป-กลับสนามบิน และตั๋วนอกพาสรายวัน (รถไฟใต้ดิน/เอกชน) ผมไม่ได้คำนวณค่าเหล่านี้เพราะยังไม่ได้ตรวจค่าโดยสาร"},
        "bestSeason": "27 มี.ค.–4 เม.ย.: ค่าเฉลี่ย JMA บอกว่าฮิโรชิมา/เกียวโต/โอซาก้า บานเต็มที่ราวปลายมี.ค.–ต้นเม.ย. ปี 2027 ยังไม่มีพยากรณ์ ควรเช็คพยากรณ์ก่อนบิน",
        "warnings": [
            "ตารางรถ ค่าโดยสาร เวลาเปิดปิด และราคาพาสในแผนนี้เป็นค่าประมาณจากความรู้ทั่วไป ผมยังไม่ได้ตรวจกับแหล่งทางการ",
            "วันบานอิงสถิติ JMA ไม่ใช่พยากรณ์ปี 2027 (ยังไม่ออก) ถ้าปีนั้นบานเร็ว/ช้า ให้สลับวันตามพยากรณ์",
            "วันที่ 2 (อิวาคุนิ + ฮิโรชิมา) ยาวที่สุด ราว 7 ชม. เดินทาง",
            "ระบบคืนภาษีที่สนามบินอาจเปลี่ยนปลายปี 2026 ผมยังไม่ได้ตรวจ",
            "ทดสอบหน้านี้ใน headless Chrome เท่านั้น ไม่ได้ทดสอบบน iPhone",
        ],
        "sources": [{"t": "日本さくら名所100選 — ja.wikipedia", "u": "https://ja.wikipedia.org/wiki/日本さくら名所100選"},
                    {"t": "Sanyo-San'in Area Pass — JR West", "u": "https://www.westjr.co.jp/travel-information/en/tickets-passes/jrwest-rail-pass/"}],
        "themes": ["sakura", "nature", "photo"],
        "days": days,
    }
    hub["plans"].append(plan)
    HUBF.write_text(json.dumps(hub_doc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print("plan", PID, "days", len(days), "stops", sum(len(d["stops"]) for d in days), "photos", sum(1 for v in photos.values() if isinstance(v, dict) and v.get("_sk9")))


if __name__ == "__main__":
    build()
