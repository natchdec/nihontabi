#!/usr/bin/env python3
"""SUPERSEDED 2026-12-22 by scripts/build_sakura_variants.py, which now holds all the sakura plan data. Kept for reference; do not run.
Build trip/sakura-top100-9d.html: a 9-day sakura plan (27 Mar - 4 Apr 2027, base Namba, JR West Sanyo-San'in 7-day pass)
with photos, infographics (route sketch, bloom timeline, daily load) and an emergency page at the very end.

Inputs: tools/sakura/spots_src.json (coordinates), tools/sakura/photos.json (reviewed photos {ja: {f,a,l,p}}), data/seasons.json (JMA).
Everything is static HTML + inline SVG (no scripts). Usage (repo root): python3 scripts/build_trip_page.py
Timings and fares in the text are rough estimates written from general knowledge and are marked as such on the page."""
import json, html, os, math, datetime, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
E = lambda s: html.escape(str(s if s is not None else ""), quote=True)
SPOTS = {s["ja"]: s for s in json.loads((ROOT / "tools/sakura/spots_src.json").read_text(encoding="utf-8"))["spots"]}
PH = json.loads((ROOT / "tools/sakura/photos.json").read_text(encoding="utf-8")) if (ROOT / "tools/sakura/photos.json").exists() else {}
ST = {x["jp"]: x for x in json.loads((ROOT / "data/seasons.json").read_text(encoding="utf-8"))["stations"]}
YEAR = 2027


def ll(ja, manual=None):
    return manual or SPOTS[ja]["ll"]


