"""Bring site/downloads up to date with the published elections and representatives, without the raw sources package.py needs.

Every other table and CSV in the downloads is carried over untouched. Run after results_build.py and reps_next_term.py.
"""
import csv, io, json, os, shutil, sqlite3, sys, zipfile
import pandas as pd
ROOT = os.environ.get('CITYOPEN_ROOT', os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
D, DL = f'{ROOT}/site/data', f'{ROOT}/site/downloads'
db, zp = f'{DL}/open_nyc_data.sqlite', f'{DL}/open_nyc_data_csv.zip'
con = sqlite3.connect(db); have = {r[0] for r in con.execute('SELECT DISTINCT election FROM results_contests')}
els = json.load(open(f'{D}/results/elections.json'))['elections']
new_files = {}
def text(df): b = io.StringIO(); df.to_csv(b, index=False); return b.getvalue()
for eid in [e['id'] for e in els if e['id'] not in have or e['id'] in sys.argv[1:]]:
    con.execute('DELETE FROM results_votes WHERE line_id IN (SELECT line_id FROM results_lines WHERE election=?)', (eid,))
    for t in ('results_lines', 'results_contests', 'results_combined_eds'): con.execute(f'DELETE FROM {t} WHERE election=?', (eid,))
    E = json.load(open(f'{D}/results/{eid}.json')); contests, votes = [], []
    assert not any(c.get('rcv') for c in E['contests']), 'ranked choice elections need package.py'
    for c in E['contests']:
        contests.append(dict(election=eid, election_date=E['date'], ed_lines=E['vintage'], contest_id=c['id'], contest=c['title'], office=c['office'], party=c['party'],
                             district_type=c['scope'][0], district=c['scope'][1], vote_for=c['vote_for'], ballots=c['ballots'], ranked_choice_finalists=''))
        cand = {l: cd['name'] for cd in c['candidates'] for l in cd['lines']}
        for ed, r in c['rows'].items():
            votes.append((eid, c['id'], int(ed), '__ballots__', '', r[0]))
            votes += [(eid, c['id'], int(ed), l, cand.get(l, l), v) for l, v in zip(c['lines'], r[1:]) if v]
    V = pd.DataFrame(votes, columns=['election', 'contest_id', 'elect_dist', 'ballot_line', 'candidate', 'votes'])
    new_files[f'results_{eid.replace("-", "_")}_by_ed.csv'] = text(V)
    k = ['election', 'contest_id', 'ballot_line', 'candidate']; L = V[k].drop_duplicates().reset_index(drop=True)
    L['line_id'] = L.index + 1 + (con.execute('SELECT MAX(line_id) FROM results_lines').fetchone()[0] or 0)
    L.to_sql('results_lines', con, index=False, if_exists='append')
    V.merge(L, on=k)[['line_id', 'elect_dist', 'votes']].to_sql('results_votes', con, index=False, if_exists='append')
    pd.DataFrame(contests).to_sql('results_contests', con, index=False, if_exists='append')
    pd.DataFrame([(eid, int(m), f'reported with ED {h}') for m, h in E['combined'].items()], columns=['election', 'elect_dist', 'note']).to_sql('results_combined_eds', con, index=False, if_exists='append')
con.execute("UPDATE metadata SET value=replace(value,'all four elections','all five elections') WHERE key='results_by_ed'")
for t in ('results_contests', 'results_combined_eds'): new_files[t + '.csv'] = text(pd.read_sql(f'SELECT * FROM {t}', con))
R = json.load(open(f'{D}/reps.json')); rows = []
for lvl in ('cc', 'ad', 'sd', 'cd'):
    for d, r in R[lvl].items():
        n = r.get('next_term', {}); rows.append([lvl, d] + [r.get(c, '') for c in ('name', 'party', 'phone', 'email', 'office', 'url', 'next_election')] + [n.get('winner', ''), n.get('starts', ''), r.get('role_2027', '')])
rows += [['citywide' if r['area'] == 'Citywide' else 'borough', r['area'], r['name']] + [''] * 9 for r in R['city']]
reps = pd.DataFrame(rows, columns=['level', 'district', 'name', 'party', 'phone', 'email', 'office', 'url', 'next_election', 'elected_nov_2026', 'new_term_starts', 'role_2027_session'])
reps.to_sql('representatives', con, index=False, if_exists='replace'); new_files['representatives.csv'] = text(reps)
con.execute("UPDATE metadata SET value=? WHERE key='representatives'", (f"Officeholders as of {R['as_of']}, from council.nyc.gov, nyassembly.gov, nysenate.gov and clerk.house.gov, checked against certified winners. elected_nov_2026 is the certified winner of the term that starts on new_term_starts. role_2027_session is from the Assembly Speaker's release of December 14, 2026.",))
con.commit(); con.execute('VACUUM'); con.close()
new_files['README.txt'] = open(f'{ROOT}/pipeline/README_data.txt').read()
rp = f'{ROOT}/audit/report_2026_general.md'
if os.path.exists(rp): new_files['report_2026_general.md'] = open(rp).read()
with zipfile.ZipFile(zp) as a, zipfile.ZipFile(zp + '.new', 'w', zipfile.ZIP_DEFLATED) as b:
    for i in a.infolist():
        if i.filename not in new_files: b.writestr(i, a.read(i.filename), compress_type=zipfile.ZIP_DEFLATED)
    for f, t in sorted(new_files.items()): b.writestr(f, t)
os.replace(zp + '.new', zp)
print('updated', ', '.join(sorted(new_files)), '| sqlite', os.path.getsize(db), 'zip', os.path.getsize(zp))
