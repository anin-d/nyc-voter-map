"""Neighborhood names people can search for, the area each one covers, and the districts that cover it.

Names: City Planning's Neighborhood Names (already in site/data/hoods.json) plus every name inside an official neighborhood area
(2020 Neighborhood Tabulation Areas, NYC Open Data hm78-6dwm). Areas are made of whole census tracts. A name that City Planning
groups with others gets the whole area, and the site says so. Shares are 2020 Census residents, block by block.
Out: site/data/neighborhoods.json {areas:[{b,nta,pop,cc,ad,sd,cd}], names:[[name, area, exact, lat, lng]], alias:{}}
     site/data/neighborhoods.topo.json is drawn by pipeline/neighborhoods_topo.js
"""
import json, os, re, subprocess
from collections import defaultdict
import geopandas as gpd
from shapely.geometry import Point
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); D = f'{ROOT}/site/data/'
X = json.load(open(f'{ROOT}/raw/nta/tract_nta.json')); H = json.load(open(D + 'hoods.json')); M = json.load(open(D + 'districts.topo.json'))['members']
tr = {x['geoid']: x for x in X}; pts = json.load(open(f'{ROOT}/tests/block_points.json'))
blocks = defaultdict(list)
for x, y, ed, t, p in pts:
    if t in tr and ed is not None: blocks[tr[t]['ntacode']].append((str(ed), p))
nta = {x['ntacode']: (x['ntaname'], x['boroname'], x['ntatype']) for x in X}
# Astoria (North)-Ditmars-Steinway -> Astoria, Ditmars, Steinway. Names that hold a hyphen of their own are kept whole.
KEEP = ['Bedford-Stuyvesant', 'Co-op City', 'Throgs Neck']
def parts(n):
    n = re.sub(r'\s*\([^)]*\)', '', n)
    for k in KEEP: n = n.replace(k, k.replace('-', '~'))
    return [p.replace('~', '-').strip() for p in n.split('-')]
norm = lambda s: re.sub(r'[^a-z0-9]+', ' ', s.lower().replace("'", '').replace('’', '')).strip()
by = defaultdict(set)
for c, (n, b, t) in nta.items():
    if t == '0':
        for p in parts(n): by[(norm(p), b)].add(c)
feat = json.loads(subprocess.check_output(['node', '-e', f"const t=require('{ROOT}/node_modules/topojson-client'),d=require('{D}tracts.topo.json');const o=Object.keys(d.objects)[0];console.log(JSON.stringify(t.feature(d,d.objects[o])))"], text=True))
G = gpd.GeoDataFrame.from_features(feat['features']); G['geometry'] = G.buffer(0); ix = G.sindex
def tract_at(lng, lat):
    p = Point(lng, lat); hit = [i for i in ix.query(p) if G.geometry[i].contains(p)]
    if hit: return G.GEOID[hit[0]]
    near.append((round(lng, 4), round(lat, 4)))
    return G.GEOID[G.distance(p).idxmin()]
areas, aix, names, log, near = [], {}, {}, [], []
PLACE = {'Fulton Ferry': 'BK0202'}  # the city's point for it falls in the East River, closer to Manhattan
def area(codes):
    k = tuple(sorted(codes))
    if k in aix: return aix[k]
    tot, by_l = 0, {l: defaultdict(int) for l in ('cc', 'ad', 'sd', 'cd')}
    for c in k:
        for ed, p in blocks[c]:
            tot += p
            for i, l in enumerate(('cc', 'ad', 'sd', 'cd')): by_l[l][M[ed][i]] += p
    if not tot: return None
    rec = {'b': nta[k[0]][1], 'nta': [nta[c][0] for c in k], 'codes': list(k), 'pop': tot}
    # a sliver under half a percent of residents is a line drawn down a street, not a district that serves the neighborhood
    for l, d in by_l.items(): rec[l] = [[i, round(p / tot * 100, 1)] for i, p in sorted(d.items(), key=lambda q: -q[1]) if p / tot >= .005]
    areas.append(rec); aix[k] = len(areas) - 1; return aix[k]
for n, lat, lng in H:
    n = re.sub(r'\s+', ' ', n); t = tract_at(lng, lat); code = PLACE.get(n) or tr[t]['ntacode']; b = nta[code][1]
    n = {'High Bridge': 'Highbridge', 'Soho': 'SoHo', 'Noho': 'NoHo', 'Tribeca': 'TriBeCa', 'Dumbo': 'DUMBO', 'Downtown': 'Downtown Brooklyn', 'Clinton': "Hell's Kitchen", 'Central Harlem': 'Harlem', 'Lefrak City': 'LeFrak City', 'Bedford Stuyvesant': 'Bedford-Stuyvesant'}.get(n, n)
    codes = by.get((norm(n), b))
    if codes: names[(n, b)] = [area(codes), 1, lat, lng]
    elif nta[code][2] == '0': names[(n, b)] = [area({code}), 0, lat, lng]
    else: log.append((n, b, nta[code]))
have = {(norm(n), b) for n, b in names}
for c, (n, b, t) in nta.items():
    if t != '0': continue
    for p in parts(n):
        if (norm(p), b) not in have: have.add((norm(p), b)); names[(p, b)] = [area(by[(norm(p), b)]), 1, None, None]
# common short forms and spellings, each pointing at a name above
ALIAS = {'bed stuy': 'Bedford-Stuyvesant', 'lic': 'Long Island City', 'uws': 'Upper West Side', 'ues': 'Upper East Side', 'les': 'Lower East Side', 'fidi': 'Financial District', 'clinton': "Hell's Kitchen", 'central harlem': 'Harlem', 'spanish harlem': 'East Harlem', 'el barrio': 'East Harlem', 'boro park': 'Borough Park', 'saint albans': 'St. Albans', 'saint george': 'St. George', 'stuy town': 'Stuyvesant Town', 'plg': 'Prospect Lefferts Gardens', 'high bridge': 'Highbridge', 'coop city': 'Co-op City', 'throggs neck': 'Throgs Neck', 'far rock': 'Far Rockaway', 'kew garden hills': 'Kew Gardens Hills'}
known = {norm(n) for n, _ in names}
miss = [v for v in ALIAS.values() if norm(v) not in known]
out = {'source': 'NYC Department of City Planning neighborhood names and 2020 Neighborhood Tabulation Areas; 2020 Census blocks', 'areas': areas, 'names': sorted([n, *v[:2]] for (n, b), v in names.items()), 'alias': ALIAS}
json.dump(out, open(D + 'neighborhoods.json', 'w'), separators=(',', ':'), ensure_ascii=False)
used = {c for a in areas for c in a['codes']}; res = {c for c, v in nta.items() if v[2] == '0'}
print(len(out['names']), 'names', len(areas), 'areas; residential areas not reached:', [nta[c] for c in res - used], '; alias misses', miss)
print('points off land:', [h[0] for h in H if (round(h[2], 4), round(h[1], 4)) in near]); print('grouped with others:', [(n, areas[a]['nta']) for n, a, e in out['names'] if not e])
