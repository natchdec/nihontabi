"""Second photo source for a hub: the lead image of the place's Wikipedia page (ja, else en), taken from Wikimedia Commons.
usage (repo root): python scripts/fetch_wiki_photos.py okinawa <prefix> <names.json>
names.json = list of stop names without a photo. Writes hubs/<hub>/photos_wiki_<hub>.json {stop name: {f, a, l, p, t, w}} and contact sheets
hubs/<hub>/sheet_wiki_<hub>_N.jpg for review by eye.
Rules: the Wikipedia page must have coordinates inside the hub's bounding box (so '松山' never matches Matsuyama); the file must be CC0 / PD / CC BY / CC BY-SA,
>= 640x400; one file is used for one stop only. One request per second, >= 5 s between image downloads."""
import sys, os, re, json, io, time, html, urllib.request, urllib.parse
from PIL import Image, ImageDraw

HUB, PREFIX, NAMES = sys.argv[1], sys.argv[2], sys.argv[3]
BOX = {'okinawa': (24.0, 27.9, 122.5, 131.5), 'tokyo': (33.0, 37.6, 137.0, 141.2), 'osaka': (33.4, 35.8, 134.0, 136.9), 'nagoya': (34.4, 36.8, 136.0, 138.2),
       'sendai': (37.0, 41.6, 139.0, 142.2), 'fukuoka': (30.2, 34.8, 128.5, 132.2), 'sapporo': (41.3, 45.6, 139.3, 146.0)}[HUB]
BADFILE = re.compile(r'montage|collage|map[_ .-]|flag|logo|emblem|symbol|sign[_ .]|poster|diagram|aerial|satellite|\.svg|\.pdf', re.I)
ROOT = 'C:/Users/hmath/OneDrive/Claude/japan-planner/'
OUTJ = ROOT + 'hubs/%s/photos_wiki_%s.json' % (HUB, HUB)
UA = {'User-Agent': 'NihontabiPhotoBot/1.0 (https://nihontabi.web.app)'}
CJK = re.compile(r'[\u3040-\u30ff\u3400-\u9fff]+')
OK_LIC = re.compile(r'^(CC0|Public domain|PD|CC BY(-SA)?( \d(\.\d)?)?( [A-Za-z]+)?)$', re.I)
GENERIC = re.compile(r'^(ยุยเรล|ถนน|ร้าน|ย่าน|ป้าย|มื้อ|เดิน|เช็ค|ซื้อ|กลับ)')
last = [0.0]


def get(url, binary=False, tries=4):
    for a in range(tries):
        try:
            d = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40).read()
            return d if binary else json.loads(d)
        except Exception as e:
            time.sleep(60 if getattr(e, 'code', None) == 429 else 4 * (a + 1))
    return None


def api(lang, **p):
    p.update(format='json')
    wait = 1.0 - (time.time() - last[0])
    if wait > 0:
        time.sleep(wait)
    last[0] = time.time()
    return get('https://%s.wikipedia.org/w/api.php?' % lang + urllib.parse.urlencode(p))


def in_box(co):
    return any(BOX[0] <= c['lat'] <= BOX[1] and BOX[2] <= c['lon'] <= BOX[3] for c in co or [])


def page_image(lang, term):
    """lead image file name of the page called `term` (or its best search hit) if the page is located in the hub's box"""
    for mode in ('title', 'search'):
        if mode == 'title':
            r = api(lang, action='query', titles=term, prop='coordinates|pageimages', piprop='name', redirects=1, colimit=5)
        else:
            r = api(lang, action='query', generator='search', gsrsearch=term + (' 沖縄' if lang == 'ja' else ' Okinawa'), gsrlimit=2, prop='coordinates|pageimages', piprop='name', colimit=5)
        for pg in ((r or {}).get('query', {}).get('pages', {})).values():
            if pg.get('pageimage') and in_box(pg.get('coordinates')):
                if mode == 'search' and not (term in pg.get('title', '') or pg.get('title', '') in term):
                    continue
                return pg['pageimage'], pg['title']
    return None, None


