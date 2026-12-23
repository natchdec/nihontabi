"""Add `tb` ("area|keyword") to every eats item in data/hub_*.json (idempotent).

The app turns `tb` into a Tabelog search URL sorted by rating that the VISITOR opens.
We store NO Tabelog ratings/reviews (Tabelog terms forbid reuse).
Area = the municipality the food really is in: its own coordinates, else the coordinates of that day's stops, looked up in
tools/tabelog/muni.json (built from the official boundaries by tools/tabelog/build_muni.py; run that again when coordinates change).
Only items without any usable coordinate (mostly Okinawa) fall back to the word rules in PLACE.
Keyword = Japanese text in the item name, else a dish found in the name, else a dish found in the description.
Not verified against Tabelog (it blocks scripts). Items that are festival stalls etc. get no link.
"""
import collections, glob, json, pathlib, re, sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "tools/tabelog"))
from build_muni import key as gps_key
MUNI = json.load(open(pathlib.Path(__file__).resolve().parent.parent / "tools/tabelog/muni.json", encoding="utf-8"))

HUB_DEFAULT = {"tokyo": "東京都", "okinawa": "那覇市", "fukuoka": "福岡市", "nagoya": "名古屋市", "osaka": "大阪市", "sapporo": "札幌市", "sendai": "仙台市"}

