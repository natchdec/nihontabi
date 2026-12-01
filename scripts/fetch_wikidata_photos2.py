"""Fifth photo source: for a place with a Wikidata item in the hub's box: its image (P18), then files of its Commons category (P373), then the lead images of its Wikipedia pages in other languages.
usage (repo root): python scripts/fetch_wikidata_photos.py <hub> <prefix> <names.json>
names.json = list of stop names, or of {"key": stop name, "terms": [search terms]} (used for modules that have no photo yet).
Writes hubs/<hub>/photos_wd_<hub>.json {key: {f, a, l, p, t, w}} and contact sheets hubs/<hub>/sheet_wd_<hub>_N.jpg for review by eye.
Rules: the Wikidata item must have coordinates inside the hub's bounding box and its label must contain the search term (or the reverse); the file must be
CC0 / PD / CC BY / CC BY-SA, >= 640x400, not a map / montage / flag; one file is used for one key only. One request per second, >= 5 s between downloads."""
import sys, os, re, json, io, time, html, urllib.request, urllib.parse
from PIL import Image, ImageDraw

HUB, PREFIX, NAMES = sys.argv[1], sys.argv[2], sys.argv[3]
BOX = {'okinawa': (24.0, 27.9, 122.5, 131.5), 'tokyo': (33.0, 37.6, 137.0, 141.2), 'osaka': (33.4, 35.8, 134.0, 136.9), 'nagoya': (34.4, 36.8, 136.0, 138.2),
       'sendai': (37.0, 41.6, 139.0, 142.2), 'fukuoka': (30.2, 34.8, 128.5, 132.2), 'sapporo': (41.3, 45.6, 139.3, 146.0)}[HUB]
BADFILE = re.compile(r'montage|collage|map[_ .-]|flag|logo|emblem|symbol|sign[_ .]|poster|diagram|aerial|satellite|\.svg|\.pdf', re.I)
ROOT = 'C:/Users/hmath/OneDrive/Claude/japan-planner/'
OUTJ = ROOT + 'hubs/%s/photos_wd2_%s.json' % (HUB, HUB)
UA = {'User-Agent': 'NihontabiPhotoBot/1.0 (https://nihontabi.web.app)'}
CJK = re.compile(r'[\u3040-\u30ff\u3400-\u9fff]+')
OK_LIC = re.compile(r'^(CC0|Public domain|PD|CC BY(-SA)?( \d(\.\d)?)?( [A-Za-z]+)?)$', re.I)
GENERIC = re.compile(r'^(ยุยเรล|ถนน|ร้าน|ย่าน|ป้าย|มื้อ|เดิน|เช็ค|ซื้อ|กลับ|ขึ้น|นั่ง|ลง|พัก|กิน|ถ่าย|แวะ|ช้อป|ชม|เที่ยว|ออก|เข้า|ตรวจ|เช่า|คืน|รับ)')
last = [0.0]


def get(url, binary=False, tries=4):
    for a in range(tries):
        try:
            d = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40).read()
            return d if binary else json.loads(d)
        except Exception as e:
            time.sleep(60 if getattr(e, 'code', None) == 429 else 4 * (a + 1))
    return None


def wd(**p):
    p['format'] = 'json'
    wait = 1.0 - (time.time() - last[0])
    if wait > 0:
        time.sleep(wait)
    last[0] = time.time()
    return get('https://www.wikidata.org/w/api.php?' + urllib.parse.urlencode(p))


def in_box(c):
    return BOX[0] <= c['latitude'] <= BOX[1] and BOX[2] <= c['longitude'] <= BOX[3]


