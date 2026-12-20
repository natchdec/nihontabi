#!/usr/bin/env python3
"""Merge the sakura spot list (tools/sakura/spots_src.json) into data/flowers.json.

Each spot goes to one hub: Hokkaido -> sapporo, Okinawa -> okinawa, everything else -> the
nearest of the other hubs by straight-line distance from the hub's main station.
For each spot the script adds the straight-line distance (km) and the nearest JMA station
that has full-bloom records in data/seasons.json (30-year normal "n" and 10-year "r10").

Hand-written spots already in flowers.json keep their text; a spot that is the same place
(MATCH below) only gets the extra fields. Spots this script added earlier carry "gen": 1 and
are replaced on every run, so running it twice gives the same file.

Usage: python3 scripts/build_sakura_spots.py [--check]
"""
import json, math, sys, datetime, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "tools/sakura/spots_src.json"
PHOTOS = ROOT / "tools/sakura/photos.json"  # {ja name: {f, a, l, p, t}} written by scripts/fetch_sakura_photos.py after a human review
FLOWERS = ROOT / "data/flowers.json"
SEASONS = ROOT / "data/seasons.json"

# main station of each hub (lat, lon)
HUBS = {"tokyo": (35.6812, 139.7671), "osaka": (34.7025, 135.4959), "nagoya": (35.1709, 136.8815),
        "fukuoka": (33.5902, 130.4207), "sapporo": (43.0687, 141.3508), "sendai": (38.2601, 140.8822),
        "okinawa": (26.2124, 127.6792)}
FLOWER_ID = {"okinawa": "kanhizakura"}  # every other hub: "sakura"

# source spot en -> (hub, en of the hand-written spot that is the same place)
MATCH = {
    "Ueno Park": ("tokyo", "Ueno Park"),
    "Mt. Yoshino": ("osaka", "Mt. Yoshino"),
    "Nara Park": ("osaka", "Nara Park"),
    "Yamazaki River Shiki-no-Michi": ("nagoya", "Yamazaki River cherry tunnel"),
    "Nishi Park (Fukuoka)": ("fukuoka", "Nishi Park"),
    "Funaoka Castle Park and Shiroishi River": ("sendai", "Shiroishi River and Funaoka Castle Park (Hitome Senbonzakura)"),
    "Tenshochi Park, Kitakami": ("sendai", "Kitakami Tenshochi Park"),
    "Tsutsujigaoka Park": ("sendai", "Tsutsujigaoka Park"),
    "Nago Castle Park": ("okinawa", "Nago Castle Park"),
    "Mt. Yae (winter cherries)": ("okinawa", "Mt. Yae (Yaedake)"),
    "Nakijin Castle ruins": ("okinawa", "Nakijin Castle Site"),
    "Yogi Park (Naha)": ("okinawa", "Yogi Park, Naha"),
}
# coordinates for hand-written spots that have no match in the source list (ja.wikipedia article coordinates)
ENRICH = {
    ("nagoya", "Nagoya Castle"): (35.18556, 136.89861),
    ("nagoya", "Inuyama Castle"): (35.38832, 136.93926),
    ("fukuoka", "Maizuru Park (Fukuoka Castle ruins)"): (33.58438, 130.38310),
    ("fukuoka", "Kokura Castle"): (33.88444, 130.87426),
    ("sapporo", "Maruyama Park"): (43.05083, 141.30972),
    ("sapporo", "Hokkaido Shrine approach"): (43.05433, 141.30750),
    ("sapporo", "Nakajima Park"): (43.04417, 141.35500),
    ("sapporo", "Moerenuma Park"): (43.12250, 141.43111),
}


def km(a, b):
    la1, lo1, la2, lo2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 6371 * 2 * math.asin(math.sqrt(h))


def hub_of(s):
    pref = s.get("pref", "") + " " + s.get("area", "")
    if "Hokkaido" in pref or "北海道" in pref:
        return "sapporo"
    if "Okinawa" in pref or "沖縄" in pref:
        return "okinawa"
    return min((h for h in HUBS if h not in ("sapporo", "okinawa")), key=lambda h: km(HUBS[h], s["ll"]))


def md_month(md, shift):
    d = datetime.date(2027, int(md[:2]), int(md[3:])) + datetime.timedelta(days=shift)
    return d.month


