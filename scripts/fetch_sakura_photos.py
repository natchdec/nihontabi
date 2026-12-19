#!/usr/bin/env python3
"""Find one licence-clean Wikimedia Commons photo per sakura spot in tools/sakura/spots_src.json.

usage (repo root): python3 scripts/fetch_sakura_photos.py <work_dir> [--redo-file names.json] [--sakura-only] [--exclude rejected.json] [--queries q.json]
Writes <work_dir>/candidates.json  {ja: {f, a, l, p, t}}  (f = img/p/s/<slug>.webp, 640x400)
and contact sheets <work_dir>/sheet_N.jpg for HUMAN REVIEW. Nothing is used by the site until the reviewed
entries are copied to tools/sakura/photos.json and scripts/build_sakura_spots.py has been run.

Rules (same as scripts/fetch_commons_photos2.py): licence CC0 / Public domain / CC BY / CC BY-SA only; image >= 640x400;
the file title, description or categories must name the place (Japanese name, or >= 2 significant Latin words of the English name);
one request at a time, >= 5.5 s between image downloads. Files whose title/description mention cherry blossoms rank first."""
import sys, os, re, json, io, time, html, urllib.request, urllib.parse
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORK = sys.argv[1]
REDO = set(json.load(open(sys.argv[sys.argv.index('--redo-file') + 1], encoding='utf8'))) if '--redo-file' in sys.argv else set()
SAKURA_ONLY = '--sakura-only' in sys.argv  # second pass: the file text must mention cherry blossoms
QUERIES = json.load(open(sys.argv[sys.argv.index('--queries') + 1], encoding='utf8')) if '--queries' in sys.argv else {}  # {ja: [search strings]} replaces the default queries for that spot
EXCLUDE = set(x['t'] for x in json.load(open(sys.argv[sys.argv.index('--exclude') + 1], encoding='utf8'))) if '--exclude' in sys.argv else set()
os.makedirs(WORK, exist_ok=True)
OUTJ = WORK + '/candidates.json'
UA = {'User-Agent': 'NihontabiPhotoBot/1.0 (https://nihontabi.web.app)'}
API = 'https://commons.wikimedia.org/w/api.php?'
OK_LIC = re.compile(r'^(CC0|Public domain|PD|CC BY(-SA)?( \d(\.\d)?)?( [A-Za-z]+)?)$', re.I)
SAKURA = re.compile(r'sakura|cherry|blossom|桜|櫻|さくら|ザクラ', re.I)
STOP = {'park', 'beach', 'island', 'station', 'castle', 'museum', 'market', 'village', 'okinawa', 'with', 'from', 'near', 'road', 'street', 'tour', 'view', 'ruins', 'the', 'and', 'center', 'centre', 'terminal', 'river', 'garden', 'gardens', 'temple', 'shrine', 'boat', 'ride', 'canal', 'embankment', 'lakeside', 'avenue', 'cherry', 'path'}
last_dl = [0.0]


def get(url, binary=False, tries=4):
    for a in range(tries):
        try:
            r = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40)
            d = r.read()
            return d if binary else json.loads(d)
        except Exception as e:
            time.sleep(60 if getattr(e, 'code', None) == 429 else 4 * (a + 1))
    return None


def api(**p):
    p.update(format='json')
    time.sleep(1.0)
    return get(API + urllib.parse.urlencode(p))


def clean(s):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s or ''))).strip()


def terms(spot):
    ja = [j for j in re.findall(r'[぀-ヿ㐀-鿿]{2,}', re.sub(r'[（(].*?[）)]', '', spot['ja'])) if j not in ('公園', '神社', '城址')]
    en = re.sub(r'\([^)]*\)', ' ', spot['en'])
    toks = [w.lower() for w in re.findall(r"[A-Za-z]{4,}", en) if w.lower() not in STOP]
    return ja, ' '.join(re.findall(r"[A-Za-z0-9'\-]+", en)), toks


def candidates(q):
    r = api(action='query', list='search', srsearch=q + ' filetype:bitmap', srnamespace=6, srlimit=10)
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


