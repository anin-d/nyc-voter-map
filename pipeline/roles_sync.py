"""Who sits on which committee, who leads what, and when each member can last run. Runs every night after laws_sync.py.

City Council     Legistar API office records (committees, titles, and every past term, which the term limit is worked out from)
State Assembly   each member's own committee page on nyassembly.gov, and nyassembly.gov/comm for subcommittee and task force chairs
State Senate     Open Legislation API, /committees
U.S. House       github.com/unitedstates/congress-legislators, the public domain file built from the Clerk's lists
Leadership titles no API carries, each with its source: pipeline/ref/leadership.json

Council term limits, City Charter sections 25 and 1138: two full terms in a row, then at least one full term out. Two back to back
two year terms count as one full term (Local Law 27 of 2002); one alone, or part of a term, doesn't count.
State and federal seats have no term limit.
Out: <folder>/roles.json. A chamber that doesn't answer, or answers with far fewer seats than last time, keeps what it had.
Run: LEGISTAR_TOKEN=... OPENLEG_KEY=... python3 pipeline/roles_sync.py live/laws
"""
import datetime as dt, html, json, os, re, sys, time, unicodedata, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from laws_sync import get, secret, tidy, day, title_case, LEG, OL, ROOT
NYASM = os.environ.get('NYASM_BASE', 'https://nyassembly.gov'); GH = os.environ.get('CONGRESS_BASE', 'https://raw.githubusercontent.com/unitedstates/congress-legislators/main')
REPS = json.load(open(f'{ROOT}/site/data/reps.json')); LEAD = json.load(open(f'{ROOT}/pipeline/ref/leadership.json'))
plain = lambda s: re.sub(r'[^a-z ]', '', unicodedata.normalize('NFD', s.lower()).encode('ascii', 'ignore').decode()).split()
def same(a, b):
    a, b = ([w for w in plain(x) if w not in ('jr', 'sr', 'ii', 'iii') and len(w) > 1] for x in (a, b)); return bool(a and b) and a[-1] == b[-1] and (a[0][:3] == b[0][:3] or a[0][0] == b[0][0] and len(a) > 2)
def page(url, tries=5):
    for n in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'opennyc.us nightly sync'}), timeout=60) as r: return r.read().decode('utf-8', 'replace')
        except Exception as e:
            if n == tries - 1: raise SystemExit(f'{url} did not answer: {type(e).__name__}')
            time.sleep(2 ** n)
def holder(lvl, d, today):
    r = REPS[lvl][str(d)]; n = r.get('next_term') or {}
    return (n['winner'], True) if n.get('new') and today >= n['starts'] else (r['name'], False)
short = lambda b: re.sub(r'^((Standing )?Committee (on|to) |Subcommittee on |Caucus - |Task Force to )', lambda m: m[0] if 'to ' in m[0] else '', tidy(b).replace('Bi-sexual', 'Bisexual'))

# ---------- term limits ----------
BLOCKS = [('2010-01-01', '2013-12-31'), ('2014-01-01', '2017-12-31'), ('2018-01-01', '2021-12-31'), (('2022-01-01', '2023-12-31'), ('2024-01-01', '2025-12-31')), ('2026-01-01', '2029-12-31'), ('2030-01-01', '2033-12-31'), ('2034-01-01', '2037-12-31')]
def term_limit(spans, today):
    """spans: [(start, end)] of service. Returns (first day of this unbroken service, year of the last election they may win or None, last day they can hold the seat)"""
    near = lambda s, t: abs((dt.date.fromisoformat(s) - dt.date.fromisoformat(t)).days) <= 21      # members are sworn in within days of January 1
    S = sorted(spans); run = []
    for s, e in S:
        if run and dt.date.fromisoformat(s) <= dt.date.fromisoformat(run[-1][1]) + dt.timedelta(days=45): run[-1] = (run[-1][0], max(run[-1][1], e))
        else: run.append((s, e))
    s0, e0 = run[-1]
    if e0 < today: raise SystemExit('not serving today')
    held = lambda a, b: (s0 <= a or near(s0, a))          # still in office now, so any term that began after they did was held in full
    n = 0
    for b in BLOCKS:
        a, z = (b[0][0], b[1][1]) if isinstance(b[0], tuple) else b
        n += held(a, z)
        if n == 2: return s0, int(z[:4]) if int(z[:4]) >= int(today[:4]) else None, z
    raise SystemExit('term limit table needs more years')

