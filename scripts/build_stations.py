#!/usr/bin/env python3
"""Railway stations and lines for "My hotel" (data/stations.json).
Sources: MLIT National Land Numerical Information, railway data N02 (positions, lines) and Wikidata (English names, CC0).
  python3 scripts/build_stations.py <N02-24_GML.zip> <wikidata stations json> <wikidata lines json>
Kept: stations within 3 km of a place in any plan, or within 25 km of a base city. Shinkansen lines carry k=1."""
import collections, glob, json, math, re, sys, unicodedata, zipfile
z = zipfile.ZipFile(sys.argv[1]); F = json.loads(z.read([n for n in z.namelist() if n.startswith("UTF-8/") and n.endswith("Station.geojson")][0]).decode())["features"]
WS = [b for f in sys.argv[2].split(",") for b in json.load(open(f))["results"]["bindings"]]; WL = json.load(open(sys.argv[3]))["results"]["bindings"]
plain = lambda s: unicodedata.normalize("NFKD", s.replace("ō", "o").replace("Ō", "O").replace("–", "-").replace("‐", "-").replace("’", "'")).encode("ascii", "ignore").decode().replace("  ", " ").strip()
km = lambda a, b, c, d: math.hypot((a - c) * 111.2, (b - d) * 111.2 * math.cos(math.radians(a)))
# ---- places in plans
pts = set()
def walk(o):
    if isinstance(o, dict):
        m = re.match(r"^\s*(-?\d+\.?\d*),\s*(-?\d+\.?\d*)", o["gps"]) if isinstance(o.get("gps"), str) else None
        if m: pts.add((round(float(m[1]), 3), round(float(m[2]), 3)))
        for v in o.values(): walk(v)
    elif isinstance(o, list):
        for v in o: walk(v)
