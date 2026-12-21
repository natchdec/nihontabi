#!/usr/bin/env python3
"""Three alternative sakura plans for 27 Mar - 4 Apr 2027 (base Namba) to compare with osaka-sk9-top100-namba.
  osaka-sk9-alt-max     : most Top 100 spots, JR West Sanyo-San'in 7-day pass, long days
  osaka-sk9-alt-kansai  : balanced Kansai only, no pass (IC card / private lines)
  osaka-sk9-alt-kyoto   : Kyoto-centred, slow, half-day pace, no pass
Runs build_sakura_plan.build() first (so shared photos stay consistent), then adds the variants. Usage: python3 scripts/build_sakura_variants.py"""
import json, datetime, build_sakura_plan as B

T = B.T
NAMBA = T.NAMBA
CK = B.CK
WD = B.WD
M = lambda n, i: T.DAYS[n - 1]["stops"][i]          # stop tuple of the main plan
E = lambda n: B.EATS[n]
BACK = ("~18:00", "กลับนัมบะ", "Back to Namba", None, NAMBA, "", "")


def day(n, d, title, st, hrs, pass_, stops, eats=None):
    return dict(n=n, d=d, title=title, st=st, hrs=hrs, pass_=pass_, stops=stops, eats=eats or [])


UNV = "ผมยังไม่ได้ตรวจตารางรถ/ค่าโดยสาร/เวลาเปิด (ควรเช็คอีกครั้ง)"
KY = lambda t, th, en, ja, what, tip="": (t, th, en, ja, None, what, tip)

FOOD = {
    "nara": [("คากิโนะฮะซูชิ (柿の葉寿司) และนาราซึเกะ", "ซูชิห่อใบพลับและผักดองแบบนารา ร้านรอบสถานีและย่านสวนนารา" + CK, "~¥1,000–2,000", "34.68556, 135.84333")],
    "osaka": [("ทาโกยากิ/โอโคโนมิยากิ/คุชิคัตสึ ย่านนัมบะ", "มื้อเย็นของถิ่นโอซาก้า" + CK, "~¥1,500–3,000/คน", "34.66893, 135.50105")],
    "tsuyama": [("ฮอร์โมนอุด้ง (ホルモンうどん) ของซึยามะ", "อุด้งผัดเครื่องในเนื้อกับซอสหวานเค็ม เป็นอาหารถิ่นของซึยามะ" + CK, "~¥900–1,300", "35.0628, 134.005"),
                ("บาราซูชิโอคายามะ (ばら寿司)", "ข้าวหน้าซูชิหลากหน้าแบบโอคายามะ ร้านรอบสถานีโอคายามะ" + CK, "~¥1,200–2,000", "34.66813, 133.93514")],
    "tottori": [("ร้านอาหารทะเลซันอินรอบสถานีทตโตริ", "ทตโตริติดทะเลญี่ปุ่น มีร้านอาหารทะเลรอบสถานี ยังไม่ได้ตรวจเมนูตามฤดู" + CK, "~¥1,200–3,000", "35.49439, 134.22161")],
}

