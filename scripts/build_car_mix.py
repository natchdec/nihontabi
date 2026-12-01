"""Mix plans: a drive block (an existing self-drive plan, 3-4 days, car returned at the airport on its last drive day) followed by 2 city days by train/metro, then home.
usage (repo root): python scripts/build_car_mix.py okinawa:OKA tokyo:HND ...   -> hubs/<hub>/car_mix_<CODE>.json (plans, same shape as car plans; carPlan.mix = true)
Needs hubs/<hub>/car_plans_<CODE>.json (build_car_plans.py). City-day fares are public-transport fares from the modules (m.fare.singleRT); the airport train is the hub's departure module fare."""
import sys, os, re, json, copy

ROOT = 'C:/Users/hmath/OneDrive/Claude/japan-planner/hubs/'
EVENT = re.compile(r'festival|firework|snowfe|christmas|autumn|summer|winter|tanabata|matsuri|yamakasa|sakura|illumin|ginkgo|marathon|haarii|tug-of|eisa|night|izakaya|rainy|workshop|breakfast|tasting|lunch|meal|cafe|brewery|distillery|karate|yui-rail|museum|shopping')
MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
MONTH_TH = {'jan': 'ม.ค.', 'feb': 'ก.พ.', 'mar': 'มี.ค.', 'apr': 'เม.ย.', 'may': 'พ.ค.', 'jun': 'มิ.ย.', 'jul': 'ก.ค.', 'aug': 'ส.ค.', 'sep': 'ก.ย.', 'oct': 'ต.ค.', 'nov': 'พ.ย.', 'dec': 'ธ.ค.'}


def short_title(m):
    return re.split(r'[:：(（]', m['title'])[0].strip()


def score(m, mon):
    v = (m.get('months') or {}).get(mon)
    return v.get('score', 3) if isinstance(v, dict) else 3


def main():
    pop = json.load(open('data/popularity_v3.json', encoding='utf8'))
    for spec in sys.argv[1:]:
        hub, code = spec.split(':')
        H = json.load(open('data/hub_%s.json' % hub, encoding='utf8'))['hub']
        mods = list(H['mods'])
        if hub == 'tokyo':
            mods += json.load(open('data/modules.json', encoding='utf8'))
        byid = {m['id']: m for m in mods}
        dep = [m for m in mods if m['kind'] == 'departure']
        dep_fare = ((dep[0].get('fare') or {}).get('singleRT') or 0) if dep else 0
        city = [m for m in mods if m['kind'] == 'city' and not EVENT.search(m['id']) and (m.get('fare') or {}).get('singleRT') is not None and (pop.get(m['id']) or {}).get('p', 3) >= 3]
        # Tokyo city modules have no popularity entries, so list order (akihabara, bunkyo...) won out; rank by hand instead
        PRIO = {'tokyo': ['ueno-asakusa', 'shibuya-harajuku', 'ginza-tsukiji-toyosu', 'marunouchi-yurakucho', 'yanaka-nezu']}.get(hub, [])
        city.sort(key=lambda m: (PRIO.index(m['id']) if m['id'] in PRIO else len(PRIO), -((pop.get(m['id']) or {}).get('p', 3))))
        if hub in ('sendai', 'sapporo'):   # no permanent 'city' modules here: use the in-city places (<= 25 min from the base); event places only count in months where their score is >= 3
            city = [m for m in mods if m['kind'] in ('city', 'daytrip') and (m.get('car') or {}).get('ok') and ((m.get('car') or {}).get('min') or 99) <= 25 and (m.get('fare') or {}).get('singleRT') is not None and not re.search(r'night|starlight|overnight', m['id'])]
            city.sort(key=lambda m: -((pop.get(m['id']) or {}).get('p', 3)))
        if len(city) < 2:
            print(spec, 'not enough city modules'); json.dump([], open(ROOT + '%s/car_mix_%s.json' % (hub, code), 'w')); continue
        plans = json.load(open(ROOT + '%s/car_plans_%s.json' % (hub, code), encoding='utf8'))
        out, k = [], 0
        covered = {}   # drive-days N -> months already served by a mix plan; every (N, month) that has a base plan and two city days that suit the month gets one
        for Nb in range(3, 14):
            for mo in MONTHS:
                if mo in covered.get(Nb, set()):
                    continue
                pick = [c for c in city if score(c, mo) >= 3][:2]
                cs = [p for p in plans if p['nDays'] == Nb and mo in p['months']]
                if len(pick) < 2 or not cs:
                    continue
                p = max(cs, key=lambda x: len([m for m in x['months'] if all(score(c, m) >= 3 for c in pick)]))
                st = p['carPlan']['style']
                ms = [m for m in p['months'] if all(score(c, m) >= 3 for c in pick)]
                if mo not in ms:
                    ms.append(mo)
                covered.setdefault(Nb, set()).update(ms)
                k = _mk(hub, code, p, pick, ms, st, byid, dep_fare, out, k)
        json.dump(out, open(ROOT + '%s/car_mix_%s.json' % (hub, code), 'w', encoding='utf8'), ensure_ascii=False, indent=1)
        print(spec, 'mix plans', len(out))


