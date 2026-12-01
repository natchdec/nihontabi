"""Ready-made self-drive plans: rent a car at an airport, drive several days through places around (not inside) the big city, return the car at the same airport.
usage (repo root): python scripts/build_car_plans.py okinawa:OKA tokyo:HND tokyo:NRT     -> hubs/<hub>/car_plans_<CODE>.json (list of plans, same shape as hub.plans)
Inputs: data/hub_<hub>.json modules (+ data/modules.json for tokyo) with m['car'] (merge_car_data.py), hubs/<hub>/car_osrm.json (module target gps),
hubs/<hub>/car_airport_<CODE>.json (airport -> module drive), popularity_v3.json, hubs/rental_rates.json. Legs between stops come from OSRM (car_osrm.leg).
All times / tolls are ESTIMATES; rental and fuel prices are assumptions unless verified (flagged in the plan)."""
import sys, os, json, math, re, itertools
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import car_osrm

ROOT = 'C:/Users/hmath/OneDrive/Claude/japan-planner/hubs/'
AIRPORTS = {'OKA': ((26.1958, 127.6459), 'Naha Airport (OKA)', 'สนามบินนาฮะ (OKA)'), 'HND': ((35.5494, 139.7798), 'Haneda Airport (HND)', 'สนามบินฮาเนดะ (HND)'),
            'NRT': ((35.7720, 140.3929), 'Narita Airport (NRT)', 'สนามบินนาริตะ (NRT)'),
            'CTS': ((42.7752, 141.6923), 'New Chitose Airport (CTS)', 'สนามบินชิโตเสะใหม่ (CTS)'), 'FUK': ((33.5859, 130.4507), 'Fukuoka Airport (FUK)', 'สนามบินฟุกุโอกะ (FUK)'),
            'KIX': ((34.4320, 135.2304), 'Kansai Airport (KIX)', 'สนามบินคันไซ (KIX)'), 'ITM': ((34.7855, 135.4382), 'Osaka Itami Airport (ITM)', 'สนามบินอิตามิ โอซาก้า (ITM)'),
            'NGO': ((34.8584, 136.8054), 'Chubu Centrair Airport (NGO)', 'สนามบินชูบุ เซ็นแทรร์ (NGO)'), 'SDJ': ((38.1397, 140.9170), 'Sendai Airport (SDJ)', 'สนามบินเซนได (SDJ)')}
STYLES = {  # key: (Thai label, themes, mode name for title)
    'highlights': ('ไฮไลต์รอบเมือง', None), 'nature': ('ธรรมชาติและวิว', {'nature', 'photo', 'park', 'snow'}), 'culture': ('วัฒนธรรมและประวัติศาสตร์', {'culture', 'festival'}),
    'food': ('กินและช้อปปิ้ง', {'food', 'shop'}), 'onsen': ('ออนเซ็นและพักผ่อน', {'onsen'}),
}
MONTH_TH = {'jan': 'ม.ค.', 'feb': 'ก.พ.', 'mar': 'มี.ค.', 'apr': 'เม.ย.', 'may': 'พ.ค.', 'jun': 'มิ.ย.', 'jul': 'ก.ค.', 'aug': 'ส.ค.', 'sep': 'ก.ย.', 'oct': 'ต.ค.', 'nov': 'พ.ย.', 'dec': 'ธ.ค.'}
MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
# cost assumptions (see rental_rates.json: only Toyota Tokyo figures were verifiable; everything else is an assumption shown as such)
RENTAL_DAY = {'OKA': 8580, 'HND': 10010, 'NRT': 10010, 'CTS': 8580, 'FUK': 8580, 'KIX': 8580, 'ITM': 8580, 'NGO': 8580, 'SDJ': 8580}  # 8580 = Toyota Rent a Car nationwide standard table, compact 24 h (hubs/rental_rates_v2.json); 11990 = Toyota Tokyo table
RENTAL_VERIFIED = {k: True for k in ('OKA', 'HND', 'NRT', 'CTS', 'FUK', 'KIX', 'ITM', 'NGO', 'SDJ')}
RENTAL_NATIONAL = {'OKA', 'CTS', 'FUK', 'KIX', 'ITM', 'NGO', 'SDJ'}  # nationwide table, not airport/season specific
FUEL_PER_KM = 12      # ~ 15 km/l at ~175 yen/l, assumption
LOCAL_KM_DAY = 25     # extra local driving per day
PARKING_DAY = 700     # average parking at sights/hotels, assumption