# ---------- the four bodies ----------
def council(today):
    key = {'token': secret('LEGISTAR_TOKEN')}; pause = float(os.environ.get('LEGISTAR_PAUSE', .4))
    def every(path, **q):
        out = []
        while True:
            x = get(LEG, path, {'$top': 1000, '$skip': len(out), **q}, key); out += x; time.sleep(pause)
            if len(x) < 1000: return out
    B = {b['BodyId']: b for b in every('/bodies')}
    now = every('/officerecords', **{'$filter': f"OfficeRecordEndDate ge datetime'{today}' and OfficeRecordStartDate le datetime'{today}'", '$orderby': 'OfficeRecordId'})
    main = next(i for i, b in B.items() if b['BodyName'] == 'City Council')
    ever = every('/officerecords', **{'$filter': f'OfficeRecordBodyId eq {main}', '$orderby': 'OfficeRecordId'})
    out = {}
    for d in REPS['cc']:
        if REPS['cc'][d].get('vacant'): continue
        name, _ = holder('cc', d, today); ids = {r['OfficeRecordPersonId'] for r in now if r['OfficeRecordBodyId'] == main and same(r['OfficeRecordFullName'], name)}
        if len(ids) != 1: print(f'Council {d}: {len(ids)} matches for {name}'); continue
        pid = ids.pop(); mine = [r for r in now if r['OfficeRecordPersonId'] == pid]; com, cau, title = {}, [], ''
        for r in mine:
            b, t = tidy(r['OfficeRecordBodyName']), tidy(r['OfficeRecordTitle'] or '')
            if r['OfficeRecordBodyId'] == main: title = t if t not in ('Council Member', 'Member') else ''; continue
            if not B.get(r['OfficeRecordBodyId'], {}).get('BodyActiveFlag') or re.search(r'Whole|Delegation|Conference', b): continue
            role = {'chairperson': 'Chair', 'co-chair': 'Co-chair', 'vice chair': 'Vice chair', 'vice co-chair': 'Vice co-chair'}.get(t.lower(), 'Member')
            if 'Caucus' in b: cau.append([short(b), role])
            elif com.get(short(b), 'Member') == 'Member': com[short(b)] = role
        spans = [(day(r['OfficeRecordStartDate']), day(r['OfficeRecordEndDate'])) for r in ever if r['OfficeRecordPersonId'] == pid]
        since, limit, last = term_limit(spans, today)
        out[d] = {'name': name, 'title': re.sub(r'^The ', '', title), 'com': sorted(([k, v] for k, v in com.items()), key=lambda x: (x[1] == 'Member', x[0])), 'cau': sorted(cau), 'since': since, 'limit': limit}
    return out