def _mk(hub, code, p, pick, ms, st, byid, dep_fare, out, k):
    if True:
        if True:
            q = copy.deepcopy(p)
            n_city = len(pick)
            c = q['carPlan']
            N = p['nDays'] + n_city
            tr_fare = sum(m['fare']['singleRT'] for m in pick) + dep_fare
            mid = c['total'] / 2
            for i, m in enumerate(pick):
                d = {'n': p['nDays'] + 1 + i, 'optional': False, 'mod': m['id'], 'cityTrain': True,
                     'passUsed': 'รถไฟ/รถไฟใต้ดิน/ยุยเรล (ไม่ใช้รถเช่า) — ค่าเดินทางวันนี้ประมาณ ¥{:,} ไป-กลับ'.format(m['fare']['singleRT'])}
                if i == 0:
                    d['intro'] = 'คืนรถเรียบร้อยแล้ว นั่งรถไฟจากสนามบินเข้าเมือง (ประมาณ ¥{:,}) แล้วเที่ยวในเมืองโดยไม่ต้องใช้รถ'.format(dep_fare)
                if i == n_city - 1:
                    d['outro'] = 'ก่อนบินกลับ: นั่งรถไฟไปสนามบิน (ประมาณ ¥{:,})'.format(dep_fare)
                q['days'].append(d)
            q['id'] = '%s-carmix-%s-%d' % (hub, code.lower(), k)
            q['nDays'] = N
            q['title'] = 'ขับรถ %d วัน + เมือง %d วัน · %s: %s' % (p['nDays'], n_city, st_label(st), ' · '.join(short_title(byid[d['mod']]) for d in q['days'][:p['nDays']][:2]) + ' · ' + short_title(pick[0]))
            c['mix'] = True
            c['cityDays'] = [{'mod': m['id'], 'fare': m['fare']['singleRT']} for m in pick]
            c['trainFare'] = tr_fare
            perperson = round(c['total'] / 2 / 100) * 100 + round(tr_fare / 100) * 100
            q['months'] = ms
            q['bestSeason'] = 'เดือนที่ทุกจุดเหมาะ: ' + ', '.join(MONTH_TH[x] for x in ms)
            q['tagline'] = 'แผนขับรถ %d วัน (รับ-คืนรถที่ %s) แล้วเที่ยวในเมือง %d วันด้วยรถไฟ · ค่ารถ+รถไฟรวมต่อคน ~¥%s (แบ่งค่ารถ 2 คน ค่าประมาณ ควรเช็คอีกครั้ง)' % (p['nDays'], c['airportTh'], n_city, '{:,}'.format(perperson))
            q['who'] = 'เหมาะกับผู้ที่อยากขับเที่ยวนอกเมืองหลายวัน แล้วคืนรถที่สนามบินและเที่ยวในเมืองต่อด้วยรถไฟ ไม่ต้องหาที่จอดรถในเมือง'
            q['transportBudget'] = {'adultJPY': perperson, 'note': 'ค่ารถเช่า %d วัน + น้ำมัน + ทางด่วน + ที่จอด รวม ~¥%s (แบ่ง 2 คน ต่อคน ~¥%s) + รถไฟ/รถเมล์วันในเมืองและไปสนามบิน ~¥%s ค่าประมาณ ไม่รวมประกัน NOC/ที่พัก (ควรเช็คอีกครั้ง)' % (c['rentalDays'], '{:,}'.format(c['total']), '{:,}'.format(round(c['total'] / 2 / 100) * 100), '{:,}'.format(round(tr_fare / 100) * 100))}
            q['base'] = [dict(b) for b in q['base']] + [{'area': 'ในเมือง (ใกล้สถานีรถไฟ)', 'nights': '%d คืน' % n_city, 'why': 'เที่ยวในเมืองด้วยรถไฟ ไม่ต้องมีรถ เลือกที่พักใกล้สถานีหลัก', }]
            q['warnings'] = q['warnings'] + ['ค่าเดินทางวันในเมืองเป็นค่าประมาณของตั๋วเที่ยวเดียว/ไป-กลับตามข้อมูลโมดูล (ควรเช็คอีกครั้ง)']
            out.append(q); k += 1
            return k



def st_label(sk):
    return {'highlights': 'ไฮไลต์รอบเมือง', 'nature': 'ธรรมชาติและวิว', 'culture': 'วัฒนธรรมและประวัติศาสตร์', 'food': 'กินและช้อปปิ้ง', 'onsen': 'ออนเซ็นและพักผ่อน'}[sk]


main()