NAMBA = (34.6659, 135.5013)
# day: (n, date, title, station for bloom data, level 1-5 effort, travel hours (rough), pass used, stops)
# stop: (time, name_th, name_en, ja key for photo/coords or None, (lat,lon) override, what, tip)
DAYS = [
 dict(n=1, d=(3, 27), title="ลง KIX เข้านัมบะ", st=None, load=1, hrs=1.0, pass_="ไม่ใช้พาส",
      stops=[("18:30", "ถึงสนามบินคันไซ (KIX)", "Kansai Airport", None, (34.4320, 135.2304), "ผ่านตม. รับกระเป๋า ซื้อ IC card/ตั๋วเข้าเมือง", "ผมยังไม่ได้ตรวจว่าเคาน์เตอร์แลกพาส JR West ที่สนามบินเปิดถึงกี่โมง ถ้าปิดแล้วให้แลกที่ชินโอซาก้าเช้าวันที่ 2 (ตรวจเวลาเปิดก่อนเดินทาง)"),
             ("~20:30", "นั่ง Nankai เข้านัมบะ", "Nankai to Namba", None, NAMBA, "ราว 40 นาที ลงสถานี Nankai Namba เดินสั้น ๆ ถึงที่พักย่านโดทงโบริ", "วันนี้ยังไม่ได้เที่ยวจริง พักเอาแรงสำหรับวันที่ 2 ที่ต้องออกเช้า")]),
 dict(n=2, d=(3, 28), title="อิวาคุนิ + ฮิโรชิมา (วันตะวันตก ยาวที่สุด)", st="広島", load=5, hrs=7.0, pass_="พาสวันที่ 1",
      stops=[("~07:30", "ชินโอซาก้า → ชินอิวาคุนิ (ชินคันเซ็น)", "Shin-Osaka to Shin-Iwakuni", None, (34.1495, 132.2160), "ราว 2 ชม. (ประมาณ) ต้องแลกพาสและจองที่นั่งที่เคาน์เตอร์ JR ก่อน", "ตรวจกับ Jorudan ว่ารถ Nozomi/Mizuho/Sakura ขบวนไหนใช้พาสได้ ผมอ่านจากหน้า JR West แล้วเขียนว่าพาสนี้ครอบคลุม แต่ยังไม่ได้ตรวจตารางจริง"),
             ("~10:30", "สะพานคินไตและสวนคิกโก", "Kintai Bridge & Kikko Park", "吉香公園・錦帯橋", None, "สะพานไม้โค้ง 5 ช่วงเหนือแม่น้ำนิชิกิ ซากุระรอบสวนคิกโกที่อยู่ติดกัน ติด Top 100", "จากชินอิวาคุนิต่อรถบัสไปคินไต (ราว 15–20 นาที ประมาณ) ค่าสะพานต้องซื้อตั๋วเข้า"),
             ("~13:30", "ชุกเคเอ็น (ฮิโรชิมา)", "Shukkeien Garden", "縮景園", None, "สวนญี่ปุ่นย่อทิวทัศน์ มีสระและสะพาน ซากุระช่วงปลายมีนาคมถึงต้นเมษายน", "ยังไม่ได้ตรวจเวลาเปิดปิดและค่าเข้า"),
             ("~15:30", "สวนสันติภาพฮิโรชิมา", "Hiroshima Peace Memorial Park", "広島平和記念公園", None, "ซากุระริมแม่น้ำใกล้โดมระเบิดปรมาณู เดินชมเบา ๆ", "ถ้าเหลือแรงและเวลา ค่อยเพิ่มมิยาจิมะ (Miyajima) แต่ตารางวันนี้แน่นมากแล้ว"),
             ("~18:00", "ชินคันเซ็นกลับชินโอซาก้า", "Back to Shin-Osaka", None, (34.7335, 135.5003), "ราว 1.5 ชม. (ประมาณ)", "ถึงนัมบะราว 20:30–21:00")]),
 dict(n=3, d=(3, 29), title="เกียวโตตะวันออก: ไดโกจิ + ถนนนักปรัชญา + มารุยามะ", st="京都", load=3, hrs=3.0, pass_="พาสวันที่ 2 (JR เฉพาะช่วงเข้าเกียวโต)",
      stops=[("~09:00", "วัดไดโกจิ", "Daigo-ji", "醍醐寺", None, "วัดมรดกโลก ซากุระหลายร้อยต้นรอบวัด ติด Top 100", "ต่อรถไฟใต้ดินสาย Tozai ซึ่งไม่อยู่ในพาส ผมยังไม่ได้ตรวจค่าเข้าวัด"),
             ("~12:30", "ถนนนักปรัชญาและคลองโอคาซากิ", "Philosopher's Path / Okazaki Canal", "哲学の道", None, "เดินริมคลองที่มีซากุระเรียงสองฝั่ง", "ถ้าอยากนั่งเรือในคลอง ผมแนะนำตรวจกำหนดเรือและการจองก่อน"),
             ("~15:30", "สวนมารุยามะ", "Maruyama Park", "円山公園 (京都府)", None, "ซากุระร้องไห้ต้นใหญ่กลางสวน", "เย็นอาจมีไฟส่องช่วงซากุระ ผมไม่ได้ตรวจ"),
             ("~18:00", "กลับนัมบะ", "Back to Namba", None, NAMBA, "JR ไปโอซาก้า แล้วต่อ Midosuji", "")]),
 dict(n=4, d=(3, 30), title="ฟุกุยามะ + โอโนมิจิ", st="岡山", load=3, hrs=4.0, pass_="พาสวันที่ 3",
      stops=[("~08:30", "ชินโอซาก้า → ฟุกุยามะ", "Shin-Osaka to Fukuyama", None, (34.4896, 133.3620), "ชินคันเซ็นราว 1 ชม. 15 นาที (ประมาณ)", ""),
             ("~10:00", "ปราสาทฟุกุยามะ", "Fukuyama Castle", "福山城 (備後国)", None, "ปราสาทข้างสถานีฟุกุยามะ ซากุระรอบสวนปราสาท", "ไม่ติด Top 100 แต่เป็นจุดชมซากุระประจำเมือง"),
             ("~12:30", "โอโนมิจิ: สวนเซ็นโคจิ", "Senkoji Park, Onomichi", "千光寺公園", None, "เนินเขาริมช่องแคบโอโนมิจิ ซากุระเรียงตามทางขึ้น ติด Top 100", "ขึ้นกระเช้า (ไม่อยู่ในพาส) หรือเดินเก็บภาพย่านถนนวัดโอโนมิจิ"),
             ("~17:00", "กลับนัมบะ", "Back to Namba", None, NAMBA, "", "")]),
 dict(n=5, d=(3, 31), title="วากายามะ: คิมิอิเดระ + เนโกโรจิ", st="和歌山", load=3, hrs=3.5, pass_="พาสวันที่ 4",
      stops=[("~09:00", "วัดคิมิอิเดระ", "Kimii-dera", "紀三井寺", None, "วัดบนเนินบันได 231 ขั้น ซากุระบานเต็มทางขึ้น ติด Top 100", "บันไดเยอะ ควรใส่รองเท้าเดิน"),
             ("~12:30", "วัดเนโกโรจิ (อิวาเดะ)", "Negoro-ji", "根来寺", None, "วัดใหญ่ ซากุระเด่นช่วงต้นเมษายน ติด Top 100", "ผมยังไม่ได้ตรวจเส้นทางบัสจากสถานี ควรเช็คในแอปแผนที่ก่อน"),
             ("~16:30", "กลับนัมบะ", "Back to Namba", None, NAMBA, "JR สาย Hanwa/Kinokuni ไปเทนโนจิ แล้วต่อ", "")]),
 dict(n=6, d=(4, 1), title="Expo '70 → ชุคุกาวะ → อากาชิ → สเต็กโกเบ", st="神戸", load=4, hrs=4.0, pass_="พาสวันที่ 5 (JR เฉพาะช่วง JR)",
      stops=[("~09:00", "สวนอนุสรณ์ Expo '70", "Expo '70 Commemorative Park", "万博記念公園", None, "ซากุระกว่าหมื่นต้นในสวนใหญ่ ติด Top 100", "ไปด้วย Midosuji + โมโนเรล ซึ่งไม่อยู่ในพาส"),
             ("~13:00", "ริมแม่น้ำชุคุกาวะ", "Shukugawa riverside", "夙川河川敷緑地", None, "อุโมงค์ซากุระริมแม่น้ำ ติด Top 100", "สถานี Hankyu Shukugawa ใกล้สุด (ไม่อยู่ในพาส) ใช้ JR Sakuramachi/Nishinomiya ก็ได้"),
             ("~15:30", "สวนอากาชิและปราสาทอากาชิ", "Akashi Park", "明石公園", None, "สวนปราสาทกว้าง ซากุระริมคูน้ำ ติด Top 100", "ใช้ JR สาย Kobe/Sanyo ในพาส"),
             ("~18:00", "สเต็กโกเบ ย่านซันโนมิยะ", "Kobe beef dinner, Sannomiya", None, (34.6945, 135.1953), "ร้านที่คุณอยากไปคือ Steakland ผมยังไม่ได้ตรวจที่อยู่ เวลาเปิด และวันหยุด", "ควรจองโต๊ะล่วงหน้า ขากลับ JR จากซันโนมิยะไปโอซาก้าราว 20 นาที (ประมาณ)")]),
 dict(n=7, d=(4, 2), title="โคริยามะ + คาไซงิยามะ", st="奈良", load=3, hrs=4.0, pass_="พาสวันที่ 6",
      stops=[("~09:30", "ปราสาทโคริยามะ", "Koriyama Castle Park", "郡山城址公園", None, "ซากุระรอบกำแพงปราสาท ติด Top 100", "JR สาย Yamatoji จากนัมบะ"),
             ("~13:00", "คาไซงิยามะ", "Kasagiyama Nature Park", "笠置山自然公園", None, "ซากุระบนเขาริมแม่น้ำคิซึ ติด Top 100", "รถไฟสายคันไซในพาส รถไม่ถี่ ผมยังไม่ได้ตรวจตาราง"),
             ("~17:30", "กลับนัมบะ", "Back to Namba", None, NAMBA, "", "")]),
 dict(n=8, d=(4, 3), title="เกียวโตในเมือง: ฟุชิมิ + นิโจ + เกียวโตเกียวเอ็น", st="京都", load=3, hrs=3.0, pass_="พาสวันที่ 7 (ใช้น้อย)",
      stops=[("~09:00", "เรือจิกโกคุบุเนะ ฟุชิมิ", "Fushimi Jikkokubune", None, (34.92688, 135.76002), "ล่องคลองซากุระย่านโรงสาเกฟุชิมิ", "ผมยังไม่ได้ตรวจกำหนดเรือ ค่าเรือ และการจอง ช่วงซากุระมักเต็มเร็ว"),
             ("~12:00", "ปราสาทนิโจ", "Nijo Castle", "元離宮二条城", (35.01417, 135.7475), "ซากุระในสวนปราสาท", ""),
             ("~15:00", "เกียวโตเกียวเอ็น", "Kyoto Gyoen", None, (35.02329, 135.76331), "สวนพระราชวังเกียวโต มีซากุระต้นใหญ่ เข้าฟรี", ""),
             ("~17:30", "ริมแม่น้ำคาโมะ", "Kamo River", None, (35.0300, 135.7725), "นั่งพักริมน้ำก่อนกลับ", "")]),
 dict(n=9, d=(4, 4), title="ปราสาทโอซาก้า → ไปสนามบิน", st="大阪", load=2, hrs=2.0, pass_="ไม่ใช้พาส",
      stops=[("~08:30", "ปราสาทโอซาก้าและสวนนิชิโนะมารุ", "Osaka Castle Park", "大阪城公園", None, "ซากุระรอบปราสาทและคูน้ำ ติด Top 100 คนมากในวันอาทิตย์ ไปให้เช้า", "รถไฟใต้ดินจากนัมบะราว 15–20 นาที (ประมาณ)"),
             ("~12:00", "กลับนัมบะ รับกระเป๋า ช้อป", "Namba", None, NAMBA, "ช้อปของที่ต้องคืนภาษีให้เสร็จก่อนบ่าย", "ถามที่พักว่ารับฝากกระเป๋าหลังเช็กเอาท์ (ก่อน 10:00) ไหม"),
             ("13:30–14:00", "ออกจากนัมบะไป KIX", "To Kansai Airport", None, (34.4320, 135.2304), "Nankai ราว 40 นาที ถึงราว 14:45 ทำคืนภาษีที่สนามบินและเช็กอิน", "ผมไม่แน่ใจว่าระบบคืนภาษีของญี่ปุ่นเปลี่ยนปลายปี 2026 หรือยัง ตรวจข้อกำหนดล่าสุดก่อนซื้อของ"),
             ("18:30", "เที่ยวบินกลับ", "Flight home", None, (34.4320, 135.2304), "", "")]),
]
COLORS = ["#8a94a6", "#e53935", "#fb8c00", "#fdd835", "#43a047", "#00acc1", "#1e88e5", "#8e24aa", "#ec407a"]


