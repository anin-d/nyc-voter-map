"""What lawmakers are doing, straight from the two official APIs. Runs every night in GitHub Actions; nothing here is typed by hand.

City Council: Legistar Web API (webapi.legistar.com/v1/nyc). Key: LEGISTAR_TOKEN, from council.nyc.gov/legislation/api
State Senate and Assembly: Open Legislation (legislation.nysenate.gov/api/3). Key: OPENLEG_KEY, from legislation.nysenate.gov
Out: <folder>/cc.json, ad_<session>.json, sd_<session>.json, index.json, and cc_cache.json (what the Council API already told us).
     cc_steps.json (what happened to each Council bill, by date) and hearings.json (Council meetings on the calendar).

Rules that came from reading how the APIs behave:
- The Council's firewall turns away machines that ask too much too fast. So: one question at a time with a pause, stop at the first
  refusal, keep what was learned, and carry on the next time.
- Legistar gives sponsors one bill at a time. Only sponsors of the bill's current version count, and the lead sponsor is the one
  with no sequence number. Files starting with T are drafts. Unchanged bills are reused, and a seventh of the open ones are asked again each night.
- A state bill replaced by its twin in the other house ("substituted") takes the twin's outcome.
- Reasons for missing a vote (medical, parental, bereavement) are never saved. A vote is yes, no, or neither.
Run: LEGISTAR_TOKEN=... OPENLEG_KEY=... python3 pipeline/laws_sync.py out/laws
"""
import datetime as dt, json, os, random, re, sys, time, urllib.error, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LEG = os.environ.get('LEGISTAR_BASE', 'https://webapi.legistar.com/v1/nyc'); OL = os.environ.get('OPENLEG_BASE', 'https://legislation.nysenate.gov/api/3')
TERM = '2026-01-01'   # this City Council term
SMALL = {'and', 'of', 'the', 'to', 'on', 'for', 'in', 'with'}

def get(base, path, params, key):
    """GET JSON. Never prints the address, because the key is part of it."""
    url = f'{base}{path}?{urllib.parse.urlencode({**params, **key})}'
    for n in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'opennyc.us nightly sync', 'Accept': 'application/json'}), timeout=90) as r: return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code not in (429, 500, 502, 503, 504) or n == 5:
                # their firewall answers with a page of its own; that page repeats the address, key included, so never print it
                wall = b'Access Denied' in e.read(4000)
                raise SystemExit(f'{path} answered {e.code}' + (': blocked by their firewall before the key was read' if wall else ': the key was refused' if e.code in (401, 403) else ''))
            time.sleep(float(e.headers.get('Retry-After') or 2 ** n) + random.random())
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as e:
            if n == 5: raise SystemExit(f'{path} did not answer: {type(e).__name__}')
            time.sleep(2 ** n + random.random())
# a key pasted with quote marks, spaces or a line break around it still works
secret = lambda name: os.environ.get(name, '').strip().strip('"\'“”').strip()
tidy = lambda s: ' '.join(s.split())
day = lambda s: (s or '')[:10] if (s or '') > '1900' else ''
def title_case(s): return ' '.join(w if i and w in SMALL else re.sub(r'(^|[-/])([a-z])', lambda m: m[1] + m[2].upper(), w) for i, w in enumerate(s.lower().split()))
class Index:
    def __init__(s): s.a, s.d = [], {}
    def __call__(s, k):
        if k not in s.d: s.d[k] = len(s.a); s.a.append(k)
        return s.d[k]
def save(folder, name, d, old_floor=True):
    p = f'{folder}/{name}'
    if old_floor and os.path.exists(p):
        was = len(json.load(open(p))['bills'])
        if len(d['bills']) < was * .95: raise SystemExit(f'{name}: {len(d["bills"])} bills, was {was}. Not saving.')
    json.dump(d, open(p + '.new', 'w'), separators=(',', ':'), ensure_ascii=False); os.replace(p + '.new', p)
    print(f'{name}: {len(d["bills"]):,} bills, {sum(b[4] == "l" for b in d["bills"]):,} became law')

