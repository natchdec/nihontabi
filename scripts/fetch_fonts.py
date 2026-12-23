#!/usr/bin/env python3
"""Download the web fonts into vendor/fonts and write their @font-face rules into index.html (<style id="fonts">; all SIL Open Font License). Run again only when a family, weight or the hero kanji change.
Only Latin and Thai subsets are kept; Shippori Mincho holds just the characters of the hub names (HUBCFG kanji/jp and MODE_KJ in index.html)."""
import re, os, hashlib, urllib.request, urllib.parse
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); OUT = os.path.join(R, 'vendor/fonts'); os.makedirs(OUT, exist_ok=True)
UA = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'}
get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60).read()
html = open(os.path.join(R, 'index.html'), encoding='utf8').read(); i = html.index('  const HUBCFG = {'); cfg = html[i:i + 60000]
ks = set('旅'); [ks.update(m) for m in re.findall(r'"?(?:kanji|jp)"?: "([^"]*)"', cfg)]; ks.update(re.search(r'MODE_KJ = \{(.*?)\}', html).group(1)); jp = ''.join(sorted(c for c in ks if ord(c) > 0x2E00))
B = 'https://fonts.googleapis.com/css2?display=swap&'
css = [get(B + 'family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500&family=IBM+Plex+Sans+Thai:wght@400;500;600').decode(), get(B + 'family=Shippori+Mincho:wght@600&text=' + urllib.parse.quote(jp)).decode()]
out, files = [], {}
for k, c in enumerate(css):
    for sub, body in re.findall(r'(?:/\* ([\w-]+) \*/\s*)?@font-face \{(.*?)\}', c, re.S):
        fam = re.search(r"font-family: '([^']+)'", body).group(1)
        if k == 0 and sub != ('thai' if 'Thai' in fam else 'latin'): continue
        w = re.search(r'font-weight: (\d+)', body).group(1); u = re.search(r'url\(([^)]+)\)', body).group(1); ur = re.search(r'unicode-range: ([^;]+);', body)
        if u not in files:
            b = get(u); n = fam.lower().replace(' ', '-') + '-' + (sub or 'kanji') + '-' + w + '.' + hashlib.sha1(b).hexdigest()[:8] + '.woff2'; open(os.path.join(OUT, n), 'wb').write(b); files[u] = [n, len(b), fam, sub, ur, w, w]
        files[u][6] = w
for n, size, fam, sub, ur, w0, w1 in files.values():
    out.append("@font-face{font-family:'%s';font-style:normal;font-weight:%s;font-display:swap;src:url(/vendor/fonts/%s) format('woff2')%s}" % (fam, w0 if w0 == w1 else w0 + ' ' + w1, n, ';unicode-range:' + ur.group(1).replace(', ', ',') if ur else ''))
    print(size, n)
tag = '<style id="fonts">\n' + '\n'.join(out) + '\n</style>'
html = re.sub(r'<style id="fonts">.*?</style>', lambda m: tag, html, flags=re.S); pre = ''.join('<link rel="preload" href="/vendor/fonts/%s" as="font" type="font/woff2" crossorigin>\n' % f[0] for f in files.values() if f[0].startswith(('geist-latin', 'ibm-plex-sans-thai-thai-400')))
html = re.sub(r'(<link rel="preload" href="/vendor/fonts/[^\n]*\n)+', lambda m: pre, html); open(os.path.join(R, 'index.html'), 'w', encoding='utf8').write(html); print(jp, len(jp), 'kanji/kana;', sum(f[1] for f in files.values()), 'bytes')
