"""Put a new NYS Board of Elections voter roll on the site and in the downloads, without the census sources.

  python3 pipeline/roll_update.py --check                 rebuild the published tables from the roll now on the site; must match
  python3 pipeline/roll_update.py new_roll.json           new_roll.json has the shape of site/data/enroll.json
Every voter count, party share and registration rate in the SQLite file and CSV bundle is redone; nothing else changes.
"""
import io, json, os, sqlite3, subprocess, sys, zipfile
import numpy as np, pandas as pd
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DL = f'{ROOT}/site/downloads'; DB, ZP = f'{DL}/open_nyc_data.sqlite', f'{DL}/open_nyc_data_csv.zip'
P = ['dem', 'rep', 'con', 'wor', 'oth', 'blank', 'total']; ST = ['total', 'active', 'inactive']; COLS = [f'{p}_{s}' for s in ST for p in P]
BORO = {'Manhattan': ('New York', 1), 'Bronx': ('Bronx', 2), 'Brooklyn': ('Kings', 3), 'Queens': ('Queens', 4), 'Staten Island': ('Richmond', 5)}
LV = {'cc': ('council', 'City Council', 'council_district'), 'ad': ('assembly', 'State Assembly', 'assembly_district'), 'sd': ('senate', 'State Senate', 'senate_district'),
      'cd': ('congressional', 'Congress', 'congressional_district'), 'boro': ('borough', 'Borough', 'borough')}

