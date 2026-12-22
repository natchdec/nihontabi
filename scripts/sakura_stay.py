"""SUPERSEDED 2026-12-22 by scripts/build_sakura_variants.py, which now holds all the sakura plan data. Kept for reference; do not run.
Airbnb stay + per-day boarding station for the osaka-sk9-* plans.

Stay: Airbnb room 1575203157485232132 "Kuromon walk" (Dotonbori ~5 min on foot;
Nipponbashi Sta. (Sakaisuji Line) ~9-10 min per the listing). Airbnb hides the exact
address, so other walking times below are rough map estimates, NOT verified.
Route/line facts are from general knowledge, NOT checked against timetables.
"""
STAY_URL = "https://www.airbnb.com/rooms/1575203157485232132"
W_NIP = "เดินจากที่พักราว 9–10 นาทีไป Nipponbashi (ตามประกาศ Airbnb)"
W_NAM = "เดินจากที่พักราว 14–17 นาทีไป Namba (คำนวณจาก OpenStreetMap ที่พิกัดโดยประมาณของ Airbnb ไม่ใช่ Google Maps)"
W_JRN = "เดินจากที่พักราว 18–19 นาทีไป JR Namba (OpenStreetMap ที่พิกัดโดยประมาณ)"
CHK = " · ตรวจเส้นทางและขบวนใน Google Maps/Jorudan อีกครั้งก่อนไป"

SHIN = "ขึ้นที่ Namba (Osaka Metro สาย Midosuji ไปทาง Esaka/Senri-chuo) → ลง Shin-Osaka ราว 15 นาที แล้วขึ้นชินคันเซ็นที่ Shin-Osaka · " + W_NAM
TXT = {
    "arr": "ขึ้นที่สนามบินคันไซ (KIX): Nankai (Rapi:t หรือ Airport Express) → ลง Nankai Namba · " + W_NAM + " (ที่พักไม่มีลิฟต์ ต้องแบกกระเป๋าขึ้นบันได)",
    "dep": "ขึ้นที่ Nankai Namba → KIX (Rapi:t/Airport Express) · " + W_NAM + " · เผื่อเวลาเช็กอินสนามบินและแบกกระเป๋าลงบันไดที่พัก",
    "shin": SHIN,
    "tott": "ไป JR Osaka หรือ Shin-Osaka ก่อน: Namba (Midosuji) → Umeda/Shin-Osaka แล้วดูว่าขบวนไปทตโตริ (Super Hakuto/Okayama + Super Inaba) ออกจากสถานีไหน (ผมยังไม่ได้ตรวจ) · " + W_NAM,
    "waka": "ขึ้นที่ Namba (Midosuji ไปทาง Nakamozu) → ลง Tennoji แล้วต่อ JR Hanwa/Kisei ไป Wakayama · ทางเลือก: Nankai Namba → Wakayamashi (ไม่อยู่ในพาส JR) · " + W_NAM,
    "expo": "ขึ้นที่ Namba (Osaka Metro Midosuji ไปทาง Senri-chuo) → Senri-chuo แล้วต่อ Osaka Monorail ไป Banpaku-kinen-koen · " + W_NAM,
    "nara": "ขึ้นที่ Kintetsu Nipponbashi (สถานีเดียวกับ Metro Nipponbashi) ขึ้นขบวน Kintetsu Nara Line ไป Kintetsu-Nara (ตรวจว่าขบวนจอด Nipponbashi) · " + W_NIP + " · ทางเลือกถ้าใช้ JR: JR Namba → สาย Yamatoji ไป Nara · " + W_JRN,
    "kori": "ขึ้นที่ JR Namba → สาย Yamatoji Rapid ไป Koriyama (ไป Kasagiyama ต่อที่ Kamo/Kansai Main Line) · " + W_JRN,
    "kobe": "ขึ้นที่ Hanshin Namba (Hanshin Namba Line) → Kobe-Sannomiya · ทางเลือกถ้าใช้ JR: Namba (Midosuji) → Umeda → JR Osaka → Sannomiya/Akashi · " + W_NAM,
    "kyoto": "ไม่ใช้ JR: Namba (Midosuji) → Umeda → Hankyu Umeda → Kyoto-Kawaramachi, หรือ Namba → Yodoyabashi → Keihan · ถ้าใช้ JR: Namba → Umeda → JR Osaka → JR Kyoto · " + W_NAM,
    "keihan": "ขึ้นที่ Namba (Midosuji) → ลง Yodoyabashi (3 สถานี) แล้วต่อ Keihan Main Line ไป Chushojima (ฟุชิมิ) / Gion-Shijo (คิโยมิซึ) · " + W_NAM,
    "osaka": "ปราสาทโอซาก้า: จาก Nipponbashi ต่อ Sennichimae Line ไป Tanimachi 9-chome/Tsuruhashi ไปลง Tanimachi 4-chome (Chuo/Tanimachi Line) หรือ Osakajokoen (JR Loop) · สวนเคมะซากุระโนะมิยะ: ลง Sakuranomiya (JR Loop Line) หรือ Tenmabashi (Keihan) · " + W_NIP,
    "rest": "วันพัก ไม่ต้องขึ้นรถไกล ใกล้ที่พักมี Dotonbori ~5 นาที, Shinsaibashi/Kuromon Market เดินได้",
}


