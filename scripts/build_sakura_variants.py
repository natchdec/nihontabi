#!/usr/bin/env python3
"""Nine sakura plans for 27 Mar - 4 Apr 2027 from Namba (ids osaka-sk9-*), written into data/hub_osaka.json with their photos, plus the English text
in data/en/hub_osaka.json. One file holds everything: stops, days, fares, admissions, boarding notes and both languages.

- LEG fares: Yahoo! Transit (transit.yahoo.co.jp), looked up 2026-12-22 for travel on 2027-01-20, IC fare, ordinary seat for Shinkansen/limited express.
- `cov` of a leg = the passes that cover it, read from the coverage maps on the official JR West pass pages (2026-12-22):
  S Sanyo-San'in, K Kansai-Hiroshima, T Setouchi, W Kansai WIDE, M Kansai Mini, B Kyoto Subway & Bus 1-Day.
  `part` = what is still paid when the pass covers only a part of the leg.
- Admissions: official pages, looked up 2026-12-22 (source per stop below). Spring 2027 prices that are not out yet use the 2026 sakura-season price and say so.
Every Thai text is written with its English version (tr); the build stops when one is missing.
usage (repo root): python3 scripts/build_sakura_variants.py, then scripts/add_tabelog_links.py and node scripts/stamp_data.mjs"""
import datetime, json, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
from en_hash import trh, leaves

HUBF, ENF = ROOT / "data/hub_osaka.json", ROOT / "data/en/hub_osaka.json"
SPOTS = {s["ja"]: s for s in json.loads((ROOT / "tools/sakura/spots_src.json").read_text(encoding="utf-8"))["spots"]}
PH = json.loads((ROOT / "tools/sakura/photos.json").read_text(encoding="utf-8"))
ST = {x["jp"]: x for x in json.loads((ROOT / "data/seasons.json").read_text(encoding="utf-8"))["stations"]}
YEAR, D1 = 2027, datetime.date(2027, 3, 27)
MAIN = "osaka-sk9-top100-namba"
EN = {}


def tr(th, en):
    assert EN.get(th, en) == en, ("two English versions", th, en, EN.get(th))
    if re.search(r"[\u0E00-\u0E3E\u0E40-\u0E7F]", th):
        EN[th] = en
    return th


NAMBA, KIX, SHIN = (34.6659, 135.5013), (34.4320, 135.2304), (34.7335, 135.5003)
yen = lambda n: f"¥{n:,}"

