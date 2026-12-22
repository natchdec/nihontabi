"""Add `tb` ("area|keyword") to every eats item in data/hub_*.json (idempotent).

The app turns `tb` into a Tabelog search URL sorted by rating that the VISITOR opens.
We store NO Tabelog ratings/reviews (Tabelog terms forbid reuse). Area and keyword are
derived by rules from the item name + day area; they are NOT verified against Tabelog.
Items that are festival stalls etc. get no link.
"""
import glob, json, re, sys

HUB_DEFAULT = {"fukuoka": "福岡市", "nagoya": "名古屋市", "osaka": "大阪市", "sapporo": "札幌市", "sendai": "仙台市"}

# (regex, Japanese area) - first match wins, most specific first
PLACE = [
 (r"Dazaifu|ดาไซฟุ", "太宰府市"), (r"Mojiko|Kokura|Tanga|Kitakyushu", "北九州市"), (r"Karato|Shimonoseki", "下関市"),
 (r"Arita", "有田町"), (r"Takeo", "武雄市"), (r"Yobuko|Karatsu", "唐津市"), (r"Aso\b|Kusasenri", "阿蘇市"),
 (r"Kumamoto|Josaien", "熊本市"), (r"Kannawa|Beppu", "別府市"), (r"Yufuin|Yunotsubo|Kuju", "由布市"), (r"Oita", "大分市"),
 (r"Saga\b", "佐賀市"), (r"Yanagawa", "柳川市"), (r"Hita\b|Mameda|Ukai", "日田市"), (r"Nagasaki|Shianbashi", "長崎市"),
 (r"Sasebo|Huis Ten", "佐世保市"), (r"Ureshino", "嬉野市"), (r"Itoshima|Shiraito|Futamigaura", "糸島市"),
 (r"Nokonoshima|Momochi|Hawks|Hakata|ฮากาตะ|Nakasu|Tenjin|Ohori|Yakuin|Canal City|Kawabata|Fukuoka", "福岡市"),
 (r"Ghibli|Aichi Expo|Nagakute|Fujigaoka|LEGOLAND|Kinjofuto", "名古屋市"), (r"Centrair", "常滑市", True),
 (r"Ise\b|Oharai|Akafuku|伊勢", "伊勢市"), (r"Toba", "鳥羽市"), (r"Ogimachi|Shirakawa-go|Gassho|กัสโช", "白川村"),
 (r"Kanazawa|Omicho", "金沢市"), (r"Toyama|Kurobe|Tateyama|Murodo", "富山市"), (r"Kamikochi|Kappabashi", "松本市"),
 (r"Takayama|ทาคายามะ|Sanmachi|ฮิดะ", "高山市"), (r"Kuwana|Nabana", "桑名市"), (r"Korankei|Asuke|Toyota|โกเฮโมจิ", "豊田市"),
 (r"Magome", "中津川市"), (r"Tsumago", "南木曽町"), (r"Inuyama", "犬山市"), (r"Gifu|Yanagase|Kawaramachi|Ayu", "岐阜市"),
 (r"Gujo", "郡上市"), (r"Hikone|Omi|Funazushi|Castle Road|Ibuki|Mandokoro|Tsurukian|Sennaritei", "彦根市"),
 (r"Nagoya|Sakae|Osu\b|Atsuta|Kinshachi|นาโกย่า", "名古屋市"),
 (r"Himeji|姫路", "姫路市"), (r"Sannomiya|Kobe|Nankinmachi|Arima", "神戸市"), (r"Nara\b|Naramachi|Nakatanidou|Hirasou", "奈良市"),
 (r"Koya|Senjuinbashi|โคยะ", "高野町"), (r"Kibune|Kurama", "京都市"), (r"Otsu", "大津市"),
 (r"Uji\b|Nakamura Tokichi", "宇治市"),
 (r"Nishiki|Pontocho|Gion|Shijo|Nanzen|Philosopher|Tofuku|Fushimi|Arashiyama|Togetsukyo|Ninenzaka|Yasaka|Shirakawa|Kyoto|Higashiyama", "京都市"),
 (r"Wakayama|Kishu|วากายามะ", "和歌山市"), (r"Koriyama|โคริยามะ", "大和郡山市"), (r"Himeji", "姫路市"), (r"Shirahama|Toretore", "白浜町"), (r"Awaji", "淡路市"), (r"Okayama|Kurashiki|Kibi", "岡山市"),
 (r"Miyajima|Momiji", "廿日市市"), (r"Hiroshima", "広島市"), (r"Kinosaki|Matsuba|Tajima|Onsen Tamago", "豊岡市"),
 (r"Kishiwada", "岸和田市"), (r"KIX|Kansai Airport", "泉佐野市", True),
 (r"Dotonbori|Namba|นัมบะ|โอซาก้า|Umeda|Tenma|Nakanoshima|Tenjinbashi|Kuromon|Hozenji|Osaka|Hanshin|Hankyu|Takimi", "大阪市"),
 (r"Hakodate", "函館市"), (r"Noboribetsu|Gokuraku", "登別市"), (r"Jozankei", "札幌市"), (r"Asahidake|Higashikawa", "東川町"),
 (r"Asahikawa", "旭川市"), (r"Biei", "美瑛町"), (r"Niseko|Kutchan", "倶知安町"), (r"Otaru|Sakaimachi|LeTAO|Sankaku", "小樽市"),
 (r"Yoichi|Nikka", "余市町"), (r"Furano", "富良野市"), (r"Toyako|Toya\b|Lake Hill|Showa", "洞爺湖町"),
 (r"CTS|Chitose", "千歳市", True),
 (r"Sapporo|Stellar|Susukino|Odori|Nijo|นิโจ|Maruyama|Moiwa|Nakajima", "札幌市"),
 (r"Yamadera|Yamagata|Zao Onsen|Okama", "山形市"), (r"Togatta|Zao \(Miyagi\)", "蔵王町"), (r"Matsushima", "松島町"),
 (r"Naruko|Kokeshi", "大崎市"), (r"Towada|Oirase|Himemasu", "十和田市"), (r"Hachinohe", "八戸市"),
 (r"Hiraizumi|Ichinoseki|Chusonji", "平泉町"), (r"Kakunodate", "仙北市"), (r"Akita|Kiritanpo|Hatahata", "秋田市"),
 (r"Hirosaki", "弘前市"), (r"Aizu|Ouchi-juku|Kitakata", "会津若松市"), (r"Yonezawa|Uesugi", "米沢市"),
 (r"Shiroishi|Umen", "白石市"), (r"SDJ", "名取市", True), (r"Sendai|Gyutan|Kokubuncho|Asaichi", "仙台市"),
]
# (regex, keyword) - first match wins
KW = [
 (r"ราเมงเย็น|冷やし", "冷やしラーメン"), (r"มิโสะคัตสึ|miso.?katsu", "味噌カツ"), (r"ปีกไก่|手羽先|yamachan", "手羽先"),
 (r"Asahikawa Ramen Village|ラーメン村", "ラーメン"), (r"ฮิตสึมาบูชิ|hitsumabushi", "ひつまぶし"),
 (r"Motsunabe", "もつ鍋"), (r"mentaiko|เมนไทโกะ|ไข่ปลาคอด|ปลาไข่ cod", "明太子"), (r"Mizutaki", "水炊き"),
 (r"goma-saba|ปลาแมคเคอเรล", "ごまさば"), (r"Yatai", "屋台"), (r"Umegae|梅ヶ枝", "梅ヶ枝餅"),
 (r"Yaki-curry", "焼きカレー"), (r"Fugu|ปักเป้า", "ふぐ"), (r"Kokura gyoza|gyoza", "餃子"), (r"yaki-udon", "焼うどん"),
 (r"ikizukuri|ปลาหมึก", "イカ"), (r"Karatsu burger|Sasebo Burger", "バーガー"), (r"Akaushi|วัวแดง", "あか牛"),
 (r"basashi|เนื้อม้า", "馬刺し"), (r"renkon|karashi", "辛子蓮根"), (r"Jigoku-mushi", "地獄蒸し"), (r"Toriten|鶏天", "とり天"),
 (r"Saga beef|Saga-gyu", "佐賀牛"), (r"Unagi|ปลาไหล", "うなぎ"), (r"Champon|Sara udon|ちゃんぽん", "ちゃんぽん"),
 (r"Toruko|Turkish", "トルコライス"), (r"Castella", "カステラ"), (r"Kakuni", "角煮まん"), (r"Dutch pancake", "パンケーキ"),
 (r"โซเมน|somen", "そうめん"), (r"Yudofu|ยูโดฟุ|เต้าหู้ต้ม|湯豆腐", "湯豆腐"), (r"Bungo", "豊後牛"),
 (r"Ogura|Komeda|コメダ", "コメダ珈琲"), (r"Sekai no|Furaibo", "手羽先"),
 (r"Matsuba-gani|ปูหิมะ", "松葉ガニ"), (r"Tajima Beef|但馬牛", "但馬牛"), (r"Kobe beef", "神戸牛"), (r"ฮิดะ|Hida", "飛騨牛"),
 (r"Omi Niku|近江牛|Omi \(", "近江牛"), (r"Wagyu|Tajima", "和牛"), (r"takoyaki|ทาโกยากิ|ทาโกะยากิ|たこ焼", "たこ焼き"),
 (r"okonomiyaki|โอโคโนมิยากิ|お好み焼", "お好み焼き"), (r"kushikatsu|คุชิคัตสึ", "串カツ"), (r"oden|おでん", "おでん"),
 (r"kakigori", "かき氷"), (r"Nakatanidou|yomogi", "よもぎ餅"), (r"kakinoha|柿の葉", "柿の葉寿司"), (r"Chagayu|ข้าวต้มชา", "茶粥"),
 (r"tansan sembei", "せんべい"), (r"Ekisoba|えきそば", "駅そば"), (r"Barazushi|ばら寿司", "ばら寿司"), (r"Kibi Dango|きびだんご", "きびだんご"),
 (r"Demi-katsu", "デミカツ丼"), (r"Momiji Manju|もみじ饅頭", "もみじ饅頭"), (r"oyster|หอยนางรม|牡蠣|หอยย่าง", "牡蠣"),
 (r"Umeboshi|Mikan", "梅干し"), (r"Toretore|Seafood Bowl|Kaisen|海鮮|ข้าวหน้าอาหารทะเล", "海鮮丼"),
 (r"Shojin|ซุปเจ|精進", "精進料理"), (r"Kinpaku|金箔", "金箔ソフトクリーム"),
 (r"Wakayama Ramen|和歌山ラーメン", "和歌山ラーメン"), (r"Hakata.*ramen|ทงคตสึ|Tonkotsu", "博多ラーメン"),
 (r"Kumamoto ramen", "熊本ラーメン"), (r"ทาคายามะ.*ราเมง|ราเมงทาคายามะ|高山ラーメン", "高山ラーメン"),
 (r"Miso Ramen|ราเมงมิโซะ", "味噌ラーメン"), (r"ราเมงเกลือ|塩ラーメン", "塩ラーメン"),
 (r"ราเมง|ramen|ラーメン", "ラーメン"), (r"Soup Curry|ซุปคารี|ซุปแกง|スープカレー", "スープカレー"),
 (r"Omelette Curry|オムカレー", "オムカレー"), (r"curry", "カレー"), (r"Genghis|จิงกิส|ジンギスカン", "ジンギスカン"),
 (r"Gyutan|ลิ้นวัว|牛たん", "牛タン"), (r"sasakama|ซาซะคามะ|笹かま", "笹かま"), (r"ซุนดะ|zunda|ずんだ", "ずんだ"),
 (r"kiritanpo|คิริตันโปะ|きりたんぽ", "きりたんぽ"), (r"Inaniwa|稲庭", "稲庭うどん"), (r"โอยาโกะ|Hinai|比内", "比内地鶏"),
 (r"Kitakata", "喜多方ラーメン"), (r"ซอสคัตสึ|ソースカツ", "ソースカツ丼"), (r"โคซุยู|こづゆ", "こづゆ"),
 (r"Apple Pie|พายแอปเปิล", "アップルパイ"), (r"โคนยาคุ|こんにゃく", "こんにゃく"), (r"อุด้ง|udon|うどん", "うどん"),
 (r"โซบะ|soba", "蕎麦"), (r"ซูชิ|sushi", "寿司"), (r"Kaga-yasai", "加賀野菜"), (r"Onsen Tamago|Purin|プリン", "プリン"),
 (r"Yakitori", "焼き鳥"), (r"อิซากายะ|Izakaya|สาเก", "居酒屋"), (r"ซอฟต์ครีม|Soft Cream|ไอศกรีม|ice cream|นมสด", "ソフトクリーム"),
 (r"โมจิ|mochi|餅|ดังโงะ|dango|団子", "和菓子"), (r"วางาชิ|wagashi|ขนมชา|ชามัทฉะ|Matcha|ชาเขียว", "抹茶"),
 (r"Nakamura Tokichi", "中村藤吉"), (r"Kurigintsu|คูริคินตง|เกาลัด", "栗きんとん"), (r"ayu|ปลา Ayu|鮎", "鮎"), (r"funazushi|鮒", "鮒ずし"),
 (r"เนื้อ|beef|ข้าวหน้าเนื้อ", "焼肉"), (r"ไก่", "鶏料理"), (r"หม้อไฟ|nabe|ซุปเนื้อ", "鍋"),
 (r"ปลาน้ำจืด", "川魚"), (r"อาหารทะเล|ซีฟู้ด|seafood", "海鮮"), (r"คาเฟ่|cafe|café|กาแฟ", "カフェ"), (r"ขนม|พุดดิ้ง|พาย|bread|เบเกอรี่", "スイーツ"),
]
SKIP = r"เทศกาล|ซุ้ม|แผง|Fest|Fiesta|งานพลุ|วันพลุ|ตลาดคริสต์มาส|ในงาน|Rest House|ที่โรงแรม|ร้านโรงแรม|ออนเซ็นโรงแรม|ที่ออนเซ็นโรงแรม|ข้าวกล่อง|เบนโตะ/ของกินขึ้นเรือ|ของกินเล่นที่หมู่บ้านจิ้งจอก|ร้านที่โรงแรม"
JP = re.compile(r"[぀-ヿ一-鿿][぀-ヿー・一-鿿 ]+")
GENERIC_JP = {"和菓子", "海鮮丼", "餃子"}


