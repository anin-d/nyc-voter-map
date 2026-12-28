"""A stand-in for the two APIs, so the nightly job can be tested without keys. Council answers come from the public copy of the
Council's own API records (github.com/jehiah/nyc_legislation), put back in the API's field names. State answers are made up, in the
format the State Senate documents, and are used for tests only. Run: python3 tests/laws_mock.py <copy folder> 8200"""
import glob, json, re, sys, urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from os.path import abspath, dirname
R = dirname(dirname(abspath(__file__))); B = {b['ID']: b for b in (json.load(open(f)) for f in glob.glob(sys.argv[1] + '/introduction/2026/*.json'))}
OR = sorted((o for f in glob.glob(f'{sys.argv[1]}/people/*.json') for o in json.load(open(f)).get('OfficeRecords') or []), key=lambda o: o['ID'])
EV = {e['ID']: e for y in ('2026', '2027') for e in (json.load(open(f)) for f in glob.glob(f'{sys.argv[1]}/events/{y}/*.json'))}
H = {h['ID']: h for b in B.values() for h in b['History']}; calls = {}
def matter(b): return {'MatterId': b['ID'], 'MatterFile': b['File'], 'MatterName': b['Name'], 'MatterTitle': b['Title'], 'MatterTypeName': 'Introduction', 'MatterStatusName': b['StatusName'], 'MatterBodyName': b['BodyName'], 'MatterVersion': b['Version'], 'MatterLastModifiedUtc': b['LastModified'],
    **{f'Matter{k}': None if b[k].startswith('0001') else b[k] for k in ('IntroDate', 'AgendaDate', 'PassedDate', 'EnactmentDate')}}
def sponsors(b):
    s = [{'MatterSponsorName': p['FullName'] or '(in conjunction with the Borough President)', 'MatterSponsorNameId': p['ID'], 'MatterSponsorMatterVersion': b['Version'], 'MatterSponsorSequence': i or None} for i, p in enumerate(b.get('Sponsors') or [])]
    return s[::-1] + [{'MatterSponsorName': 'Old Version', 'MatterSponsorNameId': 1, 'MatterSponsorMatterVersion': 'old', 'MatterSponsorSequence': None}]
reps = json.load(open(R + '/site/data/reps.json'))
def st(kind, com=None): return {'statusType': kind, 'statusDesc': kind, 'actionDate': '2026-06-01', 'committeeName': com, 'billCalNo': None}
def state():
    out, n = [], 0
    for lvl, ch, L, O in (('ad', 'ASSEMBLY', 'A', 'SENATE'), ('sd', 'SENATE', 'S', 'ASSEMBLY')):
        for d, r in reps[lvl].items():
            for j in range(12):
                n += 1; own, com = f'PASSED_{ch}', st(f'IN_{ch}_COMM', ['HOUSING', 'TRANSPORTATION', 'HEALTH', 'CITIES 1', 'RULES'][j % 5]); m = [com]; s = com
                if j >= 6: m = m + [st(own)]; s = st(f'IN_{O}_COMM', 'RULES')
                if j >= 9: m = m + [st(f'PASSED_{O}'), st('DELIVERED_TO_GOV')]; s = [st('DELIVERED_TO_GOV'), st('SIGNED_BY_GOV'), st('VETOED')][j - 9]
                out.append({'basePrintNo': f'{L}{n}', 'printNo': f'{L}{n}', 'billType': {'chamber': ch, 'desc': ch, 'resolution': False}, 'title': f'TEST BILL {n}, not real', 'publishedDateTime': f'2025-0{1 + j % 6}-10T10:00:00', 'substitutedBy': None, 'signed': j == 10, 'status': s, 'milestones': {'items': m, 'size': len(m)}, 'sponsor': {'member': {'memberId': n, 'fullName': r['name'] if not r.get('vacant') else 'Former Member', 'districtCode': int(d)}, 'budget': False}})
    out[0]['substitutedBy'] = {'basePrintNo': out[10]['basePrintNo'], 'session': 2025}; out[0]['status'] = st('SUBSTITUTED')
    out.append({**out[1], 'basePrintNo': 'J1', 'billType': {'chamber': 'SENATE', 'resolution': True}}); out.append({**out[1], 'basePrintNo': 'S99999', 'sponsor': {'member': None, 'budget': True}}); return out
