"""One-off data repairs from the December 2026 review (idempotent): Shiraito Falls photo per place, Hinokinai coordinates, the withdrawn
Kansai Area Pass, and source links that opened raw Wikipedia API output instead of the article.  Usage: python3 scripts/fix_misc_data.py"""
import collections, json, pathlib, re, sys, urllib.parse
R = pathlib.Path(__file__).resolve().parent.parent; sys.path.insert(0, str(R / "scripts"))
from en_add import En
from en_hash import trh
c = collections.Counter()
KARU = {"f": "at07:13", "a": "663highland", "l": "CC BY 2.5", "p": "https://commons.wikimedia.org/wiki/File:Karuizawa_shiraito-no-taki03s3200.jpg"}
HINO = "39.59965, 140.55863"
near = lambda g, a, b: bool((m := re.findall(r"-?\d+\.\d+", str(g))) and len(m) > 1 and abs(float(m[0]) - a) < .2 and abs(float(m[1]) - b) < .2)
def wiki(u):
    m = re.match(r"https?://([a-z]+)\.wikipedia\.org/w/api\.php\?(.*)$", u)
    if not m: return u
    q = urllib.parse.parse_qs(m.group(2)); t = (q.get("titles") or [""])[0].split("|")[0].strip()
    return f"https://{m.group(1)}.wikipedia.org/wiki/{urllib.parse.quote(t.replace(' ', '_'), safe='/:()')}" if t else None
def fix(o, en):
    if isinstance(o, list):
        out = []
        for x in o:
            if isinstance(x, dict) and isinstance(x.get("u"), str) and "/w/api.php" in x["u"]:
                n = wiki(x["u"]); c["api link"] += 1
                if not n: continue
                x["u"] = n
            elif isinstance(x, str) and re.match(r"https?://[a-z]+\.wikipedia\.org/w/api\.php", x):
                n = wiki(x); c["api link"] += 1
                if not n: continue
                x = n
            out.append(fix(x, en))
        return out
    if not isinstance(o, dict): return o
    nm = str(o.get("name") or "")
    if re.search("桧木内川堤|檜木内川堤", nm) and o.get("gps") != HINO and "stops" not in o:
        old = str(o.get("gps") or ""); o["gps"] = HINO; c["hinokinai"] += 1
        if old and isinstance(o.get("map"), str) and old.split(",")[0][:7] in o["map"]: o["map"] = "https://www.google.com/maps/search/?api=1&query=" + urllib.parse.quote(HINO)
    if nm == "Shiraito Falls (白糸の滝)" and near(o.get("gps"), 36.41, 138.59): o["name"] = "Shiraito Falls, Karuizawa (白糸の滝)"; c["shiraito"] += 1
    if isinstance(o.get("ok"), list) and "kansai_area_pass" in o["ok"]:
        o["ok"] = [x for x in o["ok"] if x != "kansai_area_pass"]; c["kansai area pass"] += 1
        old = str(o.get("note") or ""); n = re.sub(r",?\s*Kansai Area Pass(?![^,·]*(?:เลิก|ยุติ))", "", old)
        if n != old and (e := en.get(old)): en(n, re.sub(r",?\s*(?:and )?Kansai Area Pass", "", e))
        o["note"] = n
    return {k: fix(v, en) for k, v in o.items()}
for f in [f"hub_{h}" for h in "tokyo osaka nagoya fukuoka sapporo sendai okinawa".split()] + ["plans", "modules"]:
    p = R / f"data/{f}.json"; raw = p.read_text(encoding="utf-8"); D = json.loads(raw); en = En(f.replace("hub_", "")); D = fix(D, en)
    if isinstance(D, dict) and isinstance(D.get("photos"), dict):
        ph = D["photos"]
        if f != "hub_nagoya" and f != "hub_fukuoka":
            for k in [k for k in ph if k.startswith("Shiraito Falls")]:
                if ph[k] != KARU: ph[k] = dict(KARU); c["photo"] += 1
        if (f == "hub_tokyo" or "Shiraito Falls, Karuizawa (白糸の滝)" in json.dumps(D, ensure_ascii=False)) and "Shiraito Falls, Karuizawa (白糸の滝)" not in ph: ph["Shiraito Falls, Karuizawa (白糸の滝)"] = dict(KARU); c["photo"] += 1
    sep = (",", ":") if not re.search(r'"(?:: |, )["\[{]', raw[:3000]) else None
    n = json.dumps(D, ensure_ascii=False, separators=sep)
    if n != raw: p.write_text(n, encoding="utf-8")
    en.save()
print(dict(c))
