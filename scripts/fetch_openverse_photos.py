"""Find one licence-clean photo per stop name of a hub through the Openverse API (https://api.openverse.org, anonymous: 100/min, 1000/day)
and save it as img/p/x/<prefix>-<hub>-<i>.webp (640x400).   usage (repo root): python scripts/fetch_openverse_photos.py okinawa p19 [max_queries]
Writes WORK/photos_openverse_<hub>.json {stop name: {f, a, l, p, t}} and contact sheets WORK/sheet_ov_<hub>_N.jpg for human review.
Rules: licence CC0 / PDM / CC BY / CC BY-SA only (never NC or ND); image >= 640x400; the title or tags must name the place (Japanese name, or >= 2 significant
Latin words of the English name); stops that already have a photo are skipped. One query per stop, >= 1.2 s between API calls, >= 5.5 s between image downloads."""
import sys, os, re, json, io, time, html, urllib.request, urllib.parse
from PIL import Image, ImageDraw

HUB = sys.argv[1]
PREFIX = sys.argv[2]
LIMIT = int(sys.argv[3]) if len(sys.argv) > 3 else 9999
WORK = 'C:/Users/hmath/OneDrive/Claude/japan-planner/hubs/' + HUB
DEPLOY = 'C:/Users/hmath/OneDrive/Claude/japan-planner/deploy/'
OUTJ = WORK + '/photos_openverse_%s.json' % HUB
UA = {'User-Agent': 'NihontabiPhotoBot/1.0 (https://nihontabi.web.app)'}
CJK = re.compile(r'[\u3040-\u30ff\u3400-\u9fff]+')
STOP = {'park', 'beach', 'island', 'station', 'cape', 'castle', 'museum', 'market', 'village', 'okinawa', 'naha', 'with', 'from', 'near', 'road', 'street', 'tour', 'view', 'ruins',
        'the', 'and', 'center', 'centre', 'terminal', 'restaurant', 'cafe', 'shop', 'hotel', 'bus', 'port', 'lunch', 'dinner', 'breakfast', 'walk', 'photo', 'sunset', 'sunrise'}
LIC = {'by': 'CC BY', 'by-sa': 'CC BY-SA', 'cc0': 'CC0', 'pdm': 'Public domain'}
last_dl = [0.0]
last_api = [0.0]


def get(url, binary=False, tries=3):
    for a in range(tries):
        try:
            r = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40)
            d = r.read()
            return d if binary else json.loads(d)
        except Exception as e:
            code = getattr(e, 'code', None)
            if code in (404, 403, 410):
                return None
            time.sleep(30 if code == 429 else 4 * (a + 1))
    return None


def terms(name):
    ja = [j for j in CJK.findall(name) if len(j) >= 2]
    en = re.sub(r'\([^)]*\)', ' ', re.sub(CJK, ' ', name))
    en_clean = ' '.join(re.findall(r"[A-Za-z0-9'\-&.]+", en)).strip()
    toks = [w.lower() for w in re.findall(r'[A-Za-z]{4,}', en_clean) if w.lower() not in STOP]
    return ja, en_clean, toks


def search(q):
    wait = 1.2 - (time.time() - last_api[0])
    if wait > 0:
        time.sleep(wait)
    last_api[0] = time.time()
    u = 'https://api.openverse.org/v1/images/?' + urllib.parse.urlencode({'q': q, 'license': 'cc0,pdm,by,by-sa', 'page_size': 12, 'mature': 'false'})
    r = get(u)
    return (r or {}).get('results', [])


def accept(r, ja, toks):
    if r.get('license') not in LIC or (r.get('width') or 0) < 640 or (r.get('height') or 0) < 400:
        return False
    title = (r.get('title') or '').lower()
    tags = ' '.join(t.get('name', '') for t in (r.get('tags') or [])).lower()
    hay = title + ' ' + tags
    if any(j in hay for j in ja):
        return True
    if len(toks) >= 2 and sum(1 for t in toks if t in hay) >= 2:
        return True
    return len(toks) == 1 and len(toks[0]) >= 6 and toks[0] in title


