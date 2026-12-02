"""Ready-made self-drive plans: rent a car at an airport, drive several days through places around (not inside) the big city, return the car at the same airport.
usage (repo root): python scripts/build_car_plans.py okinawa:OKA tokyo:HND tokyo:NRT     -> hubs/<hub>/car_plans_<CODE>.json (list of plans, same shape as hub.plans)
Inputs: data/hub_<hub>.json modules (+ data/modules.json for tokyo) with m['car'] (merge_car_data.py), hubs/<hub>/car_osrm.json (module target gps),
hubs/<hub>/car_airport_<CODE>.json (airport -> module drive), popularity_v3.json, hubs/rental_rates.json. Legs between stops come from OSRM (car_osrm.leg).
All times / tolls are ESTIMATES; rental and fuel prices are assumptions unless verified (flagged in the plan)."""
import sys, os, json, math, re, itertools
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import car_osrm
from en_hash import trh

_LEG_F = 'C:/Users/hmath/OneDrive/Claude/japan-planner/hubs/_osrm_leg_cache.json'   # persistent cache of OSRM legs (the public server is limited to 1 request/s)
_leg_raw, _leg_cache, _leg_new = car_osrm.leg, {}, [0]
try:
    _leg_cache = json.load(open(_LEG_F, encoding='utf8'))
except Exception:
    pass


def _leg_save():
    if not _leg_new[0]:
        return
    json.dump(_leg_cache, open(_LEG_F, 'w', encoding='utf8'), separators=(',', ':'))


def _leg_cached(a, b):
    k = '%.4f,%.4f;%.4f,%.4f' % (a[0], a[1], b[0], b[1])
    if k in _leg_cache:
        return _leg_cache[k]
    r = _leg_raw(a, b)
    if r.get('ok') or r.get('ferry'):   # plain failures may be transient: not cached
        _leg_cache[k] = r; _leg_new[0] += 1
        if _leg_new[0] % 40 == 0:
            _leg_save()
    return r


car_osrm.leg = _leg_cached
import atexit; atexit.register(_leg_save)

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

MONTH_EN = {'jan': 'Jan', 'feb': 'Feb', 'mar': 'Mar', 'apr': 'Apr', 'may': 'May', 'jun': 'Jun', 'jul': 'Jul', 'aug': 'Aug', 'sep': 'Sep', 'oct': 'Oct', 'nov': 'Nov', 'dec': 'Dec'}
STYLE_EN = {'highlights': 'Highlights around the city', 'nature': 'Nature and scenery', 'culture': 'Culture and history', 'food': 'Food and shopping', 'onsen': 'Onsen and relaxation'}
THAI_RX = re.compile(r'[฀-๿]')
RET3_TH = ' และคืนรถให้ทันก่อนเช็คอินอย่างน้อย 3 ชม.'
RET3_EN = ' and return the car at least 3 h before check-in.'
FAIR_PREFIX = 'บางจุดในแผนนี้เหมาะกับเดือน'
WINTER_PREFIX = 'แผนหน้าหนาว'
_EN_CACHE = {}


def en_dicts(hub):
    if hub not in _EN_CACHE:
        D = {}
        for f in ('data/en/hub_%s.json' % hub, 'data/en/modules.json' if hub == 'tokyo' else None):
            if f and os.path.exists(f):
                D.update(json.load(open(f, encoding='utf8')))
        _EN_CACHE[hub] = (D, json.load(open('data/i18n_en.json', encoding='utf8')))
    return _EN_CACHE[hub]


def en_text(hub, s):
    """English of an exact Thai string: hub hash dictionary, (tokyo) modules dictionary, global i18n; None when there is none or it still has Thai"""
    if not s:
        return None
    D, G = en_dicts(hub)
    e = D.get(trh(s)) or G.get(s)
    return e if e and not THAI_RX.search(e) else None


def en_short(hub, m):
    e = en_text(hub, m['title'])
    if not e:
        return ' '.join(w.capitalize() for w in re.sub(r'-v\d+$', '', m['id']).split('-'))
    return re.split(r'[:：(（]', e)[0].strip()


def months_th(ms):
    return ', '.join(MONTH_TH[x] for x in ms)


def months_en(ms):
    return ', '.join(MONTH_EN[x] for x in ms)


