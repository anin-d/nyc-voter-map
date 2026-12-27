"""Add the certified November 3, 2026 winners to site/data/reps.json, after reps_build.py.

Winners come from the NYS Board of Elections' certified canvass (audit/state_certified_2026_general.json), because four seats
reach outside the city and the NYC vote alone does not decide them. Each is checked against the NYC BOE results on the site.
A seat whose winner is someone else gets next_term.new, and the site switches to that person on the day the term starts.
Rosters rechecked December 27, 2026: nyassembly.gov, nysenate.gov, clerk.house.gov, council.nyc.gov, OpenStates.
"""
import csv, json, os, re, sys
ROOT = os.environ.get('CITYOPEN_ROOT', os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, f'{ROOT}/pipeline')
from reps_build import norm, winners
P = f'{ROOT}/site/data/reps.json'
R = json.load(open(P)); S = json.load(open(f'{ROOT}/audit/state_certified_2026_general.json'))['sheets']
E = {c['id']: c for c in json.load(open(f'{ROOT}/site/data/results/2026-general.json'))['contests']}
START = {'ad': '2027-01-01', 'sd': '2027-01-01', 'cd': '2027-01-03'}
OFFICE = {'ad': 'member-of-the-assembly', 'sd': 'state-senator', 'cd': 'representative-in-congress'}
SAME_PERSON = {('ad', '42')}                 # Rodneyse Bichotte on the ballot, Rodneyse Bichotte Hermelyn on the roster
PARTY = {'DEM': 'Democrat', 'REP': 'Republican'}

# the vacancy in Senate 12 is filled: nysenate.gov lists Aber Kawas (roster and contact page read December 27, 2026)
R['sd']['12'] = {'name': 'Aber Kawas', 'party': 'Democrat', 'party_lines': 'D', 'url': 'https://www.nysenate.gov/senators/aber-kawas',
                 'office': '37-18 Northern Blvd, Suite 525, Long Island City, NY 11101', 'phone': '718-728-0960', 'email': 'kawas@nysenate.gov',
                 'filled_vacancy': True, 'last_election': R['sd']['12']['last_election']}
# Assembly winners of November 2024, so seats that changed hands since then are flagged like the others
for d, w in winners('2024-general', r'Member of the Assembly').items():
    r = R['ad'][str(d)]; r['last_election'] = {'winner': w[0], 'votes': w[1], 'runner_up_votes': w[2]}
    if norm(w[0])[-1] != norm(r['name'])[-1] and ('ad', str(d)) not in SAME_PERSON: r['took_office_after_last_general'] = True

new = []
for lvl in ('ad', 'sd', 'cd'):
    for d, r in R[lvl].items():
        rows = S[f'{lvl.upper()} {d}']; i = next(i for i, x in enumerate(rows) if x[0] == 'Candidate Name (Party)')
        col = rows[i].index('Total Votes by Candidate')
        c = sorted(((int(x[col]), x[0]) for x in rows[i + 1:] if len(x) > col and x[col].isdigit() and not re.match('Blank|Void|Scatter|Total', x[0])), reverse=True)
        name, tag = re.match(r'(.*?)\s*\((\w+)\)$', c[0][1]).groups()
        ours = E[f'{OFFICE[lvl]}-{int(d):02d}']['candidates'][0]['name']
        assert norm(ours) == norm(name), (lvl, d, name, ours)
        same = (lvl, d) in SAME_PERSON or norm(name)[-1] == norm(r['name'])[-1] and norm(name.replace('-', ' '))[0][0] in {x[0] for x in norm(r['name'])}
        r['next_term'] = {'starts': START[lvl], 'party': PARTY[tag], 'winner': ours if not same else r['name'], 'new': not same}
        r['next_election'] = '2028-11-07'
        if not same: new.append((lvl, int(d), r['name'], ours))
# 2027 leadership and committee chairs, from the Speaker's release of December 14, 2026 (nyassembly.gov/Press/?sec=story&story=120164)
SHORT = {'al': 'alfred', 'manny': 'manuel', 'joyce': 'joyce', 'jen': 'jennifer', 'brian': 'brian-christopher', 'brian-christopher': 'brian-christopher', 'sam': 'samuel'}
first = lambda n: (lambda f: SHORT.get(f, f))(re.sub(r'^[A-Z]\.\s*', '', n).split()[0].lower())
in2027 = {d: r['next_term']['winner'] for d, r in R['ad'].items()}
named, elsewhere = {}, []
for x in csv.DictReader(open(f'{ROOT}/pipeline/ref/assembly_2027_roles.csv')):
    hit = [d for d, n in in2027.items() if norm(n)[-1] == norm(x['name'])[-1] and first(n) == first(x['name'])] or \
          [d for d, n in in2027.items() if norm(n) == norm(x['name'])]
    assert len(hit) < 2, (x, hit)
    role = x['role'].rstrip('*')
    if x['section'].startswith('Standing'): role = f"Chair, Committee on {role.split(', ', 1)[1]}" + (' (to be established)' if x['role'].endswith('*') else '')
    if x['section'].startswith('Task'): role += ' (task force or legislative commission)'
    if hit: named.setdefault(hit[0], []).append(role)
    else: elsewhere.append(x['name'])
for d, r in R['ad'].items():
    r.pop('role_2027', None)
    if d in named: r['role_2027'] = '; '.join(named[d])
print(len(named), 'NYC members hold a 2027 role; from outside the city:', ', '.join(elsewhere))
near = [(n, m) for n in elsewhere for m in in2027.values() if norm(n)[-1] == norm(m)[-1]]
print('same last name, different person:', near)
c3 = E['member-of-the-city-council-03']['candidates'][0]['name']; assert c3 == R['cc']['3']['name']
R['cc']['3']['won_rest_of_term'] = '2026-11-03'
R['as_of'] = '2026-12-27'
json.dump(R, open(P, 'w'), separators=(',', ':'), ensure_ascii=False)
for x in new: print(*x)
print(len(new), 'seats change hands in January')