# ---------- A: most Top 100 (pass) ----------
ALT_MAX = [
    day(1, (3, 27), "ลง KIX เข้านัมบะ", None, 1.0, "ไม่ใช้พาส", T.DAYS[0]["stops"], E(1)),
    day(2, (3, 28), T.DAYS[1]["title"], "広島", 7.0, "พาสวันที่ 1", T.DAYS[1]["stops"], E(2)),
    day(3, (3, 29), T.DAYS[3]["title"], "岡山", 4.0, "พาสวันที่ 2", T.DAYS[3]["stops"], E(4)),
    day(4, (3, 30), T.DAYS[4]["title"], "和歌山", 3.5, "พาสวันที่ 3", T.DAYS[4]["stops"], E(5)),
    day(5, (3, 31), T.DAYS[5]["title"], "神戸", 4.0, "พาสวันที่ 4 (JR เฉพาะช่วง JR)", T.DAYS[5]["stops"], E(6)),
    day(6, (4, 1), T.DAYS[6]["title"], "奈良", 4.0, "พาสวันที่ 5", T.DAYS[6]["stops"], E(7)),
    day(7, (4, 2), "ทตโตริ + คุราโยชิ (วันไกลมาก)", "鳥取", 8.5, "พาสวันที่ 6 (ตรวจก่อนว่าพาสครอบ Super Inaba/Chizu Express หรือไม่)",
        [("~07:30", "ชินคันเซ็นไปโอคายามะ แล้วต่อ Limited Express ไปทตโตริ", "To Tottori via Okayama", None, (35.4900, 134.2250),
          "ชินคันเซ็นราว 45 นาที ต่อ Super Inaba ราว 2 ชม. (ประมาณ) อีกทางคือ Super Hakuto ผ่าน Chizu Express ซึ่งอาจไม่อยู่ในพาส", "จองที่นั่งล่วงหน้า และเช็กว่าพาสใช้กับเส้นทางไหนได้ " + UNV),
         ("~11:00", "สวนคิวโช (ทตโตริ)", "Hisamatsu Park, Tottori", "久松公園", None, "สวนปราสาทเก่าทตโตริ ติด Top 100 ซากุระมักบานต้นเมษายน", "ถ้าบานช้ากว่าสถิติ ย้ายวันนี้ไปวันที่ 8"),
         ("~14:00", "สวนอุตสึบุกิ (คุราโยชิ)", "Utsubuki Park, Kurayoshi", "打吹公園", None, "สวนใกล้เมืองเก่าคุราโยชิ ติด Top 100", "นั่งรถไฟจากทตโตริราว 40 นาที (ประมาณ)"),
         ("~18:30", "กลับนัมบะ", "Back to Namba", None, NAMBA, "ขากลับยาว ราว 3 ชม. (ประมาณ)", "")], FOOD["tottori"]),
    day(8, (4, 3), "ซึยามะ + โคราคุเอ็น", "岡山", 6.0, "พาสวันที่ 7",
        [("~08:30", "ชินคันเซ็นไปโอคายามะ แล้วต่อสายซึยามะ", "To Tsuyama via Okayama", None, (35.0690, 134.0040), "ชินคันเซ็นราว 45 นาที ต่อสาย Tsuyama ราว 1.5 ชม. (ประมาณ)", UNV),
         ("~11:00", "สวนคากุซัง (ปราสาทสึยามะ)", "Kakuzan Park, Tsuyama", "鶴山公園", None, "ซากุระกว่า 1,000 ต้นรอบซากปราสาท ติด Top 100 มักบานช้ากว่าชายฝั่ง", ""),
         ("~14:30", "สวนโคราคุเอ็น (โอคายามะ)", "Korakuen, Okayama", "岡山後楽園", None, "หนึ่งในสามสวนที่ขึ้นชื่อของญี่ปุ่น มีซากุระและสนามหญ้า", "ค่าเข้าและเวลาปิดยังไม่ได้ตรวจ"),
         ("~18:00", "กลับนัมบะ", "Back to Namba", None, NAMBA, "", "")], FOOD["tsuyama"]),
    day(9, (4, 4), T.DAYS[8]["title"], "大阪", 2.0, "ไม่ใช้พาส", T.DAYS[8]["stops"], E(9)),
]

