"""Find one licence-clean Wikimedia Commons photo per place name of a hub and save it as img/p/x/<prefix>-<slug>.webp (640x400).
usage (repo root): python scripts/fetch_commons_photos.py okinawa <prefix> [max_items]
Writes WORK/photos_<hub>.json {place name: {f, a, l, p, t}} and a contact sheet WORK/sheet_<hub>_N.jpg for human review.
Rules: licence CC0 / Public domain / CC BY / CC BY-SA only; image >= 640x400; the file title or description must name the place
(Japanese name, or >= 2 significant Latin words of the English name). One request at a time, >= 5 s between image downloads."""
import sys, os, re, json, io, time, html, urllib.request, urllib.parse
from PIL import Image, ImageDraw

HUB = sys.argv[1]
PREFIX = sys.argv[2]
LIMIT = int(sys.argv[3]) if len(sys.argv) > 3 else 9999
WORK = 'C:/Users/hmath/OneDrive/Claude/japan-planner/hubs/' + HUB
OUTJ = WORK + '/photos_%s.json' % HUB
UA = {'User-Agent': 'NihontabiPhotoBot/1.0 (https://nihontabi.web.app)'}
API = 'https://commons.wikimedia.org/w/api.php?'
CJK = re.compile(r'[\u3040-\u30ff\u3400-\u9fff]+')
STOP = {'park', 'beach', 'island', 'station', 'cape', 'castle', 'museum', 'market', 'village', 'okinawa', 'naha', 'with', 'from', 'near', 'road', 'street', 'tour', 'view', 'ruins', 'the', 'and', 'view', 'center', 'centre', 'terminal'}
OK_LIC = re.compile(r'^(CC0|Public domain|PD|CC BY(-SA)?( \d(\.\d)?)?( [A-Za-z]+)?)$', re.I)
last_dl = [0.0]


def get(url, binary=False, tries=4):
    for a in range(tries):
        try:
            r = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40)
            d = r.read()
            return d if binary else json.loads(d)
        except Exception as e:
            code = getattr(e, 'code', None)
            time.sleep(60 if code == 429 else 4 * (a + 1))
    return None


def api(**p):
    p.update(format='json')
    time.sleep(1.0)
    return get(API + urllib.parse.urlencode(p))


def terms(name):
    ja = [j for j in CJK.findall(name) if len(j) >= 2]
    en = re.sub(r'\([^)]*\)', ' ', re.sub(CJK, ' ', name))
    en_clean = ' '.join(re.findall(r"[A-Za-z0-9'\-&.]+", en)).strip()
    toks = [w.lower() for w in re.findall(r'[A-Za-z]{4,}', en_clean) if w.lower() not in STOP]
    return ja, en_clean, toks


def clean(s):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s or ''))).strip()


def candidates(q):
    r = api(action='query', list='search', srsearch=q + ' filetype:bitmap', srnamespace=6, srlimit=6)
    return [x['title'] for x in ((r or {}).get('query', {}).get('search', []))]


def info(titles):
    if not titles:
        return []
    r = api(action='query', prop='imageinfo|categories', iiprop='url|size|extmetadata', iiurlwidth=640, cllimit=10, titles='|'.join(titles))
    out = []
    for pg in ((r or {}).get('query', {}).get('pages', {})).values():
        ii = (pg.get('imageinfo') or [None])[0]
        if ii:
            out.append((pg['title'], ii, ' '.join(c['title'] for c in pg.get('categories', []))))
    return out


def accept(title, ii, cats, ja, toks):
    md = ii.get('extmetadata', {})
    lic = clean(md.get('LicenseShortName', {}).get('value', ''))
    if not OK_LIC.match(lic):
        return None
    if ii.get('width', 0) < 640 or ii.get('height', 0) < 400:
        return None
    hay = (title + ' ' + clean(md.get('ImageDescription', {}).get('value', '')) + ' ' + cats).lower()
    hit = any(j in hay for j in ja) or (len(toks) >= 2 and sum(1 for t in toks if t in hay) >= 2) or (len(toks) == 1 and len(toks[0]) >= 6 and toks[0] in hay)
    if not hit:
        return None
    author = clean(md.get('Artist', {}).get('value', '')) or 'Wikimedia Commons contributor'
    if len(author) > 90:
        author = author[:87] + '...'
    return lic, author


