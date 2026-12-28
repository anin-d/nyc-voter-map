"""Ranked lists, what stands out, term limits, committees and plain questions, checked on the page against answers worked out here.
Serve the site first, then: python3 tests/simple_check.py [url] [folder for pictures]"""
import json, os, re, sys
from collections import defaultdict
from urllib.parse import quote
from playwright.sync_api import sync_playwright
U = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8000/'; SH = sys.argv[2] if len(sys.argv) > 2 else None
S = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'site'); J = lambda f: json.load(open(f'{S}/{f}')); bad = n = 0
def ok(good, text, quiet=False):
    global bad, n; n += 1; bad += not good
    if not good or not quiet: print('PASS' if good else 'FAIL', text)
EN = J('data/enroll.json')['ed']; DO = J('data/doors.json'); CO = J('data/conditions.json'); H = J('data/history.json')['rows']; M = J('data/districts.topo.json')['members']; REPS = J('data/reps.json')
R = J('live/laws/roles.json') if os.path.exists(f'{S}/live/laws/roles.json') else J('data/roles.json')
F = {f: i for i, f in enumerate(DO['fields'])}; K = {f: i for i, f in enumerate(CO['fields'])}; LV = {'cc': 0, 'ad': 1, 'sd': 2, 'cd': 3, 'boro': 4}
HU = {'311_heat', '311_housing', 'hpd_c', 'evict_evict'}
def column(m, lvl):   # one number for every place, straight from the raw files
    G = defaultdict(list)
    for e, x in M.items(): G[e if lvl == 'ed' else str(x[LV[lvl]])].append(e)
    out = {}
    for g, E in G.items():
        reg = [sum(EN[e][i] for e in E if e in EN) for i in range(7)]; d = [sum(DO['ed'][e][i] for e in E if e in DO['ed']) for i in range(9)]
        if m == 'h:3:t': r = H.get(lvl, {}).get(g); r = r and r[3]; v = r[0] / r[2] * 100 if r and r[2] else None
        elif m in ('dem', 'rep', 'blank'): v = reg[{'dem': 0, 'rep': 1, 'blank': 5}[m]] / reg[6] * 100 if reg[6] >= 25 else None
        elif m == 'f:pnycha': v = d[F['nycha']] / d[F['units']] * 100 if d[F['units']] >= 20 else None
        else: k = m[2:]; den = d[F['hu20' if k in HU else 'pop20']]; v = sum(CO['ed'][e][K[k]] for e in E if e in CO['ed']) / den * 1000 if den >= (100 if k in HU else 200) else None
        if v is not None: out[g] = v
    return out, G
def ranked(m, op, lvl, top, within=None):
    V, G = column(m, lvl)
    ids = [g for g in V if (lvl != 'ed' or EN.get(g, [0] * 7)[6] >= 150) and (not within or str(M[g][LV[within[0]]]) == within[1])]
    return sorted(ids, key=lambda g: -V[g] if op == 'ge' else V[g])[:top], V
