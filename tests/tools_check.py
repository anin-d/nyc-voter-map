"""The newer tools, checked on the real page against numbers worked out here from the raw data files:
community districts, plain sentences, voting history, change between elections, find places, campaign plan, 311 over time, bill pages, hearings.
Serve the site first, then: python3 tests/tools_check.py [url] [folder for pictures]"""
import json, math, os, random, re, sys
from collections import defaultdict
from urllib.parse import quote
from playwright.sync_api import sync_playwright
U = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8000/'; SH = sys.argv[2] if len(sys.argv) > 2 else None
S = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'site'); J = lambda f: json.load(open(f'{S}/{f}')); bad = n = 0; random.seed(5)
def ok(good, text, quiet=False):
    global bad, n; n += 1; bad += not good
    if not good or not quiet: print('PASS' if good else 'FAIL', text)
EN = J('data/enroll.json')['ed']; DO = J('data/doors.json'); CO = J('data/conditions.json'); H = J('data/history.json'); B = J('data/boards.json'); M = J('data/districts.topo.json')['members']; REPS = J('data/reps.json')
F = {f: i for i, f in enumerate(DO['fields'])}; K = {f: i for i, f in enumerate(CO['fields'])}; LV = {'cc': 0, 'ad': 1, 'sd': 2, 'cd': 3, 'boro': 4}
num = lambda t: float(re.sub(r'[^\d.\-]', '', t.replace('−', '-')) or 'nan'); jr = lambda x: math.floor(x + .5)   # JavaScript rounds halves up
def reg(lvl, d):
    if lvl == 'cb': return sum(v[6] * w for e, sh in B['ed'].items() for c, w in sh if c == d and (v := EN.get(e)))
    return sum(EN[e][6] for e, m in M.items() if str(m[LV[lvl]]) == str(d) and e in EN)