def refresh_season(plan):
    """bestSeason lists only months where EVERY stop scores >= 3 (carPlan.goodMonths); months where a stop scores 2 (carPlan.fairMonths) stay in plan.months with a warning. Thai and English, same warning order."""
    c, en = plan['carPlan'], plan['en']
    good, fair = c['goodMonths'], c['fairMonths']
    plan['bestSeason'] = 'เดือนที่ทุกจุดเหมาะ: ' + (months_th(good) if good else 'ไม่มี (พอใช้เท่านั้นใน %s)' % months_th(fair))
    en['bestSeason'] = 'Best months for every stop: ' + (months_en(good) if good else 'none (only fair in %s)' % months_en(fair))
    for i, w in enumerate(plan['warnings']):
        if w.startswith(FAIR_PREFIX):
            del plan['warnings'][i]; del en['warnings'][i]; break
    if fair:
        at = 1 if plan['warnings'] and plan['warnings'][0].startswith(WINTER_PREFIX) else 0
        plan['warnings'].insert(at, 'บางจุดในแผนนี้เหมาะกับเดือน %s ในระดับพอใช้เท่านั้น (อากาศหรือฤดูไม่เอื้อ) ดูหมายเหตุเดือนของแต่ละจุดก่อนตัดสินใจ' % months_th(fair))
        en['warnings'].insert(at, 'Some stops in this plan are only fair in %s (weather or season is not ideal). Check the month notes of each stop before deciding.' % months_en(fair))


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


def seg_re(tokens):
    """tokens match WHOLE '-' separated id segments; a token with '-' is a phrase of consecutive segments (so 'tsushima' no longer hits matsushima-*, 'ume' not kurume / umeda)"""
    return re.compile(r'(?:^|-)(?:%s)(?:-|$)' % '|'.join(re.escape(t) for t in tokens))


EXCLUDE_TOKENS = ['sunset', 'sunrise', 'stargazing', 'hiji-falls', 'cycling', 'mangrove', 'disneyland', 'disneysea', 'odaiba', 'yokohama', 'sakura-spring', 'puroland', 'night', 'overnight', 'matsuri', 'city-rides', 'summer-matsuri', 'hanabi', 'oze-national', 'gala-yuzawa', 'fukuroda', 'ainoshima', 'nokonoshima', 'yakushima', 'tsushima', 'rishiri', 'rebun', 'okushiri', 'teuri', 'yagishiri', 'awaji', 'kawachi', 'balloon', 'lantern', 'illumination', 'snow', 'snowfest', 'uminonakamichi', 'itoshima-beach', 'yoichi', 'juhyo', 'hanagasa', 'ishidori', 'tanabata', 'nebuta', 'kanto', 'awa-odori', 'higashiyama-gion', 'gion-matsuri', 'yamakasa', 'daiko', 'festival', 'fest', 'fes']
SEASONAL_TOKENS = ['shibazakura', 'hydrangea', 'lotus', 'gongendo', 'kairakuen', 'seaside', 'sakura', 'momiji', 'foliage', 'plum', 'ume']
EXCLUDE = seg_re(EXCLUDE_TOKENS)    # not a full drive day, closed, or inside the big city
SEASONAL = seg_re(SEASONAL_TOKENS)   # flower / foliage places: only in the months where they score >= 4
SOFT_RESTRICT = {'nikko', 'oku-nikko-yumoto', 'kawaguchiko', 'kamakura-enoshima', 'mitaka-ghibli-inokashira', 'kusatsu', 'nagano-zenkoji-obuse', 'zao-juhyo', 'hakkoda-juhyo', 'magome-tsumago', 'shirakawago', 'shizuoka-nihondaira', 'yoshino-v9'}   # restriction = park outside / season closure: still a drive day, the text is shown in the plan
AIR_RADIUS = {'okinawa': 90, 'tokyo': 150, 'sapporo': 170, 'fukuoka': 150, 'osaka': 150, 'nagoya': 150, 'sendai': 150}
LEG_MAX = {'sapporo': 190}      # longest single drive day (min); Hokkaido distances are large
LAST_DAY = {'sapporo': 260}     # last day: last leg + the way back to the airport
SNOW_MONTHS = {'sapporo': ('nov', 'dec', 'jan', 'feb', 'mar', 'apr'), 'sendai': ('dec', 'jan', 'feb', 'mar')}
SNOW_ONLY_TOKENS = ['ski', 'winter', 'ice', 'icebreaker', 'drift', 'offseason', 'fireworks', 'foliage', 'nov', 'sunflower', 'shibazakura', 'illumination']
SAPPORO_EXTRA_TOKENS = ['disneyland', 'disneysea', 'night', 'matsuri', 'overnight', 'v8', 'v9']   # sapporo only: also never a drive plan stop
SNOW_ONLY = seg_re(SNOW_ONLY_TOKENS)
SAPPORO_EXTRA = seg_re(SAPPORO_EXTRA_TOKENS)
LAST_DAY_REAL = {'sapporo': 270}   # real (OSRM) last drive day = last leg + way back to the airport; ONE limit for build / merge / check


