"""Sanity check of every self-drive plan in data/hub_*.json (run from repo root): python scripts/check_car_plans.py
Reports plans whose numbers or texts look wrong: day count, unknown / repeated places, leg and day limits, cost arithmetic, month rules, winter warnings, IDP text."""
import json, sys, os, re, collections
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_car_plans import last_day_limit

MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
SNOW = {'sapporo': {'nov', 'dec', 'jan', 'feb', 'mar', 'apr'}, 'sendai': {'dec', 'jan', 'feb', 'mar'}}
LEG_MAX = {'sapporo': 190}
THAI = re.compile(r'[฀-๿]')
IDP = 'IDP ใช้ได้ไม่เกิน 1 ปีนับจากวันออกและไม่เกิน 1 ปีนับจากวันเข้าญี่ปุ่น'
bad = collections.defaultdict(list)
gaps = {}
total = 0
for hub in ('tokyo', 'osaka', 'nagoya', 'sendai', 'fukuoka', 'sapporo', 'okinawa'):
    H = json.load(open('data/hub_%s.json' % hub, encoding='utf8'))['hub']
    mods = {m['id']: m for m in H['mods']}
    if hub == 'tokyo':
        mods.update({m['id']: m for m in json.load(open('data/modules.json', encoding='utf8'))})
    ids = collections.Counter(p['id'] for p in H['plans'])
    dup = collections.Counter((p['carPlan']['airport'], p['carPlan']['airportBack'], p['nDays'], tuple(d['mod'] for d in p['days'])) for p in H['plans'] if p.get('car'))
    covered = {(p['nDays'], m) for p in H['plans'] if p.get('car') and not p['carPlan'].get('mix') for m in p['months']}
    gaps[hub] = ['%d days %s' % (n, m) for n in range(4, 16) for m in MONTHS if (n, m) not in covered]
    for p in H['plans']:
        if not p.get('car'):
            continue
        total += 1
        c, W = p['carPlan'], lambda msg: bad[hub].append('%s: %s' % (p['id'], msg))
        mix = bool(c.get('mix'))
        if ids[p['id']] > 1:
            W('duplicate id')
        key = (c['airport'], c['airportBack'], p['nDays'], tuple(d['mod'] for d in p['days']))
        if dup[key] > 1:
            W('duplicate plan (same airports, length and places as another plan)')
        en = p.get('en')
        if not isinstance(en, dict):
            W('no en object')
        else:
            if len(en.get('warnings') or []) != len(p['warnings']) or len(en.get('days') or []) != len(p['days']):
                W('en warnings/days do not match the Thai ones in number')
            for f in ('title', 'tagline', 'bestSeason', 'who'):
                if not en.get(f):
                    W('en.%s missing' % f)
            if THAI.search(json.dumps(en, ensure_ascii=False)):
                W('Thai characters in en')
            for i, ed in enumerate(en.get('days') or []):
                if not ed.get('transit'):
                    W('en day %d has no transit' % (i + 1))
        if mix:
            for i, d in enumerate(p['days'][:-1]):
                if d.get('mod') and ('ก่อนเช็คอินอย่างน้อย 3 ชม.' in (d.get('transit') or '') or 'at least 3 h before check-in' in json.dumps((en or {}).get('days', [{}] * 99)[i], ensure_ascii=False)):
                    W('day %d: "return the car 3 h before check-in" on a drive day that is not the last day of the trip' % (i + 1))
        good = set(c.get('goodMonths') or [])
        if not good <= set(p['months']) or any(min(((mods.get(d['mod']) or {}).get('months') or {}).get(mo, {'score': 3}).get('score', 3) if isinstance(((mods.get(d['mod']) or {}).get('months') or {}).get(mo), dict) else 3 for d in p['days']) < 3 for mo in good):
            W('goodMonths include a month where a stop scores < 3')
        if en and (', '.join(m.capitalize() for m in MONTHS if m in good) not in en.get('bestSeason', '') or (good and 'none' in en.get('bestSeason', ''))):
            W('en.bestSeason does not match goodMonths')
        n_drive = len(c['days'])
        if len(p['days']) != p['nDays'] or p['nDays'] != n_drive + (len(c.get('cityDays') or []) if mix else 0):
            W('day count: nDays %s, days %s, drive legs %s' % (p['nDays'], len(p['days']), n_drive))
        seq = [d['mod'] for d in p['days']]
        if len(set(seq)) != len(seq):
            W('a place repeats')
        for m in seq:
            if m not in mods:
                W('unknown module ' + m)
        lim = LEG_MAX.get(hub, 150) * (0.75 if (set(p['months']) & SNOW.get(hub, set())) else 1)
        for i, d in enumerate(c['days']):
            if i and d['min'] > lim + 1:
                W('leg %d is %d min (limit %d)' % (i + 1, d['min'], lim))
            if i == 0 and d['min'] > 240:
                W('airport leg %d min' % d['min'])
        if c['back']['min'] > (170 if hub == 'sapporo' else 150):
            W('return leg %d min' % c['back']['min'])
        last_day = (c['days'][-2]['min'] if n_drive > 1 else 0) + 0
        if c['days'][-1]['min'] + c['back']['min'] > last_day_limit(hub):
            W('last drive day %d min' % (c['days'][-1]['min'] + c['back']['min']))
        if c['rental'] != c['rentalPerDay'] * c['rentalDays'] or c['rentalDays'] != n_drive + (0 if not mix else 0) - 0 and c['rentalDays'] != p['nDays'] - 1 and not mix:
            W('rental arithmetic')
        s = c['rental'] + c['fuel'] + c['toll'] + c['parking']
        if abs(s - c['total']) > 1 and abs(s + c.get('oneWayFee', 0) - c['total']) > 1:
            W('total %s != parts %s' % (c['total'], s))
        if c['perPerson2'] != round(c['total'] / 2 / 100) * 100:
            W('perPerson2')
        if not p['months'] or any(m not in MONTHS for m in p['months']):
            W('months %s' % p['months'])
        for m in seq:
            mm = mods.get(m)
            for mo in p['months']:
                v = ((mm or {}).get('months') or {}).get(mo)
                if isinstance(v, dict) and v.get('score', 3) < 2:
                    W('%s scores %s in %s' % (m, v.get('score'), mo)); break
        snow_months = set(p['months']) & SNOW.get(hub, set())
        wtxt = ' '.join(p['warnings'])
        if snow_months and 'แผนหน้าหนาว' not in wtxt:
            W('winter month without winter warning')
        if hub in SNOW and not snow_months and False:
            pass
        if 'แนะนำเฉพาะเดือน' in wtxt and snow_months:
            W('summer-only warning on a winter plan')
        if snow_months and set(p['months']) - SNOW[hub] and not c.get('seasonTwin'):
            W('mixes winter and non-winter months %s' % p['months'])
        if IDP not in wtxt:
            W('IDP text missing or old')
        if c['km'] / max(1, p['nDays']) > 400 or c['km'] / max(1, p['nDays']) < 20:
            W('km per day %s' % round(c['km'] / p['nDays']))
        if not (c.get('airport') in ('OKA', 'HND', 'NRT', 'CTS', 'FUK', 'KIX', 'ITM', 'NGO', 'SDJ')):
            W('airport')
print('checked', total, 'car plans')
n = 0
for hub, L in bad.items():
    print('==', hub, len(L))
    for x in L[:12]:
        print('  ', x)
    n += len(L)
for hub, g in gaps.items():
    if g:
        print('coverage gap (drive plans, 4-15 days x month)', hub, len(g), g[:20])
print('problems', n)
sys.exit(1 if n else 0)
