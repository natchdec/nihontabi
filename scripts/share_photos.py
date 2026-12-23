#!/usr/bin/env python3
"""Give stops without a photo the photo of the same place stored under another name (safe to repeat; no downloads).
Same place = same Japanese name, or within 60 m with a Japanese name in common; never for transport, meals or shops named only by their area."""
import json, re, math, collections, sys
JP = re.compile(r'[\u3040-\u30ff\u3400-\u9fff々ー・]{2,}'); SKIP = re.compile(r'駅|バス|ターミナル|停|รถบัส|แท็กซี่|กลับ|เดินทาง|เช็ค|มื้อ|ร้าน|ช้อป|ของฝาก|→|Station|Bus|พัก|空港')
GEN = {'国際通り', '公園', '温泉', '商店街', '神社', '市場', '通り', '本店'}
def pg(s):
    m = re.match(r'\s*(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)', str(s or '')); return (float(m[1]), float(m[2])) if m else None
def km(a, b): return 6371 * math.hypot(math.radians(a[0] - b[0]), math.radians(a[1] - b[1]) * math.cos(math.radians(a[0])))
HUBS = ['okinawa', 'osaka', 'sapporo', 'fukuoka', 'nagoya', 'sendai', 'tokyo']; J = {h: json.load(open(f'data/hub_{h}.json', encoding='utf8')) for h in HUBS}; TP = json.load(open('data/photos.json', encoding='utf8'))
mods = {h: J[h]['hub']['mods'] + (json.load(open('data/modules.json', encoding='utf8')) if h == 'tokyo' else []) for h in HUBS}
stops = lambda m: ((m.get('day') or {}).get('stops') or []) + (m.get('more') or [])
pool = collections.defaultdict(list)
for h in HUBS:
    ph = TP if h == 'tokyo' else J[h].get('photos') or {}
    for m in mods[h]:
        for s in stops(m):
            p = ph.get(s['name']); g = pg(s.get('gps'))
            if p and p.get('f') and g and str(p['f']).startswith('img/'):
                for n in JP.findall(s['name']): pool[n].append((g, p, s['name']))
tot = 0
for h in HUBS:
    ph = TP if h == 'tokyo' else J[h].setdefault('photos', {}); k = 0
    for m in mods[h]:
        for s in stops(m):
            if (ph.get(s['name']) or {}).get('f') or SKIP.search(s['name']): continue
            g = pg(s.get('gps')); ns = [n for n in JP.findall(s['name']) if n not in GEN and len(n) >= 3]
            if not g or not ns: continue
            c = [(km(g, a), p, n0) for n in ns for a, p, n0 in pool.get(n, []) if km(g, a) < 1.0]
            c = [x for x in c if not SKIP.search(x[2])]
            if not c: continue
            d, p, n0 = min(c, key=lambda x: x[0]); ph[s['name']] = {q: v for q, v in p.items()}; k += 1; tot += 1
            if '-v' in sys.argv: print(h, '|', s['name'], '<-', n0, round(d * 1000), 'm')
    print(h, k)
    if k:
        P = 'data/photos.json' if h == 'tokyo' else f'data/hub_{h}.json'; raw = open(P, encoding='utf8').read(); sep = (',', ':') if '": ' not in raw[:2000] else (', ', ': ')
        open(P, 'w', encoding='utf8').write(json.dumps(TP if h == 'tokyo' else J[h], ensure_ascii=False, separators=sep) + ('\n' if raw.endswith('\n') else ''))
print('total', tot)