# ---------- City Council ----------
CC_STATUS = {'Enacted': 'l', "Enacted (Mayor's Desk for Signature)": 'b', 'Vetoed': 'v', 'Withdrawn': 'x', 'Filed': 'x', 'Filed (End of Session)': 'x', 'Committee': 'c', 'Introduced': 'c',
             'Reported from Committee': 'h', 'Laid Over in Committee': 'h', 'General Orders Calendar': 'h', 'Approved': 'b', 'Adopted': 'b', 'Disapproved': 'x', 'Received, Ordered, Printed and Filed': 'x'}
# what a line in a bill's official history means in plain words. {b} is the committee. None: a line that repeats another one
STEP = {'Introduced by Council': 'Introduced', 'Referred to Comm by Council': 'Sent to committee', 'Re-referred to Committee by Council': 'Sent to another committee', 'Hearing Held by Committee': 'Hearing, {b}',
        'Hearing on P-C Item by Comm': 'Hearing, {b}', 'Laid Over by Committee': None, 'P-C Item Laid Over by Comm': None, 'Laid Over by Subcommittee': None, 'Amendment Proposed by Comm': None, 'Amended by Committee': 'Changed by the {b}',
        'Approved by Committee': 'Approved by the {b}', 'P-C Item Approved by Comm': 'Approved by the {b}', 'Approved by Subcommittee': 'Approved by the {b}', 'Approved by Council': 'Passed by the full Council', 'Sent to Mayor by Council': 'Sent to the mayor',
        'City Charter Rule Adopted': 'Became law without the mayor’s signature', 'Returned Unsigned by Mayor': None, 'Hearing Held by Mayor': 'Mayor held a hearing', 'Signed Into Law by Mayor': 'Signed by the mayor', 'Recved from Mayor by Council': None,
        'Vetoed by Mayor': 'Vetoed by the mayor', 'Bill Signing Scheduled by Mayor': None, 'Hearing Scheduled by Mayor Cancelled': None, 'Withdrawn': 'Withdrawn', 'Filed by Administration': 'Closed without passing', 'Filed by Council': 'Closed without passing', 'Filed (End of Session)': 'Closed at the end of the term'}
HEARD = {'Hearing Held by Committee', 'Hearing on P-C Item by Comm', 'Laid Over by Committee', 'P-C Item Laid Over by Comm', 'Laid Over by Subcommittee', 'Hearing Held by Subcommittee'}
def steps_of(H, new):
    out, seen = [], set()
    for h in sorted(H, key=lambda h: (day(h['MatterHistoryActionDate']), h['MatterHistoryId'])):
        a = tidy(h['MatterHistoryActionName'] or ''); b = tidy(h['MatterHistoryActionBodyName'] or '')
        if not a: continue
        if a not in STEP: new.add(a)
        t = STEP.get(a, a); k = (day(h['MatterHistoryActionDate']), t and t.format(b=b))
        if t and k not in seen: seen.add(k); out.append(list(k))
    # several things can happen on one day; the record lists them in the order they were typed in, so put them in the order they happen
    rank = lambda t: next((i for i, w in enumerate(('Introduced', 'Sent to committee', 'Sent to another', 'Hearing', 'Changed', 'Approved', 'Passed', 'Sent to the mayor')) if t.startswith(w)), 9)
    return sorted(out, key=lambda x: (x[0], rank(x[1])))