# ---------- B: balanced Kansai, no pass ----------
ALT_KANSAI = [
    day(1, (3, 27), "ลง KIX เข้านัมบะ", None, 1.0, "ไม่ใช้พาส", T.DAYS[0]["stops"], E(1)),
    day(2, (3, 28), "วากายามะ: คิมิอิเดระ + เนโกโรจิ", "和歌山", 3.5, "ไม่ใช้พาส (ซื้อตั๋ว/ICOCA)", T.DAYS[4]["stops"], E(5)),
    day(3, (3, 29), "โอซาก้า: สวนเคมะซากุระโนะมิยะ + ปราสาทโอซาก้า", "大阪", 2.5, "ไม่ใช้พาส",
        [("~09:30", "สวนเคมะซากุระโนะมิยะ (ริมแม่น้ำโอกาวะ)", "Kema Sakuranomiya Park", "毛馬桜之宮公園", None, "ซากุระเรียงยาวริมแม่น้ำ เดินสบาย ไม่ติด Top 100 แต่ขึ้นชื่อมากในโอซาก้า", "ช่วงบานเต็มคนเยอะ ไปเช้า"),
         M(9, 0), ("~15:00", "พักที่นัมบะ / ช้อปปิ้ง", "Rest in Namba", None, NAMBA, "ครึ่งวันบ่ายเก็บแรง", "")], E(9)),
    day(4, (3, 30), "Expo '70 + ชุคุกาวะ", "神戸", 4.0, "ไม่ใช้พาส",
        [M(6, 0), M(6, 1), ("~17:30", "กลับนัมบะ", "Back to Namba", None, NAMBA, "", "")], E(6)[:1]),
    day(5, (3, 31), "เกียวโตตะวันออก: คิโยมิซึ + เคอาเกะ + ถนนนักปรัชญา", "京都", 3.5, "ไม่ใช้พาส",
        [KY("~09:00", "วัดคิโยมิซึเดระ", "Kiyomizu-dera", "清水寺", "วัดมรดกโลกบนเนินเขา ซากุระรอบเวทีไม้", "ไปเช้าก่อนคนแน่น"),
         KY("~12:00", "รางเคอาเกะ อินไคลน์", "Keage Incline", "蹴上インクライン", "รางรถไฟเก่าที่มีซากุระสองข้าง จุดถ่ายรูปยอดนิยม", ""),
         M(3, 1), BACK], E(3)),
    day(6, (4, 1), "นารา: สวนนารา + โคริยามะ", "奈良", 3.5, "ไม่ใช้พาส (Kintetsu/ICOCA)",
        [KY("~09:00", "สวนนารา", "Nara Park", "奈良公園", "ซากุระท่ามกลางกวางในสวน ติด Top 100", "กวางกัดกระดาษ/ถุงได้ ให้ระวังของในมือ"),
         M(7, 0), ("~17:00", "กลับนัมบะ", "Back to Namba", None, NAMBA, "Kintetsu ไปนัมบะ", "")], B.EATS[7][:1] + FOOD["nara"]),
    day(7, (4, 2), "ไดโกจิ + ฟุชิมิ", "京都", 4.0, "ไม่ใช้พาส",
        [M(3, 0), M(8, 0), ("~17:30", "กลับนัมบะ", "Back to Namba", None, NAMBA, "Keihan ไปโอซาก้า แล้วต่อ Midosuji", "")], E(8)[:1]),
    day(8, (4, 3), "เกียวโตกลางเมือง: นิโจ + เกียวโตเกียวเอ็น + ฮิราโนะ", "京都", 3.0, "ไม่ใช้พาส",
        [M(8, 1), M(8, 2),
         KY("~15:00", "ศาลเจ้าฮิราโนะ", "Hirano Shrine", "平野神社", "ศาลเจ้าซากุระหลายสายพันธุ์ ทยอยบานนาน", ""), M(8, 3)], E(8)[1:]),
    day(9, (4, 4), "นัมบะ → สนามบิน", "大阪", 1.5, "ไม่ใช้พาส",
        [("~10:00", "เดินเล่นนัมบะ/กินมื้อสุดท้าย", "Last Namba walk", None, NAMBA, "ถ้าอยากเพิ่มซากุระเช้าตรงนี้ ให้เลือกที่ยังไม่ได้ไป", ""),
         M(9, 2), M(9, 3)], E(9)[1:]),
]

# ---------- C: Kyoto-centred, slow ----------
ALT_KYOTO = [
    day(1, (3, 27), "ลง KIX เข้านัมบะ", None, 1.0, "ไม่ใช้พาส", T.DAYS[0]["stops"], E(1)),
    day(2, (3, 28), "โอซาก้าเบา ๆ: สวนเคมะ + ปราสาทโอซาก้า", "大阪", 2.0, "ไม่ใช้พาส",
        [("~09:30", "สวนเคมะซากุระโนะมิยะ (ริมแม่น้ำโอกาวะ)", "Kema Sakuranomiya Park", "毛馬桜之宮公園", None, "ซากุระเรียงยาวริมแม่น้ำ", "ไปเช้า"), M(9, 0)], E(9)),
    day(3, (3, 29), "นารา: สวนนารา + โคริยามะ", "奈良", 3.5, "ไม่ใช้พาส",
        [KY("~09:00", "สวนนารา", "Nara Park", "奈良公園", "ซากุระท่ามกลางกวางในสวน ติด Top 100", ""), M(7, 0), BACK], FOOD["nara"]),
    day(4, (3, 30), "เกียวโตตะวันออก 1: คิโยมิซึ + เคอาเกะ + ถนนนักปรัชญา", "京都", 3.0, "ไม่ใช้พาส",
        [KY("~09:00", "วัดคิโยมิซึเดระ", "Kiyomizu-dera", "清水寺", "วัดมรดกโลกบนเนินเขา", "ไปเช้า"),
         KY("~12:00", "รางเคอาเกะ อินไคลน์", "Keage Incline", "蹴上インクライン", "รางรถไฟเก่าที่มีซากุระสองข้าง", ""), M(3, 1), BACK], E(3)),
    day(5, (3, 31), "เกียวโตตะวันตก: ไดคากุจิ + ฮิราโนะ", "京都", 3.0, "ไม่ใช้พาส",
        [KY("~09:30", "วัดไดคากุจิ (สระโอซาวะ)", "Daikaku-ji", "大覚寺", "สระน้ำเก่าแก่ซากุระสะท้อนเงา ติดกับย่านอาราชิยามะ (คุณเคยไปอาราชิยามะแล้ว จึงไม่เก็บอาราชิยามะซ้ำ)", ""),
         KY("~13:00", "ศาลเจ้าฮิราโนะ", "Hirano Shrine", "平野神社", "ซากุระหลายสายพันธุ์ ทยอยบานนาน", ""), BACK], E(8)[1:]),
    day(6, (4, 1), "เกียวโตกลางเมือง: มารุยามะ + เกียวโตเกียวเอ็น + นิโจ", "京都", 3.0, "ไม่ใช้พาส",
        [M(3, 2), M(8, 2), M(8, 1), M(8, 3)], E(8)[1:]),
    day(7, (4, 2), "ไดโกจิ + ฟุชิมิ", "京都", 4.0, "ไม่ใช้พาส", [M(3, 0), M(8, 0), BACK], E(8)[:1]),
    day(8, (4, 3), "วันสำรอง/ตามพยากรณ์: Expo '70 + ชุคุกาวะ", "神戸", 4.0, "ไม่ใช้พาส",
        [M(6, 0), M(6, 1), BACK], E(6)[:1]),
    day(9, (4, 4), T.DAYS[8]["title"], "大阪", 2.0, "ไม่ใช้พาส", T.DAYS[8]["stops"][1:], E(9)[1:]),
]