def mdv(md, yr=YEAR):
    return datetime.date(yr, int(md[:2]), int(md[3:]))


def photo(ja):
    return PH.get(ja) if ja else None


def img_html(ja):
    p = photo(ja)
    if not p:
        return ""
    return (f'<figure><img src="/{E(p["f"])}" alt="{E(SPOTS[ja]["en"] if ja in SPOTS else ja)}" loading="lazy" width="640" height="400">'
            f'<figcaption>{"ภาพสถานที่ (ไม่เห็นซากุระในภาพ) · " if p.get("sakura") is False else ""}{E(p["a"])} · <a href="{E(p["p"])}" rel="nofollow noopener">{E(p["l"])}</a></figcaption></figure>')


def gmap(lat, lon):
    return f"https://www.google.com/maps/search/?api=1&query={lat},{lon}"


# ---------------- infographics ----------------
def svg_route():
    pts = []
    for dd in DAYS:
        for s in dd["stops"]:
            c = ll(s[3], s[4]) if s[3] else s[4]
            if c:
                pts.append((dd["n"], c[0], c[1], s[1]))
    lat0, lat1 = min(p[1] for p in pts) - 0.15, max(p[1] for p in pts) + 0.15
    lon0, lon1 = min(p[2] for p in pts) - 0.2, max(p[2] for p in pts) + 0.2
    W = 360
    k = math.cos(math.radians((lat0 + lat1) / 2))
    H = int(W * (lat1 - lat0) / ((lon1 - lon0) * k))
    H = max(240, min(H, 380))
    X = lambda lon: 24 + (lon - lon0) / (lon1 - lon0) * (W - 48)
    Y = lambda lat: 24 + (lat1 - lat) / (lat1 - lat0) * (H - 48)
    o = [f'<svg viewBox="0 0 {W} {H}" role="img" aria-label="แผนผังเส้นทางทั้ง 9 วัน" xmlns="http://www.w3.org/2000/svg"><rect width="{W}" height="{H}" rx="14" fill="var(--panel)"/>']
    nx, ny = X(NAMBA[1]), Y(NAMBA[0])
    seen = set()
    for n, la, lo, nm in pts:
        if n == 1:
            continue
        o.append(f'<line x1="{nx:.1f}" y1="{ny:.1f}" x2="{X(lo):.1f}" y2="{Y(la):.1f}" stroke="{COLORS[n-1]}" stroke-width="1.4" stroke-opacity=".45" stroke-dasharray="4 4"/>')
    for n, la, lo, nm in pts:
        if n == 1 or (round(la, 3), round(lo, 3)) == (round(NAMBA[0], 3), round(NAMBA[1], 3)):
            continue
        key = (round(la, 2), round(lo, 2))
        off = 0
        while (key, off) in seen:
            off += 1
        seen.add((key, off))
        x, y = X(lo) + off * 9, Y(la) - off * 7
        o.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="11" fill="{COLORS[n-1]}" stroke="#fff" stroke-width="1.5"/><text x="{x:.1f}" y="{y+5:.1f}" text-anchor="middle" font-size="13" font-weight="700" fill="#111">{n}</text>')
    o.append(f'<circle cx="{nx:.1f}" cy="{ny:.1f}" r="11" fill="#111" stroke="#fff" stroke-width="2"/><text x="{nx:.1f}" y="{ny+4:.1f}" text-anchor="middle" font-size="10" font-weight="700" fill="#fff">N</text>')
    o.append(f'<text x="{nx+14:.1f}" y="{ny-14:.1f}" font-size="13" fill="var(--ink)">นัมบะ</text></svg>')
    return "".join(o)


