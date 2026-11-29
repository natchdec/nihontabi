"""Split the Thai strings of a hub (outside the generated plans) into translation chunks and merge finished chunks.
usage: python scripts/en_chunks.py split okinawa   |   python scripts/en_chunks.py merge okinawa
split : writes WORK/en/todo_NN.json {hash: thai}; merge : checks WORK/en/done_NN.json and writes data/en/hub_<hub>.json"""
import sys, os, json, glob, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from en_hash import trh, leaves, TH
cmd, hub = sys.argv[1], sys.argv[2]
WORK = 'C:/Users/hmath/OneDrive/Claude/japan-planner/hubs/%s/en' % hub
H = json.load(open('data/hub_%s.json' % hub, encoding='utf-8'))
src = dict(H['hub']); src.pop('plans', None)
src = {'hub': src, 'photos': H.get('photos', {}), 'dmaps': H.get('dmaps', {})}
if cmd == 'split':
    acc = []; leaves(src, acc)
    seen = {}; [seen.setdefault(trh(s), s) for s in acc]
    items = list(seen.items()); chunks = []; cur = []; size = 0
    for k, v in items:
        if cur and (len(cur) >= 90 or size + len(v) > 9000):
            chunks.append(cur); cur = []; size = 0
        cur.append((k, v)); size += len(v)
    if cur: chunks.append(cur)
    for i, c in enumerate(chunks):
        json.dump(dict(c), open('%s/todo_%02d.json' % (WORK, i), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('strings', len(items), 'chunks', len(chunks))
else:
    out = {}; bad = 0
    for f in sorted(glob.glob(WORK + '/todo_*.json')):
        todo = json.load(open(f, encoding='utf-8')); df = f.replace('todo_', 'done_')
        if not os.path.exists(df): print('missing', os.path.basename(df)); bad += 1; continue
        done = json.load(open(df, encoding='utf-8'))
        for k, v in todo.items():
            e = done.get(k)
            if not isinstance(e, str) or not e.strip() or TH.search(e):
                print('bad value', os.path.basename(df), k, str(e)[:60]); bad += 1; continue
            out[k] = e
    print('merged', len(out), 'bad', bad)
    if not bad or '--force' in sys.argv:
        json.dump(out, open('data/en/hub_%s.json' % hub, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
        print('written data/en/hub_%s.json' % hub)
