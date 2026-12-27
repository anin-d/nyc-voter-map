"""Official social media accounts for the people on the site -> site/data/social.json

Only accounts someone official points to: links on council.nyc.gov and nyassembly.gov member pages, the congress-legislators project
(official accounts only, checked against house.gov), and Open States for state members. No guesses: no link found means no link shown.
Each entry keeps the member's name, so a link disappears by itself when the seat changes hands.
"""
import csv, io, json, os, re, subprocess, unicodedata
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
import yaml
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); R = json.load(open(f'{ROOT}/site/data/reps.json'))
get = lambda u: subprocess.run(['curl', '-sL', '-m', '40', '-A', 'Mozilla/5.0', u], capture_output=True, text=True).stdout
RX = re.compile(r'https?://(?:www\.|m\.)?(twitter|x|facebook|instagram|youtube|tiktok|bsky|threads)\.(?:com|app|net)/([^"\'\s<>?&#]+)', re.I)
SKIP = re.compile(r'^(sharer|share|intent|dialog|plugins|embed|watch|hashtag|home|p/|reel|status|nyccouncil|@nyccouncil|profile/council\.nyc\.gov|channel/ucu8awlhspgiftkvhi_tfhog|nyassembly|assemblydems|user/nysassembly)', re.I)
NET = {'twitter': 'x', 'bsky': 'bluesky'}; URL = {'x': 'https://x.com/', 'facebook': 'https://www.facebook.com/', 'instagram': 'https://www.instagram.com/', 'youtube': 'https://www.youtube.com/', 'tiktok': 'https://www.tiktok.com/', 'bluesky': 'https://bsky.app/', 'threads': 'https://www.threads.net/'}
last = lambda n: [w for w in re.sub(r'[^a-z ]', '', unicodedata.normalize('NFKD', n).encode('ascii', 'ignore').decode().lower()).split() if w not in ('jr', 'sr', 'ii', 'iii')][-1]
def page(a):
    k, d, r = a; out = {}
    for u in [r['url'].rstrip('/') + '/'] + ([f'https://council.nyc.gov/district-{d}/'] if k == 'cc' else []):
        for m in RX.finditer(get(u).replace('\\/', '/')):
            net, h = NET.get(m[1].lower(), m[1].lower()), m[2].rstrip('/')
            if not SKIP.match(h) and '/status' not in h: out.setdefault(net, h)
    return k, d, out
jobs = [(k, d, r) for k in ('cc', 'ad') for d, r in R[k].items() if r.get('url') and not r.get('vacant')]
with ThreadPoolExecutor(4) as ex: P = {(k, d): o for k, d, o in ex.map(page, jobs)}
OS = {}
for r in csv.DictReader(io.StringIO(get('https://data.openstates.org/people/current/ny.csv'))): OS[({'lower': 'ad', 'upper': 'sd'}.get(r['current_chamber']), r['current_district'])] = r
G = 'https://raw.githubusercontent.com/unitedstates/congress-legislators/main/'
now = {p['id']['bioguide']: p for p in yaml.safe_load(get(G + 'legislators-current.yaml'))}; soc = {p['id']['bioguide']: p['social'] for p in yaml.safe_load(get(G + 'legislators-social-media.yaml'))}
CD = {str(p['terms'][-1]['district']): (p['name']['last'], soc.get(b, {})) for b, p in now.items() if p['terms'][-1]['type'] == 'rep' and p['terms'][-1]['state'] == 'NY'}
SEEN = {('sd', '14'): {'facebook': 'SenatorComrie', 'x': 'LeroyComrie', 'instagram': 'senatorcomrie'}}  # read on nysenate.gov December 27, 2026
out, clash = {}, []
for k in ('cc', 'ad', 'sd', 'cd'):
    out[k] = {}
    for d, r in R[k].items():
        if r.get('vacant'): continue
        L = dict(P.get((k, d), {})); L.update(SEEN.get((k, d), {})); o = OS.get((k, d))
        if o and last(o['name']) == last(r['name']):
            for net in ('twitter', 'facebook', 'instagram', 'youtube'):
                h = re.sub(r'\?.*', '', o[net].strip().lstrip('@')); n = NET.get(net, net)
                if h and n in L and L[n].lower() != h.lower(): clash.append((k, d, n, L[n], h))
                if h and re.fullmatch(r'[\w.\-/@]+', h): L.setdefault(n, h)
        if k == 'cd' and d in CD and last(CD[d][0]) == last(r['name']):
            for net, n in (('twitter', 'x'), ('facebook', 'facebook'), ('instagram', 'instagram'), ('youtube', 'youtube')):
                if CD[d][1].get(net): L[n] = CD[d][1][net]
        if L: out[k][d] = {'name': r['name'], 'links': {n: URL[n] + h for n, h in sorted(L.items())}}
# photos the site's owner has added: site/photos/cc-28.jpg shows in Council District 28. Use only photos you have the right to use.
PH = f'{ROOT}/site/photos'; photos = sorted(f[:-4] for f in os.listdir(PH) if re.fullmatch(r'(cc|ad|sd|cd)-\d+\.jpg', f)) if os.path.isdir(PH) else []
json.dump({'photos': photos, 'source': 'Links on council.nyc.gov, nyassembly.gov and nysenate.gov member pages, Open States, and the congress-legislators project', **out}, open(f'{ROOT}/site/data/social.json', 'w'), separators=(',', ':'), ensure_ascii=False)
for k in out: print(k, len(out[k]), 'of', len(R[k]), Counter(n for v in out[k].values() for n in v['links']))
print('official page and Open States disagree (official page kept):', clash)
dup = Counter(u.lower() for k in out for v in out[k].values() for u in v['links'].values()); print('used twice:', [u for u, n in dup.items() if n > 1])