# (regex, Japanese area) - first match wins, most specific first
PLACE = [
 # ---- far-away day-trip regions (module areas) ----
 (r"Akiyoshidai|Mine \(Yamaguchi", "美祢市"), (r"Chiran|Minamikyushu|ชิรัน", "南九州市"), (r"Fukue|Goto\b", "五島市"), (r"Futsukaichi|Chikushino", "筑紫野市"),
 (r"Hagi\b|萩", "萩市"), (r"Ibusuki|Satsuma Peninsula", "指宿市"), (r"Iki \(|Gonoura|Ashibe", "壱岐市"), (r"Izumi city|Kagoshima Prefecture", "出水市"),
 (r"Kagoshima|Sakurajima|คาโกชิมะ|Yakushima", "鹿児島市"), (r"Kirishima", "霧島市"), (r"Ebino", "えびの市"), (r"Kurume|Chikugo|คุรุเมะ", "久留米市"),
 (r"Miyazaki|Aoshima|มิยาซากิ", "宮崎市"), (r"Nagato", "長門市"), (r"Takachiho", "高千穂町"), (r"คาชิมะ|Hizen-Hamashuku", "鹿島市"),
 (r"คุราชิกิ|Kurashiki", "倉敷市"), (r"ซากะ \(|Saga \(", "佐賀市"), (r"ยามากูจิ|Yamaguchi City", "山口市"), (r"ตาเกะตะ|Takeda\b|Naoiri", "竹田市"),
 (r"นางาฮามะ", "福岡市"), (r"มัตสึยามะ \(|Dogo|Matsuyama \(", "松山市"), (r"มุนากาตะ|Munakata", "宗像市"), (r"อิวากูนิ|Iwakuni", "岩国市"),
 (r"อุกิฮะ|Ukiha", "うきは市"), (r"ฮิเมจิ", "姫路市"), (r"ฮิเมะชิมะ|Himeshima|Imi\)", "姫島村"), (r"โกเบ", "神戸市"), (r"โคโคโนเอะ|Kokonoe", "九重町"),
 (r"อุสุกิ|Usuki", "臼杵市"), (r"โออิตะ", "大分市"),
 (r"Achi Village|Hirugami", "阿智村"), (r"Akame|Nabari", "名張市"), (r"Eiheiji|Maruoka", "永平寺町"), (r"Gamagori|Mikawa Bay", "蒲郡市"),
 (r"Hamamatsu|Hamana", "浜松市"), (r"Handa\b", "半田市"), (r"Himakajima|Minamichita", "南知多町"), (r"Iga-Ueno|伊賀", "伊賀市"),
 (r"Kameyama|Seki, Mie", "亀山市"), (r"Matsusaka", "松阪市"), (r"Gozaisho|Yunoyama|Komono", "菰野町"), (r"Nagahama", "長浜市"),
 (r"Okazaki|Hatcho", "岡崎市"), (r"Shinshiro", "新城市"), (r"Tahara|Irago", "田原市"), (r"Takahama", "高浜町"), (r"Tokoname", "常滑市"),
 (r"Toyohashi", "豊橋市"), (r"Toyokawa", "豊川市"), (r"Yamanaka Onsen|Kaga\b", "加賀市"), (r"Yokkaichi", "四日市市"), (r"คิโซ|Kiso", "木曽町"), (r"มัตสึโมโตะ", "松本市"),
 (r"Kitadaito", "北大東村"), (r"Minamidaito", "南大東村"), (r"Yonaguni", "与那国町"),
 (r"Akashi|Maiko", "明石市"), (r"Ako City|Ako\b", "赤穂市"), (r"Amanohashidate|Miyazu", "宮津市"), (r"Asago", "朝来市"), (r"Obama|Wakasa", "小浜市"),
 (r"Fukui", "福井市"), (r"Iwami|Tottori", "鳥取市"), (r"Iya\b|Oboke", "三好市"), (r"Izumo", "出雲市"), (r"Joetsu|Myoko", "上越市"),
 (r"Kasumi|Hamasaka|Shinonsen", "香美町"), (r"Kotohira|Marugame", "琴平町"), (r"Matsue", "松江市"), (r"Mt\. Hiei|Sakamoto", "大津市"),
 (r"Rinku|Izumisano", "泉佐野市"), (r"Shodoshima|Olive Park|Kankakei", "小豆島町"), (r"Takamatsu", "高松市"), (r"Takarazuka", "宝塚市"),
 (r"Omi-Takashima|Takashima, Shiga|Takashima \(|Makino", "高島市"), (r"Tamba|Sasayama", "丹波篠山市"), (r"Tokushima", "徳島市"), (r"Izushi|Toyooka", "豊岡市"), (r"USJ|Universal", "大阪市"),
 (r"Abashiri|Okhotsk", "網走市"), (r"Akan\b", "釧路市"), (r"Akkeshi", "厚岸町"), (r"Aomori City|Aomori Station|Aomori\b|青森", "青森市"),
 (r"Atsubetsu|Ebetsu", "札幌市"), (r"Biratori|Nibutani", "平取町"), (r"Erimo|Hidaka coast", "えりも町"), (r"Shikotsu", "千歳市"),
 (r"Engaru|Takinoue", "遠軽町"), (r"Eniwa", "恵庭市"), (r"Goshogawara|Kanagi", "五所川原市"), (r"Haboro|Teuri", "羽幌町"), (r"Hachimantai|Appi", "八幡平市"),
 (r"Hiraoka|Kiyota|Fukuzumi|Hitsujigaoka|Makomanai|Takino|Miyanosawa|Nijuyonken|Hoheikyo|Toyohira", "札幌市"), (r"Ikeda\b", "池田町"),
 (r"Ishikari", "石狩市"), (r"Iwanai|Shakotan", "積丹町"), (r"Kamifurano|Tokachidake", "上富良野町"), (r"Kiroro|Akaigawa", "赤井川村"),
 (r"Kitahiroshima", "北広島市"), (r"Kitami|Onneyu", "北見市"), (r"Kuriyama", "栗山町"), (r"Kushiro|Tsurui", "釧路市"), (r"Kyogoku|Yotei", "京極町"),
 (r"Shikaribetsu|Nukabira", "鹿追町"), (r"Mashike", "増毛町"), (r"Mikasa|Bibai", "三笠市"), (r"Mombetsu", "紋別市"), (r"Morioka", "盛岡市"),
 (r"Muroran", "室蘭市"), (r"Nemuro", "根室市"), (r"Obihiro|Tokachi", "帯広市"), (r"Oshamambe|Yakumo|Uchiura", "長万部町"), (r"Rishiri|Rebun|Wakkanai|Soya", "稚内市"),
 (r"Rusutsu", "留寿都村"), (r"Shikabe", "鹿部町"), (r"Shinhidaka|Shizunai|Niikappu", "新ひだか町"), (r"Shiraoi", "白老町"),
 (r"Shiretoko|Utoro|Shari\b", "斜里町"), (r"Sounkyo", "上川町"), (r"Sunagawa", "砂川市"), (r"Takikawa|Hokuryu", "滝川市"),
 (r"Tomakomai|Utonai", "苫小牧市"), (r"Tomamu|Shimukappu", "占冠村"), (r"Yubari|Shuparo", "夕張市"),
 (r"Ashikaga|Sano\b", "足利市"), (r"Fukushima City|Fukushima city|Iizaka|Takayu|Tsuchiyu|Fukushima \(", "福島市"), (r"Funaoka|Shibata|Ogawara", "柴田町"),
 (r"Hakkoda|Sukayu", "青森市"), (r"Hanamaki", "花巻市"), (r"Haranomachi|Minamisoma", "南相馬市"), (r"Ishinomaki|Tashirojima", "石巻市"),
 (r"Iwaki", "いわき市"), (r"Juniko|Fukaura", "深浦町"), (r"Kinugawa|Nikko|Oku-Nikko", "日光市"), (r"Kitakami", "北上市"),
 (r"Koiwai|Shizukuishi", "雫石町"), (r"Inawashiro", "猪苗代町"), (r"Minakami", "みなかみ町"), (r"Minamisanriku|Shizugawa", "南三陸町"),
 (r"\bMito\b", "水戸市"), (r"Takao|Hachioji", "八王子市"), (r"Narita", "成田市"), (r"Nasu", "那須町"), (r"Niigata", "新潟市"),
 (r"Tachikawa", "立川市"), (r"Nobiru|Higashimatsushima", "東松島市"), (r"Odawara", "小田原市"), (r"Onagawa", "女川町"),
 (r"Osorezan|Mutsu|Shimokita", "むつ市"), (r"Takasaki", "高崎市"), (r"Tome\b|Kurihara", "登米市"), (r"Tono City|Tono\b", "遠野市"),
 (r"Tsunagi", "盛岡市"), (r"Urabandai", "北塩原村"), (r"Yuriage|Natori", "名取市"),
 (r"สตรอว์เบอร์รี่ Ishigaki|Shizuoka|ชิซึโอกะ", "静岡市"), (r"Shimoda|Perry|Shirahama Beach|ชิราฮามะ", "下田市"),
 (r"Hateruma|\bHatoma\b|Kohama|Taketomi|Yubu|ยูบุ", "竹富町"), (r"Ishigaki|อิชิงากิ", "石垣市"), (r"Miyako|Hirara|มิยาโกะ", "宮古島市"),
 (r"Zamami|Kerama|Aka\b|อาข่า", "座間味村"), (r"Kumejima|久米島", "久米島町"), (r"Iheya", "伊平屋村"), (r"Ie Port|Ie Island", "伊江村"),
 (r"Minna|Motobu|Bise|Toguchi|โมโตบุ|บิเซ", "本部町"), (r"Kunigami|Hedo|Yona\b|Yanbaru|Gesashi", "国頭村"),
 (r"\bNago\b|นาโกะ|Kyoda", "名護市"), (r"Onna|Manzamo|Moon Beach|Ryukyu Mura", "恩納村"), (r"Yomitan|โยมิตัน|Zanpa", "読谷村"),
 (r"Chatan|Mihama|American Village|ชาตัน|北谷", "北谷町"), (r"Kadena", "嘉手納町"), (r"Okinawa City|Koza|Goya Cross", "沖縄市"),
 (r"Uruma|อุรุมะ|Hamahiga", "うるま市"), (r"Kitanakagusuku|Nakagusuku|AEON Rycom|北中城", "北中城村"), (r"Ginowan|กินโวน|Kakazu", "宜野湾市"),
 (r"Nishihara", "西原町"), (r"Haebaru", "南風原町"), (r"Urasoe|อุระโซเอะ|อุรัสโซะ|Maeda|浦添", "浦添市"),
 (r"Tomigusuku|ทมิกุสุกุ|Toyosaki|iias", "豊見城市"), (r"Itoman|อิโตมัน|Kyan|いとまん", "糸満市"), (r"Nanjo|Chinen|Okinawa World|นันโจ|ชินเนน", "南城市"),
 (r"Naha|นาฮะ|นะฮะ|Kokusai|Makishi|มาคิชิ|มากิชิ|Asahibashi|อาซาฮิบาชิ|Shuri|ชูริ|ซูริ|Tsuboya|Tomari|โทมาริ|Omoromachi|Matsuyama|Sakaemachi|Heiwa|เฮวะ|Kumoji|Naminoue|Kumesen|Umikaji|Oroku", "那覇市"),
 (r"Chichibu|ชิจิบุ", "秩父市"), (r"Kawaguchiko|Fujiyoshida|Narusawa|โฮโตะ", "富士河口湖町"), (r"Hitachinaka|Nakaminato|ひたちなか", "ひたちなか市"),
 (r"Kamakura|Komachi|Meigetsu|Hato Sabure", "鎌倉市"), (r"Katashina|Numata|Jomo-Kogen|Hatomachi|Yama-no-hana", "片品村"),
 (r"Skytree|Solamachi|Sumida", "墨田区"), (r"Asakusa|Yanaka", "台東区"), (r"Minato Mirai|Yokohama|Red Brick", "横浜市"),
 (r"Gyoda|行田", "行田市"), (r"Matsumae", "松前町"), (r"Oshima Island|Oshima Park|Motomachi|大島町", "大島町"), (r"Kamikochi|Matsumoto|Nawate", "松本市"), (r"Miura|Misaki|Uramachi", "三浦市"),
 (r"Mitake|Ome\b", "青梅市"), (r"Odaiba|DECKS|Aqua City", "港区"), (r"Satte|สัตเตะ", "幸手市"), (r"Koga|โคงะ", "古河市"),
 (r"Shiobara|Momijidani", "那須塩原市"), (r"Tateyama|Murodo|Toyama|ทาเตยามะ|มูโรโด|โทยามะ", "富山市"), (r"Okukuji|Daigo \(Ibaraki|Fukuroda", "大子町"),
 (r"Hakuba|Happo", "白馬村"), (r"Nagano", "長野市"), (r"Kiyosato|Hokuto|Kobuchizawa|Seisen", "北杜市"),
 (r"Kofu|Fuefuki|Katsunuma|Houtou Kinpuu|Kosaku", "甲府市"), (r"Niijima|Habushiura|Yunohama", "新島村"),
 (r"Shinjuku", "新宿区"), (r"Nakameguro|นากาเมงุโระ", "目黒区"), (r"Omotesando|Rikugien|Bunkyo|Kagurazaka|Koenji|Yurakucho|Shimbashi|Kudanshita|Ichigaya|Asukayama|Oji", "東京都"),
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
 (r"Magome", "中津川市"), (r"Tsumago", "南木曽町"), (r"Inuyama", "犬山市"), (r"Gifu|Yanagase", "岐阜市"),
 (r"Gujo", "郡上市"), (r"Hikone|Castle Road|Ibuki|Mandokoro|Tsurukian|Sennaritei", "彦根市"),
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
 (r"沖縄そば|โซบะโอกินา|Okinawa Soba|โอกินาว่าโซบะ|Shuri Soba|โซบะชูริ|โอกินาวาโซบะ", "沖縄そば"), (r"Taco Rice|ทาโกะไรซ์", "タコライス"),
 (r"Goya Champuru|ゴーヤ", "ゴーヤーチャンプルー"), (r"ซาตาอันดากี|サーターアンダギー", "サーターアンダギー"), (r"\bAgu\b|アグー", "アグー豚"),
 (r"Awamori|泡盛", "泡盛"), (r"บาร์เบอร์|เบอร์เกอร์|burger", "ハンバーガー"), (r"ほうとう|Houtou|โฮโตะ|โฮโต้", "ほうとう"),
 (r"มิโซะพอตะโตะ|味噌ポテト", "みそポテト"), (r"วาราจิ", "わらじカツ丼"), (r"ชิราสุ", "しらす丼"), (r"ฟราย|フライ|Zeri", "フライ"),
 (r"เทมปุระ|天ぷら", "天ぷら"), (r"ยากิโซบะ|焼きそば", "焼きそば"), (r"คากิโกริ|かき氷", "かき氷"), (r"โอเด้ง", "おでん"),
 (r"ชาโม|ไก่ชามo", "しゃも"), (r"ไวน์|Koshu", "ワイン"), (r"ปิ้งย่าง", "焼肉"), (r"ราเมน", "ラーメン"), (r"ขนมญี่ปุ่น", "和菓子"),
 (r"เบเกอรี|เบเกอรี่", "パン"), (r"ไอติม", "アイス"), (r"โฮชิอิโมะ|干し芋", "干し芋"), (r"ซุปเต้าหู้|とうふ|เต้าหู้", "豆腐"),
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
 (r"ราเม็ง|เมน.*ราเม", "ラーメン"), (r"เกี๊ยวซ่า", "餃子"), (r"เมนจิคัตสึ", "メンチカツ"), (r"butadon|บูตะด้ง", "豚丼"), (r"ยากิโทริ", "焼き鳥"),
 (r"คิชิเมน", "きしめん"), (r"มันจู", "まんじゅう"), (r"อาหารจีน|Chinatown|Nankinmachi", "中華"), (r"มื้อเช้า|breakfast", "朝食"), (r"ปลาแห้ง", "干物"),
 (r"รอบปราสาทโอซาก้า", "大阪城 ランチ"), (r"มิกัง", "みかん"), (r"Hozenji", "居酒屋 法善寺"), (r"Kawaguchiko", "ほうとう"), (r"Harunire", "ランチ"), (r"มื้อเย็น|อาหารเย็น", "ディナー"),
 # places named instead of a dish
 (r"Kuromon|คุโรมน", "黒門市場"), (r"Rita's Kitchen", "リタズキッチン"), (r"New Chitose Airport", "新千歳空港"), (r"tonteki|ทงเทกิ", "トンテキ"), (r"Kusasenri", "草千里"),
 (r"Amu Plaza", "アミュプラザ"), (r"Pearl Sea", "パールシーリゾート"), (r"Bayside Place", "ベイサイドプレイス"), (r"Shukubo", "宿坊"), (r"AEON Rycom", "ライカム"),
 (r"American Village|อเมริกันวิลเลจ", "アメリカンビレッジ"), (r"Kokusai-dori", "国際通り"), (r"ตลาด Makishi", "牧志公設市場"), (r"เมนเพลส", "メインプレイス"), (r"อูนางิ", "うなぎ"),
 (r"Kiroro", "キロロ"), (r"F Village", "エスコンフィールド"), (r"iias", "イーアス沖縄豊崎"), (r"Hozenji", "法善寺"), (r"Grand Warehouse", "ジブリパーク"), (r"Kinjofuto", "金城ふ頭"), (r"Kawaramachi", "川原町"),
]
SKIP = r"ข้าวกล่อง|อาหารกล่อง|บูธ|ที่พักออนเซ็น|ในที่พัก|ร้านอาหารในโรงแรม|สะดวกซื้อ|ฟาร์มสตรอว์|ลานอาหารในสวน|เทศกาล|ซุ้ม|แผง|Fest|Fiesta|งานพลุ|วันพลุ|ตลาดคริสต์มาส|ในงาน|Rest House|ที่โรงแรม|ร้านโรงแรม|ออนเซ็นโรงแรม|ที่ออนเซ็นโรงแรม|ข้าวกล่อง|เบนโตะ/ของกินขึ้นเรือ|ของกินเล่นที่หมู่บ้านจิ้งจอก|ร้านที่โรงแรม"
JP = re.compile(r"[぀-ヿ一-鿿][぀-ヿー・一-鿿 ]+")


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