def tables(path, con):
    roll = json.load(open(path)); mem = json.load(open(f'{ROOT}/site/data/districts.topo.json'))['members']
    rows, long = [], []
    for ed, v in roll['ed'].items():
        cc, ad, sd, cd, boro = mem.get(ed, [None, int(ed) // 1000, None, None, 'Queens'] if ed == '40047' else None)
        cty, code = BORO[boro]
        rows.append([roll['asof'], int(ed), boro, code, int(ed) % 1000, *v, cc, ad, sd, cd, int(ed in mem)])
        for i, s in ((1, 'active'), (2, 'inactive'), (0, 'total')):
            if any(v[i * 7:i * 7 + 7]): long.append([cty, boro, code, int(ed), int(ed) // 1000, int(ed) % 1000, s, *v[i * 7:i * 7 + 7]])
    E = pd.DataFrame(rows, columns=['as_of', 'elect_dist', 'borough', 'boro_code', 'ed_number', *COLS, 'council_district', 'assembly_district', 'senate_district', 'congressional_district', 'has_boundary'])
    for c in ('council_district', 'assembly_district', 'senate_district', 'congressional_district'): E[c] = E[c].astype('Int64')
    E = E.sort_values('elect_dist').reset_index(drop=True)
    out = {'election_districts': E, 'enrollment_long': pd.DataFrame(long, columns=['county', 'borough', 'boro_code', 'elect_dist', 'ad_code', 'ed_number', 'status', *[p.upper() for p in P]])}
    for k, (n, label, col) in LV.items():
        g = E.dropna(subset=[col]).groupby(col)[COLS].sum(); g.insert(0, 'ed_count', E.dropna(subset=[col]).groupby(col).size())
        for p in P[:-1]: g[f'{p}_pct'] = (g[f'{p}_total'] / g['total_total'] * 100).round(2)
        g['inactive_pct'] = (g['total_inactive'] / g['total_total'] * 100).round(2)
        g = g.reset_index().rename(columns={col: 'district'}); g.insert(0, 'district_type', label); out[f'by_{n}'] = g
    X = pd.read_sql('SELECT * FROM ed_district_crosswalk', con); X['has_registered_voters'] = X.elect_dist.astype(str).isin(roll['ed']).astype(int); out['ed_district_crosswalk'] = X
    rates = json.loads(subprocess.run(['node', f'{ROOT}/pipeline/roll_rates.js', path], check=True, capture_output=True, text=True).stdout)
    for k, n, idc in [(k, v[0], v[2]) for k, v in LV.items()] + [('ed', 'election_district', 'elect_dist'), ('tract', 'tract', 'tract_geoid')]:
        for t in (f'census_by_{n}', f'eligible_voters_by_{n}'):
            d = pd.read_sql(f'SELECT * FROM {t}', con); key = d[idc].astype(str); R = rates[k]; whole = k not in ('ed', 'tract')
            get = lambda i: [R.get(x, [0, 0, None, None, ''])[i] for x in key]
            for c, i in (('registered_voters', 0), ('active_voters', 1)):
                a = np.array(get(i), float); d[c] = np.round(a).astype(int) if whole else np.round(a, 1)
            if t.startswith('eligible'):
                q = 'active_voters_per_100_eligible'
                d[q] = np.round(np.array(get(2), float), 1); d[q + '_moe'] = np.round(np.array(get(3), float), 1); d[q + '_reliability'] = [r or None for r in get(4)]
            out[t] = d
    return out, roll

def same(a, b):
    """cells that differ between two tables, in the first one's order"""
    if list(a.columns) != list(b.columns): return f'columns {set(a.columns) ^ set(b.columns)}'
    if len(a) != len(b): return f'rows {len(a)} {len(b)}'
    bad = {}
    for c in a.columns:
        x, y = a[c], b[c]
        nx, ny = pd.to_numeric(x, errors='coerce'), pd.to_numeric(y, errors='coerce')
        if nx.notna().sum() == x.notna().sum() and ny.notna().sum() == y.notna().sum(): m = ~((nx - ny).abs() < 1e-9) & ~(nx.isna() & ny.isna())
        else: m = x.fillna('').astype(str) != y.fillna('').astype(str)
        if m.any(): bad[c] = (int(m.sum()), str(x[m].iloc[0]), str(y[m].iloc[0]))
    return bad
KEYS = {'enrollment_long': ['elect_dist', 'status'], 'election_districts': ['elect_dist']}
def ordered(d, t): return d.sort_values(KEYS[t]).reset_index(drop=True) if t in KEYS else d

con = sqlite3.connect(DB)
if sys.argv[1] == '--check':
    T, roll = tables(sys.argv[2] if len(sys.argv) > 2 else f'{ROOT}/site/data/enroll.json', con); n = tot = 0
    for t, d in T.items():
        cur = pd.read_sql(f'SELECT * FROM {t}', con); r = same(ordered(cur, t), ordered(d, t)); tot += cur.size; n += bool(r); r and print(t, r)
    print(f'{len(T)} tables, {tot:,} cells rebuilt from the {roll["asof"]} roll, {n} tables differ'); sys.exit(bool(n))
T, roll = tables(sys.argv[1], con)
idx = [r[0] for r in con.execute("SELECT sql FROM sqlite_master WHERE type='index' AND tbl_name='election_districts' AND sql IS NOT NULL")]
for t, d in T.items(): d.to_sql(t, con, index=False, if_exists='replace')
for s in idx: con.execute(s)
con.execute("UPDATE metadata SET value=? WHERE key='enrollment_as_of'", (roll['asof'],))
off = [e for e in roll['ed'] if e not in json.load(open(f'{ROOT}/site/data/districts.topo.json'))['members']]
con.execute("UPDATE metadata SET value=? WHERE key='unmapped'", (f'Election districts with voters but no boundary: {", ".join(off) or "none"}',))
con.commit(); con.execute('VACUUM'); con.close()
NAME = {'election_districts': 'election_districts_enrollment', **{f'by_{v[0]}': f'enrollment_by_{v[0]}' for v in LV.values()}}
files = {}
for t, d in T.items():
    if t == 'enrollment_long': continue
    b = io.StringIO(); d.to_csv(b, index=False); files[NAME.get(t, t) + '.csv'] = b.getvalue()
files['README.txt'] = open(f'{ROOT}/pipeline/README_data.txt').read()
with zipfile.ZipFile(ZP) as a, zipfile.ZipFile(ZP + '.new', 'w', zipfile.ZIP_DEFLATED) as b:
    assert not set(files) - set(a.namelist()), set(files) - set(a.namelist())
    for i in a.infolist(): b.writestr(i.filename, files.get(i.filename, None) or a.read(i.filename))
os.replace(ZP + '.new', ZP)
json.dump(roll, open(f'{ROOT}/site/data/enroll.json', 'w'), separators=(',', ':'))
import subprocess; subprocess.run(['node', f'{ROOT}/pipeline/voters_build.js'], check=True)   # the smaller copy the page downloads
print('updated to', roll['asof'], f'{sum(v[6] for v in roll["ed"].values()):,} voters,', len(T), 'tables')