def station_fields(ll, stations):
    st = min(stations, key=lambda x: km((x["lat"], x["lon"]), ll))
    f = st["full"]
    n = f.get("n")
    return {"st": st["jp"], "st_en": st.get("en", st["jp"]), "st_km": round(km((st["lat"], st["lon"]), ll)),
            "n": n, "r10": f.get("r10")}, [md_month(n, -7), md_month(n, 5)]


def build():
    src = json.loads(SRC.read_text(encoding="utf-8"))["spots"]
    fl = json.loads(FLOWERS.read_text(encoding="utf-8"))
    stations = [x for x in json.loads(SEASONS.read_text(encoding="utf-8"))["stations"] if x.get("full", {}).get("n")]

    def flower(h):
        fid = FLOWER_ID.get(h, "sakura")
        return next(f for f in fl["hubs"][h]["flowers"] if f["id"] == fid)

    # drop spots added by an earlier run; reset fields this script owns on hand-written spots
    ph = json.loads(PHOTOS.read_text(encoding="utf-8")) if PHOTOS.exists() else {}
    for h in HUBS:
        f = flower(h)
        f["spots"] = [s for s in f["spots"] if not s.get("gen")]
        for s in f["spots"]:
            for k in ("ll", "km", "top100", "jma", "wiki", "ja", "kind", "ph", "reg"):
                s.pop(k, None)

    added = {h: 0 for h in HUBS}
    for s in src:
        if s["en"] in MATCH:
            h, en = MATCH[s["en"]]
            spot = next(x for x in flower(h)["spots"] if x["en"] == en)
        else:
            h = hub_of(s)
            spot = {"th": s["th"], "en": s["en"], "area": s["area"], "gen": 1}
            flower(h)["spots"].append(spot)
            added[h] += 1
        spot["ja"] = s["ja"]
        if s.get("kind"):
            spot["kind"] = s["kind"]
        if s.get("note_th") and not spot.get("note_th"):
            spot["note_th"], spot["note_en"] = s["note_th"], s.get("note_en", s["note_th"])
        if ph.get(s["ja"]):
            spot["ph"] = ph[s["ja"]]
        spot["ll"] = s["ll"]
        spot["km"] = round(km(HUBS[h], s["ll"]))
        if s["top100"]:
            spot["top100"] = 1
            spot["reg"] = s["reg"]
        spot["wiki"] = s["wiki"]
        jma, m = station_fields(s["ll"], stations)
        spot["jma"] = jma
        if spot.get("gen"):
            spot["m"] = m
            if s.get("llApprox"):
                spot["llApprox"] = 1
    for (h, en), ll in ENRICH.items():
        spot = next(x for x in flower(h)["spots"] if x["en"] == en)
        spot["ll"] = list(ll)
        spot["km"] = round(km(HUBS[h], ll))
        spot["jma"] = station_fields(ll, stations)[0]

    for h in HUBS:
        f = flower(h)
        # hand-written spots first (they carry notes), then the rest by distance from the hub
        hand = [s for s in f["spots"] if not s.get("gen")]
        gen = sorted((s for s in f["spots"] if s.get("gen")), key=lambda s: s["km"])
        f["spots"] = hand + gen
        months = set(f.get("months", []))
        for s in gen:
            a, b = s["m"]
            months.update(range(a, b + 1) if a <= b else list(range(a, 13)) + list(range(1, b + 1)))
        f["months"] = sorted(months)
        f["top100"] = "https://ja.wikipedia.org/wiki/日本さくら名所100選"
    return fl, added


def main():
    fl, added = build()
    out = json.dumps(fl, ensure_ascii=False, separators=(",", ":"))
    cur = FLOWERS.read_text(encoding="utf-8")
    if "--check" in sys.argv:
        if cur != out:
            print("data/flowers.json is out of date: run python3 scripts/build_sakura_spots.py")
            sys.exit(1)
        print("flowers.json sakura spots up to date")
        return
    FLOWERS.write_text(out, encoding="utf-8")
    total = sum(1 for h in fl["hubs"].values() for f in h["flowers"] for s in f["spots"] if s.get("top100"))
    print("added per hub:", added, "| top100 spots in file:", total)


if __name__ == "__main__":
    main()