# ------------------------------------------------------------------ stops
# key: (name th, name en, Japanese key for photo + coordinates, own coordinates, what th, what en, tip th, tip en, cost th, cost en, admission yen, source)
P26 = (" (ราคาซากุระปี 2026 ปี 2027 ยังไม่ประกาศ)", " (2026 sakura-season price; 2027 not announced yet)")
FREE = ("ฟรี", "Free")
STOP = {
 "kix": ("ถึงสนามบินคันไซ (KIX)", "Kansai Airport", None, KIX, "ผ่านตม. รับกระเป๋า เตรียมบัตร IC (ICOCA)", "Immigration, bags, and an IC card (ICOCA)",
         "ถ้าจะใช้พาส JR ให้เช็กเวลาเปิดของเคาน์เตอร์ JR ที่สนามบินก่อนบิน ถ้ามาถึงหลังปิด แลกที่ Shin-Osaka เช้าวันแรกที่ใช้พาสได้", "Using a JR pass? Check the opening hours of the JR counter at the airport before you fly. If it is closed when you land, exchange the pass at Shin-Osaka on the first morning you use it", None, None, 0, ""),
 "in": ("นั่ง Nankai เข้านัมบะ", "Nankai to Namba", None, NAMBA, "Airport Express ราว 45–60 นาที ลง Nankai Namba", "Airport Express, about 45–60 min, to Nankai Namba",
        "คืนแรกพักเอาแรง วันถัดไปออกเช้า", "Rest tonight: the next day starts early", None, None, 0, ""),
 "shin_iwakuni": ("ชินโอซาก้า → ชินอิวาคุนิ (ชินคันเซ็น)", "Shin-Osaka to Shin-Iwakuni", None, (34.1495, 132.2160), "เปลี่ยนเป็นขบวน Kodama ที่ฮิโรชิมา รวมราว 2 ชม.", "Change to a Kodama at Hiroshima, about 2 h in all",
        "พาสนี้ขึ้น Nozomi และ Mizuho ได้ (ตามแผนที่พาสของ JR West) จองที่นั่งที่เครื่องหรือเคาน์เตอร์ก่อนขึ้น", "This pass is valid on Nozomi and Mizuho (JR West pass map). Reserve seats at a machine or counter before boarding", None, None, 0, ""),
 "kintai": ("สะพานคินไตและสวนคิกโก", "Kintai Bridge & Kikko Park", "吉香公園・錦帯橋", None, "สะพานไม้ 5 โค้งข้ามแม่น้ำนิชิกิ มีซากุระสองฝั่งและในสวนคิกโก", "Five wooden arches over the Nishiki River, with cherry trees on both banks and in Kikko Park",
        "บัสจากชินอิวาคุนิ ~15 นาที ¥350 มีชั่วโมงละ 1–2 คัน เช็กเที่ยวกลับก่อนเดินชม", "Bus from Shin-Iwakuni, about 15 min, ¥350, only 1–2 an hour: check the return time first", "¥500 (ค่าข้ามสะพาน สวนฟรี)", "¥500 (bridge crossing; the park is free)", 500, "https://www.city.iwakuni.lg.jp/soshiki/40/14258.html"),
 "shukkeien": ("ชุกเคเอ็น (ฮิโรชิมา)", "Shukkeien Garden", "縮景園", None, "สวนญี่ปุ่นย่อส่วนรอบสระน้ำ มีสะพานโค้งและซากุระ", "A miniature landscape garden around a pond, with an arched bridge and cherry trees",
        "เปิด 9:00–18:00 (เข้าก่อน 17:30) เดินจากสถานีฮิโรชิมาราว 15 นาที", "Open 9:00–18:00 (last entry 17:30), about 15 min on foot from Hiroshima Station", "¥350", "¥350", 350, "https://shukkeien.jp/guide/"),
 "peace": ("สวนสันติภาพฮิโรชิมา", "Hiroshima Peace Memorial Park", "広島平和記念公園", None, "ซากุระริมแม่น้ำใกล้โดมปรมาณู", "Cherry trees along the river by the Atomic Bomb Dome",
        "บัสวน Hiroshima Meipuru~pu รวมในพาส JR West ที่ใช้ในแผนนี้", "The Hiroshima Meipuru~pu loop bus is included in the JR West pass used in this plan", *FREE, 0, ""),
 "back_shin": ("ชินคันเซ็นกลับชินโอซาก้า", "Back to Shin-Osaka", None, SHIN, "ราว 1.5 ชม. แล้วต่อ Metro กลับนัมบะ", "About 1.5 h, then the Metro to Namba", "ซื้อข้าวกล่องสถานีกินบนรถได้", "Pick up a station bento for the ride", None, None, 0, ""),
 "hiro_go": ("ชินโอซาก้า → ฮิโรชิมา (ชินคันเซ็น)", "Shin-Osaka to Hiroshima", None, (34.3976, 132.4753), "ราว 1.5 ชม.", "About 1.5 h",
        "พาสนี้ขึ้น Nozomi และ Mizuho ได้ (ตามแผนที่พาสของ JR West) จองที่นั่งก่อนขึ้น", "This pass is valid on Nozomi and Mizuho (JR West pass map). Reserve seats before boarding", None, None, 0, ""),
 "miyajima": ("เกาะมิยาจิมะ", "Miyajima", "厳島", None, "นั่งเรือ JR ข้ามไปเกาะ เดินชมซากุระรอบศาลเจ้าอิสึกูชิมะ", "Take the JR ferry and walk among the cherry trees around Itsukushima Shrine",
        "เรือ JR รวมในพาส แต่ต้องจ่ายภาษีเข้าเกาะ ¥100", "The JR ferry is included in the pass, but the ¥100 visitor tax is not", "¥100 (ภาษีเข้าเกาะ)", "¥100 (visitor tax)", 100, "https://jr-miyajimaferry.co.jp/fare"),
 "daigoji": ("วัดไดโกจิ", "Daigo-ji", "醍醐寺", None, "วัดมรดกโลก มีซากุระหลายร้อยต้นหลายพันธุ์", "World Heritage temple with hundreds of cherry trees of many kinds",
        "ไปถึงตอนเปิด 9:00 คนน้อยสุด โซนบนเขา (Kami-Daigo) ปิดอยู่เพราะเสี่ยงดินถล่ม", "Arrive at the 9:00 opening for the smallest crowds. The hilltop area (Kami-Daigo) is closed because of landslide risk", "¥1,800 (รวม 3 จุด ราคาฤดูใบไม้ผลิ)", "¥1,800 (3 areas, spring price)", 1800, "https://www.daigoji.or.jp/grounds/"),
 "tetsugaku": ("ถนนนักปรัชญาและคลองโอคาซากิ", "Philosopher's Path / Okazaki Canal", "哲学の道", None, "ทางเดินริมคลองราว 2 กม. ซากุระเรียงสองฝั่ง", "About 2 km along a canal lined with cherry trees",
        "เรือชมซากุระคลองโอคาซากิปี 2026 ราคา ¥2,000 วิ่ง 20 มี.ค.–15 เม.ย. ถ้าสนใจให้จองล่วงหน้า", "The Okazaki canal boat cost ¥2,000 in 2026 and ran 20 Mar–15 Apr; book ahead if you want it", *FREE, 0, "https://ja.kyoto.travel/event/single.php?event_id=4074"),
 "maruyama": ("สวนมารุยามะ", "Maruyama Park", "円山公園 (京都府)", None, "ซากุระกิ่งย้อยต้นใหญ่กลางสวน ติดศาลเจ้ายาซากะ", "A giant weeping cherry in the middle of the park, next to Yasaka Shrine",
        "ช่วงเย็นคนมาก ถ้าอยากถ่ายรูปให้มาก่อน 17:00", "It fills up in the evening; come before 17:00 for photos", *FREE, 0, ""),
 "back": ("กลับนัมบะ", "Back to Namba", None, NAMBA, "มื้อเย็นย่านนัมบะ", "Dinner around Namba", "", "", None, None, 0, ""),
 "back_tired": ("กลับนัมบะ พัก", "Back to Namba to rest", None, NAMBA, "บ่ายพักที่โรงแรมหรือช้อปใกล้ ๆ", "Rest at the hotel or shop nearby", "", "", None, None, 0, ""),
 "fuku_go": ("ชินโอซาก้า → ฟุกุยามะ", "Shin-Osaka to Fukuyama", None, (34.4896, 133.3620), "ชินคันเซ็นราว 1 ชม. 5 นาที", "About 1 h 5 min by Shinkansen", "", "", None, None, 0, ""),
 "fuku_go_w": ("ชินโอซาก้า → โอคายามะ → ฟุกุยามะ", "Shin-Osaka to Fukuyama via Okayama", None, (34.4896, 133.3620), "ชินคันเซ็นถึงโอคายามะ 45 นาที ต่อ JR สาย Sanyo ราว 1 ชม.", "Shinkansen to Okayama (45 min), then the JR Sanyo Line (about 1 h)",
        "Kansai WIDE ใช้ได้ถึง Kurashiki ช่วงหลังจากนั้นจ่ายเพิ่มที่สถานีปลายทาง", "Kansai WIDE is valid as far as Kurashiki; pay the rest at the station where you get off", None, None, 0, ""),
 "fukuyama": ("ปราสาทฟุกุยามะ", "Fukuyama Castle", "福山城 (備後国)", None, "ปราสาทติดสถานีฟุกุยามะ มีซากุระรอบสวน", "A castle right next to Fukuyama Station with cherry trees around it",
        "สวนฟรี พิพิธภัณฑ์ในปราสาท ¥500 ปิดวันจันทร์", "The park is free. The museum in the keep costs ¥500 and closes on Mondays", *FREE, 0, "https://fukuyamajo.jp/guide/"),
 "senkoji": ("โอโนมิจิ: สวนเซ็นโคจิ", "Senkoji Park, Onomichi", "千光寺公園", None, "สวนบนเขามองเห็นช่องแคบโอโนมิจิ ซากุระเรียงตามทางขึ้น", "A hilltop park over the Onomichi strait, with cherry trees along the way up",
        "ขึ้นกระเช้าแล้วเดินลงผ่านย่านวัดเก่า กระเช้าวิ่ง 9:00–17:15 (ไป-กลับ ¥700)", "Ride the ropeway up and walk down through the old temple lanes. It runs 9:00–17:15 (¥700 return)", "¥500 (กระเช้าขาขึ้น)", "¥500 (ropeway, one way up)", 500, "https://mt-senkoji-rw.jp/fare/"),
 "kimiidera": ("วัดคิมิอิเดระ", "Kimii-dera", "紀三井寺", None, "วัดบนเนินบันได 231 ขั้น ซากุระบานเร็วกว่าที่อื่นในคันไซ", "A temple up 231 steps, where the cherries bloom earlier than elsewhere in Kansai",
        "เดินขึ้นเองไม่เสียค่าเข้า ไม่อยากขึ้นบันไดมีเคเบิล ¥600 (รวมค่าเข้าวัด) 8:30–16:30", "Free if you walk up. To skip the steps, the cable car is ¥600 with admission, 8:30–16:30", "ฟรี (เดินขึ้น)", "Free (on foot)", 0, "https://www.kimiidera.com/worship/"),
 "negoroji": ("วัดเนโกโรจิ (อิวาเดะ)", "Negoro-ji", "根来寺", None, "วัดใหญ่มีเจดีย์ไม้สมบัติชาติ ซากุระเด่นช่วงต้นเมษายน", "A large temple with a National Treasure pagoda; the cherries peak in early April",
        "บัสจากสถานี Iwade ~10 นาที ¥280 มีน้อยเที่ยว วัดเปิด 9:10–16:00 (เม.ย. ถึง 16:30) ปี 2026 สุดสัปดาห์ซากุระบัสไม่จอดหน้าวัด", "Bus from Iwade Station, about 10 min, ¥280, few a day. Open 9:10–16:00 (16:30 in April). On the 2026 cherry weekends buses skipped the stops at the temple", "¥500", "¥500", 500, "https://www.negoroji.org/keidai-annai.html"),
 "expo": ("สวนอนุสรณ์ Expo '70", "Expo '70 Commemorative Park", "万博記念公園", None, "ซากุระราว 5,500 ต้นรอบหอคอยแห่งดวงอาทิตย์", "About 5,500 cherry trees around the Tower of the Sun",
        "เปิด 9:30 ปิดวันพุธ (ยกเว้น 1 เม.ย.–2 พ.ค.) งาน SAKURA EXPO 2027 จัด 20 มี.ค.–4 เม.ย.", "Opens 9:30, closed Wednesdays (except 1 Apr–2 May). SAKURA EXPO 2027 runs 20 Mar–4 Apr", "¥450", "¥450", 450, "https://www.expo70-park.jp/guide/fee/"),
 "shukugawa": ("ริมแม่น้ำชุคุกาวะ", "Shukugawa riverside", "夙川河川敷緑地", None, "ทางเดินริมแม่น้ำใต้ซากุระราว 1,660 ต้น", "A riverside walk under some 1,660 cherry trees",
        "ลงสถานี Hankyu Shukugawa หรือ JR Sakurashukugawa แล้วเดินเลียบแม่น้ำได้เลย", "Get off at Hankyu Shukugawa or JR Sakurashukugawa and walk along the river", *FREE, 0, ""),
 "akashi": ("สวนอากาชิและปราสาทอากาชิ", "Akashi Park", "明石公園", None, "สวนปราสาทกว้าง ซากุระรอบสระและคูน้ำ เดินจากสถานี 5 นาที", "A wide castle park with cherry trees around the pond and moat, 5 min from the station",
        "แวะตลาดปลา Uonotana กินอากาชิยากิใกล้สถานีได้", "Uonotana fish market by the station is good for akashiyaki", *FREE, 0, "http://web.pref.hyogo.lg.jp/ks24/documents/220106bessi1-1.pdf"),
 "sannomiya": ("สเต็กโกเบ ย่านซันโนมิยะ", "Kobe beef dinner, Sannomiya", None, (34.6945, 135.1953), "มื้อเย็นเนื้อโกเบ มีร้านเทปปันยากิหลายระดับราคาใกล้สถานี", "Kobe beef for dinner; teppanyaki places at many prices near the station",
        "จองโต๊ะล่วงหน้า ถ้าอยากประหยัดให้กินเป็นมื้อกลางวัน", "Book a table. Lunch sets cost much less than dinner", None, None, 0, ""),
 "koriyama": ("ปราสาทโคริยามะ", "Koriyama Castle Park", "郡山城址公園", None, "ซากุระราว 800 ต้นรอบกำแพงและคูปราสาท", "About 800 cherry trees around the castle walls and moat",
        "จุดชมวิวฐานหอปราสาทเปิดเช้าถึงเย็น", "The viewpoint on the keep base is open from morning to evening", *FREE, 0, "https://www.city.yamatokoriyama.lg.jp/soshiki/machidukuri_jigyou/kouen/15498.html"),
 "kasagi": ("คาไซงิยามะ", "Kasagiyama Nature Park", "笠置山自然公園", None, "ซากุระริมแม่น้ำคิซึและบนเขา มีหินแกะสลักพระโบราณในวัดคาซากิเดระ", "Cherry trees by the Kizu River and up the hill, with ancient rock carvings at Kasagi-dera",
        "เดินขึ้นเขาจากสถานี 45 นาที วันธรรมดามีแท็กซี่รวม ¥300 ต้องโทรจองก่อน 17:00 ของวันก่อนหน้า วัดเปิด 9:00–16:00", "45 min uphill from the station. On weekdays a shared taxi costs ¥300; phone before 17:00 the day before. The temple opens 9:00–16:00", "¥500 (วัดบนเขา ริมแม่น้ำฟรี)", "¥500 (hilltop temple; the riverside is free)", 500, "https://kasagidera.net/information/"),
 "boat": ("เรือจิกโกคุบุเนะ ฟุชิมิ", "Fushimi Jikkokubune", None, (34.92688, 135.76002), "ล่องคลองใต้ซากุระย่านโรงสาเกราว 50 นาที", "A 50-minute canal cruise under the cherries of the sake district",
        "ที่นั่งช่วงซากุระเต็มเร็ว ปี 2026 เปิดจองออนไลน์ต้นเดือน ก.พ. และวิ่ง 10:00–16:20", "Seats sell out in cherry season. In 2026 online booking opened in early February and boats ran 10:00–16:20", "¥1,900" + P26[0], "¥1,900" + P26[1], 1900, "https://ja.kyoto.travel/event/single.php?event_id=4100"),
 "nijo": ("ปราสาทนิโจ", "Nijo Castle", "元離宮二条城", (35.01417, 135.7475), "ซากุระราว 300 ต้นหลายพันธุ์ในสวนปราสาทมรดกโลก", "About 300 cherry trees of many kinds in the grounds of a World Heritage castle",
        "งานซากุระ 19 มี.ค.–18 เม.ย. 2027 เข้าได้ถึง 16:00 รอบกลางคืนใช้ตั๋วแยก", "Sakura festival 19 Mar–18 Apr 2027. Last entry 16:00; the evening light-up needs a separate ticket", "¥1,300 (รวมพระตำหนักนิโนมารุ)", "¥1,300 (with Ninomaru Palace)", 1300, "https://nijo-jocastle.city.kyoto.lg.jp/event/sakura2027/"),
 "gyoen": ("เกียวโตเกียวเอ็น", "Kyoto Gyoen", None, (35.02329, 135.76331), "สวนกว้างรอบพระราชวังเก่า ซากุระกิ่งย้อยใกล้สระโคโนเอะบานเร็ว", "The wide park around the old Imperial Palace; the weeping cherries by Konoe Pond bloom early",
        "เปิดตลอด นั่งปิกนิกได้", "Always open, good for a picnic", *FREE, 0, "https://www.env.go.jp/garden/kyotogyoen/2_guide/qa.html"),
 "kamo": ("ริมแม่น้ำคาโมะ", "Kamo River", None, (35.0300, 135.7725), "เดินเล่นหรือนั่งพักริมน้ำใต้ซากุระก่อนกลับ", "Walk or sit by the water under the cherries before heading back", "", "", *FREE, 0, ""),
 "oscastle": ("ปราสาทโอซาก้าและสวนนิชิโนะมารุ", "Osaka Castle Park", "大阪城公園", None, "ซากุระราว 3,000 ต้นรอบปราสาทและคูน้ำ สวนนิชิโนะมารุเห็นปราสาทเต็มองค์", "About 3,000 cherry trees around the castle and moat; Nishinomaru Garden has the full view of the keep",
        "สวนรอบนอกฟรี สวนนิชิโนะมารุปกติปิดวันจันทร์ ขึ้นหอปราสาท ¥1,200 แยกต่างหาก", "The outer park is free. Nishinomaru Garden normally closes on Mondays. The castle tower is a separate ¥1,200", "¥350" + P26[0], "¥350" + P26[1], 350, "https://www.osakacastlepark.jp/springfes/other_event/"),
 "bags": ("กลับนัมบะ รับกระเป๋า ช้อป", "Namba", None, NAMBA, "ซื้อของฝากและกินมื้อส่งท้าย", "Last souvenirs and a farewell meal",
        "เก็บใบเสร็จ Tax-free ไว้ ระบบใหม่ต้องสแกนพาสปอร์ตที่สนามบินเพื่อขอคืนภาษี", "Keep your tax-free receipts: under the new system you scan your passport at the airport to claim the refund", None, None, 0, ""),
 "out": ("ออกจากนัมบะไป KIX", "To Kansai Airport", None, KIX, "Nankai Airport Express ราว 45–60 นาที ถึงก่อนบินอย่างน้อย 2.5 ชม.", "Nankai Airport Express, about 45–60 min; arrive at least 2.5 h before the flight",
        "ทำเรื่องคืนภาษีที่ตู้ศุลกากรก่อนโหลดกระเป๋า", "Do the tax refund at the customs kiosk before you check your bags", None, None, 0, ""),
 "namba_walk": ("เดินเล่นนัมบะ/กินมื้อสุดท้าย", "Last Namba walk", None, NAMBA, "ตลาดคุโรมอน โดทงโบริ ชินไซบาชิ เดินถึงกันหมด", "Kuromon Market, Dotonbori and Shinsaibashi are all within walking distance", "", "", None, None, 0, ""),
 "kema": ("สวนเคมะซากุระโนะมิยะ (ริมแม่น้ำโอกาวะ)", "Kema Sakuranomiya Park", "毛馬桜之宮公園", None, "ซากุระราว 4,500 ต้นเรียงยาวริมแม่น้ำ เดินต่อไปปราสาทโอซาก้าได้", "About 4,500 cherry trees along the river; you can walk on to Osaka Castle",
        "ไปเช้า ช่วงบานเต็มคนเยอะมากหลัง 10:00", "Go early: at full bloom it is packed after 10:00", *FREE, 0, ""),
 "rest": ("พักที่นัมบะ / ช้อปปิ้ง", "Rest in Namba", None, NAMBA, "ครึ่งวันบ่ายเก็บแรง", "Take the afternoon off", "", "", None, None, 0, ""),
 "free": ("วันว่าง: ย่านที่พัก ช้อปปิ้ง สปา หรือชดเชยจุดที่พลาด", "Free day", None, NAMBA, "ใช้เป็นวันสำรองถ้าฝนตกหรือซากุระบานช้า", "Keep it as a spare if it rains or the cherries are late", "", "", None, None, 0, ""),
 "kiyomizu": ("วัดคิโยมิซึเดระ", "Kiyomizu-dera", "清水寺", None, "วัดมรดกโลกบนเนินเขา ซากุระรอบเวทีไม้", "World Heritage temple on the hillside, with cherries around its wooden stage",
        "เปิด 6:00 ไปก่อน 9:00 คนน้อยกว่ามาก", "Opens at 6:00; before 9:00 it is far quieter", "¥500", "¥500", 500, "https://www.kyoto-kankou.or.jp/event/902"),
 "keage": ("รางเคอาเกะ อินไคลน์", "Keage Incline", "蹴上インクライン", None, "รางรถไฟเก่ามีซากุระสองข้าง เดินบนรางได้", "An old railway slope you can walk on, with cherries on both sides", "ติดสถานี Keage (รถไฟใต้ดินสาย Tozai)", "Next to Keage Station (subway Tozai Line)", *FREE, 0, ""),
 "nara": ("สวนนารา", "Nara Park", "奈良公園", None, "ซากุระท่ามกลางกวางที่เดินในสวน", "Cherry trees with deer wandering underneath", "กวางชอบกัดกระดาษและถุง เก็บของในมือให้ดี", "Deer go for paper and bags; hold on to what you carry", *FREE, 0, "https://www.pref.nara.lg.jp/n113/56577.html"),
 "hirano": ("ศาลเจ้าฮิราโนะ", "Hirano Shrine", "平野神社", None, "ซากุระราว 60 พันธุ์ทยอยบานตั้งแต่ปลายมีนาคมถึงปลายเมษายน", "About 60 kinds of cherry, blooming in turn from late March to late April",
        "ลานศาลเจ้าเข้าฟรี เสียค่าเข้าเฉพาะสวนซากุระ", "The grounds are free; only the cherry garden charges", "¥500" + P26[0], "¥500" + P26[1], 500, "https://ja.kyoto.travel/event/single.php?event_id=4083"),
 "daikakuji": ("วัดไดคากุจิ (สระโอซาวะ)", "Daikaku-ji", "大覚寺", None, "สระน้ำเก่าแก่พันปี ซากุระสะท้อนเงารอบสระ", "A thousand-year-old pond with the cherries mirrored in the water",
        "ค่าเข้านี้เฉพาะโซนสระ ตัววัดอีก ¥800 เช็กประกาศหน้าเว็บวัดก่อนไป เพราะมีข้อความงดเข้าชมที่ไม่ระบุวันที่", "This is for the pond area; the temple halls are another ¥800. Check the temple's site first: it shows an undated notice that visits are suspended", "¥500", "¥500", 500, "https://www.daikakuji.or.jp/admission/"),
 "tott_go": ("โอซาก้า → ทตโตริ (Super Hakuto)", "Osaka to Tottori (Super Hakuto)", None, (35.4900, 134.2250), "Limited Express ตรงจากสถานีโอซาก้าราว 2.5 ชม.", "Direct limited express from Osaka Station, about 2.5 h",
        "แผนที่พาส Sanyo-San'in รวมช่วง Chizu Express ที่ขบวนนี้ผ่าน จองที่นั่งล่วงหน้า", "The Sanyo-San'in pass map includes the Chizu Express section this train uses. Reserve seats early", None, None, 0, ""),
 "kyusho": ("สวนคิวโช (ทตโตริ)", "Hisamatsu Park, Tottori", "久松公園", None, "ซากปราสาททตโตริ ซากุระมักบานต้นเมษายน", "The ruins of Tottori Castle; the cherries usually bloom in early April",
        "คฤหาสน์ Jinpukaku ในสวนปิดซ่อมระยะยาว", "The Jinpukaku mansion in the park is closed for long repairs", *FREE, 0, "https://www.city.tottori.lg.jp/site/kasenkouen-kouenn/5767.html"),
 "utsubuki": ("สวนอุตสึบุกิ (คุราโยชิ)", "Utsubuki Park, Kurayoshi", "打吹公園", None, "สวนเชิงเขาติดเมืองเก่ากำแพงขาว", "A hillside park next to the old white-wall storehouses",
        "จากสถานีคุราโยชิต่อบัสเข้าเมืองเก่า ขากลับขึ้น Super Hakuto ตรงถึงโอซาก้า", "Take a bus from Kurayoshi Station to the old town. The Super Hakuto runs direct back to Osaka", None, None, 0, ""),
 "tsu_go": ("ชินคันเซ็นไปโอคายามะ แล้วต่อสายซึยามะ", "To Tsuyama via Okayama", None, (35.0690, 134.0040), "ชินคันเซ็น 45 นาที ต่อสาย Tsuyama 1 ชม. 10 นาที–1.5 ชม.", "Shinkansen 45 min, then the Tsuyama Line, 1 h 10 min–1.5 h", "ขบวนเร็ว Kotobuki มีไม่กี่เที่ยว เช็กเวลาก่อน", "The rapid Kotobuki runs only a few times a day; check the times", None, None, 0, ""),
 "kakuzan": ("สวนคากุซัง (ปราสาทสึยามะ)", "Kakuzan Park, Tsuyama", "鶴山公園", None, "ซากุระราว 1,000 ต้นบนกำแพงหินซากปราสาท มักบานช้ากว่าเมืองชายฝั่ง", "About 1,000 cherry trees on the castle's stone terraces, usually later than the coast",
        "ช่วงเทศกาลเปิด 7:30–22:00", "Open 7:30–22:00 during the festival", "¥310" + P26[0], "¥310" + P26[1], 310, "https://www.okayama-kanko.jp/event/12456"),
 "korakuen": ("สวนโคราคุเอ็น (โอคายามะ)", "Korakuen, Okayama", "岡山後楽園", None, "หนึ่งในสามสวนงามของญี่ปุ่น มีสนามหญ้ากว้างและซากุระ", "One of Japan's three great gardens, with broad lawns and cherries",
        "เปิด 7:30–18:00 (เข้าก่อน 17:45)", "Open 7:30–18:00 (last entry 17:45)", "¥500", "¥500", 500, "https://okayama-korakuen.jp/goriyo/441.html"),
 "kan_go": ("ชินคันเซ็นไปโอคายามะ → ข้ามสะพานเซโตะ → คันนอนจิ", "To Kannonji via Okayama and the Seto Bridge", None, (34.1270, 133.6600), "ราว 3 ชม. ขาเดียว", "About 3 h one way",
        "แผนที่พาส Setouchi รวมสาย Yosan ถึง Matsuyama จึงครอบคันนอนจิ", "The Setouchi pass map includes the Yosan Line as far as Matsuyama, so Kannonji is covered", None, None, 0, ""),
 "kotohiki": ("สวนโคโตฮิกิ (คันนอนจิ)", "Kotohiki Park, Kannonji", "琴弾公園", None, "สวนบนเนินติดทะเล มองเห็นเหรียญทรายยักษ์ Zenigata", "A hill park by the sea overlooking the giant Zenigata coin drawn in sand", "จากสถานีเดินราว 20–25 นาทีหรือแท็กซี่", "20–25 min on foot from the station, or a taxi", *FREE, 0, "https://kanonji-kanko.jp/kotohiki-park/"),
}