def steps(folder, now, ask, M):
    """Second pass, after the bills are safely saved: each bill's history, then the meeting calendar."""
    p = f'{folder}/cc_steps.json'; old = json.load(open(p)) if os.path.exists(p) else {}; S = old.get('bills', {}); at = old.get('at', {}); new = set(); n = 0
    def write(): json.dump({'updated': now.isoformat(timespec='minutes'), 'bills': S, 'at': at}, open(p + '.new', 'w'), separators=(',', ':'), ensure_ascii=False); os.replace(p + '.new', p)
    try:
        for m in M:
            i = m['MatterFile']; stamp = m['MatterLastModifiedUtc']
            if at.get(i) == stamp and i in S: continue
            H = ask(f"/matters/{m['MatterId']}/histories"); n += 1
            S[i] = {'s': steps_of(H, new), 'heard': any(h['MatterHistoryActionName'] in HEARD for h in H)}; at[i] = stamp
        live = {m['MatterFile'] for m in M}
        for i in [i for i in S if i not in live]: S.pop(i); at.pop(i, None)
    finally: write(); print(f'cc_steps.json: asked about {n:,} bills, have {len(S):,}')
    if new: print('History lines this script has not seen before, shown in the Council\'s own words:', sorted(new))
    today = (now - dt.timedelta(hours=5)).date().isoformat()
    E = ask('/events', **{'$filter': f"EventDate ge datetime'{today}'", '$orderby': 'EventDate', '$top': 1000}); out = []
    for e in E:
        if e['EventAgendaStatusName'] != 'Final' or re.search(r'defer|cancel|postpon', f"{e.get('EventTime')} {e.get('EventComment')}", re.I): continue
        I = ask(f"/events/{e['EventId']}/eventitems"); seen, items = set(), []
        for x in I:
            f, t = x.get('EventItemMatterFile'), tidy(x.get('EventItemMatterName') or x.get('EventItemTitle') or '').rstrip('.')
            if f and f not in seen: seen.add(f); items.append([f, t, x.get('EventItemMatterType') or ''])
        out.append([day(e['EventDate']), tidy(e.get('EventTime') or ''), tidy(e['EventBodyName']), tidy(e.get('EventLocation') or ''), e.get('EventInSiteURL') or '', tidy(e.get('EventComment') or ''), items])
    clock = lambda t: (lambda m: (int(m[1]) % 12 + 12 * (m[3].upper() == 'P')) * 60 + int(m[2]) if m else 0)(re.match(r'(\d+):(\d+)\s*([AP])', t, re.I))
    out.sort(key=lambda e: (e[0], clock(e[1]), e[2]))
    json.dump({'updated': now.isoformat(timespec='minutes'), 'meetings': out}, open(f'{folder}/hearings.json', 'w'), separators=(',', ':'), ensure_ascii=False)
    print(f'hearings.json: {len(out)} meetings on the calendar, {len(E) - len(out)} postponed or not final')
def council(folder, now):
    key = {'token': secret('LEGISTAR_TOKEN')}; pause = float(os.environ.get('LEGISTAR_PAUSE', .4))
    def ask(path, **q): time.sleep(pause); return get(LEG, path, q, key)
    cpath = f'{folder}/cc_cache.json'; cache = json.load(open(cpath)) if os.path.exists(cpath) else {}
    M, skip = [], 0
    while True:
        page = ask('/matters', **{'$filter': f"MatterTypeName eq 'Introduction' and MatterIntroDate ge datetime'{TERM}'", '$orderby': 'MatterId', '$top': 1000, '$skip': skip}); M += page; skip += 1000
        if len(page) < 1000: break
    M = [m for m in M if not m['MatterFile'].startswith('T')]
    if len({m['MatterId'] for m in M}) != len(M): raise SystemExit('Council: the same bill came back twice')
    def one(m):
        i, stamp = str(m['MatterId']), m['MatterLastModifiedUtc']; c = cache.get(i)
        if c and c['stamp'] == stamp and (m['MatterId'] % 7 != now.toordinal() % 7 or m['MatterStatusName'] == 'Enacted'): return i, c
        sp = [s for s in ask(f'/matters/{i}/sponsors') if s['MatterSponsorMatterVersion'] == m['MatterVersion'] and s.get('MatterSponsorName')]
        sp.sort(key=lambda s: s['MatterSponsorSequence'] or 0); votes = []
        # bills waiting for the mayor have been voted on but have no passed date yet, so go by status too
        if CC_STATUS.get(m['MatterStatusName']) in ('l', 'b', 'v') or day(m['MatterPassedDate']):
            for h in ask(f'/matters/{i}/histories'):
                if h['MatterHistoryActionBodyName'] == 'City Council' and h['MatterHistoryPassedFlagName'] and h['MatterHistoryActionId'] not in (27, 53, 5014, 5023):
                    V = ask(f"/eventitems/{h['MatterHistoryId']}/votes")
                    if V: votes.append([day(h['MatterHistoryActionDate'])] + [[tidy(v['VotePersonName']) for v in V if f(v['VoteValueName'])] for f in (lambda x: x == 'Affirmative', lambda x: x == 'Negative', lambda x: x not in ('Affirmative', 'Negative'))])
        return i, {'stamp': stamp, 'sponsors': list(dict.fromkeys(tidy(s['MatterSponsorName']) for s in sp if not re.search(r'in conjunction|by request', s['MatterSponsorName'], re.I))), 'votes': votes}
    try:
        for m in M: i, c = one(m); cache[i] = c
    finally: json.dump(cache, open(cpath, 'w'), separators=(',', ':'), ensure_ascii=False)
    sp = f'{folder}/cc_steps.json'; heard = {i for i, x in json.load(open(sp))['bills'].items() if x['heard']} if os.path.exists(sp) else set()
    P, T, bills, votes, odd = Index(), Index(), [], [], set()
    for m in sorted(M, key=lambda m: (m['MatterIntroDate'], m['MatterFile'])):
        c = cache[str(m['MatterId'])]; s = CC_STATUS.get(m['MatterStatusName'])
        if s is None: odd.add(m['MatterStatusName']); s = 'c'
        if s == 'c' and m['MatterFile'] in heard: s = 'h'   # the status goes back to committee after some hearings
        topic = re.sub(r'^(Sub)?[Cc]ommittee (on|to) |^Task Force to ', '', m['MatterBodyName']); topic = 'Not assigned' if topic in ('City Council', 'Administration', 'Committee of the Whole') else topic
        who = [P(n) for n in c['sponsors']]
        title = tidy(m['MatterName'] or m['MatterTitle'] or '').rstrip('.') or 'No title posted yet'
        for v in c['votes']: votes.append([len(bills), v[0]] + [[P(n) for n in g] for g in v[1:]])
        bills.append([m['MatterFile'], title, who[0] if who else -1, who[1:], s, day(m['MatterIntroDate']), day(m['MatterEnactmentDate']) or day(m['MatterPassedDate']) or day(m['MatterAgendaDate']), T(topic), m['MatterId']])
    if odd: print('Council statuses this script has not seen before, shown as in committee:', odd)
    save(folder, 'cc.json', {'body': 'cc', 'label': 'this Council term, since January 2026', 'start': TERM, 'updated': now.isoformat(timespec='minutes'), 'people': P.a, 'dist': [None] * len(P.a), 'topics': T.a, 'bills': bills, 'votes': votes})
    try: steps(folder, now, ask, sorted(M, key=lambda m: m['MatterId'], reverse=True))
    except SystemExit as e: print(f'::warning::Bill histories stop here tonight and go on tomorrow. {e}')

