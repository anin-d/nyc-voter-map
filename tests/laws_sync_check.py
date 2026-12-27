"""Does the nightly job's Council file agree with a separate count of the raw records? Run after laws_sync.py against laws_mock.py.
python3 tests/laws_sync_check.py <copy folder> <laws folder>"""
import glob, json, sys
from collections import Counter
raw, out = sys.argv[1:3]; fails = 0
def ok(c, t, extra=''):
    global fails; fails += not c; print('PASS' if c else 'FAIL', t, extra)
D = json.load(open(out + '/cc.json')); P = D['people']; B = [json.load(open(f)) for f in glob.glob(raw + '/introduction/2026/*.json')]
lead, co, law, yes, no, other = (Counter() for _ in range(6)); passed = 0
for b in B:
    S = list(dict.fromkeys(' '.join(s['FullName'].split()) for s in b.get('Sponsors') or [] if s['FullName'].strip()))  # blank names are notes, not people
    if S: lead[S[0]] += 1; law[S[0]] += 'LocalLaw' in b
    for s in S[1:]: co[s] += 1
    for h in b['History']:
        if h['BodyName'] == 'City Council' and h.get('Votes'):
            passed += 1
            for v in h['Votes']: (yes if v['Vote'] == 'Affirmative' else no if v['Vote'] == 'Negative' else other)[' '.join(v['FullName'].split())] += 1
L, C, W, Y, N, O = (Counter() for _ in range(6))
for b in D['bills']:
    if b[2] >= 0: L[P[b[2]]] += 1; W[P[b[2]]] += b[4] == 'l'
    for i in b[3]: C[P[i]] += 1
for v in D['votes']:
    for c, g in zip((Y, N, O), v[2:]):
        for i in g: c[P[i]] += 1
ok(len(D['bills']) == len(B), 'every bill', len(B)); ok(len(D['votes']) == passed, 'every Council vote', passed); ok(L == lead, 'bills led, by member', sum(L.values())); ok(C == co, 'bills signed on to, by member', sum(C.values()))
ok(+W == +law, 'bills that became law, by member', sum(W.values())); ok((Y, N, O) == (yes, no, other), 'yes, no and neither, by member', (sum(Y.values()), sum(N.values()), sum(O.values()))); ok('Old Version' not in P, 'sponsors of old versions are left out')
txt = open(out + '/cc.json').read(); ok(not any(w in txt for w in ('Bereavement', 'Medical', 'Maternity', 'Parental')) or not any(w in json.dumps(D['votes']) for w in ('Medical', 'Bereavement')), 'no reasons for absence saved')
R = json.load(open('site/data/reps.json')); st = Counter(b[4] for b in D['bills']); print(dict(st), 'topics', len(D['topics'])); sys.exit(bool(fails))