# ------------------------------------------------------------------ food (dish and area only, no shop names): name th, en, what th, en, price th, en, gps, tabelog area|keyword
EAT = {
 "namba_night": ("ราเมน/มื้อดึกย่านนัมบะ", "Ramen or a late meal in Namba", "มื้อง่าย ๆ ใกล้ที่พัก เช่น ราเมน ข้าวหน้า หรือคุชิคัตสึ ร้านย่านนี้เปิดดึก", "Something easy near the hotel: ramen, rice bowls or kushikatsu; places here stay open late", "~¥900–2,000/คน", "~¥900–2,000 per person", "34.66590, 135.50130", "大阪市|ラーメン 難波"),
 "iwakuni": ("อิวาคุนิซูชิ (岩国寿司) ใกล้สะพานคินไต", "Iwakuni sushi (岩国寿司) near Kintai Bridge", "ซูชิกดเป็นชั้นตัดสี่เหลี่ยมแบบถิ่นอิวาคุนิ", "Layered pressed sushi cut in squares, the local style", "~¥1,000–2,000", "~¥1,000–2,000", "34.17008, 132.17575", "岩国|岩国寿司"),
 "hiro_oko": ("โอโคโนมิยากิสไตล์ฮิโรชิมา", "Hiroshima-style okonomiyaki", "แป้งบางวางเส้นและกะหล่ำปลีเป็นชั้น ย่านกลางเมืองมีหลายร้านรวมกัน", "Thin batter layered with noodles and cabbage; many places cluster downtown", "~¥1,000–1,600/จาน", "~¥1,000–1,600 each", "34.39273, 132.45237", "広島市|お好み焼き"),
 "oyster": ("หอยนางรมฮิโรชิมา (ถ้าอยู่ในฤดู)", "Hiroshima oysters (if in season)", "ฤดูหลักคือปลายปีถึงต้นปี ปลายมีนาคมบางร้านยังมี", "The main season is winter; some places still have them in late March", "ตามร้าน", "Varies", "34.39273, 132.45237", "広島市|牡蠣"),
 "yudofu": ("ยูโดฟุ/เมนูเต้าหู้แบบเกียวโต ย่านนันเซนจิ–ถนนนักปรัชญา", "Yudofu and tofu dishes around Nanzen-ji and the Philosopher's Path", "เต้าหู้ต้มแบบเกียวโต มักมีเซ็ตกลางวัน ควรไปก่อนเที่ยงครึ่ง", "Kyoto-style simmered tofu, often as a lunch set; go before 12:30", "~¥2,000–4,000/คน", "~¥2,000–4,000 per person", "35.01140, 135.79400", "京都市|湯豆腐 南禅寺"),
 "warabi": ("ขนมจิบน้ำชา/วาราบิโมจิ ย่านมารุยามะ–กิอง", "Tea sweets and warabi-mochi around Maruyama and Gion", "แวะพักหลังเดินชมซากุระ", "A break after the cherry walk", "~¥600–1,500", "~¥600–1,500", "35.00339, 135.78144", "京都市|甘味処 祇園"),
 "ono_ramen": ("ราเมนโอโนมิจิ (尾道ラーメン)", "Onomichi ramen (尾道ラーメン)", "ซุปซีอิ๊วใส มีมันหมูลอยหน้า เส้นแบน", "Clear soy broth with bits of pork fat and flat noodles", "~¥800–1,100", "~¥800–1,100", "34.40980, 133.19280", "尾道|尾道ラーメン"),
 "ono_cafe": ("ร้านกาแฟ/ขนมย่านเนินวัดโอโนมิจิ", "Cafés on Onomichi's temple hill", "ร้านเล็ก ๆ ตามตรอกระหว่างทางลงจากเซ็นโคจิ", "Small places in the lanes on the way down from Senko-ji", "~¥500–1,200", "~¥500–1,200", "34.41028, 133.19667", "尾道|カフェ"),
 "waka_ramen": ("วากายามะราเมน (和歌山ラーメン)", "Wakayama ramen (和歌山ラーメン)", "ซุปกระดูกหมูผสมซีอิ๊ว มักมีซูชิห่อใบวางขายคู่กัน", "Pork-bone and soy broth, often sold with leaf-wrapped sushi", "~¥800–1,100", "~¥800–1,100", "34.23330, 135.19110", "和歌山市|和歌山ラーメン"),
 "mikan": ("ของฝากมิกัง/ผลไม้ส้มวากายามะ", "Wakayama mikan and citrus souvenirs", "ผลไม้ตระกูลส้มเป็นของขึ้นชื่อ หาซื้อได้แถวสถานี", "Citrus is the local speciality; sold around the station", "~¥500–1,500", "~¥500–1,500", "34.23330, 135.19110", None),
 "expo_box": ("ข้าวกล่อง/ของว่างริมสวน Expo '70", "Bento and snacks at Expo '70 park", "ช่วงงานซากุระมีร้านออกงานในสวน หรือซื้อข้าวกล่องก่อนเข้า", "Food stalls open during the sakura event, or buy a bento before you go in", "~¥800–1,500", "~¥800–1,500", "34.80952, 135.53241", None),
 "akashiyaki": ("อากาชิยากิ (明石焼き)", "Akashiyaki (明石焼き)", "ลูกแป้งไข่นุ่มใส่หมึก จิ้มน้ำซุปดาชิ ร้านอยู่รอบสถานีอากาชิ", "Soft egg balls with octopus, dipped in dashi; places are around Akashi Station", "~¥700–1,100/ชุด", "~¥700–1,100 a set", "34.64870, 134.99800", "明石|明石焼き"),
 "kobe_beef": ("สเต็กเนื้อโกเบ ย่านซันโนมิยะ (มื้อเย็น)", "Kobe beef steak in Sannomiya (dinner)", "ชุดกลางวันถูกกว่าชุดเย็นมาก", "Lunch sets are far cheaper than dinner", "~¥8,000–25,000/คน", "~¥8,000–25,000 per person", "34.69450, 135.19530", "神戸市|ステーキ 三宮"),
 "kori_lunch": ("ร้านอาหารรอบสถานี/ปราสาทโคริยามะ", "Lunch near Koriyama Station or castle", "ร้านมีไม่มาก กินมื้อเที่ยงก่อนออกจากโคริยามะ", "Choices are few; have lunch before you leave Koriyama", "~¥800–1,500", "~¥800–1,500", "34.65192, 135.77894", "大和郡山|ランチ"),
 "goldfish": ("ปลาทองโคริยามะ / ขนมถิ่นยามาโตะ", "Koriyama goldfish sweets", "เมืองนี้เพาะปลาทอง มีขนมและของฝากธีมปลาทอง", "The town breeds goldfish and sells goldfish-shaped sweets", "~¥300–800", "~¥300–800", "34.65192, 135.77894", "大和郡山|和菓子"),
 "sake": ("สาเกฟุชิมิ ใกล้คลองฟุชิมิ", "Fushimi sake near the canal", "มีพิพิธภัณฑ์และร้านชิมสาเกริมคลอง ชิมได้เมื่ออายุ 20 ปีขึ้นไป", "Sake museums and tasting bars by the canal; tasting is for ages 20 and over", "~¥500–1,500 (ชิมสาเก)", "~¥500–1,500 (tasting)", "34.92688, 135.76002", "京都市伏見区|日本酒"),
 "kyoto_mid": ("มื้อกลางเมืองเกียวโต ย่านนิโจ–คาวาระมาจิ", "A meal in central Kyoto (Nijo to Kawaramachi)", "ตัวเลือกมาก ตั้งแต่ข้าวหน้า ผักดอง ถึงคัตสึ", "Plenty of choice, from rice bowls and pickles to cutlets", "~¥1,000–3,000/คน", "~¥1,000–3,000 per person", "35.00500, 135.76800", "京都市|ランチ 河原町"),
 "kamo_snack": ("ริมแม่น้ำคาโมะ: ขนมและชาเขียวพกเดิน", "Kamo River: sweets and green tea to go", "ซื้อขนมมานั่งกินริมน้ำช่วงเย็น", "Take something sweet to the riverside in the evening", "~¥400–1,000", "~¥400–1,000", "35.03000, 135.77250", None),
 "castle_snack": ("ของว่างและเคาน์เตอร์อาหารรอบปราสาทโอซาก้า", "Snacks around Osaka Castle", "มีร้านรถเข็นและศูนย์อาหารรอบปราสาท", "Stalls and a food hall by the castle", "~¥600–1,500", "~¥600–1,500", "34.68197, 135.53106", None),
 "namba_last": ("มื้อส่งท้ายนัมบะ: ทาโกยากิ/โอโคโนมิยากิ/คุชิคัตสึ", "Farewell meal in Namba: takoyaki, okonomiyaki, kushikatsu", "ของถิ่นโอซาก้าที่ยังไม่ได้กินตลอดทริป", "Osaka classics you have not tried yet", "~¥1,500–3,000/คน", "~¥1,500–3,000 per person", "34.66893, 135.50105", "大阪市|たこ焼き 難波"),
 "kakinoha": ("คากิโนะฮะซูชิ (柿の葉寿司) และนาราซึเกะ", "Kakinoha-zushi (柿の葉寿司) and narazuke pickles", "ซูชิห่อใบพลับและผักดองแบบนารา ขายรอบสถานีและสวนนารา", "Sushi wrapped in persimmon leaves and Nara pickles, sold around the station and park", "~¥1,000–2,000", "~¥1,000–2,000", "34.68556, 135.84333", "奈良市|柿の葉寿司"),
 "horumon": ("ฮอร์โมนอุด้ง (ホルモンうどん) ของซึยามะ", "Tsuyama horumon udon (ホルモンうどん)", "อุด้งผัดเครื่องในเนื้อกับซอสหวานเค็ม", "Udon fried with beef offal in a sweet-salty sauce", "~¥900–1,300", "~¥900–1,300", "35.0628, 134.005", "津山|ホルモンうどん"),
 "bara": ("บาราซูชิโอคายามะ (ばら寿司)", "Okayama barazushi (ばら寿司)", "ข้าวซูชิหลากหน้าแบบโอคายามะ", "Sushi rice scattered with many toppings", "~¥1,200–2,000", "~¥1,200–2,000", "34.66813, 133.93514", "岡山|ばら寿司"),
 "sanin": ("ร้านอาหารทะเลซันอินรอบสถานีทตโตริ", "San'in seafood around Tottori Station", "ทตโตริติดทะเลญี่ปุ่น มีข้าวหน้าทะเลหลายร้าน", "Tottori faces the Sea of Japan; many places serve seafood bowls", "~¥1,200–3,000", "~¥1,200–3,000", "35.49439, 134.22161", "鳥取市|海鮮"),
 "sanuki": ("อุด้งซานูกิ (讃岐うどん) ย่านคันนอนจิ", "Sanuki udon (讃岐うどん) in Kannonji", "อุด้งเส้นหนาเหนียวของคากาวะ ร้านมักเปิดเช้าถึงบ่ายต้น ๆ", "Kagawa's thick, chewy udon; most places close in the early afternoon", "~¥400–900", "~¥400–900", "34.1270, 133.6600", "観音寺|讃岐うどん"),
}