def hav(a, b):
    r = 6371.0
    p1, p2 = math.radians(a[0]), math.radians(b[0])
    dl = math.radians(b[1] - a[1]); dp = p2 - p1
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(h))


def est_min(a, b):
    return hav(a, b) * 1.35 / 50 * 60


def short_title(m):
    return re.split(r'[:：(（]', m['title'])[0].strip()


def load(hub, code):
    H = json.load(open('data/hub_%s.json' % hub, encoding='utf8'))['hub']
    mods = list(H['mods'])
    if hub == 'tokyo':
        ex = {m['id'] for m in mods}
        mods += [m for m in json.load(open('data/modules.json', encoding='utf8')) if m['id'] not in ex]
    routes = json.load(open(ROOT + hub + '/car_osrm.json', encoding='utf8'))
    air = json.load(open(ROOT + '%s/car_airport_%s.json' % (hub, code), encoding='utf8'))
    pop = json.load(open('data/popularity_v3.json', encoding='utf8'))
    if os.path.exists('data/popularity.json'):
        pop = {**json.load(open('data/popularity.json', encoding='utf8')), **pop}
    return H, mods, routes, air, pop


EXCLUDE = re.compile(r'sunset|sunrise|stargazing|hiji-falls|cycling|mangrove|disney|odaiba|yokohama|sakura-spring|puroland|night|matsuri|city-rides|summer-mat|hanabi|oze-national|gala-yuzawa|fukuroda|ainoshima|nokonoshima|yakushima|tsushima|rishiri|rebun|okushiri|teuri|yagishiri|awaji|kawachi|balloon|lantern|illumination|snow|uminonakamichi|itoshima-beach|yoichi|otaru-asari|juhyo|hanagasa|ishidori|tanabata|nebuta|kanto|awa-odori|gion|tenjin-matsuri|festival|-fes')  # not a full drive day, closed, or inside the big city
SEASONAL = re.compile(r'shibazakura|hydrangea|lotus|gongendo|kairakuen|seaside|sakura|momiji|foliage|plum|ume')   # flower / foliage places: only in the months where they score >= 4
SOFT_RESTRICT = {'nikko', 'oku-nikko-yumoto', 'kawaguchiko', 'kamakura-enoshima', 'mitaka-ghibli-inokashira', 'kusatsu', 'nagano-zenkoji-obuse', 'zao-juhyo', 'hakkoda-juhyo', 'magome-tsumago', 'shirakawago', 'shizuoka-nihondaira', 'yoshino-v9'}   # restriction = park outside / season closure: still a drive day, the text is shown in the plan
AIR_RADIUS = {'okinawa': 90, 'tokyo': 150, 'sapporo': 170, 'fukuoka': 150, 'osaka': 150, 'nagoya': 150, 'sendai': 150}
LEG_MAX = {'sapporo': 190}      # longest single drive day (min); Hokkaido distances are large
LAST_DAY = {'sapporo': 260}     # last day: last leg + the way back to the airport
SNOW_MONTHS = {'sapporo': ('nov', 'dec', 'jan', 'feb', 'mar', 'apr'), 'sendai': ('dec', 'jan', 'feb', 'mar')}
SNOW_ONLY = re.compile(r'ski|winter|ice|drift|offseason|fireworks|foliage|nov|sunflower|shibazakura|illumination')


def month_ok(m, mon):
    v = (m.get('months') or {}).get(mon)
    return (v or {}).get('score', 3) if isinstance(v, dict) else 3