def score(title, ii, cats, ja, toks):
    md = ii.get('extmetadata', {})
    lic = clean(md.get('LicenseShortName', {}).get('value', ''))
    if title in EXCLUDE or not OK_LIC.match(lic) or ii.get('width', 0) < 640 or ii.get('height', 0) < 400:
        return None
    hay = (title + ' ' + clean(md.get('ImageDescription', {}).get('value', '')) + ' ' + cats)
    low = hay.lower()
    hit = any(j in hay for j in ja) or (len(toks) >= 2 and sum(1 for t in toks if t in low) >= 2) or (len(toks) == 1 and len(toks[0]) >= 6 and toks[0] in low)
    if not hit:
        return None
    author = clean(md.get('Artist', {}).get('value', '')) or 'Wikimedia Commons contributor'
    if len(author) > 90:
        author = author[:87] + '...'
    if SAKURA_ONLY and not SAKURA.search(hay):
        return None
    s = (3 if SAKURA.search(hay) else 0) + (1 if ii.get('width', 0) >= 1200 else 0) + (1 if ii.get('width', 0) > ii.get('height', 0) else -2)
    return s, lic, author


def slug(s):
    return re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')[:40] or 'x'


def main():
    spots = json.load(open(ROOT + '/tools/sakura/spots_src.json', encoding='utf8'))['spots']
    res = json.load(open(OUTJ, encoding='utf8')) if os.path.exists(OUTJ) else {}
    os.makedirs(ROOT + '/img/p/s', exist_ok=True)
    print('spots', len(spots), 'already', len([1 for v in res.values() if v]), flush=True)
    for i, sp in enumerate(spots):
        if sp['ja'] in res and sp['ja'] not in REDO:
            continue
        ja, en, toks = terms(sp)
        qs = [j + ' 桜' for j in ja[:1]] + ([en + ' cherry blossoms'] if toks else []) + [j for j in ja[:1]] + ([en] if toks else [])
        if SAKURA_ONLY:
            qs = [j + ' 桜 満開' for j in ja[:1]] + [j + ' さくら' for j in ja[:1]] + ([en + ' sakura'] if toks else []) + ([en + ' cherry blossom full bloom'] if toks else [])
        if sp['ja'] in QUERIES:
            qs = QUERIES[sp['ja']]
        best = None
        seen = set()
        for q in qs:
            for title, ii, cats in info([t for t in candidates(q) if t not in seen][:10]):
                seen.add(title)
                sc = score(title, ii, cats, ja, toks)
                if sc and (not best or sc[0] > best[0][0]):
                    best = (sc, title, ii)
            if best and best[0][0] >= 4:
                break
        if not best:
            res[sp['ja']] = None
            print('%3d none  %s' % (i, sp['en'][:50]), flush=True)
            json.dump(res, open(OUTJ, 'w', encoding='utf8'), ensure_ascii=False)
            continue
        (sc, lic, author), title, ii = best
        wait = 5.5 - (time.time() - last_dl[0])
        if wait > 0:
            time.sleep(wait)
        data = get(ii['thumburl'], binary=True)
        last_dl[0] = time.time()
        if not data:
            print('%3d dlfail %s' % (i, sp['en'][:50]), flush=True)
            continue
        im = Image.open(io.BytesIO(data)).convert('RGB')
        k = max(640 / im.width, 400 / im.height)
        im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
        l, t = (im.width - 640) // 2, (im.height - 400) // 2
        im = im.crop((l, t, l + 640, t + 400))
        fn = 'img/p/s/%s.webp' % slug(sp['en'])
        im.save(ROOT + '/' + fn, quality=80, method=6)
        res[sp['ja']] = {'f': fn, 'a': author, 'l': lic, 'p': ii.get('descriptionurl', 'https://commons.wikimedia.org/wiki/' + urllib.parse.quote(title.replace(' ', '_'))), 't': title, 'sakura': bool(sc >= 3)}
        print('%3d ok    %s  <- %s (%s)' % (i, sp['en'][:36], title[:44], lic), flush=True)
        json.dump(res, open(OUTJ, 'w', encoding='utf8'), ensure_ascii=False)
    json.dump(res, open(OUTJ, 'w', encoding='utf8'), ensure_ascii=False)
    ok = [(k, v) for k, v in res.items() if v]
    print('done: found', len(ok), 'of', len(res), flush=True)
    ens = {s['ja']: s['en'] for s in spots}
    for s0 in range(0, len(ok), 20):
        sheet = Image.new('RGB', (320 * 5, 216 * 4), 'white')
        d = ImageDraw.Draw(sheet)
        for j, (k, v) in enumerate(ok[s0:s0 + 20]):
            im = Image.open(ROOT + '/' + v['f']).resize((320, 200))
            x, y = (j % 5) * 320, (j // 5) * 216
            sheet.paste(im, (x, y + 16))
            d.text((x + 2, y + 2), '%d %s' % (s0 + j, ens.get(k, '')[:44]), fill='black')
        sheet.save(WORK + '/sheet_%d.jpg' % (s0 // 20), quality=80)


main()
