"""Drive time from each rental pickup airport to the main sight of every drivable module -> hubs/<hub>/car_airport_<CODE>.json
usage (repo root): python scripts/build_airport_routes.py okinawa:OKA tokyo:HND tokyo:NRT"""
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import car_osrm
AIRPORTS = {'OKA': (26.1958, 127.6459), 'HND': (35.5494, 139.7798), 'NRT': (35.7720, 140.3929), 'CTS': (42.7752, 141.6923), 'FUK': (33.5859, 130.4507), 'KIX': (34.4320, 135.2304), 'ITM': (34.7855, 135.4382), 'NGO': (34.8584, 136.8054), 'SDJ': (38.1397, 140.9170)}
ROOT = 'C:/Users/hmath/OneDrive/Claude/japan-planner/hubs/'
for spec in sys.argv[1:]:
    hub, code = spec.split(':')
    routes = json.load(open(ROOT + hub + '/car_osrm.json', encoding='utf8'))
    out_f = ROOT + '%s/car_airport_%s.json' % (hub, code)
    out = json.load(open(out_f, encoding='utf8')) if os.path.exists(out_f) else {}
    for mid, r in routes.items():
        if mid in out or not r.get('ok') or r['min'] > 300:
            continue
        la, lo = [float(x) for x in r['tgps'].split(',')]
        out[mid] = car_osrm.leg(AIRPORTS[code], (la, lo))
        json.dump(out, open(out_f, 'w', encoding='utf8'), indent=0)
    print(spec, len(out), flush=True)
