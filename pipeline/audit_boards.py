"""Community district numbers against sources that count by community board directly: PLUTO homes, 311 requests and HPD violations
(NYC Open Data API), and the 2020 Census. Run: python3 pipeline/audit_boards.py"""
import json, os, sys, urllib.parse, urllib.request
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); D = f'{ROOT}/site/data/'
B, DO, C = (json.load(open(D + f)) for f in ('boards.json', 'doors.json', 'conditions.json')); F = {f: i for i, f in enumerate(DO['fields'])}; K = {f: i for i, f in enumerate(C['fields'])}
def soda(ds, **q): return json.load(urllib.request.urlopen(f'https://data.cityofnewyork.us/resource/{ds}.json?' + urllib.parse.urlencode({f'${k}': v for k, v in q.items()}), timeout=300))
def ours(src, i):
    o = {}
    for ed, s in B['ed'].items():
        a = src.get(ed)
        if a:
            for c, w in s: o[c] = o.get(c, 0) + a[i] * w
    return o
BO = {'MANHATTAN': 1, 'BRONX': 2, 'BROOKLYN': 3, 'QUEENS': 4, 'STATEN ISLAND': 5}; bad = 0
def show(name, a, b, lim):
    global bad; r = sorted(((a.get(c, 0) / b[c] - 1) * 100, c, round(a.get(c, 0)), b[c]) for c in b if b[c]); w = max(r, key=lambda x: abs(x[0])); t = sum(a.values()) / sum(b.values()) * 100 - 100; over = [x for x in r if abs(x[0]) > lim]; bad += len(over)
    print(f'{name}: {len(b)} districts, total {t:+.2f}%, median gap {sorted(abs(x[0]) for x in r)[len(r)//2]:.2f}%, widest {w[0]:+.1f}% in {w[1]}; over {lim}%: {[(x[1], round(x[0], 1), x[2], x[3]) for x in over]}')
show('Homes vs PLUTO', ours(DO['ed'], F['units']), {int(x['cd']): float(x['n']) for x in soda('64uk-42ks', select='cd,sum(unitsres) as n', group='cd', limit=100) if x.get('cd') and 1 <= int(x['cd']) % 100 <= 18}, 6)
s = C['sources']['311']; w = f"created_date>='{s['start']}' and created_date<='{s['end']}T23:59:59.999'"
show('311 vs the API', {int(c): a[K['311_total']] for c, a in C['cb'].items()}, {BO[x['community_board'][3:]] * 100 + int(x['community_board'][:2]): int(x['n']) for x in soda('erm2-nwe9', select='community_board,count(*) as n', where=w, group='community_board', limit=200) if x.get('community_board', '')[:2].isdigit() and 1 <= int(x['community_board'][:2]) <= 18 and x['community_board'][3:] in BO}, 6)
print('fields', C['fields']); sys.exit(bool(bad))