H = json.load(open(DEPLOY + 'data/hub_%s.json' % HUB, encoding='utf8'))
have = {k for k, v in H['photos'].items() if v}
names = []
for m in H['hub']['mods']:
    for s in (m['day'].get('stops') or []) + (m.get('more') or []):
        n = s.get('name') or ''
        if n in have or '→' in n or re.search(r'Bus Terminal|Station|Airport|空港|駅|ターミナル', n):
            continue
        ja, en, toks = terms(n)
        if (ja or len(toks) >= 1) and n not in names:
            names.append(n)
res = json.load(open(OUTJ, encoding='utf8')) if os.path.exists(OUTJ) else {}
print('targets', len(names), 'already done', len(res), flush=True)
os.makedirs(DEPLOY + 'img/p/x', exist_ok=True)
queries = 0
for i, n in enumerate(names):
    if n in res:
        continue
    if queries >= LIMIT:
        break
    ja, en, toks = terms(n)
    q = (ja[0] + ' 沖縄') if ja else (en + ' Okinawa')
    queries += 1
    got = None
    for r in search(q):
        if accept(r, ja, toks):
            got = r
            break
    if not got and ja and toks:  # second, English query only when the Japanese one found nothing and quota allows
        pass
    if not got:
        res[n] = None
        json.dump(res, open(OUTJ, 'w', encoding='utf8'), ensure_ascii=False)
        continue
    wait = 5.5 - (time.time() - last_dl[0])
    if wait > 0:
        time.sleep(wait)
    data = get(got['url'], binary=True)
    last_dl[0] = time.time()
    if not data:
        res[n] = None
        continue
    try:
        im = Image.open(io.BytesIO(data)).convert('RGB')
    except Exception:
        res[n] = None
        continue
    sc = max(640 / im.width, 400 / im.height)
    im = im.resize((round(im.width * sc), round(im.height * sc)), Image.LANCZOS)
    l, t = (im.width - 640) // 2, (im.height - 400) // 2
    im = im.crop((l, t, l + 640, t + 400))
    fn = 'img/p/x/%s-%s-%04d.webp' % (PREFIX, HUB, i)
    im.save(DEPLOY + fn, quality=80, method=6)
    lic = LIC[got['license']] + ((' ' + got['license_version']) if got.get('license_version') and got['license'] in ('by', 'by-sa') else '')
    res[n] = {'f': fn, 'a': (got.get('creator') or 'ไม่ระบุชื่อ (ดูหน้าต้นทาง)')[:90], 'l': lic, 'p': got.get('foreign_landing_url') or got.get('url'), 't': (got.get('title') or '')[:80], 's': got.get('source')}
    print('%4d ok   %s <- %s (%s, %s)' % (i, n[:40], (got.get('title') or '')[:30], lic, got.get('source')), flush=True)
    json.dump(res, open(OUTJ, 'w', encoding='utf8'), ensure_ascii=False)
json.dump(res, open(OUTJ, 'w', encoding='utf8'), ensure_ascii=False)
ok = [(k, v) for k, v in res.items() if v]
print('done: found', len(ok), 'of', len(res), 'queries', queries)
for s0 in range(0, len(ok), 24):
    chunk = ok[s0:s0 + 24]
    sheet = Image.new('RGB', (320 * 4, 216 * 6), 'white')
    d = ImageDraw.Draw(sheet)
    for j, (k, v) in enumerate(chunk):
        im = Image.open(DEPLOY + v['f']).resize((320, 200))
        x, y = (j % 4) * 320, (j // 4) * 216
        sheet.paste(im, (x, y + 16))
        d.text((x + 2, y + 2), '%d %s|%s' % (s0 + j, re.sub(r'[^\x20-\x7e]', '', k)[:26], re.sub(r'[^\x20-\x7e]', '', v['t'])[:28]), fill='black')
    sheet.save(WORK + '/sheet_ov_%s_%d.jpg' % (HUB, s0 // 24), quality=78)
