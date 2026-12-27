"""Neighborhood search in a real browser: every name can be typed and opens the right card. Run: python3 tests/hood_check.py [url] [shots]"""
import json, os, sys
from playwright.sync_api import sync_playwright
U = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8000/'; S = sys.argv[2] if len(sys.argv) > 2 else None
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); N = json.load(open(R + '/site/data/neighborhoods.json')); fails = n = 0
def ok(c, t):
    global fails, n; n += 1; fails += not c
    if not c: print('FAIL', t)
with sync_playwright() as p:
    b = p.chromium.launch(); host = U.split('/')[2]
    pg = b.new_page(viewport={'width': 1300, 'height': 850}); er = []; pg.on('pageerror', lambda e: er.append(str(e))); pg.route('**/*', lambda r: r.continue_() if host in r.request.url else r.abort())
    pg.goto(U); pg.wait_for_selector('#sheetBody .welcome'); pg.click('#q'); pg.fill('#q', 'astoria'); pg.wait_for_selector('#qList .opt')
    top = lambda: pg.inner_text('#qList .opt >> nth=0').split('\n')
    for name, a, e in N['names']:
        A = N['areas'][a]; pg.fill('#q', f"{name}, {A['b']}"); t = top(); ok(t[0] == name and A['b'] in t[1], f'typing {name}, {A["b"]} gives {t}')
        pg.fill('#q', name); names = pg.locator('#qList .opt .lab').all_inner_texts(); ok(name in names, f'typing {name} gives {names}')
    for al, name in N['alias'].items(): pg.fill('#q', al); ok(top()[0] == name, f'{al} gives {top()}')
    for q, want in (('council 28', 'Council District 28'), ('bronx', 'Bronx'), ('evictions', 'Evictions')): pg.fill('#q', q); ok(want.lower() in ' '.join(pg.locator('#qList .opt .lab').all_inner_texts()).lower(), f'{q} still works')
    seen = set()
    for name, a, e in N['names'][::9]:
        A = N['areas'][a]; pg.fill('#q', f"{name}, {A['b']}"); pg.press('#q', 'Enter'); pg.wait_for_function('n => document.querySelector("#addrBlock").innerText.startsWith(n)', arg=name); txt = pg.inner_text('#addrBlock')
        ok(f"{A['pop']:,} residents" in txt, name + ' residents'); ok(pg.locator('#addrBlock .hoodrow').count() == sum(len(A[k]) for k in ('cc', 'ad', 'sd', 'cd', 'cb')), name + ' district rows')
    pg.fill('#q', 'jamaica'); pg.press('#q', 'Enter'); pg.wait_for_selector('#addrBlock .hoodrow'); pg.wait_for_timeout(1200)
    if S: pg.screenshot(path=S + '/hood.png')
    pg.click('#addrBlock .hoodrow >> nth=0'); pg.wait_for_selector('#sheetTabs:not([hidden])'); ok('Jamaica' in pg.inner_text('#addrBlock') and 'District 27' in pg.inner_text('#sheetHead'), 'opens the district and keeps the way back')
    url = pg.url; pg.goto('about:blank'); pg.goto(url); pg.wait_for_selector('#hoodBack'); ok('District 27' in pg.inner_text('#sheetHead'), 'link restores the view'); pg.click('#hoodBack'); ok(pg.locator('.hoodrow').count() > 5, 'back to the neighborhood'); pg.click('#hoodX'); pg.wait_for_timeout(300); ok(pg.is_hidden('#addrBlock') and 'hood=' not in pg.url, 'clear')
    ph = b.new_page(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True); ph.route('**/*', lambda r: r.continue_() if host in r.request.url else r.abort()); ph.goto(U); ph.wait_for_selector('#sheetBody .welcome'); ph.click('#q'); ph.fill('#q', 'astoria'); ph.wait_for_selector('#qList .opt')
    if S: ph.screenshot(path=S + '/hood_phone_search.png')
    ph.press('#q', 'Enter'); ph.wait_for_selector('.hoodrow'); ph.wait_for_timeout(1500); ok(ph.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'no sideways scroll on a phone')
    if S: ph.screenshot(path=S + '/hood_phone.png', full_page=True)
    ok(not er, f'page errors {er}')
print(f'{n} checks, {fails} failed'); sys.exit(bool(fails))