def muni(gps):
    k = gps_key(gps)
    return MUNI.get(k) if k else None


WORD = re.compile(r"[A-Za-z]{4,}")
COMMON = {"area", "station", "around", "near", "food", "local", "cafe", "ramen", "street", "park", "castle", "city", "town", "port", "island", "market", "shop", "restaurant", "lunch", "dinner"}


def area_from_day(name, day, known=()):
    """Item without coordinates: the stop it is named after, else the town where most of that day's stops are (airports/stations of the base do not count when there is anything else)."""
    st = [(str(s.get("name") or ""), muni(s.get("gps"))) for s in day.get("stops") or []]
    st = [(n, a) for n, a in st if a]
    if not st:
        return None
    named = _place(name, True)          # the name itself says a town: trust it when the day goes there, or when the food of this base is known to be there
    if named in {a for _, a in st}:
        return named
    w = {x.lower() for x in WORD.findall(name)} - COMMON
    for n, a in st:
        if w & ({x.lower() for x in WORD.findall(n)} - COMMON):
            return a
    if named and named in known:
        return named
    main = [a for n, a in st if not re.search(r"Airport|สนามบิน|กลับ|Back to|Station|สถานี", n)] or [a for n, a in st]
    return collections.Counter(main).most_common(1)[0][0]