def build(hub, code, max_leg=200, code_back=None, fill=False):
    max_leg = LEG_MAX.get(hub, 150) + 40
    H, mods, routes, air, pop = load(hub, code)
    apt, apt_en, apt_th = AIRPORTS[code]
    cand = {}
    for m in mods:
        c = m.get('car') or {}
        r, a = routes.get(m['id']), air.get(m['id'])
        if not c.get('ok') or c.get('rate') not in ('good', 'long') or m['kind'] != 'daytrip' or not r or not a or not a.get('ok'):
            continue
        if (m.get('overnight') and not fill) or (c.get('carRestriction') and m['id'] not in SOFT_RESTRICT) or (EXCLUDE.search(m['id']) and hub != 'sapporo') or (hub == 'sapporo' and (SNOW_ONLY.search(m['id']) or re.search(r'disney|night|matsuri|overnight|-v8|-v9', m['id']))):
            continue
        if hub in ('tokyo', 'sapporo', 'fukuoka', 'osaka', 'nagoya', 'sendai') and r['min'] <= 25:  # inside the big city: not a drive-day sight
            continue
        la, lo = [float(x) for x in r['tgps'].split(',')]
        cand[m['id']] = {'m': m, 'g': (la, lo), 'air': a['min'], 'p': (pop.get(m['id']) or {}).get('p', 3), 'themes': set(m.get('themes') or [])}
    print(hub, code, 'candidates', len(cand), flush=True)
    plans = []
    fill_out = ROOT + '%s/car_plans_%s.json' % (hub, code + ('_' + code_back if code_back else ''))
    if fill:   # gap-fill pass: keep the plans already built, only add plans for (length, month) cells nobody covers, allowing places that score 2 in that month (with a warning)
        plans = json.load(open(fill_out, encoding='utf8'))
        plans = [pl for pl in plans if pl['carPlan']['days'][-1]['min'] + pl['carPlan']['back']['min'] <= (270 if hub == 'sapporo' else 240)]   # plans over the real last-day limit do not count as coverage
    seen = {n: [] for n in range(4, 16)}
    for pl in plans:
        seen[pl['nDays']].append(({d['mod'] for d in pl['days']}, pl))   # per length: (module set, plan); a candidate is a duplicate only of a plan that is also valid for the target month
    pid = (max([int(pl['id'].rsplit('-', 1)[1]) for pl in plans] + [999]) + 1) if fill else 0   # fill passes continue the numbering, ids stay unique
    cand_all = cand
    for mo in MONTHS:
      winter = mo in SNOW_MONTHS.get(hub, ())
      cand = {k: v for k, v in cand_all.items() if month_ok(v['m'], mo) >= (2 if fill else 3) and (not SEASONAL.search(k) or month_ok(v['m'], mo) >= 4)}
      if len(cand) < 6:
        continue
      max_leg = (LEG_MAX.get(hub, 150) + 40) * (0.75 if winter else 1)
      for N in range(4, 16):
        if sum(1 for o, pl in seen[N] if mo in pl['months']) >= (1 if fill else 2):
            continue
        for sk, (slabel, sthemes) in STYLES.items():
            if sum(1 for o, pl in seen[N] if mo in pl['months']) >= (1 if fill else 2):
                break
            def sc(k):
                c = cand[k]
                s = c['p'] * 2.0 + (3.0 if sthemes and c['themes'] & sthemes else 0) - (2.5 if sthemes and not (c['themes'] & sthemes) else 0)
                return s
            starts = sorted([k for k in cand if cand[k]['air'] <= AIR_RADIUS[hub]], key=lambda k: -sc(k))[:(4 if N <= 7 else 25 if fill and N >= 15 else 8)]
            tried = []
            for A in starts:
                chain = [A]
                for d in range(N - 2):
                    best = None
                    for k in cand:
                        if k in chain or hav(cand[k]['g'], cand[chain[-1]]['g']) > (150 if fill and N >= 15 else 90):
                            continue
                        leg = est_min(cand[chain[-1]]['g'], cand[k]['g'])
                        if leg > max_leg:
                            continue
                        v = sc(k) - 0.04 * leg - 0.01 * cand[k]['air']
                        if best is None or v > best[0]:
                            best = (v, k)
                    if not best:
                        chain = None
                        break
                    chain.append(best[1])
                if not chain:
                    continue
                bz = None
                for k in cand:
                    if k in chain or cand[k]['air'] > AIR_RADIUS[hub] + 20:
                        continue
                    leg = est_min(cand[chain[-1]]['g'], cand[k]['g'])
                    if leg > max_leg:
                        continue
                    v = sc(k) - 0.04 * leg - 0.02 * cand[k]['air']
                    if bz is None or v > bz[0]:
                        bz = (v, k)
                if not bz:
                    continue
                chain.append(bz[1])
                tried.append((sum(sc(k) for k in chain) - 0.03 * sum(est_min(cand[a]['g'], cand[b]['g']) for a, b in zip(chain, chain[1:])), chain))
            if fill and N >= 12:   # gap pass, long plans: also build the tour in travel order so every leg is feasible by construction
                for A in starts:
                    ch = seq_chain(cand, A, N, apt, hub, sc, max_leg)
                    if ch:
                        tried.append((sum(sc(k) for k in ch) - 0.03 * sum(est_min(cand[a]['g'], cand[b]['g']) for a, b in zip(ch, ch[1:])), ch, True))
            tried = [t if len(t) == 3 else (t[0], t[1], False) for t in tried]
            tried.sort(key=lambda x: -x[0])
            made = 0
            for _, chain, keep in tried:
                S = set(chain)
                if any(len(S & o) / len(S | o) >= 0.6 and mo in pl['months'] for o, pl in seen[N]):
                    continue
                p = make_plan(hub, code, H, cand, chain, N, sk, slabel, pid, code_back, mo=mo, winter=winter, keep_order=keep)
                if p:
                    plans.append(p); seen[N].append((S, p)); pid += 1; made += 1
                if made >= 2:
                    break
    return plans


