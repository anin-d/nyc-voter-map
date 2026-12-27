"""history.json checked a second way: districts added up here from the results files, Assembly districts read from the ED
number itself (23039 is AD 23), and November 2026 read straight from the Board's own spreadsheets. Exits 1 on any difference."""
import csv, glob, json, os, re, sys
from collections import defaultdict
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); J = lambda p: json.load(open(f'{R}/site/data/{p}')); H = J('history.json'); bad = n = 0
def same(a, b, what):
    global bad, n; n += 1
    if a != b: bad += 1; print('DIFFERS', what, a, b)
for i, race in enumerate(H['races']):
    E = J(f"results/{race['e']}.json"); C = next(c for c in E['contests'] if c['id'] == race['c']); names = [c[0] for c in race['cands']]; by = {c['name']: c for c in C['candidates']}; col = {l: j + 1 for j, l in enumerate(C['lines'])}
    S = defaultdict(lambda: [0] * (2 + len(names)))
    for ed, row in C['rows'].items():
        for k in [('ad', str(int(ed) // 1000))] + [(l, str(E['eds'][ed][j])) for l, j in (('cc', 0), ('sd', 2), ('cd', 3), ('boro', 4)) if ed in E['eds'] and E['eds'][ed][j] is not None]:
            s = S[k]; s[0] += row[0]; s[1] += sum(row[1:])
            for q, nm in enumerate(names): s[2 + q] += sum(row[col[l]] for l in by[nm]['lines'])
    for lvl, D in H['rows'].items():
        for d, rows in D.items():
            r = rows[i] if i < len(rows) else None
            if r: same([r[0], r[1]] + r[3:], S[(lvl, d)], (race['when'], lvl, d))
    for nm in names: same(sum(D[i][3 + names.index(nm)] for D in H['rows']['boro'].values()), by[nm]['votes'], (race['when'], nm, 'citywide total'))
# November 2026 from the Board's spreadsheets, when they are on this machine
v = defaultdict(lambda: defaultdict(int)); seen = {}   # the citywide file repeats the county files, so keep each row once
for f in glob.glob(f'{R}/raw/results/20261103General Election/*Governor*EDLevel.csv'):
    for r in csv.reader(open(f, encoding='utf-8-sig', newline='')):
        r = [x.strip() for x in r]; a = r.index('AD') if 'AD' in r else None
        row = r[11:] if a is not None else r   # the file repeats its headings on every line
        try: ad, unit, val = int(row[0]), row[-2], int(row[-1].replace(',', ''))
        except (ValueError, IndexError): continue
        k = (ad, row[1], unit)
        if k in seen: same(val, seen[k], ('two files disagree', k)) if val != seen[k] else None; continue
        seen[k] = val
        for q, w in enumerate(('Hochul', 'Blakeman')):
            if w in unit: v[ad][q] += val
for ad, q in sorted(v.items()): same([q[0], q[1]], H['rows']['ad'][str(ad)][3][3:5], ('raw spreadsheets', 'AD', ad))
print(f'{n:,} sets of figures compared, {len(v)} Assembly districts from raw files, {bad} differ'); sys.exit(bool(bad))
