"""Add the self-drive plans (hubs/<hub>/car_plans_<CODE>.json, from build_car_plans.py) to data/hub_<hub>.json hub.plans (replacing earlier car plans).
usage (repo root): python scripts/merge_car_plans.py okinawa:OKA tokyo:HND tokyo:NRT   (all codes of one hub in one call)"""
import sys, os, json, copy, subprocess
# The order of some hubs' plans (tokyo, osaka) depends on set iteration order, i.e. on the string hash seed.
# The committed data was produced with seed 5 (byte-for-byte reproduction verified on 2026-12-04), so pin it: re-run ourselves once.
if os.environ.get('PYTHONHASHSEED') != '5':
    sys.exit(subprocess.call([sys.executable] + sys.argv, env=dict(os.environ, PYTHONHASHSEED='5')))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_car_plans import last_day_limit, refresh_season, WINTER_PREFIX
ROOT = 'C:/Users/hmath/OneDrive/Claude/japan-planner/hubs/'
MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']


def en_fix(x):
    """owner-approved wording (review fixes of 2026-12-02): the generated sources still say 'City highlights'"""
    if isinstance(x, str):
        return x.replace('City highlights', 'Highlights around the city')
    if isinstance(x, list):
        return [en_fix(i) for i in x]
    if isinstance(x, dict):
        return {k: en_fix(v) for k, v in x.items()}
    return x


def last_day_ok(hub, p):
    """real (OSRM) drive time of the last day = last leg + the way back to the airport; the generator limits the estimate, this guards the real figure (same limit as build / check)"""
    c = p['carPlan']
    return c['days'][-1]['min'] + c['back']['min'] <= last_day_limit(hub)


def dedupe(allp):
    """[(code, plan)]: plans with the same (airport, return airport, nDays, ordered place list ) are one plan whose months are the union (the first plan's other fields stay)"""
    groups, out = {}, []
    for code, p in allp:
        c = p['carPlan']
        key = (c['airport'], c['airportBack'], p['nDays'], tuple(d['mod'] for d in p['days']))
        win = bool(p['warnings'] and p['warnings'][0].startswith(WINTER_PREFIX))
        if key not in groups:
            groups[key] = (code, copy.deepcopy(p)); out.append(groups[key]); continue
        q = groups[key][1]
        if win != bool(q['warnings'] and q['warnings'][0].startswith(WINTER_PREFIX)):
            # same places, one snow-season plan and one summer plan: one plan with both month sets, built on the snow-season plan (its shorter-day limits hold in summer too; carries the winter warning, no 'summer only' warning)
            if win:
                nq = copy.deepcopy(p); i = out.index(groups[key]); groups[key] = out[i] = (code, nq); q, p = nq, q
            q['carPlan']['seasonTwin'] = True
        q['months'] = [m for m in MONTHS if m in q['months'] or m in p['months']]
        qc = q['carPlan']
        qc['goodMonths'] = [m for m in MONTHS if m in qc['goodMonths'] or m in p['carPlan']['goodMonths']]
        qc['fairMonths'] = [m for m in MONTHS if (m in qc['fairMonths'] or m in p['carPlan']['fairMonths']) and m not in qc['goodMonths']]
        refresh_season(q)
    return out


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
    have = {c['carPlan']['airport'] + ('_' + c['carPlan']['airportBack'] if c['carPlan'].get('oneWay') else '') for c in d['hub']['plans'] if c.get('car')}
    if have - set(codes):
        sys.exit('%s: data/hub_%s.json already has car plans for airport codes %s that are not on the command line (%s); pass them too (e.g. tokyo:HND_NRT) or the plans would be silently dropped' % (hub, hub, sorted(have - set(codes)), ' '.join(codes)))
    plans = [p for p in d['hub']['plans'] if not p.get('car')]
    new, raw_plans, mix_raw = [], [], []
    for c in codes:
        raw_plans += [(c, p) for p in json.load(open(ROOT + '%s/car_plans_%s.json' % (hub, c), encoding='utf8'))]
        mx = ROOT + '%s/car_mix_%s.json' % (hub, c)
        if os.path.exists(mx):
            mix_raw += [(c, p) for p in json.load(open(mx, encoding='utf8'))]
    raw_plans = [(c, p) for c, p in raw_plans if last_day_ok(hub, p)]
    mix_raw = [(c, p) for c, p in mix_raw if last_day_ok(hub, p)]
    n_raw = len(raw_plans) + len(mix_raw)
    raw_plans, mix_raw = dedupe(raw_plans), dedupe(mix_raw)
    print(hub, 'duplicates merged', n_raw - len(raw_plans) - len(mix_raw))
    new = pick_plans(raw_plans) + pick_plans(mix_raw) + new
    d['hub']['plans'] = plans + new
    for p in d['hub']['plans']:
        if 'en' in p:
            p['en'] = en_fix(p['en'])
    json.dump(d, open(f, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
    print(hub, 'plans', len(plans), '+ car', len(new))
