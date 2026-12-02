"""Mix plans: a drive block (an existing self-drive plan, 3-4 days, car returned at the airport on its last drive day) followed by 2 city days by train/metro, then home.
usage (repo root): python scripts/build_car_mix.py okinawa:OKA tokyo:HND ...   -> hubs/<hub>/car_mix_<CODE>.json (plans, same shape as car plans; carPlan.mix = true)
Needs hubs/<hub>/car_plans_<CODE>.json (build_car_plans.py). City-day fares are public-transport fares from the modules (m.fare.singleRT); the airport train is the hub's departure module fare."""
import sys, os, re, json, copy
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_car_plans import MONTH_TH, STYLE_EN, RET3_TH, RET3_EN, en_short, refresh_season

ROOT = 'C:/Users/hmath/OneDrive/Claude/japan-planner/hubs/'
EVENT = re.compile(r'festival|firework|snowfe|christmas|autumn|summer|winter|tanabata|matsuri|yamakasa|sakura|illumin|ginkgo|marathon|haarii|tug-of|eisa|night|izakaya|rainy|workshop|breakfast|tasting|lunch|meal|cafe|brewery|distillery|karate|yui-rail|museum|shopping')
MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']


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
        air = airport_fare(hub, code, dep)
        print(spec, 'airport train fare', air[0], 'estimate' if air[1] else 'module')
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
                k = _mk(hub, code, p, pick, ms, st, byid, air, out, k)
        json.dump(out, open(ROOT + '%s/car_mix_%s.json' % (hub, code), 'w', encoding='utf8'), ensure_ascii=False, indent=1)
        print(spec, 'mix plans', len(out))


AIR_NAMED = {'HND': r'HND|Haneda|ฮาเนดะ', 'NRT': r'NRT|Narita|นาริตะ|Skyliner', 'KIX': r'KIX|Kansai|คันไซ|Rapi:t', 'ITM': r'ITM|Itami|อิตามิ'}   # two-airport hubs: the departure module must name the airport
AIR_ESTIMATE = {'HND': (330, 'รถไฟ Keikyu สนามบินฮาเนดะ–ชินางาวะ', 'Keikyu Line Haneda Airport–Shinagawa'),
                'ITM': (680, 'รถบัสลิมูซีนสนามบินอิตามิ–ใจกลางโอซาก้า', 'airport limousine bus Itami Airport–central Osaka')}   # labelled estimates, only when the hub's departure module does not name the airport (Tokyo's is the Narita Skyliner, Osaka's the KIX Rapi:t)
TWO_AIRPORT_HUBS = ('tokyo', 'osaka')


def airport_fare(hub, code, dep):
    """one-way train fare between the airport and the city: the hub's departure module fare when it names the airport (single-airport hubs: always that airport), else a labelled estimate -> (yen, estimate_th, estimate_en); estimate_* is '' for a module fare"""
    for m in dep:
        f = m.get('fare') or {}
        fare = f.get('oneWay') or f.get('singleRT')
        txt = ' '.join(str(x) for x in (m.get('title'), f.get('fareBasis'), f.get('note')))
        if fare and (hub not in TWO_AIRPORT_HUBS or re.search(AIR_NAMED[code], txt)):
            return fare, '', ''
    if code in AIR_ESTIMATE:
        y, th, en = AIR_ESTIMATE[code]
        return y, 'ค่าประมาณ (%s) ยังไม่มีค่าโดยสารจากโมดูล ควรเช็คอีกครั้ง' % th, 'estimate (%s); no module fare yet, re-check' % en
    sys.exit('no airport train fare for %s %s: add it to AIR_ESTIMATE' % (hub, code))