def boards():
    f = f'{S}/../tests/community_boards.json'
    return json.load(open(f)) if os.path.exists(f) else []
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    def page(w=1300, h=900, phone=False):
        cx = b.new_context(viewport={'width': w, 'height': h}, has_touch=phone, is_mobile=phone, accept_downloads=True); pg = cx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.route('**/*', lambda r: r.continue_() if r.request.url.startswith(U) else r.fulfill(json=boards()) if 'ruf7-3wgc' in r.request.url else r.abort()); return pg
    pg = page()
    def go(q, sel, t=40000): pg.goto('about:blank'); pg.goto(U + '#' + q); pg.wait_for_selector(sel, timeout=t); pg.wait_for_timeout(350)
    # 1. every community district opens, and its voters and 311 count match
    go('view=cb&place=cb:101', '.plain'); cbs = sorted(CO['cb'], key=int); ok(len(cbs) == 59, '59 community districts')
    for c in cbs:
        go(f'view=cb&place=cb:{c}', '.plain'); t = pg.inner_text('.plain'); v = reg('cb', int(c)); m = re.search(r'About ([\d,]+) people are registered', t)
        ok(bool(m) and abs(num(m[1]) - v) <= 501, f'cb {c}: about {m and m[1]} registered, files say {v:,.0f}', True)
        pg.click('#sheetTabs [data-tab=conditions]'); pg.wait_for_selector('.cmpbar'); x = num(pg.inner_text('.cmpbar small').split(' in ')[0]); ok(abs(x - CO['cb'][c][K['311_total']]) <= 1, f'cb {c}: {x:,.0f} 311 requests, file says {CO["cb"][c][K["311_total"]]}', True)
    print('  community districts opened:', len(cbs))
    # 2. sentences and voting history, a sample of every kind of district
    for lvl in ('cc', 'ad', 'sd', 'cd', 'boro'):
        ids = sorted(H['rows'][lvl]); 
        for d in random.sample(ids, min(6, len(ids))):
            go(f'view={lvl}&place={lvl}:{quote(d)}', '.plain'); t = pg.inner_text('.plain'); r = H['rows'][lvl][d][3]; m = re.search(r'([\d,]+) people are registered', t); ok(bool(m) and num(m[1]) == reg(lvl, d), f'{lvl} {d}: registered', True)
            m = re.search(r'([\d,]+) people voted, (\d+)% of everyone registered\. .*? got (\d+)%', t); ok(bool(m) and num(m[1]) == r[0] and num(m[2]) == jr(r[0] / r[2] * 100) and num(m[3]) == jr(max(r[3:]) / r[1] * 100), f'{lvl} {d}: November 2026 sentence', True)
            pg.click('#sheetTabs [data-tab=elections]'); pg.wait_for_selector('.hist'); got = [num(x) for x in pg.locator('.hist').first.locator('.hc b').all_inner_texts()]; ok(got == [jr(x / r[1] * 100) for x in sorted(r[3:], reverse=True) if x / r[1] >= .01], f'{lvl} {d}: governor card {got}', True)
    # 3. change between two elections, every council district
    go('view=cc&color=r&e=2026-general&race=governor-lieutenant-governor-nyc&show=change&a=' + quote('Kathy C. Hochul / Adrienne E. Adams') + '&place=cc:1', '.spot'); w = 0
    for d in range(1, 52):
        pg.evaluate('d => { location.hash = location.hash.replace(/place=cc[^&]*/, "place=cc:" + d) }', d); pg.wait_for_function('d => document.querySelector("#sheetHead .sheet-title")?.textContent === "District " + d && document.querySelector(".spot .v")', arg=d); R = H['rows']['cc'][str(d)]; want = R[3][3] / R[3][1] * 100 - R[0][3] / R[0][1] * 100
        got = pg.inner_text('.spot .v'); g = 0 if 'No change' in got else num(got.replace('points', '')); w += abs(g - want) > .051 or (g < 0) != (want < 0) and abs(want) > .05
    ok(not w, f'Hochul 2026 against Harris 2024 in all 51 council districts ({w} differ)')
    pg.select_option('#optBase', json.dumps(['2025-general', 'mayor-nyc', 'Zohran Kwame Mamdani'], separators=(',', ':'))); pg.wait_for_timeout(900); R = H['rows']['cc']['51']; want = R[3][3] / R[3][1] * 100 - R[2][3] / R[2][1] * 100; ok(abs(num(pg.inner_text('.spot .v')) - want) < .06, f'switching the other race to Mayor 2025 ({pg.inner_text(".spot .v")})')
    # 4. find places: the same questions answered here
    val = {'blank': lambda e: EN[e][5] / EN[e][6] * 100 if EN.get(e, [0] * 7)[6] >= 25 else None, 'dem': lambda e: EN[e][0] / EN[e][6] * 100 if EN.get(e, [0] * 7)[6] >= 25 else None, 'total': lambda e: EN[e][6] if EN.get(e, [0] * 7)[6] else None,
           'f:p50': lambda e: DO['ed'][e][F['u50']] / DO['ed'][e][F['units']] * 100 if e in DO['ed'] and DO['ed'][e][F['units']] >= 20 else None, 'k:311_heat': lambda e: CO['ed'][e][K['311_heat']] / DO['ed'][e][F['hu20']] * 1000 if e in CO['ed'] and e in DO['ed'] and DO['ed'][e][F['hu20']] >= 100 else None}
    for within, rules in (('cc:28', [('blank', 'ge', 24)]), ('', [('blank', 'ge', 35), ('total', 'ge', 1000)]), ('boro:Bronx', [('f:p50', 'ge', 75), ('k:311_heat', 'ge', 100)]), ('ad:36', [('dem', 'le', 60)]), ('cb:412', [('total', 'le', 700)])):
        ids = [e for e, m in M.items() if (not within or (within[:2] == 'cb' and max(B['ed'][e], key=lambda x: x[1])[0] == int(within[3:]) or within[:2] != 'cb' and str(m[LV[within.split(':')[0]]]) == within.split(':')[1])) and all((x := val[k](e)) is not None and (x >= q if o == 'ge' else x <= q) for k, o, q in rules)]
        go('view=ed&find=' + quote('~'.join([within] + [f'{k},{o},{q}' for k, o, q in rules])), '.fres'); t = pg.inner_text('.fres'); m = re.search(r'([\d,]+) election district', t); g = num(m[1]) if m else 0; m2 = re.search(r'([\d,]+) registered voters · ([\d,]+) homes', t)
        want = (len(ids), sum(EN.get(e, [0] * 7)[6] for e in ids), sum(DO['ed'].get(e, [0])[0] for e in ids)); ok(g == want[0] and (not ids or num(m2[1]) == want[1] and abs(num(m2[2]) - want[2]) <= 1), f'find {rules} in {within or "the city"}: page {t!r}, files {want}')
    if SH: pg.screenshot(path=f'{SH}/find.png')
    with pg.expect_download() as dl: pg.click('#fDl')
    rows = open(dl.value.path(), encoding='utf-8-sig').read().strip().split('\n'); ok(len(rows) == len(ids) + 1, f'the downloaded list has {len(rows) - 1} rows')
    pg.locator('[data-fid]').first.click(); pg.wait_for_selector('#findBack'); pg.click('#findBack'); pg.wait_for_selector('.fres'); ok(True, 'a place opens from the list and goes back to it'); pg.click('#fClose'); pg.wait_for_selector('.welcome'); ok('find=' not in pg.url, 'closing the finder clears the link')
    # 5. campaign plan
    go('view=cc&place=cc:28', '.plain'); pg.click('#sheetTabs [data-tab=elections]'); pg.wait_for_selector('#planBox'); pg.click('#planBox summary'); bal = H['rows']['cc']['28'][2][0]; homes = sum(DO['ed'][e][0] for e, m in M.items() if m[0] == 28 and e in DO['ed']); o = [num(x) for x in pg.locator('#plOut b').all_inner_texts()]
    ok(o == [bal // 2 + 1, math.ceil(bal * .52 - 1e-9), jr(homes), math.ceil(homes / 15)], f'plan for Council 28, turnout like November 2025: {o}'); pg.fill('#plB', '10001'); pg.fill('#plS', '50'); o = [num(x) for x in pg.locator('#plOut b').all_inner_texts()]; ok(o[:2] == [5001, 5001], f'10,001 ballots: {o[:2]}'); pg.fill('#plB', ''); ok('Fill in' in pg.inner_text('#plOut'), 'an empty box asks for a number')
    # 6. 311 over time
    for key, q in (('cc-28', 'cc:28'), ('cb-412', 'cb:412'), ('ad-29', 'ad:29'), ('sd-14', 'sd:14'), ('cd-5', 'cd:5'), ('boro-4', 'boro:Queens')):
        T = J(f'data/trends/{key}.json'); go(f'view={q.split(":")[0]}&place={q}', '.plain'); pg.click('#sheetTabs [data-tab=conditions]'); pg.wait_for_selector('.trend'); ok(num(pg.inner_text('.trsum b')) == sum(T['n'][-12:]) and f"{sum(T['n'][-24:-12]):,}" in pg.inner_text('.trsum'), f'{key}: {pg.inner_text(".trsum")}')
        pg.select_option('#trPick', 'noise'); ok(num(pg.inner_text('.trsum b')) == sum(T['cat']['noise'][-12:]), f'{key}: noise', True); ok(all(sum(x) <= t for *x, t in zip(*T['cat'].values(), T['n'])), f'{key}: kinds never add up to more than all', True)
        if pg.locator('.mv').count(): name = pg.locator('.mv').first.get_attribute('data-ty'); pg.locator('.mv').first.click(); ok(num(pg.inner_text('.trsum b')) == next(x for x in T['types'] if x[0] == name)[1], f'{key}: {name}', True)
    if SH: pg.screenshot(path=f'{SH}/trend.png')
    # 7. bill pages and hearings
    if os.path.exists(f'{S}/live/laws/cc_steps.json'):
        D = J('live/laws/cc.json'); ST = J('live/laws/cc_steps.json')['bills']; HR = J('live/laws/hearings.json')['meetings']; key = lambda x: re.sub(r'[^a-z ]', '', __import__('unicodedata').normalize('NFD', x.lower())).split(); seat = {}
        for d, r in REPS['cc'].items():
            if not r.get('vacant'):
                for i, nm in enumerate(D['people']):
                    a, c = key(nm), key(r['name'])
                    if a[-1] == c[-1] and a[0][:3] == c[0][:3]: seat[i] = d
        on = lambda x: {seat[i] for i in [x[2], *x[3]] if i in seat}
        for x in random.sample(D['bills'], 14) + [max((y for y in D['bills'] if y[4] in 'ch'), key=lambda y: len(on(y)))]:
            go('laws=' + quote(f'cc:bill:{x[0]}'), '.billname'); t = pg.inner_text('#lawsBody'); ok(f'({len(on(x))})' in t and pg.locator('.steps li').count() == len(ST[x[0]]['s']) and pg.locator('#lawsBody .chips .chip').count() == len(on(x)) and (x[4] not in 'ch' or f'{len(on(x))} of 51' in t), f'{x[0]}: {len(on(x))} signed on, {len(ST[x[0]]["s"])} steps', True)
        if SH: pg.screenshot(path=f'{SH}/bill.png')
        go('laws=cc:bills', '.bills'); pg.select_option('#lawS', 'ready'); want = sum(x[4] in 'ch' and len(on(x)) >= 26 for x in D['bills']); ok(num(pg.inner_text('#lawHits .caption >> nth=0').split(' bill')[0]) == want, f'{want} bills with 26 or more sponsors and no vote'); pg.click('[data-lv=hearings]'); pg.wait_for_selector('#lawsBody h4'); today = pg.evaluate("new Date().toLocaleDateString('en-CA', {timeZone:'America/New_York'})")
        ok(pg.locator('#lawsBody ul.bills > li').count() == sum(m[0] >= today for m in HR), f'{pg.locator("#lawsBody ul.bills > li").count()} meetings on the calendar')
    # 8. phones: nothing runs off the side
    for w in (320, 360, 390):
        q = page(w, 780, True)
        for h, sel in (('view=cb&place=cb:412', '.plain'), ('view=ed&find=' + quote('cc:28~blank,ge,24~k:311_heat,ge,20'), '.fres'), ('laws=cc:bill:' + quote('Int 0900-2026'), '#lawsBody')):
            q.goto('about:blank'); q.goto(U + '#' + h); q.wait_for_selector(sel, timeout=40000); q.wait_for_timeout(400); over = q.evaluate("document.documentElement.scrollWidth - innerWidth"); ok(over <= 0, f'{w} px wide, {h[:12]}: {over} px over the edge')
        if SH and w == 390: q.goto('about:blank'); q.goto(U + '#view=cb&place=cb:412'); q.wait_for_selector('.plain'); q.wait_for_timeout(900); q.screenshot(path=f'{SH}/phone.png')
    ok(not errs, f'no script errors {errs[:3]}')
print(f'{n} checks, {bad} failed'); sys.exit(bool(bad))
