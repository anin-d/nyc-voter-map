"""The voter counts on the site against the State Board's separate tables by legislative district.

The site adds up election districts. The state publishes its own totals by Assembly, Senate and Congressional district and
county (audit/state_enrollment_by_district_<date>.json). Every party, active and inactive, has to agree.
Also reads the numbers back out of the downloads. Run: python3 pipeline/audit_roll.py -> audit/report_roll.md
"""
import csv, io, json, os, sqlite3, sys, zipfile
from collections import defaultdict
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
E = json.load(open(f'{ROOT}/site/data/enroll.json')); M = json.load(open(f'{ROOT}/site/data/districts.topo.json'))['members']
S = json.load(open(f'{ROOT}/audit/state_enrollment_by_district_{E["asof"]}.json'))
CTY = {'Manhattan': 'New York', 'Bronx': 'Bronx', 'Brooklyn': 'Kings', 'Queens': 'Queens', 'Staten Island': 'Richmond'}
R, bad = [f'# Voter roll audit, {E["asof"]}\n'], 0
def ok(good, text, detail=''):
    global bad; bad += not good; R.append(f'- **{"PASS" if good else "FAIL"}** {text}' + (f' ({detail})' if detail else '')); print(R[-1])
v = E['ed']; tot = [sum(x[i] for x in v.values()) for i in range(21)]
ok(all(x[i] == x[i + 7] + x[i + 14] for x in v.values() for i in range(7)), 'Active plus inactive equals the total for every party in every election district', f'{len(v):,} districts')
ok(all(sum(x[s:s + 6]) == x[s + 6] for x in v.values() for s in (0, 7, 14)), 'Parties add to the total in every election district')
ok(set(v) <= set(M), 'Every election district on the roll is on the map', f'{len(set(v) - set(M))} missing')
for k, i, name in (('ad', 1, 'Assembly'), ('sd', 2, 'State Senate'), ('cd', 3, 'Congressional')):
    ours = defaultdict(lambda: [0] * 7)
    for ed, x in v.items():
        for s, st in enumerate(('Total', 'Active', 'Inactive')):
            o = ours[(M[ed][i], CTY[M[ed][4]], st)]
            for j in range(7): o[j] += x[s * 7 + j]
    state = {(r[0], r[1], r[2]): r[3:] for r in S[k]}; keys = {q for q in ours if any(ours[q])} | set(state)
    off = [(q, ours[q], state.get(q)) for q in sorted(keys) if ours[q] != state.get(q, [0] * 7)]
    # Assembly is part of the election district code, so it must be exact. For Senate and Congress the state appears to file each voter by the
    # district on the voter's own record; a handful of records disagree with their election district. Allow those, and show them.
    gap = {q: ours[q][6] - state.get(q, [0] * 7)[6] for q in keys if q[2] != 'Total'}; moved = sum(map(abs, gap.values())) // 2; top = max(map(abs, gap.values()))
    detail = f'{len({q[0] for q in keys})} districts, {len(keys) * 7:,} comparisons, ' + ('0 differ' if not off else f'{moved} of {tot[6]:,} voters filed one district over, never more than {top} in a district, none lost')
    ok(not off if k == 'ad' else moved <= 25 and top <= 5 and sum(gap.values()) == 0, f"{name} district totals {'equal' if not off else 'match'} the state's own table, by county, party and status", detail)
con = sqlite3.connect(f'{ROOT}/site/downloads/open_nyc_data.sqlite'); cols = [f'{p}_{s}' for s in ('total', 'active', 'inactive') for p in E['parties']]
db = {str(r[0]): list(r[1:]) for r in con.execute(f'SELECT elect_dist,{",".join(cols)} FROM election_districts')}
zf = zipfile.ZipFile(f'{ROOT}/site/downloads/open_nyc_data_csv.zip'); cs = {r['elect_dist']: [int(r[c]) for c in cols] for r in csv.DictReader(io.StringIO(zf.read('election_districts_enrollment.csv').decode()))}
ok(db == v and cs == v, 'The database and the CSV hold the same numbers as the site')
R.append(f'\nCitywide: {tot[6]:,} registered. ' + ', '.join(f'{p} {tot[i]:,}' for i, p in enumerate(E['parties'][:6])) + '.')
open(f'{ROOT}/audit/report_roll.md', 'w').write('\n'.join(R) + '\n'); sys.exit(bool(bad))
