"""Build the two raster base maps of the Okinawa hub (img/okinawa_near.webp, img/okinawa_wide2.webp) from OpenStreetMap tiles
and patch their extents into index.html (hubdata._maps.okinawa).  usage (repo root): python scripts/make_okinawa_maps.py
Small volume (about 40 tiles), cached in TILECACHE, identified user agent, 0.5 s between requests (OSM tile usage policy)."""
import os, io, json, math, re, time, urllib.request
from PIL import Image, ImageEnhance

TILECACHE = 'C:/Users/hmath/AppData/Local/Temp/claude/5fc1c69c9c22c418/cb412e9e-4765-4ebb-b7d0-e3d945b8c2f2/scratchpad/tilecache_okinawa'
UA = {'User-Agent': 'NihontabiMapBuilder/1.0 (https://nihontabi.web.app)'}
my = lambda la: math.asinh(math.tan(math.radians(la)))
inv = lambda y: math.degrees(math.atan(math.sinh(y)))


def tile(Z, x, y):
    os.makedirs(TILECACHE, exist_ok=True)
    fp = '%s/%d_%d_%d.png' % (TILECACHE, Z, x, y)
    if os.path.exists(fp):
        return Image.open(fp).convert('RGB')
    for a in range(4):
        try:
            data = urllib.request.urlopen(urllib.request.Request('https://tile.openstreetmap.org/%d/%d/%d.png' % (Z, x, y), headers=UA), timeout=30).read()
            break
        except Exception:
            time.sleep(3 * (a + 1))
    else:
        raise RuntimeError('tile fetch failed %d/%d/%d' % (Z, x, y))
    open(fp, 'wb').write(data)
    time.sleep(0.5)
    return Image.open(io.BytesIO(data)).convert('RGB')


def render(box, out, target_w, ratio):
    """box = (lon0, lon1, lat_centre); width from lon0..lon1, height = ratio * width in mercator units."""
    lon0, lon1, latc = box
    W = math.radians(lon1 - lon0)
    ymid = my(latc)
    lat0, lat1 = inv(ymid - ratio * W / 2), inv(ymid + ratio * W / 2)
    for Z in range(11, 5, -1):
        tx = lambda lon: (lon + 180) / 360 * 2 ** Z
        if (tx(lon1) - tx(lon0)) * 256 <= 1100:
            break
    ty = lambda lat: (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * 2 ** Z
    x0, x1, y0, y1 = int(tx(lon0)), int(tx(lon1)), int(ty(lat1)), int(ty(lat0))
    im = Image.new('RGB', ((x1 - x0 + 1) * 256, (y1 - y0 + 1) * 256))
    for x in range(x0, x1 + 1):
        for y in range(y0, y1 + 1):
            im.paste(tile(Z, x, y), ((x - x0) * 256, (y - y0) * 256))
    im = im.crop((round((tx(lon0) - x0) * 256), round((ty(lat1) - y0) * 256), round((tx(lon1) - x0) * 256), round((ty(lat0) - y0) * 256)))
    f = target_w / im.size[0]
    im = im.resize((target_w, round(im.size[1] * f)), Image.LANCZOS)
    im = ImageEnhance.Color(im).enhance(0.55)
    im.save(out, quality=78, method=6)
    return {'img': out, 'w': im.size[0], 'h': im.size[1], 'lon0': lon0, 'lon1': lon1, 'my0': my(lat0), 'my1': my(lat1)}


near = render((127.25, 128.25, 26.45), 'img/okinawa_near.webp', 750, 1.2)
wide = render((126.45, 128.95, 26.45), 'img/okinawa_wide2.webp', 1500, 1.3)
print('near', near)
print('wide', wide)
t = open('index.html', encoding='utf-8', newline='').read()
m = re.search(r'"okinawa": \{"near": \{[^}]*\}, "wide": \{[^}]*\}\}', t)
assert m, 'okinawa maps entry not found in index.html'
t = t[:m.start()] + '"okinawa": ' + json.dumps({'near': near, 'wide': wide}) + t[m.end():]
open('index.html', 'w', encoding='utf-8', newline='').write(t)
print('index.html patched')