# ---------- D / E: several passes mixed ----------
PKH = "Keihan 1 วัน (¥1,650)"; PKB = "Kyoto Subway & Bus 1 วัน (¥1,100)"
HIRO = [KY("~08:00", "ชินโอซาก้า → ฮิโรชิมา (ชินคันเซ็น)", "Shin-Osaka to Hiroshima", None, "ราว 1.5–2 ชม. (ประมาณ) ตรวจว่าขบวนไหนใช้พาสได้ (Nozomi/Mizuho อาจไม่ครอบ)", UNV)] 
HIRO[0] = ("~08:00", "ชินโอซาก้า → ฮิโรชิมา (ชินคันเซ็น)", "Shin-Osaka to Hiroshima", None, (34.3976, 132.4753), "ราว 1.5–2 ชม. (ประมาณ)", "ตรวจว่าขบวนไหนใช้พาสได้ (Nozomi/Mizuho อาจไม่ครอบ) " + UNV)
HIRO += [("~10:30",) + M(2, 2)[1:], ("~12:30",) + M(2, 3)[1:],
         ("~14:30", "เกาะมิยาจิมะ", "Miyajima", "厳島", None, "นั่งเรือ JR ข้ามไปเกาะ เดินชมซากุระรอบศาลเจ้าอิสึกูชิมะ (ไม่ติด Top 100)", "ตรวจว่าเรือ JR ครอบด้วยพาสนี้ และเวลาเรือรอบสุดท้าย " + UNV),
         ("~19:00", "ชินคันเซ็นกลับชินโอซาก้า", "Back to Shin-Osaka", None, (34.7335, 135.5003), "ราว 1.5 ชม. (ประมาณ)", "")]
KYO_E = [KY("~09:00", "เรือจิกโกคุบุเนะ ฟุชิมิ", "Fushimi Jikkokubune", None, "ล่องคลองซากุระย่านโรงสาเกฟุชิมิ", "ตรวจกำหนดเรือและการจอง " + UNV),
         KY("~11:30", "วัดคิโยมิซึเดระ", "Kiyomizu-dera", "清水寺", "วัดมรดกโลกบนเนินเขา ซากุระรอบเวที", "นั่ง Keihan ไปสถานี Kiyomizu-Gojo แล้วเดินขึ้น"),
         M(3, 2), BACK]
KYO_B = [M(3, 0), KY("~12:30", "รางเคอาเกะ อินไคลน์", "Keage Incline", "蹴上インクライン", "รางรถไฟเก่าที่มีซากุระสองข้าง", "ลงสถานี Keage (รถไฟใต้ดิน Tozai) เดินใกล้"),
         M(8, 1), M(8, 2), BACK]