# ------------------------------------------------------------------ legs: (route, yen, passes that cover it, {pass: what is still paid})
JR = "SKTWM"
MET, MET_UM = ("Metro Namba → Shin-Osaka", 290, "", {}), ("Metro Namba → Umeda", 240, "", {})
YODO = ("Metro Namba → Yodoyabashi", 190, "", {})
R = lambda leg: (" → ".join(reversed(leg[0].replace("Metro ", "").split(" → "))).join(["Metro ", ""]), *leg[1:])
SK = lambda a, b, y, cov, part=None: (f"Shinkansen {a} → {b}", y, cov, part or {})
L = lambda name, y, cov="", part=None: (name, y, cov, part or {})
WAKA = [L("JR Namba → Tennoji → Wakayama", 1080, "SKW"), L("JR Wakayama → Kimiidera", 270, "SKW", {"S": 190}), L("JR Kimiidera → Iwade", 330, "SKW", {"S": 190}), L("Bus Iwade ⇄ Negoro-ji", 560), L("JR Iwade → JR Namba", 1520, "SKW")]
KOBE_JR = [L("JR Sakurashukugawa → Akashi", 660, JR, {"M": 180}), L("JR Akashi → Sannomiya", 410, JR, {"M": 180}), L("JR Sannomiya → Osaka", 330, JR), R(MET_UM)]
KASAGI = {"S": 240, "K": 240, "T": 240, "W": 240}

# ------------------------------------------------------------------ day types
B_NIP = ("เดินจากที่พักย่านคุโรมอนราว 10 นาทีถึง Nipponbashi", "Nipponbashi is about 10 min on foot from a stay near Kuromon")
B_NAM = ("เดินจากที่พักย่านคุโรมอนราว 15 นาทีถึง Namba", "Namba is about 15 min on foot from a stay near Kuromon")
B_JRN = ("เดินจากที่พักย่านคุโรมอนราว 18–19 นาทีถึง JR Namba", "JR Namba is 18–19 min on foot from a stay near Kuromon")
D = {}


def day(key, th, en, st, hrs, stops, eats, legs, board, planb):
    D[key] = dict(th=th, en=en, st=st, hrs=hrs, stops=stops, eats=eats, legs=legs, board=board, planb=planb)


bd = lambda t, e, w: (t + " · " + w[0], e + " · " + w[1])
SHINB = bd("ขึ้นที่ Namba (Metro สาย Midosuji ขาขึ้นเหนือ) ลง Shin-Osaka ราว 15 นาที แล้วต่อชินคันเซ็น", "Board at Namba (Midosuji Line northbound), get off at Shin-Osaka after about 15 min, then the Shinkansen", B_NAM)
KEIB = bd("ขึ้นที่ Namba (Metro สาย Midosuji ขาขึ้นเหนือ) ลง Yodoyabashi แล้วต่อ Keihan Main Line", "Board at Namba (Midosuji Line northbound), get off at Yodoyabashi, then the Keihan Main Line", B_NAM)
KYO_RAIN = ("ฝนหนัก: เปลี่ยนไปตลาดนิชิกิ (มีหลังคา) หรือพิพิธภัณฑ์รถไฟเกียวโต แล้วเก็บซากุระไว้วันที่ฟ้าเปิด", "Heavy rain: go to covered Nishiki Market or the Kyoto Railway Museum and keep the cherries for a clear day")
OSA_RAIN = ("ฝนหนัก: เดินอาเขตชินไซบาชิ–นัมบะ (มีหลังคา) หรือเข้าพิพิธภัณฑ์สัตว์น้ำไคยูคัง", "Heavy rain: stay in the covered Shinsaibashi–Namba arcades or visit Kaiyukan aquarium")
HIR_RAIN = ("ฝนหนัก: ใช้เวลาที่พิพิธภัณฑ์สันติภาพฮิโรชิมาแทนการเดินสวน", "Heavy rain: spend the time in the Hiroshima Peace Memorial Museum instead of the gardens")

day("arr", "ถึงคันไซ เข้านัมบะ", "Arrive at Kansai, go to Namba", None, 1.0, [("~18:00", "kix"), ("~20:00", "in")], ["namba_night"], [L("Nankai KIX → Namba", 970)],
    bd("ขึ้นที่สนามบินคันไซ: Nankai Airport Express หรือ Rapi:t ลง Nankai Namba", "Board at Kansai Airport: Nankai Airport Express or Rapi:t to Nankai Namba", B_NAM), ("ถ้าเครื่องช้า: รถไฟ Nankai หมดราวเที่ยงคืน เช็กรอบสุดท้ายไว้ก่อน", "Late flight: the last Nankai trains leave around midnight; note the time in advance"))
day("dep_castle", "ปราสาทโอซาก้า แล้วไปสนามบิน", "Osaka Castle, then the airport", "大阪", 2.0, [("~08:30", "oscastle"), ("~12:00", "bags"), ("~14:00", "out")], ["castle_snack", "namba_last"],
    [L("Metro Nipponbashi ⇄ Tanimachi 4-chome", 380), L("Nankai Namba → KIX", 970)], bd("ไปปราสาท: Nipponbashi → Tanimachi 4-chome ราว 10–15 นาที · ไปสนามบิน: ขึ้นที่ Nankai Namba", "To the castle: Nipponbashi → Tanimachi 4-chome, 10–15 min · To the airport: board at Nankai Namba", B_NIP), OSA_RAIN)
day("dep_namba", "เดินเล่นนัมบะ แล้วไปสนามบิน", "Last walk in Namba, then the airport", "大阪", 1.5, [("~10:00", "namba_walk"), ("~12:00", "bags"), ("~14:00", "out")], ["namba_last"], [L("Nankai Namba → KIX", 970)],
    bd("ขึ้นที่ Nankai Namba ไป KIX", "Board at Nankai Namba for KIX", B_NAM), OSA_RAIN)
day("iwakuni", "อิวาคุนิ + ฮิโรชิมา (วันยาวที่สุด)", "Iwakuni and Hiroshima (the longest day)", "広島", 7.0, [("~07:30", "shin_iwakuni"), ("~10:30", "kintai"), ("~13:30", "shukkeien"), ("~15:30", "peace"), ("~18:00", "back_shin")], ["iwakuni", "hiro_oko", "oyster"],
    [MET, SK("Shin-Osaka", "Shin-Iwakuni", 10550, "S"), L("Bus Shin-Iwakuni ⇄ Kintai Bridge", 700), SK("Shin-Iwakuni", "Hiroshima", 1640, "S"), SK("Hiroshima", "Shin-Osaka", 9890, "SKT"), R(MET)], SHINB, HIR_RAIN)
day("miyajima", "ฮิโรชิมา + มิยาจิมะ", "Hiroshima and Miyajima", "広島", 6.0, [("~08:00", "hiro_go"), ("~10:30", "shukkeien"), ("~12:30", "peace"), ("~14:30", "miyajima"), ("~19:00", "back_shin")], ["hiro_oko", "oyster"],
    [MET, SK("Shin-Osaka", "Hiroshima", 9890, "SKT"), L("JR Hiroshima ⇄ Miyajimaguchi", 480, "SKT"), L("JR ferry ⇄ Miyajima", 400, "SKT"), SK("Hiroshima", "Shin-Osaka", 9890, "SKT"), R(MET)], SHINB, HIR_RAIN)
day("onomichi", "ฟุกุยามะ + โอโนมิจิ", "Fukuyama and Onomichi", "岡山", 4.0, [("~08:30", "fuku_go"), ("~10:00", "fukuyama"), ("~12:30", "senkoji"), ("~18:00", "back")], ["ono_ramen", "ono_cafe"],
    [MET, SK("Shin-Osaka", "Fukuyama", 7470, "SKT"), L("JR Fukuyama ⇄ Onomichi", 840, "SKT"), SK("Fukuyama", "Shin-Osaka", 7470, "SKT"), R(MET)], SHINB, ("ฝนหนัก: อยู่ในอาเขตโอโนมิจิ (มีหลังคา) และพิพิธภัณฑ์ปราสาทฟุกุยามะ (ปิดวันจันทร์)", "Heavy rain: stay in Onomichi's covered arcade and the Fukuyama Castle museum (closed Mondays)"))
day("onomichi_w", "ฟุกุยามะ + โอโนมิจิ (ต่อรถที่โอคายามะ)", "Fukuyama and Onomichi (change at Okayama)", "岡山", 5.5, [("~08:00", "fuku_go_w"), ("~10:30", "fukuyama"), ("~12:30", "senkoji"), ("~18:30", "back")], ["ono_ramen", "ono_cafe"],
    [MET, SK("Shin-Osaka", "Okayama", 5610, "SKTW"), L("JR Okayama → Fukuyama", 1010, "SKTW", {"W": 770}), L("JR Fukuyama → Onomichi", 420, "SKT"), L("JR Onomichi → Okayama", 1410, "SKTW", {"W": 1170}), SK("Okayama", "Shin-Osaka", 5610, "SKTW"), R(MET)], SHINB, ("ฝนหนัก: เปลี่ยนไปย่านเมืองเก่าคุราชิกิ ซึ่งพาส Kansai WIDE ครอบถึง", "Heavy rain: visit Kurashiki's old quarter instead, which Kansai WIDE covers"))
day("wakayama", "วากายามะ: คิมิอิเดระ + เนโกโรจิ", "Wakayama: Kimii-dera and Negoro-ji", "和歌山", 4.5, [("~09:00", "kimiidera"), ("~12:30", "negoroji"), ("~17:00", "back")], ["waka_ramen", "mikan"], WAKA,
    bd("ขึ้นที่ JR Namba → Tennoji แล้วต่อ JR Hanwa Line (Kishuji Rapid) ไป Wakayama และ Kinokuni Line ไป Kimiidera", "Board at JR Namba → Tennoji, then the JR Hanwa Line (Kishuji Rapid) to Wakayama and the Kinokuni Line to Kimiidera", B_JRN), ("ฝนหนัก: ขึ้นคิมิอิเดระด้วยเคเบิลแทนบันได แล้วตัดเนโกโรจิออก", "Heavy rain: take the cable car at Kimii-dera and skip Negoro-ji"))
day("kobe4", "Expo '70 → ชุคุกาวะ → อากาชิ → สเต็กโกเบ", "Expo '70 → Shukugawa → Akashi → Kobe beef", "神戸", 4.0, [("~09:30", "expo"), ("~13:00", "shukugawa"), ("~15:30", "akashi"), ("~18:00", "sannomiya")], ["expo_box", "akashiyaki", "kobe_beef"],
    [L("Metro + Monorail Namba → Expo '70", 680), L("Monorail + Hankyu Expo '70 → Shukugawa", 530)] + KOBE_JR,
    bd("ขึ้นที่ Namba (Metro สาย Midosuji ขาขึ้นเหนือ) ลง Senri-Chuo แล้วต่อ Osaka Monorail ไป Banpaku-kinen-koen", "Board at Namba (Midosuji Line northbound), get off at Senri-Chuo, then the Osaka Monorail to Banpaku-kinen-koen", B_NAM), ("ฝนหนัก: เริ่มที่พิพิธภัณฑ์ชาติพันธุ์วิทยาในสวน Expo แล้วไปอาเขตซันโนมิยะ (มีหลังคา)", "Heavy rain: start at the National Museum of Ethnology in Expo park, then the covered Sannomiya arcade"))
