#!/usr/bin/env python3
"""Municipality name (Japanese) for every coordinate used by food items and by the stops of their day -> tools/tabelog/muni.json
{"34.66890,135.50110": "大阪市", ...}. Used by scripts/add_tabelog_links.py so the Tabelog search area comes from WHERE the food is, not from word matching.
Boundaries: 国土数値情報 行政区域データ N03 2021 (MLIT, Japan), simplified by smartnews-smri/japan-topography (data/municipality/geojson/s0010).
Usage (repo root): python3 tools/tabelog/build_muni.py <dir with N03-21_XX_210101.json saved as pXX.json>
Ordinance-designated cities give the city (札幌市), Tokyo's special wards the ward (台東区), everything else the 市/町/村. A point just off the simplified coast takes the nearest municipality within ~3 km."""
import json, re, glob, sys, pathlib, math
ROOT = pathlib.Path(__file__).resolve().parents[2]
G = re.compile(r"^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$")


def key(s):
    m = G.match(str(s or ""))
    return f"{float(m.group(1)):.5f},{float(m.group(2)):.5f}" if m else None


def days():
    for f in sorted((ROOT / "data").glob("hub_*.json")):
        H = json.loads(f.read_text(encoding="utf-8"))["hub"]
        for p in H["plans"]:
            yield from p["days"]
        for m in H["mods"]:
            yield m.get("day") or {}
    for p in json.loads((ROOT / "data/plans.json").read_text(encoding="utf-8")):
        yield from p["days"]
    for m in json.loads((ROOT / "data/modules.json").read_text(encoding="utf-8")):
        yield m.get("day") or {}


def main(src):
    pts = {k for d in days() if d.get("eats") for x in (d.get("eats") or []) + (d.get("stops") or []) if (k := key(x.get("gps")))}
    polys = []
    for f in sorted(glob.glob(src + "/p*.json")):
        for ft in json.load(open(f, encoding="utf-8"))["features"]:
            p, g = ft["properties"], ft["geometry"]
            if not g:
                continue
            c3, c4 = p.get("N03_003"), p.get("N03_004")
            name = c3 if c3 and c3.endswith("市") else c4
            if not name or name == "所属未定地":
                continue
            for poly in ([g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]):
                r = poly[0]
                xs, ys = [q[0] for q in r], [q[1] for q in r]
                polys.append((min(xs), min(ys), max(xs), max(ys), r, poly[1:], name))

    def inside(x, y, r):
        ok, j = False, len(r) - 1
        for i in range(len(r)):
            (x1, y1), (x2, y2) = r[i][:2], r[j][:2]
            if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
                ok = not ok
            j = i
        return ok

    out, near, miss = {}, 0, []
    for k in sorted(pts):
        y, x = map(float, k.split(","))
        hit = next((n for a, b, c, d, r, holes, n in polys if a <= x <= c and b <= y <= d and inside(x, y, r) and not any(inside(x, y, h) for h in holes)), None)
        if not hit:
            best = None
            for a, b, c, d, r, holes, n in polys:
                if a - .04 <= x <= c + .04 and b - .04 <= y <= d + .04:
                    for q in r:
                        e = math.hypot((q[0] - x) * 91, (q[1] - y) * 111)
                        if best is None or e < best[0]:
                            best = (e, n)
            if best and best[0] <= 3:
                hit = best[1]; near += 1
        if hit:
            out[k] = hit
        else:
            miss.append(k)
    (ROOT / "tools/tabelog/muni.json").write_text(json.dumps(out, ensure_ascii=False, indent=0, sort_keys=True), encoding="utf-8")
    print("points", len(pts), "found", len(out), "nearest-used", near, "missing", len(miss), miss[:10])


if __name__ == "__main__":
    main(sys.argv[1])