def last_day_limit(hub):
    return LAST_DAY_REAL.get(hub, 240)


def write_rules(path='data/car_rules.json'):
    """the same exclusion / season rules for the page (tokens match whole '-' separated id segments)"""
    r = {'match': "each token matches whole '-' separated segments of a module id; a token containing '-' is a phrase of consecutive segments",
         'exclude': EXCLUDE_TOKENS, 'seasonal': SEASONAL_TOKENS, 'softRestrict': sorted(SOFT_RESTRICT), 'snowOnlySapporo': SNOW_ONLY_TOKENS, 'sapporoAlsoExclude': SAPPORO_EXTRA_TOKENS}
    with open(path, 'w', encoding='utf8', newline='') as f:
        f.write(json.dumps(r, ensure_ascii=False, indent=1) + '\n')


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
        if (m.get('overnight') and not fill) or (c.get('carRestriction') and m['id'] not in SOFT_RESTRICT) or (EXCLUDE.search(m['id']) and hub != 'sapporo') or (hub == 'sapporo' and (SNOW_ONLY.search(m['id']) or SAPPORO_EXTRA.search(m['id']))):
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
        plans = [pl for pl in plans if pl['carPlan']['days'][-1]['min'] + pl['carPlan']['back']['min'] <= last_day_limit(hub)]   # plans over the real last-day limit do not count as coverage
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
    if legs and legs[-1]['min'] + back['min'] > last_day_limit(hub):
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
    days, base, days_en = [], [], []
    tot_km = sum(l['km'] for l in legs) + back['km'] + LOCAL_KM_DAY * N
    tot_toll = sum(l['tollEst'] for l in legs) + back['tollEst']
    cmap = (H.get('cmap') or {})
    for i, k in enumerate(chain):
        m = cand[k]['m']; l = legs[i]
        prev_name = apt_th if i == 0 else short_title(cand[chain[i - 1]]['m'])
        d = {'n': i + 1, 'optional': False, 'mod': k, 'passUsed': 'ขับรถเช่า (ไม่ใช้ตั๋ว/Pass) — ค่ารถรวมอยู่ในงบรถเช่าของแพลน',
             'transit': ''}
        parts, pe = [], []
        prev_en = apt_en if i == 0 else en_short(hub, cand[chain[i - 1]]['m'])
        if i == 0:
            pe.append('Land and pick up the rental car at %s (allow ~60–90 min for pickup)' % apt_en)
            parts.append('ลงเครื่องและรับรถเช่าที่ %s (เผื่อเวลารับรถ ~60–90 นาที)' % apt_th)
        parts.append('ขับจาก %s ไป %s ~%d นาที (%s กม.)%s' % (prev_name, short_title(m), l['min'], round(l['km']), (' · ทางด่วนประมาณ ¥{:,} (ถ้าใช้)'.format(l['tollEst']) if l['tollEst'] else '')))
        pe.append('Drive from %s to %s ~%d min (%s km)%s' % (prev_en, en_short(hub, m), l['min'], round(l['km']), (' · Expressway toll approx ¥{:,} (if used)'.format(l['tollEst']) if l['tollEst'] else '')))
        c = m.get('car') or {}
        for key, lab_th, lab_en in (('parking', 'จอดรถ: ', 'Parking: '), ('roadNotes', 'ถนน: ', 'Road: '), ('carRestriction', 'ข้อควรระวังการขับรถ: ', 'Driving caution: ')):
            if c.get(key):
                parts.append(lab_th + c[key])
                if en_text(hub, c[key]):
                    pe.append(lab_en + en_text(hub, c[key]))
        if i == len(chain) - 1:
            pe.append('Return: drive from %s to return the car at %s ~%d min (%s km). Fill the tank before returning%s' % (en_short(hub, m), aptb_en, back['min'], round(back['km']), RET3_EN))
            parts.append('ขากลับ: ขับจาก %s ไปคืนรถที่ %s ~%d นาที (%s กม.) เติมน้ำมันให้เต็มถังก่อนคืน' % (short_title(m), aptb_th, back['min'], round(back['km'])) + RET3_TH)
        d['transit'] = ' · '.join(parts)
        days_en.append({'transit': ' · '.join(pe), 'passUsed': 'Self-drive rental car (no ticket/Pass) — the car cost is included in the plan\'s rental budget'})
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
    names_en = [en_short(hub, cand[k]['m']) for k in chain]
    title = 'ขับรถ %d วัน · %s: %s' % (N, slabel, ' · '.join(names[:3]) + (' · ฯลฯ' if len(names) > 3 else ''))
    title_en = 'Self-drive %d days · %s: %s' % (N, STYLE_EN[sk], ' · '.join(names_en[:3]) + (' · etc.' if len(names_en) > 3 else ''))
    pp2 = round(total / 2 / 100) * 100
    warn_th = ['ขับชิดซ้าย พวงมาลัยขวา ทางด่วนเก็บเงิน (เช่า ETC card ที่เคาน์เตอร์)', 'เวลาขับเป็นค่าประมาณจากแผนที่ ไม่รวมรถติด/หิมะ/ฝน เผื่อเวลาเพิ่ม 20–30%', 'ต้องมีใบขับขี่สากล (IDP แบบอนุสัญญาเจนีวา 1949) พร้อมใบขับขี่ไทยฉบับจริงและพาสปอร์ต IDP ใช้ได้ไม่เกิน 1 ปีนับจากวันออกและไม่เกิน 1 ปีนับจากวันเข้าญี่ปุ่น ขอ IDP ที่กรมการขนส่งทางบกก่อนเดินทาง']
    warn_en = ['Drive on the left in a right-hand-drive car; expressways are tolled (rent an ETC card at the counter)', 'Drive times are map estimates and exclude traffic, snow and rain; allow 20–30% extra time', 'You need an International Driving Permit (1949 Geneva Convention IDP) together with your original Thai licence and passport. An IDP is valid for at most 1 year from issue and at most 1 year from the date you enter Japan. Get your IDP from the Department of Land Transport before you travel']
    if code_back:
        warn_th.append('รับรถและคืนรถคนละสนามบิน: ค่าธรรมเนียมคืนต่างสาขาไม่รวมในงบ ถามบริษัทเช่ารถก่อนจอง (ควรเช็คอีกครั้ง)')
        warn_en.append('Pick-up and return at different airports: the one-way drop-off fee is not included in the budget; ask the rental company before booking (re-check)')
    if not winter and hub == 'sapporo':
        warn_th.append('ถนนฮอกไกโดช่วง พ.ย.–เม.ย. มีหิมะและน้ำแข็ง แผนนี้แนะนำเฉพาะเดือน พ.ค.–ต.ค.')
        warn_en.append('Hokkaido roads have snow and ice from Nov to Apr; this plan is recommended only for May–Oct')
    if not winter and hub == 'sendai':
        warn_th.append('ถนนโทโฮคุช่วง ธ.ค.–มี.ค. มีหิมะและน้ำแข็ง แผนนี้แนะนำเฉพาะเดือน เม.ย.–พ.ย.')
        warn_en.append('Tohoku roads have snow and ice from Dec to Mar; this plan is recommended only for Apr–Nov')
    if winter:
        warn_th.insert(0, WINTER_PREFIX + ': ถนนมีหิมะและน้ำแข็ง ต้องใช้ยางสำหรับหิมะ (รถเช่าส่วนใหญ่ติดตั้งให้ ถามตอนจอง) ขับช้าลง เผื่อเวลาเพิ่ม 30–50% และเช็คสภาพถนนก่อนออกทุกวัน บางเส้นทางปิดหน้าหนาว (ควรเช็คอีกครั้ง) ถ้าไม่เคยขับบนหิมะ แนะนำใช้รถไฟหรือรถบัสแทน')
        warn_en.insert(0, 'Winter plan: roads have snow and ice, so snow tires are required (most rental cars have them fitted; ask when booking). Drive slower, allow 30–50% extra time and check road conditions before leaving each day. Some routes close in winter (re-check). If you have never driven on snow, use trains or buses instead')
    if code_back:
        tag_th = 'แผนขับรถ %d วัน รับรถที่ %s คืนรถที่ %s (คืนต่างสนามบิน มีค่าธรรมเนียมเพิ่ม ไม่รวมในงบ)' % (N, apt_th, aptb_th)
        tag_en = '%d-day self-drive plan: pick up the car at %s, return it at %s (one-way drop-off at a different airport costs extra, not included in the budget)' % (N, apt_en, aptb_en)
    else:
        tag_th = 'แผนขับรถ %d วัน รับรถและคืนรถที่ %s' % (N, apt_th)
        tag_en = '%d-day self-drive plan: pick up and return the car at %s' % (N, apt_en)
    plan = {
        'id': '%s-car-%s-%d' % (hub, code.lower() + ('-' + cb.lower() if code_back else ''), pid), 'mode': 'car', 'hub': hub, 'car': True, 'gen': False, 'nDays': N,
        'title': title,
        'tagline': tag_th + ' · ขับรวมราว %d กม. · ค่ารถทั้งหมดประมาณ ¥%s (แบ่ง 2 คน ~¥%s ต่อคน ค่าประมาณ ควรเช็คอีกครั้ง)' % (round(tot_km), '{:,}'.format(total), '{:,}'.format(pp2)),
        'who': 'เหมาะกับผู้ที่ขับรถเป็นและอยากเที่ยวนอกเมืองใหญ่ต่อเนื่องหลายวัน รับรถที่สนามบินและคืนที่เดิม ไม่ต้องขับในใจกลางเมือง',
        'base': base, 'passes': [], 'xpass': [],
        'transportBudget': {'adultJPY': pp2, 'note': 'ค่ารถเช่า %d วัน (24 ชม.) ~¥%s + น้ำมัน ~¥%s + ทางด่วน ~¥%s (ถ้าใช้ทุกช่วง) + ที่จอด ~¥%s รวม ~¥%s แบ่งจ่าย 2 คน ต่อคน ~¥%s ค่าประมาณ ไม่รวมประกัน NOC/ที่พัก (ควรเช็คอีกครั้ง)' % (rental_days, '{:,}'.format(rental), '{:,}'.format(fuel), '{:,}'.format(toll), '{:,}'.format(park), '{:,}'.format(total), '{:,}'.format(pp2))},
        'bestSeason': '',
        'warnings': warn_th,
        'sources': [], 'themes': sorted({t for k in chain for t in cand[k]['themes']} & {'nature', 'photo', 'culture', 'food', 'shop', 'onsen', 'chill', 'park', 'festival', 'snow'})[:4] or ['nature'],
        'months': ms,
        'carPlan': {'airport': code, 'airportName': apt_en, 'airportTh': apt_th, 'airportBack': cb, 'airportBackTh': aptb_th, 'airportBackName': aptb_en, 'oneWay': bool(code_back), 'pickupDay': 1, 'returnDay': N, 'rentalDays': rental_days, 'km': round(tot_km), 'rental': rental, 'rentalPerDay': rd, 'rentalVerified': RENTAL_VERIFIED[code], 'rentalNational': code in RENTAL_NATIONAL,
                    'fuel': fuel, 'toll': toll, 'parking': park, 'total': total, 'perPerson2': pp2, 'style': sk, 'days': [{'mod': k, 'min': legs[i]['min'], 'km': round(legs[i]['km']), 'toll': legs[i]['tollEst']} for i, k in enumerate(chain)],
                    'back': {'min': back['min'], 'km': round(back['km'])},
                    'goodMonths': [x for x in ms if min(month_ok(cand[k]['m'], x) for k in chain) >= 3], 'fairMonths': [x for x in ms if min(month_ok(cand[k]['m'], x) for k in chain) < 3]},
        'days': days,
        'en': {'title': title_en, 'tagline': tag_en + ' · about %d km of driving · total car cost about ¥%s (about ¥%s per person split between 2; estimate, re-check)' % (round(tot_km), '{:,}'.format(total), '{:,}'.format(pp2)),
               'bestSeason': '', 'who': 'For drivers who want to explore beyond the big city for several days in a row: pick up the car at the airport and return it at the same place, with no driving in the city centre',
               'budgetNote': 'Rental car %d days (24 h) ~¥%s + fuel ~¥%s + expressway tolls ~¥%s (if used on every leg) + parking ~¥%s = ~¥%s total, ~¥%s per person split between 2. Estimate, excluding NOC insurance and accommodation (re-check)' % (rental_days, '{:,}'.format(rental), '{:,}'.format(fuel), '{:,}'.format(toll), '{:,}'.format(park), '{:,}'.format(total), '{:,}'.format(pp2)),
               'warnings': warn_en, 'days': days_en},
    }
    refresh_season(plan)
    return plan


if __name__ == '__main__':
    write_rules()
    for spec in [a for a in sys.argv[1:] if not a.startswith('--')]:
        hub, code = spec.split(':')
        back = None
        if '>' in code:
            code, back = code.split('>')
        fo = ROOT + '%s/car_plans_%s.json' % (hub, code + ('_' + back if back else ''))
        if '--fill' in sys.argv and not os.path.exists(fo):
            sys.exit('--fill needs the base file %s (run build_car_plans.py without --fill first)' % fo)
        plans = build(hub, code, code_back=back, fill='--fill' in sys.argv)
        json.dump(plans, open(ROOT + '%s/car_plans_%s.json' % (hub, code + ('_' + back if back else '')), 'w', encoding='utf8'), ensure_ascii=False, indent=1)
        print(spec, 'plans', len(plans), flush=True)