day("kobe3", "โกเบ: ชุคุกาวะ + อากาชิ + สเต็ก (JR)", "Kobe by JR: Shukugawa, Akashi and steak", "神戸", 3.5, [("~10:00", "shukugawa"), ("~13:30", "akashi"), ("~18:00", "sannomiya")], ["akashiyaki", "kobe_beef"],
    [MET_UM, L("JR Osaka → Sakurashukugawa", 320, JR)] + KOBE_JR, bd("ขึ้นที่ Namba (Metro สาย Midosuji ขาขึ้นเหนือ) ลง Umeda แล้วต่อ JR Osaka → Sakurashukugawa", "Board at Namba (Midosuji Line northbound), get off at Umeda, then JR Osaka → Sakurashukugawa", B_NAM), ("ฝนหนัก: เดินตลาด Uonotana ที่อากาชิและอาเขตซันโนมิยะ (มีหลังคาทั้งคู่)", "Heavy rain: Akashi's Uonotana market and the Sannomiya arcade are both covered"))
day("kasagi", "โคริยามะ + คาไซงิยามะ", "Koriyama and Kasagiyama", "奈良", 3.5, [("~09:30", "koriyama"), ("~13:00", "kasagi"), ("~18:00", "back")], ["kori_lunch", "goldfish"],
    [L("JR Namba → Koriyama", 580, JR), L("JR Koriyama → Kasagi", 420, "SKTW", KASAGI), L("JR Kasagi → JR Namba", 1010, "SKTW", KASAGI)],
    bd("ขึ้นที่ JR Namba: Yamatoji Rapid ไป Koriyama แล้วต่อ Kansai Main Line (เปลี่ยนที่ Kamo) ไป Kasagi มีราวชั่วโมงละ 1 ขบวน", "Board at JR Namba: Yamatoji Rapid to Koriyama, then the Kansai Main Line (change at Kamo) to Kasagi, about one train an hour", B_JRN), ("ฝนหนัก: ตัดคาไซงิยามะออก แล้วไปวัดโทไดจิหรือพิพิธภัณฑ์แห่งชาตินาราแทน", "Heavy rain: skip Kasagiyama and visit Todai-ji or the Nara National Museum"))
day("daigo_east", "เกียวโตตะวันออก: ไดโกจิ + ถนนนักปรัชญา + มารุยามะ", "East Kyoto: Daigo-ji, Philosopher's Path, Maruyama", "京都", 3.5, [("~09:00", "daigoji"), ("~12:30", "tetsugaku"), ("~15:30", "maruyama"), ("~18:30", "back")], ["yudofu", "warabi"],
    [MET_UM, L("JR Osaka → Yamashina", 840, JR), L("Subway Yamashina → Daigo", 260, "B"), L("Subway Daigo → Keage", 290, "B"), L("Subway Higashiyama → Kyoto", 260, "B"), L("JR Kyoto → Osaka", 580, JR), R(MET_UM)],
    bd("ขึ้นที่ Namba (Metro สาย Midosuji ขาขึ้นเหนือ) ลง Umeda แล้วต่อ JR Osaka → Yamashina และรถไฟใต้ดินสาย Tozai ไป Daigo", "Board at Namba (Midosuji Line northbound), get off at Umeda, then JR Osaka → Yamashina and the subway Tozai Line to Daigo", B_NAM), KYO_RAIN)
KEI_IN, KEI_OUT = L("Keihan Yodoyabashi → Chushojima", 460), L("Keihan Demachiyanagi → Yodoyabashi", 550)
GION_BACK = [L("Keihan Gion-Shijo → Yodoyabashi", 490), R(YODO)]
day("fushimi_jr", "เกียวโตในเมือง: ฟุชิมิ + นิโจ + เกียวโตเกียวเอ็น", "Central Kyoto: Fushimi, Nijo Castle, Kyoto Gyoen", "京都", 3.0, [("~10:00", "boat"), ("~12:30", "nijo"), ("~15:00", "gyoen"), ("~17:00", "kamo")], ["sake", "kyoto_mid", "kamo_snack"],
    [YODO, KEI_IN, L("Keihan + Subway Chushojima → Nijojo-mae", 540), L("Subway Nijojo-mae → Imadegawa", 220), L("Subway Imadegawa → Kyoto", 260), L("JR Kyoto → Osaka", 580, JR), R(MET_UM)], KEIB, KYO_RAIN)
day("kema_castle", "โอซาก้า: สวนเคมะซากุระโนะมิยะ + ปราสาทโอซาก้า", "Osaka: Kema Sakuranomiya Park and Osaka Castle", "大阪", 1.5, [("~09:30", "kema"), ("~12:00", "oscastle"), ("~15:00", "rest")], ["castle_snack", "namba_last"],
    [L("JR Namba → Sakuranomiya", 360, JR), L("JR Sakuranomiya → Osakajokoen", 150, JR), L("JR Osakajokoen → JR Namba", 310, JR)],
    bd("ขึ้นที่ JR Namba หรือ Kintetsu Nipponbashi แล้วต่อ JR Loop Line ลง Sakuranomiya ขากลับขึ้นที่ Osakajokoen", "Board at JR Namba or Kintetsu Nipponbashi, change to the JR Loop Line for Sakuranomiya; return from Osakajokoen", B_NIP), OSA_RAIN)
day("expo_shuku", "Expo '70 + ชุคุกาวะ", "Expo '70 and Shukugawa", "神戸", 3.0, [("~09:30", "expo"), ("~14:00", "shukugawa"), ("~17:30", "back")], ["expo_box"],
    [L("Metro + Monorail Namba → Expo '70", 680), L("Monorail + Hankyu Expo '70 → Shukugawa", 530), L("Hankyu + Metro Shukugawa → Namba", 520)], D["kobe4"]["board"], OSA_RAIN)
day("expo_half", "Expo '70 ครึ่งวัน + พักนัมบะ", "Half a day at Expo '70, then rest in Namba", "大阪", 2.0, [("~09:30", "expo"), ("~15:00", "rest")], ["expo_box"], [L("Metro + Monorail Namba ⇄ Expo '70", 1360)], D["kobe4"]["board"], OSA_RAIN)
day("kiyomizu_walk", "เกียวโตตะวันออก: คิโยมิซึ + เคอาเกะ + ถนนนักปรัชญา", "East Kyoto: Kiyomizu-dera, Keage, Philosopher's Path", "京都", 2.5, [("~09:00", "kiyomizu"), ("~12:00", "keage"), ("~13:30", "tetsugaku"), ("~18:00", "back")], ["yudofu", "warabi"],
    [YODO, L("Keihan Yodoyabashi → Kiyomizu-Gojo", 490), L("Keihan + Subway Kiyomizu-Gojo → Keage", 400)] + GION_BACK, KEIB, KYO_RAIN)
day("nara_kin", "นารา: สวนนารา + โคริยามะ", "Nara: Nara Park and Koriyama", "奈良", 2.5, [("~09:00", "nara"), ("~13:30", "koriyama"), ("~17:00", "back")], ["kakinoha", "kori_lunch"],
    [L("Kintetsu Nipponbashi → Nara", 680), L("JR Nara → Koriyama", 180, JR), L("JR Koriyama → JR Namba", 580, JR)],
    bd("ขึ้นที่ Kintetsu Nipponbashi (สถานีเดียวกับ Metro) ขบวนไป Kintetsu-Nara ราว 40 นาที", "Board at Kintetsu Nipponbashi (same station as the Metro) for Kintetsu-Nara, about 40 min", B_NIP), ("ฝนหนัก: เข้าวัดโทไดจิหรือพิพิธภัณฑ์แห่งชาตินาราแทนการเดินสวน", "Heavy rain: visit Todai-ji or the Nara National Museum instead of the park"))
day("nara_jr", "นารา: สวนนารา + โคริยามะ (JR)", "Nara by JR: Nara Park and Koriyama", "奈良", 2.5, [("~09:00", "nara"), ("~13:30", "koriyama"), ("~17:00", "back")], ["kakinoha", "kori_lunch"],
    [L("JR Namba → Nara", 580, JR), L("JR Nara → Koriyama", 180, JR), L("JR Koriyama → JR Namba", 580, JR)], bd("ขึ้นที่ JR Namba: Yamatoji Rapid ตรงถึง Nara ราว 45 นาที", "Board at JR Namba: the Yamatoji Rapid runs direct to Nara, about 45 min", B_JRN), D["nara_kin"]["planb"])
day("daigo_fushimi", "ไดโกจิ + ฟุชิมิ", "Daigo-ji and Fushimi", "京都", 3.0, [("~09:00", "daigoji"), ("~13:30", "boat"), ("~17:00", "back")], ["sake"],
    [L("Metro + Keihan + Subway Nipponbashi → Daigo", 890), L("Subway + Keihan Daigo → Chushojima", 460), L("Keihan Chushojima → Yodoyabashi", 460), R(YODO)],
    bd("ขึ้นที่ Nipponbashi (Metro สาย Sakaisuji) ลง Kitahama แล้วต่อ Keihan ไป Rokujizo และรถไฟใต้ดินสาย Tozai ไป Daigo", "Board at Nipponbashi (Sakaisuji Line), get off at Kitahama, then the Keihan line to Rokujizo and the subway Tozai Line to Daigo", B_NIP), KYO_RAIN)
day("nijo_hirano", "เกียวโตกลางเมือง: นิโจ + เกียวโตเกียวเอ็น + ฮิราโนะ", "Central Kyoto: Nijo Castle, Kyoto Gyoen, Hirano Shrine", "京都", 3.5, [("~09:30", "nijo"), ("~12:00", "gyoen"), ("~14:30", "hirano"), ("~17:00", "kamo")], ["kyoto_mid", "kamo_snack"],
    [MET_UM, L("Hankyu Osaka-Umeda → Karasuma", 410), L("Subway Shijo → Nijojo-mae", 220, "B"), L("Subway Nijojo-mae → Imadegawa", 220, "B"), L("City bus ×2 (Hirano Shrine)", 460, "B"), L("Hankyu Kyoto-Kawaramachi → Osaka-Umeda", 410), R(MET_UM)],
    bd("ขึ้นที่ Namba (Metro สาย Midosuji ขาขึ้นเหนือ) ลง Umeda แล้วต่อ Hankyu ไป Karasuma", "Board at Namba (Midosuji Line northbound), get off at Umeda, then the Hankyu line to Karasuma", B_NAM), KYO_RAIN)
day("daikakuji", "เกียวโตตะวันตก: ไดคากุจิ + ฮิราโนะ", "West Kyoto: Daikaku-ji and Hirano Shrine", "京都", 3.5, [("~09:30", "daikakuji"), ("~13:30", "hirano"), ("~17:00", "back")], ["kyoto_mid", "kamo_snack"],
    [MET_UM, L("Hankyu Osaka-Umeda → Arashiyama", 410), L("City bus → Daikaku-ji", 230, "B"), L("JR Saga-Arashiyama → Emmachi", 180, JR), L("City bus ×2 (Hirano Shrine)", 460, "B"), L("Hankyu Kyoto-Kawaramachi → Osaka-Umeda", 410), R(MET_UM)],
    bd("ขึ้นที่ Namba (Metro สาย Midosuji ขาขึ้นเหนือ) ลง Umeda แล้วต่อ Hankyu ไป Arashiyama (เปลี่ยนที่ Katsura)", "Board at Namba (Midosuji Line northbound), get off at Umeda, then the Hankyu line to Arashiyama (change at Katsura)", B_NAM), KYO_RAIN)
day("kyoto_mid", "เกียวโตกลางเมือง: มารุยามะ + เกียวโตเกียวเอ็น + นิโจ", "Central Kyoto: Maruyama, Kyoto Gyoen, Nijo Castle", "京都", 2.5, [("~09:00", "maruyama"), ("~11:30", "gyoen"), ("~14:00", "nijo"), ("~17:00", "kamo")], ["kyoto_mid", "kamo_snack"],
    [YODO, L("Keihan Yodoyabashi → Gion-Shijo", 490), L("Subway Higashiyama → Marutamachi", 220, "B"), L("Subway Marutamachi → Nijojo-mae", 220, "B"), L("Subway Nijojo-mae → Sanjo Keihan", 220, "B"), L("Keihan Sanjo → Yodoyabashi", 490), R(YODO)], KEIB, KYO_RAIN)
day("keihan_day", "เกียวโตตะวันออกด้วย Keihan: ฟุชิมิ + คิโยมิซึ + มารุยามะ", "East Kyoto by Keihan: Fushimi, Kiyomizu-dera, Maruyama", "京都", 2.5, [("~10:00", "boat"), ("~12:30", "kiyomizu"), ("~15:30", "maruyama"), ("~18:30", "back")], ["sake", "warabi"],
    [YODO, KEI_IN, L("Keihan Chushojima → Kiyomizu-Gojo", 320)] + GION_BACK, KEIB, KYO_RAIN)
