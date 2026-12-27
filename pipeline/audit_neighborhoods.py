"""Neighborhood shares against the city's own full-detail polygons (neighborhood areas and district lines), not the site's lines.
Needs raw/nta/nta2020.geojson and raw/nta/NYC_*_Districts.geojson, all from City Planning's ArcGIS service. Run: python3 pipeline/audit_neighborhoods.py"""
import json, os, re, sys
import geopandas as gpd
from shapely.geometry import Point
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
n = gpd.read_file('raw/nta/nta2020.geojson'); P = json.load(open('tests/block_points.json'))
g = gpd.GeoDataFrame({'p': [x[4] for x in P]}, geometry=[Point(x[0], x[1]) for x in P], crs=4326)
def tag(d, c): j = gpd.sjoin(g[['geometry']], d[[c, 'geometry']], how='left'); return j[~j.index.duplicated()][c]
g['nta'] = tag(n, 'NTA2020'); print('blocks outside every neighborhood polygon:', int(g.nta.isna().sum()))
for k, f in (('cc', 'NYC_City_Council_Districts'), ('ad', 'NYC_State_Assembly_Districts'), ('sd', 'NYC_State_Senate_Districts'), ('cd', 'NYC_Congressional_Districts')):
    d = gpd.read_file(f'raw/nta/{f}.geojson').to_crs(4326); d['geometry'] = d.make_valid(); c = next(c for c in d.columns if re.search('dist', c, re.I) and c.lower() not in ('shape_dist',)); d[c] = d[c].astype(int)
    g[k] = tag(d, c); print(k, f, c, len(d), 'districts, blocks with none:', int(g[k].isna().sum()), 'residents', int(g[g[k].isna()].p.sum()))
N = json.load(open('site/data/neighborhoods.json')); gaps, miss = [], []
for a in N['areas']:
    s = g[g.nta.isin(a['codes'])]; t = s.p.sum(); gaps.append((abs(t - a['pop']) / a['pop'] * 100, 'residents', a['nta'][0], int(t), a['pop']))
    for k in ('cc', 'ad', 'sd', 'cd'):
        o = (s.groupby(k).p.sum() / t * 100).to_dict(); mine = {d for d, _ in a[k]}
        gaps += [(abs(o.get(float(d), 0) - v), k, a['nta'][0], d, v, round(o.get(float(d), 0), 1)) for d, v in a[k]]; miss += [(k, int(d), round(v, 1), a['nta'][0]) for d, v in o.items() if v >= 1 and int(d) not in mine]
gaps.sort(key=lambda x: -x[0]); big = [x for x in gaps if x[0] > 1]
print(f'{len(gaps):,} figures compared, {len(big)} differ by more than 1 point; largest:'); [print('  ', x) for x in gaps[:6]]; print('districts the site leaves out:', miss); sys.exit(bool(big or miss))