def slug(s):
    return re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')[:40] or 'x'


H = json.load(open('C:/Users/hmath/OneDrive/Claude/japan-planner/deploy/data/hub_%s.json' % HUB, encoding='utf8'))
names = []
for m in H['hub']['mods']:
    for s in (m['day'].get('stops') or []) + (m.get('more') or []):
        n = s.get('name') or ''
        if '→' in n or re.search(r'Bus Terminal|Station|Airport|空港|駅|ターミナル', n):
            continue
        ja, en, toks = terms(n)
        if ja or len(toks) >= 1:
            if n not in names:
                names.append(n)
names = names[:LIMIT]
res = json.load(open(OUTJ, encoding='utf8')) if os.path.exists(OUTJ) else {}
print('targets', len(names), 'already done', len(res), flush=True)
os.makedirs('C:/Users/hmath/OneDrive/Claude/japan-planner/deploy/img/p/x', exist_ok=True)
for i, n in enumerate(names):
    if n in res:
        continue
    ja, en, toks = terms(n)
    qs = [j + ' 沖縄' for j in ja[:2]] + ([en + ' Okinawa'] if toks else [])
    got = None
    for q in qs:
        titles = [t for t in candidates(q)]
        for title, ii, cats in info(titles[:6]):
            a = accept(title, ii, cats, ja, toks)
            if a:
                got = (title, ii, a)
                break
        if got:
            break
    if not got:
        res[n] = None
        print('%3d none  %s' % (i, n[:60]), flush=True)
        json.dump(res, open(OUTJ, 'w', encoding='utf8'), ensure_ascii=False)
        continue
    title, ii, (lic, author) = got
    wait = 5.5 - (time.time() - last_dl[0])
    if wait > 0:
        time.sleep(wait)
    data = get(ii['thumburl'], binary=True)
    last_dl[0] = time.time()
    if not data:
        res[n] = None
        print('%3d dlfail %s' % (i, n[:60]), flush=True)
        continue
    im = Image.open(io.BytesIO(data)).convert('RGB')
    sc = max(640 / im.width, 400 / im.height)
    im = im.resize((round(im.width * sc), round(im.height * sc)), Image.LANCZOS)
    l, t = (im.width - 640) // 2, (im.height - 400) // 2
    im = im.crop((l, t, l + 640, t + 400))
    fn = 'img/p/x/%s-%s-%03d.webp' % (PREFIX, HUB, i)
    im.save('C:/Users/hmath/OneDrive/Claude/japan-planner/deploy/' + fn, quality=80, method=6)
    res[n] = {'f': fn, 'a': author, 'l': lic, 'p': ii.get('descriptionurl', 'https://commons.wikimedia.org/wiki/' + urllib.parse.quote(title.replace(' ', '_'))), 't': title}
    print('%3d ok    %s  <- %s (%s)' % (i, n[:44], title[:40], lic), flush=True)
    json.dump(res, open(OUTJ, 'w', encoding='utf8'), ensure_ascii=False)
json.dump(res, open(OUTJ, 'w', encoding='utf8'), ensure_ascii=False)
ok = [(k, v) for k, v in res.items() if v]
print('done: found', len(ok), 'of', len(res))
for s0 in range(0, len(ok), 20):
    chunk = ok[s0:s0 + 20]
    sheet = Image.new('RGB', (320 * 5, 216 * 4), 'white')
    d = ImageDraw.Draw(sheet)
    for j, (k, v) in enumerate(chunk):
        im = Image.open('C:/Users/hmath/OneDrive/Claude/japan-planner/deploy/' + v['f']).resize((320, 200))
        x, y = (j % 5) * 320, (j // 5) * 216
        sheet.paste(im, (x, y + 16))
        d.text((x + 2, y + 2), '%d %s' % (s0 + j, re.sub(r'[^\x20-\x7e]', '', k)[:44]), fill='black')
    sheet.save(WORK + '/sheet_%s_%d.jpg' % (HUB, s0 // 20), quality=80)
