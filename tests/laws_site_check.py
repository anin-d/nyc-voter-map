"""Bills and votes on the page against a separate count of the raw Council records, for every member.
Run after tests/laws_test.sh, with the site served: python3 tests/laws_site_check.py <copy folder> <url> [shots]"""
import glob, json, re, sys
from collections import Counter
from playwright.sync_api import sync_playwright
raw, U = sys.argv[1:3]; SH = sys.argv[3] if len(sys.argv) > 3 else None; fails = n = 0
def ok(c, t):
    global fails, n; n += 1; fails += not c
    if not c: print('FAIL', t)
key = lambda s: (lambda w: (w[0][:3], w[-1]))([x for x in re.sub(r'[^a-z ]', '', __import__('unicodedata').normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()).split() if x not in ('jr', 'sr')])
R = json.load(open('site/data/reps.json')); led, law, co, yes, no, other = (Counter() for _ in range(6)); titles = []
for f in glob.glob(raw + '/introduction/2026/*.json'):
    b = json.load(open(f)); S = list(dict.fromkeys(key(s['FullName']) for s in b.get('Sponsors') or [] if s['FullName'].strip())); titles.append(f"{b['Name']} {b['File']}")
    if S: led[S[0]] += 1; law[S[0]] += 'LocalLaw' in b
    for s in S[1:]: co[s] += 1
    for h in b['History']:
        if h['BodyName'] == 'City Council':
            for v in h.get('Votes') or []: (yes if v['Vote'] == 'Affirmative' else no if v['Vote'] == 'Negative' else other)[key(v['FullName'])] += 1
with sync_playwright() as p:
    br = p.chromium.launch(); er = []; pg = br.new_page(viewport={'width': 1300, 'height': 850}); pg.on('pageerror', lambda e: er.append(str(e))); host = U.split('/')[2]; pg.route('**/*', lambda r: r.continue_() if host in r.request.url else r.abort())
    pg.goto(U + '#laws=cc:members'); pg.wait_for_selector('table.laws'); rows = {r.split('\t')[0]: r for r in []}
    T = {int(re.search(r'District (\d+)', r)[1]): [int(x.replace(',', '')) for x in re.split(r'\s+', r.split('District')[1].strip())[1:]] for r in pg.locator('table.laws tbody tr').all_inner_texts()}
    ok(len(T) == 51, f'{len(T)} members listed')
    for d, r in R['cc'].items(): k = key(r['name']); ok(T.get(int(d)) == [led[k], law[k], co[k], no[k], other[k]], f"{d} {r['name']} shows {T.get(int(d))}, records say {[led[k], law[k], co[k], no[k], other[k]]}")
    for d in ('28', '6', '51', '3', '33'):
        k = key(R['cc'][d]['name']); pg.goto('about:blank'); pg.goto(U + f'#view=cc&color=dem&place=cc:{d}'); pg.wait_for_selector('.worklink'); pg.click('.worklink'); pg.wait_for_selector('.bills'); t = pg.inner_text('#sheetBody')
        ok(f'{yes[k]} yes, {no[k]} no' in t, f'{d} votes'); ok(re.search(rf'BILLS THEY LEAD\s+{led[k]}\b|Bills they lead\s+{led[k]}\b', t) is not None, f'{d} led')
    for w in ('rent', 'school', 'bicycle', 'street'):
        pg.goto('about:blank'); pg.goto(U); pg.wait_for_selector('.welcome'); pg.fill('#q', w); pg.wait_for_timeout(500); pg.click(f'#qList .opt:has-text("Bills about")'); pg.wait_for_selector('#lawHits .bills'); pg.wait_for_timeout(200)
        want = sum(w in x.lower() for x in titles); got = int(re.match(r'[\d,]+', pg.inner_text('#lawHits'))[0].replace(',', '')); ok(got >= want > 0, f'{w}: page {got}, records {want}')
    pg.goto('about:blank'); pg.goto(U + '#laws=cc:bills'); pg.wait_for_selector('#lawQ'); W = 'test bill 1,' if 'TEST BILL' in open('site/live/laws/ad_2025.json').read() else 'subway'; pg.fill('#lawQ', W); pg.wait_for_selector('#lawElse button'); ok('No City Council bills match' in pg.inner_text('#lawHits') and 'in the State Assembly' in pg.inner_text('#lawElse'), 'points to the other houses'); pg.click('#lawElse button'); pg.wait_for_function('w => document.querySelector("#lawHits").innerText.toLowerCase().includes(w)', arg=W); ok(True, 'search carries over')
    for spec in ('ad:topics', 'sd:members', 'ad:bills', 'cc:no::51'): pg.goto('about:blank'); pg.goto(U + '#laws=' + spec); pg.wait_for_selector('#lawsBody table, #lawsBody .bills'); ok(True, spec)
    ok(pg.inner_text('#lawHits').startswith(R['cc']['51']['name'] + f" voted no on {no[key(R['cc']['51']['name'])]} bill"), 'no votes list')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200); ok('laws=' not in pg.url, 'closing clears the link')
    pg.goto('about:blank'); pg.goto(U + '#view=ad&color=dem&place=ad:29'); pg.wait_for_selector('.worklink'); pg.click('.worklink'); pg.wait_for_selector('.bills'); ok('Bills they lead' in pg.inner_text('#sheetBody') and 'Votes on bills' not in pg.inner_text('#sheetBody'), 'state member tab')
    ph = br.new_page(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True); ph.on('pageerror', lambda e: er.append(str(e))); ph.route('**/*', lambda r: r.continue_() if host in r.request.url else r.abort())
    for spec in ('view=cc&color=dem&place=cc:28', 'laws=cc:people', 'laws=cc:topics', 'laws=cc:members', 'laws=cc:bills'):
        ph.goto('about:blank'); ph.goto(U + '#' + spec); ph.wait_for_timeout(1200); ok(ph.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'phone width ' + spec)
        if 'place' in spec: ph.click('.worklink'); ph.wait_for_selector('.bills'); ph.wait_for_timeout(700)
        if SH: ph.screenshot(path=f"{SH}/phone_{spec.split(':')[-1]}.png")
    if SH:
        for s in ('topics', 'members', 'bills'): pg.goto('about:blank'); pg.goto(U + '#laws=cc:' + s); pg.wait_for_selector('#lawsBody table, #lawsBody .bills'); pg.screenshot(path=f'{SH}/laws_{s}.png')
    ok(not er, f'page errors {er}')
print(f'{n} checks, {fails} failed'); sys.exit(bool(fails))