def bloom_rows():
    rows = []
    for dd in DAYS:
        if not dd["st"]:
            continue
        s = ST[dd["st"]]
        n = mdv(s["full"]["n"])
        r10 = mdv(s["full"]["r10"]) if s["full"].get("r10") else None
        td = datetime.date(YEAR, *dd["d"])
        rows.append((dd, s, n, r10, td))
    return rows


def svg_bloom():
    rows = bloom_rows()
    d0, d1 = datetime.date(YEAR, 3, 20), datetime.date(YEAR, 4, 12)
    span = (d1 - d0).days
    W, RH, L, R = 360, 44, 100, 12
    H = 44 + RH * len(rows) + 8
    X = lambda d: L + (d - d0).days / span * (W - L - R)
    o = [f'<svg viewBox="0 0 {W} {H}" role="img" aria-label="วันที่ไปเทียบกับวันบานเต็มที่เฉลี่ย" xmlns="http://www.w3.org/2000/svg"><rect width="{W}" height="{H}" rx="14" fill="var(--panel)"/>']
    for i in range(0, span + 1, 6):
        d = d0 + datetime.timedelta(days=i)
        x = X(d)
        o.append(f'<line x1="{x:.1f}" y1="34" x2="{x:.1f}" y2="{H-24}" stroke="var(--line)" stroke-width="1"/><text x="{x:.1f}" y="26" text-anchor="middle" font-size="12" fill="var(--muted)">{d.day}/{d.month}</text>')
    for i, (dd, s, n, r10, td) in enumerate(rows):
        y = 44 + i * RH + RH / 2
        o.append(f'<text x="8" y="{y+5:.1f}" font-size="13" fill="var(--ink)">D{dd["n"]} {E(s["en"])}</text>')
        o.append(f'<rect x="{X(n - datetime.timedelta(days=3)):.1f}" y="{y-9:.1f}" width="{X(n + datetime.timedelta(days=5)) - X(n - datetime.timedelta(days=3)):.1f}" height="18" rx="9" fill="#f4a9c4" fill-opacity=".55"/>')
        o.append(f'<circle cx="{X(n):.1f}" cy="{y:.1f}" r="6" fill="#e91e63"/>')
        if r10:
            o.append(f'<rect x="{X(r10)-5:.1f}" y="{y-5:.1f}" width="10" height="10" fill="#8e24aa" transform="rotate(45 {X(r10):.1f} {y:.1f})"/>')
        o.append(f'<path d="M{X(td):.1f} {y-14:.1f} l6 -8 l-12 0 z" fill="{COLORS[dd["n"]-1]}" stroke="#111" stroke-width=".8"/><line x1="{X(td):.1f}" y1="{y-14:.1f}" x2="{X(td):.1f}" y2="{y+14:.1f}" stroke="{COLORS[dd["n"]-1]}" stroke-width="2"/>')
    o.append('</svg>')
    return "".join(o)


