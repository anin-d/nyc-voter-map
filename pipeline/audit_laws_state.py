"""State bills on the site against the Assembly's own website (nyassembly.gov), which is run separately from the State Senate's API.
Every signed or vetoed outcome is read from the official action history. Run: python3 pipeline/audit_laws_state.py <laws folder> [how many]"""
import html, json, random, re, subprocess, sys, time, unicodedata
from concurrent.futures import ThreadPoolExecutor
F, n = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 120; random.seed(11); S = 2025
plain = lambda x: unicodedata.normalize('NFKD', x).encode('ascii', 'ignore').decode().lower()
def page(no):
    for _ in range(4):
        t = subprocess.run(['curl', '-sL', '-m', '40', '-A', 'Mozilla/5.0', f'https://nyassembly.gov/leg/?default_fld=&leg_video=&bn={no}&term={S}&Summary=Y&Actions=Y'], capture_output=True, text=True).stdout
        t = re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', re.sub(r'<(script|style).*?</\1>', '', t, flags=re.S))))
        if re.search(r'SPONSOR', t): return t
        time.sleep(2)
    return ''
def official(no, deep=0):
    t = page(no)
    if not t: return None
    a = t.upper(); m = re.search(r'SUBSTITUTED BY ([AS]\d+)', a)
    if re.search(r'SIGNED CHAP|APPROVAL MEMO|CHAPTER \d+ OF|\bCHAP\.', a): return 'l', t
    if re.search(r'VETOED MEMO|VETO MEMO|TABLED VETOED|VETOED|POCKET VETO', a): return 'v', t
    if m and not deep: o = official(m[1], 1); return (o[0] if o else None), t
    return ('b' if re.search('DELIVERED TO GOVERNOR|PASSED SENATE.*PASSED ASSEMBLY|PASSED ASSEMBLY.*PASSED SENATE', a) else 'open'), t
def one(x):
    k, D, b = x; o = official(b[0])
    if not o: return ('unread', k, b[0])
    sp = re.search(r'SPONSOR\s+([^|]{2,40}?)\s+(?:COSPNSR|MLTSPNSR|Add|Amd|Rpld|BILL|SAME)', o[1]); last = D['people'][b[2]].split()[-1] if not D['people'][b[2]].endswith(('Jr.', 'III', 'II')) else D['people'][b[2]].split()[-2]
    want = b[4] if b[4] in 'lvb' else 'open'; bad = []
    if o[0] != want: bad.append(f'outcome {want}, official {o[0]}')
    if plain(last.strip(',')) not in o[1][o[1].find('SPONSOR'):][:160].lower(): bad.append(f"lead {D['people'][b[2]]}, official {o[1][o[1].find('SPONSOR'):][:60]}")
    return ('diff' if bad else 'same', k, b[0], bad)
jobs = []
for k in ('ad', 'sd'):
    D = json.load(open(f'{F}/{k}_{S}.json'))
    for codes, share in (('l', .35), ('v', .25), ('b', 1), ('cphx', .4)): B = [b for b in D['bills'] if b[4] in codes]; jobs += [(k, D, b) for b in random.sample(B, min(len(B), int(n / 2 * share) if share < 1 else 5))]
with ThreadPoolExecutor(3) as ex: R = list(ex.map(one, jobs))
print(len(R), 'bills:', {s: sum(r[0] == s for r in R) for s in ('same', 'diff', 'unread')}); [print('  ', r) for r in R if r[0] != 'same']; sys.exit(any(r[0] == 'diff' for r in R))