def order_chain(cand, chain, apt, hub, apt_end=None):
    apt_end = apt_end or apt
    # best visiting order (brute force, N <= 7): short total drive, light arrival day, last day (leg + way back) <= 200 min
    best = None
    if len(chain) > 8:
        return order_chain_big(cand, chain, apt, hub, apt_end)
    for perm in itertools.permutations(chain):
        first = est_min(apt, cand[perm[0]]['g'])
        back = est_min(cand[perm[-1]]['g'], apt_end)
        if first > (150 if hub == 'tokyo' else 120) or (est_min(cand[perm[-2]]['g'], cand[perm[-1]]['g']) if len(perm) > 1 else 0) + back > LAST_DAY.get(hub, 220):
            continue
        tot = first + back + sum(est_min(cand[a]['g'], cand[b]['g']) for a, b in zip(perm, perm[1:]))
        if best is None or tot < best[0]:
            best = (tot, list(perm))
    return best[1] if best else None


def seq_chain(cand, start, N, apt, hub, sc, max_leg):
    """tour built in travel order from the airport: every leg <= max_leg, the last stop must be close enough to the airport"""
    first_max = 150 if hub == 'tokyo' else 120
    last_max = LAST_DAY.get(hub, 220)
    if cand[start]['air'] > first_max:
        return None
    chain, cur = [start], cand[start]['g']
    while len(chain) < N:
        left = N - len(chain) - 1
        best = None
        for k in cand:
            if k in chain:
                continue
            leg = est_min(cur, cand[k]['g'])
            if leg > max_leg:
                continue
            if left == 0 and leg + cand[k]['air'] > last_max:
                continue
            v = sc(k) - 0.04 * leg - (0.03 * cand[k]['air'] if left <= 3 else 0.005 * cand[k]['air'])
            if best is None or v > best[0]:
                best = (v, k)
        if not best:
            return None
        chain.append(best[1]); cur = cand[best[1]]['g']
    return chain


def order_chain_big(cand, chain, apt, hub, apt_end):
    # N > 8: permutations are too many; nearest neighbour from the airport + 2-opt, then the same arrival / last-day limits as the brute force
    g = lambda k: cand[k]['g']
    rest, cur, order = list(chain), apt, []
    while rest:
        k = min(rest, key=lambda x: est_min(cur, g(x)))
        order.append(k); rest.remove(k); cur = g(k)
    def tot(o):
        pts = [apt] + [g(k) for k in o] + [apt_end]
        return sum(est_min(a, b) for a, b in zip(pts, pts[1:]))
    improved = True
    while improved:
        improved = False
        for i in range(len(order) - 1):
            for j in range(i + 1, len(order)):
                o2 = order[:i] + order[i:j + 1][::-1] + order[j + 1:]
                if tot(o2) < tot(order) - 1e-9:
                    order, improved = o2, True
    first = est_min(apt, g(order[0])); back = est_min(g(order[-1]), apt_end)
    if first > (150 if hub == 'tokyo' else 120) or est_min(g(order[-2]), g(order[-1])) + back > LAST_DAY.get(hub, 220):
        return None
    return order