def svg_load():
    W, RH, L = 360, 38, 84
    H = 20 + RH * len(DAYS) + 8
    o = [f'<svg viewBox="0 0 {W} {H}" role="img" aria-label="ความหนักของแต่ละวัน" xmlns="http://www.w3.org/2000/svg"><rect width="{W}" height="{H}" rx="14" fill="var(--panel)"/>']
    mx = max(d["hrs"] for d in DAYS)
    for i, d in enumerate(DAYS):
        y = 16 + i * RH
        w = (W - L - 70) * d["hrs"] / mx
        o.append(f'<text x="8" y="{y+20}" font-size="13" fill="var(--ink)">วัน {d["n"]} · {d["d"][1]}/{d["d"][0]}</text><rect x="{L}" y="{y+6}" width="{w:.1f}" height="20" rx="6" fill="{COLORS[d["n"]-1]}"/><text x="{L+w+6:.1f}" y="{y+21}" font-size="13" fill="var(--ink)">~{d["hrs"]:g} ชม.</text>')
    o.append("</svg>")
    return "".join(o)


def day_html(dd):
    td = datetime.date(YEAR, *dd["d"])
    wd = ["จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์", "อาทิตย์"][td.weekday()]
    h = [f'<section class="day" id="d{dd["n"]}" style="--c:{COLORS[dd["n"]-1]}"><h3><span class="dn">{dd["n"]}</span> {E(dd["title"])}<small>{wd} {td.day}/{td.month}/{YEAR} · {E(dd["pass_"])}</small></h3>']
    if dd["st"]:
        s = ST[dd["st"]]
        n, r10 = mdv(s["full"]["n"]), mdv(s["full"]["r10"]) if s["full"].get("r10") else None
        diff = (td - n).days
        h.append(f'<p class="bl">🌸 ใกล้สุดคือสถานี JMA {E(s["en"])}: บานเต็มที่เฉลี่ย {n.day}/{n.month}' + (f' · 10 ปีหลัง {r10.day}/{r10.month}' if r10 else '') + f' · วันนี้ {"ก่อนช่วงเฉลี่ย " + str(-diff) + " วัน" if diff < 0 else ("ตรงช่วงเฉลี่ย" if diff == 0 else "หลังช่วงเฉลี่ย " + str(diff) + " วัน")} <em>(ไม่ใช่พยากรณ์ ปี 2027 ยังไม่ออก)</em></p>')
    h.append('<ol class="stops">')
    for t, th, en, ja, ov, what, tip in dd["stops"]:
        c = ll(ja, ov) if (ja or ov) else None
        h.append(f'<li><div class="t">{E(t)}</div><div class="b"><b>{E(th)}</b> <span class="en">{E(en)}</span>' + (' <span class="pill">Top 100</span>' if ja and SPOTS.get(ja, {}).get("top100") else '') + f'<p>{E(what)}</p>' + (f'<p class="tip">💡 {E(tip)}</p>' if tip else '') + (f'<a class="mp" href="{E(gmap(*c))}" target="_blank" rel="noopener">แผนที่ ↗</a>' if c else '') + img_html(ja) + '</div></li>')
    h.append('</ol></section>')
    return "".join(h)


