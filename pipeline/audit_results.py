"""Second look at one published election, sharing no code with results_build.py.

  1  every ED row on the site equals the BOE's ED level file, cell by cell
  2  every contest summed by county and by Assembly district equals the BOE's certified recap, read separately
  3  every state race equals the New York State Board of Elections' own certified canvass, county by county and line by line
  4  each vote sits in the district that held the race, on an ED the site's map has
  5  one person is never listed as two candidates; votes fit inside ballots
Run: python3 pipeline/audit_results.py 2026-general   -> audit/report_2026_general.md, exits 1 on any failure
"""
import csv, glob, json, os, re, sys, itertools
from collections import defaultdict
ROOT = os.environ.get('CITYOPEN_ROOT', os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
EID = sys.argv[1] if len(sys.argv) > 1 else '2026-general'
RAW = {'2026-general': '20261103General Election'}[EID]
E = json.load(open(f'{ROOT}/site/data/results/{EID}.json'))
TOPO = json.load(open(f'{ROOT}/site/data/nyc.topo.json'))
MAP = {str(g['properties']['id']): g['properties'] for g in TOPO['objects']['ed']['geometries']}
CTY = {'New York': 'Manhattan', 'Bronx': 'Bronx', 'Kings': 'Brooklyn', 'Queens': 'Queens', 'Richmond': 'Staten Island'}
COUNT = {'Public Counter', 'Manually Counted Emergency', 'Absentee / Military', 'Affidavit', 'Federal'}
n = lambda s: int(re.sub(r'[^\d-]', '', str(s)) or 0)
R, fails = [f'# {E["label"]}: results audit\n'], 0
def ok(good, text, detail=''):
    global fails; fails += not good
    R.append(f'- **{"PASS" if good else "FAIL"}** {text}' + (f' ({detail})' if detail else '')); print(R[-1])

# raw ED files -> {(office, district key): {ed: {unit: votes}}}
raw = defaultdict(lambda: defaultdict(dict)); county = {}; clash = 0; combined = {}
for f in glob.glob(f'{ROOT}/raw/results/{RAW}/*EDLevel.csv'):
    with open(f, encoding='utf-8-sig', newline='') as fh:
        for r in csv.reader(fh):
            h = dict(zip(r[:11], r[11:])); ed = str(int(h['AD'] + h['ED'].zfill(3)))
            county[ed] = h['County']
            m = re.match(r'COMBINED INTO (\d+)/(\d+)', h['EDAD Status'])
            if m: combined[ed] = int(m[2] + m[1].zfill(3))
            cell = raw[(h['Office/Position Title'], h['District Key'])][ed]; v = n(h['Tally'])
            clash += h['Unit Name'] in cell and cell[h['Unit Name']] != v
            cell[h['Unit Name']] = v
ok(not clash, 'Citywide and county copies of the ED files agree with each other', f'{clash} disagreements')
slug = lambda o, k: re.sub(r'[^a-z0-9]+', '-', f'{o} {k}'.lower()).strip('-')
RAWBY = {slug(*k): v for k, v in raw.items()}
site = {c['id']: c for c in E['contests']}
ok(set(RAWBY) == set(site), 'Every contest the BOE published is on the site, and nothing else', f'{len(site)} contests')
cells = bad = 0
for cid, c in site.items():
    for ed, units in RAWBY[cid].items():
        row = c['rows'].get(ed)
        if row is None:
            bad += sum(units.values()) != 0; continue
        want = [sum(v for u, v in units.items() if u in COUNT)] + [units.get(l, 0) for l in c['lines']]
        cells += len(want); bad += sum(a != b for a, b in zip(row, want)) + (len(row) != len(want))
        bad += bool({u for u in units if u not in COUNT} - set(c['lines']))
    bad += len(set(c['rows']) - set(RAWBY[cid]))
    for cd in c['candidates']: bad += cd['votes'] != sum(RAWBY[cid][e].get(l, 0) for e in RAWBY[cid] for l in cd['lines'])
    bad += c['ballots'] != sum(r[0] for r in c['rows'].values())
ok(not bad, 'Every ED row, candidate total and ballot count equals the BOE ED level files', f'{cells:,} cells, {bad} differ')
ok({k: v for k, v in combined.items()} == E['combined'], 'Combined EDs point to the host the BOE names', f'{len(combined)} EDs')

# certified recaps
cmp_ = diff = 0; signed = set(); seen = set()
for f in glob.glob(f'{ROOT}/raw/results/{RAW}/*Recap.csv'):
    ed0 = f.replace(' Recap.csv', ' EDLevel.csv')
    with open(ed0, encoding='utf-8-sig', newline='') as fh: r0 = next(csv.reader(fh)); h = dict(zip(r0[:11], r0[11:]))
    c = site[slug(h['Office/Position Title'], h['District Key'])]; seen.add(c['id'])
    ours = defaultdict(lambda: defaultdict(int))
    for ed, r in c['rows'].items():
        for scope in (f'Assembly District {int(ed) // 1000}', f'{county[ed]} County'):
            ours[scope]['__b'] += r[0]
            for l, v in zip(c['lines'], r[1:]): ours[scope][l] += v
    rec = defaultdict(lambda: defaultdict(int)); tb = {}
    with open(f, encoding='utf-8-sig', newline='') as fh:
        for r in csv.reader(fh):
            signed.update(re.findall(r'on (\w+, \w+ \d+, \d{4})', ' '.join(r)))
            scope = r[3].strip()
            if not re.match(r'Assembly District \d+$|(New York|Bronx|Kings|Queens|Richmond) County$', scope): continue
            if r[4] in COUNT: tb[scope] = n(r[7]); continue
            rec[scope]['Scattered' if '(Write-In)' in r[4] else r[4]] += n(r[5])
    one = h['County'] if not os.path.basename(f)[2] == '0' else None
    for scope, lines in rec.items():
        if one and scope.startswith('Assembly'):       # a county file holds only its part of a split AD
            ad = int(scope.split()[-1]); o = defaultdict(int)
            for ed, r in c['rows'].items():
                if int(ed) // 1000 == ad and county[ed] == one:
                    o['__b'] += r[0]
                    for l, v in zip(c['lines'], r[1:]): o[l] += v
        else: o = ours[scope]
        for l in set(lines) | {x for x in c['lines'] if o[x]}: cmp_ += 1; diff += o[l] != lines.get(l, 0)
        cmp_ += 1; diff += o['__b'] != tb[scope]
ok(not diff and seen == set(site), 'Every contest equals its certified recap (candidate lines, write-ins and total ballots, by Assembly district or county)', f'{cmp_:,} comparisons, {diff} differ')
ok(len(signed) == 1, 'The recaps are the signed certification', ', '.join(sorted(signed)))

# state canvass
sp = f'{ROOT}/audit/state_certified_{EID.replace("-", "_")}.json'
if os.path.exists(sp):
    S = json.load(open(sp)); races = c3 = d3 = 0; miss = []
    tag = {'DEM': 'Democratic', 'REP': 'Republican', 'CON': 'Conservative', 'WOR': 'Working Families', 'AC': 'Arts & Culture', 'REF': 'Reform'}
    last = lambda s: re.sub(r'[^a-z]', '', re.sub(r'\b(jr|sr|ii|iii)\b', '', s.split('(')[0].split('/')[0].lower()))
    for name, rows in S['sheets'].items():
        t, _, d = name.partition(' '); d = f'{int(d):02d}' if d.isdigit() else ''
        cid = {'Governor': 'governor-lieutenant-governor-nyc', 'Comptroller': 'state-comptroller-nyc', 'Attorney': 'attorney-general-nyc', 'CD': 'representative-in-congress-' + d,
               'SD': 'state-senator-' + d, 'AD': 'member-of-the-assembly-' + d, 'JD': 'justice-of-the-supreme-court-' + d}[t]
        c = site[cid]; races += 1
        by = defaultdict(lambda: defaultdict(int)); perPerson = defaultdict(int)
        for ed, r in c['rows'].items():
            for l, v in zip(c['lines'], r[1:]): by[county[ed]][l] += v
        head = next(r for r in rows if r[0] in ('County', 'Candidate Name (Party)'))
        cells3 = []                                     # (county, printed line, votes)
        if head[0] == 'County':
            for r in rows:
                k = r[0].replace(' County', '').strip()
                if k in CTY: cells3 += [(k, h, n(v)) for h, v in zip(head[1:], r[1:])]
        else:
            cols = [(i, next((k for k in CTY if re.search(rf'\b{k}\b', h)), None)) for i, h in enumerate(head) if 'Vote Results' in h]
            for r in rows[rows.index(head) + 1:]: cells3 += [(k, r[0], n(r[i])) for i, k in cols if k and i < len(r)]
        got = defaultdict(lambda: defaultdict(int))
        for k, line, v in cells3:
            if line in ('Blank', 'Void') or line.startswith('Total'): continue
            if line == 'Scattering': got[k]['Scattered'] += v; continue
            nm, p = last(line), re.search(r'\((\w+)\)\s*$', line)[1]
            hit = [l for l in c['lines'] if l != 'Scattered' and last(l) == nm and (l.endswith(f'({tag[p]})') if p in tag else not l.endswith(tuple(f'({x})' for x in tag.values())))]
            if len(hit) != 1: miss.append((name, line, hit)); continue
            got[k][hit[0]] += v
        for k in got:
            for l in c['lines']: c3 += 1; bad3 = by[k][l] != got[k][l]; d3 += bad3; bad3 and print('   state differs', name, k, l, by[k][l], got[k][l])
        if head[0] != 'County': d3 += {k for k in by if sum(by[k].values())} != {k for k in got if sum(got[k].values())}
    ok(not d3 and not miss, "Every state and federal race equals the NYS Board of Elections' certified canvass, by county and party line", f'{races} races, {c3:,} comparisons, {d3} differ, {len(miss)} unmatched {miss[:3]}')

# geography
IX = dict(cc=0, ad=1, sd=2, cd=3, boro=4); out = off = 0
for c in site.values():
    k, d = c['scope']
    for ed, r in c['rows'].items():
        if not sum(r): continue
        off += ed not in MAP; m = E['eds'].get(ed)
        out += (k in IX and (not m or m[IX[k]] != d)) or bool(m and m[4] != CTY[county[ed]]) or bool(m and ed in MAP and [MAP[ed][x] for x in IX] != m)
ok(not off, "Every ED with votes is on the site's map", f'{off} missing'); ok(not out, 'Every vote is in the district and borough the BOE assigned it to', f'{out} outside')
key = lambda s: re.sub(r'[^a-z]', '', s.lower())
dup = [(c['id'], a['name'], b['name']) for c in site.values() for a, b in itertools.combinations(c['candidates'], 2) if key(a['name']) == key(b['name'])]
ok(not dup, 'No candidate is listed twice under two spellings', str(dup) if dup else '')
over = sum(sum(r[1:]) > r[0] * c['vote_for'] for c in site.values() for r in c['rows'].values())
ok(not over, 'No ED has more votes than its ballots allow', f'{over} EDs')
open(f'{ROOT}/audit/report_{EID.replace("-", "_")}.md', 'w').write('\n'.join(R) + '\n')
sys.exit(bool(fails))
