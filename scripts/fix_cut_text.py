#!/usr/bin/env python3
"""One-off repair (safe to repeat): place titles that an old script cut in the middle of a word, "ม.ค." that lost its "ค." and a few English strings with Thai left in."""
import json, re, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from en_add import En; from en_hash import trh
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
T = {
 'fukuoka': {'away-yatsushiro': ('ยัตสึชิโระ (Yatsushiro): เมืองปราสาทริมทะเลทางใต้ของ Kumamoto', 'Yatsushiro: castle town by the sea, south of Kumamoto'),
  'away-okayama': ('โอคายามะ (Okayama): สวน Korakuen และปราสาทดำ Okayama', 'Okayama: Korakuen garden and the black Okayama Castle')},
 'nagoya': {'away-kanazawa': ('คานาซาวะ (Kanazawa): สวนเคนโรคุเอน ย่านโรงน้ำชา และตลาดโอมิโจะ', 'Kanazawa: Kenrokuen garden, teahouse district and Omicho Market'),
  'away-tsuruga': ('สึรุกะ (Tsuruga): เมืองท่าเก่าริมทะเลญี่ปุ่นและศาลเจ้า Kehi', 'Tsuruga: old port on the Sea of Japan and Kehi Shrine'),
  'away-kumano': ('คุมาโนะ (Kumano): เส้นทางแสวงบุญ Kumano Kodo และน้ำตก Nachi', 'Kumano: Kumano Kodo pilgrimage route and Nachi Falls')},
 'osaka': {'away-tsuruga': ('สึรุกะ (Tsuruga): เมืองท่าเก่า ตลาดปลาสดและศาลเจ้าเก่า', 'Tsuruga: old port with a fish market and historic shrines'),
  'away-wakayama': ('วากายามะ (Wakayama): เมืองปราสาท รถไฟแมว Tama-Densha และราเมน', 'Wakayama: castle town, the Tama-Densha cat train and ramen'),
  'away-kansai-airport': ('ท่าอากาศยานคันไซ (Kansai Airport): สนามบินบนเกาะเทียม นั่งตรงจาก Namba', 'Kansai Airport: airport on a man-made island, direct from Namba'),
  'away-yamaguchi': ('ยามางุจิ (Yamaguchi): เจดีย์ห้าชั้น Rurikoji และออนเซ็น Yuda', "Yamaguchi: Rurikoji's five-storey pagoda and Yuda Onsen")},
 'sendai': {'away-gala-yuzawa': ('กาลา ยุซาวะ (Gala Yuzawa): ลานสกีติดสถานีชินคันเซ็น', 'Gala Yuzawa: ski resort right at a Shinkansen station'),
  'away-kusatsu': ('คุซัตสึ (Kusatsu): เมืองออนเซ็นกับน้ำพุร้อนกลางเมือง Yubatake', 'Kusatsu: onsen town around the Yubatake hot spring'),
  'away-kawagoe': ('คาวาโกเอะ (Kawagoe): ถนนอาคารคุระสีดำและหอระฆัง Toki-no-Kane', 'Kawagoe: street of black kura warehouses and the Toki-no-Kane bell tower'),
  'away-kamakura': ('คามาคุระ (Kamakura): เมืองวัดริมทะเลและพระใหญ่ไดบุตสึ', 'Kamakura: seaside temple town and the Great Buddha'),
  'away-yokohama': ('โยโกฮาม่า (Yokohama): Minato Mirai จีนทาวน์ และพิพิธภัณฑ์คัพนู้ดเดิล', 'Yokohama: Minato Mirai, Chinatown and the Cup Noodles Museum'),
  'away-utsunomiya': ('อุตสึโนมิยะ (Utsunomiya): เมืองเกี๊ยวซ่า', 'Utsunomiya: the gyoza city'),
  'away-ichinoseki': ('อิจิโนเซกิ (Ichinoseki): หุบเขา Geibikei และมรดกโลก Hiraizumi', 'Ichinoseki: Geibikei Gorge and World Heritage Hiraizumi')},
}
MON = [(re.compile(r'(?<=\d) ม\. (?=20\d\d)'), ' ม.ค. '), (re.compile(r'(?<=/31) ม\.(?=\))'), ' ม.ค.')]
EXACT = {'approx: ใช้จุดบ่อน้ำแร่เป็นจุดอ้างอิง (ค': ('approx: ใช้จุดบ่อน้ำแร่เป็นจุดอ้างอิง', 'approx: uses the mineral spring as the reference point'),
 'approx: พิกัดกลางเกาะ (ไม่มีพิกัดชายหาดท': ('approx: พิกัดกลางเกาะ', 'approx: middle of the island'),
 'approx: จุดกลางย่านเดียวกับหลักที่ 2 (ไม': ('approx: จุดกลางย่านเดียวกับหลักที่ 2', 'approx: same district midpoint as point 2')}
EN = {'(ซันซัน商店街)': '', 'ซันซัน商店街 (Sansan Shotengai)': 'Sansan Shotengai (さんさん商店街)', ' (ล่องแก่งแม่น้ำโทเนะ)': '', '(ตม.)': '(immigration)', '(ชิซุโอกะสถานี)': '(静岡駅)',
 '%20ปลายทางรถไฟเตาถ่าน': '', '%20(ตลาดอาหารทะเลโอกะ)': ''}
n = 0
for h in ['fukuoka', 'nagoya', 'okinawa', 'osaka', 'sapporo', 'sendai', 'tokyo']:
    P = f'{R}/data/hub_{h}.json'; raw = open(P, encoding='utf8').read(); J = json.loads(raw); en = En(h); ch = 0
    def fix(s):
        global n
        o = s
        for rx, to in MON: s = rx.sub(to, s)
        e = en.get(o)
        if o in EXACT: s, e = EXACT[o]
        if 'ปลายทางรถไฟเตาถ่าน' in s and s.startswith('http'): s = s.replace('%20ปลายทางรถไฟเตาถ่าน', ''); e = s
        if e:
            e2 = re.sub(r'(\d) ม\.(?:ค\.)? (?=20\d\d)', r'\1 Jan ', e); e2 = e2.replace('11/17/24/31 ม.)', '11/17/24/31 Jan)')
            for a, b in EN.items(): e2 = e2.replace(a, b)
        if s != o or (e and e2 != e):
            n += 1
            if e: (en(s, e2) if not re.search("[\u0e01-\u0e4e]", e2) else print("still Thai:", e2[:200]))
        return s
    def walk(x):
        if isinstance(x, str): return fix(x) if len(x) > 1 else x
        if isinstance(x, list): return [walk(y) for y in x]
        if isinstance(x, dict): return {k: walk(v) for k, v in x.items()}
        return x
    J = walk(J)
    for m in J['hub']['mods']:
        if m['id'] in T.get(h, {}):
            th, e = T[h][m['id']]
            if m['title'] != th: m['title'] = th; n += 1
            en(th, e)
    out = json.dumps(J, ensure_ascii=False, separators=(',', ':') if '": ' not in raw[:2000] else (', ', ': ')) + ('\n' if raw.endswith('\n') else '')
    if out != raw: open(P, 'w', encoding='utf8').write(out)
    en.save()
print('changed', n)
