"""roles.json against sources it was not built from.
  Assembly and Senate: github.com/openstates/people, committee files (python3 pipeline/audit_roles.py <roles.json> <openstates folder> <house xml>)
  House: the Clerk's MemberData.xml
Prints every difference. The two state sources are scraped on different days, so a few are expected in January."""
import glob, json, re, sys, xml.etree.ElementTree as ET, yaml, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from roles_sync import plain
def same(a, b):   # Ed and Edward, Joe and Joseph, González and González-Rojas
    a, b = ([w for w in plain(x.replace('-', ' ')) if w not in ('jr', 'sr', 'ii', 'iii') and len(w) > 1] for x in (a, b)); return a[0][0] == b[0][0] and bool(set(a[1:]) & set(b[1:]))
R = json.load(open(sys.argv[1])); key = lambda s: ' '.join(w for w in plain(s.replace('-', ' ').replace(',', ' ').replace('&', ' and ')) if w not in ('and', 'of', 'the', 'committee', 'on', 'standing'))
for lvl, ch in (('ad', 'lower'), ('sd', 'upper')):
    O = {}
    for f in glob.glob(f'{sys.argv[2]}/data/ny/committees/*.yml'):
        c = yaml.safe_load(open(f))
        if c['chamber'] == ch: O[key(c['name'])] = [(m['name'], m['role']) for m in c.get('members', [])]
    n = ok = 0; miss = []; extra = []; role = []; mine = {}
    for d, x in R[lvl].items():
        for c, r in x['com']:
            k = key(c); mine.setdefault(k, []).append(x['name'])
            if k not in O: miss.append((c, 'committee not in Open States')); continue
            n += 1; hit = [ro for nm, ro in O[k] if same(nm, x['name'])]
            if not hit: extra.append((d, x['name'], c))
            else:
                ok += 1
                if (r == 'Chair') != (hit[0] == 'chair'): role.append((d, x['name'], c, r, hit[0]))
    gone = [(nm, k) for k, L in O.items() if k in mine for nm, ro in L for d, x in R[lvl].items() if same(nm, x['name']) and nm.split()[-1] == x['name'].split()[-1] and x['name'] not in mine[k]]
    print(f'{lvl}: {ok} of {n} seats agree; only here {extra[:12]}; only there {gone[:12]}; role differs {role[:8]}; unmatched {sorted(set(miss))[:8]}')
if len(sys.argv) > 3:
    T = ET.parse(sys.argv[3]).getroot(); names = {c.get('comcode'): c.findtext('committee-fullname') for c in T.iter('committee') if c.get('comcode') and c.findtext('committee-fullname')}; bad = []; n = 0
    for m in T.iter('member'):
        sd = m.findtext('statedistrict') or ''
        if not sd.startswith('NY') or str(int(sd[2:] or 0)) not in R['cd']: continue
        x = R['cd'][str(int(sd[2:]))]; C = {key(re.sub(r'Permanent Select|Select', '', names.get(a.get('comcode'), '?'))) for a in m.iter('committee') if a.get('comcode')}; M = {key(c) for c, r in x['com'] if not c.startswith('Subcommittee')}; n += len(M)
        if C != M: bad.append((x['name'], 'only Clerk', C - M, 'only here', M - C))
    print(f'cd: {n} seats, differences {bad}')
