"""OSRM helpers shared by the self-drive scripts (public OSRM demo server, 1 request/second, identified User-Agent).
leg(a, b) -> {ok, km, min, tollKm, metroKm, tollEst, ferry} for lat/lon pairs; results are ESTIMATES (see build_car_routes.py)."""
import re, json, time, urllib.request

CAR_FACTOR = 1.25
UA = {'User-Agent': 'NihontabiRouteBot/1.0 (https://nihontabi.web.app)'}
_last = [0.0]
_cache = {}


def leg(a, b):
    k = (round(a[0], 4), round(a[1], 4), round(b[0], 4), round(b[1], 4))
    if k in _cache:
        return _cache[k]
    wait = 1.1 - (time.time() - _last[0])
    if wait > 0:
        time.sleep(wait)
    _last[0] = time.time()
    u = 'https://router.project-osrm.org/route/v1/driving/%.5f,%.5f;%.5f,%.5f?overview=false&steps=true' % (a[1], a[0], b[1], b[0])
    r = None
    for t in range(3):
        try:
            r = json.loads(urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=40).read())
            break
        except Exception as e:
            if getattr(e, 'code', None) == 400:
                break
            time.sleep(5 * (t + 1))
    if not r or r.get('code') != 'Ok':
        res = {'ok': False}
    else:
        rt = r['routes'][0]
        toll = metro = ferry = 0.0
        for lg in rt['legs']:
            for st in lg['steps']:
                if st.get('mode') == 'ferry':
                    ferry += st['distance']
                ref = st.get('ref') or ''
                if re.search(r'(^|;\s*)(E\d+[A-Z]?)(;|$)', ref):
                    toll += st['distance']
                elif re.search(r'(^|;\s*)([CSYB]\d+)(;|$)', ref):
                    metro += st['distance']
        if ferry > 0:
            res = {'ok': False, 'ferry': True}
        else:
            t_km, m_km = toll / 1000, metro / 1000
            est = (150 + 25 * t_km if t_km > 0 else 0) + (700 if m_km > 0 else 0)
            res = {'ok': True, 'km': round(rt['distance'] / 1000, 1), 'min': round(rt['duration'] / 60 * CAR_FACTOR / 5) * 5,
                   'tollKm': round(t_km, 1), 'metroKm': round(m_km, 1), 'tollEst': int(round(est / 100.0) * 100)}
    _cache[k] = res
    return res