KYO_B[1] = ("~12:30", "รางเคอาเกะ อินไคลน์", "Keage Incline", "蹴上インクライン", None, "รางรถไฟเก่าที่มีซากุระสองข้าง", "ลงสถานี Keage (รถไฟใต้ดิน Tozai) เดินใกล้")
ALT_MULTI = [
    day(1, (3, 27), "ลง KIX เข้านัมบะ", None, 1.0, "ไม่ใช้พาส", T.DAYS[0]["stops"], E(1)),
    day(2, (3, 28), "ฮิโรชิมา + มิยาจิมะ", "広島", 7.0, "Kansai-Hiroshima Area Pass วันที่ 1", HIRO, E(2)[1:]),
    day(3, (3, 29), T.DAYS[3]["title"], "岡山", 4.0, "Kansai-Hiroshima Area Pass วันที่ 2", T.DAYS[3]["stops"], E(4)),
    day(4, (3, 30), T.DAYS[4]["title"], "和歌山", 3.5, "Kansai-Hiroshima Area Pass วันที่ 3 (ตรวจว่าวากายามะอยู่ในพื้นที่พาส)", T.DAYS[4]["stops"], E(5)),
    day(5, (3, 31), T.DAYS[5]["title"], "神戸", 4.0, "Kansai-Hiroshima Area Pass วันที่ 4 (JR เฉพาะช่วง JR)", T.DAYS[5]["stops"], E(6)),
    day(6, (4, 1), T.DAYS[6]["title"], "奈良", 4.0, "Kansai-Hiroshima Area Pass วันที่ 5 (วันสุดท้ายของพาส)", T.DAYS[6]["stops"], E(7)),
    day(7, (4, 2), "เกียวโตตะวันออกด้วย Keihan: ฟุชิมิ + คิโยมิซึ + มารุยามะ", "京都", 3.5, "Keihan Kyoto-Osaka 1 วัน", KYO_E, E(8)[:1] + E(3)[1:]),
    day(8, (4, 3), "เกียวโตด้วยรถไฟใต้ดิน/บัส: ไดโกจิ + เคอาเกะ + นิโจ + เกียวโตเกียวเอ็น", "京都", 3.5, "Kyoto Subway & Bus 1 วัน", KYO_B, E(3)[:1]),
    day(9, (4, 4), T.DAYS[8]["title"], "大阪", 2.0, "ไม่ใช้พาส", T.DAYS[8]["stops"], E(9)),
]
ALT_MINI = [
    day(1, (3, 27), "ลง KIX เข้านัมบะ", None, 1.0, "ไม่ใช้พาส", T.DAYS[0]["stops"], E(1)),
    day(2, (3, 28), "นารา: สวนนารา + โคริยามะ (JR)", "奈良", 3.5, "Kansai Mini Pass วันที่ 1 (ตรวจว่า Nara/Koriyama อยู่ในพื้นที่พาส)",
        [KY("~09:00", "สวนนารา", "Nara Park", "奈良公園", "ซากุระท่ามกลางกวางในสวน ติด Top 100", "กวางกัดกระดาษ/ถุงได้"), M(7, 0), BACK], B.EATS[7][:1] + FOOD["nara"]),
    day(3, (3, 29), "โกเบ: ชุคุกาวะ + อากาชิ + สเต็ก (JR)", "神戸", 4.0, "Kansai Mini Pass วันที่ 2 (ตรวจว่าอากาชิอยู่ในพื้นที่พาส)", [M(6, 1), M(6, 2), M(6, 3)], E(6)[1:]),
    day(4, (3, 30), "โอซาก้า: สวนเคมะ + ปราสาทโอซาก้า (JR Loop)", "大阪", 2.5, "Kansai Mini Pass วันที่ 3",
        [("~09:30", "สวนเคมะซากุระโนะมิยะ (ริมแม่น้ำโอกาวะ)", "Kema Sakuranomiya Park", "毛馬桜之宮公園", None, "ซากุระเรียงยาวริมแม่น้ำ", "ไปเช้า"), M(9, 0)], E(9)),
    day(5, (3, 31), "เกียวโตตะวันออกด้วย Keihan: ฟุชิมิ + คิโยมิซึ + มารุยามะ", "京都", 3.5, "Keihan Kyoto-Osaka 1 วัน", KYO_E, E(8)[:1] + E(3)[1:]),
    day(6, (4, 1), "เกียวโตด้วยรถไฟใต้ดิน/บัส: ไดโกจิ + เคอาเกะ + นิโจ + เกียวโตเกียวเอ็น", "京都", 3.5, "Kyoto Subway & Bus 1 วัน", KYO_B, E(3)[:1]),
    day(7, (4, 2), T.DAYS[4]["title"], "和歌山", 3.5, "ไม่ใช้พาส (จ่ายตั๋ว JR/Nankai รายครั้ง)", T.DAYS[4]["stops"], E(5)),
    day(8, (4, 3), "Expo '70 ครึ่งวัน + พักนัมบะ", "大阪", 2.5, "ไม่ใช้พาส", [M(6, 0), ("~15:00", "พักที่นัมบะ / ช้อปปิ้ง", "Rest in Namba", None, NAMBA, "ครึ่งบ่ายเก็บแรง", "")], E(6)[:1]),
    day(9, (4, 4), T.DAYS[8]["title"], "大阪", 2.0, "ไม่ใช้พาส", T.DAYS[8]["stops"][1:], E(9)[1:]),
]
PKS = lambda n, c: {"name": n, "days": "", "adult": c, "child": None, "note": ""}
P_KH = {"name": "Keihan Kyoto-Osaka Sightseeing Pass 1 วัน", "days": "1 วัน (ใช้วันเกียวโตตะวันออก)", "adult": 1650, "child": 0, "note": "ราคา ¥1,650 ตามหน้า Keihan (ไม่ระบุวันที่ปรับราคา) ผมยังไม่ได้ตรวจว่าครอบสถานีที่ใช้ในแผนครบ"}
P_KB = {"name": "Kyoto City Subway & Bus 1-Day Pass", "days": "1 วัน (ใช้วันเกียวโตกลางเมือง)", "adult": 1100, "child": 550, "note": "ราคา ¥1,100 / ¥550 ตามหน้าทางการ ผมยังไม่ได้ตรวจว่าครอบเส้นทางในแผนครบ"}

