"""Day-map OSM rasters for the modules of the Okinawa hub -> img/maps/okinawa_<id>.jpg and hub_okinawa.json dmaps.
usage (repo root): python scripts/make_okinawa_daymaps.py   (only modules that have GPS stops and no dmap yet)
Same render as the older hubs (mkdaymaps_v3.py): stop bounding box + margin, OSM tiles (<=20), cached in TILECACHE, identified UA, 0.35 s between requests."""
import os, io, json, math, re, sys, time, urllib.request
from PIL import Image, ImageEnhance

TILECACHE = 'C:/Users/hmath/AppData/Local/Temp/claude/5fc1c69c9c22c418/cb412e9e-4765-4ebb-b7d0-e3d945b8c2f2/scratchpad/tilecache_okinawa'
UA = {'User-Agent': 'NihontabiMapBuilder/1.0 (https://nihontabi.web.app)'}
my = lambda la: math.asinh(math.tan(math.radians(la)))
cache = {}


def tile(Z, x, y):
    k = (Z, x, y)
    if k not in cache:
        fp = '%s/%d_%d_%d.png' % (TILECACHE, Z, x, y)
        if os.path.exists(fp):
            cache[k] = Image.open(fp).convert('RGB')
        else:
            for a in range(4):
                try:
                    data = urllib.request.urlopen(urllib.request.Request('https://tile.openstreetmap.org/%d/%d/%d.png' % (Z, x, y), headers=UA), timeout=30).read()
                    break
                except Exception:
                    time.sleep(3 * (a + 1))
            else:
                raise RuntimeError('tile fail')
            os.makedirs(TILECACHE, exist_ok=True)
            open(fp, 'wb').write(data)
            cache[k] = Image.open(io.BytesIO(data)).convert('RGB')
            time.sleep(0.35)
    return cache[k]


def render(fn, P, maxtiles=20):
    la = [p[0] for p in P]
    lo = [p[1] for p in P]
    lat0, lat1, lon0, lon1 = min(la), max(la), min(lo), max(lo)
    dl, dn = max(lat1 - lat0, 0.012), max(lon1 - lon0, 0.016)
    lat0 -= dl * .25; lat1 += dl * .25; lon0 -= dn * .25; lon1 += dn * .25
    # keep the picture roughly between 1:2 and 2:1 (width measured in mercator units): pad the short side
    wx = math.radians(lon1 - lon0); wy = my(lat1) - my(lat0)
    if wy > 2 * wx:
        c = (lon0 + lon1) / 2; h = math.degrees(wy / 2 / 2); lon0, lon1 = c - h, c + h
    elif wx > 2 * wy:
        c = (my(lat0) + my(lat1)) / 2; h = wx / 2 / 2; lat0 = math.degrees(math.atan(math.sinh(c - h))); lat1 = math.degrees(math.atan(math.sinh(c + h)))
    for Z in range(17, 5, -1):
        tx = lambda lon: (lon + 180) / 360 * 2 ** Z
        ty = lambda lat: (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * 2 ** Z
        x0, x1, y0, y1 = int(tx(lon0)), int(tx(lon1)), int(ty(lat1)), int(ty(lat0))
        if (x1 - x0 + 1) * (y1 - y0 + 1) <= maxtiles and (tx(lon1) - tx(lon0)) * 256 <= 1400:
            break
    im = Image.new('RGB', ((x1 - x0 + 1) * 256, (y1 - y0 + 1) * 256))
    for x in range(x0, x1 + 1):
        for y in range(y0, y1 + 1):
            im.paste(tile(Z, x, y), ((x - x0) * 256, (y - y0) * 256))
    im = im.crop((round((tx(lon0) - x0) * 256), round((ty(lat1) - y0) * 256), round((tx(lon1) - x0) * 256), round((ty(lat0) - y0) * 256)))
    im = ImageEnhance.Color(im).enhance(0.6)
    os.makedirs('img/maps', exist_ok=True)
    im.save(fn, quality=78)
    return {'img': fn, 'w': im.size[0], 'h': im.size[1], 'lon0': lon0, 'lon1': lon1, 'my0': my(lat0), 'my1': my(lat1)}


f = 'data/hub_okinawa.json'
d = json.load(open(f, encoding='utf8'))
dm = d.setdefault('dmaps', {})
n = 0
for m in d['hub']['mods']:
    P = []
    for s in m['day'].get('stops') or []:
        try:
            if s.get('gps'):
                P.append(tuple(map(float, re.split(r',\s*', str(s['gps'])))))
        except Exception:
            pass
    far = [i for i, s in enumerate(m['day'].get('stops') or []) if re.search(r'Terminal|Station|Airport|Port|Ferry|ターミナル|駅|空港|港', s.get('name') or '')]
    if len(P) > 2 and '--keep-hubs' not in sys.argv:  # bus terminals / stations far from the sights stretch the map: drop them when 2+ other points exist
        pts2 = [tuple(map(float, re.split(r',\s*', str(s['gps'])))) for i, s in enumerate(m['day'].get('stops') or []) if s.get('gps') and i not in far]
        if len(pts2) >= 2:
            P = pts2
    if not P or (m['id'] in dm and '--redo' not in sys.argv):
        continue
    try:
        dm[m['id']] = render('img/maps/okinawa_%s.jpg' % m['id'], P)
        n += 1
        print(m['id'], dm[m['id']]['w'], 'x', dm[m['id']]['h'], flush=True)
    except Exception as e:
        print('fail', m['id'], e, flush=True)
json.dump(d, open(f, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
print('day maps added', n, 'total', len(dm))
