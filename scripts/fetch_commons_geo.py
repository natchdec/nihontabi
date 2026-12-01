"""Fourth photo source: geotagged Wikimedia Commons photos taken within a few hundred metres of the place.
usage (repo root): python scripts/fetch_commons_geo.py <hub> <prefix> <rows.json> [radius_m]
rows.json = [{"key": stop name, "gps": [lat, lon] | null, "mpos": [lat, lon] (module position, used to bias the geocoder)}]
A place without gps is geocoded with Photon (photon.komoot.io) and accepted only if the result lies in the hub's box and its name matches.
Writes hubs/<hub>/photos_geo_<hub>.json {key: {f, a, l, p, t, d (distance m)}} and contact sheets hubs/<hub>/sheet_geo_<hub>_N.jpg: EVERY photo must be
checked by eye (a geotagged photo is near the place, not necessarily OF the place). One request per second, >= 5 s between downloads."""
import sys, os, re, json, io, time, html, math, urllib.request, urllib.parse
from PIL import Image, ImageDraw

HUB, PREFIX, ROWS = sys.argv[1], sys.argv[2], sys.argv[3]
RADIUS = int(sys.argv[4]) if len(sys.argv) > 4 else 250
BOX = {'okinawa': (24.0, 27.9, 122.5, 131.5), 'tokyo': (33.0, 37.6, 137.0, 141.2), 'osaka': (33.4, 35.8, 134.0, 136.9), 'nagoya': (34.4, 36.8, 136.0, 138.2),
       'sendai': (37.0, 41.6, 139.0, 142.2), 'fukuoka': (30.2, 34.8, 128.5, 132.2), 'sapporo': (41.3, 45.6, 139.3, 146.0)}[HUB]
BADFILE = re.compile(r'montage|collage|map[_ .-]|flag|logo|emblem|symbol|sign[_ .]|poster|diagram|aerial|satellite|panoramio|\.svg|\.pdf|\.tif|\.png', re.I)
ROOT = 'C:/Users/hmath/OneDrive/Claude/japan-planner/'
OUTJ = ROOT + 'hubs/%s/photos_geo_%s.json' % (HUB, HUB)
UA = {'User-Agent': 'NihontabiPhotoBot/1.0 (https://nihontabi.web.app)'}
CJK = re.compile(r'[\u3040-\u30ff\u3400-\u9fff]+')
OK_LIC = re.compile(r'^(CC0|Public domain|PD|CC BY(-SA)?( \d(\.\d)?)?( [A-Za-z]+)?)$', re.I)
STOPW = {'park', 'beach', 'island', 'station', 'cape', 'castle', 'museum', 'market', 'village', 'okinawa', 'naha', 'with', 'from', 'near', 'road', 'street', 'tour', 'view', 'the', 'and', 'sapporo', 'hokkaido'}
last = [0.0]


def get(url, binary=False, tries=4):
    for a in range(tries):
        try:
            d = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40).read()
            return d if binary else json.loads(d)
        except Exception as e:
            time.sleep(60 if getattr(e, 'code', None) == 429 else 4 * (a + 1))
    return None


def pace(sec=1.0):
    wait = sec - (time.time() - last[0])
    if wait > 0:
        time.sleep(wait)
    last[0] = time.time()


def hav(a, b):
    p1, p2 = math.radians(a[0]), math.radians(b[0])
    dl = math.radians(b[1] - a[1]); dp = p2 - p1
    return 12742000 * math.asin(math.sqrt(math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2))


def in_box(la, lo):
    return BOX[0] <= la <= BOX[1] and BOX[2] <= lo <= BOX[3]


def geocode(name, bias):
    ja = [j for j in CJK.findall(name) if len(j) >= 2]
    lat = re.findall(r"[A-Za-z][A-Za-z'\-]{3,}", re.sub(CJK, ' ', name))
    q = ja[0] if ja else ' '.join(lat[:4])
    if not q:
        return None
    pace(1.2)
    url = 'https://photon.komoot.io/api/?' + urllib.parse.urlencode({'q': q, 'limit': 3, **({'lat': bias[0], 'lon': bias[1]} if bias else {})})
    r = get(url)
    for f in (r or {}).get('features', []):
        lo, la = f['geometry']['coordinates']
        p = f.get('properties', {})
        txt = ' '.join(str(p.get(k, '')) for k in ('name', 'street', 'city', 'district', 'county')).lower()
        okname = any(j in txt for j in ja) or any(w.lower() in txt for w in lat if w.lower() not in STOPW and len(w) >= 4)
        if in_box(la, lo) and okname:
            return [la, lo]
    return None


