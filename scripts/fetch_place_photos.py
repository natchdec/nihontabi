#!/usr/bin/env python3
"""Photos for places by exact Japanese name + position. Step 1 (find): Wikidata items whose Japanese label or alias equals the name in the stop title, with an image and coordinates within 1.2 km of the stop.
Step 2 (get): licence and author from Commons, 800 px copy as img/p/w/<file>.webp. Step 3 (sheet): contact sheets to look at. Step 4 (apply): write into the hub files, minus the rejected keys.
usage: fetch_place_photos.py find|get|sheet|apply <need.json> <workdir> [rejected numbers, comma separated]   (get and sheet need Pillow)"""
import json, re, os, sys, io, time, math, html, urllib.request, urllib.parse, hashlib
STEP, NEED, W = sys.argv[1:4]; os.makedirs(W, exist_ok=True); F = os.path.join(W, 'found.json'); UA = {'User-Agent': 'place-photo-script/1.0'}
OK = re.compile(r'^(CC0|Public domain|PD|CC BY(-SA)?( \d(\.\d)?)?( [A-Za-z]+)?)', re.I); BAD = re.compile(r'montage|collage|map[_ .-]|flag|logo|emblem|symbol|poster|diagram|aerial|satellite|\.svg|\.pdf|\.tif|\.gif|\.ogv|\.webm', re.I)
def get(u, data=None, n=4):
    for a in range(n):
        try: return urllib.request.urlopen(urllib.request.Request(u, data=data, headers=UA), timeout=70).read()
        except Exception as e:
            if a == n - 1: print('fail', u[:90], e); return None
            time.sleep(30 if getattr(e, 'code', 0) == 429 else 5 * (a + 1))
km = lambda a, b: 6371 * math.hypot(math.radians(a[0] - b[0]), math.radians(a[1] - b[1]) * math.cos(math.radians(a[0])))
if STEP == 'find':
    L = json.load(open(NEED)); names = sorted({n for x in L for n in x[5] if len(n) >= 2}); hit = {}
    for i in range(0, len(names), 60):
        q = 'SELECT ?l ?i ?img ?c ?t WHERE { VALUES ?l { %s } ?i rdfs:label|skos:altLabel ?l ; wdt:P18 ?img ; wdt:P625 ?c . OPTIONAL { ?i wdt:P31 ?t } }' % ' '.join('"%s"@ja' % n.replace('"', '') for n in names[i:i + 60])
        r = get('https://query.wikidata.org/sparql', urllib.parse.urlencode({'query': q, 'format': 'json'}).encode())
        for b in (json.loads(r)['results']['bindings'] if r else []):
            m = re.match(r'Point\(([-\d.]+) ([-\d.]+)\)', b['c']['value'])
            if m: hit.setdefault(b['l']['value'], []).append((float(m[2]), float(m[1]), urllib.parse.unquote(b['img']['value'].split('/')[-1]), b['i']['value'].split('/')[-1]))
        print(i, len(hit)); time.sleep(2)
    out = []; used = {}
    for h, mid, star, name, gps, ns in L:
        g = tuple(float(v) for v in gps.split(',')[:2]); c = [(km(g, (a, b)), f, q, n) for n in ns for a, b, f, q in hit.get(n, []) if km(g, (a, b)) < 1.2 and not BAD.search(f)]
        if c: d, f, q, n = min(c); out.append({'h': h, 'm': mid, 'star': star, 'name': name, 'file': f, 'q': q, 'km': round(d, 2)})
    json.dump(out, open(F, 'w'), ensure_ascii=False, indent=0); print('found', len(out), 'files', len({x['file'] for x in out}))
