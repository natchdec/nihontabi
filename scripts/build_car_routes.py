"""Driving time / distance / toll-road distance from the hub base to the main sight of every module, from OpenStreetMap data via the public OSRM server.
usage (repo root): python scripts/build_car_routes.py okinawa [tokyo ...]      -> WORK/<hub>/car_osrm.json  {module id: {...}}
OSRM demo server policy: light use, identified User-Agent, 1 request per second. Results are ESTIMATES (free-flow car profile, no traffic, no snow):
Japanese speed limits are lower than the profile assumes, so a factor is applied (CAR_FACTOR). Toll road distance = steps whose OSM road ref is an expressway code (E##); urban expressways (C/S/Y/B + number) are counted separately. Toll estimate = 150 + 25 yen/km on E roads + 700 flat if an urban expressway is used: a rough ordinary-car estimate (+-30%), NOT a quote."""
import sys, os, re, json, time, urllib.request, urllib.parse

BASES = {  # hub: (lat, lon, name)
    'tokyo': (35.7141, 139.7774, 'Ueno'), 'osaka': (34.6659, 135.5013, 'Namba'), 'nagoya': (35.1709, 136.8815, 'Nagoya Station'),
    'sendai': (38.2601, 140.8824, 'Sendai Station'), 'fukuoka': (33.5902, 130.4207, 'Hakata Station'), 'sapporo': (43.0687, 141.3508, 'Sapporo Station'),
    'okinawa': (26.2124, 127.6792, 'Asahibashi / Naha Bus Terminal'),
}
CAR_FACTOR = 1.25  # OSRM car profile is optimistic for Japan (speed limits 40-80 km/h, signals, expressway 80-100)
UA = {'User-Agent': 'NihontabiRouteBot/1.0 (https://nihontabi.web.app)'}
ROOT = 'C:/Users/hmath/OneDrive/Claude/japan-planner/'
last = [0.0]


def route(a, b):
    wait = 1.1 - (time.time() - last[0])
    if wait > 0:
        time.sleep(wait)
    last[0] = time.time()
    u = 'https://router.project-osrm.org/route/v1/driving/%.5f,%.5f;%.5f,%.5f?overview=false&steps=true' % (a[1], a[0], b[1], b[0])
    for t in range(3):
        try:
            return json.loads(urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=40).read())
        except Exception as e:
            if getattr(e, 'code', None) == 400:
                return None
            time.sleep(5 * (t + 1))
    return None


def target(m):
    for s in m['day'].get('stops') or []:
        n = s.get('name') or ''
        if s.get('gps') and not re.search(r'Bus Terminal|Station|Airport|Port|Ferry|ターミナル|駅|空港|港|สถานี|ท่าเรือ|บัสเทอร์มินัล', n):
            la, lo = [float(x) for x in re.split(r',\s*', s['gps'])]
            return (la, lo), n
    return None, None


def main():
    for hub in sys.argv[1:]:
        base = BASES[hub]
        H = json.load(open('data/hub_%s.json' % hub, encoding='utf8'))['hub']
        mods = list(H['mods'])
        if hub == 'tokyo' and os.path.exists('data/modules.json'):
            mods += json.load(open('data/modules.json', encoding='utf8'))
        out_f = ROOT + 'hubs/%s/car_osrm.json' % hub
        out = json.load(open(out_f, encoding='utf8')) if os.path.exists(out_f) else {}
        for m in mods:
            if m['id'] in out or m['kind'] in ('arrival', 'departure'):
                continue
            pt, name = target(m)
            if not pt:
                out[m['id']] = {'ok': False, 'why': 'no geocoded sight'}
                continue
            r = route(base[:2], pt)
            if not r or r.get('code') != 'Ok':
                out[m['id']] = {'ok': False, 'why': 'no road route (island / ferry / flight)', 'target': name}
            else:
                rt = r['routes'][0]
                toll = metro = ferry = 0.0
                for leg in rt['legs']:
                    for st in leg['steps']:
                        if st.get('mode') == 'ferry':
                            ferry += st['distance']
                        ref = st.get('ref') or ''
                        if re.search(r'(^|;\s*)(E\d+[A-Z]?)(;|$)', ref):
                            toll += st['distance']
                        elif re.search(r'(^|;\s*)([CSYB]\d+)(;|$)', ref):
                            metro += st['distance']  # urban expressway (Shuto, Hanshin, Nagoya, Fukuoka, Hokkaido ring...): flat fares
                if ferry > 0:
                    out[m['id']] = {'ok': False, 'why': 'route needs a ferry (island)', 'target': name}
                else:
                    t_km, m_km = toll / 1000, metro / 1000
                    est = (150 + 25 * t_km if t_km > 0 else 0) + (700 if m_km > 0 else 0)
                    out[m['id']] = {'ok': True, 'km': round(rt['distance'] / 1000, 1), 'min': round(rt['duration'] / 60 * CAR_FACTOR / 5) * 5,
                                    'tollKm': round(t_km, 1), 'metroKm': round(m_km, 1), 'tollEst': int(round(est / 100.0) * 100), 'target': name, 'tgps': '%.5f, %.5f' % pt}
            json.dump(out, open(out_f, 'w', encoding='utf8'), ensure_ascii=False, indent=0)
            print(hub, m['id'], out[m['id']].get('min'), out[m['id']].get('km'), flush=True)
        print(hub, 'done', len(out))


main()