S = state()
class X(BaseHTTPRequestHandler):
    def log_message(s, *a): pass
    def do_GET(s):
        u = urllib.parse.urlparse(s.path); q = {k: v[0] for k, v in urllib.parse.parse_qs(u.query).items()}; p = u.path; calls[p.split('/')[-1]] = calls.get(p.split('/')[-1], 0) + 1; code, d = 200, None
        if p == '/calls': d = dict(calls); calls.clear()
        elif p.startswith('/nyc') and q.get('token') != 'test' or p.startswith('/api') and q.get('key') != 'test': code, d = 403, {'success': False}
        elif p == '/nyc/matters':
            since = re.search(r"IntroDate ge datetime'([\d-]+)'", q['$filter'])[1]; L = sorted((matter(b) for b in B.values() if b['IntroDate'][:10] >= since), key=lambda m: m['MatterId']); a = int(q['$skip']); d = L[a:a + min(1000, int(q['$top']))]
        elif m := re.fullmatch(r'/nyc/matters/(\d+)/sponsors', p): d = sponsors(B[int(m[1])])
        elif m := re.fullmatch(r'/nyc/matters/(\d+)/histories', p): d = [{'MatterHistoryId': h['ID'], 'MatterHistoryActionId': h['ActionID'], 'MatterHistoryActionName': h['Action'], 'MatterHistoryActionBodyName': h['BodyName'], 'MatterHistoryActionDate': h['Date'], 'MatterHistoryPassedFlagName': h.get('PassedFlagName')} for h in B[int(m[1])]['History']]
        elif p == '/nyc/bodies': d = [{'BodyId': i, 'BodyName': n, 'BodyActiveFlag': 1} for i, n in sorted({(o['BodyID'], o['BodyName']) for o in OR})][int(q.get('$skip', 0)):][:1000]
        elif p == '/nyc/officerecords':
            f = q['$filter']; m = re.search(r"EndDate ge datetime'([\d-]+)'", f); b = re.search(r'BodyId eq (\d+)', f)
            d = [{'OfficeRecordId': o['ID'], 'OfficeRecordPersonId': o['PersonID'], 'OfficeRecordFullName': o['FullName'], 'OfficeRecordBodyId': o['BodyID'], 'OfficeRecordBodyName': o['BodyName'], 'OfficeRecordTitle': o['Title'], 'OfficeRecordStartDate': o['Start'], 'OfficeRecordEndDate': o.get('End') or '2099-01-01'} for o in OR if (not m or (o.get('End') or '9')[:10] >= m[1] and o['Start'][:10] <= m[1]) and (not b or o['BodyID'] == int(b[1]))][int(q.get('$skip', 0)):][:1000]
        elif p == '/nyc/events': d = [{'EventId': e['ID'], 'EventBodyName': e['BodyName'], 'EventDate': e['Date'][:10] + 'T00:00:00', 'EventTime': f"{int(e['Date'][11:13]) % 12 or 12}:{e['Date'][14:16]} {'PM' if int(e['Date'][11:13]) > 11 else 'AM'}", 'EventLocation': e.get('Location'), 'EventAgendaStatusName': e['AgendaStatusName'], 'EventComment': e.get('Comment'), 'EventInSiteURL': e.get('InSiteURL')} for e in EV.values() if e['Date'][:10] >= re.search(r"ge datetime'([\d-]+)'", q['$filter'])[1]]
        elif m := re.fullmatch(r'/nyc/events/(\d+)/eventitems', p): d = [{'EventItemId': x['ID'], 'EventItemTitle': x.get('Title'), 'EventItemMatterFile': x.get('MatterFile'), 'EventItemMatterName': x.get('MatterName'), 'EventItemMatterType': x.get('MatterType')} for x in EV[int(m[1])].get('Items') or []]
        elif m := re.fullmatch(r'/nyc/eventitems/(\d+)/votes', p): d = [{'VotePersonName': v['FullName'], 'VotePersonId': v['ID'], 'VoteValueName': v['Vote']} for v in H[int(m[1])].get('Votes') or []]
        elif re.fullmatch(r'/api/bills/\d{4}', p): a, n = int(q['offset']), int(q['limit']); i = S[a - 1:a - 1 + n]; d = {'success': True, 'total': len(S), 'offsetStart': a, 'offsetEnd': a - 1 + len(i), 'limit': n, 'result': {'items': i, 'size': len(i)}}
        elif m := re.fullmatch(r'/api/bills/\d{4}/(\w+)', p): b = next(x for x in S if x['basePrintNo'] == m[1]); d = {'success': True, 'result': {**b, 'pastCommittees': {'items': [{'chamber': b['billType']['chamber'], 'name': 'Rules', 'referenceDate': '2025-06-01'}, {'chamber': b['billType']['chamber'], 'name': 'Libraries', 'referenceDate': '2025-01-10'}]}}}
        else: code, d = 404, {}
        b = json.dumps(d).encode(); s.send_response(code); s.send_header('Content-Type', 'application/json'); s.send_header('Content-Length', str(len(b))); s.end_headers(); s.wfile.write(b)
if __name__ == '__main__': ThreadingHTTPServer(('127.0.0.1', int(sys.argv[2])), X).serve_forever()
