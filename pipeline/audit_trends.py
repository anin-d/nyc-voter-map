"""Second source for site/data/trends: the 311 API's own tags and the exact 12 month counts in conditions.json.

- community districts: the community_board tag has not changed since 2020, so every year should match. The city leaves some records
  'Unspecified' even when it gives their location (2,328 of 23,392 in Manhattan 1 in 2022); these files place them, the tags don't
- council districts: the council_district tag follows today's lines on recent records, so the last 12 months should match
- every level: the pieces must add up to the city's total, minus requests with no location
Run: python3 pipeline/audit_trends.py"""
import json, os, sys, statistics as st, urllib.parse
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import trends_build as T
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); D = lambda k: json.load(open(f'{R}/site/data/trends/{k}.json')); bad = 0
about = D('about'); y, m = map(int, about['through'].split('-')); end = f'{y + m // 12}-{m % 12 + 1:02d}-01'; start = f'{y - 1 + m // 12}-{m % 12 + 1:02d}-01'
# community districts, all months
rows = T.ask(f"select community_board as b, date_trunc_y(created_date) as y, count(*) as n where created_date >= '2020-01-01' and created_date < '{end}' group by b, y limit 5000")
B = {'MANHATTAN': 1, 'BRONX': 2, 'BROOKLYN': 3, 'QUEENS': 4, 'STATEN ISLAND': 5}; tag = {}
for r in rows:
    p = (r.get('b') or '').split(' ', 1)
    if len(p) == 2 and p[0].isdigit() and p[1] in B and 0 < int(p[0]) < 19: tag[(B[p[1]] * 100 + int(p[0]), int(r['y'][:4]))] = int(r['n'])
g = []
for (cb, yy), n in tag.items():
    f = f'{R}/site/data/trends/cb-{cb}.json'
    if not os.path.exists(f): print('no file for', cb, n); continue
    v = D(f'cb-{cb}')['n']; a = sum(v[(yy - 2020) * 12:(yy - 2019) * 12]); g.append(((a - n) / n * 100, cb, yy, a, n))
g.sort(); print(f'community districts by year: {len(g)} compared, median gap {st.median(abs(x[0]) for x in g):.2f}%, lowest {g[0]}, highest {g[-1]}'); bad += sum(abs(x[0]) > 12 for x in g) + (st.median(abs(x[0]) for x in g) > 1)
# council districts, last 12 months
rows = T.ask(f"select council_district as c, count(*) as n where created_date >= '{start}' and created_date < '{end}' group by c limit 200"); g = []
for r in rows:
    c = r.get('c') or ''
    if c.isdigit() and 0 < int(c) < 52: a = sum(D(f'cc-{int(c)}')['n'][-12:]); n = int(r['n']); g.append(((a - n) / n * 100, int(c), a, n))
g.sort(); print(f'council districts, 12 months: {len(g)} compared, median gap {st.median(abs(x[0]) for x in g):.2f}%, lowest {g[0]}, highest {g[-1]}'); bad += sum(abs(x[0]) > 5 for x in g)
for l, ids in (('cc', range(1, 52)), ('boro', range(1, 6)), ('cb', [int(f[3:-5]) for f in os.listdir(f'{R}/site/data/trends') if f.startswith('cb-')])):
    a = sum(sum(D(f'{l}-{i}')['n']) for i in ids); n = sum(D('nyc-0')['n']); print(f'{l}: {a:,} of {n:,} ({a / n * 100:.2f}%)')
# a separate build of the same 12 months: conditions.json places each record by its tax lot or coordinates
C = json.load(open(f'{R}/site/data/conditions.json')); k = C['fields'].index('311_total'); w = C['sources']['311']; print('conditions.json window', w['start'], 'to', w['end'])
M = json.load(open(f'{R}/site/data/districts.topo.json'))['members']; own = {}
for ed, a in C['ed'].items():
    if ed in M and M[ed][0] is not None: own[M[ed][0]] = own.get(M[ed][0], 0) + a[k]
for l, X in (('cc', own), ('cb', {int(i): a[k] for i, a in C['cb'].items()})):
    g = sorted(((sum(D(f'{l}-{i}')['n'][-12:]) - n) / n * 100, i, n) for i, n in X.items() if n > 100); print(f'{l} against conditions.json: {len(g)} compared, median gap {st.median(abs(x[0]) for x in g):.2f}%, lowest {g[0]}, highest {g[-1]}'); bad += sum(abs(x[0]) > 5 for x in g)
print('outside the limits:', bad); sys.exit(bool(bad))