def _mk(hub, code, p, pick, ms, st, byid, air, out, k):
    air_fare, est_th, est_en = air
    if True:
        if True:
            q = copy.deepcopy(p)
            n_city = len(pick)
            c = q['carPlan']
            en = q['en']
            N = p['nDays'] + n_city
            tr_fare = sum(m['fare']['singleRT'] for m in pick) + 2 * air_fare   # airport train counted twice: into the city after returning the car, and back to the airport for the flight
            nb = p['nDays']
            # the car goes back at the airport on the last DRIVE day (the flight is two days later): no "3 h before check-in" here
            t0 = q['days'][nb - 1]['transit']
            assert RET3_TH in t0 and RET3_EN in en['days'][nb - 1]['transit'], (p['id'], 'return text')
            q['days'][nb - 1]['transit'] = t0.replace(RET3_TH, ' แล้วคืนรถที่สนามบินในวันนี้ จากนั้นเดินทางต่อด้วยรถไฟเข้าเมือง')
            en['days'][nb - 1]['transit'] = en['days'][nb - 1]['transit'].replace(RET3_EN, ' and return the car at the airport today, then continue by train into the city.')
            for i, m in enumerate(pick):
                d = {'n': nb + 1 + i, 'optional': False, 'mod': m['id'], 'cityTrain': True,
                     'passUsed': 'รถไฟ/รถไฟใต้ดิน/ยุยเรล (ไม่ใช้รถเช่า) — ค่าเดินทางวันนี้ประมาณ ¥{:,} ไป-กลับ'.format(m['fare']['singleRT'])}
                e = {'passUsed': 'Train / subway / Yui Rail (no rental car) — about ¥{:,} round trip today'.format(m['fare']['singleRT'])}
                et = []
                if i == 0:
                    d['intro'] = 'คืนรถเรียบร้อยแล้ว นั่งรถไฟจากสนามบินเข้าเมือง (ประมาณ ¥{:,}{}) แล้วเที่ยวในเมืองโดยไม่ต้องใช้รถ'.format(air_fare, ' · ' + est_th if est_th else '')
                    et.append('The car is already returned. Take the train from the airport into the city (about ¥{:,}{}), then explore the city without a car'.format(air_fare, ' · ' + est_en if est_en else ''))
                if i == n_city - 1:
                    d['outro'] = 'ก่อนบินกลับ: นั่งรถไฟไปสนามบิน (ประมาณ ¥{:,}{})'.format(air_fare, ' · ' + est_th if est_th else '')
                    et.append('Before the flight home: take the train to the airport (about ¥{:,}{})'.format(air_fare, ' · ' + est_en if est_en else ''))
                e['transit'] = ' · '.join(et)
                q['days'].append(d)
                en['days'].append(e)
            q['id'] = '%s-carmix-%s-%d' % (hub, code.lower(), k)
            q['nDays'] = N
            names = [short_title(byid[d['mod']]) for d in q['days'][:nb][:2]] + [short_title(pick[0])]
            names_en = [en_short(hub, byid[d['mod']]) for d in q['days'][:nb][:2]] + [en_short(hub, pick[0])]
            q['title'] = 'ขับรถ %d วัน + เมือง %d วัน · %s: %s' % (nb, n_city, st_label(st), ' · '.join(names[:2]) + ' · ' + names[2])
            en['title'] = 'Self-drive %d days + city %d days · %s: %s' % (nb, n_city, STYLE_EN[st], ' · '.join(names_en[:2]) + ' · ' + names_en[2])
            c['mix'] = True
            c['cityDays'] = [{'mod': m['id'], 'fare': m['fare']['singleRT']} for m in pick]
            c['trainFare'] = tr_fare
            c['airportTrainFare'] = air_fare
            c['airportTrainFareEstimate'] = bool(est_th)
            pp2 = round(c['total'] / 2 / 100) * 100
            perperson = pp2 + round(tr_fare / 100) * 100
            q['months'] = ms
            allmods = [d['mod'] for d in q['days']]
            c['goodMonths'] = [x for x in ms if all(score(byid[m], x) >= 3 for m in allmods)]
            c['fairMonths'] = [x for x in ms if x not in c['goodMonths']]
            q['tagline'] = 'แผนขับรถ %d วัน (รับ-คืนรถที่ %s) แล้วเที่ยวในเมือง %d วันด้วยรถไฟ · ค่ารถ+รถไฟรวมต่อคน ~¥%s (แบ่งค่ารถ 2 คน ค่าประมาณ ควรเช็คอีกครั้ง)' % (nb, c['airportTh'], n_city, '{:,}'.format(perperson))
            en['tagline'] = '%d-day self-drive plan (pick up and return the car at %s), then %d days in the city by train · car + train total per person ~¥%s (car cost split between 2; estimate, re-check)' % (nb, c['airportName'], n_city, '{:,}'.format(perperson))
            q['who'] = 'เหมาะกับผู้ที่อยากขับเที่ยวนอกเมืองหลายวัน แล้วคืนรถที่สนามบินและเที่ยวในเมืองต่อด้วยรถไฟ ไม่ต้องหาที่จอดรถในเมือง'
            en['who'] = 'For travellers who want to drive around outside the city for several days, return the car at the airport, then continue in the city by train with no need to find parking in the city'
            q['transportBudget'] = {'adultJPY': perperson, 'note': 'ค่ารถเช่า %d วัน + น้ำมัน + ทางด่วน + ที่จอด รวม ~¥%s (แบ่ง 2 คน ต่อคน ~¥%s) + รถไฟ/รถเมล์วันในเมือง ~¥%s + รถไฟสนามบิน 2 เที่ยว (เข้าเมืองหลังคืนรถ และไปสนามบินก่อนบิน) ~¥%s รวมรถไฟ ~¥%s ค่าประมาณ ไม่รวมประกัน NOC/ที่พัก (ควรเช็คอีกครั้ง)' % (c['rentalDays'], '{:,}'.format(c['total']), '{:,}'.format(pp2), '{:,}'.format(sum(m['fare']['singleRT'] for m in pick)), '{:,}'.format(2 * air_fare), '{:,}'.format(round(tr_fare / 100) * 100))}
            en['budgetNote'] = 'Rental car %d days + fuel + tolls + parking ~¥%s total (~¥%s per person split between 2) + city-day trains ~¥%s + 2 airport train trips (into the city after returning the car, and to the airport before the flight) ~¥%s = ~¥%s of train fares. Estimate, excluding NOC insurance and accommodation (re-check)' % (c['rentalDays'], '{:,}'.format(c['total']), '{:,}'.format(pp2), '{:,}'.format(sum(m['fare']['singleRT'] for m in pick)), '{:,}'.format(2 * air_fare), '{:,}'.format(round(tr_fare / 100) * 100))
            q['base'] = [dict(b) for b in q['base']] + [{'area': 'ในเมือง (ใกล้สถานีรถไฟ)', 'nights': '%d คืน' % n_city, 'why': 'เที่ยวในเมืองด้วยรถไฟ ไม่ต้องมีรถ เลือกที่พักใกล้สถานีหลัก', }]
            q['warnings'] = q['warnings'] + ['ค่าเดินทางวันในเมืองเป็นค่าประมาณของตั๋วเที่ยวเดียว/ไป-กลับตามข้อมูลโมดูล (ควรเช็คอีกครั้ง)']
            en['warnings'] = en['warnings'] + ['City-day fares are estimates of single / round-trip tickets from the module data (re-check)']
            refresh_season(q)
            out.append(q); k += 1
            return k



def st_label(sk):
    return {'highlights': 'ไฮไลต์รอบเมือง', 'nature': 'ธรรมชาติและวิว', 'culture': 'วัฒนธรรมและประวัติศาสตร์', 'food': 'กินและช้อปปิ้ง', 'onsen': 'ออนเซ็นและพักผ่อน'}[sk]


main()