day("subway_day", "เกียวโตด้วยรถไฟใต้ดิน: ไดโกจิ + เคอาเกะ + นิโจ + เกียวโตเกียวเอ็น", "Kyoto by subway: Daigo-ji, Keage, Nijo Castle, Kyoto Gyoen", "京都", 3.0, [("~09:00", "daigoji"), ("~12:30", "keage"), ("~14:30", "nijo"), ("~16:30", "gyoen"), ("~18:30", "back")], ["yudofu"],
    [YODO, L("Keihan Yodoyabashi → Sanjo", 490), L("Subway Sanjo Keihan → Daigo", 290, "B"), L("Subway Daigo → Keage", 290, "B"), L("Subway Keage → Nijojo-mae", 260, "B"), L("Subway Nijojo-mae → Imadegawa", 220, "B"), L("Subway Imadegawa → Kyoto", 260, "B"), L("JR Kyoto → Osaka", 580, JR), R(MET_UM)], KEIB, KYO_RAIN)
day("tsuyama", "ซึยามะ + โคราคุเอ็น", "Tsuyama and Korakuen", "岡山", 5.5, [("~08:00", "tsu_go"), ("~11:00", "kakuzan"), ("~15:00", "korakuen"), ("~18:30", "back")], ["horumon", "bara"],
    [MET, SK("Shin-Osaka", "Okayama", 5610, "SKTW"), L("JR Okayama ⇄ Tsuyama", 2340, "SKW"), SK("Okayama", "Shin-Osaka", 5610, "SKTW"), R(MET)], SHINB, ("ฝนหนัก: อยู่ที่โอคายามะ เดินห้างติดสถานีและพิพิธภัณฑ์ แล้วตัดซึยามะออก", "Heavy rain: stay in Okayama with its museums and the mall by the station, and skip Tsuyama"))
day("tottori", "ทตโตริ + คุราโยชิ (วันไกลมาก)", "Tottori and Kurayoshi (a very long day)", "鳥取", 7.5, [("~07:30", "tott_go"), ("~11:00", "kyusho"), ("~14:00", "utsubuki"), ("~19:30", "back")], ["sanin"],
    [MET_UM, L("Super Hakuto Osaka → Tottori", 7320, "SW"), L("JR Tottori → Kurayoshi", 680, "SW"), L("Super Hakuto Kurayoshi → Osaka", 8090, "SW"), R(MET_UM)],
    bd("ขึ้นที่ Namba (Metro สาย Midosuji ขาขึ้นเหนือ) ลง Umeda แล้วขึ้น Super Hakuto ที่สถานี JR Osaka", "Board at Namba (Midosuji Line northbound), get off at Umeda, then the Super Hakuto from JR Osaka Station", B_NAM), ("ฝนหนัก: ย้ายวันนี้ไปวันอื่น เพราะสองจุดนี้อยู่กลางแจ้งทั้งหมด", "Heavy rain: move this day, both parks are fully outdoors"))
day("kannonji", "ชิโกกุ: โคโตฮิกิ คันนอนจิ (วันไกลมาก)", "Shikoku: Kotohiki Park, Kannonji (a very long day)", "岡山", 7.0, [("~07:30", "kan_go"), ("~11:30", "kotohiki"), ("~18:30", "back")], ["sanuki"],
    [MET, SK("Shin-Osaka", "Okayama", 5610, "SKTW"), L("JR Okayama ⇄ Kannonji", 3340, "T"), SK("Okayama", "Shin-Osaka", 5610, "SKTW"), R(MET)], SHINB, ("ฝนหนัก: แวะทากามัตสึแทน มีอาเขตมีหลังคายาวและสวนริตสึริน", "Heavy rain: stop in Takamatsu instead, with its long covered arcade and Ritsurin Garden"))
day("kema_half", "โอซาก้าเบา ๆ: สวนเคมะ ช่วงเช้า", "Easy Osaka: Kema Park in the morning", "大阪", 1.0, [("~09:30", "kema"), ("~13:00", "rest")], ["namba_last"], [L("Kintetsu + JR Nipponbashi ⇄ Sakuranomiya", 720)], D["kema_castle"]["board"], OSA_RAIN)
day("nara_half", "นารา ครึ่งวัน: สวนนารา", "Half a day in Nara Park", "奈良", 1.5, [("~09:30", "nara"), ("~13:30", "back_tired")], ["kakinoha"], [L("Kintetsu Nipponbashi ⇄ Nara", 1360)], D["nara_kin"]["board"], D["nara_kin"]["planb"])
day("castle_half", "ปราสาทโอซาก้า ครึ่งวัน", "Half a day at Osaka Castle", "大阪", 0.5, [("~09:00", "oscastle"), ("~13:00", "rest")], ["castle_snack"], [L("Metro Nipponbashi ⇄ Tanimachi 4-chome", 380)],
    bd("ขึ้นที่ Nipponbashi ลง Tanimachi 4-chome ราว 10–15 นาที", "Board at Nipponbashi, get off at Tanimachi 4-chome after 10–15 min", B_NIP), OSA_RAIN)
day("tetsu_half", "เกียวโตครึ่งวัน: ถนนนักปรัชญา + มารุยามะ", "Half a day in Kyoto: Philosopher's Path and Maruyama", "京都", 2.5, [("~09:30", "tetsugaku"), ("~12:30", "maruyama"), ("~15:00", "back_tired")], ["yudofu", "warabi"],
    [YODO, L("Keihan Yodoyabashi → Demachiyanagi", 550)] + GION_BACK, KEIB, KYO_RAIN)
day("rest", "วันพักเต็มวัน/สำรองสภาพอากาศ", "Full rest day / weather spare", "大阪", 0, [("~10:00", "free")], ["namba_last"], [], ("วันพัก ไม่ต้องขึ้นรถ ตลาดคุโรมอน โดทงโบริ และชินไซบาชิเดินถึง", "Rest day, no trains needed: Kuromon Market, Dotonbori and Shinsaibashi are within walking distance"), OSA_RAIN)
day("daigo_half", "ไดโกจิ ครึ่งวัน", "Half a day at Daigo-ji", "京都", 2.5, [("~09:00", "daigoji"), ("~14:00", "back_tired")], ["namba_last"], [L("Metro + Keihan + Subway Nipponbashi ⇄ Daigo", 1780)], D["daigo_fushimi"]["board"], KYO_RAIN)
day("gyoen_half", "เกียวโตกลางเมืองครึ่งวัน: เกียวโตเกียวเอ็น + ริมแม่น้ำคาโมะ", "Half a day in central Kyoto: Kyoto Gyoen and the Kamo River", "京都", 2.5, [("~10:00", "gyoen"), ("~12:30", "kamo"), ("~15:00", "back_tired")], ["kamo_snack"],
    [YODO, L("Keihan Yodoyabashi ⇄ Demachiyanagi", 1100), R(YODO)], KEIB, KYO_RAIN)

# ------------------------------------------------------------------ passes
PASS = {
 "S": dict(name="JR West Sanyo-San'in Area Pass", len=7, adult=23000, child=11500, xp="sanyo_sanin_area_pass", url="https://www.westjr.co.jp/travel-information/en/tickets-passes/jrwest-rail-pass/sanyo_sanin/",
           th="ครอบชินคันเซ็น Shin-Osaka–Hakata (รวม Nozomi/Mizuho) JR ถึง Wakayama, Nara, Tsuyama, Tottori และ Chizu Express · ไม่รวม Kimiidera (เลย Wakayama 1 ช่วง) รถไฟเอกชน และรถไฟใต้ดิน",
           en="Covers the Shin-Osaka–Hakata Shinkansen (with Nozomi/Mizuho), JR to Wakayama, Nara, Tsuyama and Tottori, and the Chizu Express · Not Kimiidera (just past Wakayama), private railways or subways"),
 "K": dict(name="Kansai-Hiroshima Area Pass", len=5, adult=17000, child=8500, xp="kansai_hiroshima_area_pass", url="https://www.westjr.co.jp/travel-information/en/tickets-passes/jrwest-rail-pass/kansai_hiroshima/",
           th="ครอบชินคันเซ็น Shin-Osaka–Hiroshima (รวม Nozomi/Mizuho) JR ท้องถิ่นถึง Iwakuni, เรือ JR มิยาจิมะ, Wakayama, Kimiidera, Nara และ Akashi · ไม่รวมรถไฟเอกชนและรถไฟใต้ดิน",
           en="Covers the Shin-Osaka–Hiroshima Shinkansen (with Nozomi/Mizuho), JR local trains to Iwakuni, the JR Miyajima ferry, Wakayama, Kimiidera, Nara and Akashi · Not private railways or subways"),
 "T": dict(name="Setouchi Area Pass", len=7, adult=22000, child=11000, xp="setouchi_area_pass", url="https://www.westjr.co.jp/travel-information/en/tickets-passes/other/setouchi/",
           th="ครอบชินคันเซ็น Shin-Osaka–Hakata (รวม Nozomi/Mizuho) และ JR ชิโกกุช่วง Takamatsu–Matsuyama · ไม่ครอบ Tsuyama และ Wakayama ต้องจ่ายค่ารถเพิ่มในสองวันนั้น",
           en="Covers the Shin-Osaka–Hakata Shinkansen (with Nozomi/Mizuho) and JR Shikoku between Takamatsu and Matsuyama · Does not cover Tsuyama or Wakayama, so those two days cost extra"),
 "W": dict(name="Kansai WIDE Area Pass", len=5, adult=12000, child=6000, xp="kansai_wide_area_pass", url="https://www.westjr.co.jp/travel-information/en/tickets-passes/jrwest-rail-pass/kansai_wide/",
           th="ครอบชินคันเซ็น Shin-Osaka–Okayama (รวม Nozomi/Mizuho) Tsuyama, Wakayama, Kimiidera, Nara และ Akashi · ไปทางตะวันตกได้ถึง Kurashiki ช่วง Fukuyama/Onomichi จ่ายเพิ่ม",
           en="Covers the Shin-Osaka–Okayama Shinkansen (with Nozomi/Mizuho), Tsuyama, Wakayama, Kimiidera, Nara and Akashi · Valid west as far as Kurashiki; Fukuyama and Onomichi cost extra"),
 "M": dict(name="Kansai Mini Pass", len=3, adult=3000, child=1500, xp="kansai_mini_pass", url="https://www.westjr.co.jp/travel-information/en/tickets-passes/jrwest-rail-pass/kansaimini/",
           th="ครอบ JR ในโอซาก้า เกียวโต นารา โคริยามะ และโกเบถึงสถานี Maiko · อากาชิอยู่เลย Maiko ไป จ่ายเพิ่ม ¥180 ต่อเที่ยว · ไม่รวมชินคันเซ็นและ Limited Express",
           en="Covers JR in Osaka, Kyoto, Nara and Koriyama, and Kobe as far as Maiko · Akashi is just past Maiko: add ¥180 each way · No Shinkansen or limited express"),
 "B": dict(name="Kyoto Subway & Bus 1-Day Pass", len=1, adult=1100, child=550, xp="kyoto_subway_bus_1day", url="https://www2.city.kyoto.lg.jp/kotsu/webguide/en/ticket/regular_1day_card_comm.html",
           th="ครอบรถไฟใต้ดินเกียวโตทุกสายและรถบัสเมือง ไม่ครอบรถจากโอซาก้า", en="Covers every Kyoto subway line and the city buses, not the trains from Osaka"),
}
J = lambda *a: list(a)
# id, letter, title th/en, tagline th/en, who th/en, days [(type, pass or None)]
PLANS = [
 (MAIN, "", "ซากุระ Top 100 · 9 วัน 8 คืน (27 มี.ค.–4 เม.ย. 2027) จากนัมบะ", "Top 100 sakura · 9 days, 8 nights (27 Mar–4 Apr 2027) from Namba",
  "ฮิโรชิมา · อิวาคุนิ · เกียวโต · โอโนมิจิ · วากายามะ · โกเบ · โคริยามะ เรียงตามวันบานเฉลี่ย ปิดท้ายที่ปราสาทโอซาก้า", "Hiroshima · Iwakuni · Kyoto · Onomichi · Wakayama · Kobe · Koriyama, ordered by average bloom date and ending at Osaka Castle",
  "คนที่อยากไล่เก็บซากุระ Top 100 ของญี่ปุ่นฝั่งตะวันตก ถึงคันไซช่วงเย็นวันแรกและบินกลับช่วงเย็นวันสุดท้าย ไม่รวม Himeji, Hikone และ Arashiyama ซึ่งมีในแพลนอื่น", "For collecting western Japan's Top 100 cherry spots, arriving at Kansai in the evening and flying home in the evening. Himeji, Hikone and Arashiyama are in other plans",
  J(("arr", None), ("iwakuni", "S"), ("daigo_east", "S"), ("onomichi", "S"), ("wakayama", "S"), ("kobe4", "S"), ("kasagi", "S"), ("fushimi_jr", "S"), ("dep_castle", None))),
 ("osaka-sk9-alt-max", "A", "ซากุระ 9 วัน แบบ A · เก็บ Top 100 ให้มากที่สุด", "Sakura 9 days, option A · the most Top 100 spots",
  "ฮิโรชิมา/อิวาคุนิ · โอโนมิจิ · โกเบ · วากายามะ · โคริยามะ · ทตโตริ/คุราโยชิ · ซึยามะ ไม่แวะเกียวโต", "Hiroshima/Iwakuni · Onomichi · Kobe · Wakayama · Koriyama · Tottori/Kurayoshi · Tsuyama, without Kyoto",
  "คนที่อยากเก็บจุด Top 100 ให้ได้มากที่สุด และนั่งรถนานได้ 3 วัน", "For collecting as many Top 100 spots as possible, with three long train days",
  J(("arr", None), ("iwakuni", "S"), ("onomichi", "S"), ("kobe4", "S"), ("wakayama", "S"), ("kasagi", "S"), ("tottori", "S"), ("tsuyama", "S"), ("dep_castle", None))),
 ("osaka-sk9-alt-kansai", "B", "ซากุระ 9 วัน แบบ B · คันไซสมดุล ไม่ใช้พาส", "Sakura 9 days, option B · balanced Kansai, no pass",
  "วากายามะ · โอซาก้า · Expo '70 · เกียวโต 3 วัน · นารา ไปเช้าเย็นกลับจากนัมบะทุกวัน", "Wakayama · Osaka · Expo '70 · three days in Kyoto · Nara, all day trips from Namba",
  "คนที่อยากเที่ยวสบาย ไม่นั่งรถไกล และไม่ผูกกับพาส", "For an easier trip without long rides or a pass",
  J(("arr", None), ("wakayama", None), ("kema_castle", None), ("expo_shuku", None), ("kiyomizu_walk", None), ("nara_kin", None), ("daigo_fushimi", None), ("nijo_hirano", None), ("dep_namba", None))),
 ("osaka-sk9-alt-kyoto", "C", "ซากุระ 9 วัน แบบ C · เกียวโตช้า ๆ เน้นถ่ายรูป ไม่ใช้พาส", "Sakura 9 days, option C · slow Kyoto for photos, no pass",
  "เกียวโต 4 วัน · นารา · โอซาก้า · Expo '70 วันละ 1–2 ย่าน", "Four days in Kyoto · Nara · Osaka · Expo '70, one or two areas a day",
  "คนที่อยากอยู่เกียวโตนาน ๆ ถ่ายรูปไม่รีบ", "For staying long in Kyoto and taking photos without a rush",
  J(("arr", None), ("kema_castle", None), ("nara_kin", None), ("kiyomizu_walk", None), ("daikakuji", None), ("kyoto_mid", None), ("daigo_fushimi", None), ("expo_shuku", None), ("dep_namba", None))),
 ("osaka-sk9-alt-multi", "D", "ซากุระ 9 วัน แบบ D · Kansai-Hiroshima Pass + เกียวโต 2 วัน", "Sakura 9 days, option D · Kansai-Hiroshima Pass and two days in Kyoto",
  "ฮิโรชิมา/มิยาจิมะ · โอโนมิจิ · โกเบ · วากายามะ · โคริยามะ ใน 5 วันของพาส แล้วต่อเกียวโต 2 วัน", "Hiroshima/Miyajima · Onomichi · Kobe · Wakayama · Koriyama on the 5-day pass, then two days in Kyoto",
  "คนที่อยากไปฮิโรชิมาและเกียวโตครบ โดยไม่ต้องซื้อพาส 7 วัน", "For seeing both Hiroshima and Kyoto without buying a 7-day pass",
  J(("arr", None), ("miyajima", "K"), ("onomichi", "K"), ("kobe4", "K"), ("wakayama", "K"), ("kasagi", "K"), ("keihan_day", None), ("subway_day", "B"), ("dep_castle", None))),
 ("osaka-sk9-alt-mini", "E", "ซากุระ 9 วัน แบบ E · Kansai Mini Pass + จ่ายรายเที่ยว", "Sakura 9 days, option E · Kansai Mini Pass and single tickets",
  "นารา · โกเบ · โอซาก้า ใน 3 วันของพาส แล้วเกียวโต 2 วัน วากายามะ และ Expo '70", "Nara · Kobe · Osaka on the 3-day pass, then two days in Kyoto, Wakayama and Expo '70",
  "คนที่อยู่แค่คันไซและอยากให้ค่ารถต่ำ", "For staying in Kansai with low transport costs",
  J(("arr", None), ("nara_jr", "M"), ("kobe3", "M"), ("kema_castle", "M"), ("keihan_day", None), ("subway_day", "B"), ("wakayama", None), ("expo_half", None), ("dep_namba", None))),
 ("osaka-sk9-alt-setouchi", "F", "ซากุระ 9 วัน แบบ F · Setouchi Pass ข้ามไปชิโกกุ", "Sakura 9 days, option F · Setouchi Pass, over to Shikoku",
  "ฮิโรชิมา/มิยาจิมะ · โอโนมิจิ · ซึยามะ · ชิโกกุ (คันนอนจิ) · วากายามะ · โกเบ · โคริยามะ", "Hiroshima/Miyajima · Onomichi · Tsuyama · Shikoku (Kannonji) · Wakayama · Kobe · Koriyama",
  "คนที่อยากเห็นซากุระริมทะเลเซโตะที่ชิโกกุ และนั่งรถไกลได้หลายวัน", "For cherries by the Seto Inland Sea on Shikoku, with several long train days",
  J(("arr", None), ("miyajima", "T"), ("onomichi", "T"), ("tsuyama", "T"), ("kannonji", "T"), ("wakayama", None), ("kobe4", "T"), ("kasagi", "T"), ("dep_castle", None))),
 ("osaka-sk9-alt-wide", "G", "ซากุระ 9 วัน แบบ G · Kansai WIDE Pass ถึงโอคายามะ", "Sakura 9 days, option G · Kansai WIDE Pass as far as Okayama",
  "เกียวโต 2 วัน · ซึยามะ/โอคายามะ · โกเบ · วากายามะ · โคริยามะ · โอโนมิจิ", "Two days in Kyoto · Tsuyama/Okayama · Kobe · Wakayama · Koriyama · Onomichi",
  "คนที่อยากใช้พาส JR ราคาถูกที่สุดที่ยังไปได้ไกลถึงโอคายามะ", "For the cheapest JR pass that still reaches Okayama",
  J(("arr", None), ("keihan_day", None), ("tsuyama", "W"), ("kobe4", "W"), ("wakayama", "W"), ("kasagi", "W"), ("onomichi_w", "W"), ("subway_day", "B"), ("dep_castle", None))),
 ("osaka-sk9-alt-relax", "H", "ซากุระ 9 วัน แบบ H · ครึ่งวันเช้า พักบ่าย ไม่ใช้พาส", "Sakura 9 days, option H · mornings out, afternoons off, no pass",
  "เที่ยวครึ่งวันเช้าทุกวัน มีวันพักเต็มวัน 1 วัน", "Mornings only, with one full rest day",
  "คนที่ไม่อยากเดินหนัก เที่ยวกับผู้สูงอายุหรือเด็ก และอยากมีวันสำรองกันฝน", "For an easy pace with older travellers or children, and a spare day for rain",
  J(("arr", None), ("kema_half", None), ("nara_half", None), ("castle_half", None), ("tetsu_half", None), ("rest", None), ("daigo_half", None), ("gyoen_half", None), ("dep_namba", None))),
]

