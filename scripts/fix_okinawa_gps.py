"""Put the researched coordinates of tools/okinawa/gps.json into data/hub_okinawa.json (idempotent).

gps.json was built from open data (OpenStreetMap / Wikidata / GSI), see its `src` fields:
  add  = {stop name: {gps, src, ja, inside?}}       stops that had no coordinates
  fix  = [{where, list, name, old, new|null, why}]   wrong pins (null = remove the pin, the map link then searches by name)
Afterwards hub.pos (the module's own point on the region map) is recomputed for modules whose point is over 3 km from all its stops.
Then run: python3 tools/tabelog/build_muni.py (network) and scripts/add_tabelog_links.py, scripts/stamp_data.mjs.
"""
import json, math, pathlib, re, urllib.parse
R = pathlib.Path(__file__).resolve().parent.parent
F = R / "data/hub_okinawa.json"
doc = json.loads(F.read_text(encoding="utf-8")); hub = doc["hub"]; G = json.loads((R / "tools/okinawa/gps.json").read_text(encoding="utf-8"))
MAP = "https://www.google.com/maps/search/?api=1&query="
P = lambda s: tuple(float(x) for x in str(s).split(","))
km = lambda a, b: math.hypot((b[1] - a[1]) * math.cos(math.radians((a[0] + b[0]) / 2)), b[0] - a[0]) * 111.2
lists = lambda m: {"stops": m["day"].get("stops") or [], "eats": m["day"].get("eats") or [], "more": m.get("more") or []}
def pin(s, gps):
    s["gps"] = gps; s["gpsSrc"] = "osm" if gps else None
    ja = re.search(r"[（(]([^()（）]*[\u3040-\u30ff\u4e00-\u9fff][^()（）]*)[)）]", s["name"])
    s["map"] = MAP + (gps.replace(" ", "") if gps else urllib.parse.quote((ja.group(1) if ja else re.sub(r"[\u0e00-\u0e7f]+", " ", s["name"]).strip() or s["name"]) + " 沖縄"))

fixed = {(f["where"], f["list"], f["name"]): f for f in G["fix"]}; used = set()
# places whose Japanese name was wrong in our text
RENAME = {"Warumi Bridge (我部大橋)": "Warumi Bridge (ワルミ大橋)"}
nadd = nfix = 0
for m in hub["mods"]:
    for ln, L in lists(m).items():
        for s in L:
            k = (m["id"], ln, s["name"])
            if k in fixed:
                f = fixed[k]; used.add(k)
                if s.get("gps") != f["new"]: pin(s, f["new"]); nfix += 1
            elif not s.get("gps") and s["name"] in G["add"] and m["id"] in G["add"][s["name"]]["mods"]:
                pin(s, G["add"][s["name"]]["gps"]); nadd += 1
            if s["name"] in RENAME: s["name"] = RENAME[s["name"]]
print("added", nadd, "| corrected", nfix, "| fix entries not found:", [k for k in fixed if k not in used])
HUBLIKE = re.compile(r"Bus Terminal|บัสเทอร์มินัล|Station|สถานี|Airport|สนามบิน|Port\b|ท่าเรือ|Ferry|空港|駅|ターミナル|泊港|港")
npos = 0
for m in hub["mods"]:
    if m["id"] not in hub["pos"]: continue
    pts = [P(s["gps"]) for s in lists(m)["stops"] + lists(m)["more"] if s.get("gps")]
    core = [P(s["gps"]) for s in lists(m)["stops"] + lists(m)["more"] if s.get("gps") and not HUBLIKE.search(s["name"])]
    if not core or min(km(hub["pos"][m["id"]], q) for q in pts) <= 3: continue
    # the medoid: the real stop nearest to all the others, so the point never falls in the sea
    c = min(core, key=lambda a: sum(km(a, b) for b in core)); old = hub["pos"][m["id"]]
    hub["pos"][m["id"]] = [round(c[0], 4), round(c[1], 4)]; npos += 1
    print(f"  pos {m['id']}: {old} -> {hub['pos'][m['id']]} ({km(old, c):.0f} km)")
print("module points moved", npos)
F.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")) if "\": " not in F.read_text(encoding="utf-8")[:4000] else json.dumps(doc, ensure_ascii=False), encoding="utf-8")
