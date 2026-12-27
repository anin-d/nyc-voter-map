"""Community districts: outlines, and how each election district and census tract is shared among them -> site/data/boards.json

Outlines: City Planning community districts (71, of which 59 have boards; the rest are parks and airports with almost no residents).
95% of election districts sit inside one community district. The others are shared by where their 2020 Census residents live, block by
block, so voter and home counts for a community district are close estimates and are labelled that way.
Out: {topo:<TopoJSON>, labels:{id:[lat,lng]}, ed:{ed:[[id,share],...]}, xw:{id:[[tract index, share],...]}, split:{id:share of residents in shared EDs}}
"""
import json, os, subprocess
from collections import defaultdict
import geopandas as gpd
from shapely.geometry import Point
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); D = f'{ROOT}/site/data/'
d = gpd.read_file(f'{ROOT}/raw/cb/community_districts.geojson').to_crs(4326); d['cb'] = d.BoroCD.astype(int); d['geometry'] = d.make_valid()
P = json.load(open(f'{ROOT}/tests/block_points.json')); M = json.load(open(D + 'districts.topo.json'))['members']; tracts = json.load(open(D + 'census.json'))['tracts']; ti = {t: i for i, t in enumerate(tracts)}
g = gpd.GeoDataFrame({'ed': [p[2] for p in P], 't': [p[3] for p in P], 'p': [p[4] for p in P]}, geometry=[Point(p[0], p[1]) for p in P], crs=4326)
j = gpd.sjoin(g, d[['cb', 'geometry']], how='left'); g['cb'] = j[~j.index.duplicated()].cb
real = d[d.cb % 100 <= 18]; near = real.to_crs(2263)
def home(cb, pt):   # a block in a park, an airport or on the shoreline goes to the nearest community district
    if cb == cb and int(cb) % 100 <= 18: return int(cb)
    q = gpd.GeoSeries([pt], crs=4326).to_crs(2263).iloc[0]; return int(near.cb.iloc[near.distance(q).values.argmin()])
g['cb'] = [home(c, p) for c, p in zip(g.cb, g.geometry)]
ed, xw, tot = defaultdict(lambda: defaultdict(int)), defaultdict(lambda: defaultdict(int)), defaultdict(int)
for e, t, p, c in zip(g.ed, g.t, g.p, g.cb):
    if e is not None and e == e: ed[str(int(e))][c] += p
    if isinstance(t, str): xw[c][t] += p; tot[t] += p
share = {}
for e, s in ed.items():
    n = sum(s.values()); keep = {c: p for c, p in s.items() if n and p / n >= .005} or s; k = sum(keep.values()) or 1
    share[e] = [[c, round(p / k, 4) if len(keep) > 1 else 1] for c, p in sorted(keep.items(), key=lambda x: -x[1])]
    if len(share[e]) > 1: share[e][0][1] = round(1 - sum(x[1] for x in share[e][1:]), 4)
# election districts with voters but no counted residents: by their center
feat = json.loads(subprocess.check_output(['node', '-e', f"const t=require('{ROOT}/node_modules/topojson-client'),d=require('{D}nyc.topo.json');console.log(JSON.stringify(t.feature(d,d.objects.ed)))"], text=True, stderr=subprocess.DEVNULL)) if len(share) < len(M) else {'features': []}
from shapely.geometry import shape
for f in feat['features']:
    e = str(f['properties']['id'])
    if e in M and e not in share: share[e] = [[home(float('nan'), shape(f['geometry']).buffer(0).representative_point()), 1]]
split = {c: round(sum(p for e, s in ed.items() if len(share[e]) > 1 for cc, p in s.items() if cc == c) / sum(xw[c].values()), 3) for c in xw}
real[['cb', 'geometry']].rename(columns={'cb': 'id'}).to_file('/tmp/cb.geojson', driver='GeoJSON')
subprocess.run(['node', f'{ROOT}/pipeline/boards_topo.js', '/tmp/cb.geojson', '/tmp/cb.topo.json'], check=True)
lab = {int(c): [round(p.y, 5), round(p.x, 5)] for c, p in zip(real.cb, real.to_crs(2263).representative_point().to_crs(4326))}
json.dump({'source': 'NYC Department of City Planning, Community Districts; 2020 Census blocks', 'topo': json.load(open('/tmp/cb.topo.json')), 'labels': lab, 'ed': share,
           'xw': {c: [[ti[t], round(p / tot[t], 4)] for t, p in sorted(s.items()) if t in ti and tot[t] and p / tot[t] >= .001] for c, s in xw.items()}, 'split': split}, open(D + 'boards.json', 'w'), separators=(',', ':'))
print(len(real), 'districts,', len(share), 'of', len(M), 'EDs,', sum(len(s) > 1 for s in share.values()), 'shared'); print('most shared', sorted(split.items(), key=lambda x: -x[1])[:6])

# which community districts cover each neighborhood, from the same blocks. Run after neighborhoods_build.py
nta = {x['geoid']: x['ntacode'] for x in json.load(open(f'{ROOT}/raw/nta/tract_nta.json'))}; by = defaultdict(lambda: defaultdict(int))
for t, p, c, e in zip(g.t, g.p, g.cb, g.ed):
    if t in nta and e is not None and e == e: by[nta[t]][c] += p
N = json.load(open(D + 'neighborhoods.json'))
for a in N['areas']:
    s = defaultdict(int)
    for k in a['codes']:
        for c, p in by[k].items(): s[c] += p
    assert sum(s.values()) == a['pop'], (a['nta'], sum(s.values()), a['pop'])
    a['cb'] = [[c, round(p / a['pop'] * 100, 1)] for c, p in sorted(s.items(), key=lambda x: -x[1]) if p / a['pop'] >= .005]
json.dump(N, open(D + 'neighborhoods.json', 'w'), separators=(',', ':'), ensure_ascii=False); print('neighborhoods with one community district:', sum(len(a['cb']) == 1 for a in N['areas']), 'of', len(N['areas']))