elif STEP == 'get':
    from PIL import Image
    L = json.load(open(F)); files = sorted({x['file'] for x in L}); info = {}
    for i in range(0, len(files), 40):
        r = json.loads(get('https://commons.wikimedia.org/w/api.php', urllib.parse.urlencode({'action': 'query', 'format': 'json', 'prop': 'imageinfo', 'iiprop': 'url|size|extmetadata', 'iiurlwidth': 960, 'iiextmetadatafilter': 'LicenseShortName|Artist', 'titles': '|'.join('File:' + f for f in files[i:i + 40])}).encode()) or '{}').get('query', {})
        nm = {v['to']: v['from'] for v in r.get('normalized', [])}
        for p in r.get('pages', {}).values():
            if not p.get('imageinfo'): continue
            ii = p['imageinfo'][0]; md = ii['extmetadata']; lic = (md.get('LicenseShortName') or {}).get('value', ''); au = re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', (md.get('Artist') or {}).get('value', '')))).strip()[:60]
            info[p['title'][5:].replace(' ', '_')] = (ii.get('thumburl') or ii['url'], lic, au, ii['descriptionurl'], ii['width'], ii['height'])
        time.sleep(1)
    n = 0; os.makedirs('img/p/w', exist_ok=True)
    for x in L:
        k = info.get(x['file'].replace(' ', '_'))
        if not k or not OK.match(k[1]) or k[4] < 600: x['no'] = (k or ['', 'no info'])[1]; continue
        fn = 'img/p/w/' + hashlib.sha1(x['file'].encode()).hexdigest()[:10] + '.webp'
        if not os.path.exists(fn):
            b = get(k[0]); time.sleep(1.2)
            if not b: x['no'] = 'download'; continue
            im = Image.open(io.BytesIO(b)).convert('RGB'); im.thumbnail((800, 800)); im.save(fn, 'WEBP', quality=72, method=6); n += 1
        x.pop('no', None); x['p'] = {'f': fn, 'a': k[2] or 'Wikimedia Commons', 'l': k[1], 'p': k[3]}
    json.dump(L, open(F, 'w'), ensure_ascii=False, indent=0); print('downloaded', n, 'usable', sum('p' in x for x in L), 'refused', [x['no'] for x in L if 'no' in x][:20])
elif STEP == 'sheet':
    from PIL import Image, ImageDraw
    L = [x for x in json.load(open(F)) if 'p' in x]; C, R, w, hh = 8, 6, 200, 170
    for s in range(0, len(L), C * R):
        im = Image.new('RGB', (C * w, R * hh), 'white'); d = ImageDraw.Draw(im)
        for i, x in enumerate(L[s:s + C * R]):
            t = Image.open(x['p']['f']); t.thumbnail((w - 4, hh - 34)); X, Y = i % C * w, i // C * hh; im.paste(t, (X + 2, Y + 2)); d.text((X + 3, Y + hh - 30), f"{s + i} {x['h']}", fill='red'); d.text((X + 3, Y + hh - 17), re.sub(r'[^\x20-\x7e]', '', x['name']).strip()[:32] or x['file'][:32], fill='black')
        im.save(os.path.join(W, f'sheet{s // (C * R)}.jpg'), quality=80)
    print(len(L), 'photos')
else:
    rej = {int(v) for v in (sys.argv[4].split(',') if len(sys.argv) > 4 and sys.argv[4] else [])}; L = [x for x in json.load(open(F)) if 'p' in x]; by = {}
    for i, x in enumerate(L):
        if i not in rej: by.setdefault(x['h'], []).append(x)
    for h, X in by.items():
        P = 'data/photos.json' if h == 'tokyo' else f'data/hub_{h}.json'; raw = open(P, encoding='utf8').read(); J = json.loads(raw); ph = J if h == 'tokyo' else J['photos']
        for x in X:
            if not (ph.get(x['name']) or {}).get('f'): ph[x['name']] = x['p']
        open(P, 'w', encoding='utf8').write(json.dumps(J, ensure_ascii=False, separators=(',', ':') if '": ' not in raw[:2000] else (', ', ': ')) + ('\n' if raw.endswith('\n') else '')); print(h, len(X))
    keep = {x['p']['f'] for X in by.values() for x in X}
    for f in os.listdir('img/p/w'):
        if 'img/p/w/' + f not in keep: os.unlink('img/p/w/' + f)
