"""Assemble data/hub_okinawa.json from the authored module files and hub-level content.
usage (from the repo root):  python scripts/build_okinawa_hub.py [--plans]
  default : modules + hub-level data, plans left as they are in the existing file (or empty)
  --plans : also merge data/gen_plans_okinawa*.json (made by `node engine/gen_plans_v3.js okinawa` etc.) into hub.plans
Sources: WORK/modules_a..e/*.json (validated by WORK/validate_okinawa.py) and WORK/hubdata/*.json."""
import json, os, re, glob, sys, urllib.parse

WORK = 'C:/Users/hmath/OneDrive/Claude/japan-planner/hubs/okinawa'
OUT = 'data/hub_okinawa.json'
BASE = (26.2124, 127.6792)  # Asahibashi / Naha Bus Terminal area

CMAP = {
    'naha-kokusai-makishi': ('naha', 'Naha', 'นาฮะ'),
    'shuri-castle-area': ('shuri', 'Shuri', 'ชูริ'),
    'naha-naminoue-senaga': ('naha', 'Naha', 'นาฮะ'),
    'naha-night-izakaya': ('naha', 'Naha', 'นาฮะ'),
    'churaumi-motobu': ('motobu', 'Motobu', 'โมโตบุ'),
    'kouri-yagaji-sesoko': ('kouri', 'Kouri', 'โคริ'),
    'nakijin-nago-sakura': ('nakijin', 'Nakijin', 'นากิจิน'),
    'cape-manzamo-onna': ('onna', 'Onna', 'ออนนะ'),
    'yanbaru-hedo-kunigami': ('kunigami', 'Kunigami', 'คูนิงามิ'),
    'american-village-chatan': ('chatan', 'Chatan', 'ชาตัน'),
    'nakagusuku-katsuren-gusuku': ('nakagusuku', 'Nakagusuku', 'นากากุสุกุ'),
    'yomitan-zanpa-pottery': ('yomitan', 'Yomitan', 'โยมิตัน'),
    'okinawa-zoo-koza-music': ('okinawa-city', 'Okinawa City', 'โอกินาวะซิตี้'),
    'nago-pineapple-orion': ('nago', 'Nago', 'นาโงะ'),
    'southern-peace-himeyuri': ('itoman', 'Itoman', 'อิโตมัง'),
    'chinen-seifa-utaki': ('nanjo', 'Nanjo', 'นันโจ'),
    'okinawa-world-gyokusendo': ('nanjo', 'Nanjo', 'นันโจ'),
    'kudaka-island': ('kudaka', 'Kudaka', 'คุดากะ'),
    'kerama-zamami-tokashiki': ('kerama', 'Kerama', 'เคราม่า'),
    'miyako-island': ('miyako', 'Miyako', 'มิยาโกะ'),
    'ishigaki-taketomi': ('ishigaki', 'Ishigaki', 'อิชิงากิ'),
    'kume-island': ('kume', 'Kume', 'คุเมะ'),
    'kaichu-road-henza-uruma': ('uruma', 'Uruma', 'อุรุมะ'),
    'ie-island': ('ie', 'Ie Island', 'เกาะอิเอะ'),
    'iriomote-yubu': ('iriomote', 'Iriomote', 'อิริโอโมเตะ'),
    'ogimi-kijoka-bashofu': ('ogimi', 'Ogimi', 'โอกิมิ'),
    'nanjo-gangala-tamagusuku': ('nanjo', 'Nanjo', 'นันโจ'),
    'tomigusuku-navy-tunnel-outlet': ('tomigusuku', 'Tomigusuku', 'โทมิกุสุกุ'),
    'yonaguni': ('yonaguni', 'Yonaguni', 'โยนากุนิ'),
    'tsuboya-sakaemachi-nostalgic-naha': ('naha', 'Naha', 'นาฮะ'),
    'rainy-day-indoor-okinawa': ('naha', 'Naha', 'นาฮะ'),
    'mangrove-canoe-nature-activities': ('higashi', 'Higashi', 'ฮิงาชิ'),
    'whale-watching-naha': ('naha', 'Naha', 'นาฮะ'),
}
# fallback centre points (lat, lon) when a module has no geocoded stop
FALLBACK = {
    'naha-kokusai-makishi': (26.2149, 127.6869), 'shuri-castle-area': (26.2172, 127.7195), 'naha-naminoue-senaga': (26.2005, 127.6650),
    'naha-night-izakaya': (26.2140, 127.6850), 'churaumi-motobu': (26.6944, 127.8780), 'kouri-yagaji-sesoko': (26.6870, 128.0170),
    'nakijin-nago-sakura': (26.6860, 127.9290), 'cape-manzamo-onna': (26.5054, 127.8504), 'yanbaru-hedo-kunigami': (26.8690, 128.2610),
    'american-village-chatan': (26.3160, 127.7570), 'nakagusuku-katsuren-gusuku': (26.2800, 127.7970), 'yomitan-zanpa-pottery': (26.3980, 127.7430),
    'okinawa-zoo-koza-music': (26.3350, 127.8030), 'nago-pineapple-orion': (26.5900, 127.9600), 'southern-peace-himeyuri': (26.0980, 127.7240),
    'chinen-seifa-utaki': (26.1750, 127.8250), 'okinawa-world-gyokusendo': (26.1400, 127.7510), 'kudaka-island': (26.1590, 127.9000),
    'kerama-zamami-tokashiki': (26.2300, 127.3050), 'miyako-island': (24.7970, 125.2800), 'ishigaki-taketomi': (24.4000, 124.1800),
    'kume-island': (26.3400, 126.8040),
    'kaichu-road-henza-uruma': (26.3830, 127.9900), 'ie-island': (26.7170, 127.7900), 'iriomote-yubu': (24.3500, 123.8300),
    'ogimi-kijoka-bashofu': (26.7220, 128.1200), 'nanjo-gangala-tamagusuku': (26.1480, 127.7760), 'tomigusuku-navy-tunnel-outlet': (26.1700, 127.6650),
    'yonaguni': (24.4670, 122.9880), 'tsuboya-sakaemachi-nostalgic-naha': (26.2130, 127.6860), 'rainy-day-indoor-okinawa': (26.2150, 127.6850),
    'mangrove-canoe-nature-activities': (26.6000, 128.2300), 'whale-watching-naha': (26.2200, 127.6700),
}
SKIP_POS = {'arrival', 'departure'}
BOX = (24.0, 28.6, 122.5, 131.5)