for f in glob.glob("data/hub_*.json") + ["data/modules.json", "data/plans.json"]: walk(json.load(open(f)))
CITY = [(35.681, 139.767), (34.702, 135.496), (35.171, 136.882), (33.590, 130.421), (43.068, 141.351), (38.260, 140.882), (26.212, 127.679), (35.011, 135.768), (34.690, 135.195), (34.394, 132.476)]
grid = collections.defaultdict(list)
for a, b in pts: grid[int(a * 20), int(b * 20)].append((a, b))
near = lambda a, b: any(km(a, b, *p) <= 3 for i in (-1, 0, 1) for j in (-1, 0, 1) for p in grid.get((int(a * 20) + i, int(b * 20) + j), [])) or any(km(a, b, *c) <= 25 for c in CITY)
# ---- names of companies and lines
OP = dict(x.split("=") for x in """東京地下鉄=Tokyo Metro|東京都=Toei|大阪市高速電気軌道=Osaka Metro|京都市=Kyoto Subway|名古屋市=Nagoya Subway|札幌市=Sapporo Subway|仙台市=Sendai Subway|福岡市=Fukuoka Subway|神戸市=Kobe Subway|横浜市=Yokohama Subway|名古屋鉄道=Meitetsu|近畿日本鉄道=Kintetsu|阪急電鉄=Hankyu|阪神電気鉄道=Hanshin|京阪電気鉄道=Keihan|南海電気鉄道=Nankai|西日本鉄道=Nishitetsu|東武鉄道=Tobu|西武鉄道=Seibu|小田急電鉄=Odakyu|京王電鉄=Keio|東急電鉄=Tokyu|京成電鉄=Keisei|京浜急行電鉄=Keikyu|相模鉄道=Sotetsu|広島電鉄=Hiroden|熊本市=Kumamoto Tram|鹿児島市=Kagoshima Tram|長崎電気軌道=Nagasaki Tram|函館市=Hakodate Tram|一般社団法人札幌市交通事業振興公社=Sapporo Streetcar|伊予鉄道=Iyotetsu|高松琴平電気鉄道=Kotoden|岡山電気軌道=Okaden|阪堺電気軌道=Hankai Tram|京福電気鉄道=Randen|叡山電鉄=Eizan|富山地方鉄道=Toyama Chiho|北陸鉄道=Hokuriku Railroad|豊橋鉄道=Toyotetsu|山陽電気鉄道=Sanyo Electric|神戸電鉄=Shintetsu|北大阪急行電鉄=Kita-Osaka Kyuko|WILLER　TRAINS=Kyoto Tango|小田急箱根=Hakone Tozan|富士山麓電気鉄道=Fujikyu|長野電鉄=Nagaden|弘南鉄道=Konan|えちぜん鉄道=Echizen|近江鉄道=Ohmi|島原鉄道=Shimabara|秩父鉄道=Chichibu|大阪モノレール=Osaka Monorail|熊本電気鉄道=Kumaden|伊豆箱根鉄道=Izuhakone|平成筑豊鉄道=Heichiku|四日市あすなろう鉄道=Asunarou|福島交通=Fukushima Kotsu|静岡鉄道=Shizutetsu|福井鉄道=Fukutetsu|神戸新交通=Kobe New Transit""".split("|"))
JR = {"東日本旅客鉄道", "西日本旅客鉄道", "東海旅客鉄道", "九州旅客鉄道", "北海道旅客鉄道", "四国旅客鉄道"}
CORE = dict(x.split("=") for x in """東北線=Tohoku Main|鹿児島線=Kagoshima Main|山陽線=Sanyo Main|東海道線=Tokaido Main|函館線=Hakodate Main|中央線=Chuo|山陰線=San-in Main|大江戸線=Oedo|奥羽線=Ou Main|荒川線=Arakawa (Sakura Tram)|天神大牟田線=Tenjin-Omuta|日豊線=Nippo Main|丸ノ内線=Marunouchi|丸ノ内線分岐線=Marunouchi Branch|名古屋本線=Nagoya Main|日比谷線=Hibiya|大阪線=Osaka|御堂筋線=Midosuji|東山線=Higashiyama|名古屋線=Nagoya|京都線=Kyoto|東西線=Tozai|南北線=Namboku|銀座線=Ginza|紀勢線=Kisei Main|有楽町線=Yurakucho|三田線=Mita|豊肥線=Hohi Main|千代田線=Chiyoda|室蘭線=Muroran Main|久大線=Kyudai Main|谷町線=Tanimachi|浅草線=Asakusa|湯の川線=Yunokawa|名城線=Meijo|名港線=Meiko|鶴舞線=Tsurumai|桜通線=Sakura-dori|神戸線=Kobe|宝塚線=Takarazuka|千日前線=Sennichimae|半蔵門線=Hanzomon|新宿線=Shinjuku|長堀鶴見緑地線=Nagahori Tsurumi-ryokuchi|空港線=Airport|東田本線=Azumada Main|根室線=Nemuro Main|長崎線=Nagasaki Main|山鼻線=Yamahana|山鼻西線=Yamahana-Nishi|七隈線=Nanakuma|箱崎線=Hakozaki|四つ橋線=Yotsubashi|副都心線=Fukutoshin|堺筋線=Sakaisuji|今里筋線=Imazatosuji|橿原線=Kashihara|総武線=Sobu|釧網線=Senmo Main|瀬戸線=Seto|吉野線=Yoshino|志摩線=Shima|貝塚線=Kaizuka|石北線=Sekihoku Main|河和線=Kowa|常滑線=Tokoname|湯の山線=Yunoyama|南大阪線=Minami-Osaka|各務原線=Kakamigahara|筑豊線=Chikuho Main|信越線=Shin-etsu Main|宗谷線=Soya Main|蒲郡線=Gamagori|高山線=Takayama Main|犬山線=Inuyama|鳥羽線=Toba|田原本線=Tawaramoto|1条線=Ichijo|都心線=Toshin|北陸線=Hokuriku Main|羽越線=Uetsu Main|三河線=Mikawa|豊川線=Toyokawa|生駒線=Ikoma|難波線=Namba|西神線=Seishin|太宰府線=Dazaifu|広見線=Hiromi|久里浜線=Kurihama|大師線=Daishi|河口湖線=Kawaguchiko|大月線=Otsuki|本線=Main|宝来・谷地頭線=Horai-Yachigashira|関西線=Kansai Main|札沼線=Sassho (Gakuen Toshi)|片町線=Gakkentoshi|福知山線=Takarazuka (Fukuchiyama)|湖西線=Kosei|桜島線=Yumesaki|桜井線=Manyo-Mahoroba (Sakurai)|山手線=Yamanote|奈良線=Nara|西神延伸線=Seishin Extension|北神線=Hokushin|山田線=Yamada|天理線=Tenri|信貴線=Shigi|けいはんな線=Keihanna|伊丹線=Itami|京津線=Keishin|石山坂本線=Ishiyama-Sakamoto|鴨東線=Oto|交野線=Katano|宇治線=Uji|中之島線=Nakanoshima|武庫川線=Mukogawa|阪神なんば線=Namba|神戸高速線=Kobe Kosoku|汐見橋線=Shiomibashi|高野線=Koya|南海本線=Nankai Main|高師浜線=Takashinohama|加太線=Kada|多奈川線=Tanagawa|津島線=Tsushima|尾西線=Bisai|小牧線=Komaki|築港線=Chikko|竹鼻線=Takehana|羽島線=Hashima|西尾線=Nishio|豊田線=Toyota|知多新線=Chita New|上飯田線=Kamiiida|日本海ひすいライン=Hisui|仙石線=Senseki|仙山線=Senzan|千歳線=Chitose|海岸線=Kaigan|京阪本線=Keihan Main|多摩川線=Tamagawa|池上線=Ikegami|大井町線=Oimachi|世田谷線=Setagaya|こどもの国線=Kodomonokuni|東急新横浜線=Shin-yokohama|相鉄新横浜線=Shin-yokohama|逗子線=Zushi|金沢線=Kanazawa|千葉線=Chiba|千原線=Chihara|松戸線=Matsudo|豊島線=Toshima|有楽町線(西武)=Yurakucho|狭山線=Sayama|国分寺線=Kokubunji|多摩湖線=Tamako|山口線(西武)=Yamaguchi|西武園線=Seibuen|西武有楽町線=Seibu Yurakucho|大師線(東武)=Daishi|野田線=Urban Park|越生線=Ogose|競馬場線=Keibajo|動物園線=Dobutsuen|武蔵野線=Musashino|埼京線=Saikyo|横浜線=Yokohama|鶴見線=Tsurumi|相模線=Sagami|筑肥線=Chikuhi|大森線=Omori|日高線=Hidaka|道明寺線=Domyoji|長野線=Nagano|富山駅南北接続線=Toyama Station Link""".split("|"))
WHOLE = dict(x.split("=") for x in """東京モノレール/東京モノレール羽田線=Tokyo Monorail|ゆりかもめ/東京臨海新交通臨海線=Yurikamome|東京都/日暮里・舎人ライナー=Nippori-Toneri Liner|東京臨海高速鉄道/臨海副都心線=Rinkai Line|首都圏新都市鉄道/常磐新線=Tsukuba Express|横浜高速鉄道/みなとみらい21線=Minatomirai Line|名古屋臨海高速鉄道/西名古屋港線=Aonami Line|愛知高速交通/東部丘陵線=Linimo|舞浜リゾートライン/ディズニーリゾートライン=Disney Resort Line|沖縄都市モノレール/沖縄都市モノレール線=Yui Rail|大阪市高速電気軌道/南港ポートタウン線=Osaka Metro Nanko Port Town (New Tram)|大阪モノレール/国際文化公園都市モノレール線(彩都線)=Osaka Monorail Saito Line|大阪モノレール/大阪モノレール線=Osaka Monorail|鞍馬寺/鞍馬山鋼索鉄道=Kurama-dera Cable|御岳登山鉄道/ケーブルカー=Mitake Cable Car|高尾登山電鉄/高尾鋼索線=Takao Cable Car|立山黒部貫光/鋼索線=Tateyama Cable Car|札幌市/東豊線=Sapporo Subway Toho Line|江ノ島電鉄/江ノ島電鉄線=Enoden|嵯峨野観光鉄道/嵯峨野観光線=Sagano Scenic Railway|泉北高速鉄道/泉北高速鉄道線=Semboku Line|神戸市/山手線=Kobe Subway Yamate Line|小田急箱根/鉄道線=Hakone Tozan Railway|小田急箱根/鋼索線=Hakone Tozan Cable Car|南海電気鉄道/鋼索線=Koyasan Cable Car|南海電気鉄道/南海本線=Nankai Main Line|京阪電気鉄道/京阪本線=Keihan Main Line|京福電気鉄道/嵐山本線=Randen Arashiyama Line|京福電気鉄道/北野線=Randen Kitano Line|阪神電気鉄道/本線=Hanshin Main Line|京成電鉄/成田空港線=Keisei Narita Sky Access|東武鉄道/伊勢崎線=Tobu Skytree/Isesaki Line|東武鉄道/東上本線=Tobu Tojo Line|熊本市/幹線=Kumamoto Tram Main Line|伊予鉄道/城南線=Iyotetsu Tram Jonan Line|新京成電鉄/新京成線=Keisei Matsudo Line|黒部峡谷鉄道/本線=Kurobe Gorge Railway|西日本鉄道/甘木線=Nishitetsu Amagi Line|静岡鉄道/静岡清水線=Shizutetsu Shizuoka-Shimizu Line|西武鉄道/西武有楽町線=Seibu Yurakucho Line|岳南電車/岳南鉄道線=Gakunan Line|皿倉登山鉄道/帆柱ケーブル線=Sarakurayama Cable Car|三岐鉄道/近鉄連絡線=Sangi Line|鹿児島市/第一期線=Kagoshima Tram Line 1|鹿児島市/第二期線=Kagoshima Tram Line 2|京福電気鉄道/鋼索線=Eizan Cable Car|近畿日本鉄道/生駒鋼索線=Ikoma Cable Car|近畿日本鉄道/西信貴鋼索線=Nishi-Shigi Cable Car""".split("|"))
wl = {}
for b in WL: wl.setdefault(b["ja"]["value"], plain(b["en"]["value"]))
unk = collections.Counter()
def line_en(op, ln, kind):
    if op + "/" + ln in WHOLE: return WHOLE[op + "/" + ln]
    core = re.sub(r"^\d+号線", "", ln); core = re.sub(r"^[（(](.*)[)）]$", r"\1", core) or ln; o = "JR" if op in JR else OP.get(op, "")
    if ln in ("1号線", "3号線", "4号線") and op == "横浜市": return "Yokohama Subway " + ("Green" if ln == "4号線" else "Blue") + " Line"
    if core in CORE and (o or kind != "1"): return (o + " " + CORE[core] + " Line").strip().replace("JR Hokuriku Main Line Line", "JR Hokuriku Main Line")
    e = wl.get(ln) or wl.get(op + ln) or next((v for k, v in wl.items() if k.startswith(op[:2]) and k.endswith(ln)), "")
    if not e: unk[op + "/" + ln] += 1; e = ln
    if o and o != "JR" and not re.search(r"\b" + re.escape(o.split()[0]) + r"\b", e, re.I): e = o + " " + e
    if o == "JR" and "Shinkansen" not in e and not e.startswith("JR"): e = "JR " + e
    return e