# ---------- State Legislature ----------
def outcome(b, by, depth=0):
    sub = b.get('substitutedBy')
    if sub and depth < 3 and sub['basePrintNo'] in by: return outcome(by[sub['basePrintNo']], by, depth + 1)
    st = b['status']['statusType']; past = {m['statusType'] for m in (b.get('milestones') or {}).get('items', [])} | {st}; own = 'PASSED_ASSEMBLY' if b['billType']['chamber'] == 'ASSEMBLY' else 'PASSED_SENATE'
    if b.get('signed') or st in ('SIGNED_BY_GOV', 'POCKET_APPROVAL'): return 'l'
    if st in ('VETOED', 'STRICKEN', 'LOST'): return {'VETOED': 'v'}.get(st, 'x')
    if st == 'DELIVERED_TO_GOV' or {'PASSED_ASSEMBLY', 'PASSED_SENATE'} <= past: return 'b'
    return 'p' if own in past else 'h' if st in ('ASSEMBLY_FLOOR', 'SENATE_FLOOR') else 'c'
def state(folder, session, now):
    key = {'key': secret('OPENLEG_KEY')}; A, off = [], 1
    while True:
        r = get(OL, f'/bills/{session}', {'limit': 1000, 'offset': off}, key); A += r['result']['items']
        if not r['result']['items'] or r['offsetEnd'] >= r['total']: break
        off = r['offsetEnd'] + 1; time.sleep(.2)
    by = {b['basePrintNo']: b for b in A if not b['billType']['resolution']}
    mem = json.load(open(f'{ROOT}/site/data/districts.topo.json'))['members']
    # The list only remembers a bill's latest committee. A bill headed for a floor vote goes through Rules, so ask for its full history
    # to find the committee it was first sent to. The answer never changes, so it is kept from night to night.
    cpath = f'{folder}/st_cache_{session}.json'; first = json.load(open(cpath)) if os.path.exists(cpath) else {}
    nycs = {'ASSEMBLY': {m[1] for m in mem.values()}, 'SENATE': {m[2] for m in mem.values()}}
    def listed(b): return [m['committeeName'] for m in (b.get('milestones') or {}).get('items', []) + [b['status']] if m.get('committeeName') and m['statusType'] == f"IN_{b['billType']['chamber']}_COMM"]
    def history(no):
        r = get(OL, f'/bills/{session}/{no}', {'view': 'no_fulltext'}, key)['result']; ch = r['billType']['chamber']; time.sleep(.35)
        c = sorted((c for c in r['pastCommittees']['items'] if c['chamber'] == ch), key=lambda c: c['referenceDate']); names = [c['name'] for c in c] + listed(r)
        return no, next((n for n in names if not n.upper().startswith('RULES')), 'RULES')
    ask = [no for no, b in by.items() if no not in first and ((b.get('sponsor') or {}).get('member') or {}).get('districtCode') in nycs[b['billType']['chamber']] and all(c.upper().startswith('RULES') for c in listed(b))]
    with ThreadPoolExecutor(3) as ex: first.update(ex.map(history, ask))
    json.dump({k: v for k, v in first.items() if v.upper() != 'RULES'}, open(cpath, 'w'), separators=(',', ':')); print(f'{session}: asked for the full history of {len(ask):,} bills')
    for lvl, ch, col in (('ad', 'ASSEMBLY', 1), ('sd', 'SENATE', 2)):
        nyc = {m[col] for m in mem.values()}; P, T, bills = Index(), Index(), []
        for b in sorted(by.values(), key=lambda b: (b['publishedDateTime'] or '', b['basePrintNo'])):
            w = (b.get('sponsor') or {}).get('member')
            if b['billType']['chamber'] != ch or not w or w['districtCode'] not in nyc: continue
            coms = listed(b); topic = first.get(b['basePrintNo']) or next((c for c in coms if not c.upper().startswith('RULES')), None)
            bills.append([b['basePrintNo'], b['title'].strip().rstrip('.'), P((w['fullName'], w['districtCode'])), [], outcome(b, by), day(b['publishedDateTime']), day(b['status']['actionDate']), T(title_case(topic) if topic and not topic.upper().startswith('RULES') else 'Not assigned'), b['basePrintNo']])
        save(folder, f'{lvl}_{session}.json', {'body': lvl, 'session': session, 'label': f'the {session} to {session + 1} session', 'start': f'{session}-01-01', 'updated': now.isoformat(timespec='minutes'), 'people': [p[0] for p in P.a], 'dist': [p[1] for p in P.a], 'topics': T.a, 'bills': bills, 'votes': []})

