"""hub.cover[pass].partial: how many yen of the day's fare the traveller STILL pays with that pass (`pay`), so a partly covered day is never counted as fully covered.
  pay = yen per adult, from the parts named in the module's own fare note   |   none = the pass covers nothing of the fare that the plan counts
  unsure = the coverage itself is not confirmed, so the planner must not recommend a pass because of it
Idempotent; the build stops when an active pass has a partial route without a value."""
import json, pathlib, re
R = pathlib.Path(__file__).resolve().parent.parent
JR = "jrp_national jr_west_all_area_pass kansai_wide_area_pass kansai_hiroshima_area_pass kansai_sanin_area_pass sanyo_sanin_area_pass setouchi_area_pass kansai_hokuriku_area_pass hokuriku_arch_pass kansai_mini_pass".split()
N, U = "none", "unsure"
def T(s):
    out = {}
    for line in s.strip().splitlines():
        m, ps, v = [x.strip() for x in line.split("|")]
        for p in (JR if ps == "JR" else ps.split()): out[(m, p)] = v
    return out
PAY = {
"osaka": T("""
kyoto-higashiyama-gion | JR | 460
kyoto-higashiyama-gion | takayama_hokuriku_area_tourist_pass kintetsu-rail-pass | 460
kyoto-higashiyama-gion | keihan_kyoto_osaka_sightseeing_pass | 480
kyoto-higashiyama-gion | kyoto_subway_bus_1day kyoto_subway_1day | none
kyoto-fushimi-uji | keihan_kyoto_osaka_sightseeing_pass | 480
kyoto-arashiyama-kinkakuji | JR | 480
kyoto-arashiyama-kinkakuji | takayama_hokuriku_area_tourist_pass | 480 unsure
kyoto-arashiyama-kinkakuji | kyoto_subway_bus_1day | none
kobe-arima-onsen | JR | 1440
amanohashidate | jrp_national jr_west_all_area_pass kansai_sanin_area_pass | 3500 unsure
ise-jingu-ise-shima | jrp_national | none
ise-jingu-ise-shima | ise_kumano_wakayama_area_tourist_pass kintetsu-rail-pass | 0 unsure
hikone-biwako | kansai_sanin_area_pass | 2340 unsure
hikone-biwako | setouchi_area_pass kansai_mini_pass | 2340
kinosaki-onsen | kansai_sanin_area_pass | 0 unsure
shirahama-wakayama | sanyo_sanin_area_pass | 7400 unsure
shirahama-wakayama | setouchi_area_pass | none
shirahama-wakayama | kansai_hokuriku_area_pass | none
shirahama-wakayama | ise_kumano_wakayama_area_tourist_pass | 0 unsure
okayama-kurashiki | kansai_hokuriku_area_pass | 660
himeji-castle | kansai_mini_pass | 1400
kanazawa | hokuriku_area_pass | 9400
kanazawa | takayama_hokuriku_area_tourist_pass | 0 unsure
kanazawa | kanazawa_loop_bus_1day | none
osaka-namba-shinsekai | ise_kumano_wakayama_area_tourist_pass kintetsu-rail-pass | none
nara-todaiji-deer | ise_kumano_wakayama_area_tourist_pass | 0 unsure
usj-universal-studios | osaka_amazing_pass | none
"""),
"nagoya": T("""
gifu-nagaragawa | jrp_national takayama_hokuriku_area_tourist_pass | 500
magome-tsumago | jrp_national | 1100
ise-jingu-toba | jrp_national | 1040
ise-jingu-toba | ise_kumano_wakayama_area_tourist_pass kintetsu-rail-pass | 0
shirakawago | jrp_national | 5600
shirakawago | takayama_hokuriku_area_tourist_pass | 0
shirakawago | hokuriku_arch_pass hokuriku_area_pass jr_west_all_area_pass | 15300
shirakawago | kanazawa_loop_bus_1day | none
ghibli-park | donichi-eco-kippu | 800
"""),
"fukuoka": T("""
kitakyushu-mojiko-kokura | jrp_national jr-kyushu-all-kyushu-rail-pass jr-kyushu-northern-kyushu-rail-pass | 0
kitakyushu-mojiko-kokura | jr_west_all_area_pass sanyo_sanin_area_pass setouchi_area_pass | 680
beppu-yufuin | jrp_national jr-kyushu-all-kyushu-rail-pass jr-kyushu-northern-kyushu-rail-pass | 1000
beppu-yufuin | kyushu_kamenoi_beppu_yufuin_passes | none
karatsu-yobuko | jrp_national jr-kyushu-all-kyushu-rail-pass jr-kyushu-northern-kyushu-rail-pass | 1900
arrival | jrp_national jr-kyushu-all-kyushu-rail-pass jr-kyushu-northern-kyushu-rail-pass | none
departure | jrp_national jr-kyushu-all-kyushu-rail-pass jr-kyushu-northern-kyushu-rail-pass | none
dazaifu | jrp_national jr-kyushu-all-kyushu-rail-pass jr-kyushu-northern-kyushu-rail-pass | none
yanagawa | jrp_national jr-kyushu-all-kyushu-rail-pass jr-kyushu-northern-kyushu-rail-pass | none
kumamoto-castle-aso | jr-kyushu-southern-kyushu-rail-pass kumamoto-city-tram-pass | none
nagasaki | sunq-pass-kyushu | 0 unsure
kumamoto-castle-aso | sunq-pass-kyushu | 0 unsure
huis-ten-bosch | sunq-pass-kyushu | 0 unsure
beppu-yufuin | sunq-pass-kyushu | 0 unsure
karatsu-yobuko | sunq-pass-kyushu | 0 unsure
arita-saga | sunq-pass-kyushu | 0 unsure
dazaifu | sunq-pass-kyushu | 0 unsure
momochi-nokonoshima | fukuoka-city-subway-1day-ticket | 1100
dazaifu | fukuoka-city-subway-1day-ticket | 840
yanagawa | fukuoka-city-subway-1day-ticket | 3620
karatsu-yobuko | fukuoka-city-subway-1day-ticket | 3300
nagasaki | nagasaki-city-bus-passplus | none
"""),
"sapporo": T("""
noboribetsu-jigokudani | jrp_national jrh_hokkaido_rail_pass jrh_sapporo_noboribetsu_area | 900
lake-toya | jrp_national jrh_hokkaido_rail_pass | 800
lake-toya | jrh_sapporo_noboribetsu_area | none
furano-biei-winter | jrp_national jrh_hokkaido_rail_pass jrh_sapporo_furano_area | 1100
asahikawa-zoo-ramen | jrp_national jrh_hokkaido_rail_pass jrh_sapporo_furano_area | 1340
lake-shikotsu-ice | jrp_national jrh_hokkaido_rail_pass jrh_sapporo_furano_area jrh_sapporo_noboribetsu_area | 2520
hakodate | jrp_national jrh_hokkaido_rail_pass | 600
hakodate | jre_east_south_hokkaido jre_tohoku_south_hokkaido | 600 unsure
yoichi-nikka | jrh_sapporo_furano_area jrh_sapporo_noboribetsu_area | 940
arrival | jre_east_south_hokkaido jre_tohoku_south_hokkaido | 0 unsure
otaru | jre_east_south_hokkaido jre_tohoku_south_hokkaido | 0 unsure
"""),
"sendai": T("""
arrival | jrp_national | none
departure | jrp_national | none
zao-juhyo | jrp_national jre_eastpass_new jre_tohoku_south_hokkaido jre_east_south_hokkaido | 2400
shiroishi-zao-fox | jrp_national jre_eastpass_new jre_tohoku_south_hokkaido jre_east_south_hokkaido | 0
sendai-aoba-zuihoden | jrp_national jre_eastpass_new jre_tohoku_south_hokkaido jre_east_south_hokkaido | none
sendai-food-night | jrp_national jre_eastpass_new jre_tohoku_south_hokkaido jre_east_south_hokkaido | none
"""),
}
idx = (R / "index.html").read_text(encoding="utf-8"); active = set(re.findall(r'"([\w-]+)":\{"o":\[\[', idx))
miss = []
for h, tab in PAY.items():
    F = R / f"data/hub_{h}.json"; raw = F.read_text(encoding="utf-8"); doc = json.loads(raw); mods = {m["id"]: m for m in doc["hub"]["mods"]}; n = 0
    for pid, cv in (doc["hub"].get("cover") or {}).items():
        for x in cv.get("partial") or []:
            v = tab.get((x["m"], pid))
            if v is None:
                if pid in active and x["m"] in mods: miss.append((h, pid, x["m"], x["why"][:60]))
                continue
            for k in ("pay", "none", "unsure"): x.pop(k, None)
            if v == N: x["none"] = 1
            else:
                x["pay"] = int(v.split()[0])
                if U in v: x["unsure"] = 1
                assert x["pay"] <= mods[x["m"]]["fare"]["singleRT"], (h, x)
            n += 1
    F.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":") if not re.search(r'"(?:: |, )["\[{]', raw[:3000]) else None), encoding="utf-8"); print(h, n)
print("missing", len(miss)); [print(" ", x) for x in miss]
raise SystemExit(1 if miss else 0)
