"""Things a visitor would notice, checked on the real page at laptop and phone size.
Serve the site first (npm run serve), then: python3 tests/ux_check.py [url]"""
import gzip, json, os, re, sys
from playwright.sync_api import sync_playwright
U = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8000/'
SITE = os.path.join(os.path.dirname(__file__), '..', 'site'); bad = n = 0
def ok(good, text):
    global bad, n; n += 1; bad += not good; print('PASS' if good else 'FAIL', text)
GEO = {'features': [{'geometry': {'coordinates': [-73.8067, 40.7027]}, 'properties': {'label': '90-15 SUTPHIN BOULEVARD, Jamaica, NY, USA', 'name': '90-15 SUTPHIN BOULEVARD', 'postalcode': '11435', 'borough': 'Queens'}}]}
OVER = """()=>{const r=[...document.querySelectorAll('.lbl:not(.sel):not(.cmp)')].filter(e=>!e.querySelector('.pin')).map(e=>e.getBoundingClientRect());let c=0;for(let i=0;i<r.length;i++)for(let j=i+1;j<r.length;j++){const w=Math.min(r[i].right,r[j].right)-Math.max(r[i].left,r[j].left),h=Math.min(r[i].bottom,r[j].bottom)-Math.max(r[i].top,r[j].top)-5;if(w>4&&h>3)c++}return [r.length,c]}"""
CLEAR = """()=>['.leaflet-control-zoom-in','.leaflet-control-zoom-out'].every(s=>{const e=document.querySelector(s),r=e.getBoundingClientRect(),t=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return t===e||e.contains(t)})"""
SMALL = """()=>[...document.querySelectorAll('button,a,select,summary')].filter(e=>e.offsetParent&&!e.closest('p,.prose,.leaflet-control-attribution')).map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.width),Math.round(r.height),(e.innerText||e.id).trim().slice(0,20)]}).filter(r=>r[0]&&(r[0]<24||r[1]<24))"""
with sync_playwright() as p:
    b = p.chromium.launch()
    for name, w, h in (('laptop', 1300, 850), ('phone', 390, 844)):
        cx = b.new_context(viewport={'width': w, 'height': h}, has_touch=w < 500, is_mobile=w < 500); pg = cx.new_page(); errs = []; drop = set(); got = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        def route(r):
            u = r.request.url; f = u.split('/data/')[-1]
            if not u.startswith(U): return r.fulfill(json=GEO, headers={'access-control-allow-origin': '*'}) if 'geosearch' in u else r.abort()
            if f in drop: drop.discard(f); return r.abort()
            got.append(u); r.continue_()
        pg.route('**/*', route)
        pg.add_init_script("window.__cls=0;new PerformanceObserver(l=>{for(const e of l.getEntries())if(!e.hadRecentInput)__cls+=e.value}).observe({type:'layout-shift',buffered:true})")
        rest = lambda ms=900: pg.wait_for_timeout(ms)
        def go(q=''): pg.goto('about:blank'); pg.goto(U + q); pg.wait_for_selector('#loading', state='detached'); rest()
        def fam(k):   # the map's own choices sit behind one button, and on a phone behind the map
            if w < 500 and not pg.evaluate("document.body.classList.contains('map-open')"): pg.click('#mapBtn'); rest(500)
            if pg.get_attribute('#mapMore', 'aria-expanded') != 'true': pg.click('#mapMore')
            pg.click(f'[data-fam="{k}"]')
        name_ = lambda: pg.inner_text('#sheetHead .sheet-title') if pg.locator('#sheetHead .sheet-title').count() else ''
        def openmap():
            if w < 500: pg.click('#mapBtn'); rest(700)
        go(); ok(pg.evaluate('__cls') < .1, f'{name}: nothing jumps while loading ({pg.evaluate("__cls"):.3f})')
        openmap(); ok(pg.evaluate(CLEAR), f'{name}: both zoom buttons can be pressed'); lab = pg.evaluate(OVER); ok(lab[0] > 25 and not lab[1], f'{name}: {lab[0]} labels, {lab[1]} overlap')
        ok(not [x for x in got if 'googleapis' in x], f'{name}: no outside font server')
        for q in ('#view=cc&color=r&e=2026-general', '#view=cc&color=c:reg&place=cc:28', '#view=ad&color=dem&cmp=30,31,32'):
            go(q); openmap(); ok(pg.evaluate(CLEAR) and pg.evaluate(OVER)[1] == 0 and not pg.evaluate(SMALL), f'{name}: {q[:44]} zoom, labels and button sizes {pg.evaluate(SMALL)[:3]}')
            ok(pg.evaluate('document.documentElement.scrollWidth') <= w, f'{name}: no sideways scroll')
        # Back and Forward walk through what the visitor did
        go(); pg.fill('#q', 'council 28'); rest(300); pg.keyboard.press('Enter'); rest(1500); a = name_()
        pg.fill('#q', 'council 31'); rest(300); pg.keyboard.press('Enter'); rest(1500); c = name_()
        fam('elections'); rest(1500)
        pg.go_back(); rest(1500); s1 = (name_(), pg.get_attribute('[data-fam="voters"]', 'aria-selected'))
        pg.go_back(); rest(1500); s2 = name_(); pg.go_back(); rest(1500); s3 = pg.inner_text('#sheetBody')[:12]; pg.go_forward(); rest(1500); s4 = name_()
        ok((a, c, s1, s2, s3, s4) == ('District 28', 'District 31', ('District 31', 'true'), 'District 28', 'Start with w', 'District 28'), f'{name}: Back and Forward {(a, c, s1, s2, s3, s4)}')
        # address
        go(); pg.fill('#q', '90-15 sutphin'); rest(1000); pg.keyboard.press('Enter'); rest(2200); t = pg.inner_text('#addrBlock')
        ok('90-15 Sutphin Boulevard, Jamaica, NY' in t and 'Nantasha Williams' in t and 'Election district 32009' in t, f'{name}: address shows representatives and districts')
        # a dropped connection can be tried again
        go(); drop.add('conditions.json'); fam('conditions'); rest(1200); first = pg.inner_text('#toast'); title = pg.inner_text('#layerTitle'); fam('conditions'); rest(1500)
        ok('try again' in first and title != 'Loading' and '311' in pg.inner_text('#layerTitle'), f'{name}: a failed load says so and works on the next try')
        go('#view=cc&color=dem'); drop.add('nyc.topo.json'); pg.evaluate("()=>0"); pg.select_option('#levelSel', 'ed'); rest(2500); ok('#view=ed' in pg.url and pg.evaluate('document.querySelector("#levelSel").value') == 'ed' or 'try again' in pg.inner_text('#toast').lower(), f'{name}: election districts load on demand')
        txt = pg.inner_text('body'); ok(w > 500 or 'Click' not in txt and 'left' not in pg.inner_text('.welcome'), f'{name}: wording fits the device')
        ok(not errs, f'{name}: no script errors {errs[:2]}'); cx.close()
    b.close()
start = ['index.html', 'styles.css', 'app.js', 'core.js', 'vendor/leaflet.css', 'vendor/leaflet.js', 'vendor/topojson-client.min.js', 'vendor/public-sans-latin-wght-normal.woff2'] + ['data/' + f for f in ('districts.topo.json', 'voters.json', 'hoods.json', 'reach.json', 'indicators.json', 'reps.json', 'results/elections.json')]
kb = sum(len(d) if f.endswith('woff2') else len(gzip.compress(d)) for f in start for d in [open(f'{SITE}/{f}', 'rb').read()]) / 1024
ok(kb < 520, f'the page opens with {kb:.0f} KB (budget 520)')
print(n, 'checks,', bad, 'failed'); sys.exit(bool(bad))