def assembly(today):
    out = {}
    for d, r in REPS['ad'].items():
        if r.get('vacant'): continue
        name, new = holder('ad', d, today); url = r['url'] if not new else f"{NYASM}/mem/{'-'.join(re.sub(r'[^A-Za-z ]', '', unicodedata.normalize('NFD', name)).split())}"
        try: h = page(url.replace('https://nyassembly.gov', NYASM) + '/comm/', 2 if new else 5)
        except SystemExit:
            if new: continue           # a new member's page can take a few weeks to appear
            raise
        time.sleep(.3); L = [tidy(html.unescape(x)) for x in re.findall(r'<strong>(.*?)</strong>\s*<a class="comm-mem-link"', h, re.S)]; com, cau = [], []
        for x in L:
            role, _, b = x.partition(','); b = tidy(b); role = role.strip()
            (com if re.match('Committee on |Subcommittee on ', b) or 'Commission' in b else cau).append([b if b.startswith('Subcommittee on ') else short(b), {'Chair': 'Chair', 'Co-Chair': 'Co-chair', 'Member': 'Member'}.get(role, role)])
        if L: out[d] = {'name': name, 'com': com, 'cau': cau}
    # subcommittees and task forces are only on the Assembly's own list of chairs
    h = page(f'{NYASM}/comm/'); w = lambda t: ' '.join(plain(re.sub(r'Task Force( on)?|Subcommittee on', '', t.replace('&', 'and')))); kind = ''; found = 0
    for m in re.finditer(r'<h\d[^>]*>(.*?)</h\d>|class="comm-title">\s*<a[^>]*>(.*?)</a>(.*?)(?=class="comm-title"|<h\d|$)', h, re.S):
        if m[1]: kind = tidy(html.unescape(re.sub(r'<[^>]+>', '', m[1]))); continue
        c = re.search(r'<strong>(Chair|Co-Chair)</strong>.*?<a[^>]*>(.*?)</a>', m[3], re.S); b = tidy(html.unescape(m[2]))
        if not c or kind not in ('Subcommittees', 'Task Forces and Other Entities'): continue
        who = tidy(html.unescape(c[2])); role = c[1].replace('-C', '-c'); found += 1
        for x in out.values():
            if not same(who, x['name']): continue
            L = x['com' if kind == 'Subcommittees' else 'cau']; y = next((y for y in L if w(y[0]) == w(b)), None)
            if y: y[1] = role
            else: L.append([f'Subcommittee on {b}' if L is x['com'] else b if re.search('Task Force|Caucus', b) else f'Task Force on {b}', role])
    if not found: print('::warning::no subcommittee chairs on the Assembly list, its page may have changed')
    for x in out.values(): x['com'].sort(key=lambda x: (x[1] == 'Member', x[0])); x['cau'].sort(key=lambda x: (x[1] == 'Member', x[0]))
    return out
def senate(today):
    y = int(today[:4]); s = y - (y % 2 == 0); R = get(OL, f'/committees/{s}/senate', {'full': 'true', 'limit': 1000}, {'key': secret('OPENLEG_KEY')})['result']['items']; out = {}
    for c in R:
        for m in c['committeeMembers']['items']:
            d = str(m['districtCode'])
            if d not in REPS['sd']: continue
            name, _ = holder('sd', d, today)
            if not same(m['fullName'], name): print(f"Senate {d}: the list says {m['fullName']}, the site says {name}"); continue
            out.setdefault(d, {'name': name, 'com': [], 'cau': []})['com'].append([re.sub(r' (And|Of|The) ', lambda m: m[0].lower(), c['name']), {'CHAIR_PERSON': 'Chair', 'VICE_CHAIR': 'Vice chair', 'RANK_MEMBER': 'Ranking member'}.get(m['title'], 'Member')])
    for x in out.values(): x['com'].sort(key=lambda x: (x[1] == 'Member', x[0]))
    return out