EMER = [
 ("110", "ตำรวจ", "Police", "แจ้งเหตุร้าย ของหาย อุบัติเหตุรถ"),
 ("119", "ดับเพลิง / รถพยาบาล", "Fire / Ambulance", "ป่วยหนัก บาดเจ็บ ไฟไหม้ (รถพยาบาลเรียกว่า kyūkyūsha)"),
 ("118", "หน่วยยามฝั่ง", "Coast Guard", "อุบัติเหตุทางทะเล"),
 ("050-3816-2787", "Japan Visitor Hotline (JNTO)", "24h, English / 中文 / 한국어", "ช่วยเรื่องท่องเที่ยว ป่วยฉุกเฉิน ภัยธรรมชาติ"),
]
PHRASES = [
 ("ช่วยเรียกรถพยาบาลด้วย", "救急車を呼んでください", "Kyūkyūsha o yonde kudasai"),
 ("ช่วยเรียกตำรวจด้วย", "警察を呼んでください", "Keisatsu o yonde kudasai"),
 ("ฉันไม่สบาย ต้องการพบแพทย์", "具合が悪いです。医者に診てもらいたいです", "Guai ga warui desu. Isha ni mite moraitai desu"),
 ("โรงพยาบาลที่ใกล้ที่สุดอยู่ที่ไหน", "一番近い病院はどこですか", "Ichiban chikai byōin wa doko desu ka"),
 ("ปวดท้อง", "お腹が痛いです", "Onaka ga itai desu"),
 ("มีไข้", "熱があります", "Netsu ga arimasu"),
 ("ฉันแพ้ ______ (ใส่ชื่อยา/อาหาร)", "______ にアレルギーがあります", "______ ni arerugī ga arimasu"),
 ("ฉันมีประกันการเดินทาง", "海外旅行保険に入っています", "Kaigai ryokō hoken ni haitte imasu"),
 ("กระเป๋าสตางค์ / พาสปอร์ตหาย", "財布 / パスポートをなくしました", "Saifu / Pasupōto o nakushimashita"),
 ("ถูกขโมย", "盗まれました", "Nusumaremashita"),
 ("มีคนพูดอังกฤษได้ไหม", "英語を話せる方はいますか", "Eigo o hanaseru kata wa imasu ka"),
 ("ฉันหลงทาง ช่วยบอกทางไปสถานี ______", "道に迷いました。______ 駅までの行き方を教えてください", "Michi ni mayoimashita. ______ eki made no ikikata o oshiete kudasai"),
 ("ที่หลบภัย (แผ่นดินไหว) อยู่ที่ไหน", "避難所はどこですか", "Hinanjo wa doko desu ka"),
]


def emergency_html():
    h = ['<section id="emergency" class="emer"><h2>🆘 เบอร์ฉุกเฉินและประโยคให้พนักงาน</h2>',
         '<p class="warn">ตรวจเบอร์อีกครั้งจากเว็บทางการก่อนเดินทาง ผมใส่เฉพาะเลขที่เป็นสากลในญี่ปุ่น (110/119/118) และสายด่วนนักท่องเที่ยวของ JNTO ตามที่ผมทราบ ยังไม่ได้โทรทดสอบ</p>',
         '<table class="nums"><tbody>']
    for n, th, en, why in EMER:
        h.append(f'<tr><td class="num"><a href="tel:{E(n.replace("-", ""))}">{E(n)}</a></td><td><b>{E(th)}</b><br><span class="en">{E(en)}</span><br><span class="why">{E(why)}</span></td></tr>')
    h.append('</tbody></table>')
    h.append('<p>เบอร์สถานทูต/สถานกงสุลใหญ่ไทยประจำโอซาก้า และสายด่วนประกันการเดินทางของคุณ ผมไม่ได้ใส่เลขให้เพราะยังไม่ได้ตรวจเลขล่าสุด ให้บันทึกจากเว็บทางการของหน่วยงานนั้นและกรมธรรม์ไว้ในมือถือก่อนออกเดินทาง</p>')
    h.append('<h3>บัตรข้อมูลตัวเอง (กรอกแล้วแคปหน้าจอไว้)</h3><table class="card"><tbody>' + "".join(f'<tr><th>{E(a)}</th><td>&nbsp;</td></tr>' for a in ["ชื่อ-นามสกุล (ตามพาสปอร์ต)", "เลขพาสปอร์ต", "กรุ๊ปเลือด", "ยาที่แพ้ / อาหารที่แพ้", "โรคประจำตัว / ยาประจำ", "ประกันเดินทาง: บริษัท · เลขกรมธรรม์ · เบอร์ติดต่อ", "ที่พักในโอซาก้า: ชื่อ · ที่อยู่ · เบอร์", "ผู้ติดต่อฉุกเฉินในไทย"]) + '</tbody></table>')
    h.append('<h3>ประโยคให้พนักงานดู (แตะค้างหรือแสดงหน้าจอให้เขาอ่าน)</h3><div class="ph">')
    for th, ja, ro in PHRASES:
        h.append(f'<div class="pc"><div class="th">{E(th)}</div><div class="ja" lang="ja">{E(ja)}</div><div class="ro">{E(ro)}</div></div>')
    h.append('</div></section>')
    return "".join(h)