num = lambda t: float(re.sub(r'[^\d.\-]', '', t) or 'nan')
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    def page(w=1300, h=900, phone=False, day=None):
        cx = b.new_context(viewport={'width': w, 'height': h}, has_touch=phone, is_mobile=phone); pg = cx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); pg.route('**/*', lambda r: r.continue_() if r.request.url.startswith(U) else r.abort())
        if day: pg.clock.set_fixed_time(day)
        return pg
    pg = page()
    def go(q, sel, pg=pg): pg.goto('about:blank'); pg.goto(U + ('#' + q if q else '')); pg.wait_for_selector(sel, timeout=40000); pg.wait_for_timeout(350)
    # 1. ranked lists, same order and same numbers
    for m, op, lvl, top, w in (('h:3:t', 'le', 'cc', 10, None), ('k:311_heat', 'ge', 'cc', 10, None), ('k:evict_evict', 'ge', 'ad', 10, None), ('k:nypd_violent', 'ge', 'sd', 5, None), ('blank', 'ge', 'ed', 25, ('cc', '28')), ('k:311_rodent', 'ge', 'ed', 25, ('boro', 'Queens')), ('h:3:t', 'le', 'ed', 50, ('ad', '29'))):
        ids, V = ranked(m, op, lvl, top, w) if not (m[0] == 'h' and lvl == 'ed') else (None, None)
        go(f'view={lvl}&find=' + quote(f"{':'.join(w) if w else ''}~top{top}~{m},{op}"), '.flist'); got = [x.get_attribute('data-fid') for x in pg.locator('[data-fid]').all()]; txt = pg.locator('[data-fid]').all_inner_texts(); vals = [num(re.sub(r'\s', '', t.split('\n')[-1])) for t in txt]
        if ids is None: ok(len(got) == top and vals == sorted(vals), f'{m} {lvl} in {w}: {len(got)} places in order, {vals[0]} to {vals[-1]}'); continue
        ok(len(got) == len(ids) and all(abs(V[g] - V[i]) < 1e-9 for g, i in zip(got, ids)) and all(abs(v - V[g]) <= .0501 + (V[g] >= 100) * .5 for v, g in zip(vals, got)), f'{m} {op} {lvl} in {w}: first {got[:3]} {vals[:3]}, files say {ids[:3]} {[round(V[i], 1) for i in ids[:3]]}')
    if SH: pg.screenshot(path=f'{SH}/ranked.png')
    # 2. two things at once: the average of the two ranks
    A, B = column('blank', 'cc')[0], column('k:311_heat', 'cc')[0]; rk = lambda V: {g: sum(x > V[g] for x in V.values()) for g in V}; a, c = rk(A), rk(B); want = sorted(A, key=lambda g: a[g] + c[g]); go('view=cc&find=' + quote('~top10~blank,ge~k:311_heat,ge'), '.flist')
    got = [x.get_attribute('data-fid') for x in pg.locator('[data-fid]').all()]; ok([a[g] + c[g] for g in got] == [a[g] + c[g] for g in want[:10]], f'two things together: {got}')
    pg.click('#fDrop'); pg.wait_for_timeout(600); ok('k%3A311' not in pg.url and '311_heat' not in pg.url, 'the second thing can be dropped'); pg.click('#fMode'); pg.wait_for_selector('.rule'); ok('top' not in pg.url.split('find=')[1], 'exact numbers are still there')
    # 3. what stands out, every council district
    COL = {m: column(m, 'cc')[0] for m in ('h:3:t', 'blank', 'f:pnycha', 'k:311_heat', 'k:hpd_c', 'k:evict_evict', 'k:311_rodent', 'k:311_trash', 'k:311_noise', 'k:311_parking', 'k:311_homeless', 'k:nypd_violent', 'k:nypd_property')}; seen = wrong = few = 0; words = {'': 1}
    for d in range(1, 52):
        go(f'view=cc&place=cc:{d}', '.so' if d > 1 else '#stand h3'); pg.wait_for_selector('#stand h3'); L = pg.locator('.so'); few += L.count() < 3 or L.count() > 4
        for i in range(L.count()):
            m = L.nth(i).get_attribute('data-so'); t = L.nth(i).inner_text(); r = int((re.match(r'(\d+)', t) or [0, 1])[1])
            if m not in COL: continue
            V = COL[m]; low = re.search(r'(?i)lowest|fewest', t); w = 1 + sum(x < V[str(d)] if low else x > V[str(d)] for x in V.values()); seen += 1
            if w != r: wrong += 1; print('   ', d, m, t, 'files say', w)
    ok(seen > 60 and not wrong, f'what stands out: {seen} ranks checked in 51 council districts, {wrong} differ'); ok(few < 6, f'{few} districts show fewer than three or more than four')
    # 4. terms, committees and titles for every seat
    for k, day in (('cc', None), ('ad', None), ('sd', None), ('cd', None)):
        go(f'laws={k}:people', '.people'); seats = {d: r for d, r in REPS[k].items() if not r.get('vacant')}; rows = pg.locator('.people > li').all_inner_texts(); ok(len(rows) == len(seats), f'{k}: {len(rows)} people for {len(seats)} filled seats')
        miss = [d for d, r in seats.items() if not any(r['name'] in t and re.search(rf'District {d}\b', t) for t in rows)]; ok(not miss, f'{k}: every name is listed {miss}')
        chairs = [(d, c[0]) for d, x in R[k].items() if d in seats and x['name'] == seats[d]['name'] for c in x['com'] if c[1] == 'Chair']; gone = [(d, c) for d, c in chairs if not any(seats[d]['name'] in t and c in t and 'Chairs' in t for t in rows)]; ok(not gone, f'{k}: {len(chairs)} chairs shown {gone[:4]}')
    go('laws=cc:people', '.people'); T = {re.search(r'District (\d+)', t)[1]: t for t in pg.locator('.people > li').all_inner_texts()}; lim = {d: x['limit'] for d, x in R['cc'].items()}
    ok(all(('Term limited.' in T[d]) == (l == 2029) and (l == 2029 or str(l) in T[d]) for d, l in lim.items()), 'council term limits read right for all 51'); ok(f"{sum(l == 2029 for l in lim.values())} members are term limited" in pg.inner_text('.lead'), f"{sum(l == 2029 for l in lim.values())} term limited in 2029")
    import datetime as dt, zoneinfo; day = dt.datetime.fromisoformat(R['updated']['cc']).astimezone(zoneinfo.ZoneInfo('America/New_York')); ok(f'Updated {day:%b} {day.day}, {day.year}' in pg.inner_text('#lawsBody'), f'the update date is New York time, {day:%b %d}')
    pg.select_option('#pFil', 'out'); pg.wait_for_timeout(200); ok(pg.locator('.people > li').count() == sum(l == 2029 for l in lim.values()), 'the term limited filter')
    com = 'Housing and Buildings'; go('laws=' + quote(f'cc:people:c-{com}'), '.people'); want = [d for d, x in R['cc'].items() if any(c[0] == com for c in x['com'])]; t = pg.locator('.people > li').all_inner_texts(); ok(len(t) == len(want) and 'Chair' in t[0], f'{com}: {len(t)} members, chair first')
    for d in ('27', '28', '1', '51'):
        go(f'view=cc&place=cc:{d}', '.rep .term'); t = pg.inner_text('.rep'); ok(('Term limited' in t) == (lim[d] == 2029) and REPS['cc'][d]['name'] in t, f'council {d} card: {pg.inner_text(".rep .term")}')
        pg.click('.repmore summary'); ok(pg.locator('.repmore li').count() == len(R['cc'][d]['com']), f'council {d}: {len(R["cc"][d]["com"])} committees', True)
    # 5. plain questions give the right answer first
    top = lambda: pg.locator('#qList .opt').first.inner_text().replace('\n', ' ')
    go('', '.welcome'); pg.click('#q'); pg.fill('#q', 'a'); pg.wait_for_timeout(1500)
    for q, want in (('low turnout in council 28', 'Lowest turnout in November 2026 in City Council District 28'), ('term limits', 'term limited'), ('who chairs housing', 'Housing and Buildings committee'), ('most evictions in the bronx', 'Most evictions in the Bronx'), ('rats', 'Most rat and mouse complaints'), ('hearings', 'Council hearings'), ('evictions in astoria', 'Most evictions around Astoria'), ('council 28', 'City Council District 28'), ('renters with heat problems', 'heat and hot water')):
        pg.fill('#q', ''); pg.fill('#q', q); pg.wait_for_timeout(300); ok(want.lower() in top().lower(), f'{q!r} gives {top()!r}')
    pg.fill('#q', 'low turnout in council 28'); pg.wait_for_timeout(300); pg.press('#q', 'Enter'); pg.wait_for_selector('.flist'); ok(all(M[x.get_attribute('data-fid')][0] == 28 for x in pg.locator('[data-fid]').all()), 'and the list stays inside Council 28')
    # 6. phones: the answer first, the map one tap away, nothing off the side
    for w in (320, 360, 390):
        ph = page(w, 800, True)
        for q, sel in (('', '.welcome'), ('view=cc&place=cc:28', '.so'), ('view=cc&find=' + quote('~top10~h:3:t,le'), '.flist'), ('view=cc&find=' + quote('~top10~blank,ge~k:311_heat,ge'), '.flist'), ('laws=cc:people', '.people'), ('view=sd&place=sd:29', '.rep')):
            go(q, sel, ph); over = ph.evaluate("Math.max(document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll('dialog[open] .dlg-body, #sheetBody')].map(e => e.scrollWidth - e.clientWidth))"); ok(over <= 1, f'{w} px, {q[:22] or "start"}: {over} px over', True)
        go('', '.welcome', ph); ok(ph.evaluate("document.querySelector('#useLoc').getBoundingClientRect().bottom < innerHeight"), f'{w} px: the first button is on the first screen'); ph.click('#mapBtn'); ph.wait_for_timeout(700); ok(ph.evaluate("document.querySelector('#map').offsetHeight > innerHeight * .5") and ph.inner_text('#mapBtn') == 'Close map', f'{w} px: the map opens'); ph.click('#mapBtn'); ph.wait_for_timeout(400); ok(ph.evaluate("document.querySelector('#map').offsetHeight < innerHeight * .4"), f'{w} px: and closes')
    ok(not errs, f'no script errors {errs[:3]}')
print(f'{n} checks, {bad} failed'); sys.exit(bool(bad))