# ---- through services riders see as one line; the registry splits them. Station names must exist or the build stops.
SERV = {
 "JR Yamanote Line": "東京 有楽町 新橋 浜松町 田町 高輪ゲートウェイ 品川 大崎 五反田 目黒 恵比寿 渋谷 原宿 代々木 新宿 新大久保 高田馬場 目白 池袋 大塚 巣鴨 駒込 田端 西日暮里 日暮里 鶯谷 上野 御徒町 秋葉原 神田",
 "JR Keihin-Tohoku Line": "大宮 さいたま新都心 与野 北浦和 浦和 南浦和 蕨 西川口 川口 赤羽 東十条 王子 上中里 田端 西日暮里 日暮里 鶯谷 上野 御徒町 秋葉原 神田 東京 有楽町 新橋 浜松町 田町 高輪ゲートウェイ 品川 大井町 大森 蒲田 川崎 鶴見 新子安 東神奈川 横浜",
 "JR Chuo Line (Rapid)": "東京 神田 御茶ノ水 四ツ谷 新宿 中野 高円寺 阿佐ケ谷 荻窪 西荻窪 吉祥寺 三鷹 武蔵境 東小金井 武蔵小金井 国分寺 西国分寺 国立 立川 日野 豊田 八王子 西八王子 高尾",
 "JR Chuo-Sobu Line (Local)": "三鷹 吉祥寺 西荻窪 荻窪 阿佐ケ谷 高円寺 中野 東中野 大久保 新宿 代々木 千駄ケ谷 信濃町 四ツ谷 市ケ谷 飯田橋 水道橋 御茶ノ水 秋葉原 浅草橋 両国 錦糸町 亀戸 平井 新小岩 小岩 市川 本八幡 下総中山 西船橋 船橋 津田沼 幕張 稲毛 千葉",
 "JR Saikyo Line": "大崎 恵比寿 渋谷 新宿 池袋 板橋 十条 赤羽 北赤羽 浮間舟渡 戸田公園 武蔵浦和 大宮",
 "JR Yokosuka Line": "東京 新橋 品川 西大井 武蔵小杉 新川崎 横浜 保土ケ谷 東戸塚 戸塚 大船 北鎌倉 鎌倉 逗子",
 "JR Osaka Loop Line": "大阪 福島 野田 西九条 弁天町 大正 芦原橋 今宮 新今宮 天王寺 寺田町 桃谷 鶴橋 玉造 森ノ宮 大阪城公園 京橋 桜ノ宮 天満",
 "JR Kyoto/Kobe Line (Special Rapid)": "米原 彦根 能登川 近江八幡 野洲 守山 草津 南草津 石山 大津 山科 京都 高槻 新大阪 大阪 尼崎 芦屋 三ノ宮 神戸 明石 西明石 加古川 姫路",
 "JR Kyoto/Kobe Line (Local)": "京都 西大路 桂川 向日町 長岡京 山崎 島本 高槻 摂津富田 茨木 千里丘 岸辺 吹田 東淀川 新大阪 大阪 塚本 尼崎 立花 甲子園口 西宮 さくら夙川 芦屋 甲南山手 摂津本山 住吉 六甲道 摩耶 灘 三ノ宮 元町 神戸 兵庫 新長田 鷹取 須磨海浜公園 須磨 塩屋 垂水 舞子 朝霧 明石 西明石",
 "JR Yamatoji Rapid": "大阪 福島 西九条 弁天町 大正 新今宮 天王寺 久宝寺 王寺 法隆寺 大和小泉 郡山 奈良",
 "JR Kansai Airport / Kishuji Rapid": "大阪 福島 西九条 弁天町 大正 新今宮 天王寺 堺市 三国ケ丘 鳳 和泉府中 東岸和田 熊取 日根野 りんくうタウン 関西空港",
 "Kintetsu Nara Line": "大阪難波 近鉄日本橋 大阪上本町 鶴橋 布施 河内小阪 東花園 石切 生駒 学園前 大和西大寺 新大宮 近鉄奈良",
 "Kintetsu Kyoto-Nara Line": "京都 東寺 竹田 近鉄丹波橋 桃山御陵前 新田辺 高の原 大和西大寺 新大宮 近鉄奈良",
 "Keihan Main Line": "出町柳 神宮丸太町 三条",
 "Hankyu Kyoto Line": "大阪梅田 十三 淡路 茨木市 高槻市 長岡天神 桂 西院 大宮 烏丸 京都河原町",
 "Hankyu Kobe Line": "大阪梅田 十三 塚口 西宮北口 夙川 岡本 六甲 王子公園 春日野道 神戸三宮",
 "Hankyu Takarazuka Line": "大阪梅田 十三 豊中 石橋阪大前 川西能勢口 宝塚",
 "Nankai Airport Express": "難波 新今宮 天下茶屋 堺 羽衣 泉大津 岸和田 貝塚 泉佐野 りんくうタウン 関西空港",
 "Nankai Koya Line": "難波 新今宮 天下茶屋 堺東 三国ヶ丘 中百舌鳥 北野田 金剛 河内長野 林間田園都市 橋本 学文路 九度山 高野下 極楽橋",
 "Meitetsu Airport Line": "名鉄岐阜 名鉄一宮 名鉄名古屋 金山 神宮前 太田川 常滑 中部国際空港",
}
SVN = {q for v in SERV.values() for n in v.split() for q in (n, n.replace("ケ", "ヶ"), n.replace("ヶ", "ケ"))}
# ---- stations
wd = collections.defaultdict(list); seen = set()
for b in WS:
    if b["s"]["value"] in seen or "en" not in b: continue
    seen.add(b["s"]["value"]); m = re.match(r"Point\(([-\d.]+) ([-\d.]+)\)", b["c"]["value"])
    if not m: continue
    n = lambda s: re.sub(r"[ヶケ]", "ケ", re.sub(r"\s*[（(].*$", "", s)); nm = n(b["ja"]["value"])
    for k in {nm, re.sub(r"(駅|停留場|停留所|電停)$", "", nm)}: wd[k].append((float(m[2]), float(m[1]), plain(re.sub(r"\s*\(.*$", "", b["en"]["value"]))))