def _place(text, is_name):
    best = None
    for ent in PLACE:
        rx, jp = ent[0], ent[1]
        if len(ent) > 2 and not is_name:
            continue
        m = re.search(rx, text or "")
        if m and (best is None or m.start() < best[0]):
            best = (m.start(), jp)
    return best[1] if best else None


def resolve(name, day_area, hub):
    if re.search(SKIP, name):
        return None
    area = _place(name, True) or _place(day_area, False) or HUB_DEFAULT[hub]
    kw = ""
    m = JP.search(name)
    if m and len(m.group(0).strip()) >= 3:
        kw = m.group(0).strip()
        for suf in ("本店", "本館", " 本店"):
            kw = kw.replace(suf, "").strip()
    if not kw:
        for rx, k in KW:
            if re.search(rx, name, re.I):
                kw = k; break
    return area + "|" + kw


def main():
    stats = {}
    for f in sorted(glob.glob("data/hub_*.json")):
        hub = re.search(r"hub_(\w+)\.json", f).group(1)
        if hub not in HUB_DEFAULT:
            continue
        doc = json.load(open(f, encoding="utf-8"))
        tot = lk = nokw = 0
        for p in doc["hub"]["plans"]:
            for d in p.get("days", []):
                for e in d.get("eats", []):
                    tot += 1
                    if p["id"].startswith("osaka-sk9-"):
                        if "tb" in e:      # set by build_sakura_plan.TB (curated)
                            lk += 1
                            continue
                    else:
                        e.pop("tb", None)
                    r = resolve(e["name"], d.get("area", ""), hub)
                    if r:
                        e["tb"] = r; lk += 1
                        if r.endswith("|"):
                            nokw += 1
        open(f, "w", encoding="utf-8").write(json.dumps(doc, ensure_ascii=False, separators=(",", ":")))
        stats[hub] = (tot, lk, nokw)
    for h, s in stats.items():
        print(h, "eats", s[0], "linked", s[1], "area-only", s[2])


if __name__ == "__main__":
    main()