def keyword(e):
    name = e["name"]
    m = JP.search(name)
    if m and len(m.group(0).strip()) >= 3:
        kw = m.group(0).strip()
        for suf in (" 本店", "本店", "本館"):
            kw = kw.replace(suf, "").strip()
        if kw:
            return kw
    for rx, k in KW:
        if re.search(rx, name, re.I):
            return k
    # not in the name: the dish the description mentions first (first sentence only, later sentences often name side dishes)
    what = re.split(r"[.。\n]| · |ผมไม่ได้|ยังไม่ได้", str(e.get("what") or ""))[0][:160]
    best = None
    for rx, k in KW:
        m = re.search(rx, what, re.I)
        if m and (best is None or m.start() < best[0]):
            best = (m.start(), k)
    return best[1] if best else ""


def resolve(e, day, hub, is_mod=False, known=()):
    name = e["name"]
    if re.search(SKIP, name):
        return None
    area = muni(e.get("gps")) or area_from_day(name, day, known)
    if not area:                        # no coordinates at all: word rules, day area first
        area = _place(day.get("area", ""), is_mod) or _place(name, True)
    if not area:
        if is_mod:
            return None                 # unknown region: no link rather than a wrong city
        area = HUB_DEFAULT[hub]
    return area + "|" + keyword(e)