def find_images(term, lang):
    """candidate Commons file names for the place named `term`: P18, files of its Commons category (P373), lead images of its Wikipedia pages (any language)"""
    r = wd(action='wbsearchentities', search=term, language=lang, uselang=lang, type='item', limit=5)
    ids = [x['id'] for x in (r or {}).get('search', []) if term.lower() in (x.get('label') or '').lower() or (x.get('label') or '').lower() in term.lower()]
    if not ids:
        return []
    r = wd(action='wbgetentities', ids='|'.join(ids[:5]), props='claims|sitelinks', languages=lang)
    for i in ids[:5]:
        e = ((r or {}).get('entities', {}).get(i, {}) or {})
        cl = e.get('claims', {})
        co = [c['mainsnak']['datavalue']['value'] for c in cl.get('P625', []) if c.get('mainsnak', {}).get('datavalue')]
        if not co or not in_box(co[0]):
            continue
        out = [c['mainsnak']['datavalue']['value'].replace(' ', '_') for c in cl.get('P18', []) if c.get('mainsnak', {}).get('datavalue')]
        cat = [c['mainsnak']['datavalue']['value'] for c in cl.get('P373', []) if c.get('mainsnak', {}).get('datavalue')]
        if cat:
            rr = get('https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode(dict(action='query', format='json', list='categorymembers', cmtitle='Category:' + cat[0], cmtype='file', cmlimit=20)))
            time.sleep(1.0)
            out += [m['title'][5:].replace(' ', '_') for m in ((rr or {}).get('query', {}).get('categorymembers', []))]
        for site, sl in (e.get('sitelinks') or {}).items():
            if site in ('enwiki', 'zhwiki', 'jawiki', 'kowiki', 'thwiki') and len(out) < 30:
                lg = site[:-4]
                rr = get('https://%s.wikipedia.org/w/api.php?' % lg + urllib.parse.urlencode(dict(action='query', format='json', titles=sl['title'], prop='pageimages', piprop='name')))
                time.sleep(1.0)
                for pg in ((rr or {}).get('query', {}).get('pages', {})).values():
                    if pg.get('pageimage'):
                        out.append(pg['pageimage'].replace(' ', '_'))
        return list(dict.fromkeys(out))
    return []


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


items = json.load(open(NAMES, encoding='utf8'))
items = [x if isinstance(x, dict) else {'key': x, 'terms': None} for x in items]
res = json.load(open(OUTJ, encoding='utf8')) if os.path.exists(OUTJ) else {}
used = {v['t'] for v in res.values() if v}
try:
    for v in json.load(open(ROOT + 'deploy/data/hub_%s.json' % HUB, encoding='utf8'))['photos'].values():
        if isinstance(v, dict) and v.get('p'):
            used.add(urllib.parse.unquote(str(v['p']).split('File:')[-1]).replace(' ', '_'))
except Exception:
    pass
print('targets', len(items), 'done', len(res), flush=True)
for i, it in enumerate(items):
    n = it['key']
    if n in res or GENERIC.match(n):
        continue
    terms = it['terms']
    if terms is None:
        ja = []
        for seg in re.findall(r'[\(（]([^)）]*)[\)）]', n) + [n]:
            ja += [j for j in CJK.findall(seg) if len(j) >= 2]
        en = ' '.join(re.findall(r"[A-Za-z][A-Za-z'\-]+", re.sub(CJK, ' ', re.sub(r'\([^)]*\)', ' ', n))))
        terms = [('ja', j) for j in dict.fromkeys(ja)][:2] + ([('en', en)] if len(en.split()) >= 2 else [])
    else:
        terms = [('ja', t) for t in terms]
    got = None
    for lang, term in terms:
        for fn in find_images(term, lang)[:25]:
            if fn in used:
                continue
            c = commons(fn)
            if c:
                got = ((fn, 'wd'), c, term)
                break
        if got:
            break
    if not got:
        res[n] = None
        json.dump(res, open(OUTJ, 'w', encoding='utf8'), ensure_ascii=False)
        continue
    (f, qid), (ii, lic, au), term = got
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
    res[n] = {'f': fn, 'a': au, 'l': lic, 'p': ii.get('descriptionurl'), 't': f, 'w': '%s:%s' % (qid, term)}
    print('%3d ok  %s <- %s [%s]' % (i, n[:30].encode('ascii', 'replace').decode(), f[:36], lic), flush=True)
    json.dump(res, open(OUTJ, 'w', encoding='utf8'), ensure_ascii=False)
json.dump(res, open(OUTJ, 'w', encoding='utf8'), ensure_ascii=False)
ok = [(k, v) for k, v in res.items() if v]
print('done: found', len(ok), 'of', len(res), flush=True)
for s0 in range(0, len(ok), 20):
    sheet = Image.new('RGB', (320 * 5, 216 * 4), 'white')
    d = ImageDraw.Draw(sheet)
    for j, (k, v) in enumerate(ok[s0:s0 + 20]):
        sheet.paste(Image.open(ROOT + 'deploy/' + v['f']).resize((320, 200)), ((j % 5) * 320, (j // 5) * 216 + 16))
        d.text(((j % 5) * 320 + 2, (j // 5) * 216 + 2), str(s0 + j), fill='black')
    sheet.save(ROOT + 'hubs/%s/sheet_wd2_%s_%d.jpg' % (HUB, HUB, s0 // 20), quality=80)