def gps(g):
    la, lo = [float(x) for x in re.split(r',\s*', g)]
    return la, lo


def fix_map(it):
    g = it.get('gps')
    q = g.replace(' ', '') if g else (it.get('name') or '')
    it['map'] = 'https://www.google.com/maps/search/?api=1&query=' + (q if g else urllib.parse.quote(q, safe=''))


def main():
    mods = []
    for d in sorted(glob.glob(WORK + '/modules_*')):
        for f in sorted(glob.glob(d + '/*.json')):
            m = json.load(open(f, encoding='utf8'))
            m['fromUeno'] = json.loads(json.dumps(m['fromHub']))  # the page still reads the legacy key
            for s in (m['day'].get('stops') or []) + (m.get('more') or []):
                fix_map(s)
            mods.append(m)
    order = {'arrival': 0, 'departure': 1, 'city': 2, 'daytrip': 3}
    mods.sort(key=lambda m: (order[m['kind']], m['id']))
    ids = [m['id'] for m in mods]
    assert len(ids) == len(set(ids)), 'duplicate module ids'
    pos, lab, cmap = {}, {}, {}
    for m in mods:
        if m['id'] in SKIP_POS:
            continue
        pts = []
        for s in m['day'].get('stops') or []:
            if s.get('gps'):
                la, lo = gps(s['gps'])
                if BOX[0] <= la <= BOX[1] and BOX[2] <= lo <= BOX[3] and not re.search(r'Bus Terminal|Station|Airport|Port \(|Ferry|空港|駅|ターミナル', s['name']):
                    pts.append((la, lo))
        if pts:
            c = (sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts))
        else:
            c = FALLBACK[m['id']]
        pos[m['id']] = [round(c[0], 4), round(c[1], 4)]
        k, en, th = CMAP[m['id']]
        cmap[m['id']] = [k, en, th]
        lab[m['id']] = [en, 'l' if c[1] < BASE[1] else 'r', 0]
    hd = WORK + '/hubdata/'
    ld = lambda fn, default: json.load(open(hd + fn, encoding='utf8')) if os.path.exists(hd + fn) else default
    away = {k: v for k, v in ld('away.json', {}).items() if v}
    awayinfo = {k: v for k, v in ld('awayinfo.json', {}).items() if k in away}
    hub = {'mods': mods, 'plans': [], 'pos': pos, 'lab': lab, 'decide': ld('decide.json', []), 'cover': {}, 'starters': ld('starters.json', []),
           'events': ld('events.json', []), 'away': away, 'awayInfo': awayinfo, 'cmap': cmap}
    prev = json.load(open(OUT, encoding='utf8')) if os.path.exists(OUT) else None
    if prev:
        hub['plans'] = prev['hub'].get('plans', [])
    if '--plans' in sys.argv:
        gen = []
        for f in ('gen_plans_okinawa.json', 'gen_plans_okinawa_long.json', 'gen_plans_okinawa_overnight.json'):
            p = 'data/' + f
            if os.path.exists(p):
                part = json.load(open(p, encoding='utf8'))
                if f.endswith('_overnight.json'):  # same id offset the older pipeline used so ids never collide
                    for q in part:
                        q['id'] = re.sub(r'-g-(\d+)$', lambda m: '-g-%d' % (int(m.group(1)) + 60000), q['id'])
                gen += part
        seen = set()
        tmods = {m['id']: set(m['themes']) for m in mods}
        def supported(p):  # drop generated plans whose theme no visited module carries (the engine loops over every theme)
            used = [d['mod'] for d in p['days'] if d.get('mod') and d['mod'] not in ('arrival', 'departure')]
            have = set().union(*[tmods.get(i, set()) for i in used]) if used else set()
            if len(used) != len(set(used)):  # the same place twice in one plan
                return False
            if p['title'].rstrip().endswith(':'):  # no day trip: the engine title would be empty
                return False
            return all(t in have for t in (p.get('themes') or []))
        kept = [p for p in gen if supported(p)]
        print('generated plans', len(gen), 'kept (theme supported by the modules)', len(kept))
        hub['plans'] = [p for p in hub['plans'] if not p.get('gen')] + [p for p in kept if not (p['id'] in seen or seen.add(p['id']))]
    photos = dict(prev['photos']) if prev else {}
    pf = WORK + '/photos_okinawa_curated.json'  # hand-reviewed Commons photos {stop name: {f, a, l, p}}
    if os.path.exists(pf):
        photos.update(json.load(open(pf, encoding='utf8')))
    out = {'hub': hub, 'photos': photos, 'dmaps': prev['dmaps'] if prev else {}}
    json.dump(out, open(OUT, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
    print('modules', len(mods), '| pos', len(pos), '| events', len(hub['events']), '| decide', len(hub['decide']), '| starters', len(hub['starters']),
          '| away', len(away), '| plans', len(hub['plans']), '| bytes', os.path.getsize(OUT))


main()
