"""Python twin of window.__trH in index.html (hash key used by data/en/hub_<hub>.json). Also: python scripts/en_hash.py selftest"""
import json, re, sys
M32 = 0xFFFFFFFF
def imul(a, b): return (a * b) & M32
def b36(n):
    s = '0123456789abcdefghijklmnopqrstuvwxyz'
    if n == 0: return '0'
    r = ''
    while n: n, d = divmod(n, 36); r = s[d] + r
    return r
def trh(s):
    a, x = 0x811c9dc5, 0xdeadbeef
    for v in s.encode('utf-8'):
        a = imul(a ^ v, 0x01000193) & M32
        x = imul(x ^ v, 0x5bd1e995) & M32
        x = (x ^ (x >> 15)) & M32
    return b36(a) + b36(x)
TH = re.compile(r'[\u0E00-\u0E3E\u0E40-\u0E7F]')
def leaves(o, acc):
    if isinstance(o, str):
        if len(o) > 1 and TH.search(o): acc.append(o)
    elif isinstance(o, list):
        for x in o: leaves(x, acc)
    elif isinstance(o, dict):
        for k, v in o.items():
            if len(k) > 1 and TH.search(k): acc.append(k)
            leaves(v, acc)
if __name__ == '__main__' and sys.argv[1:] == ['selftest']:
    H = json.load(open('data/hub_sapporo.json', encoding='utf-8')); D = json.load(open('data/en/hub_sapporo.json', encoding='utf-8'))
    a = []; leaves(H, a); u = set(a)
    hit = sum(1 for s in u if trh(s) in D)
    print('sapporo thai strings', len(u), 'found in dictionary', hit, 'ratio %.3f' % (hit / len(u)))
