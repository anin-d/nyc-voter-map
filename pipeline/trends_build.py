"""311 requests by month for every district, from January 2020, counted inside today's lines.

Why shapes and not the city's own tags: the council_district tag on a 311 record follows the lines in force when it was
filed. On a sample day in March 2020 only 85% of tags match the 2023 council lines, so a trend built on tags would mix
two maps. Community districts have not changed, and their tags are used in audit_trends.py as the second source.

For each place the API is asked for requests inside its outline, by month and complaint type. Long shorelines make long
addresses, so big outlines are cut into pieces and the pieces are added up. Boroughs and the city use plain counts.

Output: site/data/trends/<level>-<id>.json
  {m0:'2020-01', n:[months], cat:{noise:[...],...}, types:[[name, last 12 months, 12 before, [monthly]]]}
Run: python3 pipeline/trends_build.py [level ...]
"""
import sys, os, json, time, gzip, urllib.parse, urllib.request, urllib.error, datetime as dt
from concurrent.futures import ThreadPoolExecutor
from shapely.geometry import shape, box, MultiPolygon
from shapely import wkt, set_precision

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE); SITE = f'{ROOT}/site/data/trends'; OUT = SITE + '.new'
URL = 'https://data.cityofnewyork.us/resource/erm2-nwe9.json?'
TOKEN = os.environ.get('SOCRATA_APP_TOKEN', '')
KEEP = 12          # complaint types that carry their own monthly line
MIN = 50           # a type needs this many requests in both years to be listed
CATS = {'noise': lambda t: t.lower().startswith('noise'),
        'heat': lambda t: t.upper() == 'HEAT/HOT WATER',
        'parking': lambda t: t in ('Illegal Parking', 'Blocked Driveway', 'Abandoned Vehicle', 'Derelict Vehicles'),
        'trash': lambda t: t in ('Dirty Condition', 'Illegal Dumping', 'Missed Collection', 'Residential Disposal Complaint', 'Litter Basket Request', 'Litter Basket Complaint', 'Dead Animal', 'Graffiti'),
        'rodent': lambda t: t == 'Rodent',
        'street': lambda t: t in ('Street Condition', 'Sidewalk Condition', 'Street Light Condition', 'Traffic Signal Condition', 'Curb Condition', 'Highway Condition') or t.startswith('Street Sign'),
        'homeless': lambda t: t in ('Homeless Person Assistance', 'Encampment')}


def ask(q, tries=8):
    for k in range(tries):
        try:
            r = urllib.request.Request(URL + urllib.parse.urlencode({'$query': q}), headers={'X-App-Token': TOKEN} if TOKEN else {})
            return json.load(urllib.request.urlopen(r, timeout=300))
        except urllib.error.HTTPError as e:
            if e.code in (400, 414): raise SystemExit(f'{e.code} {e.read()[:300]}')
        except Exception:
            pass
        time.sleep(4 * (k + 1))
    raise SystemExit('the 311 API did not answer')


def pieces(g, cap=240):
    """cut a shape until every piece fits in one address"""
    g = g if g.geom_type in ('Polygon', 'MultiPolygon') else MultiPolygon([p for p in getattr(g, 'geoms', []) if p.geom_type == 'Polygon'])
    if g.is_empty: return []
    ps = list(g.geoms) if g.geom_type == 'MultiPolygon' else [g]
    if sum(len(p.exterior.coords) + sum(len(r.coords) for r in p.interiors) for p in ps) <= cap:
        return [wkt.dumps(MultiPolygon(ps), rounding_precision=6, trim=True).replace('MULTIPOLYGON ', 'MULTIPOLYGON').replace(', ', ',')]
    x0, y0, x1, y1 = g.bounds
    # cut lines sit off the 6 decimal grid of the records, so no record can fall on one and be counted twice
    a, b = ((box(x0 - 1, y0 - 1, (x0 + x1) / 2 + 3e-7, y1 + 1), box((x0 + x1) / 2 + 3e-7, y0 - 1, x1 + 1, y1 + 1)) if x1 - x0 > y1 - y0
            else (box(x0 - 1, y0 - 1, x1 + 1, (y0 + y1) / 2 + 3e-7), box(x0 - 1, (y0 + y1) / 2 + 3e-7, x1 + 1, y1 + 1)))
    return pieces(g.intersection(a), cap) + pieces(g.intersection(b), cap)