def kind(d, pid):
    t = d["title"]
    if "ลง KIX" in t:
        return "arr"
    if "สนามบิน" in t:
        return "dep"
    if "วันพักเต็มวัน" in t:
        return "rest"
    if any(k in t for k in ("ทตโตริ",)):
        return "tott"
    if any(k in t for k in ("ฮิโรชิมา", "อิวาคุนิ", "ฟุกุยามะ", "ซึยามะ", "ชิโกกุ")):
        return "shin"
    if "วากายามะ" in t:
        return "waka"
    if "Expo" in t:
        return "expo"
    if t.split("·", 1)[-1].strip().startswith("นารา") or "สวนนารา" in t:
        return "nara"
    if "โคริยามะ" in t:
        return "kori"
    if "โกเบ" in t:
        return "kobe"
    if "Keihan" in t:
        return "keihan"
    if any(k in t for k in ("เกียวโต", "ไดโกจิ", "ฟุชิมิ")):
        return "kyoto"
    if any(k in t for k in ("โอซาก้า", "เคมะ")):
        return "osaka"
    return None


def apply(doc):
    n = 0
    for p in doc["hub"]["plans"]:
        if not p["id"].startswith("osaka-sk9-"):
            continue
        for d in p["days"]:
            k = kind(d, p["id"])
            if k:
                d["board"] = TXT[k] + (CHK if k not in ("rest",) else "")
                n += 1
        p["base"] = [{
            "area": "Osaka (โดทงโบริ/คุโรมอน Airbnb)",
            "nights": "8 คืน",
            "why": "ที่พัก Airbnb 'Kuromon walk' (" + STAY_URL + "): Dotonbori ราว 5 นาทีเดิน, Nipponbashi ราว 9–10 นาที, Namba/Shinsaibashi เดินได้ (ประกาศ Airbnb บอกว่า 'walking distance') ที่อยู่จริงถูกซ่อน เวลาเดินไปสถานีอื่นคำนวณจาก OpenStreetMap ที่พิกัดโดยประมาณของ Airbnb (Namba ราว 14–17 นาที, JR Namba ราว 18–19 นาที) ยังไม่ได้เช็กใน Google Maps และยังไม่ได้ตรวจตารางรถ",
            "hotelTip": "ตึกไม่มีลิฟต์ ต้องแบกกระเป๋าขึ้นบันได (ตามประกาศ Airbnb) วันที่ 4 เม.ย. ถามเจ้าของเรื่องฝากกระเป๋าถ้าเช็กเอาต์เช้า",
        }]
    return n