WD_TH, WD_EN = ["จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์", "อาทิตย์"], ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
MON = {3: ("มี.ค.", "Mar"), 4: ("เม.ย.", "Apr")}
dm = lambda d: (f"{d.day} {MON[d.month][0]}", f"{d.day} {MON[d.month][1]}")


def paid(leg, pk):
    return leg[3].get(pk, 0) if pk and pk in leg[2] else leg[1]


def day_cost(key, pk):
    return sum(paid(x, pk) for x in D[key]["legs"])


def transport(days):
    """passes used in these days + everything they do not cover; also the price with no pass at all"""
    pk = []
    for _, k in days:
        if k and k not in pk:
            pk.append(k)
    return dict(passes=pk, pass_yen=sum(PASS[k]["adult"] for k in pk), rest=sum(day_cost(d, k) for d, k in days), nopass=sum(day_cost(d, None) for d, _ in days))


def compare(days):
    """the same shape as PlanEngine.passTable in the app: every pass at its best start day against single tickets, and the cheapest set of passes that do not overlap"""
    keys = [d for d, _ in days]; base = [day_cost(k, None) for k in keys]; none, N = sum(base), len(keys); rows, wins = [], []
    for pk, P in PASS.items():
        top = None
        for s in range(N):
            e = min(N, s + P["len"]); save = [base[i] - day_cost(keys[i], pk) for i in range(s, e)]
            if not save[0]:
                continue
            w = {"id": P["xp"], "name": P["name"], "L": P["len"], "price": P["adult"], "s": s, "e": e, "days": [s + 1 + j for j, v in enumerate(save) if v], "val": sum(save), "gain": sum(save) - P["adult"], "total": none - sum(save) + P["adult"], "sure": True}
            top = w if not top or w["gain"] > top["gain"] else top
            if w["gain"] > 0:
                wins.append(w)
        if top:
            rows.append(top)
    best = [(0, [])]
    for i in range(1, N + 1):
        b = best[-1]
        for w in wins:
            if w["e"] == i and best[w["s"]][0] + w["gain"] > b[0] + 1:
                b = (best[w["s"]][0] + w["gain"], best[w["s"]][1] + [w])
        best.append(b)
    own = [{"id": PASS[k]["xp"], "name": PASS[k]["name"], "price": PASS[k]["adult"], "start": 1 + min(i for i, (_, q) in enumerate(days) if q == k), "end": 1 + max(i for i, (_, q) in enumerate(days) if q == k)} for k in transport(days)["passes"]]
    tp = transport(days)
    return {"base": none, "rows": sorted(rows, key=lambda w: w["total"]), "best": best[-1][1], "gain": best[-1][0], "total": none - best[-1][0], "own": {"list": own, "total": tp["pass_yen"] + tp["rest"]}}


def bloom(st, d):
    if not st:
        return tr("วันเดินทาง ยังไม่ได้ชมซากุระ", "Travel day, no cherry viewing yet")
    s = ST[st]; md = lambda x: datetime.date(YEAR, int(x[:2]), int(x[3:])); n = md(s["full"]["n"]); r10 = md(s["full"]["r10"]) if s["full"].get("r10") else None; diff = (d - n).days
    a = f"🌸 สถานี JMA {s['en']}: บานเต็มที่เฉลี่ย {n.day}/{n.month}" + (f" (10 ปีหลัง {r10.day}/{r10.month})" if r10 else "") + " · " + (f"วันนี้ก่อนค่าเฉลี่ย {-diff} วัน" if diff < 0 else "วันนี้ตรงค่าเฉลี่ย" if diff == 0 else f"วันนี้หลังค่าเฉลี่ย {diff} วัน") + " (สถิติ ไม่ใช่พยากรณ์)"
    b = f"🌸 JMA station {s['en']}: average full bloom {dm(n)[1]}" + (f" (last 10 years {dm(r10)[1]})" if r10 else "") + " · " + (f"this day is {-diff} days before the average" if diff < 0 else "this day is on the average" if diff == 0 else f"this day is {diff} days after the average") + " (statistics, not a forecast)"
    return tr(a, b)


def build_day(pid, i, key, pk, idx, npk, photos):
    t = D[key]; d = D1 + datetime.timedelta(days=i); stops, tops = [], []
    for tm, sk in t["stops"]:
        th, en, ja, ll, wt, we, tt, te, ct, ce, adm, src = STOP[sk]
        sp = SPOTS.get(ja) if ja else None; c = ll or (sp and sp["ll"]); top = bool(sp and sp.get("top100")); name = tr(f"{th} ({en})", en)
        stops.append({"time": tm, "name": name, "star": top, "hi": tr(wt + (" · ติด Top 100 日本さくら名所100選" if top else ""), we + (" · In Japan's Top 100 cherry spots (日本さくら名所100選)" if top else "")), "tip": tr(tt, te), "dur": "", "cost": tr(ct, ce) if ct else "", "book": "",
                      "gps": f"{c[0]:.5f}, {c[1]:.5f}", "gpsSrc": "wiki" if sp and not ll else "manual", "map": f"https://www.google.com/maps/search/?api=1&query={c[0]:.5f},{c[1]:.5f}"})
        ph = PH.get(ja) if ja else None
        if ph:
            photos[name] = {"f": ph["f"], "a": ph["a"], "l": ph["l"], "p": ph["p"], "_sk9": 1}
        if top:
            tops.append((tr(th, en), en))
    own = [x for x in t["legs"] if paid(x, pk)]; inn = [x[0] for x in t["legs"] if pk and pk in x[2]]; cost = day_cost(key, pk)
    lt = " · ".join(f"{x[0]} {yen(paid(x, pk))}" + ("*" if pk and pk in x[2] else "") for x in own); star = any(pk and pk in x[2] and paid(x, pk) for x in own)
    if t["legs"]:
        tth = f"เดินทางรวมราว {t['hrs']:g} ชม. · จ่ายค่ารถวันนี้ {yen(cost)}/คน" + (f": {lt}" if own else "") + (f" · ใช้พาส: {' · '.join(inn)}" if inn else "") + (" · * เฉพาะช่วงที่พาสไม่ครอบ" if star else "")
        ten = f"About {t['hrs']:g} h of travel · fares to pay today {yen(cost)} per person" + (f": {lt}" if own else "") + (f" · on the pass: {' · '.join(inn)}" if inn else "") + (" · * only the part the pass does not cover" if star else "")
    else:
        tth, ten = "ไม่ต้องเดินทาง", "No travel needed"
    if pk:
        n = PASS[pk]["name"]; put, pue = (f"{n} วันที่ {idx}/{npk}", f"{n} day {idx} of {npk}") if npk > 1 else (n, n)
    else:
        put, pue = "ไม่ใช้พาส จ่ายรายเที่ยวด้วย ICOCA", "No pass: pay per ride with ICOCA"
    title = tr(f"{WD_TH[d.weekday()]} {d.day}/{d.month} · {t['th']}", f"{WD_EN[d.weekday()]} {dm(d)[1]} · {t['en']}")
    o = {"n": i + 1, "optional": False, "mod": ("sk9" if pid == MAIN else pid) + f"-d{i + 1}", "title": title, "area": tr(" · ".join(STOP[s][0] for _, s in t["stops"][:3]), " · ".join(STOP[s][1] for _, s in t["stops"][:3])),
         "transit": tr(tth, ten), "passUsed": tr(put, pue) if put != pue else put, "_pk": "other" if pk else "none", "must": tr("จุด Top 100 วันนี้: " + " · ".join(a for a, _ in tops), "Top 100 spots today: " + " · ".join(b for _, b in tops)) if tops else tr("วันเบา ๆ ไม่มีจุด Top 100", "An easy day without Top 100 spots"),
         "planB": tr(*t["planb"]), "season": bloom(t["st"], d), "stops": stops, "eats": [], "board": tr(*t["board"]), "fareJPY": day_cost(key, None)}
    if pk:
        o["_pn"] = PASS[pk]["name"]
    for k in t["eats"]:
        a, b, wt, we, p1, p2, g, tb = EAT[k]; e = {"name": tr(a, b), "what": tr(wt, we), "price": tr(p1, p2), "gps": g}
        if tb:
            e["tb"] = tb
        o["eats"].append(e)
    return o, tops