def commons(file):
    if BADFILE.search(file):
        return None
    r = get('https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode(dict(action='query', format='json', titles='File:' + file, prop='imageinfo', iiprop='url|size|extmetadata', iiurlwidth=640)))
    time.sleep(1.0)
    for pg in ((r or {}).get('query', {}).get('pages', {})).values():
        ii = (pg.get('imageinfo') or [None])[0]
        if not ii:
            return None
        md = ii.get('extmetadata', {})
        cl = lambda s: re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s or ''))).strip()
        lic = cl(md.get('LicenseShortName', {}).get('value', ''))
        if not OK_LIC.match(lic) or ii.get('width', 0) < 640 or ii.get('height', 0) < 400:
            return None
        au = cl(md.get('Artist', {}).get('value', '')) or 'Wikimedia Commons contributor'
        return ii, lic, (au[:87] + '...' if len(au) > 90 else au)
    return None


names = json.load(open(NAMES, encoding='utf8'))
res = json.load(open(OUTJ, encoding='utf8')) if os.path.exists(OUTJ) else {}
used = {v['t'] for v in res.values() if v}
try:
    for v in json.load(open(ROOT + 'deploy/data/hub_%s.json' % HUB, encoding='utf8'))['photos'].values():
        if isinstance(v, dict) and v.get('p'):
            used.add(urllib.parse.unquote(str(v['p']).split('File:')[-1]).replace(' ', '_'))
except Exception:
    pass
print('targets', len(names), 'done', len(res), flush=True)
for i, n in enumerate(names):
    if n in res or GENERIC.match(n):
        continue
    ja = []
    for seg in re.findall(r'[\(（]([^)）]*)[\)）]', n) + [n]:
        ja += [j for j in CJK.findall(seg) if len(j) >= 2]
    en = ' '.join(re.findall(r"[A-Za-z][A-Za-z'\-]+", re.sub(CJK, ' ', re.sub(r'\([^)]*\)', ' ', n))))
    cands = [('ja', j) for j in dict.fromkeys(ja)][:2] + ([('en', en)] if len(en.split()) >= 2 else [])
    got = None
    for lang, term in cands:
        f, title = page_image(lang, term)
        if not f or f in used:
            continue
        c = commons(f)
        if c:
            got = (f, title, c, lang)
            break
    if not got:
        res[n] = None
        json.dump(res, open(OUTJ, 'w', encoding='utf8'), ensure_ascii=False)
        continue
    f, title, (ii, lic, au), lang = got
    wait = 5.5 - (time.time() - last[0])
    if wait > 0:
        time.sleep(wait)
    data = get(ii['thumburl'], binary=True)
    last[0] = time.time()
    if not data:
        res[n] = None
        continue
    im = Image.open(io.BytesIO(data)).convert('RGB')
    sc = max(640 / im.width, 400 / im.height)
    im = im.resize((round(im.width * sc), round(im.height * sc)), Image.LANCZOS)
    l, t = (im.width - 640) // 2, (im.height - 400) // 2
    im = im.crop((l, t, l + 640, t + 400))
    fn = 'img/p/x/%s-%s-%03d.webp' % (PREFIX, HUB, i)
    im.save(ROOT + 'deploy/' + fn, quality=80, method=6)
    used.add(f)
    res[n] = {'f': fn, 'a': au, 'l': lic, 'p': ii.get('descriptionurl'), 't': f, 'w': '%s:%s' % (lang, title)}
    print('%3d ok  %s  <- %s [%s]' % (i, n[:40].encode('ascii', 'replace').decode(), f[:40], lic), flush=True)
    json.dump(res, open(OUTJ, 'w', encoding='utf8'), ensure_ascii=False)
json.dump(res, open(OUTJ, 'w', encoding='utf8'), ensure_ascii=False)
ok = [(k, v) for k, v in res.items() if v]
print('done: found', len(ok), 'of', len(res), flush=True)
for s0 in range(0, len(ok), 20):
    sheet = Image.new('RGB', (320 * 5, 216 * 4), 'white')
    d = ImageDraw.Draw(sheet)
    for j, (k, v) in enumerate(ok[s0:s0 + 20]):
        sheet.paste(Image.open(ROOT + 'deploy/' + v['f']).resize((320, 200)), ((j % 5) * 320, (j // 5) * 216 + 16))
        d.text(((j % 5) * 320 + 2, (j // 5) * 216 + 2), '%d %s' % (s0 + j, re.sub(r'[^\x20-\x7e]', '', v['w'])[:44]), fill='black')
    sheet.save(ROOT + 'hubs/%s/sheet_wiki_%s_%d.jpg' % (HUB, HUB, s0 // 20), quality=80)