COMMON_WARN = [
    "ตารางรถ ค่าโดยสาร เวลาเปิดปิด และราคาพาสเป็นค่าประมาณจากความรู้ทั่วไป ผมยังไม่ได้ตรวจกับแหล่งทางการ",
    "วันบานอิงสถิติ JMA ไม่ใช่พยากรณ์ปี 2027 (ยังไม่ออก) ถ้าบานเร็ว/ช้าให้สลับวันตามพยากรณ์",
    "ทดสอบหน้านี้ใน headless Chrome เท่านั้น ไม่ได้ทดสอบบน iPhone",
]
SRC = [{"t": "日本さくら名所100選 — ja.wikipedia", "u": "https://ja.wikipedia.org/wiki/日本さくら名所100選"}]
PASS = [{"name": "JR West Sanyo-San'in Area Pass 7 วัน", "days": "28 มี.ค.–3 เม.ย.", "adult": 23000, "child": 11500,
         "note": "ราคา ¥23,000 ตามหน้า JR West 'ณ สิงหาคม 2024' ปี 2027 ยังไม่ได้ตรวจ ไม่รวมชินคันเซ็น Tokaido/Kyushu และรถไฟเอกชน · ผมยังไม่ได้ตรวจว่าพาสครอบ Super Inaba/Chizu Express หรือไม่"}]