CSS = """:root{--bg:#fffaf8;--ink:#1c1c1e;--muted:#6b6b70;--panel:#fff;--line:#e8dedb;--acc:#d81b60}
@media(prefers-color-scheme:dark){:root{--bg:#14161b;--ink:#ececf0;--muted:#a0a3ad;--panel:#1d2027;--line:#343845;--acc:#f06292}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.65 system-ui,"Noto Sans Thai",sans-serif}
main{max-width:860px;margin:0 auto;padding:16px 16px 80px}a{color:var(--acc)}h1{font-size:1.7rem;line-height:1.3;margin:.3em 0}h2{font-size:1.35rem;margin:1.8em 0 .5em}
.sub{color:var(--muted)}.chips{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}.chips a{background:var(--panel);border:1px solid var(--line);border-radius:999px;padding:5px 12px;text-decoration:none;font-size:.9rem}
.box{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:12px 16px;margin:12px 0}svg{width:100%;height:auto;display:block}
.day{background:var(--panel);border:1px solid var(--line);border-left:6px solid var(--c);border-radius:14px;padding:14px 16px;margin:18px 0}
.day h3{margin:0 0 6px;font-size:1.15rem}.day h3 small{display:block;color:var(--muted);font-weight:400;font-size:.85rem;margin-top:2px}
.dn{display:inline-grid;place-items:center;width:28px;height:28px;border-radius:50%;background:var(--c);color:#111;font-weight:700;font-size:.95rem;margin-right:6px}
.bl{font-size:.9rem;background:rgba(244,169,196,.2);border-radius:10px;padding:6px 10px}.bl em{color:var(--muted)}
.stops{list-style:none;margin:10px 0 0;padding:0}.stops li{display:grid;grid-template-columns:78px 1fr;gap:10px;padding:10px 0;border-top:1px dashed var(--line)}
.t{font-size:.85rem;color:var(--muted);font-variant-numeric:tabular-nums}.en{color:var(--muted);font-size:.85rem}.pill{background:#e91e63;color:#fff;border-radius:999px;padding:1px 7px;font-size:.7rem;margin-left:4px}
.b p{margin:.3em 0}.tip{font-size:.9rem;color:var(--muted)}.mp{font-size:.85rem}figure{margin:8px 0 0}figure img{width:100%;max-width:420px;height:auto;border-radius:10px;display:block}figcaption{font-size:.72rem;color:var(--muted);margin-top:2px}
table{border-collapse:collapse;width:100%}.emer{border-top:4px solid #e53935;margin-top:40px;padding-top:6px}.warn{background:rgba(229,57,53,.12);border-radius:10px;padding:8px 12px;font-size:.9rem}
.nums td{border-bottom:1px solid var(--line);padding:8px 6px;vertical-align:top}.num{font-size:1.5rem;font-weight:800;white-space:nowrap}.num a{text-decoration:none}.why{font-size:.88rem;color:var(--muted)}
.card th{width:42%;text-align:left;font-weight:600;font-size:.88rem}.card th,.card td{border:1px solid var(--line);padding:9px 8px}
.ph{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(260px,1fr))}.pc{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:10px 12px}.pc .th{font-size:.85rem;color:var(--muted)}.pc .ja{font-size:1.3rem;font-weight:700;margin:2px 0}.pc .ro{font-size:.82rem;color:var(--muted)}
@media(max-width:520px){.stops li{grid-template-columns:1fr}.num{font-size:1.25rem}}
@media print{.chips{display:none}.day,.pc{break-inside:avoid}}"""