def make_plan(hub, code, H, cand, chain, N, sk, slabel, pid, code_back=None, mo=None, winter=False, keep_order=False):
    apt0 = AIRPORTS[code][0]
    cb = code_back or code
    chain = chain if keep_order else order_chain(cand, chain, apt0, hub, AIRPORTS[cb][0])
    if not chain:
        return None
    apt, apt_en, apt_th = AIRPORTS[code]
    aptb, aptb_en, aptb_th = AIRPORTS[cb]
    legs = []
    prev = apt
    for i, k in enumerate(chain):
        c = cand[k]
        r = car_osrm.leg(prev, c['g'])
        if not r.get('ok') or r['min'] > (240 if i == 0 else LEG_MAX.get(hub, 150)) * (0.75 if winter else 1):
            return None
        legs.append(r)
        prev = c['g']
    back = car_osrm.leg(prev, AIRPORTS[cb][0])
    if not back.get('ok') or back['min'] > (170 if hub == 'sapporo' else 150 if hub == 'tokyo' else 120):
        return None
    if legs and legs[-1]['min'] + back['min'] > (270 if hub == 'sapporo' else 240):
        return None   # last drive day (last leg + way back to the airport) too long on the real route
    # months where every module scores >= 4
    sthemes = STYLES[sk][1]
    if sthemes and sum(1 for k in chain if cand[k]['themes'] & sthemes) < (len(chain) - 1 if N <= 7 else math.ceil(0.7 * len(chain))):
        return None
    ms = [mon for mon in MONTHS if min(month_ok(cand[k]['m'], mon) for k in chain) >= 3 and sum(month_ok(cand[k]['m'], mon) for k in chain) / len(chain) >= 3.3]
    snow = SNOW_MONTHS.get(hub, ())
    # snow / ice months (Sapporo Nov-Apr, Sendai Dec-Mar): a plan built for such a month is a winter-driving plan (shorter days, warning); other plans never claim those months
    ms = [x for x in ms if (x in snow) == winter]
    if mo and mo not in ms:
        ms = sorted(ms + [mo], key=MONTHS.index)
    if not ms:
        return None
    days, base = [], []
    tot_km = sum(l['km'] for l in legs) + back['km'] + LOCAL_KM_DAY * N
    tot_toll = sum(l['tollEst'] for l in legs) + back['tollEst']
    cmap = (H.get('cmap') or {})
    for i, k in enumerate(chain):
        m = cand[k]['m']; l = legs[i]
        prev_name = apt_th if i == 0 else short_title(cand[chain[i - 1]]['m'])
        d = {'n': i + 1, 'optional': False, 'mod': k, 'passUsed': 'ขับรถเช่า (ไม่ใช้ตั๋ว/Pass) — ค่ารถรวมอยู่ในงบรถเช่าของแพลน',
             'transit': ''}
        parts = []
        if i == 0:
            parts.append('ลงเครื่องและรับรถเช่าที่ %s (เผื่อเวลารับรถ ~60–90 นาที)' % apt_th)
        parts.append('ขับจาก %s ไป %s ~%d นาที (%s กม.)%s' % (prev_name, short_title(m), l['min'], round(l['km']), (' · ทางด่วนประมาณ ¥{:,} (ถ้าใช้)'.format(l['tollEst']) if l['tollEst'] else '')))
        c = m.get('car') or {}
        if c.get('parking'):
            parts.append('จอดรถ: ' + c['parking'])
        if c.get('roadNotes'):
            parts.append('ถนน: ' + c['roadNotes'])
        if c.get('carRestriction'):
            parts.append('ข้อควรระวังการขับรถ: ' + c['carRestriction'])
        if i == len(chain) - 1:
            parts.append('ขากลับ: ขับจาก %s ไปคืนรถที่ %s ~%d นาที (%s กม.) เติมน้ำมันให้เต็มถังก่อนคืน และคืนรถให้ทันก่อนเช็คอินอย่างน้อย 3 ชม.' % (short_title(m), aptb_th, back['min'], round(back['km'])))
        d['transit'] = ' · '.join(parts)
        d['driveMin'] = l['min'] + (back['min'] if i == len(chain) - 1 else 0)
        days.append(d)
        area = (cmap.get(k) or [None, None, None])[2] or (m.get('region') or '')
        if not base or base[-1]['area'] != area:
            if i < len(chain) - 1:
                base.append({'area': area, 'nights': '1 คืน', 'why': 'ใกล้จุดเที่ยววันถัดไป หาโรงแรมที่มีที่จอดรถ (ถามค่าจอดก่อนจอง)', '_n': 1})
        elif base:
            base[-1]['_n'] += 1
            base[-1]['nights'] = '%d คืน' % base[-1]['_n']
    for b in base:
        b.pop('_n', None)
    rd = RENTAL_DAY[code]; rental_days = max(1, N - 1)
    rental = rd * rental_days; fuel = round(tot_km * FUEL_PER_KM / 100) * 100; park = PARKING_DAY * N; toll = round(tot_toll / 100) * 100
    total = rental + fuel + park + toll
    names = [short_title(cand[k]['m']) for k in chain]
    title = 'ขับรถ %d วัน · %s: %s' % (N, slabel, ' · '.join(names[:3]) + (' · ฯลฯ' if len(names) > 3 else ''))
    plan = {
        'id': '%s-car-%s-%d' % (hub, code.lower() + ('-' + cb.lower() if code_back else ''), pid), 'mode': 'car', 'hub': hub, 'car': True, 'gen': False, 'nDays': N,
        'title': title,
        'tagline': ('แผนขับรถ %d วัน ' + ('รับรถที่ %s คืนรถที่ ' + aptb_th + ' (คืนต่างสนามบิน มีค่าธรรมเนียมเพิ่ม ไม่รวมในงบ)' if code_back else 'รับรถและคืนรถที่ %s') + ' · ขับรวมราว %d กม. · ค่ารถทั้งหมดประมาณ ¥%s (แบ่ง 2 คน ~¥%s ต่อคน ค่าประมาณ ควรเช็คอีกครั้ง)') % (N, apt_th, round(tot_km), '{:,}'.format(total), '{:,}'.format(round(total / 2 / 100) * 100)),
        'who': 'เหมาะกับผู้ที่ขับรถเป็นและอยากเที่ยวนอกเมืองใหญ่ต่อเนื่องหลายวัน รับรถที่สนามบินและคืนที่เดิม ไม่ต้องขับในใจกลางเมือง',
        'base': base, 'passes': [], 'xpass': [],
        'transportBudget': {'adultJPY': round(total / 2 / 100) * 100, 'note': 'ค่ารถเช่า %d วัน (24 ชม.) ~¥%s + น้ำมัน ~¥%s + ทางด่วน ~¥%s (ถ้าใช้ทุกช่วง) + ที่จอด ~¥%s รวม ~¥%s แบ่งจ่าย 2 คน ต่อคน ~¥%s ค่าประมาณ ไม่รวมประกัน NOC/ที่พัก (ควรเช็คอีกครั้ง)' % (rental_days, '{:,}'.format(rental), '{:,}'.format(fuel), '{:,}'.format(toll), '{:,}'.format(park), '{:,}'.format(total), '{:,}'.format(round(total / 2 / 100) * 100))},
        'bestSeason': 'เดือนที่ทุกจุดเหมาะ: ' + ', '.join(MONTH_TH[x] for x in ms),
        'warnings': ['ขับชิดซ้าย พวงมาลัยขวา ทางด่วนเก็บเงิน (เช่า ETC card ที่เคาน์เตอร์)', 'เวลาขับเป็นค่าประมาณจากแผนที่ ไม่รวมรถติด/หิมะ/ฝน เผื่อเวลาเพิ่ม 20–30%', 'ต้องมีใบขับขี่สากล (IDP แบบอนุสัญญาเจนีวา 1949) พร้อมใบขับขี่ไทยฉบับจริงและพาสปอร์ต IDP ใช้ได้ไม่เกิน 1 ปีนับจากวันออกและไม่เกิน 1 ปีนับจากวันเข้าญี่ปุ่น ขอ IDP ที่กรมการขนส่งทางบกก่อนเดินทาง'] + (['รับรถและคืนรถคนละสนามบิน: ค่าธรรมเนียมคืนต่างสาขาไม่รวมในงบ ถามบริษัทเช่ารถก่อนจอง (ควรเช็คอีกครั้ง)'] if code_back else []) + ([] if winter else ['ถนนฮอกไกโดช่วง พ.ย.–เม.ย. มีหิมะและน้ำแข็ง แผนนี้แนะนำเฉพาะเดือน พ.ค.–ต.ค.'] if hub == 'sapporo' else ['ถนนโทโฮคุช่วง ธ.ค.–มี.ค. มีหิมะและน้ำแข็ง แผนนี้แนะนำเฉพาะเดือน เม.ย.–พ.ย.'] if hub == 'sendai' else []),
        'sources': [], 'themes': sorted({t for k in chain for t in cand[k]['themes']} & {'nature', 'photo', 'culture', 'food', 'shop', 'onsen', 'chill', 'park', 'festival', 'snow'})[:4] or ['nature'],
        'months': ms,
        'carPlan': {'airport': code, 'airportName': apt_en, 'airportTh': apt_th, 'airportBack': cb, 'airportBackTh': aptb_th, 'airportBackName': aptb_en, 'oneWay': bool(code_back), 'pickupDay': 1, 'returnDay': N, 'rentalDays': rental_days, 'km': round(tot_km), 'rental': rental, 'rentalPerDay': rd, 'rentalVerified': RENTAL_VERIFIED[code], 'rentalNational': code in RENTAL_NATIONAL,
                    'fuel': fuel, 'toll': toll, 'parking': park, 'total': total, 'perPerson2': round(total / 2 / 100) * 100, 'style': sk, 'days': [{'mod': k, 'min': legs[i]['min'], 'km': round(legs[i]['km']), 'toll': legs[i]['tollEst']} for i, k in enumerate(chain)],
                    'back': {'min': back['min'], 'km': round(back['km'])}},
        'days': days,
    }
    if mo and min(month_ok(cand[k]['m'], mo) for k in chain) < 3:
        plan['warnings'].insert(0, 'บางจุดในแผนนี้เหมาะกับเดือน %s ในระดับพอใช้เท่านั้น (อากาศหรือฤดูไม่เอื้อ) ดูหมายเหตุเดือนของแต่ละจุดก่อนตัดสินใจ' % MONTH_TH[mo])
    if winter:
        plan['warnings'].insert(0, 'แผนหน้าหนาว: ถนนมีหิมะและน้ำแข็ง ต้องใช้ยางสำหรับหิมะ (รถเช่าส่วนใหญ่ติดตั้งให้ ถามตอนจอง) ขับช้าลง เผื่อเวลาเพิ่ม 30–50% และเช็คสภาพถนนก่อนออกทุกวัน บางเส้นทางปิดหน้าหนาว (ควรเช็คอีกครั้ง) ถ้าไม่เคยขับบนหิมะ แนะนำใช้รถไฟหรือรถบัสแทน')
    return plan


if __name__ == '__main__':
    for spec in [a for a in sys.argv[1:] if not a.startswith('--')]:
        hub, code = spec.split(':')
        back = None
        if '>' in code:
            code, back = code.split('>')
        plans = build(hub, code, code_back=back, fill='--fill' in sys.argv)
        json.dump(plans, open(ROOT + '%s/car_plans_%s.json' % (hub, code + ('_' + back if back else '')), 'w', encoding='utf8'), ensure_ascii=False, indent=1)
        print(spec, 'plans', len(plans), flush=True)