WARN = [tr("วันบานอิงค่าเฉลี่ยของกรมอุตุนิยมวิทยาญี่ปุ่น (JMA) ปี 2027 ยังไม่มีพยากรณ์ ถ้าบานเร็วหรือช้า ให้สลับวันตามพยากรณ์", "Bloom dates are Japan Meteorological Agency averages. There is no 2027 forecast yet; swap days when it comes out"),
        tr("ค่าโดยสารค้นจาก Yahoo! 乗換案内 เมื่อ 22 ธ.ค. 2026 (สำหรับเดินทาง 20 ม.ค. 2027) เวลาเดินทางเป็นค่าประมาณ ตรวจตารางจริงก่อนวันเดินทาง", "Fares were searched on Yahoo! Transit on 22 Dec 2026 (for travel on 20 Jan 2027). Travel times are estimates; check the real timetable before you go"),
        tr("ค่าเข้าชมดูจากเว็บทางการเมื่อ 22 ธ.ค. 2026 ที่ใดยังไม่ประกาศราคาปี 2027 จะบอกไว้ที่จุดนั้น", "Entry fees are from official sites on 22 Dec 2026. Stops without a published 2027 price say so"),
        tr("วันเสาร์–อาทิตย์ (28 มี.ค. และ 3–4 เม.ย.) คนแน่นมาก ออกเช้าและจองที่นั่งชินคันเซ็นล่วงหน้า", "Weekends (28 Mar and 3–4 Apr) are very crowded: start early and reserve Shinkansen seats")]


def main():
    doc = json.loads(HUBF.read_text(encoding="utf-8")); hub, photos = doc["hub"], doc["photos"]
    for k in [k for k, v in photos.items() if isinstance(v, dict) and (v.get("_sk9") or v.get("_sk9v"))]:
        del photos[k]
    old = [i for i, p in enumerate(hub["plans"]) if p["id"].startswith("osaka-sk9-")]; at = old[0] if old else len(hub["plans"])
    hub["plans"] = [p for p in hub["plans"] if not p["id"].startswith("osaka-sk9-")]
    out, summ = [], {}
    # the main plan with the cheaper 5-day pass: Hiroshima by Shinkansen, then a JR local train and bus to Iwakuni
    mdays = PLANS[0][-1]; alt = PASS["K"]["adult"] + sum(day_cost(d, "K" if 1 <= i <= 5 else None) for i, (d, _) in enumerate(mdays) if d != "iwakuni") + 290 * 2 + 600
    for pid, letter, t1, t2, g1, g2, w1, w2, days in PLANS:
        tp = transport(days); seen, built, tops = {}, [], []
        for i, (k, pk) in enumerate(days):
            idx = 0
            if pk:
                first = next(j for j, (_, q) in enumerate(days) if q == pk); idx = i - first + 1
                assert idx <= PASS[pk]["len"], (pid, i, pk)
            o, tt = build_day(pid, i, k, pk, idx, PASS[pk]["len"] if pk else 0, photos); built.append(o); tops += [x for x in tt if x not in tops]
        hrs = sum(D[k]["hrs"] for k, _ in days); mx = max(D[k]["hrs"] for k, _ in days); total = tp["pass_yen"] + tp["rest"]; summ[pid] = dict(letter=letter, total=total, tops=len(tops), hrs=hrs, mx=mx, nopass=tp["nopass"])
        cmp = compare(days)
        if pid == MAIN:  # reaching Iwakuni by JR local train from Hiroshima makes the 5-day pass work for that day too
            k = PASS["K"]; w = {"id": k["xp"], "name": k["name"], "L": k["len"], "price": k["adult"], "s": 1, "e": 6, "days": [2, 3, 4, 5, 6], "val": tp["nopass"] - alt + k["adult"], "gain": tp["nopass"] - alt, "total": alt, "sure": True,
                                "note": tr("ต้องไปอิวาคุนิด้วย JR ท้องถิ่นจากฮิโรชิมา ใช้เวลานานกว่านั่งชินคันเซ็นถึง Shin-Iwakuni", "Needs the JR local train from Hiroshima to Iwakuni, which takes longer than the Shinkansen to Shin-Iwakuni")}
            cmp["rows"] = sorted([x for x in cmp["rows"] if x["id"] != k["xp"]] + [w], key=lambda x: x["total"])
            if alt < cmp["total"]:
                cmp.update(best=[w], gain=w["gain"], total=alt)
        passes = []
        for k in tp["passes"]:
            P = PASS[k]; j = [i for i, (_, q) in enumerate(days) if q == k]; a = D1 + datetime.timedelta(days=j[0]); b = a + datetime.timedelta(days=P["len"] - 1)
            passes.append({"name": P["name"] + (f" ({P['len']} days)" if P["len"] > 1 else ""), "days": tr(f"{dm(a)[0]}–{dm(b)[0]} ({P['len']} วันติดกัน)", f"{dm(a)[1]}–{dm(b)[1]} ({P['len']} days in a row)") if P["len"] > 1 else tr(dm(a)[0], dm(a)[1]), "adult": P["adult"], "child": P["child"],
                           "note": tr(f"ผู้ใหญ่ {yen(P['adult'])} เด็ก {yen(P['child'])} (ราคาบนเว็บทางการ 22 ธ.ค. 2026) · {P['th']}", f"Adult {yen(P['adult'])}, child {yen(P['child'])} (official site, 22 Dec 2026) · {P['en']}")})
        if passes:
            n1 = f"พาส {yen(tp['pass_yen'])} + ค่ารถนอกพาส {yen(tp['rest'])} รวมไป-กลับสนามบิน KIX แล้ว · ถ้าไม่ใช้พาสเลยราว {yen(tp['nopass'])}"; n2 = f"Passes {yen(tp['pass_yen'])} + fares outside them {yen(tp['rest'])}, KIX airport trains included · with no pass at all about {yen(tp['nopass'])}"
            if pid == MAIN:
                n1 += f" · ถูกกว่านี้ได้: ใช้ Kansai-Hiroshima Area Pass 5 วัน (28 มี.ค.–1 เม.ย.) แล้วไปอิวาคุนิด้วย JR ท้องถิ่นจากฮิโรชิมา ค่าเดินทางรวมเหลือราว {yen(alt)}"; n2 += f" · Cheaper: the 5-day Kansai-Hiroshima Area Pass (28 Mar–1 Apr), reaching Iwakuni by JR local train from Hiroshima, brings the total to about {yen(alt)}"
        else:
            n1, n2 = f"จ่ายรายเที่ยวด้วย ICOCA รวมไป-กลับสนามบิน KIX แล้ว ไม่มีพาสที่ถูกกว่าสำหรับแพลนนี้", "Pay per ride with ICOCA, KIX airport trains included. No pass is cheaper for this plan"
        out.append({"id": pid, "mode": "osaka", "hub": "osaka", "xpass": [PASS[k]["xp"] for k in tp["passes"]], "sakura": True, "sakuraSpots": [a for a, _ in tops], "nDays": 9, "cat": ["far", "nature", "culture"], "months": ["mar", "apr"], "title": tr(t1, t2),
                    "tagline": tr(f"{g1} · Top 100 {len(tops)} จุด · นั่งรถรวม ~{hrs:g} ชม. (วันยาวสุด ~{mx:g} ชม.)", f"{g2} · {len(tops)} Top 100 spots · ~{hrs:g} h on trains in all (longest day ~{mx:g} h)"), "who": tr(w1, w2),
                    "base": [{"area": tr("Osaka (คุโรมอน/นิปปงบาชิ)", "Osaka (Kuromon/Nipponbashi)"), "nights": tr("8 คืน", "8 nights"), "why": tr("เดินถึง Nipponbashi, Namba และ JR Namba จึงขึ้นได้ทั้ง Metro, Kintetsu, Nankai และ JR โดทงโบริกับชินไซบาชิเดินไปได้", "Nipponbashi, Namba and JR Namba are all within walking distance, so you can use the Metro, Kintetsu, Nankai and JR. Dotonbori and Shinsaibashi are on foot"),
                              "hotelTip": tr("ถามที่พักเรื่องลิฟต์และการฝากกระเป๋าวันกลับ เวลาเดินไปสถานีเป็นค่าประมาณ", "Ask your hotel about a lift and luggage storage on the last day. Walking times to stations are estimates")}],
                    "passes": passes, "cmp": cmp, "transportBudget": {"adultJPY": total, "note": tr(n1, n2)},
                    "bestSeason": tr("27 มี.ค.–4 เม.ย.: ค่าเฉลี่ย JMA ของโอซาก้า เกียวโต และฮิโรชิมาบานเต็มที่ช่วงปลายมีนาคมถึงต้นเมษายน", "27 Mar–4 Apr: JMA averages put full bloom in Osaka, Kyoto and Hiroshima between late March and early April"), "warnings": WARN,
                    "sources": [{"t": "日本さくら名所100選 — ja.wikipedia", "u": "https://ja.wikipedia.org/wiki/日本さくら名所100選"}] + [{"t": PASS[k]["name"], "u": PASS[k]["url"]} for k in tp["passes"]] + [{"t": u, "u": STOP[s][11]} for u, s in dict((STOP[s][1], s) for k, _ in days for _, s in D[k]["stops"] if STOP[s][11]).items()],
                    "themes": ["sakura", "nature", "photo"], "days": built})
    hub["plans"][at:at] = out
    q = tr("ซากุระ 9 วัน (27 มี.ค.–4 เม.ย. 2027) จากนัมบะ เลือกแผนไหน?", "9 days of sakura (27 Mar–4 Apr 2027) from Namba: which plan?")
    one = {"": ("แผนหลัก", "Main plan"), "A": ("A เก็บ Top 100 มากสุด", "A most Top 100 spots"), "B": ("B คันไซสมดุล", "B balanced Kansai"), "C": ("C เกียวโตช้า ๆ", "C slow Kyoto"), "D": ("D ฮิโรชิมา + เกียวโต", "D Hiroshima and Kyoto"), "E": ("E คันไซ Mini Pass", "E Kansai Mini Pass"), "F": ("F ข้ามไปชิโกกุ", "F over to Shikoku"), "G": ("G ถึงโอคายามะ", "G as far as Okayama"), "H": ("H ครึ่งวันสบาย ๆ", "H easy half days")}
    ks = sorted(summ.values(), key=lambda s: s["total"])
    a1 = "ค่าเดินทางต่อคนจากถูกไปแพง (รวมพาส ค่ารถนอกพาส และรถสนามบิน): " + " · ".join(f"{one[s['letter']][0]} {yen(s['total'])} (Top 100 {s['tops']} จุด)" for s in ks); a2 = "Transport per person, cheapest first (passes, other fares and airport trains): " + " · ".join(f"{one[s['letter']][1]} {yen(s['total'])} ({s['tops']} Top 100 spots)" for s in ks)
    hub["decide"] = [x for x in hub.get("decide", []) if not str(x.get("q", "")).startswith("ซากุระ 9 วัน (27 มี.ค.")] + [{"q": q, "a": tr(a1, a2)}]
    HUBF.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    acc = []; leaves(out, acc); miss = [s for s in set(acc) if s not in EN]
    assert not miss, ("no English", len(miss), miss[:5])
    en = json.loads(ENF.read_text(encoding="utf-8")); en.update({trh(k): v for k, v in EN.items()}); ENF.write_text(json.dumps(en, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    for s, p in zip(summ.values(), out):
        print(s, "| cheapest:", " + ".join(f"{w['name']} D{w['s'] + 1}-D{w['e']}" for w in p["cmp"]["best"]) or "single tickets", p["cmp"]["total"])
    print("main plan with Kansai-Hiroshima 5-day:", alt, "| English strings:", len(EN))


if __name__ == "__main__":
    main()