G = {}; lines = {}; noen = 0
for f in F:
    p = f["properties"]; c = f["geometry"]["coordinates"]; x = c[len(c) // 2]; g = G.setdefault(p["N02_005g"], {"p": [], "n": collections.Counter(), "l": set()})
    g["p"].append((x[1], x[0])); g["n"][p["N02_005"]] += 1; g["l"].add((p["N02_004"], p["N02_003"], "1" if "新幹線" in p["N02_003"] else ""))
out = []; byname = collections.defaultdict(list)
for g in G.values():
    a = sum(q[0] for q in g["p"]) / len(g["p"]); b = sum(q[1] for q in g["p"]) / len(g["p"])
    if not near(a, b) and not (set(g["n"]) & SVN and any(km(a, b, *c) <= 90 for c in CITY)): continue
    ja = g["n"].most_common(1)[0][0]; c = sorted((km(a, b, w[0], w[1]), w[2]) for w in wd.get(re.sub(r"[ヶケ]", "ケ", re.sub(r"\s*[（(].*$", "", ja)), []))
    en = re.sub(r"\s+(railway |tram |streetcar )?(station|stop|tram ?stop)$", "", c[0][1], flags=re.I) if c and c[0][0] < 1.5 else ""
    en = re.sub(r"^(Hankyu|Hanshin|Kintetsu|Keihan) (Corporation|Railway) ", "", en); noen += not en; s = {"ja": ja, "en": en, "a": a, "b": b, "l": {(line_en(*l), l[2]) for l in g["l"]}, "o": {("JR" if l[0] in JR else OP.get(l[0], "")) for l in g["l"]}}; out.append(s)
    for n in g["n"]: byname[n].append(s)
for sv, names in SERV.items():
    prev = None; ns = names.split()
    for i, n in enumerate(ns):
        alt = {n, n.replace("ケ", "ヶ"), n.replace("ヶ", "ケ")}; c = [s for q in alt for s in byname.get(q, []) if sv.split()[0] in s["o"]]
        if not c: print("SERVICE STATION NOT KEPT", sv, n); continue
        ref = prev or next(([s["a"], s["b"]] for q in ns[i + 1:] for s in byname.get(q, []) if len(byname[q]) == 1), None)
        s = min(c, key=lambda s: km(s["a"], s["b"], *ref) if ref else 0)
        if prev and km(s["a"], s["b"], *prev) > 45: print("SERVICE STATION TOO FAR", sv, n); continue
        s["l"].add((sv, "")); prev = [s["a"], s["b"]]
ln = sorted({l for s in out for l in s["l"]}); ix = {l: i for i, l in enumerate(ln)}
out.sort(key=lambda s: (s["a"], s["b"]))
doc = {"src": "MLIT N02 railway data (2024), Wikidata", "l": [[n, 1] if k else [n] for n, k in ln], "s": [[s["en"] or s["ja"], s["ja"] if s["en"] else "", round(s["a"], 4), round(s["b"], 4), sorted(ix[l] for l in s["l"])] for s in out]}
open("data/stations.json", "w", encoding="utf-8").write(json.dumps(doc, ensure_ascii=False, separators=(",", ":")))
print(len(out), "stations,", len(ln), "lines, no English name:", noen, "| lines without English:", dict(unk.most_common(60)))