def main():
    stats = collections.defaultdict(lambda: [0, 0, 0])

    def do(e, day, hub, is_mod, known, keep=False):
        s = stats[hub]; s[0] += 1
        if keep and "tb" in e:          # curated in build_sakura_plan.TB
            s[1] += 1; s[2] += e["tb"].endswith("|"); return
        e.pop("tb", None)
        r = resolve(e, day, hub, is_mod, known)
        if r:
            e["tb"] = r; s[1] += 1; s[2] += r.endswith("|")

    def write(f, doc):
        open(f, "w", encoding="utf-8").write(json.dumps(doc, ensure_ascii=False, separators=(",", ":")))

    for f in sorted(glob.glob("data/hub_*.json")):
        hub = re.search(r"hub_(\w+)\.json", f).group(1)
        if hub not in HUB_DEFAULT:
            continue
        doc = json.load(open(f, encoding="utf-8"))
        known = {muni(e.get("gps")) for d in [d for p in doc["hub"]["plans"] for d in p.get("days", [])] + [m.get("day") or {} for m in doc["hub"].get("mods", [])] for e in (d.get("eats") or []) + (d.get("stops") or [])} - {None}
        for p in doc["hub"]["plans"]:
            for d in p.get("days", []):
                for e in d.get("eats") or []:
                    do(e, d, hub, False, known, p["id"].startswith("osaka-sk9-"))
        for m in doc["hub"].get("mods", []):
            day = m.get("day") or {}
            for e in day.get("eats") or []:
                do(e, day, hub, True, known)
        write(f, doc)
    # Tokyo (the default base) keeps most of its plans and city days in two files of their own
    for f, days in (("data/plans.json", lambda D: ((d, False) for p in D for d in p["days"])), ("data/modules.json", lambda D: ((m.get("day") or {}, True) for m in D))):
        doc = json.load(open(f, encoding="utf-8"))
        known = {muni(e.get("gps")) for d, _ in days(doc) for e in (d.get("eats") or []) + (d.get("stops") or [])} - {None}
        for d, is_mod in days(doc):
            for e in d.get("eats") or []:
                do(e, d, "tokyo", is_mod, known)
        write(f, doc)
    for h, s in stats.items():
        print(h, "eats", s[0], "linked", s[1], "area-only", s[2])


if __name__ == "__main__":
    main()
