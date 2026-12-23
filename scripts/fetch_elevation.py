#!/usr/bin/env python3
"""Height above sea level of every place in the plans (data/elev.json), for the uphill part of the daily walking estimate.
Source: Open-Meteo elevation API (Copernicus DEM, 90 m grid). Only new places are asked for: python3 scripts/fetch_elevation.py"""
import glob, json, os, re, time, urllib.request
F = "data/elev.json"; old = json.load(open(F)) if os.path.exists(F) else {}; pts = set()
def walk(o):
    if isinstance(o, dict):
        m = re.match(r"^\s*(-?\d+\.?\d*),\s*(-?\d+\.?\d*)", o["gps"]) if isinstance(o.get("gps"), str) else None
        if m: pts.add("%.3f,%.3f" % (float(m[1]), float(m[2])))
        for v in o.values(): walk(v)
    elif isinstance(o, list):
        for v in o: walk(v)
for f in glob.glob("data/hub_*.json") + ["data/modules.json", "data/plans.json"]:
    d = json.load(open(f))
    for x in ((d["hub"]["plans"] + d["hub"].get("mods", [])) if isinstance(d, dict) else d):
        for day in x.get("days", []) + [x.get("day") or {}]: walk(day.get("stops") or [])
new = sorted(pts - set(old)); print(len(pts), "places,", len(new), "new")
for i in range(0, len(new), 100):
    b = new[i:i + 100]; u = "https://api.open-meteo.com/v1/elevation?latitude=%s&longitude=%s" % (",".join(p.split(",")[0] for p in b), ",".join(p.split(",")[1] for p in b))
    for t in range(4):
        try: r = json.load(urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0 (compatible; data-fetch/1.0)"}), timeout=40))["elevation"]; break
        except Exception as e: print(e); time.sleep(20)
    else: raise SystemExit("stopped")
    old.update({p: round(v) for p, v in zip(b, r)}); time.sleep(1.2)
json.dump({k: old[k] for k in sorted(pts) if k in old}, open(F, "w"), separators=(",", ":")); print("wrote", F)
