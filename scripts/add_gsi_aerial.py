"""Add GSI aerial-photo tiles (live, hot-linked) as a labelled fallback photo for outdoor stops that have no photo.
Input: a JSON-lines file {"module","name","lat","lon","src"} (coordinates found on Wikipedia / Wikidata / OSM pages).
Safety checks: coordinates must be inside Japan, within MAXKM of the module position stored in data/hub_*.json (hub.pos),
and the stop must still have no photo. Writes only data/aerial.json (keyed by the stop name; the page uses it ONLY in the hover tooltip, never as a card/cover/print photo).
Run from the repo root:  python scripts/add_gsi_aerial.py coords.jsonl [--dry]
Credit shown: 国土地理院 (GSI Tiles, "出典：地理院タイル"); the label says it is an aerial photo, not a picture of the place itself."""
import json, math, sys, glob
MAXKM, Z = 40.0, 16
src = sys.argv[1]; dry = "--dry" in sys.argv
def km(a, b):
    p = math.pi / 180; dl = (b[1] - a[1]) * p; x = dl * math.cos((a[0] + b[0]) / 2 * p); y = (b[0] - a[0]) * p
    return 6371 * math.hypot(x, y)
def tile(lat, lon, z):
    n = 2 ** z; x = int((lon + 180) / 360 * n); r = math.radians(lat); y = int((1 - math.log(math.tan(r) + 1 / math.cos(r)) / math.pi) / 2 * n); return x, y
pos = {}
for f in glob.glob("data/hub_*.json"):
    for k, v in json.load(open(f, encoding="utf8"))["hub"].get("pos", {}).items(): pos.setdefault(k, v)
photos = json.load(open("data/photos.json", encoding="utf8"))
try: aerial = json.load(open("data/aerial.json", encoding="utf8"))
except Exception: aerial = {}
hubphotos = set()
for f in glob.glob("data/hub_*.json"):
    hubphotos |= set((json.load(open(f, encoding="utf8")).get("photos") or {}).keys())
added = []; skipped = []
for line in open(src, encoding="utf8"):
    line = line.strip()
    if not line.startswith("{"): continue
    r = json.loads(line); name = r["name"]; lat, lon = float(r["lat"]), float(r["lon"])
    if name in photos or name in hubphotos or name in aerial: skipped.append((name, "already has a photo")); continue
    if not (24 <= lat <= 46 and 122 <= lon <= 146): skipped.append((name, "outside Japan")); continue
    m = pos.get(r["module"])
    if not m: skipped.append((name, "module position unknown")); continue
    d = km(m, [lat, lon])
    if d > MAXKM: skipped.append((name, f"{d:.0f} km from its module")); continue
    x, y = tile(lat, lon, Z)
    aerial[name] = {"f": f"https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{Z}/{x}/{y}.jpg", "a": "ภาพถ่ายทางอากาศ ไม่ใช่รูปจริงของจุดนี้ · 国土地理院", "l": "出典：地理院タイル", "p": "https://maps.gsi.go.jp/development/ichiran.html"}
    added.append((name, round(d, 1), r.get("src", "")))
print("added", len(added), "skipped", len(skipped))
for s in skipped: print("  skip", s)
for a in added: print("  add ", a[0][:60], a[1], "km", a[2][:60])
if not dry and added:
    json.dump(aerial, open("data/aerial.json", "w", encoding="utf8", newline=""), ensure_ascii=False, separators=(",", ":"))
    print("data/aerial.json written", len(aerial))
