"""Opens the real page and compares what it shows for the newest election with the certified figures.
Serve the site first (npm run serve), then: python3 tests/election_site_check.py [screenshot folder]
Reads audit/state_certified_2026_general.json, so it runs on a fresh clone."""
import json, re, sys
from playwright.sync_api import sync_playwright
SHOT = sys.argv[1] if len(sys.argv) > 1 else None
U = 'http://localhost:8000/'; E = json.load(open('site/data/results/2026-general.json')); R = json.load(open('site/data/reps.json'))
C = {c['id']: c for c in E['contests']}; bad = 0; n = 0
def ok(good, text):
    global bad, n; n += 1; bad += not good; print('PASS' if good else 'FAIL', text)
def total(c, name): return next(x['votes'] for x in c['candidates'] if x['name'] == name)
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    def page(date='2026-12-27T17:00:00Z', w=1300, h=850, dark=False):
        cx = b.new_context(viewport={'width': w, 'height': h}, color_scheme='dark' if dark else 'light', accept_downloads=True); pg = cx.new_page()
        pg.clock.set_fixed_time(date); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'ERR_' not in m.text and 'Failed to load' not in m.text else None)
        return pg
    def go(pg, h=''): pg.goto('about:blank'); pg.goto(U + h); pg.wait_for_selector('#loading', state='detached', timeout=60000); pg.wait_for_timeout(900); more(pg)
    def more(pg):
        if pg.get_attribute('#mapMore', 'aria-expanded') != 'true': pg.click('#mapMore')   # every map choice sits behind this one button
    def shot(pg, name): SHOT and pg.screenshot(path=f'{SHOT}/{name}.png')
    pg = page(); go(pg); t = pg.inner_text('body')
    ok('November 3' not in t, 'welcome screen has no upcoming election text'); shot(pg, 'welcome')
    pg.click('[data-fam="elections"]'); pg.wait_for_timeout(1500); card = pg.inner_text('#layerCard')
    ok('2,124,374 ballots citywide' in card and 'Hochul' in card, 'Elections opens on the November 2026 governor race'); shot(pg, 'elections')
    ok(re.search(r'76\.3%', card) and re.search(r'23\.5%', card), 'governor shares are 76.3% and 23.5% of 2,093,411 votes')
    # downloads from the page add up to the certified totals, at every level
    for lvl in ('cc', 'ad', 'sd', 'cd', 'boro', 'ed'):
        for cid in ('governor-lieutenant-governor-nyc', 'state-comptroller-nyc', 'attorney-general-nyc'):
            go(pg, f'#view={lvl}&color=r&e=2026-general&race={cid}&show=lead')
            with pg.expect_download() as d: pg.click('#resDl')
            rows = [x.split(',') for x in open(d.value.path(), encoding='utf-8-sig').read().strip().splitlines()]
            hd = rows[0]; hosted = [r for r in rows[1:] if not r[-1].startswith('reported')]
            good = sum(int(r[1]) for r in hosted) == C[cid]['ballots']
            for x in C[cid]['candidates']: good &= sum(int(r[hd.index(x['name'])]) for r in hosted) == x['votes']
            if lvl == 'boro': turn = {r[0]: r[-2] for r in rows[1:]}
            ok(good, f'{cid} by {lvl} downloads to the certified totals')
    cty = {'Bronx': (257425, 801380), 'Brooklyn': (677941, 1709695), 'Manhattan': (526942, 1190410), 'Queens': (522425, 1380472), 'Staten Island': (139641, 343426)}
    ok(turn == {k: f'{a / d * 100:.2f}' for k, (a, d) in cty.items()}, f'borough turnout equals certified ballots over the State Board roll {turn}')
    # every district race, on its own profile
    miss = []
    for c in E['contests']:
        lvl, d = c['scope']
        if lvl not in ('cc', 'ad', 'sd', 'cd'): continue
        pg.evaluate('h => { location.hash = h }', ''); go(pg, f'#view={lvl}&color=r&e=2026-general&race={c["id"]}&show=lead&place={lvl}:{d}')
        s = pg.inner_text('#sheet'); top = c['candidates'][0]; tot = sum(sum(r[1:]) for r in c['rows'].values())
        if f'{c["ballots"]:,} ballots' not in s or f'{top["votes"] / tot * 100:.1f}%' not in s: miss.append((lvl, d))
        r = R[lvl][str(d)]
        if r['name'] not in s: miss.append((lvl, d, 'rep'))
        if r.get('next_term', {}).get('new') and f'{r["next_term"]["winner"]} won this seat and takes office January' not in s: miss.append((lvl, d, 'winner note'))
        if r.get('role_2027') and r['role_2027'] not in s and not re.search(r'Chairs [^\n]*' + re.escape(re.sub('^Chair, Committee on ', '', r['role_2027']).split()[0]) + r'|^Speaker', s, re.M): miss.append((lvl, d, '2027 role'))
        if 'On the ballot' in s or 'Vacant' in s: miss.append((lvl, d, 'old text'))
        if (lvl, d) in (('cd', 7), ('sd', 12), ('ad', 36), ('cc', 3)): shot(pg, f'{lvl}{d}')
    ok(not miss, f'every district race profile shows the certified leader, ballots and representative {miss[:8]}')
    # the site moves to the winners when terms start
    for date, k, want in (('2026-12-31T17:00:00Z', 'ad:38', 'Jenifer Rajkumar'), ('2027-01-01T17:00:00Z', 'ad:38', 'David Orkin'), ('2027-01-02T17:00:00Z', 'cd:10', 'Daniel S. Goldman'), ('2027-01-03T18:00:00Z', 'cd:10', 'Brad Lander')):
        q = page(date); go(q, f'#view={k[:2]}&color=dem&place={k}'); nm = q.inner_text('#sheet .rep .name'); ok(nm.startswith(want), f'{date[:10]} {k}: {nm!r}')
        if date.startswith('2027-01-01'): shot(q, 'jan1')
    for v in ('share', 'h2h', 'turnout', 'ballots'): go(pg, f'#view=ed&color=r&e=2026-general&race=governor-lieutenant-governor-nyc&show={v}'); (v == 'turnout') and (shot(pg, 'turnout_ed'), ok('registered on November 1, 2026' in pg.inner_text('#layerCard'), 'turnout names the November 1 roll'))
    for e in ('2024-general', '2025-primary', '2025-general', '2026-primary'):
        go(pg, f'#view=ed&color=r&e={e}'); ok('ballots citywide' in pg.inner_text('#layerCard'), f'{e} still loads by election district')
    go(pg, '#view=cc&color=dem&place=cc:28'); pg.click('[data-tab=elections]:visible'); pg.wait_for_timeout(2500); s = pg.inner_text('#racesBox')
    ok(s.lower().startswith('nov 2026 general'), 'recent races list the newest first'); shot(pg, 'races')
    go(pg); pg.click('#aboutBtn'); pg.wait_for_timeout(500); shot(pg, 'about')
    q = page(w=390, h=844, dark=True); go(q, '#view=cc&color=r&e=2026-general'); shot(q, 'phone_dark'); ok(q.evaluate('document.documentElement.scrollWidth') <= 390, 'no sideways scroll on a phone')
    ok(not errs, f'no script errors {errs[:3]}')
print(n, 'checks,', bad, 'failed'); sys.exit(bool(bad))