def geo_files(c):
    pace(1.0)
    r = get('https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode(dict(action='query', format='json', list='geosearch', gscoord='%f|%f' % (c[0], c[1]), gsradius=RADIUS, gsnamespace=6, gslimit=25)))
    return [(x['title'], x['dist']) for x in ((r or {}).get('query', {}).get('geosearch', []))]


def info(titles):
    if not titles:
        return {}
    pace(1.0)
    r = get('https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode(dict(action='query', format='json', titles='|'.join(titles), prop='imageinfo', iiprop='url|size|extmetadata', iiurlwidth=640)))
    return {pg['title']: (pg.get('imageinfo') or [None])[0] for pg in ((r or {}).get('query', {}).get('pages', {})).values()}


rows = json.load(open(ROWS, encoding='utf8'))
res = json.load(open(OUTJ, encoding='utf8')) if os.path.exists(OUTJ) else {}
used = {v['t'] for v in res.values() if v}
try:
    for v in json.load(open(ROOT + 'deploy/data/hub_%s.json' % HUB, encoding='utf8'))['photos'].values():
        if isinstance(v, dict) and v.get('p'):
            used.add('File:' + urllib.parse.unquote(str(v['p']).split('File:')[-1]).replace('_', ' '))
except Exception:
    pass
print('targets', len(rows), flush=True)
for i, rw in enumerate(rows):
    n = rw['key']
    if n in res:
        continue
    c = rw.get('gps')
    if isinstance(c, str):
        try:
            c = [float(x) for x in c.replace(' ', '').split(',')]
        except Exception:
            c = None
    if isinstance(c, (list, tuple)):
        try:
            c = [float(c[0]), float(c[1])]
        except Exception:
            c = None
    c = c or geocode(n, rw.get('mpos'))
    if not c:
        res[n] = None; json.dump(res, open(OUTJ, 'w', encoding='utf8'), ensure_ascii=False); continue
    files = [(t, d) for t, d in geo_files(c) if not BADFILE.search(t) and t not in used]
    inf = info([t for t, _ in files[:12]])
    got = None
    for t, d in files[:12]:
        ii = inf.get(t)
        if not ii:
            continue
        md = ii.get('extmetadata', {})
        cl = lambda s: re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s or ''))).strip()
        lic = cl(md.get('LicenseShortName', {}).get('value', ''))
        w, h = ii.get('width', 0), ii.get('height', 0)
        if OK_LIC.match(lic) and w >= 640 and h >= 400 and w >= h:
            au = cl(md.get('Artist', {}).get('value', '')) or 'Wikimedia Commons contributor'
            got = (t, d, ii, lic, au[:87] + '...' if len(au) > 90 else au)
            break
    if not got:
        res[n] = None; json.dump(res, open(OUTJ, 'w', encoding='utf8'), ensure_ascii=False); continue
    t, d, ii, lic, au = got
    pace(5.5)
    data = get(ii['thumburl'], binary=True)
    if not data:
        res[n] = None; continue
    im = Image.open(io.BytesIO(data)).convert('RGB')
    sc = max(640 / im.width, 400 / im.height)
    im = im.resize((round(im.width * sc), round(im.height * sc)), Image.LANCZOS)
    l, tp = (im.width - 640) // 2, (im.height - 400) // 2
    im = im.crop((l, tp, l + 640, tp + 400))
    fn = 'img/p/x/%s-%s-%03d.webp' % (PREFIX, HUB, i)
    im.save(ROOT + 'deploy/' + fn, quality=80, method=6)
    used.add(t)
    res[n] = {'f': fn, 'a': au, 'l': lic, 'p': ii.get('descriptionurl'), 't': t, 'd': round(d)}
    print('%3d ok %4dm %s <- %s' % (i, d, n[:30].encode('ascii', 'replace').decode(), t[:40].encode('ascii', 'replace').decode()), flush=True)
    json.dump(res, open(OUTJ, 'w', encoding='utf8'), ensure_ascii=False)
json.dump(res, open(OUTJ, 'w', encoding='utf8'), ensure_ascii=False)
ok = [(k, v) for k, v in res.items() if v]
print('done: found', len(ok), 'of', len(res), flush=True)
for s0 in range(0, len(ok), 20):
    sheet = Image.new('RGB', (320 * 5, 216 * 4), 'white')
    dr = ImageDraw.Draw(sheet)
    for j, (k, v) in enumerate(ok[s0:s0 + 20]):
        sheet.paste(Image.open(ROOT + 'deploy/' + v['f']).resize((320, 200)), ((j % 5) * 320, (j // 5) * 216 + 16))
        dr.text(((j % 5) * 320 + 2, (j // 5) * 216 + 2), '%d %dm' % (s0 + j, v['d']), fill='black')
    sheet.save(ROOT + 'hubs/%s/sheet_geo_%s_%d.jpg' % (HUB, HUB, s0 // 20), quality=80)