def main():
    folder = sys.argv[1] if len(sys.argv) > 1 else f'{ROOT}/out/laws'; os.makedirs(folder, exist_ok=True)
    now = dt.datetime.fromisoformat(os.environ['LAWS_NOW']) if os.environ.get('LAWS_NOW') else dt.datetime.now(dt.timezone.utc)
    failed = []
    def part(name, fn):   # one API being down doesn't cost the other its update
        try: fn()
        except SystemExit as e: failed.append(name); print(f'{name} not updated. {e}')
    def both_houses():
        s = now.year - (now.year % 2 == 0); state(folder, s, now)
        # governors sign and veto the last session's bills into the new year, and new members have no record yet
        if now.year == s and (now.month <= 3 or not os.path.exists(f'{folder}/ad_{s - 2}.json')): state(folder, s - 2, now)
    for name, var, fn in (('City Council', 'LEGISTAR_TOKEN', lambda: council(folder, now)), ('State Legislature', 'OPENLEG_KEY', both_houses)):
        if secret(var): part(name, fn)
    ses = sorted((int(f[3:7]) for f in os.listdir(folder) if re.fullmatch(r'ad_\d{4}\.json', f)), reverse=True)
    json.dump({'updated': now.isoformat(timespec='minutes'), 'cc': os.path.exists(f'{folder}/cc.json'), 'sessions': ses}, open(f'{folder}/index.json', 'w'))
    # one bad night is a note; three days without fresh numbers is a failure worth an email
    for name, f in (('City Council', 'cc.json'), ('State Legislature', f'ad_{ses[0]}.json' if ses else 'ad.json')):
        if name in failed:
            old = 99 if not os.path.exists(f'{folder}/{f}') else (now - dt.datetime.fromisoformat(json.load(open(f'{folder}/{f}'))['updated'])).days
            print(f"::warning::{name} wasn't updated. Its numbers are {old} days old")
            if old >= 3: sys.exit(f'{name} has had no update for {old} days')
if __name__ == '__main__': main()
