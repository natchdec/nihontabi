"""Add the self-drive plans (hubs/<hub>/car_plans_<CODE>.json, from build_car_plans.py) to data/hub_<hub>.json hub.plans (replacing earlier car plans).
usage (repo root): python scripts/merge_car_plans.py okinawa:OKA tokyo:HND tokyo:NRT   (all codes of one hub in one call)"""
import sys, json
ROOT = 'C:/Users/hmath/OneDrive/Claude/japan-planner/hubs/'
MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']


def pick_plans(allp):
    """allp: [(code, plan)]. Per length (nDays): greedily choose plans until every month that any plan covers is covered, then make sure every airport code
    that has plans of that length keeps at least one (so the list stays small but every (length, month) cell with a plan is served)."""
    out = []
    for n in sorted({p['nDays'] for _, p in allp}):
        pool = [(c, p) for c, p in allp if p['nDays'] == n]
        want = set(m for _, p in pool for m in (p.get('months') or MONTHS))
        have, chosen, per = set(), [], {}
        while have != want:
            best = max(pool, key=lambda cp: (len(set(cp[1].get('months') or MONTHS) - have), -per.get(cp[0], 0)))
            gain = set(best[1].get('months') or MONTHS) - have
            if not gain:
                break
            chosen.append(best); have |= gain; per[best[0]] = per.get(best[0], 0) + 1; pool.remove(best)
        for code in {c for c, _ in allp if any(c == x for x, _ in pool + chosen)}:
            if per.get(code, 0) == 0:
                cand = [cp for cp in pool if cp[0] == code]
                if cand:
                    b = max(cand, key=lambda cp: len(cp[1].get('months') or MONTHS)); chosen.append(b); pool.remove(b)
        out += [p for _, p in chosen]
    return out


by = {}
for s in sys.argv[1:]:
    h, c = s.split(':')
    by.setdefault(h, []).append(c)
for hub, codes in by.items():
    f = 'data/hub_%s.json' % hub
    d = json.load(open(f, encoding='utf8'))
    plans = [p for p in d['hub']['plans'] if not p.get('car')]
    new, raw_plans = [], []
    for c in codes:
        raw_plans += [(c, p) for p in json.load(open(ROOT + '%s/car_plans_%s.json' % (hub, c), encoding='utf8'))]
        import os
        mx = ROOT + '%s/car_mix_%s.json' % (hub, c)
        if os.path.exists(mx):
            new += json.load(open(mx, encoding='utf8'))
    new = pick_plans(raw_plans) + new
    d['hub']['plans'] = plans + new
    json.dump(d, open(f, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
    print(hub, 'plans', len(plans), '+ car', len(new))
