#!/usr/bin/env python3
"""Nearest numbered station exit for places in the big cities (data/exits.json).
  python3 scripts/build_exits.py <entrances.json: [[lat, lon, ref, name], ...]>   from OpenStreetMap (railway=subway_entrance with ref, ODbL; credited in credits.html)
A place gets a hint when a numbered exit is within 450 m (straight line), the exit belongs to one clear station, and that station is the closest one to the place or nearly so."""
import collections, glob, json, math, re, sys
E = json.load(open(sys.argv[1])); ST = json.load(open("data/stations.json"))["s"]; km = lambda a, b: math.hypot((a[0] - b[0]) * 111.2, (a[1] - b[1]) * 91.3)
G = collections.defaultdict(list)
for i, s in enumerate(ST): G[round(s[2], 2), round(s[3], 2)].append((s[2], s[3], s[0], s[1]))
def stations(p, r): return sorted((km(p, s), s[2], s[3]) for i in (-.01, 0, .01) for j in (-.01, 0, .01) for s in G.get((round(round(p[0], 2) + i, 2), round(round(p[1], 2) + j, 2)), []) if km(p, s) <= r)
X = collections.defaultdict(list)
for a, b, ref, nm in E:
    ref = ref.strip()
    if not re.fullmatch(r"[A-Za-z]{0,2}-?\d{1,3}-?[A-Za-z]?|[A-Z]", ref): continue
    st = stations((a, b), .45)
    # an exit named after a station keeps it; otherwise the closest station must be clearly closer than the next one with another name
    own = [s for s in st if s[2] and s[2] in nm] or st[:1]
    if not own: continue
    other = [s for s in st if s[1] != own[0][1]]
    if other and own[0][0] > .12 and other[0][0] < own[0][0] * 1.4 and not (own[0][2] and own[0][2] in nm): continue
    X[round(a, 2), round(b, 2)].append((a, b, ref, own[0][1], own[0][2]))
P = {}
def walk(o):
    if isinstance(o, dict):
        m = re.match(r"^\s*(-?\d+\.?\d*),\s*(-?\d+\.?\d*)", o["gps"]) if isinstance(o.get("gps"), str) and "name" in o else None
        if m and not re.search(r"Station|สถานี|Airport|สนามบิน|駅|→", o["name"]): P.setdefault("%.4f,%.4f" % (float(m[1]), float(m[2])), (float(m[1]), float(m[2]), o["name"], str(o.get("hi", "")) + " " + str(o.get("tip", ""))))
        for v in o.values(): walk(v)
    elif isinstance(o, list):
        for v in o: walk(v)
for f in glob.glob("data/hub_*.json") + ["data/modules.json", "data/plans.json"]: walk(json.load(open(f)))
out = {}; chk = []
for k, (a, b, nm, tx) in P.items():
    c = sorted((km((a, b), x), x[2], x[3], x[4]) for i in (-.01, 0, .01) for j in (-.01, 0, .01) for x in X.get((round(round(a, 2) + i, 2), round(round(b, 2) + j, 2)), []))
    if not c or c[0][0] > .45: continue
    out[k] = [c[0][2], c[0][1], int(round(c[0][0] * 1.3 / 4 * 60)) or 1]
    m = re.search(r"([A-Z][A-Za-z\-]+)[^.;|]{0,25}?(?:ทางออก|\bExit)\s*([A-Z]?\d+[a-z]?)", tx)
    if m: chk.append((nm[:34], "text:", m[1], m[2], "map:", out[k]))
json.dump(out, open("data/exits.json", "w"), ensure_ascii=False, separators=(",", ":")); print(len(P), "places,", len(out), "with an exit hint"); [print(" ", *c) for c in chk]
