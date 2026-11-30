"""Merge driving data into the modules of hubs: m['car'].  usage (repo root): python scripts/merge_car_data.py okinawa [tokyo ...]
Sources (work folder, outside the repo): hubs/<hub>/car_osrm.json (OSRM time / km / toll estimate, see build_car_routes.py)
and hubs/<hub>/car_extra_NN.json (parking, road notes, car restrictions, researched by Haiku with sources + confidence).
m['car'] = {ok, min, km, tollEst, metroKm, rate ('good' <=180 min one way | 'long' <=300 | 'far' >300 | 'city' for city modules | 'none' when no road route),
            parking, parkingYenDay, roadNotes, carRestriction, bestStart, conf ('verified'|'partial'|'unverified'|'route-only'), why}"""
import sys, os, glob, json, math

ROOT = 'C:/Users/hmath/OneDrive/Claude/japan-planner/hubs/'


BASES = {'tokyo': (35.7141, 139.7774), 'osaka': (34.6659, 135.5013), 'nagoya': (35.1709, 136.8815), 'sendai': (38.2601, 140.8824), 'fukuoka': (33.5902, 130.4207), 'sapporo': (43.0687, 141.3508), 'okinawa': (26.2124, 127.6792)}


def hav(a, b):
    p1, p2 = math.radians(a[0]), math.radians(b[0])
    h = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(b[1] - a[1]) / 2) ** 2
    return 12742 * math.asin(math.sqrt(h))


# modules whose main sight is on an island: OSRM snaps the target to the nearest road on the main island, so the 'drive' time is meaningless
FERRY = {'okinawa': {'kerama-zamami-tokashiki', 'kume-island', 'ie-island'}}


def rate(kind, mins):
    if kind == 'city':
        return 'city'
    return 'good' if mins <= 180 else 'long' if mins <= 300 else 'far'


def apply(hub, mods):
    routes = json.load(open(ROOT + hub + '/car_osrm.json', encoding='utf8')) if os.path.exists(ROOT + hub + '/car_osrm.json') else {}
    extra = {}
    for f in sorted(glob.glob(ROOT + hub + '/car_extra_*.json')):
        extra.update(json.load(open(f, encoding='utf8')))
    n = 0
    for m in mods:
        r = routes.get(m['id'])
        if m['kind'] in ('arrival', 'departure') or r is None:
            m.pop('car', None)
            continue
        island = bool(r.get('ok') and r.get('tgps') and r['km'] < 0.9 * hav(BASES[hub], [float(x) for x in r['tgps'].split(',')]))  # a road route shorter than the straight line = the sight is on an island and OSRM snapped it to the mainland
        if not r.get('ok') or island or m['id'] in FERRY.get(hub, ()):
            m['car'] = {'ok': False, 'rate': 'none', 'why': r.get('why') or 'island: ferry or flight'}
            n += 1
            continue
        e = extra.get(m['id']) or {}
        c = {'ok': True, 'min': r['min'], 'km': r['km'], 'tollEst': r['tollEst'], 'metroKm': r.get('metroKm', 0), 'rate': rate(m['kind'], r['min']),
             'conf': e.get('confidence') or 'route-only'}
        for k in ('parking', 'parkingYenDay', 'roadNotes', 'carRestriction', 'bestStart'):
            if e.get(k) not in (None, ''):
                c[k] = e[k]
        m['car'] = c
        n += 1
    return n


if __name__ == '__main__':
    for hub in sys.argv[1:]:
        f = 'data/hub_%s.json' % hub
        d = json.load(open(f, encoding='utf8'))
        n = apply(hub, d['hub']['mods'])
        json.dump(d, open(f, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
        print(hub, 'hub modules with car data', n)
        if hub == 'tokyo' and os.path.exists('data/modules.json'):
            mods = json.load(open('data/modules.json', encoding='utf8'))
            n2 = apply(hub, mods)
            json.dump(mods, open('data/modules.json', 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
            print('tokyo data/modules.json with car data', n2)
