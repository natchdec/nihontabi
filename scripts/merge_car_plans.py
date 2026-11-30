"""Add the self-drive plans (hubs/<hub>/car_plans_<CODE>.json, from build_car_plans.py) to data/hub_<hub>.json hub.plans (replacing earlier car plans).
usage (repo root): python scripts/merge_car_plans.py okinawa:OKA tokyo:HND tokyo:NRT   (all codes of one hub in one call)"""
import sys, json
ROOT = 'C:/Users/hmath/OneDrive/Claude/japan-planner/hubs/'
CAP = 6   # max plans per length (nDays) per hub, shared between the airport codes, keeps hub.plans small


def cap_per_length(plans, ncodes):
    per = max(1, round(CAP / ncodes))
    out, cnt = [], {}
    for p in plans:
        if cnt.get(p['nDays'], 0) < per:
            out.append(p); cnt[p['nDays']] = cnt.get(p['nDays'], 0) + 1
    return out


by = {}
for s in sys.argv[1:]:
    h, c = s.split(':')
    by.setdefault(h, []).append(c)
for hub, codes in by.items():
    f = 'data/hub_%s.json' % hub
    d = json.load(open(f, encoding='utf8'))
    plans = [p for p in d['hub']['plans'] if not p.get('car')]
    new = []
    for c in codes:
        new += cap_per_length(json.load(open(ROOT + '%s/car_plans_%s.json' % (hub, c), encoding='utf8')), len(codes))
        import os
        mx = ROOT + '%s/car_mix_%s.json' % (hub, c)
        if os.path.exists(mx):
            new += json.load(open(mx, encoding='utf8'))
    d['hub']['plans'] = plans + new
    json.dump(d, open(f, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
    print(hub, 'plans', len(plans), '+ car', len(new))