PLANS = [
    dict(id="osaka-sk9-alt-multi", days=ALT_MULTI, xpass=["kansai_hiroshima_area_pass", "keihan_kyoto_osaka_sightseeing_pass", "kyoto_subway_bus_1day"],
         passes=[{"name": "Kansai-Hiroshima Area Pass 5 วัน", "days": "28 มี.ค.–1 เม.ย. (5 วันติด)", "adult": 17000, "child": 8500,
                  "note": "ราคา ¥17,000 / ¥8,500 ตามหน้า JR West 'ณ สิงหาคม 2024' ปี 2027 ยังไม่ได้ตรวจ · ชินคันเซ็นครอบถึงฮิโรชิมา ไม่รวม Tokaido Shinkansen/Kyushu/บัสทางด่วน · ผมยังไม่ได้ตรวจรายชื่อสถานีที่ครอบ (เช่น วากายามะ, โอโนมิจิ, อากาชิ) และขบวนที่ใช้ได้"}, P_KH, P_KB],
         adult=19750,
         title="ซากุระ ทางเลือก D · หลายพาส: Kansai-Hiroshima 5 วัน + Keihan + Kyoto Bus/Subway",
         tagline="ใช้ JR พาส 5 วันสำหรับฮิโรชิมา/โอโนมิจิ/วากายามะ/โกเบ/นารา แล้วใช้พาสวันเดียวของ Keihan และเกียวโตสำหรับ 2 วันเกียวโต",
         who="คนที่อยากไปฮิโรชิมา แต่ไม่ต้องจ่ายพาส JR 7 วัน และใช้พาสท้องถิ่นแทนในเกียวโต",
         note="ค่าเดินทางนับเฉพาะราคาพาส 3 ใบ (¥17,000 + ¥1,650 + ¥1,100 = ¥19,750) ยังไม่รวม Nankai ไปสนามบิน, Expo '70 และรถนอกพาส ผมยังไม่ได้คำนวณ"),
    dict(id="osaka-sk9-alt-mini", days=ALT_MINI, xpass=["kansai_mini_pass", "keihan_kyoto_osaka_sightseeing_pass", "kyoto_subway_bus_1day"],
         passes=[{"name": "Kansai Mini Pass 3 วัน", "days": "28–30 มี.ค. (3 วันติด)", "adult": 3000, "child": 1500,
                  "note": "ราคา ¥3,000 / ¥1,500 ตามหน้า JR West (ตรวจ 2026-10-29) ไม่รวม Haruka และชินคันเซ็น · ผมยังไม่ได้ตรวจพื้นที่ที่ครอบ (นารา โคริยามะ อากาชิ)"}, P_KH, P_KB],
         adult=5750,
         title="ซากุระ ทางเลือก E · พาสเล็กหลายใบ: Kansai Mini 3 วัน + Keihan + Kyoto Bus/Subway",
         tagline="ไม่ไปไกลกว่าคันไซ ใช้พาสถูก ๆ สลับตามโซน แล้วจ่ายรถรายครั้งในวันอื่น",
         who="คนที่อยากประหยัดค่าพาส และอยู่แค่โซนคันไซ",
         note="¥5,750 คือราคาพาส 3 ใบเท่านั้น (¥3,000 + ¥1,650 + ¥1,100) ค่ารถรายครั้งวันวากายามะ/Expo/ไปสนามบินยังไม่ได้คำนวณ จึงไม่ควรเอาไปเทียบตรง ๆ กับแผนอื่น"),
    dict(id="osaka-sk9-alt-max", days=ALT_MAX, xpass=["sanyo_sanin_area_pass"], passes=PASS, adult=23000,
         title="ซากุระ ทางเลือก A · เก็บ Top 100 ให้มากที่สุด (พาส JR West 7 วัน, วันยาว)",
         tagline="ฮิโรชิมา/อิวาคุนิ · โอโนมิจิ · วากายามะ · โกเบ · โคริยามะ · ทตโตริ/คุราโยชิ · ซึยามะ ตัดเกียวโตออก เปรียบเทียบกับแผนหลัก",
         who="คนที่อยากสะสมจุด Top 100 ให้ได้เยอะสุด ยอมนั่งรถนาน 2 วัน (วันที่ 7 ราว 8.5 ชม.)",
         note="ค่าเดินทางนับเฉพาะราคาพาส ¥23,000 ยังไม่รวม Nankai ไปสนามบินและรถนอกพาส"),
    dict(id="osaka-sk9-alt-kansai", days=ALT_KANSAI, xpass=[], passes=[], adult=13000,
         title="ซากุระ ทางเลือก B · คันไซสมดุล ไม่ใช้พาส (ICOCA/รถเอกชน)",
         tagline="วากายามะ · โอซาก้า · Expo '70 · เกียวโต 3 วัน · นารา ไปกลับจากนัมบะทุกวัน ไม่ต้องซื้อพาส",
         who="คนที่อยากเที่ยวสบายกว่า ไม่เสียเวลารถไฟไกล และไม่ผูกกับพาส",
         note="ค่าเดินทาง ~¥13,000 เป็นค่าประมาณคร่าว ๆ ของผมจากค่ารถไป-กลับรายวัน (ยังไม่รวมไปสนามบิน) ไม่ได้ตรวจค่าโดยสารจริง"),
    dict(id="osaka-sk9-alt-kyoto", days=ALT_KYOTO, xpass=[], passes=[], adult=11000,
         title="ซากุระ ทางเลือก C · เกียวโตช้า ๆ เน้นถ่ายรูป (ไม่ใช้พาส)",
         tagline="เกียวโต 4 วัน · นารา · โอซาก้า · Expo '70 วันละ 1–2 โซน เดินสบาย",
         who="คนที่อยากอยู่โซนเกียวโตนาน ๆ ถ่ายรูปช้า ๆ และไม่อยากนั่งรถนาน",
         note="ค่าเดินทาง ~¥11,000 เป็นค่าประมาณคร่าว ๆ ของผม ไม่ได้ตรวจค่าโดยสารจริง"),
]