def main():
    chips = "".join(f'<a href="#d{d["n"]}">วัน {d["n"]}</a>' for d in DAYS) + '<a href="#emergency">🆘 ฉุกเฉิน</a>'
    nph = sum(1 for d in DAYS for s in d["stops"] if s[3] and PH.get(s[3]))
    page = f'''<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>แผนซากุระ Top 100 · 9 วัน ฐานนัมบะ · Nihontabi</title>
<meta name="description" content="แผนเที่ยวซากุระ 27 มี.ค.–4 เม.ย. 2027 ฐานนัมบะ โอซาก้า ใช้พาส JR West Sanyo-San'in 7 วัน พร้อมรูป อินโฟกราฟิก และเบอร์ฉุกเฉิน"><meta name="robots" content="noindex"><link rel="canonical" href="https://nihontabi.web.app/trip/sakura-top100-9d.html">
<style>{CSS}</style></head><body><main>
<p><a href="/">← กลับหน้าวางแผน</a></p>
<h1>🌸 แผนซากุระ Top 100 · 9 วัน 8 คืน</h1>
<p class="sub">27 มี.ค. – 4 เม.ย. {YEAR} · ลง KIX 18:30 · ฐานนัมบะ · 2 คน · พาส JR West Sanyo-San'in 7 วัน (28 มี.ค.–3 เม.ย.)</p>
<div class="chips">{chips}</div>
<div class="box"><b>อ่านก่อน:</b> เวลา ค่ารถ และที่เปิดปิดในหน้านี้เป็นค่าประมาณจากความรู้ทั่วไป ผมยังไม่ได้ตรวจตารางรถ ราคา หรือเวลาเปิดจริง วันบานอิงสถิติ JMA ไม่ใช่พยากรณ์ปี {YEAR} (ยังไม่ออก) ป้าย "Top 100" คือจุดในรายการ 日本さくら名所100選 ({nph} จุดในหน้านี้มีรูปประกอบ รูปมาจาก Wikimedia Commons ตามเครดิตใต้รูป)</div>
<h2>เส้นทางรวม</h2><div class="box">{svg_route()}<p class="sub">แผนผังคร่าว ๆ จากพิกัด ไม่ใช่แผนที่จริง เส้นประคือเส้นออกจากนัมบะ (N) ตัวเลขคือวันที่</p></div>
<h2>วันที่ไปเทียบกับวันบานเต็มที่</h2><div class="box">{svg_bloom()}<p class="sub">🔴 บานเต็มที่เฉลี่ย 30 ปี · 🟣 เฉลี่ย 10 ปีหลัง · ▼ วันที่ไป · แถบชมพู = ช่วงสวย (−3 ถึง +5 วันจากค่าเฉลี่ย)<br>ใช้สถานี JMA ที่ใกล้ที่สุดของแต่ละวัน ค่าเฉลี่ยในอดีตเลื่อนได้ปีละ 1–10 วัน ตัวอย่างโอซาก้าปี 2021–2026 บานเต็มที่ตั้งแต่ 27 มี.ค. ถึง 6 เม.ย.</p></div>
<h2>แต่ละวันหนักแค่ไหน</h2><div class="box">{svg_load()}<p class="sub">ชั่วโมงบนรถเป็นค่าประมาณคร่าว ๆ ไม่รวมเดินและรอ</p></div>
<h2>พาส JR West Sanyo-San'in 7 วัน</h2>
<div class="box"><p>ราคา ¥23,000 ตามหน้าของ JR West (หน้าระบุว่าข้อมูล ณ สิงหาคม 2024 ตรวจราคาปัจจุบันก่อนซื้อ) ใช้ชินคันเซ็นชินโอซาก้า–ฮากาตะ (รวม Nozomi/Mizuho ตามที่ผมอ่านจากหน้าพาส), JR สายคันไซ เกียวโต นารา วากายามะ และ Haruka</p><p><b>ไม่ครอบคลุม:</b> Kintetsu, Nankai, Hanshin/Hankyu, รถไฟใต้ดิน, โมโนเรล, รถบัสส่วนใหญ่ จึงมีค่ารถนอกพาสในวันที่ 3, 6, 8 และตอนเข้าออกสนามบิน</p><p>ที่นั่งชินคันเซ็นด้วยพาสต้องไปจองที่เคาน์เตอร์ JR (ฟรี) ก่อนขึ้น</p></div>
<h2>แผนรายวัน</h2>
{"".join(day_html(d) for d in DAYS)}
{emergency_html()}
<p class="sub">เครดิตรูปทั้งหมดดูที่ <a href="/credits.html">หน้าเครดิต</a> · สร้างโดย scripts/build_trip_page.py</p>
</main></body></html>'''
    out = ROOT / "trip"
    out.mkdir(exist_ok=True)
    (out / "sakura-top100-9d.html").write_text(page, encoding="utf-8")
    print("wrote trip/sakura-top100-9d.html", len(page) // 1024, "KB; stops with photo:", nph)


if __name__ == "__main__":
    main()