def house(today):
    import yaml
    Y = lambda f: yaml.load(page(f'{GH}/{f}.yaml'), Loader=getattr(yaml, 'CSafeLoader', yaml.SafeLoader)); C, M, P = Y('committees-current'), Y('committee-membership-current'), Y('legislators-current'); names = {}
    for c in C:
        names[c['thomas_id']] = c['name']
        for s in c.get('subcommittees', []): names[c['thomas_id'] + s['thomas_id']] = (c['name'], s['name'])
    out = {}
    for p in P:
        t = p['terms'][-1]
        if t['type'] != 'rep' or t['state'] != 'NY' or str(t['district']) not in REPS['cd']: continue
        d = str(t['district']); name, _ = holder('cd', d, today); full = p['name'].get('official_full') or f"{p['name']['first']} {p['name']['last']}"
        if not same(full, name): print(f'House {d}: the file says {full}, the site says {name}'); continue
        com = []; bio = p['id']['bioguide']
        for cid, L in M.items():
            m = next((m for m in L if m.get('bioguide') == bio), None)
            if not m or cid not in names: continue
            t = m.get('title') or 'Member'; role = {'Chairman': 'Chair', 'Chair': 'Chair', 'Ranking Member': 'Ranking member', 'Vice Chair': 'Vice chair', 'Vice Ranking Member': 'Vice ranking member', 'Ex Officio': 'Member'}.get(t, t); n = names[cid]
            if isinstance(n, tuple):
                if role != 'Member': com.append([f'Subcommittee on {n[1]}', role])
            else: com.append([re.sub(r'^(House |Joint |United States )?(Permanent Select |Select )?Committee on (the )?', '', n), role])
        lead = [l['title'] for l in p.get('leadership_roles', []) if l.get('chamber') == 'house' and l['start'] <= today and l.get('end', '9') > today]
        out[d] = {'name': name, 'title': lead[-1] if lead else '', 'com': sorted(com, key=lambda x: (x[1] == 'Member', x[0])), 'cau': []}
    return out

def main():
    folder = sys.argv[1] if len(sys.argv) > 1 else f'{ROOT}/out/laws'; os.makedirs(folder, exist_ok=True)
    now = dt.datetime.fromisoformat(os.environ['LAWS_NOW']) if os.environ.get('LAWS_NOW') else dt.datetime.now(dt.timezone.utc); today = os.environ.get('ROLES_DAY') or (now - dt.timedelta(hours=5)).date().isoformat()
    p = f'{folder}/roles.json'; old = json.load(open(p)) if os.path.exists(p) else {}; new = {'updated': dict(old.get('updated', {}))}
    turnover = today[5:] <= '03-31' and int(today[:4]) % 2 == 1      # January to March after an election, lists start short and fill up
    for lvl, fn, need in (('cc', council, 'LEGISTAR_TOKEN'), ('ad', assembly, None), ('sd', senate, 'OPENLEG_KEY'), ('cd', house, None)):
        if need and not secret(need): new[lvl] = old.get(lvl, {}); continue
        try:
            x = fn(today); seats = sum(not r.get('vacant') for r in REPS[lvl].values()); floor = 0 if turnover and lvl != 'cc' else seats * .85
            if len(x) < floor: raise SystemExit(f'only {len(x)} of {seats} seats answered')
            for d, L in LEAD.get(lvl, {}).items():
                for t in L:
                    if t['from'] <= today < t.get('to', '9999') and (d not in x or same(t['name'], x[d]['name'])): x.setdefault(d, {'name': t['name'], 'com': [], 'cau': []})['title'] = t['title']
            new[lvl] = x; new['updated'][lvl] = now.isoformat(timespec='minutes')
            print(f"{lvl}: {len(x)} of {seats} seats, {sum(len(v['com']) for v in x.values())} committee seats, {sum(r in ('Chair', 'Co-chair') for v in x.values() for _, r in v['com'])} chairs, {sum(bool(v.get('title')) for v in x.values())} titles")
        except SystemExit as e: new[lvl] = old.get(lvl, {}); print(f'::warning::{lvl} committees not updated, keeping the last list. {e}')
        except Exception as e: new[lvl] = old.get(lvl, {}); print(f'::warning::{lvl} committees not updated, keeping the last list. {type(e).__name__}')
    new['city'] = {k: v for k, v in LEAD['city'].items() if k != 'note'}
    json.dump(new, open(p + '.new', 'w'), separators=(',', ':'), ensure_ascii=False); os.replace(p + '.new', p)
if __name__ == '__main__': main()