def build():
    B.build()
    doc = json.loads(B.HUBF.read_text(encoding="utf-8"))
    hub, photos = doc["hub"], doc["photos"]
    ids = {p["id"] for p in PLANS}
    for k in [k for k, v in photos.items() if isinstance(v, dict) and v.get("_sk9v")]:
        del photos[k]
    hub["plans"] = [p for p in hub["plans"] if p["id"] not in ids]
    for P in PLANS:
        days, spots = [], []
        for dd in P["days"]:
            td = datetime.date(T.YEAR, *dd["d"])
            stops, tops = [], []
            for t, th, en, ja, ov, what, tip in dd["stops"]:
                c = T.ll(ja, ov) if (ja or ov) else None
                sp = T.SPOTS.get(ja) if ja else None
                top = bool(sp and sp.get("top100"))
                name = f"{th} ({en})"
                st = {"time": t, "name": name, "star": top, "hi": what + (" · ติด Top 100 日本さくら名所100選" if top else ""), "tip": tip, "dur": "", "cost": "", "book": ""}
                if c:
                    st.update({"gps": f"{c[0]:.5f}, {c[1]:.5f}", "gpsSrc": "wiki" if sp else "manual", "map": B.gmap(*c)})
                stops.append(st)
                ph = T.PH.get(ja) if ja else None
                if ph and name not in photos:
                    photos[name] = {"f": ph["f"], "a": ph["a"], "l": ph["l"], "p": ph["p"], "_sk9v": 1}
                if top:
                    tops.append(th); spots.append(th)
            days.append({
                "n": dd["n"], "optional": False, "mod": f"{P['id']}-d{dd['n']}",
                "title": f"{WD[td.weekday()]} {td.day}/{td.month} · {dd['title']}",
                "area": " · ".join(s["name"].split(" (")[0] for s in stops[:3]),
                "transit": f"รวมเดินทางราว {dd['hrs']:g} ชม. (ประมาณ ผมยังไม่ได้ตรวจตารางรถ)",
                "passUsed": dd["pass_"],
                "must": ("จุด Top 100 วันนี้: " + " · ".join(tops)) if tops else "วันเดินทางเบา ๆ / จุดไม่ติด Top 100",
                "planB": "ผมยังไม่ได้เขียนแผนสำรองเมื่อฝนตกรายวัน: ถ้าฝนหนัก ให้ตัดจุดริมน้ำ/ขึ้นเขา แล้วสลับไปวันที่ยืดหยุ่น",
                "season": B.bloom_line(dd), "stops": stops,
                "eats": [{"name": n, "what": w, "price": p, "gps": g} for n, w, p, g in dd["eats"]],
            })
        hub["plans"].append({
            "id": P["id"], "mode": "osaka", "hub": "osaka", "xpass": P["xpass"], "sakura": True, "sakuraSpots": spots, "nDays": 9,
            "cat": ["far", "nature", "culture"], "months": ["mar", "apr"], "title": P["title"], "tagline": P["tagline"], "who": P["who"],
            "base": [{"area": "Osaka (Namba)", "nights": "8 คืน", "why": "ฐานเดียวกับแผนหลัก ต่อ Nankai ไปสนามบินคันไซได้ตรง", "hotelTip": "วันที่ 4 เม.ย. ฝากกระเป๋าที่พักได้ถ้าเช็กเอาต์เช้า"}],
            "passes": P["passes"], "transportBudget": {"adultJPY": P["adult"], "note": P["note"]},
            "bestSeason": "27 มี.ค.–4 เม.ย.: ค่าเฉลี่ย JMA ชี้ว่าช่วงนี้ใกล้บานเต็มที่ในโอซาก้า/เกียวโต ปี 2027 ยังไม่มีพยากรณ์",
            "warnings": COMMON_WARN, "sources": SRC, "themes": ["sakura", "nature", "photo"], "days": days,
        })
        hrs = sum(dd["hrs"] for dd in P["days"]); mx = max(dd["hrs"] for dd in P["days"][1:-1])
        hub["plans"][-1]["tagline"] += f" · Top 100 {len(set(spots))} จุด · รถรวม ~{hrs:g} ชม. (วันยาวสุด ~{mx:g} ชม.)"
        print(P["id"], "stats", len(set(spots)), hrs, mx)
        print(P["id"], "days", len(days), "top100", len(set(spots)), "photos", sum(1 for d in days for s in d["stops"] if s["name"] in photos))
    mp = [p for p in hub["plans"] if p["id"] == B.PID][0]
    mh = sum(x[0] for x in [(d["hrs"],) for d in T.DAYS]); mm = max(d["hrs"] for d in T.DAYS[1:-1])
    mp["tagline"] += f" · Top 100 {len(set(mp['sakuraSpots']))} จุด · รถรวม ~{mh:g} ชม. (วันยาวสุด ~{mm:g} ชม.)"
    print("main stats", len(set(mp["sakuraSpots"])), mh, mm)
    B.HUBF.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


if __name__ == "__main__":
    build()