def load_shapes():
    S = {}
    for lvl, f, k in (('cc', 'Council', 'CounDist'), ('ad', 'Assembly', 'AssemDist'), ('sd', 'Senate', 'StSenDist'), ('cd', 'Congress', 'CongDist')):
        p = f'{HERE}/ref/lines_{lvl}.geojson.gz'
        S[lvl] = {int(x['properties'][k]): shape(x['geometry']) for x in json.load(gzip.open(p))['features']}
    p = f'{HERE}/ref/community_districts.geojson.gz'
    S['cb'] = {int(x['properties']['cb']): shape(x['geometry']) for x in json.load(gzip.open(p))['features']}
    return {l: {i: g.simplify(4e-6).buffer(0) for i, g in d.items()} for l, d in S.items()}


def build(lvl, i, rows, last):
    M = (last.year - 2020) * 12 + last.month                       # months, January 2020 through the last full one
    ix = lambda m: (int(m[:4]) - 2020) * 12 + int(m[5:7]) - 1
    T = {}
    for r in rows:
        k = ix(r['m']); t = (r.get('t') or 'Other').strip()
        if 0 <= k < M: T.setdefault(t, [0] * M)[k] += int(r['n'])
    # the same type is sometimes written in two letter cases
    J = {}
    for t, v in T.items():
        q = J.setdefault(t.lower(), [t, [0] * M, 0]); s = sum(v)
        q[1] = [a + b for a, b in zip(q[1], v)]
        if s > q[2]: q[0], q[2] = t, s
    n = [sum(c) for c in zip(*(q[1] for q in J.values()))] if J else [0] * M
    cat = {c: [sum(x) for x in zip(*(v for t, v in T.items() if f(t)))] or [0] * M for c, f in CATS.items()}
    ty = [[q[0], sum(q[1][-12:]), sum(q[1][-24:-12]), q[1]] for q in J.values()]
    ty = sorted((x for x in ty if x[1] >= MIN or x[2] >= MIN), key=lambda x: -max(x[1], x[2]))
    big = sorted((x for x in ty if min(x[1], x[2]) >= MIN), key=lambda x: -abs(x[1] - x[2]))[:KEEP]
    keep = {x[0] for x in big} | {x[0] for x in ty[:6]}
    out = {'m0': '2020-01', 'n': n, 'cat': cat, 'types': [x if x[0] in keep else x[:3] for x in ty[:40]]}
    os.makedirs(OUT, exist_ok=True); json.dump(out, open(f'{OUT}/{lvl}-{i}.json', 'w'), separators=(',', ':'))
    return sum(n)


def main():
    want = sys.argv[1:] or ['cc', 'ad', 'sd', 'cd', 'cb', 'boro', 'nyc']
    newest = dt.date.fromisoformat(ask('select max(created_date) as m')[0]['m'][:10])
    last = newest.replace(day=1) - dt.timedelta(days=1)              # the last month that is over
    span = f"created_date >= '2020-01-01T00:00:00' and created_date < '{newest.replace(day=1)}T00:00:00'"
    sel = 'select date_trunc_ym(created_date) as m, complaint_type as t, count(*) as n where '
    print('through', last, flush=True)
    S = load_shapes(); tot = {}
    def one(job):
        lvl, i = job; t = time.time()
        if lvl == 'nyc': rows = ask(f'{sel}{span} group by m, t limit 100000'); k = 1
        elif lvl == 'boro': rows = ask(f"{sel}{span} and borough='{['MANHATTAN', 'BRONX', 'BROOKLYN', 'QUEENS', 'STATEN ISLAND'][i - 1]}' group by m, t limit 100000"); k = 1
        else:
            rows, w = [], pieces(S[lvl][i]); k = len(w)
            for p in w: rows += ask(f"{sel}within_polygon(location, '{p}') and {span} group by m, t limit 100000")
        n = build(lvl, i, rows, last); print(lvl, i, k, 'pieces', n, f'{time.time() - t:.0f}s', flush=True); return lvl, n
    jobs = [(l, i) for l in want for i in ((1, 2, 3, 4, 5) if l == 'boro' else (0,) if l == 'nyc' else sorted(S[l]))]
    with ThreadPoolExecutor(6) as ex:
        for l, n in ex.map(one, jobs): tot[l] = tot.get(l, 0) + n
    if 'nyc' in tot:
        for l, n in tot.items():
            print(l, n, f'{n / tot["nyc"] * 100:.2f}% of the city total')
            if n < tot['nyc'] * .93 or n > tot['nyc'] * 1.001: raise SystemExit(f'{l} adds up to {n}, city {tot["nyc"]}')
    json.dump({'through': f'{last:%Y-%m}', 'newest': str(newest)}, open(f'{OUT}/about.json', 'w'))
    # nothing on the site changes until every place is counted and the totals hold
    os.makedirs(SITE, exist_ok=True)
    for f in os.listdir(OUT): os.replace(f'{OUT}/{f}', f'{SITE}/{f}')
    os.rmdir(OUT)


if __name__ == '__main__':
    main()
