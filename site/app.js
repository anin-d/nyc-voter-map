(async function () {
'use strict';
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = n => n == null || !isFinite(n) ? '–' : Math.round(n).toLocaleString('en-US');
const pf = (n, d = 1) => n == null || !isFinite(n) ? '–' : n.toFixed(d) + '%';
const usd = n => n == null || !isFinite(n) ? '–' : '$' + fmt(n);
const money = n => n == null || !isFinite(n) ? '–' : Math.abs(n) >= 1e6 ? '$' + (Math.abs(n) >= 1e7 ? (Math.round(n / 1e5) / 10).toFixed(1) : (Math.round(n / 1e4) / 100).toFixed(2)) + 'M' : Math.abs(n) >= 1e4 ? '$' + Math.round(n / 1e3) + 'k' : '$' + fmt(n);
const ord = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({1:'st', 2:'nd', 3:'rd'}[n % 10] || 'th'));
const IN_PREVIEW = !!(window.claude && typeof window.claude.use === 'function');
const TOUCH = matchMedia('(hover: none)').matches;
const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const NARROW = () => matchMedia('(max-width:860px)').matches;
const TODAY = new Date().toLocaleDateString('en-CA', {timeZone:'America/New_York'});
const longDate = s => new Date(s + 'T12:00:00').toLocaleDateString('en-US', {month:'long', day:'numeric', year:'numeric'});
const monYr = s => new Date(s + 'T12:00:00').toLocaleDateString('en-US', {month:'short', year:'numeric'});

// ---------- vocabulary ----------
const PARTIES = ['dem','rep','con','wor','oth','blank'];
const PNAME = {dem:'Democrats', rep:'Republicans', con:'Conservatives', wor:'Working Families', oth:'Other parties', blank:'No party'};
const PCOL = {dem:'#2e5fae', rep:'#cc5446', con:'#e09030', wor:'#9b4a85', oth:'#529c5a', blank:'#9a92ad'};
const STATUS_WORD = ['voters', 'active voters', 'inactive voters'];
const LEVELS = {
  cc:{name:'City Council District', plural:'City Council districts', short:'Council', abbr:'CC', file:'council', by:'Council district'},
  ad:{name:'State Assembly District', plural:'State Assembly districts', short:'Assembly', abbr:'AD', file:'assembly', by:'Assembly district'},
  sd:{name:'State Senate District', plural:'State Senate districts', short:'Senate', abbr:'SD', file:'senate', by:'State Senate district'},
  cd:{name:'Congressional District', plural:'Congressional districts', short:'Congress', abbr:'CD', file:'congressional', by:'Congressional district'},
  cb:{name:'Community District', plural:'community districts', short:'Board', abbr:'', file:'community_district', by:'Community district'},
  ed:{name:'Election District', plural:'election districts', short:'ED', abbr:'ED', file:'election_district', by:'Election district'},
  tract:{name:'Census Tract', plural:'census tracts', short:'Tract', abbr:'CT', file:'census_tract', by:'Census tract'},
  boro:{name:'Borough', plural:'boroughs', short:'', abbr:'', file:'borough', by:'Borough'},
  zip:{name:'ZIP code area', plural:'ZIP code areas', short:'ZIP', abbr:'ZIP', file:'zip', by:'ZIP code'}
};
const LEVEL_ORDER = ['cc','ad','sd','cd','cb','ed','tract','boro','zip'];
const ALL_LEVELS = ['cc','ad','sd','cd','cb','ed','tract','boro'];
const CB_BORO = {1:'Manhattan', 2:'Bronx', 3:'Brooklyn', 4:'Queens', 5:'Staten Island'}, CB_AB = {1:'MN', 2:'BX', 3:'BK', 4:'QN', 5:'SI'};
const cbName = id => `${CB_BORO[Math.floor(id / 100)]} ${id % 100}`;
const FAMS = [
  {k:'voters', label:'Voters', sub:'Party enrollment, November 2026'},
  {k:'elections', label:'Elections', sub:'Results, 2024 to 2026'},
  {k:'residents', label:'People', sub:'Census: who lives here'},
  {k:'field', label:'Homes', sub:'Doors, buildings, public housing'},
  {k:'conditions', label:'Neighborhood', sub:'311, housing, evictions, crime'},
  {k:'money', label:'Money', sub:'Council funding and donations'}
];
const FAMK = Object.fromEntries(FAMS.map(f => [f.k, f]));
const METRICS = [
  {k:'dem', label:'Democrats', desc:'Share of registered voters enrolled as Democrats.'}, {k:'rep', label:'Republicans', desc:'Share enrolled as Republicans.'},
  {k:'blank', label:'No party', desc:'Share not enrolled in any party.'}, {k:'con', label:'Conservatives', desc:'Share enrolled in the Conservative Party.'},
  {k:'wor', label:'Working Families', desc:'Share enrolled in the Working Families Party.'}, {k:'oth', label:'Other parties', desc:'Share enrolled in any other party.'},
  {k:'margin', label:'Democrats minus Republicans', desc:'Democratic share minus Republican share, in points.'},
  {k:'total', label:'Registered voters', desc:'Number of registered voters.'},
  {k:'inactive', label:'Inactive voters', desc:'Share of registered voters the Board of Elections marks inactive, usually after mail comes back. They can still vote.'}
];
const METK = Object.fromEntries(METRICS.map(m => [m.k, m]));
const PAL = {
  dem:['#eef3fb','#cddcf2','#a5c1e8','#79a1db','#4f80c9','#2e5fae','#1b3f80'],
  rep:['#fcefed','#f6d0ca','#eda89e','#e07c6e','#cc5446','#a8342a','#7a1f18'],
  blank:['#f3f1f6','#ddd8e6','#c2b9d2','#a398bb','#8477a2','#655a86','#463f63'],
  con:['#fdf2e6','#f9dbb8','#f3bd83','#ea9b50','#d97a2b','#b45d18','#844210'],
  wor:['#fbeef6','#f2d0e4','#e6aacd','#d47fb2','#bb5694','#953a74','#6a2753'],
  oth:['#eef6ee','#d0e8d0','#a9d4aa','#7cba80','#529c5a','#367c40','#235a2c'],
  total:['#ecf5f4','#c9e4e1','#9ccdc8','#6cb1ab','#43918c','#28706d','#17504e'],
  inactive:['#fbf5e6','#f2e2b8','#e6c983','#d5aa52','#bb8a2f','#94691d','#6b4b13'],
  census:['#fbf7ef','#f1e3c6','#e3c690','#cfa25c','#b07c3a','#875a26','#5c3c18'],
  reg:['#f3eef6','#e0d2ea','#c7aed9','#a786c2','#8562a6','#644585','#462e61'],
  field:['#eef2f7','#d3deeb','#b0c4dc','#87a5c8','#5f86b1','#3f6894','#284a6e'],
  cond:['#fdf1ec','#f9d6c6','#f2b49a','#e78c6b','#d46544','#b0432a','#7f2b18'],
  money:['#eef6f0','#cfe8d6','#a8d4b6','#78b98f','#4c9b6a','#2f7a4d','#1b5734'],
  turnout:['#eef5f6','#cfe5e8','#a7cfd5','#78b3bc','#4b939e','#2d727d','#1b525a'],
  neutral:['#f2f1f4','#dddbe3','#c2bfcc','#a29fb1','#827e95','#625f77','#454359']
};
const MARGIN_BREAKS = [-40,-20,-5,5,20,40,60,80];
const MARGIN_COLS = ['#7a1f18','#cc5446','#eda89e','#ece9ef','#cddcf2','#a5c1e8','#79a1db','#4f80c9','#1b3f80'];
const LINE_KINDS = [
  {k:'cc', label:'Council', style:{color:'#1a1e23', weight:1.6, opacity:.9}, css:'border-top:2px solid'},
  {k:'ad', label:'Assembly', style:{color:'#0b6b66', weight:1.9, dashArray:'6 4', opacity:.95}, css:'border-top:2px dashed'},
  {k:'sd', label:'Senate', style:{color:'#6e3aa3', weight:1.9, dashArray:'2 4', opacity:.95}, css:'border-top:2px dotted'},
  {k:'cd', label:'Congress', style:{color:'#9a5200', weight:3, opacity:.85}, css:'border-top:3px solid'},
  {k:'cb', label:'Community districts', style:{color:'#8a2f4b', weight:1.9, dashArray:'8 3 2 3', opacity:.95}, css:'border-top:2px dashed'},
  {k:'tract', label:'Census tracts', style:{color:'#5d6670', weight:.9, dashArray:'3 3', opacity:.9}, css:'border-top:1px dashed'},
  {k:'boro', label:'Boroughs', style:{color:'#1a1e23', weight:2.6, opacity:.9}, css:'border-top:3px solid'}
];
const CATS = [
  {k:'key', label:'Key numbers'}, {k:'people', label:'Age and citizenship'}, {k:'race', label:'Race and ethnicity'},
  {k:'origin', label:'Origins'}, {k:'lang', label:'Language and immigration'}, {k:'money', label:'Money and work'},
  {k:'housing', label:'Housing'}, {k:'edu', label:'Education and service'}
];
const KEY_SET = ['cvap','reg','hisp','nhblack','nhasian','nhwhite','med_inc','pov','renter','lep_hh','fborn','ba_plus','age65p','moved20'];
const FIELD = [
  {k:'units', label:'Homes', type:'num', desc:'Apartments and houses in the city’s tax lot file: the doors a canvass can knock.'},
  {k:'vph', label:'Active voters per 100 homes', type:'ratio', desc:'Active registered voters for every 100 homes. Higher means more voters behind each door.'},
  {k:'p1_2', label:'Homes in 1 or 2 unit houses', num:'u1_2', desc:'Share of homes in one- and two-family houses.'},
  {k:'p3_9', label:'Homes in 3 to 9 unit buildings', num:'u3_9', desc:'Share of homes in small buildings, mostly walk-ups and row houses.'},
  {k:'p10_49', label:'Homes in 10 to 49 unit buildings', num:'u10_49', desc:'Share of homes in mid-size apartment buildings.'},
  {k:'p50', label:'Homes in 50+ unit buildings', num:'u50', desc:'Share of homes in large buildings, which often need lobby access to reach.'},
  {k:'pnycha', label:'Homes in NYCHA public housing', num:'nycha', desc:'Share of homes in New York City Housing Authority developments.'}
];
const FIELDK = Object.fromEntries(FIELD.map(f => [f.k, f]));
const COND = [
  {k:'311_total', src:'311', g:'311 requests', label:'All 311 requests', per:'pop'},
  {k:'311_noise', src:'311', g:'311 requests', label:'Noise', per:'pop'},
  {k:'311_heat', src:'311', g:'311 requests', label:'No heat or hot water', per:'hu'},
  {k:'311_housing', src:'311', g:'311 requests', label:'Other apartment problems', per:'hu', desc:'Complaints the housing department handles besides heat: leaks, mold, pests, paint, plumbing, doors and more.'},
  {k:'311_rodent', src:'311', g:'311 requests', label:'Rodents', per:'pop'},
  {k:'311_trash', src:'311', g:'311 requests', label:'Trash and dirty streets', per:'pop', desc:'Dirty conditions, illegal dumping, missed collections, litter baskets, graffiti and dead animals.'},
  {k:'311_street', src:'311', g:'311 requests', label:'Streets, sidewalks and lights', per:'pop'},
  {k:'311_parking', src:'311', g:'311 requests', label:'Illegal parking and abandoned cars', per:'pop'},
  {k:'311_homeless', src:'311', g:'311 requests', label:'Homelessness and encampments', per:'pop'},
  {k:'hpd_total', src:'hpd', g:'Housing', label:'Housing code violations', per:'hu', desc:'Violations the housing department issued to buildings.'},
  {k:'hpd_c', src:'hpd', g:'Housing', label:'Immediately hazardous violations', per:'hu', desc:'Class C: conditions the city says must be fixed within 24 hours, like no heat, lead paint, broken locks or vermin.'},
  {k:'evict_evict', src:'evict', g:'Housing', label:'Evictions', per:'hu', desc:'Residential evictions carried out by city marshals.'},
  {k:'nypd_total', src:'nypd', g:'Crime', label:'All crime complaints', per:'pop', desc:'Felonies, misdemeanors and violations reported to the NYPD.'},
  {k:'nypd_felony', src:'nypd', g:'Crime', label:'Felonies', per:'pop'},
  {k:'nypd_violent', src:'nypd', g:'Crime', label:'Violent felonies', per:'pop', desc:'Murder, rape, robbery and felony assault.'},
  {k:'nypd_property', src:'nypd', g:'Crime', label:'Property felonies', per:'pop', desc:'Burglary, grand larceny and car theft.'},
  {k:'nypd_misdemeanor', src:'nypd', g:'Crime', label:'Misdemeanors', per:'pop'}
];
const CONDK = Object.fromEntries(COND.map(c => [c.k, c]));
const MONEY = [
  {k:'fund', label:'Council discretionary funding', lv:['cc'], type:'usd', desc:'Dollars each Council Member designated to local groups for fiscal year 2027 (July 2026 to June 2027).'},
  {k:'cfb', label:'Given to 2025 city candidates', lv:['zip'], type:'usd', desc:'Contributions from donors in each ZIP code to candidates for Mayor, Public Advocate, Comptroller, Borough President and City Council in 2025, net of refunds.'},
  {k:'cfb_pc', label:'City candidates, dollars per resident', lv:['zip'], type:'usd2', desc:'2025 city race contributions divided by the ZIP area’s residents.'},
  {k:'fec', label:'Given to federal campaigns and committees', lv:['zip'], type:'usd', desc:'Itemized contributions from donors in each ZIP code to federal candidates, parties and PACs in the 2025 to 2026 cycle.'},
  {k:'fec_pc', label:'Federal, dollars per resident', lv:['zip'], type:'usd2', desc:'Federal contributions divided by the ZIP area’s residents.'},
  {k:'fec_dem', label:'Federal party money: share to Democrats', lv:['zip'], type:'pct', desc:'Of federal money given to a party or its candidates, the share that went to Democrats rather than Republicans.'}
];
const MONEYK = Object.fromEntries(MONEY.map(m => [m.k, m]));
const ROLE = {cc:'Council Member', ad:'Assembly Member', sd:'State Senator', cd:'Member of Congress'};

// ---------- data: a small set at start, the rest on demand ----------
const lazy = {};
const load = f => lazy[f] || (lazy[f] = fetch('data/' + f).then(r => { if (!r.ok) throw new Error(f); return r.json(); }).catch(e => { delete lazy[f]; throw e; }));
// load once and keep it, but let a failed load be tried again
const once = make => { let p = null; return () => p || (p = make().catch(e => { p = null; throw e; })); };
let topo, enroll, hoods, reach, spec, REPS, ELIX;
try {
  [topo, enroll, hoods, reach, spec, REPS, ELIX] = await Promise.all(
    ['districts.topo.json','voters.json','hoods.json','reach.json','indicators.json','reps.json','results/elections.json'].map(load));
} catch (err) {
  $('#loading').textContent = 'The map data didn’t load. Check your connection and reload the page.';
  return;
}
// poll sites show until their election is over; set the date when the Board's next lists are loaded
const POLLS_ON = TODAY <= '2026-11-03';
// a seat with a new winner switches to that person on the day the term starts, until the official roster is loaded again
for (const k of ['ad','sd','cd']) for (const [d, r] of Object.entries(REPS[k])) {
  const n = r.next_term; if (n && n.new && TODAY >= n.starts) REPS[k][d] = {name:n.winner, party:n.party, sworn:n.starts, role_2027:r.role_2027, next_election:r.next_election};
}
const CI = spec.indicators, CIK = Object.fromEntries(CI.map(c => [c.k, c])), RACE = CI.filter(c => c.race);
const catItems = cat => cat === 'key' ? KEY_SET.map(k => CIK[k]).filter(Boolean) : CI.filter(c => c.cat === cat);
// 12 numbers per election district come down; the other 9 are their sums (pipeline/voters_build.js)
const addUp = a => { let s = 0; for (const x of a) s += x; return s; };
const EDV = {}; for (const [k, a] of Object.entries(enroll.ed)) { const act = a.slice(0, 6), ina = a.slice(6), all = act.map((x, i) => x + ina[i]); EDV[k] = [...all, addUp(all), ...act, addUp(act), ...ina, addUp(ina)]; }
const FEAT = {};
for (const k of ['cc','ad','sd','cd','boro']) FEAT[k] = topojson.feature(topo, topo.objects[k]).features;
const labels = topo.labels, EDM = {};
for (const [id, [cc, ad, sd, cd, boro]] of Object.entries(topo.members)) EDM[id] = {cc, ad, sd, cd, boro};
// election district outlines: 4,214 shapes, only needed for that view and for address lookup
const loadEds = once(() => Promise.all([load('nyc.topo.json'), load('labels.json')]).then(([t, l]) => { FEAT.ed = topojson.feature(t, t.objects.ed).features; labels.ed = l.ed; return true; }));
const ZERO = new Array(21).fill(0);
const ED_WITH_VOTERS = Object.keys(EDV).length;
const AGG = {};
for (const lvl of ['ed','cc','ad','sd','cd','boro']) {
  const m = new Map();
  for (const [id, mem] of Object.entries(EDM)) {
    const key = lvl === 'ed' ? +id : mem[lvl];
    if (key == null) continue;
    let u = m.get(key);
    if (!u) { u = {id:key, v:new Array(21).fill(0), eds:[]}; m.set(key, u); }
    const v = EDV[id];
    if (v) { for (let i = 0; i < 21; i++) u.v[i] += v[i]; u.eds.push(+id); }
  }
  AGG[lvl] = m;
}
AGG.tract = new Map(); AGG.zip = new Map(); AGG.cb = new Map();
const CITY = new Array(21).fill(0);
for (const v of Object.values(EDV)) for (let i = 0; i < 21; i++) CITY[i] += v[i];

// census (2 files, 3 MB): loaded after the map is up, or right away when a census view is asked for
let model = null, cvapModel = null, F = {}, TINFO = {}, TPIECES = new Map();
const loadCensus = once(() => Promise.all([load('census.json'), load('cvap.json')]).then(([cen, cvap]) => {
    model = CityCore.init(cen, spec, EDM);
    cvapModel = CityCore.init(cvap, spec, EDM, {tractOf: a => a.slice(0, 11), popField: 'cvap'});
    F = model.F; TINFO = model.TINFO;
    for (const t of cen.tracts) AGG.tract.set(t, {id:t, v:new Array(21).fill(0), eds:[]});
    for (const [ed, pieces] of Object.entries(cen.xw)) {
      const v = EDV[ed];
      for (const [ti, wp, wh, we] of pieces) {
        const t = cen.tracts[ti], u = AGG.tract.get(t);
        if (v) for (let i = 0; i < 21; i++) u.v[i] += v[i] * we;
        if (!TPIECES.has(t)) TPIECES.set(t, []);
        TPIECES.get(t).push([+ed, wp, we]);
        if (v && we > 0) u.eds.push(+ed);
      }
    }
    return true;
  }));
const loadTracts = once(() => Promise.all([load('tracts.topo.json'), load('tract_labels.json'), loadCensus()]).then(([t, tl]) => {
  FEAT.tract = topojson.feature(t, t.objects[Object.keys(t.objects)[0]]).features; labels.tract = tl; return true; }));
let DOORS = null, DF = {}, DAGG = null, DCITY = null;
const loadDoors = once(() => load('doors.json').then(d => {
  DF = Object.fromEntries(d.fields.map((f, i) => [f, i]));
  DAGG = {ed:new Map(), tract:new Map(Object.entries(d.tract))};
  for (const k of ['cc','ad','sd','cd','boro']) DAGG[k] = new Map();
  DCITY = new Array(d.fields.length).fill(0);
  for (const [ed, a] of Object.entries(d.ed)) {
    DAGG.ed.set(+ed, a); for (let i = 0; i < a.length; i++) DCITY[i] += a[i];
    const m = EDM[ed]; if (!m) continue;
    for (const k of ['cc','ad','sd','cd','boro']) {
      const key = m[k]; if (key == null) continue;
      let s = DAGG[k].get(key); if (!s) DAGG[k].set(key, s = new Array(a.length).fill(0));
      for (let i = 0; i < a.length; i++) s[i] += a[i];
    }
  }
  DOORS = d; return d;
}));
const doorsOf = (lvl, id) => !DAGG ? null : lvl === 'cb' && id !== '__city' ? (DAGG.cb = DAGG.cb || cbSum(DOORS.ed)).get(id) : id === '__city' ? DCITY : DAGG[lvl] ? DAGG[lvl].get(id) : null;
let POLLS = null;
const loadPolls = once(() => load('polls.json').then(d => (POLLS = d)));
let CONDS = null, CF = {}, CAGG = null;
const loadConds = once(() => Promise.all([load('conditions.json'), loadDoors()]).then(([d]) => {
  CF = Object.fromEntries(d.fields.map((f, i) => [f, i]));
  CAGG = {ed:new Map()};
  for (const k of ['cc','ad','sd','cd','boro']) CAGG[k] = new Map();
  const city = new Array(d.fields.length).fill(0);
  for (const [ed, a] of Object.entries(d.ed)) {
    CAGG.ed.set(+ed, a); for (let i = 0; i < a.length; i++) city[i] += a[i];
    const m = EDM[ed]; if (!m) continue;
    for (const k of ['cc','ad','sd','cd','boro']) {
      const key = m[k]; if (key == null) continue;
      let s = CAGG[k].get(key); if (!s) CAGG[k].set(key, s = new Array(a.length).fill(0));
      for (let i = 0; i < a.length; i++) s[i] += a[i];
    }
  }
  CAGG.city = city; CAGG.cb = new Map(Object.entries(d.cb || {}).map(([k, a]) => [+k, a]));
  return (CONDS = d);
}));
let FUND = null, DON = null;
const loadFund = once(() => load('funding.json').then(d => (FUND = d)));
const loadDon = once(() => Promise.all([load('donations.json'), load('zips.topo.json')]).then(([d, t]) => {
  DON = d; FEAT.zip = topojson.feature(t, t.objects[Object.keys(t.objects)[0]]).features;
  AGG.zip = new Map(Object.keys(labels.zip || {}).map(z => [z, {id:z, v:ZERO, eds:[]}]));
  return d;
}));
// community districts: 95% of election districts sit inside one; the rest are shared by where their residents live
let BOARDS = null;
const loadBoards = once(() => load('boards.json').then(d => {
  FEAT.cb = topojson.feature(d.topo, d.topo.objects.cb).features; for (const f of FEAT.cb) f.properties = {cb:+f.id};
  labels.cb = d.labels; const m = new Map(FEAT.cb.map(f => [+f.id, {id:+f.id, v:new Array(21).fill(0), eds:[], w:new Map()}]));
  for (const [ed, sh] of Object.entries(d.ed)) { const v = EDV[ed]; for (const [cb, w] of sh) { const u = m.get(cb); if (v) { for (let i = 0; i < 21; i++) u.v[i] += v[i] * w; u.w.set(+ed, w); if (w >= .5) u.eds.push(+ed); } } }
  for (const u of m.values()) u.v = u.v.map(Math.round);
  AGG.cb = m; return (BOARDS = d);
}));
const cbSum = src => { const o = new Map(); for (const [ed, sh] of Object.entries(BOARDS.ed)) { const a = src[ed]; if (a) for (const [cb, w] of sh) { let t = o.get(cb); if (!t) o.set(cb, t = new Array(a.length).fill(0)); for (let i = 0; i < a.length; i++) t[i] += a[i] * w; } } for (const t of o.values()) for (let i = 0; i < t.length; i++) t[i] = Math.round(t[i]); return o; };
const cbWeights = M => { if (M.W.cb) return; const at = new Map(); M.cen.tracts.forEach((a, i) => { const t = a.slice(0, 11); if (!at.has(t)) at.set(t, []); at.get(t).push(i); }); M.W.cb = new Map(Object.entries(BOARDS.xw).map(([cb, l]) => [+cb, new Map(l.flatMap(([ti, w]) => (at.get(model.cen.tracts[ti]) || []).map(i => [i, [w, w]])))])); };
async function needLevel(l) { if (l === 'cb') await Promise.all([loadBoards(), loadCensus()]); if (l === 'ed') await loadEds(); if (l === 'tract') await loadTracts(); if (l === 'zip') await loadDon(); }

const BOROFIPS = {'005':'Bronx','047':'Brooklyn','061':'Manhattan','081':'Queens','085':'Staten Island'};
const tractBoro = t => BOROFIPS[t.slice(2, 5)];
const tractCode = t => { const c = (TINFO[t] && TINFO[t][1]) || t.slice(5); const n = +c.slice(0, 4), s = c.slice(4); return s === '00' ? String(n) : `${n}.${s}`; };
const sortIds = lvl => [...AGG[lvl].keys()].sort((a, b) => typeof a === 'number' ? a - b : String(a).localeCompare(String(b)));
const partial = (lvl, id) => { const r = reach[lvl] && reach[lvl][id]; return r && r.nyc_share < 100 ? r : null; };
const unitName = (lvl, id) => lvl === 'boro' ? id : lvl === 'cb' ? cbName(id) : lvl === 'tract' ? `Tract ${tractCode(id)}` : lvl === 'zip' ? `ZIP ${id}` : `${LEVELS[lvl].short} ${id}`;
const unitLong = (lvl, id) => lvl === 'boro' ? id : lvl === 'cb' ? `${CB_BORO[Math.floor(id / 100)]} Community District ${id % 100}` : lvl === 'tract' ? `Census Tract ${tractCode(id)}, ${tractBoro(id)}` : lvl === 'zip' ? `ZIP code area ${id}` : `${LEVELS[lvl].name} ${id}`;
const isId = (lvl, s) => ['boro','tract','zip'].includes(lvl) ? s : +s;

// ---------- numbers ----------
function metricValue(v, metric, st) {
  const o = st * 7, tot = v[o + 6];
  if (metric === 'total') return tot;
  if (metric === 'inactive') return v[6] ? v[20] / v[6] * 100 : null;
  if (!tot) return null;
  if (metric === 'margin') return (v[o] - v[o + 1]) / tot * 100;
  return v[o + PARTIES.indexOf(metric)] / tot * 100;
}
const ev = (ind, ctx) => !model || !ctx ? {x:null, moe:null, rel:''} : ind.src === 'cvap' ? CityCore.evaluate(cvapModel, ind, {...ctx, ...(ctx.cvap || {c:null, m:null, split:0})}) : CityCore.evaluate(model, ind, ctx);
const cval = (ind, ctx) => ev(ind, ctx).x;
const REL_TEXT = {medium:'Medium reliability: the margin of error is 15 to 30% of the estimate, or the area is mostly split from larger census tracts.', low:'Low reliability: the margin of error is large compared with the estimate. Treat as a rough sign only.'};
const relDot = rel => rel === 'medium' || rel === 'low' ? `<i class="reldot rel-${rel}" title="${REL_TEXT[rel]}"></i><span class="sr">${rel} reliability</span>` : '';
const fmtMoe = (ind, m) => m == null || !isFinite(m) ? '' : ind.type === 'num' ? '±' + fmt(m) : ind.type === 'usd' ? '±' + usd(Math.round(m / 100) * 100) : ind.type === 'reg' ? '±' + m.toFixed(0) : '±' + m.toFixed(1);
const fmtC = (ind, x) => x == null ? 'Too few residents' : ind.type === 'num' ? fmt(x) : ind.type === 'usd' ? (x === 200000 ? '$200,000+' : x >= 250001 ? '$250,000+' : usd(Math.round(x / 100) * 100)) : ind.type === 'reg' ? x.toFixed(0) : pf(x);
function unitCtx(lvl, id) {
  if (!model || lvl === 'zip') return null;
  if (lvl === 'cb') { if (!BOARDS) return null; cbWeights(model); cbWeights(cvapModel); }
  const u = CityCore.unit(model, lvl, id), q = CityCore.unit(cvapModel, lvl, id);
  return {c:u ? u.c : null, m:u ? u.m : null, split:u ? u.split : 0, cvap:q ? {c:q.c, m:q.m, split:q.split} : null, v:AGG[lvl].get(id) ? AGG[lvl].get(id).v : null, tract: lvl === 'tract' ? id : null};
}
const cityCtx = () => model ? ({c:model.city.c, m:model.city.m, split:0, cvap:{c:cvapModel.city.c, m:cvapModel.city.m, split:0}, v:CITY}) : null;
const gap = x => x == null ? '–' : Math.abs(x) < .05 ? 'Even' : (x > 0 ? 'D+' : 'R+') + Math.abs(x).toFixed(1);
const share = (v, st, i) => v[st * 7 + 6] ? v[st * 7 + i] / v[st * 7 + 6] * 100 : null;
function fieldValue(k, lvl, id) {
  const a = doorsOf(lvl, id); if (!a) return null;
  const units = a[DF.units];
  if (k === 'units') return units;
  if (units < 20) return null;
  if (k === 'vph') { const v = id === '__city' ? CITY : AGG[lvl] && AGG[lvl].get(id) ? AGG[lvl].get(id).v : null; return v ? v[13] / units * 100 : null; }
  return a[DF[FIELDK[k].num]] / units * 100;
}
const condDen = (k, lvl, id) => { const a = doorsOf(lvl, id); if (!a) return null; return CONDK[k].per === 'hu' ? a[DF.hu20] : a[DF.pop20]; };
function condCount(k, lvl, id) {
  if (!CAGG) return null;
  const a = id === '__city' ? CAGG.city : CAGG[lvl] ? CAGG[lvl].get(id) : null;
  return a ? a[CF[k]] : null;
}
function condValue(k, lvl, id, mode = state.cmode) {
  const n = condCount(k, lvl, id); if (n == null) return null;
  if (mode === 'count') return n;
  const den = id === '__city' ? DCITY[CONDK[k].per === 'hu' ? DF.hu20 : DF.pop20] : condDen(k, lvl, id);
  return den >= (CONDK[k].per === 'hu' ? 100 : 200) ? n / den * 1000 : null;
}
const condWindow = src => { const s = CONDS && CONDS.sources[src]; return s ? `${monYr(s.start)} to ${monYr(s.end)}` : ''; };
function moneyValue(k, lvl, id) {
  if (k === 'fund') { if (lvl !== 'cc' || !FUND) return null; const f = FUND.cc[String(id)]; return f ? f.total : 0; }
  if (lvl !== 'zip' || !DON) return null;
  const a = DON.areas[id] || {}, pop = +DON.pop[id] || 0;
  if (k === 'cfb') return a.cfb ? a.cfb.total : 0;
  if (k === 'fec') return a.fec ? a.fec.total : 0;
  if (k === 'cfb_pc') return pop >= 500 ? (a.cfb ? a.cfb.total : 0) / pop : null;
  if (k === 'fec_pc') return pop >= 500 ? (a.fec ? a.fec.total : 0) / pop : null;
  if (k === 'fec_dem') { const b = a.fec && a.fec.by_party || {}; const d = b.Democratic || 0, r = b.Republican || 0; return d + r >= 1000 ? d / (d + r) * 100 : null; }
  return null;
}

// ---------- elections ----------
const ELX = ELIX.elections, ELBY = Object.fromEntries(ELX.map(e => [e.id, e]));
const ELSHORT = {'2026-general':'Nov 2026 general', '2026-primary':'June 2026 primary', '2025-general':'Nov 2025 general', '2025-primary':'June 2025 primary', '2024-general':'Nov 2024 general'};
const LIDX = {cc:0, ad:1, sd:2, cd:3, boro:4};
const RES = {}, RESF = {};
const PARTY_COL = {Democratic:'#2e5fae', Republican:'#cc5446', 'Working Families':'#9b4a85', Conservative:'#e09030'};
const CAT = ['#e08a1e','#1b9e8a','#8d6cab','#6b8e23','#d1495b','#2e6fbd','#5d6d7e','#b5651d','#17becf','#c2185b','#7cb342','#a0522d'];
const rgbDist = (a, b) => { const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); const x = p(a), y = p(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
const TIE = '#8a8f96';
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const partyOfLine = l => { const m = /\(([^()]+)\)\s*$/.exec(l || ''); return m ? m[1] : null; };
const shortName = n => {
  if (/^(yes|no)$/i.test(n)) return n;
  const first = String(n).split(' / ')[0].replace(/,?\s+(Jr|Sr|II|III|IV)\.?$/i, '').trim().split(/\s+/);
  return first[first.length - 1];
};
async function loadElection(eid) {
  if (RES[eid]) return RES[eid];
  // turnout for the elections nearest the February roll is measured on that roll, not on today's
  const [E, near] = await Promise.all([load(`results/${eid}.json`), ['2026-primary','2025-general'].includes(eid) ? load('roll_2026-02-20.json') : null]);
  E.near = near;
  E.byId = new Map(E.contests.map(c => [c.id, c]));
  const g = new Map();
  for (const c of E.contests) if (['cc','ad','sd','cd','boro'].includes(c.scope[0])) { const key = [c.party, c.office, c.scope[0]].join('|'); if (!g.has(key)) g.set(key, []); g.get(key).push(c); }
  E.groups = [];
  for (const [key, list] of g) {
    if (list.length < 2) continue;
    const [party, office, st] = key.split('|');
    const grp = {id:'all-' + slug(key), group:true, party, office, scope:[st, null], members:list, vote_for:1,
      title:`${party ? party + ' Primary: ' : ''}${office}, all ${list.length} races`, byScope:new Map(list.map(c => [String(c.scope[1]), c]))};
    E.groups.push(grp); E.byId.set(grp.id, grp);
  }
  E.unitEds = {};
  for (const k of ['cc','ad','sd','cd','boro']) { const m = new Map(); for (const mem of Object.values(E.eds)) { const key = mem[LIDX[k]]; if (key != null) m.set(key, (m.get(key) || 0) + 1); } E.unitEds[k] = m; }
  RES[eid] = E;
  return E;
}
async function loadVintageFeat(eid) {
  if (RESF[eid]) return RESF[eid];
  const t = await load(`results/${eid}.topo.json`);
  return RESF[eid] = topojson.feature(t, t.objects[Object.keys(t.objects)[0]]).features;
}
function prep(c) {
  if (c._p) return c._p;
  const li = new Map(c.lines.map((l, i) => [l, i + 1]));
  const usedParty = new Set(), used = []; let k = 0;
  const party0 = c.candidates.map(cd => c.party ? null : partyOfLine(cd.lines[0]));
  c.candidates.forEach((cd, i) => { const pt = party0[i]; if (pt && PARTY_COL[pt] && !usedParty.has(pt)) { usedParty.add(pt); used.push(PARTY_COL[pt]); } });
  const taken = new Set();
  const cands = c.candidates.map((cd, i) => {
    const party = party0[i];
    let color;
    if (/^yes$/i.test(cd.name)) color = '#1b9e8a';
    else if (/^no$/i.test(cd.name)) color = '#b5651d';
    else if (party && PARTY_COL[party] && !taken.has(party)) { color = PARTY_COL[party]; taken.add(party); }
    else {
      let tries = 0;
      while (tries++ < CAT.length && used.some(u => rgbDist(u, CAT[k % CAT.length]) < 90)) k++;
      color = CAT[k++ % CAT.length]; used.push(color);
    }
    return {name:cd.name, short:shortName(cd.name), idx:cd.lines.map(l => li.get(l)).filter(Boolean), party, color, votes:cd.votes};
  });
  return c._p = {cands, proposal:cands.some(x => /^yes$/i.test(x.name))};
}
function aggContest(E, c, lvl) {
  c._agg = c._agg || {};
  if (c._agg[lvl]) return c._agg[lvl];
  const p = prep(c), n = p.cands.length, out = new Map();
  const li = LIDX[lvl];
  for (const [ed, r] of Object.entries(c.rows)) {
    const key = lvl === 'ed' ? +ed : (E.eds[ed] || [])[li];
    if (key == null) continue;
    let a = out.get(key); if (!a) out.set(key, a = {b:0, cv:new Float64Array(n), tot:0, ne:0});
    a.b += r[0]; a.ne++;
    for (let i = 0; i < n; i++) { let s = 0; for (const j of p.cands[i].idx) s += r[j]; a.cv[i] += s; }
    for (let j = 1; j < r.length; j++) a.tot += r[j];
  }
  if (lvl === 'ed') for (const [m, h] of Object.entries(E.combined)) if (out.has(h)) out.set(+m, Object.assign({}, out.get(h), {host:h}));
  return c._agg[lvl] = out;
}
function aggFinal(E, c, lvl) {
  if (!c.rcv) return null;
  c._fin = c._fin || {};
  if (c._fin[lvl]) return c._fin[lvl];
  const out = new Map(), li = LIDX[lvl];
  for (const [ed, r] of Object.entries(c.rcv.rows)) {
    const key = lvl === 'ed' ? +ed : (E.eds[ed] || [])[li];
    if (key == null) continue;
    let a = out.get(key); if (!a) out.set(key, a = {b:0, inact:0, f:[0, 0]});
    a.b += r[0]; a.inact += r[1]; a.f[0] += r[2]; a.f[1] += r[3];
  }
  if (lvl === 'ed') for (const [m, h] of Object.entries(E.combined)) if (out.has(h)) out.set(+m, Object.assign({}, out.get(h), {host:h}));
  return c._fin[lvl] = out;
}
function partyAgg(E, g, lvl) {
  g._pa = g._pa || {};
  if (g._pa[lvl]) return g._pa[lvl];
  const out = new Map(), li = LIDX[lvl];
  for (const c of g.members) {
    const p = prep(c);
    for (const [ed, r] of Object.entries(c.rows)) {
      const key = lvl === 'ed' ? +ed : (E.eds[ed] || [])[li];
      if (key == null) continue;
      let a = out.get(key); if (!a) out.set(key, a = {b:0, pv:{}, tot:0});
      a.b += r[0];
      for (const cd of p.cands) { let s = 0; for (const j of cd.idx) s += r[j]; const pt = cd.party || 'Other'; a.pv[pt] = (a.pv[pt] || 0) + s; }
      for (let j = 1; j < r.length; j++) a.tot += r[j];
    }
  }
  return g._pa[lvl] = out;
}
// a second race to measure against: same place, a different election
const baseKey = () => [state.res.be, state.res.bc].join('|');
const baseE = () => RES[state.res.be], baseC = () => { const E = baseE(); return E ? E.byId.get(state.res.bc) : null; };
// citywide races for an office, from every election on the site
const baseRaces = () => ELIX.contests.filter(([e, c, , cands]) => /-(nyc|citywide)$/.test(c) && !cands.some(n => /^(yes|no)$/i.test(n)) && !/^(democratic|republican)-(?!mayor|state|city|public)/.test(c));
function defaultBase() {
  const c = curC(), cd = c && prep(c).cands.find(x => x.name === state.res.a), want = cd && cd.party === 'Republican' ? 1 : 0, here = state.res.e;
  const [e, id] = here === '2024-general' ? ['2026-general', 'governor-lieutenant-governor-nyc'] : ['2024-general', 'president-vice-president-nyc'];
  const row = ELIX.contests.find(x => x[0] === e && x[1] === id); return {be:e, bc:id, bb:row[3][want]};
}
const changeOK = lvl => lvl !== 'ed' || !!(curE() && curE().same_lines_as_map && baseE() && baseE().same_lines_as_map);
function changeAt(lvl, id) {
  const r = unitRes(lvl, id), q = baseE() && baseC() ? unitRes(lvl, id, baseE(), baseC()) : null; if (!r || !q || !r.tot || !q.tot) return null;
  const f = (x, n) => { const it = x.items.find(i => i.name === n); return it ? it.votes / x.tot * 100 : null; }, now = f(r, state.res.a), then = f(q, state.res.bb);
  return now == null || then == null ? null : {now, then, d:now - then, b:r.b, bb:q.b};
}
const curE = () => RES[state.res.e];
const curC = () => { const E = curE(); return E ? E.byId.get(state.res.c) : null; };
const useFinal = c => state.res.round === 'final' && c && c.rcv;
function resAvailable(c, lvl) {
  if (!c || lvl === 'tract' || lvl === 'zip') return false;
  if (c.group && c.party && lvl !== 'ed' && lvl !== c.scope[0]) return false;
  return true;
}
function unitRes(lvl, id, E = curE(), c = curC()) {
  if (!E || !c || !resAvailable(c, lvl)) return null;
  if (c.group) {
    const st = c.scope[0];
    const sid = lvl === st ? id : lvl === 'ed' ? (E.eds[String(id)] || [])[LIDX[st]] : null;
    if (sid != null) { const m = c.byScope.get(String(sid)); if (!m) return null; const r = single(E, m, lvl, id); if (r) r.contest = m; return r; }
    const a = partyAgg(E, c, lvl).get(id); if (!a) return null;
    const items = Object.entries(a.pv).map(([pt, v]) => ({name:pt, short:pt, color:PARTY_COL[pt] || TIE, votes:v})).sort((x, y) => y.votes - x.votes);
    return {b:a.b, items, tot:a.tot, byParty:true};
  }
  return single(E, c, lvl, id);
}
function single(E, c, lvl, id) {
  const p = prep(c);
  if (useFinal(c)) {
    const a = aggFinal(E, c, lvl).get(id); if (!a) return null;
    const items = c.rcv.finalists.map((nm, i) => { const cd = p.cands.find(x => x.name === nm) || {color:CAT[i], short:shortName(nm)}; return {name:nm, short:cd.short, color:cd.color, votes:a.f[i]}; }).sort((x, y) => y.votes - x.votes);
    return {b:a.b, items, tot:a.f[0] + a.f[1], inact:a.inact, host:a.host, final:true};
  }
  const a = aggContest(E, c, lvl).get(id); if (!a) return null;
  const items = p.cands.map((cd, i) => ({name:cd.name, short:cd.short, color:cd.color, votes:a.cv[i]})).sort((x, y) => y.votes - x.votes);
  const cover = lvl !== 'ed' && E.unitEds[lvl] ? a.ne / (E.unitEds[lvl].get(id) || a.ne) : 1;
  return {b:a.b, items, tot:a.tot, host:a.host, partialCover: c.scope[0] !== 'city' && lvl !== c.scope[0] && lvl !== 'ed' && cover < .999};
}
const PIDX = {Democratic:0, Republican:1, Conservative:2, 'Working Families':3};
function turnoutOK(c, lvl, E = curE()) {
  if (!E || !c) return false;
  if (!E.roll && !E.near) return false;
  if (E.id === '2025-general' && lvl === 'ed') return false;
  if (useFinal(c)) return false;
  return c.group || c.scope[0] === 'city' || lvl === 'ed' || lvl === c.scope[0];
}
// registered voters on the roll closest to the election, when the results file carries one
function rollOf(E, lvl, pi) {
  if (E.near) {
    const col = pi === 6 ? 4 : pi, key = lvl + col; E._near = E._near || {};
    if (!E._near[key]) { const m = E._near[key] = new Map(); for (const [ed, v] of Object.entries(E.near.ed)) { const u = EDM[ed] || {ad:Math.floor(ed / 1000), boro:'Queens'}, k = lvl === 'ed' ? +ed : u[lvl]; if (k != null) m.set(k, (m.get(k) || 0) + v[col]); } }   // one February voter sat in an unmapped Queens district
    return E._near[key];
  }
  if (!E.roll) return null;
  E._roll = E._roll || {};
  if (!E._roll[lvl]) { const m = E._roll[lvl] = new Map(); for (const [ed, n] of Object.entries(E.roll.ed)) { const k = lvl === 'ed' ? +ed : E.eds[ed][LIDX[lvl]]; m.set(k, (m.get(k) || 0) + n); } }
  return E._roll[lvl];
}
function turnoutOf(c, lvl, id, r, E = curE()) {
  if (!r || !turnoutOK(c, lvl, E)) return null;
  const pi = c.party ? PIDX[c.party] : 6;
  if (pi == null) return null;
  const roll = rollOf(E, lvl, pi);
  let den = 0;
  if (lvl === 'ed') {
    const host = r.host || id;
    const ids = [host, ...Object.entries(E.combined).filter(([, h]) => h === host).map(([m]) => +m)];
    for (const e of ids) { if (roll) den += roll.get(e) || 0; else { const v = EDV[e]; if (v) den += v[pi]; } }
  } else if (roll) den = roll.get(id) || 0;
  else { const u = AGG[lvl].get(id); if (!u) return null; den = u.v[pi]; }
  return den >= 20 ? r.b / den * 100 : null;
}
function resValue(lvl, id) {
  const r = unitRes(lvl, id); if (!r || (!r.tot && state.res.v !== 'ballots')) return null;
  const v = state.res.v, find = nm => { const it = r.items.find(x => x.name === nm); return it ? it.votes : 0; };
  if (v === 'ballots') return r.b;
  if (v === 'change') { const x = changeOK(lvl) ? changeAt(lvl, id) : null; return x && x.d; }
  if (v === 'turnout') return turnoutOf(curC(), lvl, id, r);
  if (v === 'share') return find(state.res.a) / r.tot * 100;
  if (v === 'h2h') return (find(state.res.a) - find(state.res.b)) / r.tot * 100;
  if (v === 'winm') return r.items.length > 1 ? (r.items[0].votes - r.items[1].votes) / r.tot * 100 : 100;
  if (v === 'exhausted') return r.final && r.b ? r.inact / r.b * 100 : null;
  return null;
}
const mix = (hex, t, base) => {
  const b = base || (THEME.dark ? '#1b1f23' : '#ffffff');
  const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const [r1, g1, b1] = p(hex), [r2, g2, b2] = p(b);
  return '#' + [r1 * t + r2 * (1 - t), g1 * t + g2 * (1 - t), b1 * t + b2 * (1 - t)].map(x => Math.round(x).toString(16).padStart(2, '0')).join('');
};
const LEAD_BINS = [10, 30];
function leadColor(lvl, id) {
  const r = unitRes(lvl, id); if (!r || !r.tot) return null;
  const [a, b] = r.items; if (!a || !a.votes) return null;
  if (b && a.votes === b.votes) return TIE;
  const m = b ? (a.votes - b.votes) / r.tot * 100 : 100;
  return mix(a.color, m < LEAD_BINS[0] ? .42 : m < LEAD_BINS[1] ? .7 : 1);
}
function viewsFor(c) {
  if (!c) return [];
  if (c.group) return c.party ? [['winm','Winning margin'], ['ballots','Ballots'], ['turnout','Turnout']] : [['lead','Who won'], ['share','Party share'], ['winm','Margin'], ['ballots','Ballots'], ['turnout','Turnout']];
  const p = prep(c);
  if (p.proposal) return [['lead','Yes or no'], ['share','Yes share'], ['ballots','Ballots']];
  const v = [['lead','Who led'], ['share','Candidate']];
  if (p.cands.length > 1) v.push(['h2h','Head to head']);
  v.push(['turnout','Turnout'], ['ballots','Ballots'], ['change','Change']);
  if (c.rcv) v.push(['exhausted','Exhausted']);
  return v;
}
function candOptions(c) {
  if (!c) return [];
  if (c.group) { const s = new Set(); for (const m of c.members) for (const cd of prep(m).cands) s.add(cd.party || 'Other'); return [...s]; }
  if (useFinal(c)) return [...c.rcv.finalists];
  return prep(c).cands.map(cd => cd.name);
}
function colorOfCand(c, name) {
  if (!c) return TIE;
  if (c.group) return PARTY_COL[name] || TIE;
  const cd = prep(c).cands.find(x => x.name === name); return cd ? cd.color : TIE;
}
function contestGroups(E) {
  const top = [], dist = [], boro = [], party = [], judge = [], prop = [];
  for (const c of E.contests) {
    const p = prep(c), st = c.scope[0];
    if (p.proposal) prop.push(c);
    else if (st === 'party') party.push(c);
    else if (st === 'judicial' || /Judge|Justice|Surrogate/.test(c.office)) judge.push(c);
    else if (st === 'city') top.push(c);
    else if (st === 'boro') boro.push(c);
    else dist.push(c);
  }
  const rank = c => { const o = c.office; return /^Mayor|President/.test(o) ? 0 : /Governor/.test(o) ? 1 : /United States Senator/.test(o) ? 2 : /Public Advocate/.test(o) ? 3 : /Comptroller/.test(o) ? 4 : /Attorney General/.test(o) ? 5 : 9; };
  top.sort((a, b) => rank(a) - rank(b) || b.ballots - a.ballots);
  const o = {cd:0, sd:1, ad:2, cc:3};
  dist.sort((a, b) => (a.party || '').localeCompare(b.party || '') || o[a.scope[0]] - o[b.scope[0]] || a.scope[1] - b.scope[1]);
  return [['Top of the ballot', top], ['Every district race at once', E.groups], ['Borough races', boro], ['District races', dist], ['Party positions', party], ['Judges', judge], ['Ballot proposals', prop]];
}

// ---------- state and links ----------
const state = {level:'cc', metric:'dem', status:0, cat:'key', fade:true, lines:new Set(['boro']), polls:new Set(),
  focus:null, cmp:{}, addr:null, hood:null, laws:null, cmode:'rate', tab:'overview', lastM:{},
  res:{e:'2026-general', c:null, v:'lead', a:null, b:null, round:'1'}};
for (const l of LEVEL_ORDER) state.cmp[l] = [];
const STATUS_KEYS = ['all','active','inactive'];
const famOf = m => m === 'r' ? 'elections' : m.startsWith('c:') ? 'residents' : m.startsWith('f:') ? 'field' : m.startsWith('k:') ? 'conditions' : m.startsWith('m:') ? 'money' : 'voters';
const validMetric = m => !!(METK[m] || (m.startsWith('c:') && CIK[m.slice(2)]) || (m.startsWith('f:') && FIELDK[m.slice(2)]) || (m.startsWith('k:') && CONDK[m.slice(2)]) || (m.startsWith('m:') && MONEYK[m.slice(2)]) || m === 'r');
function levelsFor(m) {
  const f = famOf(m);
  if (f === 'money') return MONEYK[m.slice(2)].lv;
  if (f === 'conditions') return ['cc','ad','sd','cd','cb','ed','boro'];
  if (f === 'elections') return ['cc','ad','sd','cd','ed','boro'];
  return ALL_LEVELS;
}
const DEFAULT_LINES = ['boro'];
function readHash() {
  const h = new URLSearchParams(location.hash.slice(1));
  if (LEVELS[h.get('view')]) state.level = h.get('view');
  if (h.get('color') && validMetric(h.get('color'))) state.metric = h.get('color');
  const s = STATUS_KEYS.indexOf(h.get('voters')); if (s >= 0) state.status = s;
  if (h.has('lines')) state.lines = new Set(h.get('lines').split(',').filter(k => LINE_KINDS.some(l => l.k === k)));
  if (POLLS_ON && h.has('polls')) state.polls = new Set(h.get('polls').split(',').filter(k => k === 'eday' || k === 'early'));
  if (h.get('rate') === 'count') state.cmode = 'count';
  if (h.get('e') && ELBY[h.get('e')]) state.res.e = h.get('e');
  if (h.get('race')) state.res.c = h.get('race');
  if (h.get('show')) state.res.v = h.get('show');
  if (h.get('a')) state.res.a = h.get('a');
  if (h.get('b')) state.res.b = h.get('b');
  if (h.get('base')) [state.res.be, state.res.bc, state.res.bb] = h.get('base').split('~');
  if (h.get('round') === 'final') state.res.round = 'final';
  if (h.get('place')) { const [l, ...rest] = h.get('place').split(':'); if (LEVELS[l]) state.focus = {lvl:l, id:isId(l, rest.join(':'))}; }
  if (h.get('laws')) state.laws = h.get('laws');
  if (h.get('find')) state.find = parseFind(h.get('find'));
  if (h.get('hood')) state.hood = {key:h.get('hood')};
  if (h.get('cmp')) state.cmp[state.level] = h.get('cmp').split(',').map(x => isId(state.level, decodeURIComponent(x))).slice(0, 40);
}
readHash();
let lastStop = null, lastPush = 0, restoring = false;
function writeHash() {
  const p = new URLSearchParams();
  p.set('view', state.level); p.set('color', state.metric);
  if (famOf(state.metric) === 'voters' && state.status) p.set('voters', STATUS_KEYS[state.status]);
  if (state.metric === 'r') {
    p.set('e', state.res.e); if (state.res.c) p.set('race', state.res.c); p.set('show', state.res.v);
    if (state.res.a && ['share','h2h'].includes(state.res.v)) p.set('a', state.res.a);
    if (state.res.b && state.res.v === 'h2h') p.set('b', state.res.b);
    if (state.res.v === 'change') { p.set('a', state.res.a); p.set('base', [state.res.be, state.res.bc, state.res.bb].join('~')); }
    if (state.res.round === 'final') p.set('round', 'final');
  }
  if (famOf(state.metric) === 'conditions' && state.cmode === 'count') p.set('rate', 'count');
  if (state.find && state.find.rules.length) p.set('find', findSpec(state.find));
  p.set('lines', [...state.lines].join(','));
  if (state.polls.size) p.set('polls', [...state.polls].join(','));
  if (state.laws) p.set('laws', state.laws);
  if (state.hood) p.set('hood', state.hood.key);
  if (state.focus) p.set('place', `${state.focus.lvl}:${state.focus.id}`);
  if (state.cmp[state.level].length) p.set('cmp', state.cmp[state.level].join(','));
  // a new place, topic, race or district type is a step the Back button can undo; changes within one tap count as one step
  const stop = ['view','color','e','race','place','hood'].map(k => p.get(k)).join('|'), step = lastStop !== null && stop !== lastStop && !restoring && Date.now() - lastPush > 700;
  if (step) lastPush = Date.now();
  lastStop = stop;
  try { history[step ? 'pushState' : 'replaceState'](null, '', '#' + p.toString().replace(/%2C/g, ',').replace(/%3A/g, ':')); } catch (e) {}
}

// ---------- what the map shows ----------
const available = () => levelsFor(state.metric).includes(state.level) && (state.metric !== 'r' || resAvailable(curC(), state.level) && (state.res.v !== 'change' || changeOK(state.level)));
const leadMode = () => state.metric === 'r' && state.res.v === 'lead';
function mapValue(lvl, id) {
  const m = state.metric, f = famOf(m);
  if (f === 'residents') return lvl === 'zip' ? null : cval(CIK[m.slice(2)], unitCtx(lvl, id));
  if (f === 'field') return fieldValue(m.slice(2), lvl, id);
  if (f === 'conditions') return condValue(m.slice(2), lvl, id);
  if (f === 'money') return moneyValue(m.slice(2), lvl, id);
  if (f === 'elections') return state.res.v === 'lead' ? null : resValue(lvl, id);
  const u = AGG[lvl] && AGG[lvl].get(id); return u ? metricValue(u.v, m, state.status) : null;
}
const h2hText = x => { if (x == null) return '–'; if (Math.abs(x) < .05) return 'Even'; return `${shortName(x > 0 ? state.res.a : state.res.b)} +${Math.abs(x).toFixed(1)}`; };
function fmtValue(x, short) {
  const m = state.metric, f = famOf(m);
  if (x == null) return '–';
  if (f === 'residents') { const ind = CIK[m.slice(2)]; return short ? (ind.type === 'num' ? fmt(x) : ind.type === 'usd' ? '$' + fmt(Math.round(x / 1000)) + 'k' : ind.type === 'reg' ? x.toFixed(0) : x.toFixed(1) + '%') : fmtC(ind, x); }
  if (f === 'field') { const k = m.slice(2); return k === 'units' ? fmt(x) : k === 'vph' ? x.toFixed(0) : x.toFixed(1) + '%'; }
  if (f === 'conditions') return state.cmode === 'count' ? fmt(x) : x >= 100 ? fmt(x) : x.toFixed(1);
  if (f === 'money') { const t = MONEYK[m.slice(2)].type; return t === 'pct' ? x.toFixed(1) + '%' : t === 'usd2' ? '$' + x.toFixed(2) : money(x); }
  if (f === 'elections') { const v = state.res.v; return v === 'ballots' ? fmt(x) : v === 'h2h' ? h2hText(x) : v === 'change' ? (Math.abs(x) < .05 ? 'No change' : (x > 0 ? '+' : '−') + Math.abs(x).toFixed(1) + (short ? '' : ' points')) : x.toFixed(1) + (v === 'winm' ? ' pts' : '%'); }
  if (m === 'total') return fmt(x);
  if (m === 'margin') return x === 0 ? '0' : gap(x);
  return x.toFixed(1) + '%';
}
function metricTitle(m = state.metric) {
  const f = famOf(m);
  if (f === 'residents') { const i = CIK[m.slice(2)]; return i.type || !i.den ? i.label : `${i.label}, share ${i.unit || 'of residents'}`; }
  if (f === 'field') return FIELDK[m.slice(2)].label;
  if (f === 'conditions') { const c = CONDK[m.slice(2)]; return state.cmode === 'count' ? `${c.label}, count` : `${c.label} per 1,000 ${c.per === 'hu' ? 'homes' : 'residents'}`; }
  if (f === 'money') return MONEYK[m.slice(2)].label;
  if (f === 'elections') {
    const c = curC(); if (!c) return 'Election results';
    const v = state.res.v, lab = {lead: c.group && !c.party ? 'Winning party' : 'Who led', share: c.group ? `${state.res.a} share` : `${shortName(state.res.a || '')} share`, h2h: `${shortName(state.res.a || '')} vs. ${shortName(state.res.b || '')}`, winm:'Winning margin', change:`${shortName(state.res.a || '')} compared with ${shortName(state.res.bb || '')}, ${ELSHORT[state.res.be] || ''}`, ballots:'Ballots cast', turnout:'Turnout', exhausted:'Exhausted ballots'}[v];
    return `${c.title.replace(/^(Democratic|Republican) Primary: /, '$1 primary: ')}: ${lab}`;
  }
  return m === 'total' ? 'Registered voters' : m === 'inactive' ? 'Inactive voters, share of voters' : m === 'margin' ? 'Democrats minus Republicans' : `${PNAME[m]}, share of voters`;
}
function metricDesc(m = state.metric) {
  const f = famOf(m);
  if (f === 'residents') return CIK[m.slice(2)].desc || '';
  if (f === 'field') return FIELDK[m.slice(2)].desc;
  if (f === 'conditions') { const c = CONDK[m.slice(2)]; return c.desc || ''; }
  if (f === 'money') return MONEYK[m.slice(2)].desc;
  if (f === 'voters') return METK[m].desc;
  return '';
}
function metricSrc(m = state.metric) {
  const f = famOf(m);
  if (f === 'voters') return `NYS Board of Elections, registered voters as of ${longDate(enroll.asof)}.`;
  if (f === 'elections') return 'Certified results, NYC Board of Elections. Ranked-choice rounds counted from the Board’s cast vote records and checked against its certified reports.';
  if (f === 'residents') return CIK[m.slice(2)].src === 'cvap' ? 'U.S. Census Bureau, citizen voting-age population tabulation 2020 to 2024, split by 2020 Census blocks.' : 'U.S. Census Bureau, American Community Survey 2020 to 2024, split by 2020 Census blocks.';
  if (f === 'field') return 'NYC Planning PLUTO 26v2. Complexes split across their buildings; hotels, nursing homes, shelters and dorms left out.';
  if (f === 'conditions') { const c = CONDK[m.slice(2)]; const s = CONDS && CONDS.sources[c.src]; return s ? `NYC Open Data, ${s.label.toLowerCase()}, ${condWindow(c.src)}. Rates use 2020 Census ${c.per === 'hu' ? 'homes' : 'residents'}. Updated ${CONDS.updated.slice(0, 10)}.` : 'NYC Open Data.'; }
  if (f === 'money') return m === 'm:fund' ? 'NYC Council expense funding disclosure, fiscal year 2027.' : 'NYC Campaign Finance Board (2025) and Federal Election Commission (2025 and 2026, gifts over $200), by donor ZIP code.';
  return '';
}

// ---------- color scale (computed once per change, then read by every shape) ----------
const THEME = {};
const isDark = () => { const t = document.documentElement.dataset.theme; return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; };
function readTheme() { const cs = getComputedStyle(document.documentElement); for (const k of ['nodata','sel','accent','panel']) THEME[k] = cs.getPropertyValue('--' + k).trim(); THEME.dark = isDark(); THEME.edge = THEME.dark ? 'rgba(20,24,28,.6)' : 'rgba(255,255,255,.85)'; }
readTheme();
let breaks = [], cols = [], diverging = false;
const COLORS = new Map(), VALUES = new Map(), FADED = new Set();
let SORTED = [];
function seqFrom(hex) { return [.1, .22, .36, .52, .68, .84, 1].map(t => mix(hex, t, '#ffffff')); }
function paint() {
  COLORS.clear(); VALUES.clear(); FADED.clear(); diverging = false;
  const lvl = state.level, m = state.metric, f = famOf(m), ids = fillIds();
  if (state.find && FMATCH) { SORTED = []; breaks = []; cols = []; for (const id of ids) { COLORS.set(id, FMATCH.has(id) ? THEME.accent : THEME.nodata); if (!FMATCH.has(id)) FADED.add(id); } return; }
  if (!available()) { for (const id of ids) COLORS.set(id, THEME.nodata); SORTED = []; breaks = []; cols = []; return; }
  if (leadMode()) { for (const id of ids) COLORS.set(id, leadColor(lvl, id) || THEME.nodata); SORTED = []; return; }
  const RELS = new Map();
  if (f === 'residents') { const ind = CIK[m.slice(2)]; for (const id of ids) { const r = ev(ind, unitCtx(lvl, id)); VALUES.set(id, r.x); RELS.set(id, r.rel); } }
  else for (const id of ids) VALUES.set(id, mapValue(lvl, id));
  const vals = [...VALUES.values()].filter(x => x != null && isFinite(x) && (m !== 'total' || x > 0)).sort((a, b) => a - b);
  SORTED = vals.slice().reverse();
  if (m === 'margin') { breaks = MARGIN_BREAKS; cols = MARGIN_COLS; }
  else if (f === 'elections' && state.res.v === 'h2h') {
    const c = curC(), ca = colorOfCand(c, state.res.a), cb = colorOfCand(c, state.res.b);
    breaks = [-40, -20, -10, -2, 2, 10, 20, 40];
    cols = [1, .75, .5, .25].map(t => mix(cb, t, '#ffffff')).concat(['#efedf1'], [.25, .5, .75, 1].map(t => mix(ca, t, '#ffffff')));
    diverging = true;
  } else if (f === 'elections' && state.res.v === 'change') {
    breaks = [-20, -10, -5, -1, 1, 5, 10, 20]; diverging = true;
    cols = [1, .75, .5, .25].map(t => mix('#b45d18', t, '#ffffff')).concat(['#efedf1'], [.25, .5, .75, 1].map(t => mix('#14625f', t, '#ffffff')));
  } else {
    cols = f === 'residents' ? (m === 'c:reg' ? PAL.reg : PAL.census) : f === 'field' ? PAL.field : f === 'conditions' ? PAL.cond : f === 'money' ? PAL.money
      : f === 'elections' ? (state.res.v === 'share' ? seqFrom(colorOfCand(curC(), state.res.a)) : state.res.v === 'turnout' ? PAL.turnout : PAL.neutral) : PAL[m];
    const n = cols.length; breaks = [];
    const ind = f === 'residents' ? CIK[m.slice(2)] : null;
    const nearZero = vals.filter(x => x < .5).length;
    if (ind && !ind.type && nearZero >= vals.length * .2 && vals.length - nearZero >= n) {
      const rest = vals.filter(x => x >= .5); breaks.push(.5);
      for (let i = 1; i < n - 1; i++) breaks.push(rest[Math.min(rest.length - 1, Math.floor(rest.length * i / (n - 1)))]);
    } else for (let i = 1; i < n; i++) breaks.push(vals[Math.min(vals.length - 1, Math.floor(vals.length * i / n))]);
    breaks = breaks.filter((b, i) => b != null && (i === 0 || b > breaks[i - 1]));
    if (breaks.length < n - 1) cols = cols.slice(n - 1 - breaks.length);
  }
  for (const id of ids) {
    const x = VALUES.get(id);
    if (x == null || (m === 'total' && x === 0)) { COLORS.set(id, THEME.nodata); continue; }
    let i = 0; while (i < breaks.length && x >= breaks[i]) i++;
    COLORS.set(id, cols[i]);
  }
  if (f === 'residents' && state.fade) for (const id of ids) if (VALUES.get(id) != null && RELS.get(id) === 'low') FADED.add(id);
}
function rankOf(x) {
  if (x == null || !SORTED.length) return null;
  let lo = 0, hi = SORTED.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (SORTED[mid] > x) lo = mid + 1; else hi = mid; }
  return {r:lo + 1, n:SORTED.length, pos:SORTED.length > 1 ? lo / (SORTED.length - 1) : 0};
}

// ---------- map ----------
const NYC = [[40.4961, -74.2556], [40.9155, -73.7000]];
const map = L.map('map', {preferCanvas:true, zoomSnap:NARROW() ? .25 : 1, zoomDelta:1, minZoom:9, maxZoom:18, boxZoom:false, zoomControl:false});
// keep what we zoom to clear of the floating cards
const pad = (maxZoom = 15) => NARROW() ? {padding:[10, 14], maxZoom} : {paddingTopLeft:[$('#layerCard').offsetWidth + 36, 24], paddingBottomRight:[($('#sheet').hidden ? 0 : $('#sheet').offsetWidth) + 36, 36], maxZoom};
const fitTo = (b, maxZoom, fly) => fly && !CALM ? map.flyToBounds(b, Object.assign(pad(maxZoom), {duration:.6})) : map.fitBounds(b, pad(maxZoom));
fitTo(NYC, 12);
// on a phone the map is a strip above the answer; tapping it opens it up
function mapOpen(on) {
  if (!NARROW()) return; const was = document.body.classList.contains('map-open'); document.body.classList.toggle('map-open', on);
  $('#mapBtn').textContent = on ? 'Close map' : 'Open map'; $('#mapBtn').setAttribute('aria-expanded', on); map.invalidateSize({animate:false});
  if (on !== was) { const l = state.focus && layerById.get(state.focus.id); if (l) fitTo(l.getBounds(), 15); else if (!state.find || !state.find.within) fitTo(NYC, 12); }
  if (on) scrollTo({top:0, behavior:CALM ? 'auto' : 'smooth'});
}
$('#mapBtn').addEventListener('click', () => mapOpen(!document.body.classList.contains('map-open')));
$('#mapCover').addEventListener('click', () => mapOpen(true));
$('#mapMore').addEventListener('click', () => { const o = $('#layerCard').classList.toggle('open'); $('#mapMore').textContent = o ? 'Done' : 'Change what the map shows'; $('#mapMore').setAttribute('aria-expanded', o); });
L.control.zoom({position: NARROW() ? 'bottomleft' : 'topleft'}).addTo(map);
map.attributionControl.setPrefix(false);
map.createPane('ov').style.zIndex = 420;
map.createPane('tilelabels').style.zIndex = 600;
map.createPane('pts').style.zIndex = 640;
map.createPane('lbl').style.zIndex = 650;
for (const p of ['ov','tilelabels','lbl']) map.getPane(p).style.pointerEvents = 'none';
const renderer = L.canvas({padding:.4, tolerance:3});
const ovRenderer = L.canvas({padding:.4, pane:'ov'});
const ptsRenderer = L.canvas({padding:.4, pane:'pts', tolerance:4});
const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/{style}/MapServer/tile/{z}/{y}/{x}';
let baseTiles, labelTiles, tileFails = 0, tileOk = 0, hoodFallback = false;
function setTiles() {
  if (baseTiles) map.removeLayer(baseTiles);
  if (labelTiles) map.removeLayer(labelTiles);
  const d = THEME.dark, o = {maxNativeZoom:16, maxZoom:18};
  baseTiles = L.tileLayer(ESRI, Object.assign({style: d ? 'World_Dark_Gray_Base' : 'World_Light_Gray_Base',
    attribution: NARROW() ? 'Esri, HERE, Garmin, © OpenStreetMap contributors' : 'Basemap: Esri, HERE, Garmin, © OpenStreetMap contributors · Data: NYS and NYC Boards of Elections, U.S. Census Bureau, NYC Open Data, NYC Planning, NYC CFB, FEC'}, o)).addTo(map);
  labelTiles = L.tileLayer(ESRI, Object.assign({style: d ? 'World_Dark_Gray_Reference' : 'World_Light_Gray_Reference', pane:'tilelabels'}, o)).addTo(map);
  for (const t of [baseTiles, labelTiles]) {
    t.on('tileload', () => { tileOk++; });
    t.on('tileerror', () => { if (++tileFails > 6 && tileOk === 0 && !hoodFallback) { hoodFallback = true; renderLabels(); } });
  }
}
setTiles();
const vintageMode = () => state.level === 'ed' && state.metric === 'r' && curE() && !curE().same_lines_as_map && RESF[state.res.e];
const fillFeatures = () => vintageMode() ? RESF[state.res.e] : FEAT[state.level] || [];
const featIdOf = f => state.level === 'ed' ? f.properties.id : state.level === 'tract' ? f.properties.GEOID : state.level === 'zip' ? f.properties.modzcta : f.properties[state.level];
const fillIds = () => vintageMode() ? RESF[state.res.e].map(f => f.properties.id) : [...(AGG[state.level] || new Map()).keys()];
let fillLayer = null, fillKey = ''; const layerById = new Map(); let hoverId = null;
const inCmp = id => state.cmp[state.level].includes(id);
const isFocus = id => state.focus && state.focus.lvl === state.level && state.focus.id === id;
function baseStyle(f) {
  const id = featIdOf(f), lvl = state.level, vm = vintageMode();
  const foc = !vm && isFocus(id), cmp = !vm && inCmp(id), fine = lvl === 'ed' || lvl === 'tract';
  return {renderer, fillColor:COLORS.get(id) || THEME.nodata, fillOpacity: FADED.has(id) ? .22 : .76,
    color: foc ? THEME.sel : cmp ? THEME.accent : THEME.edge, weight: foc ? 3.4 : cmp ? 2.6 : (fine ? .4 : 1.1), opacity:1};
}
function buildFill() {
  if (fillLayer) map.removeLayer(fillLayer);
  layerById.clear();
  const vm = vintageMode();
  fillKey = state.level + (vm ? ':' + state.res.e : '');
  fillLayer = L.geoJSON({type:'FeatureCollection', features:fillFeatures()}, {
    style: baseStyle,
    onEachFeature: (f, layer) => {
      const id = featIdOf(f);
      layerById.set(id, layer);
      layer.on('mouseover', e => { hoverId = id; layer.setStyle({weight:2.6, color:THEME.sel}); showTip(id, e); });
      layer.on('mousemove', e => moveTip(e));
      layer.on('mouseout', () => { if (hoverId === id) hoverId = null; layer.setStyle(baseStyle(f)); hideTip(); });
      layer.on('click', e => {
        if (vm) { L.popup({maxWidth:300}).setLatLng(e.latlng).setContent(`<div class="pop">${vintagePop(id)}</div>`).openOn(map); return; }
        const oe = e.originalEvent;
        if (oe.shiftKey || oe.metaKey || oe.ctrlKey) toggleCmp(id); else focusPlace(state.level, id, {fromMap:true});
      });
    }
  }).addTo(map);
  frontSel();
}
function restyle() { if (fillLayer) { fillLayer.eachLayer(l => l.setStyle(baseStyle(l.feature))); frontSel(); } }
function frontSel() { for (const id of [...state.cmp[state.level], state.focus && state.focus.lvl === state.level ? state.focus.id : null]) { const l = id != null && layerById.get(id); if (l) l.bringToFront(); } }
// one entry point for "the map should show the current state"
function refreshMap() {
  paint();
  const key = state.level + (vintageMode() ? ':' + state.res.e : '');
  if (!fillLayer || key !== fillKey) buildFill(); else restyle();
  renderLabels(); renderCard(); writeHash();
}

// tooltip near the cursor
const tip = $('#tip');
function tipText(id) {
  const lvl = state.level, vm = vintageMode();
  const name = vm ? `ED ${id}` : unitName(lvl, id);
  if (state.find && FMATCH) return `<b>${esc(name)}</b>${state.find.rules.map(([m]) => `<span class="v">${esc(findMeasure(m)[1])}: ${esc(fmtFind(m, findCol(m).V.get(id)))}</span>`).join('')}`;
  if (!available()) return `<b>${esc(name)}</b>`;
  if (leadMode()) { const r = unitRes(lvl, id); if (!r || !r.tot) return `<b>${esc(name)}</b><span class="v">Not on the ballot here</span>`; const [a, b] = r.items; return `<b>${esc(name)}</b><span class="v">${esc(a.short)} ${pf(a.votes / r.tot * 100)}${b ? ` · ${esc(b.short)} ${pf(b.votes / r.tot * 100)}` : ''}</span>`; }
  const x = VALUES.get(id);
  return `<b>${esc(name)}</b><span class="v">${x == null ? 'No data' : esc(fmtValue(x))}</span>${vm ? '<span class="h">Click for this district’s result</span>' : ''}`;
}
function showTip(id, e) { if (matchMedia('(hover: none)').matches) return; tip.innerHTML = tipText(id); tip.hidden = false; moveTip(e); }
function moveTip(e) { if (tip.hidden) return; const p = e.containerPoint, W = map.getSize(); const w = tip.offsetWidth, h = tip.offsetHeight; tip.style.left = (p.x + 14 + w > W.x ? p.x - w - 14 : p.x + 14) + 'px'; tip.style.top = (p.y + 14 + h > W.y ? p.y - h - 14 : p.y + 14) + 'px'; }
function hideTip() { tip.hidden = true; }
function vintagePop(id) {
  const r = unitRes('ed', id), c = curC();
  return `<div class="t">Election District ${id}</div><div class="caption">On the ${esc(curE().vintage.toUpperCase())} lines used in the ${esc(ELSHORT[state.res.e])}</div>${r ? resBars(r, 5) + `<div class="caption">${fmt(r.b)} ballots${r.host ? ` · counted with ED ${r.host}` : ''}</div>` : '<div class="caption">This race wasn’t on the ballot here.</div>'}`;
}

// boundary lines, poll sites, labels
const lineLayers = {};
const labelLayer = L.layerGroup().addTo(map);
async function setLine(k, on) {
  if (k === 'tract' && on) await loadTracts();
  if (k === 'cb' && on) await loadBoards();
  const kind = LINE_KINDS.find(l => l.k === k);
  if (on && !lineLayers[k]) lineLayers[k] = L.geoJSON({type:'FeatureCollection', features:FEAT[k]}, {style: () => Object.assign({fill:false, interactive:false, renderer:ovRenderer, pane:'ov'}, kind.style), interactive:false}).addTo(map);
  else if (!on && lineLayers[k]) { map.removeLayer(lineLayers[k]); delete lineLayers[k]; }
}
const pollLayers = {};
const POLL_STYLE = {eday:{radius:5, color:'#ffffff', weight:1.5, fillColor:'#1a1e23', fillOpacity:1}, early:{radius:6.5, color:'#14625f', weight:2.5, fillColor:'#ffffff', fillOpacity:.95}};
async function setPolls(kind, on) {
  if (on && !pollLayers[kind]) {
    await loadPolls();
    const used = new Map();
    for (const [ed, pair] of Object.entries(POLLS.ed)) { const s = pair[kind === 'eday' ? 0 : 1]; if (s == null) continue; if (!used.has(s)) used.set(s, []); used.get(s).push(+ed); }
    const g = L.layerGroup();
    for (const [s, eds] of used) {
      const [name, addr, boro, lat, lon, approx] = POLLS.sites[s];
      const mk = L.circleMarker([lat, lon], Object.assign({renderer:ptsRenderer, pane:'pts'}, POLL_STYLE[kind]));
      mk.bindPopup(() => `<div class="pop"><div class="label">${kind === 'eday' ? 'Election Day poll site' : 'Early voting site'}</div><div class="t">${esc(name)}</div><div>${esc(addr)}, ${esc(boro)}</div>
        <div class="caption">${kind === 'eday' ? `Tuesday November 3, ${esc(POLLS.eday_hours)}. ` : 'October 24 to November 1. '}Serves ${eds.length} election district${eds.length === 1 ? '' : 's'}${eds.length <= 12 ? ': ' + eds.join(', ') : ''}.</div>
        ${approx ? '<div class="caption">Map point is approximate (within about a block).</div>' : ''}
        <a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addr + ', ' + boro + ', NY')}" target="_blank" rel="noopener">Directions</a></div>`, {maxWidth:280});
      g.addLayer(mk);
    }
    pollLayers[kind] = g.addTo(map);
  } else if (!on && pollLayers[kind]) { map.removeLayer(pollLayers[kind]); delete pollLayers[kind]; }
}
function renderLineToggles() {
  $('#lineToggles').innerHTML = LINE_KINDS.map(l => `<button type="button" class="tog" data-k="${l.k}" aria-pressed="${state.lines.has(l.k)}"><span class="ln" style="${l.css};color:${l.style.color === '#1a1e23' ? 'var(--fg)' : l.style.color}"></span>${l.label}</button>`).join('')
    + (!POLLS_ON ? '' : `<button type="button" class="tog" data-p="eday" aria-pressed="${state.polls.has('eday')}"><span class="pt pt-eday"></span>Election Day poll sites</button>`
    + `<button type="button" class="tog" data-p="early" aria-pressed="${state.polls.has('early')}"><span class="pt pt-early"></span>Early voting sites</button>`);
  $('#mapExtras summary').textContent = POLLS_ON ? 'Lines and poll sites' : 'District lines';
  $$('#lineToggles [data-k]').forEach(b => b.addEventListener('click', async () => {
    const k = b.dataset.k; state.lines.has(k) ? state.lines.delete(k) : state.lines.add(k);
    b.setAttribute('aria-pressed', state.lines.has(k)); await setLine(k, state.lines.has(k)); renderLabels(); writeHash();
  }));
  $$('#lineToggles [data-p]').forEach(b => b.addEventListener('click', async () => {
    const k = b.dataset.p; state.polls.has(k) ? state.polls.delete(k) : state.polls.add(k);
    b.setAttribute('aria-pressed', state.polls.has(k)); await setPolls(k, state.polls.has(k)); writeHash();
    if (state.polls.has(k) && map.getZoom() < 12) toast('Zoom in to tell the poll sites apart.');
  }));
}
// selected places first, then the biggest districts, then the rest; a label that would cover another waits until you zoom in
const LBL_RANK = c => c === '' ? 0 : /^(sel|cmp)$/.test(c) ? 1 : c === 'hood' ? 4 : c === 'ed' ? 3 : 2;
function placeLabels(want) {
  labelLayer.clearLayers();
  const taken = [];
  want.sort((a, b) => LBL_RANK(a.cls) - LBL_RANK(b.cls) || b.size - a.size);
  for (const w of want) {
    const rank = LBL_RANK(w.cls);
    if (rank) {
      const p = map.latLngToContainerPoint([w.lat, w.lng]), half = rank === 1 ? w.html.length * 3.4 + 9 : w.html.length * (rank === 4 ? 2.8 : 3.4) + .5, box = [p.x - half, p.y - (rank === 1 ? 11 : 5.5), p.x + half, p.y + (rank === 1 ? 11 : 5.5)];
      if (rank > 1 && taken.some(t => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1])) continue;
      taken.push(box);
    }
    labelLayer.addLayer(L.marker([w.lat, w.lng], {pane:'lbl', interactive:false, keyboard:false, icon:L.divIcon({className:'', html:`<div class="lbl ${w.cls}">${w.html}</div>`, iconSize:[0, 0]})}));
  }
}
function renderLabels() {
  const want = [], addLbl = (lat, lng, html, cls, size = 0) => want.push({lat, lng, html, cls, size});
  const sizeOf = id => { const l = layerById.get(+id); if (!l) return 0; const q = l.getBounds(); return (q.getNorth() - q.getSouth()) * (q.getEast() - q.getWest()); };
  const z = map.getZoom(), b = map.getBounds().pad(.1), lvl = state.level, vm = vintageMode();
  const special = new Set([...state.cmp[lvl], state.focus && state.focus.lvl === lvl ? state.focus.id : null].filter(x => x != null).map(String));
  const kinds = new Set([...state.lines].filter(k => !['boro','tract'].includes(k) && k !== lvl));
  const prefix = kinds.size > 0 || lvl === 'ed';
  for (const k of kinds) for (const [id, [lat, lng]] of Object.entries(labels[k] || {})) if (b.contains([lat, lng])) addLbl(lat, lng, k === 'cb' ? CB_AB[id[0]] + (id % 100) : `${LEVELS[k].abbr} ${id}`, k === 'cb' ? 'k-cc' : 'k-' + k);
  if (lvl === 'cb') for (const [id, [lat, lng]] of Object.entries(labels.cb || {})) if (!special.has(id) && b.contains([lat, lng])) addLbl(lat, lng, CB_AB[id[0]] + (id % 100), 'k-cc', sizeOf(id));
  if (['cc','ad','sd','cd'].includes(lvl)) for (const [id, [lat, lng]] of Object.entries(labels[lvl])) if (!special.has(id) && b.contains([lat, lng])) addLbl(lat, lng, (prefix ? LEVELS[lvl].abbr + ' ' : '') + id, 'k-' + lvl, sizeOf(id));
  if (lvl === 'zip' && z >= 11 && labels.zip) for (const [id, [lat, lng]] of Object.entries(labels.zip)) if (!special.has(id) && b.contains([lat, lng])) addLbl(lat, lng, id, 'ed');
  if ((lvl === 'ed' || lvl === 'tract') && z >= 15 && !vm && labels[lvl]) {
    let n = 0;
    for (const [id, [lat, lng]] of Object.entries(labels[lvl])) {
      if (special.has(id) || !b.contains([lat, lng])) continue; if (++n > 450) break;
      addLbl(lat, lng, lvl === 'tract' ? tractCode(id) : (z >= 16 ? id : id.slice(2)), 'ed');
    }
  }
  if (hoodFallback && z >= 12 && !((lvl === 'ed' || lvl === 'tract') && z >= 15)) for (const [name, lat, lng] of hoods) if (b.contains([lat, lng])) addLbl(lat, lng, esc(name), 'hood');
  if (!vm) {
    for (const id of state.cmp[lvl]) { const p = labels[lvl] && labels[lvl][String(id)]; if (p && !(isFocus(id))) addLbl(p[0], p[1], esc(unitName(lvl, id)), 'cmp'); }
    if (state.focus && state.focus.lvl === lvl) { const p = labels[lvl] && labels[lvl][String(state.focus.id)]; if (p) addLbl(p[0], p[1], esc(unitName(lvl, state.focus.id)), 'sel'); }
  }
  if (state.addr && state.addr.ll) addLbl(state.addr.ll[0], state.addr.ll[1], '<span class="pin"></span>', '');
  placeLabels(want);
}
map.on('moveend', renderLabels);

// ---------- small renderers ----------
function pbar(v, st) {
  const o = st * 7, t = v[o + 6];
  if (!t) return '<div class="pbar"></div>';
  return '<div class="pbar" role="img" aria-label="' + PARTIES.map((p, i) => `${PNAME[p]} ${pf(v[o + i] / t * 100, 0)}`).join(', ') + '">' + PARTIES.map((p, i) => `<span style="width:${v[o + i] / t * 100}%;background:${PCOL[p]}"></span>`).join('') + '</div>';
}
const partyKeys = (v, st, list = PARTIES) => '<div class="keys">' + list.map(p => `<span><i style="background:${PCOL[p]}"></i>${PNAME[p]} <b>${pf(share(v, st, PARTIES.indexOf(p)), 0)}</b></span>`).join('') + '</div>';
function raceBar(c) {
  if (!c || !(c[F.pop] > 0)) return '';
  const t = c[F.pop];
  return '<div class="pbar" role="img" aria-label="' + RACE.map(r => `${r.label} ${pf(c[F[r.num]] / t * 100, 0)}`).join(', ') + '">' + RACE.map(r => `<span style="width:${c[F[r.num]] / t * 100}%;background:${r.race}"></span>`).join('') + '</div>'
    + '<div class="keys">' + RACE.map(r => `<span><i style="background:${r.race}"></i>${r.label === 'Hispanic or Latino' ? 'Hispanic' : r.label === 'Other or multiracial' ? 'Other' : r.label} <b>${pf(c[F[r.num]] / t * 100, 0)}</b></span>`).join('') + '</div>';
}
function topGroups(c, filt, n = 3) {
  if (!c || !(c[F.pop] > 0)) return [];
  return CI.filter(i => !i.src || i.src === 'acs').filter(filt).map(i => [i, cval(i, {c})]).filter(([, x]) => x != null && x >= 1).sort((a, b) => b[1] - a[1]).slice(0, n);
}
function resBars(r, max = 5) {
  if (!r || !r.tot) return '<p class="caption">No votes counted here.</p>';
  return '<div class="cbars">' + r.items.slice(0, max).map(it => `<div class="cbar"><span class="cn">${esc(it.name)}</span><span class="ct"><i style="width:${(it.votes / r.tot * 100).toFixed(1)}%;background:${it.color}"></i></span><b>${pf(it.votes / r.tot * 100)}</b></div>`).join('') + '</div>'
    + (r.items.length > max ? `<p class="caption">${r.items.length - max} more on the ballot</p>` : '');
}
const HOME_SEG = [['u1_2','1 or 2 units','#9fb7d4'], ['u3_9','3 to 9','#6b90bd'], ['u10_49','10 to 49','#3f6894'], ['u50','50+','#1f3d5f']];
function homesBar(a) {
  const t = a[DF.units]; if (!(t > 0)) return '';
  return '<div class="pbar" role="img" aria-label="' + HOME_SEG.map(([k, l]) => `${l} ${pf(a[DF[k]] / t * 100, 0)}`).join(', ') + '">' + HOME_SEG.map(([k, , c]) => `<span style="width:${a[DF[k]] / t * 100}%;background:${c}"></span>`).join('') + '</div>'
    + '<div class="keys">' + HOME_SEG.map(([k, l, c]) => `<span><i style="background:${c}"></i>${l}${k === 'u1_2' ? '' : ' units'} <b>${pf(a[DF[k]] / t * 100, 0)}</b></span>`).join('') + '</div>';
}
const legendTxt = () => {
  const fv = x => fmtValue(x, true), A = shortName(state.res.a || ''), B = shortName(state.res.b || ''), n = x => Math.abs(Math.round(x));
  return cols.map((c, i) => {
    const lo = i === 0 ? null : breaks[i - 1], hi = i < breaks.length ? breaks[i] : null;
    const chg = state.metric === 'r' && state.res.v === 'change';
    const t = chg ? (lo == null ? `Down ${n(hi)}+ points` : hi == null ? `Up ${n(lo)}+ points` : hi <= 0 && lo < 0 ? `Down ${n(hi)} to ${n(lo)}` : lo >= 0 ? `Up ${n(lo)} to ${n(hi)}` : 'About the same')
      : diverging ? (lo == null ? `${B} by ${n(hi)}+` : hi == null ? `${A} by ${n(lo)}+` : lo < 0 && hi <= 0 ? `${B} by ${n(hi)} to ${n(lo)}` : lo >= 0 ? `${A} by ${n(lo)} to ${n(hi)}` : `Within ${n(hi)} points`)
      : lo == null ? `Under ${fv(hi)}` : hi == null ? `${fv(lo)} or more` : `${fv(lo)} to ${fv(hi)}`;
    return `<div class="row"><i style="background:${c}"></i><span>${t}</span></div>`;
  }).join('');
};

// ---------- the layer card ----------
function renderCard() {
  $('#layerCard').classList.toggle('finding', !!(state.find && FMATCH));
  if (state.find && FMATCH) {
    renderPicker(); $('#layerTitle').textContent = state.find.top ? upper(state.find.rules.map(r => goalText(r[0], r[1])).join(' and ')) : 'Places that fit'; $('#layerDesc').textContent = ''; $('#layerControls').innerHTML = ''; $('#unavail').hidden = true; $('#layerSrc').textContent = '';
    $('#legend').hidden = false; $('#legend').innerHTML = `<div class="row"><i style="background:${THEME.accent}"></i><span>On your list (${fmt(FMATCH.size)})</span></div><div class="row"><i style="background:${THEME.nodata}"></i><span>Everywhere else</span></div>`; return;
  }
  const m = state.metric, f = famOf(m);
  renderPicker();
  $('#layerTitle').textContent = metricTitle();
  // levels
  const lv = levelsFor(m), c = curC();
  $('#levelSel').innerHTML = LEVEL_ORDER.map(l => {
    const ok = lv.includes(l) && (m !== 'r' || resAvailable(c, l));
    return `<option value="${l}" ${l === state.level ? 'selected' : ''} ${ok ? '' : 'disabled'}>${LEVELS[l].by}${ok ? '' : l === 'zip' ? ' (donations only)' : ' (not for this)'}</option>`;
  }).join('');
  // controls
  const ctl = $('#layerControls');
  if (f === 'voters') ctl.innerHTML = `<div class="seg" role="radiogroup" aria-label="Which voters">${['All voters','Active','Inactive'].map((t, i) => `<button type="button" role="radio" data-s="${i}" aria-checked="${state.status === i}">${t}</button>`).join('')}</div>`;
  else if (f === 'elections') ctl.innerHTML = electionControls();
  else if (f === 'residents') ctl.innerHTML = `<label class="caption" style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="fadeLow" ${state.fade ? 'checked' : ''}> Fade places where the number is unreliable</label>${state.level === 'ed' ? '<p class="note">Census numbers for one election district are split from larger tracts, so treat them as rough. Districts give firmer numbers.</p>' : ''}`;
  else if (f === 'conditions') ctl.innerHTML = `<div class="seg" role="radiogroup" aria-label="Rate or count"><button type="button" role="radio" data-c="rate" aria-checked="${state.cmode === 'rate'}">Rate per 1,000</button><button type="button" role="radio" data-c="count" aria-checked="${state.cmode === 'count'}">Count</button></div>`;
  else ctl.innerHTML = '';
  wireControls();
  // availability
  const un = $('#unavail');
  if (!available()) {
    let alt = lv.filter(l => l !== state.level && (m !== 'r' || resAvailable(c, l)));
    un.innerHTML = `<span>${esc(unavailText())}</span><div class="chips">${alt.slice(0, 4).map(l => `<button type="button" class="chip" data-lv="${l}">By ${esc(LEVELS[l].by.toLowerCase())}</button>`).join('')}</div>`;
    un.hidden = false; $$('#unavail [data-lv]').forEach(b => b.addEventListener('click', () => setLevel(b.dataset.lv)));
  } else un.hidden = true;
  // legend
  const lg = $('#legend');
  if (!available()) lg.innerHTML = '';
  else if (leadMode()) {
    const seen = new Map();
    for (const id of fillIds()) { const r = unitRes(state.level, id); if (r && r.tot && r.items[0].votes > 0) { const it = r.items[0]; if (!seen.has(it.name)) seen.set(it.name, [it, 0]); seen.get(it.name)[1]++; } }
    const list = [...seen.values()].sort((a, b) => b[1] - a[1]).slice(0, 10);
    lg.innerHTML = list.map(([it, n]) => `<div class="row"><span class="tri"><i style="background:${mix(it.color, .42)}"></i><i style="background:${mix(it.color, .7)}"></i><i style="background:${it.color}"></i></span><span>${esc(it.short === it.name ? it.name : it.short)}</span><small>${n} won</small></div>`).join('')
      + (fillIds().some(id => COLORS.get(id) === THEME.nodata) ? `<div class="row"><i style="background:${THEME.nodata}"></i><span>Not on the ballot here</span></div>` : '') + `<div class="lnote">A stronger color means a wider lead: under ${LEAD_BINS[0]}, ${LEAD_BINS[0]} to ${LEAD_BINS[1]}, over ${LEAD_BINS[1]} points.</div>`;
  } else {
    const none = f === 'residents' ? 'Too few residents' : f === 'conditions' ? (state.cmode === 'rate' ? 'Too few residents for a rate' : 'None') : f === 'elections' ? 'Not on the ballot here' : f === 'field' ? 'Too few homes' : f === 'money' ? 'No data' : 'No registered voters';
    const gaps = fillIds().some(id => COLORS.get(id) === THEME.nodata);
    lg.innerHTML = legendTxt() + (gaps ? `<div class="row"><i style="background:${THEME.nodata}"></i><span>${none}</span></div>` : '')
      + (FADED.size ? `<div class="row"><i style="background:${cols[Math.floor(cols.length / 2)] || '#ccc'};opacity:.3"></i><span>Faded: unreliable</span></div>` : '')
      + `<div class="lnote">${m === 'margin' ? 'D+20 means Democrats outnumber Republicans by 20 points.' : state.metric === 'r' && state.res.v === 'change' ? 'Percentage points, counted from the votes for each office.' : diverging ? 'Points ahead, as a share of all votes for the office.' : SORTED.length > 2 ? `Lowest ${fmtValue(SORTED[SORTED.length - 1])}, highest ${fmtValue(SORTED[0])}. Each color holds about the same number of ${LEVELS[state.level].plural}.` : ''}</div>`;
  }
  $('#layerDesc').textContent = metricDesc();
  $('#layerSrc').textContent = metricSrc();
}
function unavailText() {
  const m = state.metric, lv = levelsFor(m);
  if (famOf(m) === 'elections') {
    const c = curC();
    if (c && (state.level === 'tract' || state.level === 'zip')) return 'Election results come by election district, which don’t fit inside census tracts or ZIP codes.';
    if (c && c.group && c.party) return `Each ${LEVELS[c.scope[0]].name.toLowerCase()} primary had its own candidates, so this works by ${LEVELS[c.scope[0]].name.toLowerCase()} or election district.`;
  }
  if (state.level === 'zip') return 'Only political donations are counted by ZIP code.';
  return `This is counted by ${lv.map(l => LEVELS[l].by.toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' or $1')}.`;
}
const EL_CHIP = {'2026-general':'Nov 2026', '2024-general':'Nov 2024', '2025-primary':'June 2025', '2025-general':'Nov 2025', '2026-primary':'June 2026'};
const PARTY_SHORT = {Democratic:'Dem', Republican:'Rep', Conservative:'Con', 'Working Families':'WFP'};
const raceShort = c => { const t = c.title.replace('President/Vice President', 'President').replace('Governor/Lieutenant Governor', 'Governor').replace(/^(Democratic|Republican|Conservative|Working Families) Primary: /, ''); return c.party ? `${PARTY_SHORT[c.party] || c.party} ${t.toLowerCase().startsWith('mayor') ? 'mayor' : t}` : t; };
function electionControls() {
  const E = curE(); if (!E) return '<p class="caption">Loading results</p>';
  const c = curC(), opts = candOptions(c), vs = viewsFor(c);
  const turnoutAny = c && (E.roll || E.near) && !useFinal(c);
  let h = `<div class="seg" role="radiogroup" aria-label="What to show">${vs.map(([k, l]) => `<button type="button" role="radio" data-v="${k}" aria-checked="${k === state.res.v}" ${k === 'turnout' && !turnoutAny ? 'disabled title="Turnout needs a voter roll from the same time; shown for both 2026 elections and the November 2025 general."' : ''}>${l}</button>`).join('')}</div>`;
  if (c && c.rcv) h += `<div class="seg" role="radiogroup" aria-label="Ranked-choice round"><button type="button" role="radio" data-r="1" aria-checked="${state.res.round !== 'final'}">First choices</button><button type="button" role="radio" data-r="final" aria-checked="${state.res.round === 'final'}">Final round</button></div>`;
  const sel = (id, val, lab) => `<label class="field-row"><span class="label">${lab}</span><select id="${id}">${opts.map(v => `<option value="${esc(v)}" ${v === val ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>`;
  const prop = c && !c.group && prep(c).proposal;
  if (state.res.v === 'share' && !prop) h += sel('optA', state.res.a, c && c.group ? 'Party' : 'Candidate');
  if (state.res.v === 'h2h') h += `<div class="two">${sel('optA', state.res.a, 'Candidate')}${sel('optB', state.res.b, 'Against')}</div>`;
  if (state.res.v === 'change') {
    const B = new Map(); for (const [e, id, title, cands] of baseRaces()) { const k = `${ELSHORT[e]} · ${title}`; B.set(k, cands.slice(0, 3).map(n => [JSON.stringify([e, id, n]), n])); }
    const on = JSON.stringify([state.res.be, state.res.bc, state.res.bb]);
    h += `<div class="two">${sel('optA', state.res.a, 'Candidate')}<label class="field-row"><span class="label">Compared with</span><select id="optBase">${[...B].map(([g, l]) => `<optgroup label="${esc(g)}">${l.map(([v, n]) => `<option value="${esc(v)}" ${v === on ? 'selected' : ''}>${esc(shortName(n))}, ${esc(g.split(' · ')[0])}</option>`).join('')}</optgroup>`).join('')}</select></label></div><p class="caption">Green means a bigger share of the vote than in the other race, orange a smaller one.${state.level === 'ed' && !changeOK('ed') ? ' Election district lines changed between these two elections, so pick a bigger kind of district.' : ''}</p>`;
  }
  if (c && !c.group && state.res.v !== 'change') {
    const p = prep(c);
    let items = p.cands.map(cd => ({name:cd.name, color:cd.color, votes:cd.votes})), denom = Object.values(c.rows).reduce((s, r) => s + r.slice(1).reduce((a, b) => a + b, 0), 0), note = c.vote_for > 1 ? ` Vote for ${c.vote_for}; shares are of all votes.` : '';
    if (useFinal(c)) { const fr = c.rcv.rounds[c.rcv.rounds.length - 1]; items = c.rcv.finalists.map(n => ({name:n, color:colorOfCand(c, n), votes:fr[n]})); denom = items.reduce((s, x) => s + x.votes, 0); note = ` Final round after ${c.rcv.rounds.length - 1} rounds; shares of ballots still counting.`; }
    items.sort((a, b) => b.votes - a.votes);
    h += `<div class="cbars">${items.slice(0, 4).map(it => `<div class="cbar"><span class="cn">${esc(it.name)}</span><span class="ct"><i style="width:${(it.votes / denom * 100).toFixed(1)}%;background:${it.color}"></i></span><b>${pf(it.votes / denom * 100)}</b></div>`).join('')}</div>
      <p class="caption">${fmt(c.ballots)} ballots${c.scope[0] !== 'city' && c.scope_name ? ` in ${esc(c.scope_name)}` : ' citywide'}.${note}</p>`;
  } else if (c && c.group) h += `<p class="caption">${c.members.length} separate races, each shown in its own district.</p>`;
  const notes = [];
  if (!E.same_lines_as_map && state.level === 'ed') notes.push(`This election used older election district lines (${E.vintage.toUpperCase()}), so the map shows those. Click one to see its result.`);
  if (state.res.v === 'turnout') notes.push(E.roll ? `Turnout compares ballots with everyone registered on ${longDate(E.roll.asof)}.` : E.id === '2025-general' ? 'Turnout compares ballots with February 2026 registration, three months after the election.' : `Turnout compares ballots with ${c && c.party ? 'enrolled ' + c.party + 's' : 'registered voters'} in February 2026.`);
  if (notes.length) h += `<p class="note">${notes.map(esc).join(' ')}</p>`;
  h += '<div><button type="button" class="link" id="resDl">Download these results</button></div>';
  return h;
}
function wireControls() {
  $$('#layerControls [data-s]').forEach(b => b.addEventListener('click', () => { state.status = +b.dataset.s; refreshMap(); renderSheet(); }));
  $$('#layerControls [data-c]').forEach(b => b.addEventListener('click', () => { state.cmode = b.dataset.c; refreshMap(); }));
  const fl = $('#fadeLow'); if (fl) fl.addEventListener('change', e => { state.fade = e.target.checked; refreshMap(); });

  $$('#layerControls [data-v]').forEach(b => b.addEventListener('click', async () => { state.res.v = b.dataset.v; await ensureResults(); refreshMap(); }));
  $$('#layerControls [data-r]').forEach(b => b.addEventListener('click', async () => { state.res.round = b.dataset.r; await ensureResults(); refreshMap(); renderSheet(); }));
  const a = $('#optA'); if (a) a.addEventListener('change', e => { state.res.a = e.target.value; if (state.res.b === state.res.a) state.res.b = candOptions(curC()).find(x => x !== state.res.a); refreshMap(); });
  const b = $('#optB'); if (b) b.addEventListener('change', e => { state.res.b = e.target.value; refreshMap(); });
  const bs = $('#optBase'); if (bs) bs.addEventListener('change', async e => { [state.res.be, state.res.bc, state.res.bb] = JSON.parse(e.target.value); await ensureResults(); refreshMap(); renderSheet(); writeHash(); });
  const d = $('#resDl'); if (d) d.addEventListener('click', downloadResults);
}
async function ensureResults() {
  const E = await loadElection(state.res.e);
  if (!state.res.c || !E.byId.get(state.res.c)) state.res.c = contestGroups(E)[0][1][0].id;
  const c = E.byId.get(state.res.c);
  if (!c.rcv) state.res.round = '1';
  const vs = viewsFor(c).map(v => v[0]);
  if (!vs.includes(state.res.v)) state.res.v = vs[0];
  if (state.res.v === 'share' && prep(c.group ? c.members[0] : c).proposal) state.res.a = 'Yes';
  const opts = candOptions(c);
  if (!opts.includes(state.res.a)) state.res.a = opts[0];
  if (!opts.includes(state.res.b) || state.res.b === state.res.a) state.res.b = opts.find(x => x !== state.res.a) || null;
  if (state.res.v === 'change') { if (!state.res.be || !ELIX.contests.some(x => x[0] === state.res.be && x[1] === state.res.bc && x[3].includes(state.res.bb)) || state.res.be === state.res.e && state.res.bc === state.res.c) Object.assign(state.res, defaultBase()); await loadElection(state.res.be); }
  if (state.level === 'ed' && !E.same_lines_as_map) await loadVintageFeat(state.res.e);
}
async function needMetric(m) {
  const f = famOf(m);
  if (f === 'residents') await loadCensus();
  if (f === 'field') await loadDoors();
  if (f === 'conditions') await loadConds();
  if (f === 'money') { if (m === 'm:fund') await loadFund(); else await loadDon(); }
  if (f === 'elections') await ensureResults();
}
async function setMetric(m) {
  closeFind();
  $('#layerTitle').textContent = 'Loading';
  try { await needMetric(m); } catch (e) { toast('That data didn’t load. Check your connection and try again.'); renderCard(); return; }
  state.metric = m; state.lastM[famOf(m)] = m;
  const lv = levelsFor(m);
  if (!lv.includes(state.level)) { state.level = lv[0]; await needLevel(state.level); }
  if (m === 'r') await ensureResults();
  refreshMap(); renderSheet();
}
// ---------- find places: a sentence the visitor fills in, with the matches lit up on the map ----------
// state.find = {within:'cc:28' or '', rules:[[measure, 'ge' or 'le', number], ...]}
const FIND_LEVELS = ['ed','cc','ad','sd','cb'];
let FMATCH = null, FCACHE = new Map();
function findMeasures(lvl) {
  const L = [['Voters', [['blank','Voters in no party','%'], ['dem','Democrats','%'], ['rep','Republicans','%'], ['total','Registered voters',''], ['inactive','Inactive voters','%']]]];
  if (HIST && lvl !== 'cb') { const e = []; HIST.races.forEach((R, i) => { if (lvl === 'ed' && i !== HIST.races.length - 1) return; if (R.e !== '2025-primary') e.push([`h:${i}:t`, `Turnout, ${R.when}`, '%']); R.cands.slice(0, 2).forEach((c, k) => e.push([`h:${i}:${k}`, `${shortName(c[0])}, ${R.when}${R.e === '2025-primary' ? ' primary' : ''}`, '%'])); }); L.push(['Elections', e.reverse()]); }
  const unit = i => !i.type ? '%' : i.type === 'usd' ? '$' : '';
  L.push(['People', KEY_SET.map(k => CIK[k]).filter(Boolean).map(i => ['c:' + i.k, i.short || i.label, unit(i)])]);
  L.push(['Homes', FIELD.map(f => ['f:' + f.k, f.label, f.type ? '' : '%'])]);
  L.push(['Neighborhood', COND.map(c => ['k:' + c.k, c.label, `per 1,000 ${c.per === 'hu' ? 'homes' : 'residents'}`])]);
  return L;
}
const findMeasure = m => { for (const [, l] of findMeasures(state.level === 'cb' ? 'cc' : state.level)) for (const x of l) if (x[0] === m) return x; return null; };
function findRaw(m, lvl, id) {
  if (m.startsWith('h:')) {
    const [, i, k] = m.split(':'), R = HIST.races[i];
    if (lvl === 'ed') { const E = RES[R.e], c = E && E.byId.get(R.c), r = c && unitRes('ed', id, E, c); if (!r || !r.tot) return null; if (k === 't') return turnoutOf(c, 'ed', id, r, E); const it = r.items.find(x => x.name === R.cands[k][0]); return it ? it.votes / r.tot * 100 : 0; }
    const h = HIST.rows[lvl] && HIST.rows[lvl][id], r = h && h[i]; if (!r || !r[1]) return null; return k === 't' ? (r[2] ? r[0] / r[2] * 100 : null) : r[3 + +k] / r[1] * 100;
  }
  const f = famOf(m);
  if (f === 'residents') return cval(CIK[m.slice(2)], unitCtx(lvl, id));
  if (f === 'field') return fieldValue(m.slice(2), lvl, id);
  if (f === 'conditions') return condValue(m.slice(2), lvl, id, 'rate');
  const u = AGG[lvl].get(id); return u && u.v[6] >= (m === 'total' ? 1 : 25) ? metricValue(u.v, m, 0) : null;
}
function findCol(m) {   // every place's value once, with the middle and the range
  const w = state.find ? state.find.within : '', all = state.level + '|' + m, key = all + '|' + w; if (FCACHE.has(key)) return FCACHE.get(key);
  let V = FCACHE.get(all); if (!V) { V = new Map(); for (const id of AGG[state.level].keys()) { const x = findRaw(m, state.level, id); if (x != null && isFinite(x)) V.set(id, x); } FCACHE.set(all, V); }
  const a = [...V].filter(([id]) => inPlace(id, w)).map(x => x[1]).sort((x, y) => x - y), q = p => a.length ? a[Math.min(a.length - 1, Math.floor(a.length * p))] : 0, o = {V, q};
  FCACHE.set(key, o); return o;
}
const fmtFind = (m, x) => { const [, , u] = findMeasure(m) || ['', '', '']; return x == null ? '–' : u === '%' ? x.toFixed(1) + '%' : u === '$' ? usd(Math.round(x)) : x >= 100 ? fmt(Math.round(x)) : x.toFixed(1).replace(/\.0$/, ''); };
const roundFor = (m, x) => { const [, , u] = findMeasure(m); if (u === '%') return Math.round(x); if (u === '$') return Math.round(x / 1000) * 1000; return x >= 1000 ? Math.round(x / 100) * 100 : x >= 20 ? Math.round(x) : +x.toFixed(1); };
const findNeeds = () => Promise.all([loadHist().catch(() => null), ...state.find.rules.map(([m]) => m.startsWith('h:') ? loadHist().then(() => state.level === 'ed' ? loadElection(HIST.races[+m.split(':')[1]].e) : null) : needMetric(m)), loadDoors(), state.find.within.startsWith('cb') ? loadBoards() : null]);
function inPlace(id, w) {
  if (!w) return true; const [l, ...r] = w.split(':'), k = isId(l, r.join(':'));
  if (state.level === 'ed') return l === 'cb' ? !!(AGG.cb.get(k) && AGG.cb.get(k).eds.includes(id)) : EDM[id][l] === k;
  if (state.level === 'cb') return l === 'boro' && CB_BORO[Math.floor(id / 100)] === k;
  const eds = AGG[state.level].get(id).eds; return eds.filter(e => EDM[e] && EDM[e][l] === k).length * 2 > eds.length;
}
// what people look for, in their words. Each one knows which way to sort, so nobody has to type a number
const GOALS = [
  ['Voting', [['h:3:t','le','lowest turnout in November 2026'], ['h:3:t','ge','highest turnout in November 2026'], ['c:reg','le','fewest eligible people registered'], ['blank','ge','most voters in no party'], ['dem','ge','most Democrats'], ['rep','ge','most Republicans'], ['total','ge','most registered voters']]],
  ['People', [['c:age65p','ge','most residents 65 and over'], ['c:renter','ge','most renters'], ['c:med_inc','le','lowest household income'], ['c:med_inc','ge','highest household income'], ['c:fborn','ge','most residents born outside the U.S.'], ['c:lep_hh','ge','most homes with little English spoken'], ['f:pnycha','ge','most public housing'], ['f:p50','ge','most homes in big buildings']]],
  ['Housing', [['k:311_heat','ge','most heat and hot water complaints'], ['k:hpd_c','ge','most hazardous housing violations'], ['k:evict_evict','ge','most evictions'], ['k:311_housing','ge','most apartment repair complaints']]],
  ['Streets and safety', [['k:311_rodent','ge','most rat and mouse complaints'], ['k:311_trash','ge','most trash complaints'], ['k:311_noise','ge','most noise complaints'], ['k:311_parking','ge','most illegal parking complaints'], ['k:311_street','ge','most street and sidewalk complaints'], ['k:311_homeless','ge','most calls about homelessness'], ['k:nypd_violent','ge','most violent felonies'], ['k:nypd_property','ge','most burglary and theft']]]
];
const goalText = (m, op) => { for (const [, l] of GOALS) for (const g of l) if (g[0] === m && g[1] === op) return g[2]; const x = findMeasure(m); return `${op === 'le' ? 'lowest' : 'highest'} ${x ? x[1].charAt(0).toLowerCase() + x[1].slice(1) : ''}`; };
const goalOK = (m, lvl) => lvl !== 'cb' || !m.startsWith('h:');
const TOPS = lvl => lvl === 'ed' ? [10, 25, 50, 100] : [5, 10, 20];
const MIN_ED = 150;   // very small election districts swing on a handful of people
const upper = t => t.charAt(0).toUpperCase() + t.slice(1);
// "cc:28~top25~h:3:t,le" is a ranked list, "cc:28~blank,ge,24" uses exact numbers
function parseFind(t) {
  const [w, ...r] = t.split('~'), tm = /^top(\d+)$/.exec(r[0] || ''), top = tm ? Math.min(100, Math.max(1, +tm[1])) : 0;
  const rules = (tm ? r.slice(1) : r).map(x => x.split(',')).filter(x => validMetric(x[0]) || /^h:\d:(t|\d)$/.test(x[0])).filter(x => tm ? x.length >= 2 : x.length === 3 && isFinite(+x[2])).slice(0, tm ? 2 : 4).map(x => [x[0], x[1] === 'le' ? 'le' : 'ge', tm ? null : +x[2]]);
  return {within:w, top, rules};
}
const findSpec = F => [F.within, ...(F.top ? ['top' + F.top] : []), ...F.rules.map(r => F.top ? r.slice(0, 2).join(',') : r.join(','))].join('~');
let FRANK = [];
function runFind() {
  const F = state.find; FMATCH = new Set(); FRANK = []; if (!F) return FMATCH;
  const cols = F.rules.map(([m]) => findCol(m).V), better = ([, op], a, b) => op === 'ge' ? b - a : a - b;
  let ids = [...AGG[state.level].keys()].filter(id => inPlace(id, F.within));
  if (F.top) {
    ids = ids.filter(id => cols.every(c => c.get(id) != null) && (state.level !== 'ed' || AGG.ed.get(id).v[6] >= MIN_ED));
    if (F.rules.length === 1) ids.sort((a, b) => better(F.rules[0], cols[0].get(a), cols[0].get(b)));
    else {   // two things at once: the average of a place's rank on each
      const score = new Map(ids.map(id => [id, 0]));
      F.rules.forEach((r, i) => { const o = [...ids].sort((a, b) => better(r, cols[i].get(a), cols[i].get(b))); let at = 0; o.forEach((id, k) => { if (k && cols[i].get(id) !== cols[i].get(o[k - 1])) at = k; score.set(id, score.get(id) + at); }); });
      ids.sort((a, b) => score.get(a) - score.get(b));
    }
    FRANK = ids.slice(0, F.top);
  } else {
    FRANK = ids.filter(id => F.rules.every(([, op, n], i) => { const x = cols[i].get(id); return x != null && (op === 'ge' ? x >= n : x <= n); }));
    if (cols[0]) FRANK.sort((a, b) => better(F.rules[0], cols[0].get(a), cols[0].get(b)));
  }
  return FMATCH = new Set(FRANK);
}
async function openFind(F, lvl) {
  if (typeof F === 'string') F = parseFind(F);
  if (state.hood) dropHood(); state.focus = null; state.addr = null; state.tab = 'overview';
  const l = lvl || state.level; $('#sheetBody').innerHTML = '<p class="caption">Loading</p>'; $('#sheetHead').innerHTML = ''; $('#sheetTabs').hidden = true;
  if (!F.rules.length) { F.rules = [l === 'cb' ? ['k:311_heat', 'ge', null] : ['h:3:t', 'le', null]]; F.top = F.top || (l === 'ed' ? 25 : 10); }
  try { state.level = FIND_LEVELS.includes(l) ? l : 'ed'; await needLevel(state.level); state.find = F; await findNeeds(); }
  catch (e) { state.find = null; toast('That didn’t load. Try again.'); refreshMap(); renderSheet(); return; }
  drawFind(true); if (NARROW()) { mapOpen(false); scrollTo({top:0}); }
}
let findEdge = null;
function showEdge() {
  if (findEdge) { map.removeLayer(findEdge); findEdge = null; }
  if (!state.find || !state.find.within) return; const [l, ...r] = state.find.within.split(':'), k = isId(l, r.join(':')), f = (FEAT[l] || []).find(x => (l === 'cb' ? +x.id : x.properties[l]) === k);
  if (f) findEdge = L.geoJSON(f, {renderer:ovRenderer, pane:'ov', interactive:false, style:{fill:false, color:THEME.sel, weight:2.6}}).addTo(map);
}
function closeFind() { if (!state.find) return; state.find = null; FMATCH = null; showEdge(); }
function drawFind(fit) {
  runFind(); refreshMap(); showEdge(); renderSheet();
  if (fit && state.find.within) { const b = L.latLngBounds([]); for (const id of AGG[state.level].keys()) if (inPlace(id, state.find.within)) { const l = layerById.get(id); if (l) b.extend(l.getBounds()); } if (b.isValid()) fitTo(b, 15, true); }
}
function findHTML() {
  const F = state.find, lvl = state.level, M = findMeasures(lvl), ids = FRANK, cols = F.rules.map(([m]) => findCol(m).V);
  let reg = 0, homes = 0; for (const id of ids) { reg += AGG[lvl].get(id).v[6]; const a = doorsOf(lvl, id); if (a) homes += a[DF.units]; }
  const wOpt = (l, k) => `<option value="${l}:${esc(k)}" ${F.within === `${l}:${k}` ? 'selected' : ''}>${esc(unitLong(l, k))}</option>`, grp = (n, l) => `<optgroup label="${n}">${sortIds(l).map(k => wOpt(l, k)).join('')}</optgroup>`;
  const within = `<option value="">New York City</option>${grp('Boroughs', 'boro')}${lvl === 'ed' ? grp('Council', 'cc') + grp('Assembly', 'ad') + grp('State Senate', 'sd') + (BOARDS ? grp('Community districts', 'cb') : '') : ''}`;
  const levels = `<select class="field" id="fLvl" aria-label="What to list">${FIND_LEVELS.map(l => `<option value="${l}" ${l === lvl ? 'selected' : ''}>${esc(LEVELS[l].plural)}</option>`).join('')}</select>`, where = `<select class="field" id="fIn" aria-label="Where">${within}</select>`;
  const goal = ([m, op], i) => `<select class="field rg" data-i="${i}" aria-label="${i ? 'And also' : 'What to look for'}">${GOALS.map(([g, l]) => `<optgroup label="${g}">${l.filter(x => goalOK(x[0], lvl)).map(x => `<option value="${x[0]},${x[1]}" ${x[0] === m && x[1] === op ? 'selected' : ''}>${esc(x[2])}</option>`).join('')}</optgroup>`).join('')}${GOALS.some(([, l]) => l.some(x => x[0] === m && x[1] === op)) ? '' : `<option value="${esc(m)},${op}" selected>${esc(goalText(m, op))}</option>`}</select>`;
  const rule = ([m, op, n], i) => { const [, , u] = findMeasure(m) || ['', '', ''], c = findCol(m); return `<div class="rule" data-i="${i}">
      <select class="field rm" aria-label="Measure">${M.map(([g, l]) => `<optgroup label="${g}">${l.map(x => `<option value="${esc(x[0])}" ${x[0] === m ? 'selected' : ''}>${esc(x[1])}</option>`).join('')}</optgroup>`).join('')}</select>
      <select class="field ro" aria-label="At least or at most"><option value="ge" ${op === 'ge' ? 'selected' : ''}>at least</option><option value="le" ${op === 'le' ? 'selected' : ''}>at most</option></select>
      <span class="rn"><input class="field" type="number" inputmode="decimal" step="any" value="${n}" aria-label="Number"><span>${esc(u.startsWith('per') ? '' : u)}</span></span>
      ${F.rules.length > 1 ? '<button type="button" class="x rx" aria-label="Remove this rule">×</button>' : ''}
      <p class="caption">${u.startsWith('per') ? `A year, ${esc(u)}. ` : ''}${F.within ? 'Here, half' : 'Half'} of ${esc(LEVELS[lvl].plural)} are under ${esc(fmtFind(m, c.q(.5)))}, and one in five is over ${esc(fmtFind(m, c.q(.8)))}.</p></div>`; };
  const rough = lvl === 'ed' && F.rules.some(([m]) => m.startsWith('c:')), many = LEVELS[lvl].plural, one = many.replace(/s$/, ''), two = F.rules.length > 1, yearly = F.rules.map(([m]) => (findMeasure(m) || [])[2]).filter(u => u && u.startsWith('per'));
  const row = (id, i) => `<li><button type="button" class="mv" data-fid="${esc(id)}">${F.top ? `<i>${i + 1}</i>` : ''}<span>${esc(lvl === 'cb' ? unitLong(lvl, id) : lvl === 'cc' || lvl === 'ad' || lvl === 'sd' ? (REPS[lvl][String(id)] && !REPS[lvl][String(id)].vacant ? `District ${id}` : unitName(lvl, id)) : unitName(lvl, id))}<small>${esc(lvl === 'ed' && EDM[id] ? `${EDM[id].boro}, Council ${EDM[id].cc}` : lvl === 'cc' && REPS.cc[String(id)] && REPS.cc[String(id)].area ? REPS.cc[String(id)].area.split(', ').slice(0, 2).join(', ') : lvl === 'cb' ? '' : [...new Set(AGG[lvl].get(id).eds.map(e => EDM[e].boro))].join(', '))}</small></span><b>${cols.slice(0, 2).map((c, k) => esc(fmtFind(F.rules[k][0], c.get(id)))).join('<br>')}</b></button></li>`;
  const head = F.top ? `<h2 class="sheet-title">${esc(upper(F.rules.map(r => goalText(r[0], r[1])).join(' and ')))}</h2>` : '<h2 class="sheet-title">Places that fit your numbers</h2>';
  const ask = F.top ? `<div class="ask"><span>Top</span><select class="field" id="fTop" aria-label="How many">${[...new Set([...TOPS(lvl), F.top])].sort((a, b) => a - b).map(n => `<option ${n === F.top ? 'selected' : ''}>${n}</option>`).join('')}</select>${levels}<span>in</span>${where}<span>with the</span>${goal(F.rules[0], 0)}${two ? `<span>and</span><span class="pair">${goal(F.rules[1], 1)}<button type="button" class="x" id="fDrop" aria-label="Remove the second one">×</button></span>` : ''}</div>${two ? '' : '<button type="button" class="link" id="fAnd">Add a second thing to look for</button>'}`
    : `<div class="frow"><label>Show${levels}</label><label>in${where}</label></div>${F.rules.map(rule).join('<p class="caption" style="margin:0">and</p>')}${F.rules.length < 4 ? '<button type="button" class="btn sm" id="fAdd">+ Add a rule</button>' : ''}`;
  return `<div class="find"><div class="fhead">${head}<button type="button" class="x" id="fClose" aria-label="Close">×</button></div>${ask}
    <div class="fres" aria-live="polite">${F.top ? '' : `<b>${ids.length ? `${fmt(ids.length)} ${esc(ids.length === 1 ? one : many)}` : 'Nothing fits'}</b>`}${ids.length ? `<span>${F.top ? 'Together: ' : ''}${fmt(reg)} registered voters · ${fmt(homes)} homes</span>` : `<span>${F.top ? 'No place here has enough people to rank.' : 'Try a lower or higher number.'}</span>`}</div>
    ${ids.length ? `<ul class="flist">${ids.slice(0, F.top ? 100 : 25).map(row).join('')}</ul>${!F.top && ids.length > 25 ? `<p class="caption">First 25 of ${fmt(ids.length)}. Download to get them all.</p>` : ''}
    <div class="billacts"><button type="button" class="btn sm" id="fShare">Copy link</button><button type="button" class="btn sm" id="fDl">Download the list</button></div>` : ''}
    <p class="caption">${[two && F.top ? `Ranked by how high each place comes on both. The first number is ${esc(findMeasure(F.rules[0][0])[1].toLowerCase())}, the second ${esc(findMeasure(F.rules[1][0])[1].toLowerCase())}.` : '', yearly.length && F.top ? `Numbers are for the past 12 months, ${esc([...new Set(yearly)].join(' and '))}.` : '', F.top && lvl === 'ed' ? `Leaves out election districts with under ${MIN_ED} voters.` : ''].filter(Boolean).join(' ')} <button type="button" class="link" id="fMode">${F.top ? 'Set exact numbers instead' : 'Back to the simple list'}</button></p>
    ${rough ? '<p class="note">Census numbers for one election district are rough estimates. Use them to compare areas, not to describe a single block.</p>' : ''}</div>`;
}
function wireFind() {
  const F = state.find, redo = async fit => { try { await findNeeds(); } catch (e) { toast('That data didn’t load. Try again.'); return; } if (state.find === F) drawFind(fit); };
  const keep = sel => { const y = $('#sheetBody').scrollTop; return () => { $('#sheetBody').scrollTop = y; const e = $(sel); if (e) e.focus({preventScroll:true}); }; };
  const on = (id, f, ev = 'click') => { const e = $(id); if (e) e.addEventListener(ev, f); };
  on('#fClose', () => { closeFind(); refreshMap(); renderSheet(); });
  on('#fLvl', async e => {
    const l = e.target.value; F.within = l === 'ed' || F.within.startsWith('boro') ? F.within : ''; try { await needLevel(l); } catch (x) { toast('That map didn’t load. Try again.'); return; }
    state.level = l; const ok = new Set(findMeasures(l).flatMap(([, q]) => q.map(x => x[0]))); F.rules = F.rules.filter(r => ok.has(r[0])); if (!F.rules.length) F.rules = [['blank', 'ge', F.top ? null : 20]];
    if (F.top) F.top = TOPS(l).includes(F.top) ? F.top : l === 'ed' ? 25 : 10; await redo(true); $('#fLvl').focus();
  }, 'change');
  on('#fIn', async e => { F.within = e.target.value; await redo(true); $('#fIn').focus(); }, 'change');
  on('#fTop', async e => { F.top = +e.target.value; await redo(); $('#fTop').focus(); }, 'change');
  $$('#sheetBody .rg').forEach(g => g.addEventListener('change', async e => { const i = +g.dataset.i, v = e.target.value.split(','); F.rules[i] = [v[0], v[1], null]; await redo(); const n = $(`#sheetBody .rg[data-i="${i}"]`); if (n) n.focus(); }));
  on('#fAnd', async () => { const has = F.rules[0][0], m = [['c:renter','ge'], ['total','ge']].find(x => x[0] !== has); F.rules.push([...m, null]); await redo(); const n = $('#sheetBody .rg[data-i="1"]'); if (n) n.focus(); });
  on('#fDrop', async () => { F.rules.pop(); await redo(); });
  on('#fMode', async () => { await findNeeds(); if (F.top) { F.rules = F.rules.map(([m, op]) => [m, op, roundFor(m, findCol(m).q(op === 'ge' ? .8 : .2))]); F.top = 0; } else { F.top = state.level === 'ed' ? 25 : 10; F.rules = F.rules.slice(0, 2).map(([m, op]) => [m, op, null]); } await redo(); });
  $$('#sheetBody .rule').forEach(d => {
    const i = +d.dataset.i, r = F.rules[i], again = k => { const f = keep(`#sheetBody .rule[data-i="${i}"] ${k}`); return redo().then(f); };
    d.querySelector('.rm').addEventListener('change', async e => { r[0] = e.target.value; try { await findNeeds(); } catch (x) { toast('That data didn’t load. Try again.'); return; } r[2] = roundFor(r[0], findCol(r[0]).q(r[1] === 'ge' ? .8 : .2)); again('.rm'); });
    d.querySelector('.ro').addEventListener('change', e => { r[1] = e.target.value; r[2] = roundFor(r[0], findCol(r[0]).q(r[1] === 'ge' ? .8 : .2)); again('.ro'); });
    d.querySelector('.rn input').addEventListener('change', e => { const n = parseFloat(e.target.value); if (isFinite(n)) { r[2] = n; again('.rn input'); } });
    const x = d.querySelector('.rx'); if (x) x.addEventListener('click', () => { F.rules.splice(i, 1); redo(); });
  });
  on('#fAdd', async () => { const used = new Set(F.rules.map(r => r[0])), m = ['total','c:renter','f:p50','dem'].find(k => !used.has(k)); F.rules.push([m, 'ge', 0]); await findNeeds(); F.rules[F.rules.length - 1][2] = roundFor(m, findCol(m).q(.5)); await redo(); const l = $$('#sheetBody .rm'); l[l.length - 1].focus(); });
  on('#fShare', copyLink);
  on('#fDl', () => { const lvl = state.level, H = F.rules.map(r => findMeasure(r[0])); saveCsv(`open-nyc-${LEVELS[lvl].file}-list.csv`, [[...(F.top ? ['rank'] : []), lvl === 'ed' ? 'election_district' : LEVELS[lvl].name.toLowerCase().replace(/ /g, '_'), ...(lvl === 'ed' ? ['borough','council','assembly','senate'] : []), 'registered_voters', 'democrats', 'republicans', 'no_party', 'homes', ...H.map(h => `${h[1]}${h[2] ? ` (${h[2]})` : ''}`)], ...FRANK.map((id, i) => { const v = AGG[lvl].get(id).v, a = doorsOf(lvl, id), e = EDM[id]; return [...(F.top ? [i + 1] : []), lvl === 'cb' ? unitName(lvl, id) : id, ...(lvl === 'ed' ? [e.boro, e.cc, e.ad, e.sd] : []), v[6], v[0], v[1], v[5], a ? a[DF.units] : '', ...F.rules.map(r => { const x = findCol(r[0]).V.get(id); return x == null ? '' : +x.toFixed(2); })]; })]); });
  $$('#sheetBody [data-fid]').forEach(b => b.addEventListener('click', () => focusPlace(state.level, isId(state.level, b.dataset.fid), {zoom:true})));
}
const nextFrame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r)));
async function setLevel(l) {
  closeFind();
  $('#layerTitle').textContent = 'Loading'; await nextFrame();
  try { await needLevel(l); } catch (e) { toast('That map didn’t load. Try again.'); renderCard(); return; }
  state.level = l;
  if (state.metric === 'r') await ensureResults();
  refreshMap(); renderTray();
  if (state.focus && state.focus.lvl !== l) {
    // keep the same place in view: the district at the new level that holds the focused place
    const nf = translateFocus(state.focus, l); if (nf != null) { state.focus = {lvl:l, id:nf}; restyle(); renderLabels(); }
  }
  renderSheet(); writeHash();
}
function translateFocus(fc, l) {
  if (state.addr && state.addr.ed != null) { const ed = state.addr.ed; return l === 'ed' ? ed : l === 'tract' ? state.addr.tract : l === 'zip' ? state.addr.zip : l === 'cb' ? state.addr.cb : EDM[ed] ? EDM[ed][l] : null; }
  if (fc.lvl === 'ed' && EDM[fc.id] && ['cc','ad','sd','cd','boro'].includes(l)) return EDM[fc.id][l];
  return null;
}
$('#levelSel').addEventListener('change', e => setLevel(e.target.value));


// ---------- picking what the map shows: a topic, then a measure, one click each ----------
const PICKS = {
  voters: [['dem','Democrats'], ['rep','Republicans'], ['blank','No party'], ['margin','Dem minus Rep'], ['total','Registered'], ['inactive','Inactive']],
  residents: [['c:med_inc','Income'], ['c:reg','Voters per 100 eligible'], ['c:hisp','Hispanic'], ['c:nhblack','Black'], ['c:nhasian','Asian'], ['c:nhwhite','White'], ['c:fborn','Born abroad'], ['c:renter','Renters']],
  field: [['f:units','Homes'], ['f:vph','Voters per 100 homes'], ['f:p1_2','1 or 2 units'], ['f:p3_9','3 to 9 units'], ['f:p10_49','10 to 49 units'], ['f:p50','50+ units'], ['f:pnycha','NYCHA']],
  conditions: [['k:311_total','All 311'], ['k:311_noise','Noise'], ['k:311_heat','No heat'], ['k:311_rodent','Rodents'], ['k:hpd_total','Housing violations'], ['k:evict_evict','Evictions'], ['k:nypd_total','All crime'], ['k:nypd_violent','Violent crime']],
  money: [['m:fund','Council funding'], ['m:cfb','City donations'], ['m:cfb_pc','City, per resident'], ['m:fec','Federal donations'], ['m:fec_pc','Federal, per resident'], ['m:fec_dem','Federal to Democrats']]
};
const DEFAULT_OF = {voters:'dem', elections:'r', residents:'c:med_inc', field:'f:units', conditions:'k:311_total', money:'m:fund'};
const MORE = {
  voters: () => [['Party enrollment', METRICS.map(x => [x.k, x.label])]],
  residents: () => CATS.slice(1).map(c => [c.label, CI.filter(i => i.cat === c.k).map(i => ['c:' + i.k, i.label])]),
  conditions: () => ['311 requests', 'Housing', 'Crime'].map(g => [g, COND.filter(x => x.g === g).map(x => ['k:' + x.k, x.label])])
};
function renderPicker() {
  const m = state.metric, f = famOf(m);
  $('#topics').innerHTML = FAMS.map(x => `<button type="button" role="tab" data-fam="${x.k}" aria-selected="${x.k === f}" title="${esc(x.sub)}">${esc(x.label)}</button>`).join('');
  let h = '';
  if (PICKS[f]) {
    const picks = PICKS[f].filter(([k]) => validMetric(k)), inPicks = picks.some(([k]) => k === m);
    h = `<div class="chips">${picks.map(([k, l]) => `<button type="button" class="chip" data-m="${k}" aria-pressed="${k === m}">${esc(l)}</button>`).join('')}</div>`;
    if (MORE[f]) {
      const groups = MORE[f](), n = groups.reduce((t, [, l]) => t + l.length, 0);
      h += `<select class="more" id="moreSel" aria-label="Every ${esc(FAMK[f].label.toLowerCase())} measure"><option value="" ${inPicks ? 'selected' : ''}>All ${n} measures</option>${groups.map(([g, l]) => `<optgroup label="${esc(g)}">${l.map(([k, lab]) => `<option value="${k}" ${!inPicks && k === m ? 'selected' : ''}>${esc(lab)}</option>`).join('')}</optgroup>`).join('')}</select>`;
    }
  }
  if (f === 'elections') h = electionPicks();
  $('#picks').innerHTML = h; $('#picks').hidden = !h;
}
function electionPicks() {
  const E = curE(); if (!E) return '';
  const top = (contestGroups(E)[0][1] || []).slice(0, 4);
  const raceOpts = contestGroups(E).filter(([, l]) => l.length).map(([g, l]) => `<optgroup label="${esc(g)}">${l.map(x => `<option value="${esc(x.id)}" ${x.id === state.res.c ? 'selected' : ''}>${esc(x.title.replace(/^(Democratic|Republican|Conservative|Working Families) Primary: /, '$1: '))}</option>`).join('')}</optgroup>`).join('');
  const n = contestGroups(E).reduce((t, [, l]) => t + l.length, 0);
  return `<div class="seg seg5" role="radiogroup" aria-label="Election">${ELX.slice().sort((a, b) => a.date.localeCompare(b.date)).map(e => `<button type="button" role="radio" data-el="${e.id}" aria-checked="${e.id === state.res.e}">${esc(EL_CHIP[e.id] || ELSHORT[e.id])}</button>`).join('')}</div>
    <div class="chips" aria-label="Main races">${top.map(x => `<button type="button" class="chip" data-rc="${esc(x.id)}" aria-pressed="${x.id === state.res.c}">${esc(raceShort(x))}</button>`).join('')}</div>
    <select id="raceSel" class="more" aria-label="Every race in this election (${n})">${raceOpts}</select>`;
}
$('#topics').addEventListener('click', e => {
  const b = e.target.closest('[data-fam]'); if (!b || b.dataset.fam === famOf(state.metric)) return;
  $$('#topics [data-fam]').forEach(x => x.setAttribute('aria-selected', x === b));
  setMetric(state.lastM[b.dataset.fam] || DEFAULT_OF[b.dataset.fam]);
});
$('#picks').addEventListener('click', e => {
  const b = e.target.closest('[data-m]'); if (!b || b.dataset.m === state.metric) return;
  $$('#picks [data-m]').forEach(x => x.setAttribute('aria-pressed', x === b));
  setMetric(b.dataset.m);
});
$('#picks').addEventListener('change', async e => {
  if (e.target.id === 'moreSel' && e.target.value) setMetric(e.target.value);
  if (e.target.id === 'raceSel') { state.res.c = e.target.value; await ensureResults(); refreshMap(); renderSheet(); }
});
$('#picks').addEventListener('click', async e => {
  const el = e.target.closest('[data-el]'), rc = e.target.closest('[data-rc]');
  if (el && el.dataset.el !== state.res.e) {
    $$('#picks [data-el]').forEach(x => x.setAttribute('aria-checked', x === el)); $('#layerTitle').textContent = 'Loading';
    state.res.e = el.dataset.el; state.res.c = null; await ensureResults(); refreshMap(); renderSheet();
  }
  if (rc && rc.dataset.rc !== state.res.c) {
    $$('#picks [data-rc]').forEach(x => x.setAttribute('aria-pressed', x === rc));
    state.res.c = rc.dataset.rc; await ensureResults(); refreshMap(); renderSheet();
  }
});
async function pickRace(eid, cid, view, cand) {
  state.res.e = eid; state.res.c = cid; state.res.v = view || 'lead'; if (cand) state.res.a = cand;
  const E = await loadElection(eid), c = E.byId.get(cid);
  if (c && c.rcv && cand && !c.rcv.finalists.includes(cand)) state.res.round = '1';
  if (c && c.scope[0] !== 'city' && ['cc','ad','sd','cd','boro'].includes(c.scope[0]) && state.level !== c.scope[0] && state.level !== 'ed') state.level = c.scope[0];
  await setMetric('r');
  if (c && c.scope[1] != null && state.level === c.scope[0]) { const l = layerById.get(c.scope[1]); if (l) fitTo(l.getBounds(), 15, true); }
}

// ---------- the place sheet ----------
const TABS = {overview:'Overview', work:'Bills and votes', voters:'Voters', elections:'Elections', people:'Residents', homes:'Homes', conditions:'311, housing and crime', money:'Council grants'};
function tabsFor(lvl) {
  if (lvl === 'zip') return [];
  if (lvl === 'tract') return ['overview','voters','people','homes'];
  if (lvl === 'cb') return ['overview','voters','people','homes','conditions'];
  return ['overview'].concat(LAWMAKERS.includes(lvl) ? ['work'] : [], ['voters','elections','people','homes','conditions'],lvl === 'cc' ? ['money'] : []);
}
async function focusPlace(lvl, id, opt = {}) {
  if (lvl !== state.level) await setLevel(lvl);
  state.focus = {lvl, id};
  if (!opt.keepTab) state.tab = 'overview';
  if (!opt.keepAddr && state.addr && !(state.addr.ed != null && translateFocus({lvl:'ed', id:state.addr.ed}, lvl) === id)) state.addr = null;
  if (state.hood && !opt.keepHood && !hoodHas(lvl, id)) dropHood();
  lastPlace.set(lvl, id);
  restyle(); renderLabels(); renderSheet(); writeHash();
  if (NARROW() && !opt.keepTab && !opt.stay) { mapOpen(false); scrollTo({top:0}); }
  if (opt.zoom) { const l = layerById.get(id); if (l) fitTo(l.getBounds(), 15, true); }

}
function clearFocus() { state.focus = null; state.addr = null; restyle(); renderLabels(); renderSheet(); writeHash(); }
function toggleCmp(id) {
  const a = state.cmp[state.level], i = a.indexOf(id);
  if (i >= 0) a.splice(i, 1); else a.push(id);
  restyle(); renderLabels(); renderTray(); renderSheetHead(); writeHash();
}
let sheetToken = 0;
async function renderSheet() {
  const tok = ++sheetToken;
  renderAddr();
  const fc = state.focus;
  document.body.classList.toggle('has-place', !!(fc || state.addr || state.hood || state.find));
  if (!fc || fc.lvl !== state.level || !AGG[fc.lvl] || !AGG[fc.lvl].has(fc.id)) {
    if (fc && fc.lvl === state.level && AGG[fc.lvl] && AGG[fc.lvl].size && !AGG[fc.lvl].has(fc.id)) state.focus = null;
    $('#sheetTabs').hidden = true; $('#sheetHead').innerHTML = ''; if (state.find && FMATCH) { $('#sheetBody').innerHTML = findHTML(); wireFind(); return; }
    $('#sheetBody').innerHTML = state.hood ? '' : welcomeHTML(); wireWelcome();
    return;
  }
  renderSheetHead();
  const tabs = tabsFor(fc.lvl);
  if (!tabs.includes(state.tab)) state.tab = tabs[0] || 'overview';
  $('#sheetTabs').hidden = tabs.length < 2 || state.tab === 'overview';
  $('#sheetTabs').innerHTML = tabs.map(t => `<button type="button" role="tab" aria-selected="${t === state.tab}" data-tab="${t}">${TABS[t]}</button>`).join('');
  $$('#sheetTabs [data-tab]').forEach(b => b.addEventListener('click', () => { state.tab = b.dataset.tab; renderSheet(); }));
  const tb = $('#sheetTabs'), selT = tb.querySelector('[aria-selected="true"]');
  if (selT && selT.offsetLeft + selT.offsetWidth > tb.clientWidth) tb.scrollLeft = selT.offsetLeft + selT.offsetWidth - tb.clientWidth + 24;
  const moreT = () => tb.classList.toggle('more', tb.scrollLeft + tb.clientWidth < tb.scrollWidth - 4);
  tb.onscroll = moreT; moreT();
  const body = $('#sheetBody');
  const needs = sheetNeeds(fc.lvl, state.tab);
  const pending = needs.some(p => p.pending);
  if (pending) body.innerHTML = '<p class="caption">Loading</p>';
  try { await Promise.all(needs.map(n => n.p)); } catch (e) { body.innerHTML = '<p class="caption">Some data didn’t load. Try again.</p>'; return; }
  if (tok !== sheetToken) return;
  body.innerHTML = await tabHTML(fc.lvl, fc.id, state.tab);
  if (tok !== sheetToken) return;
  wireSheet(body);
  body.scrollTop = 0;
}
function sheetNeeds(lvl, tab) {
  const n = [];
  const want = (p, done) => n.push({p, pending:!done});
  if (lvl === 'zip') { want(loadDon(), !!DON); return n; }
  if (['overview','people','voters'].includes(tab)) want(loadCensus(), !!model);
  if (['overview','homes'].includes(tab)) want(loadDoors(), !!DOORS);
  if (tab === 'overview') { want(loadSocial(), 'source' in SOCIAL); want(loadRoles(), !!ROLES); want(loadHist().catch(() => null), !!HIST); want(loadBoards().catch(() => null), !!BOARDS); if (lvl === 'cb') want(loadBoardInfo().catch(() => null), !!BOARDINFO); }
  if (tab === 'elections') { want(loadHist().catch(() => null), !!HIST); want(loadDoors().catch(() => null), !!DOORS); }
  if (POLLS_ON && tab === 'overview' && lvl === 'ed') want(loadPolls(), !!POLLS);
  if (POLLS_ON && tab === 'homes') want(loadPolls(), !!POLLS);
  if (tab === 'conditions') want(loadConds(), !!CONDS);
  if (tab === 'money') want(loadFund(), !!FUND);
  return n;
}
function renderSheetHead() {
  const fc = state.focus; if (!fc) return;
  const {lvl, id} = fc, inc = inCmp(id) && lvl === state.level;
  let sub = '';
  if (lvl === 'ed') sub = EDM[id] ? `${EDM[id].boro} · Council ${EDM[id].cc ?? '–'} · Assembly ${EDM[id].ad} · Senate ${EDM[id].sd ?? '–'} · Congress ${EDM[id].cd ?? '–'}` : '';
  else if (lvl === 'tract') sub = `${tractBoro(id)}${TINFO[id] && TINFO[id][0] ? ' · ' + TINFO[id][0] : ''}`;
  else if (lvl === 'zip') sub = DON && DON.labels[id] && DON.labels[id] !== id ? `Includes ZIP codes ${DON.labels[id]}` : 'Political donations by donor ZIP code';
  else if (lvl === 'cb') sub = BOARDINFO && BOARDINFO.get(id) ? BOARDINFO.get(id).neighborhoods || '' : `Served by ${CB_BORO[Math.floor(id / 100)]} Community Board ${id % 100}`;
  else { const u = AGG[lvl].get(id); const boros = [...new Set(u.eds.map(e => EDM[e].boro))]; sub = `${lvl === 'boro' ? '' : boros.join(', ') + ' · '}${fmt(u.eds.length)} election districts`; if (lvl === 'cc' && REPS.cc[String(id)] && REPS.cc[String(id)].area) sub += ` · ${REPS.cc[String(id)].area}`; }
  const p = partial(lvl, id);
  $('#sheetHead').innerHTML = `<div class="row1"><div><div class="label">${esc(LEVELS[lvl].name)}</div><h2 class="sheet-title">${esc(lvl === 'boro' ? id : lvl === 'cb' ? cbName(id) : lvl === 'tract' ? 'Tract ' + tractCode(id) : lvl === 'zip' ? id : 'District ' + id)}</h2></div><button type="button" class="x" id="sheetX" aria-label="Close">×</button></div>
    <div class="sheet-sub">${esc(sub)}</div>${p ? `<p class="note" style="margin-top:6px">Only the NYC part of this district is counted (${p.nyc_share}% of its residents). The rest is in ${esc(p.outside)}.</p>` : ''}
    ${state.find && FMATCH ? '<button type="button" class="link" id="findBack">Back to your list</button>' : ''}
    <div class="sheet-actions"><button type="button" class="btn sm" id="sharePlace">Share</button><button type="button" class="btn sm" id="cmpBtn" aria-pressed="${inc}">${inc ? 'In compare' : 'Compare'}</button><button type="button" class="btn sm" id="dlPlace">Download</button></div>`;
  $('#sharePlace').addEventListener('click', async () => { writeHash(); if (NARROW() && navigator.share) { try { await navigator.share({title:`${unitLong(lvl, id)}, Open NYC`, url:location.href}); } catch (e) {} } else copyLink(); });
  const fb = $('#findBack'); if (fb) fb.addEventListener('click', clearFocus);
  $('#sheetX').addEventListener('click', clearFocus);
  $('#cmpBtn').addEventListener('click', () => { if (state.focus.lvl !== state.level) return; toggleCmp(state.focus.id); });
  $('#dlPlace').addEventListener('click', () => exportUnits(lvl, [id], `nyc_${LEVELS[lvl].file}_${slug(String(id))}`));

}
// the last place looked at, kept only in this browser
const lastPlace = { get() { try { const [l, ...r] = (localStorage.getItem('open-nyc-last') || '').split(':'), id = isId(l, r.join(':')); return AGG[l] && AGG[l].has(id) ? {lvl:l, id} : null; } catch (e) { return null; } }, set(l, id) { try { localStorage.setItem('open-nyc-last', `${l}:${id}`); } catch (e) {} } };
function welcomeHTML() {
  const last = lastPlace.get(), row = (attr, t, sub) => `<button type="button" ${attr}><span><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</span><i aria-hidden="true"></i></button>`;
  return `<div class="welcome"><div><h2 class="sheet-title">Start with where you live</h2><p class="caption" style="margin-top:4px">See who represents you, what they’re working on, and what’s going on around you.</p></div>
    <div class="starts"><button type="button" class="btn primary" id="useLoc">Use my location</button><button type="button" class="btn" data-try="search">Type an address</button></div>
    ${last ? `<nav class="more-rows">${row(`data-try="${last.lvl}:${esc(last.id)}"`, `Back to ${esc(unitLong(last.lvl, last.id))}`)}</nav>` : ''}
    <div class="sec"><h3>Or ask a question</h3><nav class="more-rows" aria-label="Common questions">
      ${row('data-lawdlg="cc:people"', 'Who can run again, and who is term limited?')}
      ${row('data-find="~top10~h:3:t,le" data-by="cc"', 'Where did the fewest people vote?')}
      ${row('data-find="~top10~k:311_heat,ge" data-by="cb"', 'Where are heat and hot water worst?')}
      ${row('data-lawdlg="cc:bills:ready"', 'Which bills have the support to pass but no vote?')}
      ${row('data-lawdlg="cc:hearings"', 'What hearings are coming up?')}
    </nav></div>
    <p class="caption">${NARROW() ? 'Or open the map and tap any place.' : 'Or click any place on the map.'}</p></div>`;
}
function wireWelcome() {
  $$('#sheetBody [data-try]').forEach(b => b.addEventListener('click', () => { const t = b.dataset.try; if (t === 'search') { $('#q').focus(); return; } const [l, ...r] = t.split(':'); focusPlace(l, isId(l, r.join(':')), {zoom:true}); }));
  const u = $('#useLoc'); if (u) u.addEventListener('click', () => {
    if (!navigator.geolocation) { toast('This browser can’t share a location. Type an address instead.'); $('#q').focus(); return; }
    u.disabled = true; u.textContent = 'Finding you';
    const back = t => { u.disabled = false; u.textContent = 'Use my location'; toast(t); };
    navigator.geolocation.getCurrentPosition(p => gotoAddress('Your location', p.coords.latitude, p.coords.longitude).catch(() => back('That didn’t load. Try again.')), e => back(e.code === 1 ? 'Location is turned off for this site. Type an address instead.' : 'Your location didn’t come through. Type an address instead.'), {timeout:12000, maximumAge:60000});
  });
}
// ranking of the focused place on the current layer
function spotlight(lvl, id) {
  if (lvl !== state.level || !available()) return '';
  const m = state.metric;
  if (leadMode()) {
    const r = unitRes(lvl, id), c = curC(); if (!r) return '';
    return `<div class="spot"><div class="k">${esc((r.contest || c).title)}${r.final ? ' · final round' : ''} · ${esc(ELSHORT[state.res.e])}</div>${resBars(r, 4)}<div class="c">${fmt(r.b)} ballots${turnoutOf(c, lvl, id, r) != null ? ` · ${pf(turnoutOf(c, lvl, id, r))} turnout` : ''}${r.partialCover ? ' · only part of this district voted in this race' : ''}</div></div>`;
  }
  const x = VALUES.get(id); if (x == null) return '';
  if (m === 'r' && state.res.v === 'change') { const g = changeAt(lvl, id); return g ? `<div class="spot"><div class="k">${esc(shortName(state.res.a))} compared with ${esc(shortName(state.res.bb))}</div><div class="v">${esc(fmtValue(g.d))}</div><div class="c">${esc(shortName(state.res.a))} got ${pf(g.now)} of the vote in ${esc(ELSHORT[state.res.e])}. ${esc(shortName(state.res.bb))} got ${pf(g.then)} in ${esc(ELSHORT[state.res.be])}. Ballots cast: ${fmt(g.b)} and ${fmt(g.bb)}.</div></div>` : ''; }
  const rk = rankOf(x);
  let city = null;
  const f = famOf(m);
  if (f === 'voters') city = metricValue(CITY, m, state.status);
  else if (f === 'residents') { const cc = cityCtx(); city = cc ? cval(CIK[m.slice(2)], cc) : null; }
  else if (f === 'field') city = fieldValue(m.slice(2), 'cc', '__city');
  else if (f === 'conditions' && state.cmode === 'rate') city = condValue(m.slice(2), 'cc', '__city', 'rate');
  const extra = f === 'elections' ? (() => { const r = unitRes(lvl, id); return r ? resBars(r, 3) : ''; })() : '';
  return `<div class="spot"><div class="k">${esc(metricTitle())}</div><div class="v">${esc(fmtValue(x))}</div>
    ${rk && SORTED.length > 2 ? `<div class="rank"><span class="track"><i style="left:${(100 - rk.pos * 100).toFixed(1)}%"></i></span><span>${ord(rk.r)} highest of ${rk.n}</span></div>` : ''}
    ${city != null && famOf(m) !== 'elections' ? `<div class="c">All of NYC: ${esc(fmtValue(city))}</div>` : ''}${extra}</div>`;
}
// accounts that an official page points to; a link only shows while that person holds the seat
let SOCIAL = {}, HIST = null, BOARDINFO = null;
const loadSocial = once(() => load('social.json').then(d => (SOCIAL = d)).catch(() => null)), loadHist = once(() => load('history.json').then(d => (HIST = d)));
// committees, titles and term limits, refreshed every night (pipeline/roles_sync.py). The copy in data/ is the fallback
let ROLES = null;
const loadRoles = once(() => live('roles.json').then(d => { if (!d.cc || !Object.keys(d.cc).length) throw new Error('roles'); return d; }).catch(() => load('roles.json')).then(d => (ROLES = d)).catch(() => (ROLES = {})));
const roleOf = (k, d) => { const r = REPS[k] && REPS[k][String(d)], x = ROLES && ROLES[k] && ROLES[k][String(d)]; return r && !r.vacant && x && x.name === r.name ? x : null; };
const leads = (x, r) => { if (!x) return []; const c = w => [...x.com, ...(x.cau || [])].filter(y => y[1] === w).map(y => y[0].replace(/^(Committee|Commission|Subcommittee|Task Force)|^(?=.*(Caucus|Task Force)$)/, m => 'the ' + m)), out = []; if (x.title) out.push(x.title); if (c('Chair').length) out.push(`Chairs ${listOf(c('Chair'))}`); if (c('Co-chair').length) out.push(`Co-chairs ${listOf(c('Co-chair'))}`); if (c('Ranking member').length) out.push(`${r && r.party ? `Top ${r.party} on` : 'Ranking member,'} ${listOf(c('Ranking member'))}`); return out; };
// what the law allows at the next election. limit is the year a member's second full term in a row ends
function termLine(k, d) {
  const r = REPS[k][String(d)], x = roleOf(k, d); if (!r || !r.next_election || r.next_term && r.next_term.new) return '';
  const y = +r.next_election.slice(0, 4); if (k !== 'cc') return `Next election: November ${y}. No term limit for this office.`;
  if (!x || !x.limit) return `Next election: November ${y}.`;
  return x.limit === y ? `<b>Term limited.</b> Can’t run for the Council again in ${y}.` : `Next election: November ${y}. Can run ${x.limit === y + 4 ? 'one more time' : `then and in ${y + 4}`}, and is term limited in ${x.limit}.`;
}
const role27 = (k, d, r) => { if (!r.role_2027) return ''; const x = roleOf(k, d), t = r.role_2027.replace(/^Chair, Committee on /, ''), w = norm(t).split(/[^a-z]+/)[0]; return x && (x.title === r.role_2027 || /^Chair, Committee on /.test(r.role_2027) && x.com.some(c => c[1] === 'Chair' && norm(c[0]).startsWith(w))) ? '' : r.role_2027; };
const NETS = {x:'X', facebook:'Facebook', instagram:'Instagram', youtube:'YouTube', bluesky:'Bluesky', threads:'Threads', tiktok:'TikTok'};
const initials = n => { const w = n.replace(/\b(Jr|Sr|II|III)\b\.?/g, '').replace(/[^\p{L}\s-]/gu, '').trim().split(/\s+/); return ((w[0] || '')[0] || '') + (w.length > 1 ? w[w.length - 1][0] : ''); };
const face = (key, name) => (SOCIAL.photos || []).includes(key) ? `<img class="face" src="photos/${key}.jpg" alt="" width="48" height="48" loading="lazy">` : `<span class="face" aria-hidden="true">${esc(initials(name))}</span>`;
const socialRow = (k, d, name) => { const s = SOCIAL[k] && SOCIAL[k][String(d)]; return s && s.name === name ? `<div class="contact social">${Object.entries(s.links).map(([n, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${NETS[n] || n}</a>`).join('')}</div>` : ''; };
// board contacts come straight from the city's own list each time
let BOARDDAY = null;
const loadBoardInfo = once(() => fetch('https://data.cityofnewyork.us/resource/ruf7-3wgc.json?$limit=100').then(r => { if (!r.ok) throw new Error('boards'); BOARDDAY = r.headers.get('last-modified'); return r.json(); }).then(l => (BOARDINFO = new Map(l.map(b => [+b.community_board_1, b])))));
function boardHTML(id) {
  const b = BOARDINFO && BOARDINFO.get(id), n = `${CB_BORO[Math.floor(id / 100)]} Community Board ${id % 100}`, web = b && b.cb_website && b.cb_website.url;
  if (!b) return `<div class="sec"><h3>Community board</h3><div class="rep"><div class="name">${esc(n)}</div><p class="caption">The city’s contact list didn’t load. Try again in a minute.</p></div></div>`;
  return `<div class="sec"><h3>Community board</h3><div class="rep"><div class="name">${esc(n)}</div>
    <div class="contact">${b.cb_office_phone ? `<span class="tnum">${esc(b.cb_office_phone)}</span>` : ''}${b.cb_office_email ? `<a href="mailto:${esc(b.cb_office_email)}">${esc(b.cb_office_email)}</a>` : ''}${web && /^https?:/.test(web) ? `<a href="${esc(web)}" target="_blank" rel="noopener">Website</a>` : ''}</div>
    <div class="stats wrap">${[['Chair', b.cb_chair], ['District manager', b.cb_district_manager], ['Full board meets', b.cb_board_meeting], ['Office', b.cb_office_address]].filter(x => x[1]).map(([k, v]) => `<div class="stat"><span>${k}</span><b>${esc(String(v).replace(/\s+/g, ' '))}</b></div>`).join('')}</div>
    <p class="caption">An advisory board of volunteers that weighs in on land use, the budget and city services. Names and meeting times are from the city’s list${BOARDDAY ? `, last updated ${new Date(BOARDDAY).toLocaleDateString('en-US', {month:'long', year:'numeric'})}` : ''}. Call before you go.</p></div></div>`;
}
const nearly = n => n >= 10000 ? fmt(Math.round(n / 1000) * 1000) : n >= 1000 ? fmt(Math.round(n / 100) * 100) : fmt(Math.round(n / 10) * 10);
const listOf = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
// a few sentences written by rule from the numbers below them; nothing is added that the tabs don't show
function plainWords(lvl, id) {
  const u = AGG[lvl].get(id), v = u.v, ctx = unitCtx(lvl, id), city = cityCtx(), a = doorsOf(lvl, id), out = [], val = k => ctx ? ev(CIK[k], ctx) : {x:null}, ok = r => r.x != null && r.rel !== 'low';
  const pop = val('pop').x, name = {ed:'This election district', tract:'This census tract'}[lvl] || unitLong(lvl, id), nycPart = partial(lvl, id) ? 'The New York City part of ' + name.replace(/^The /, '') : name;
  if (pop >= 200) {
    const g = [['hisp','Hispanic or Latino'], ['nhblack','Black'], ['nhasian','Asian'], ['nhwhite','White']].map(([k, l]) => [val(k), l]).filter(([r]) => ok(r) && r.x >= 20).sort((x, y) => y[0].x - x[0].x);
    out.push(`${nycPart} has about ${nearly(pop)} residents${a && a[DF.units] ? ` and ${nearly(a[DF.units])} homes` : ''}.${g.length ? ` ${listOf(g.map(([r, l], i) => `${Math.round(r.x)}% ${i ? '' : 'of residents '}are ${l}`))}.` : ''}`);
    const inc = val('med_inc').x, ci = city ? cval(CIK.med_inc, city) : null, rent = val('renter');
    if (inc && ci) { const d = inc / ci - 1; out.push(`The typical household makes ${inc >= 200000 ? 'over $200,000' : 'about ' + usd(Math.round(inc / 1000) * 1000)} a year, ${Math.abs(d) < .05 ? 'close to' : d > 0 ? 'above' : 'below'} the city’s ${usd(Math.round(ci / 1000) * 1000)}${ok(rent) ? `, and ${Math.round(rent.x)}% rent` : ''}.`); }
  }
  if (v[6] >= 50) { const p = [['dem','Democrats'], ['blank','in no party'], ['rep','Republicans']].map(([k, l]) => [share(v, 0, PARTIES.indexOf(k)), l]).sort((x, y) => y[0] - x[0]); out.push(`${lvl === 'cb' || lvl === 'tract' ? 'About ' + nearly(v[6]) : fmt(v[6])} people are registered to vote: ${listOf(p.map(([x, l]) => `${Math.round(x)}% are ${l}`))}.`); }
  const H = HIST && HIST.rows[lvl] && HIST.rows[lvl][id], i = HIST ? HIST.races.length - 1 : 0, r = H && H[i];
  if (r && r[1]) { const R = HIST.races[i], w = R.cands.map((c, k) => [c[0], r[3 + k]]).sort((x, y) => y[1] - x[1])[0]; out.push(`In November 2026, ${fmt(r[0])} people voted${r[2] ? `, ${Math.round(r[0] / r[2] * 100)}% of everyone registered` : ''}. ${esc(w[0].split(' / ')[0])} got ${Math.round(w[1] / r[1] * 100)}% here for governor.`); }
  // where people live first, then how they vote
  const cut = out.findIndex(t => /registered to vote/.test(t)), A = cut < 0 ? out : out.slice(0, cut), B = cut < 0 ? [] : out.slice(cut);
  return out.length ? `<div class="plain">${[A, B].filter(x => x.length).map(x => `<p>${x.join(' ')}</p>`).join('')}</div>` : '';
}
// where this place sits near the top or bottom of the city. Picked by rank alone, so no one chooses what to feature
const STAND = [
  ['h:3:t','highest turnout in November 2026','lowest turnout in November 2026','vote'], ['blank','most voters in no party','fewest voters in no party','party'],
  ['c:med_inc','highest household income','lowest household income','income'], ['c:renter','most renters','fewest renters','rent'], ['c:fborn','most residents born outside the U.S.','fewest residents born outside the U.S.','born'], ['c:age65p','most residents 65 and over','fewest residents 65 and over','age'], ['c:ba_plus','most college graduates','fewest college graduates','school'],
  ['f:pnycha','most public housing',null,'rent'], ['k:311_heat','most heat and hot water complaints','fewest heat and hot water complaints','heat'], ['k:hpd_c','most hazardous housing violations','fewest hazardous housing violations','heat'], ['k:evict_evict','most evictions','fewest evictions','evict'],
  ['k:311_rodent','most rat and mouse complaints','fewest rat and mouse complaints','rats'], ['k:311_trash','most trash complaints','fewest trash complaints','trash'], ['k:311_noise','most noise complaints','fewest noise complaints','noise'], ['k:311_parking','most illegal parking complaints','fewest illegal parking complaints','cars'], ['k:311_homeless','most calls about homelessness','fewest calls about homelessness','home'], ['k:nypd_violent','highest rate of violent felonies','lowest rate of violent felonies','crime'], ['k:nypd_property','highest rate of burglary and theft','lowest rate of burglary and theft','crime']
];
const cityRaw = m => { if (m.startsWith('h:')) { const [, i, k] = m.split(':'), t = [0, 0]; for (const r of Object.values(HIST.rows.boro)) { t[0] += r[i][0]; t[1] += r[i][2] || 0; } return k === 't' && t[1] ? t[0] / t[1] * 100 : null; } const f = famOf(m); return f === 'voters' ? metricValue(CITY, m, 0) : f === 'residents' ? cval(CIK[m.slice(2)], cityCtx()) : f === 'field' ? fieldValue(m.slice(2), 'cc', '__city') : condValue(m.slice(2), 'cc', '__city', 'rate'); };
const RAW = new Map();
const rawCol = (m, lvl) => { const key = lvl + '|' + m; if (!RAW.has(key)) { const V = new Map(); for (const id of AGG[lvl].keys()) { const x = findRaw(m, lvl, id); if (x != null && isFinite(x)) V.set(id, x); } RAW.set(key, V); } return RAW.get(key); };
function standouts(lvl, id) {
  const hits = [];
  STAND.forEach(([m, hi, lo, theme], i) => {
    if (m.startsWith('h:') && (lvl === 'cb' || !HIST)) return; const V = rawCol(m, lvl), x = V.get(id); if (x == null) return;
    let above = 0, below = 0; for (const y of V.values()) { if (y > x) above++; else if (y < x) below++; }
    const top = above + 1, low = below + 1, n = V.size, side = lo && low < top ? lo : hi, r = side === lo ? low : top, few = n < 10 ? 1 : 3; if (r <= Math.max(few, n * .2)) hits.push({m, r, n, i, theme, x, text:side, close:r <= Math.max(few, n * .12)});
  });
  hits.sort((a, b) => a.r / a.n - b.r / b.n || a.i - b.i); const seen = new Set();
  return hits.filter(h => !seen.has(h.theme) && seen.add(h.theme)).filter((h, i) => i < 4 && (h.close || i < 3));
}
const standHTML = (lvl, id) => { const L = standouts(lvl, id); return `<h3>What stands out here</h3>${L.length ? L.map(h => { const u = (findMeasure(h.m) || [])[2] || '', c = cityRaw(h.m); return `<button type="button" class="so" data-so="${h.m}"><b>${h.r === 1 ? upper(h.text) : `${ord(h.r)} ${h.text}`}</b><span>of ${h.n} ${esc(LEVELS[lvl].plural)} · ${esc(fmtFind(h.m, h.x))}${u.startsWith('per') ? ` a year ${esc(u)}` : ''}${c != null ? `, city ${esc(fmtFind(h.m, c))}` : ''}</span></button>`; }).join('') : '<p class="caption">Nothing far from the rest of the city.</p>'}`; };
async function wireStand(root) {
  const box = root.querySelector('#stand'); if (!box) return; const f = state.focus, tok = sheetToken;
  try { await Promise.all([loadCensus(), loadDoors(), loadConds(), loadHist()]); } catch (e) { box.remove(); return; }
  if (tok !== sheetToken) return; await nextFrame(); if (tok !== sheetToken) return;
  box.innerHTML = standHTML(f.lvl, f.id);
  box.querySelectorAll('[data-so]').forEach(b => b.addEventListener('click', async () => { const m = b.dataset.so; if (m.startsWith('h:')) { state.res.round = '1'; const R = HIST.races[+m.split(':')[1]]; await pickRace(R.e, R.c, 'turnout'); } else await setMetric(m); mapOpen(true); }));
}
// the rest of the page, one line each
function moreRows(lvl, id, tabs) {
  const v = AGG[lvl].get(id).v, a = doorsOf(lvl, id), H = HIST && HIST.rows[lvl] && HIST.rows[lvl][id], r = H && H[HIST.races.length - 1], est = lvl === 'tract' || lvl === 'cb', T = {
    work:() => 'What they lead, what passed, how they voted', voters:() => `${est ? 'About ' + nearly(v[6]) : fmt(v[6])} registered, ${pf(share(v, 0, 0), 0)} Democrats`, elections:() => r ? `${fmt(r[0])} voted in November 2026. Every race${lvl === 'boro' ? ' since 2024' : ', and a campaign plan'}` : 'Every race since 2024',
    people:() => 'Race, income, rent, language and age', homes:() => a && a[DF.units] ? `${fmt(a[DF.units])} homes, ${pf(a[DF.u50] / a[DF.units] * 100, 0)} in big buildings` : 'Building types', conditions:() => 'What people report, and how it has changed', money:() => 'Grants to local groups this year'};
  return `<nav class="more-rows" aria-label="More about this place">${tabs.filter(t => t !== 'overview').map(t => `<button type="button" data-tab="${t}"><span><b>${TABS[t]}</b><small>${T[t]()}</small></span><i aria-hidden="true"></i></button>`).join('')}</nav>`;
}
// a first draft of a field plan: ballots to expect, votes to win, doors to knock. Every number can be changed.
const planState = {r:null, share:52, rate:15};
function planHTML(lvl, id) {
  const H = HIST && HIST.rows[lvl] && HIST.rows[lvl][id], a = doorsOf(lvl, id); if (!H || !a || lvl === 'boro') return '';
  const ok = HIST.races.map((R, i) => [R, H[i], i]).filter(x => x[1] && x[1][0]); if (!ok.length) return '';
  // council seats are up with the mayor, state and federal seats with the governor or the president
  const pick = ok.find(x => x[2] === planState.r) || ok.find(x => x[0].e === (lvl === 'cc' ? '2025-general' : '2026-general')) || ok[ok.length - 1], b = pick[1][0], homes = a[DF.units];
  return `<details class="sec plan" id="planBox"${planState.r != null ? ' open' : ''}><summary>Plan a campaign here</summary>
    <label>Expect turnout like<select class="field" id="plR">${ok.map(([R, r, i]) => `<option value="${i}" ${i === pick[2] ? 'selected' : ''}>${esc(R.when)}, ${esc(R.office.replace(', first choices', ''))} (${fmt(r[0])} ballots)</option>`).join('')}</select></label>
    <div class="frow"><label>Ballots<input class="field" id="plB" type="number" min="1" step="1" value="${b}"></label><label>Share you aim for, %<input class="field" id="plS" type="number" min="1" max="100" step="0.5" value="${planState.share}"></label><label>Doors an hour<input class="field" id="plH" type="number" min="1" step="1" value="${planState.rate}"></label></div>
    <div class="stats" id="plOut" data-homes="${homes}"></div>
    <p class="caption">A starting point, not a forecast. It assumes the same number of people vote as last time. With three or more candidates you can win with less than half. Homes are apartments and houses in the city’s tax lot file.</p>
    <button type="button" class="btn sm" data-find="${lvl}:${id}">Find election districts here</button></details>`;
}
function wirePlan(root) {
  const box = root.querySelector('#planBox'); if (!box) return;
  const f = state.focus, H = HIST.rows[f.lvl][f.id], $b = k => box.querySelector(k), n = k => parseFloat($b(k).value);
  const calc = () => { const B = Math.round(n('#plB')), S = n('#plS'), R = n('#plH'), homes = +$b('#plOut').dataset.homes, row = (k, v) => `<div class="stat"><span>${k}</span><b>${v}</b></div>`;
    $b('#plOut').innerHTML = !(B > 0 && S > 0 && S <= 100 && R > 0) ? '<p class="caption">Fill in all three numbers.</p>' : row('Votes for a majority (half plus one)', fmt(Math.floor(B / 2) + 1)) + row(`Votes at ${S}%`, fmt(Math.ceil(B * S / 100 - 1e-9))) + row('Homes', fmt(homes)) + row('Hours to knock on every home once', fmt(Math.ceil(homes / R))); };
  $b('#plR').addEventListener('change', e => { planState.r = +e.target.value; $b('#plB').value = H[planState.r][0]; calc(); });
  $b('#plB').addEventListener('input', calc); $b('#plS').addEventListener('input', () => { planState.share = n('#plS') || 52; calc(); }); $b('#plH').addEventListener('input', () => { planState.rate = n('#plH') || 15; calc(); });
  calc();
}
function historySection(lvl, id) {
  const H = HIST && HIST.rows[lvl] && HIST.rows[lvl][id]; if (!H) return '';
  const row = (r, R) => r && r[1] ? `<button type="button" class="hist" data-race='${esc(JSON.stringify([R.e, R.c]))}'><span class="hw"><b>${esc(R.office)}</b><span class="sub">${esc(R.when)} · ${fmt(r[0])} ballots${r[2] ? ` · ${Math.round(r[0] / r[2] * 100)}% turnout` : ''}</span></span><span class="hc">${R.cands.map((c, k) => [c, r[3 + k] / r[1] * 100]).filter(x => x[1] >= 1).sort((x, y) => y[1] - x[1]).map(([c, x]) => `<span>${esc(shortName(c[0]))} <b>${Math.round(x)}%</b></span>`).join('')}</span></button>` : '';
  return `<div class="sec"><h3>How this place has voted</h3><div class="grid1">${HIST.races.map((R, i) => row(H[i], R)).reverse().join('')}</div><button type="button" class="btn sm" id="cmpEl">Map the change between two elections</button></div>`;
}
function repList(lvl, id) {
  const out = [], add = (k, d) => { const r = REPS[k] && REPS[k][String(d)]; if (r) out.push({k, d, r}); };
  if (['cc','ad','sd','cd'].includes(lvl)) add(lvl, id);
  else if (lvl === 'ed' && EDM[id]) for (const k of ['cc','ad','sd','cd']) if (EDM[id][k] != null) add(k, EDM[id][k]);
  return out;
}
function repHTML({k, d, r}) {
  const role = `${ROLE[k]} · ${LEVELS[k].short} ${d}`;
  if (r.vacant) return `<div class="rep"><div class="role">${esc(role)}</div><div class="name">Vacant</div><p class="caption">No one holds this seat now. The winner of the ${longDate(r.next_election)} election takes office in January.</p></div>`;
  const contact = [r.phone ? `<a href="tel:${esc(r.phone.replace(/[^0-9]/g, ''))}" class="tnum">${esc(r.phone)}</a>` : '', r.email ? `<a href="mailto:${esc(r.email)}">Email</a>` : '', r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">Website</a>` : ''].filter(Boolean).join('');
  const notes = [], nt = r.next_term, x = roleOf(k, d), up = leads(x, r), next = role27(k, d, r);
  if (r.took_office_after_last_general) notes.push(`Took office after the ${k === 'cc' ? '2025' : '2024'} election, which ${esc(r.last_election.winner)} won.`);
  if (r.won_rest_of_term) notes.push(`Won the ${longDate(r.won_rest_of_term)} election for the rest of the term.`);
  if (r.filled_vacancy) notes.push('Won this seat on November 3, 2026, after it became vacant.');
  if (r.sworn) notes.push(`New since ${longDate(r.sworn)}. Contact details will be added when the official roster posts them.`);
  const rest = x ? x.com.filter(c => c[1] !== 'Chair' && c[1] !== 'Co-chair') : [], cau = x ? x.cau : [];
  const more = (x && (x.com.length || cau.length) || r.office || notes.length) ? `<details class="repmore"><summary>${x && x.com.length ? `${counted(x.com.length, 'committee')} and office` : 'Office'}</summary>${x && x.com.length ? `<ul>${x.com.map(c => `<li>${k === 'cd' ? esc(c[0]) : `<button type="button" class="link" data-lawdlg="${k}:people:c-${esc(c[0])}">${esc(c[0])}</button>`}${c[1] !== 'Member' ? ` <b>${esc(c[1].toLowerCase())}</b>` : ''}</li>`).join('')}</ul>` : ''}${cau.length ? `<p class="caption">Also in: ${cau.map(c => esc(c[0]) + (c[1] !== 'Member' ? `, ${esc(c[1].toLowerCase())}` : '')).join('; ')}.</p>` : ''}${r.office ? `<p class="caption">${k === 'cd' ? 'Washington office' : 'District office'}: ${esc(r.office)}</p>` : ''}${notes.length ? `<p class="caption">${notes.join(' ')}</p>` : ''}</details>` : '';
  const leaving = nt && nt.new ? `<p class="term"><b>Leaves office at the end of the year.</b> ${esc(nt.winner)} won this seat and takes office ${longDate(nt.starts)}.</p>` : '';
  return `<div class="rep"><div class="role">${esc(role)}</div><div class="who">${face(`${k}-${d}`, r.name)}<div><div class="name">${esc(r.name)}${r.party ? `<span class="party p-${esc(r.party.slice(0, 3).toLowerCase())}">${esc(r.party)}</span>` : ''}</div>${up.length ? `<p class="leads">${up.map(esc).join('. ')}</p>` : ''}</div></div>
    ${next ? `<p class="term">${nt && nt.new ? esc(shortName(nt.winner)) + '’s role' : 'New role'} in the 2027 session: <b>${esc(next)}</b>.</p>` : ''}${leaving || (termLine(k, d) ? `<p class="term">${termLine(k, d)}</p>` : '')}<div class="contact">${contact}${LAWMAKERS.includes(k) ? `<button type="button" class="link worklink" data-work="${k}:${d}">${k === 'cc' ? 'Bills and votes' : 'Bills'}</button>` : ''}</div>${socialRow(k, d, r.name)}${more}</div>`;
}
// the mayor, comptroller, public advocate and borough presidents: same two term rule, four year terms
const cityTerm = c => { const y = ROLES && ROLES.city && ROLES.city[`${c.office}|${c.area}`]; return !y ? 'Next election: November 2029.' : y === 2029 ? '<b>Term limited.</b> Can’t run for this office in 2029.' : `Next election: November 2029. Can run one more time, and is term limited in ${y}.`; };
function repsSection(lvl, id) {
  if (lvl === 'cb') return boardHTML(id);
  if (lvl === 'boro') { const bp = (REPS.city || []).find(c => c.office === 'Borough President' && c.area === id); return bp ? `<div class="rep"><div class="role">Borough President</div><div class="name">${esc(bp.name)}</div><p class="term">${cityTerm(bp)}</p></div>` : ''; }
  const list = repList(lvl, id); if (!list.length) return '';
  return list.length > 1 ? `<div class="sec"><h3>Representatives</h3><div class="grid1">${list.map(repHTML).join('')}</div></div>` : repHTML(list[0]);
}
function siteHTML(s, kind) {
  if (s == null) return '';
  const [name, addr, boro] = POLLS.sites[s];
  return `<div class="site"><div class="role">${kind === 'eday' ? `Election Day · Tue Nov 3 · ${esc(POLLS.eday_hours)}` : 'Early voting · Oct 24 to Nov 1'}</div><div class="name">${esc(name)}</div><p class="caption">${esc(addr)}, ${esc(boro)} · <a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addr + ', ' + boro + ', NY')}" target="_blank" rel="noopener">Directions</a></p></div>`;
}
function pollSection(ed) {
  if (!POLLS || !POLLS_ON) return '';
  const p = POLLS.ed[String(ed)]; if (!p) return '';
  const ad = EDM[ed] && EDM[ed].ad, n = POLLS.new_eds_by_ad[String(ad)];
  return `<div class="sec"><h3>Where to vote</h3>${siteHTML(p[0], 'eday')}${p[1] !== p[0] ? siteHTML(p[1], 'early') : '<p class="caption">Early voting, October 24 to November 1, is at the same site.</p>'}
    ${n ? `<p class="note">The Board of Elections added ${n.length} election district${n.length === 1 ? '' : 's'} in Assembly District ${ad} that aren’t on any city map yet. Confirm your site at <a href="${POLLS.lookup}" target="_blank" rel="noopener">findmypollsite.vote.nyc</a>.</p>` : ''}</div>`;
}
function tile(k, v, c) { return `<div class="tile"><span class="k">${esc(k)}</span><span class="v">${v}</span>${c ? `<span class="c">${c}</span>` : ''}</div>`; }
async function tabHTML(lvl, id, tab) {
  if (lvl === 'zip') return zipHTML(id);
  const u = AGG[lvl].get(id), v = u.v, st = state.status, ctx = unitCtx(lvl, id), city = cityCtx();
  if (tab === 'work') return workHTML(lvl, id);
  if (tab === 'overview') {
    const inside = lvl === 'ed' ? '' : lvl === 'tract' ? '' : overlapChips(lvl, u);
    const memberChips = lvl === 'ed' && EDM[id] ? `<div class="sec"><h3>Part of</h3><div class="chips">${['cc','ad','sd','cd'].filter(k => EDM[id][k] != null).map(k => `<button type="button" class="chip" data-goto="${k}:${EDM[id][k]}">${LEVELS[k].short} ${EDM[id][k]}</button>`).join('')}<button type="button" class="chip" data-goto="boro:${esc(EDM[id].boro)}">${esc(EDM[id].boro)}</button></div></div>` : '';
    const picked = state.metric !== 'dem' ? spotlight(lvl, id) : '', big = ['cc','ad','sd','cd','cb'].includes(lvl);
    return plainWords(lvl, id) + picked + (state.addr && state.addr.ed != null && ['cc','ad','sd','cd','ed'].includes(lvl) ? '' : repsSection(lvl, id)) + (lvl === 'ed' ? pollSection(id) : '') + (big ? '<div class="sec" id="stand"><h3>What stands out here</h3><p class="caption">Loading</p></div>' : '') + moreRows(lvl, id, tabsFor(lvl)) + memberChips + inside;
  }
  if (tab === 'voters') {
    const o = st * 7, rows = PARTIES.map((p, i) => `<div class="stat"><span>${PNAME[p]}</span><b>${fmt(v[o + i])} <small>${pf(share(v, st, i))} · NYC ${pf(share(CITY, st, i))}</small></b></div>`).join('');
    return `<div class="sec"><h3>${['All registered voters', 'Active voters', 'Inactive voters'][st]}${lvl === 'tract' || lvl === 'cb' && BOARDS.split[id] ? ', estimated' : ''}</h3><div class="tile"><span class="v">${fmt(v[o + 6])}</span></div>${pbar(v, st)}</div>
      <div class="sec"><h3>By party</h3><div class="stats">${rows}</div></div>
      <div class="sec"><h3>More</h3><div class="stats"><div class="stat"><span>Democrats minus Republicans</span><b>${gap(metricValue(v, 'margin', st))} <small>NYC ${gap(metricValue(CITY, 'margin', st))}</small></b></div>
      <div class="stat"><span>Inactive voters</span><b>${pf(v[6] ? v[20] / v[6] * 100 : null)} <small>NYC ${pf(CITY[20] / CITY[6] * 100)}</small></b></div>
      ${ctx ? `<div class="stat"><span>Adult citizens, who can register</span><b>${fmtC(CIK.cvap, cval(CIK.cvap, ctx))}</b></div>` : ''}
      ${lvl !== 'tract' ? `<div class="stat"><span>Election districts</span><b>${fmt(u.eds.length)}</b></div>` : ''}</div></div>
      <p class="caption">Switch between all, active and inactive voters in the card on the map.</p>`;
  }
  if (tab === 'elections') return historySection(lvl, id) + planHTML(lvl, id) + `<div class="sec"><h3>Every race here</h3><div id="racesBox" class="grid1"><p class="caption">Loading elections</p></div></div>`;
  if (tab === 'people') {
    if (!ctx || !ctx.c || !(ctx.c[F.pop] > 0)) return '<p class="caption">No census residents counted here.</p>';
    const stat = k => { const i = CIK[k], r = ev(i, ctx), cr = city ? ev(i, city) : null; return `<div class="stat"><span>${esc(i.short || i.label)}</span><b>${fmtC(i, r.x)}${relDot(r.rel)} <small>${r.moe != null ? fmtMoe(i, r.moe) + ' · ' : ''}NYC ${cr ? fmtC(i, cr.x) : '–'}</small></b></div>`; };
    const groups = topGroups(ctx.c, i => i.origin && !['n_wi'].includes(i.k)).map(([i, x]) => `${esc(i.label)} ${pf(x, 0)}`).join(' · ');
    const langs = topGroups(ctx.c, i => i.lang, 3).map(([i, x]) => `${esc(i.short || i.label)} ${pf(x, 0)}`).join(' · ');
    return `<div class="sec"><h3>Race and ethnicity</h3>${raceBar(ctx.c)}</div>
      <div class="sec"><h3>Key numbers</h3><div class="stats">${['pop','cvap','reg','med_inc','pov','renter','lep_hh','fborn','ba_plus','age65p'].filter(k => CIK[k]).map(stat).join('')}</div></div>
      ${groups ? `<div class="sec"><h3>Largest origin groups</h3><p class="caption">${groups}</p></div>` : ''}
      ${langs ? `<div class="sec"><h3>Top languages besides English</h3><p class="caption">${langs}</p></div>` : ''}
      <p class="caption">± is the 90% margin of error. <i class="reldot rel-medium"></i> medium and <i class="reldot rel-low"></i> low reliability. <button type="button" class="link" data-all="1">See all ${CI.length} measures</button></p>`;
  }
  if (tab === 'homes') {
    const a = doorsOf(lvl, id); if (!a || !(a[DF.units] > 0)) return '<p class="caption">No homes recorded here.</p>';
    const t = a[DF.units];
    const sites = lvl === 'ed' || !POLLS_ON ? '' : (() => { const s = new Set(u.eds.map(e => POLLS.ed[e] && POLLS.ed[e][0]).filter(x => x != null)); return s.size ? `<div class="sec"><h3>Poll sites</h3><p class="caption">${fmt(s.size)} Election Day poll sites serve this ${lvl === 'tract' ? 'tract' : 'district'}. <button type="button" class="link" data-polls="1">Show them on the map</button></p></div>` : ''; })();
    return `<div class="sec"><h3>Homes</h3><div class="tiles">${tile('Homes', fmt(t), `NYC ${fmt(DCITY[DF.units])}`)}${tile('Active voters per 100 homes', t >= 20 ? (v[13] / t * 100).toFixed(0) : '–', `NYC ${(CITY[13] / DCITY[DF.units] * 100).toFixed(0)}`)}${tile('In NYCHA public housing', pf(a[DF.nycha] / t * 100, 0), `NYC ${pf(DCITY[DF.nycha] / DCITY[DF.units] * 100, 0)}`)}${tile('Residential buildings', fmt(a[DF.bldgs]), '')}</div></div>
      <div class="sec"><h3>Building size</h3>${homesBar(a)}<p class="caption">Doors in big buildings often need lobby access; one- and two-family blocks are quick to walk.</p></div>${lvl === 'ed' ? pollSection(id) : sites}`;
  }
  if (tab === 'conditions') {
    let html = '', g = '';
    for (const k of COND) {
      if (k.g !== g) { if (g) html += '</div></div>'; g = k.g; html += `<div class="sec"><h3>${esc(g)} · ${esc(condWindow(k.src))}</h3><div>`; }
      const r = condValue(k.k, lvl, id, 'rate'), n = condCount(k.k, lvl, id), cr = condValue(k.k, 'cc', '__city', 'rate');
      const ratio = r != null && cr ? r / cr : null, w = ratio == null ? 0 : Math.min(100, ratio / 2 * 100);
      html += `<div class="cmpbar"><span>${esc(k.label)}<small>${fmt(n)} in 12 months</small></span><span class="ratio" title="${ratio == null ? '' : ratio.toFixed(1) + ' times the city rate'}"><i style="width:${w}%;background:${ratio == null ? 'transparent' : ratio > 1.25 ? 'var(--hi)' : ratio < .8 ? 'var(--lo)' : 'var(--faint)'}"></i><em></em></span><b>${r == null ? '–' : r >= 100 ? fmt(r) : r.toFixed(1)}</b></div>`;
    }
    html += '</div></div>';
    const tr = ['cc','ad','sd','cd','cb','boro'].includes(lvl) ? '<div class="sec"><h3>311 requests over time</h3><div id="trendBox"><p class="caption">Loading</p></div></div>' : '';
    return `${tr}<p class="caption">${tr ? 'The counts below place each record by its building when the city gives one, so they can differ from the chart by a percent or two. ' : ''}Per 1,000 residents (housing items per 1,000 homes). The bar compares with the whole city: the line in the middle is the city rate, red is well above it, green well below.</p>${html}`;
  }
  if (tab === 'money') return fundHTML(id);
  return '';
}
// ---------- 311 over time ----------
// one small file per place, built each week inside today's lines (pipeline/trends_build.py)
const TREND_CATS = [['', 'All requests'], ['noise', 'Noise'], ['heat', 'Heat and hot water'], ['parking', 'Parking'], ['trash', 'Trash and graffiti'], ['rodent', 'Rats and mice'], ['street', 'Streets and sidewalks'], ['homeless', 'Homeless help']];
const TRENDS = new Map(), trendState = {k:'', t:null};
const trendKey = (lvl, id) => lvl === 'boro' ? 'boro-' + Object.keys(CB_BORO).find(k => CB_BORO[k] === id) : `${lvl}-${id}`;
const loadTrend = key => { if (!TRENDS.has(key)) TRENDS.set(key, fetch(`data/trends/${key}.json`).then(r => r.ok ? r.json() : null).catch(() => null)); return TRENDS.get(key); };
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const monthName = i => `${MON[i % 12]} ${2020 + Math.floor(i / 12)}`;
const sum = a => a.reduce((x, y) => x + y, 0);
const pctMove = (a, b) => b ? (a - b) / b * 100 : null;
const moveWord = (a, b) => { const p = pctMove(a, b); return p == null ? '' : Math.abs(p) < .5 ? 'about the same as' : p >= 100 ? `${(a / b).toFixed(1)} times` : `${p > 0 ? 'up' : 'down'} ${Math.abs(p).toFixed(0)}% from`; };
function trendChart(v) {
  const W = 360, H = 132, L = 34, R = 6, T = 8, B = 18, n = v.length, top = niceTop(Math.max(...v, 1));
  const x = i => L + i / (n - 1) * (W - L - R), y = q => T + (1 - q / top) * (H - T - B);
  const yrs = []; for (let i = 0; i < n; i += 12) yrs.push(`<line x1="${x(i).toFixed(1)}" x2="${x(i).toFixed(1)}" y1="${H - B}" y2="${H - B + 4}"/>${n - i > 5 ? `<text x="${x((i + Math.min(i + 11, n - 1)) / 2).toFixed(1)}" y="${H - 4}" text-anchor="middle">${2020 + i / 12}</text>` : ''}`);
  return `<svg class="trend" viewBox="0 0 ${W} ${H}" role="img" aria-label="Requests each month from ${monthName(0)} to ${monthName(n - 1)}. Lowest ${fmt(Math.min(...v))}, highest ${fmt(Math.max(...v))}.">
    <g class="ax">${[0, .5, 1].map(f => `<line class="gr" x1="${L}" x2="${W - R}" y1="${y(top * f)}" y2="${y(top * f)}"/><text x="${L - 5}" y="${y(top * f) + 3.5}" text-anchor="end">${axisNum(top * f)}</text>`).join('')}${yrs.join('')}</g>
    <polyline class="ln" points="${v.map((q, i) => `${x(i).toFixed(1)},${y(q).toFixed(1)}`).join(' ')}"/>
    <g class="cur" hidden><line y1="${T}" y2="${H - B}"/><circle r="4"/></g><rect class="hit" x="${L}" y="0" width="${W - L - R}" height="${H}"/></svg>`;
}
const niceTop = m => { const p = 10 ** Math.floor(Math.log10(m)), f = m / p; return Math.max(2, (f <= 1 ? 1 : f <= 2 ? 2 : f <= 4 ? 4 : f <= 6 ? 6 : f <= 8 ? 8 : 10) * p); };
const axisNum = q => q >= 1e6 ? +(q / 1e6).toFixed(1) + 'M' : q >= 1e4 ? +(q / 1e3).toFixed(1) + 'k' : fmt(q);
function trendHTML(D, key) {
  const n = D.n.length, ty = trendState.t && D.types.find(x => x[0] === trendState.t && x[3]);
  const v = ty ? ty[3] : trendState.k ? D.cat[trendState.k] : D.n, a = sum(v.slice(-12)), b = sum(v.slice(-24, -12));
  const what = ty ? ty[0] : TREND_CATS.find(c => c[0] === trendState.k)[1];
  const span = `${monthName(n - 12)} to ${monthName(n - 1)}`;
  const mv = D.types.filter(x => x[3] && Math.min(x[1], x[2]) >= 50 && Math.abs(x[1] - x[2]) >= 20 && Math.abs(pctMove(x[1], x[2])) >= 5);
  const list = (rows, h) => rows.length ? `<h4>${h}</h4>${rows.map(x => `<button type="button" class="mv ${ty && ty[0] === x[0] ? 'on' : ''}" data-ty="${esc(x[0])}"><span>${esc(x[0].charAt(0) + (x[0] === x[0].toUpperCase() ? x[0].slice(1).toLowerCase() : x[0].slice(1)))}</span><b>${fmt(x[2])} to ${fmt(x[1])}</b></button>`).join('')}` : '';
  const up = mv.filter(x => x[1] > x[2]).sort((p, q) => (q[1] - q[2]) - (p[1] - p[2])).slice(0, 3), dn = mv.filter(x => x[1] < x[2]).sort((p, q) => (p[1] - p[2]) - (q[1] - q[2])).slice(0, 3);
  const years = []; for (let i = 0; i + 12 <= n; i += 12) years.push([2020 + i / 12, sum(v.slice(i, i + 12))]);
  return `<label class="field-row"><span class="sr">What to show</span><select id="trPick">${TREND_CATS.map(([k, l]) => `<option value="${k}" ${!ty && k === trendState.k ? 'selected' : ''}>${l}</option>`).join('')}${ty ? `<option selected value="~">${esc(what)}</option>` : ''}</select></label>
    <p class="trsum"><b>${fmt(a)}</b> in the past 12 months, ${moveWord(a, b)} the ${b ? fmt(b) + ' the year before' : 'year before'}.</p>
    <p class="trtip caption" aria-live="polite">${monthName(n - 1)}: <b>${fmt(v[n - 1])}</b></p>${trendChart(v)}
    ${list(up, 'Rose the most')}${list(dn, 'Fell the most')}
    <details><summary>Year by year</summary><div class="stats">${years.map(([y, q]) => `<div class="stat"><span>${y}</span><b>${fmt(q)}</b></div>`).join('')}<div class="stat"><span>${span}</span><b>${fmt(a)}</b></div></div></details>
    <p class="caption">A request is a report, and one person can file many. Requests with no location are left out. <button type="button" class="link" id="trDl">Download the months</button></p>`;
}
async function wireTrend(root) {
  const box = root.querySelector('#trendBox'); if (!box) return;
  const f = state.focus, key = trendKey(f.lvl, f.id), tok = sheetToken, D = await loadTrend(key);
  if (tok !== sheetToken || !box.isConnected) return;
  if (!D) { box.closest('.sec').remove(); return; }
  const draw = () => {
    box.innerHTML = trendHTML(D, key);
    const ty = trendState.t && D.types.find(x => x[0] === trendState.t && x[3]), v = ty ? ty[3] : trendState.k ? D.cat[trendState.k] : D.n;
    box.querySelector('#trPick').addEventListener('change', e => { if (e.target.value === '~') return; trendState.k = e.target.value; trendState.t = null; draw(); box.querySelector('#trPick').focus(); });
    box.querySelectorAll('[data-ty]').forEach(b => b.addEventListener('click', () => { const t = b.dataset.ty; trendState.t = trendState.t === t ? null : t; draw(); const again = [...box.querySelectorAll('[data-ty]')].find(q => q.dataset.ty === t); if (again) again.focus(); box.scrollIntoView({block:'nearest'}); }));
    box.querySelector('#trDl').addEventListener('click', () => saveCsv(`open-nyc-311-${key}.csv`, [['month', 'all_requests', ...Object.keys(D.cat), ...D.types.filter(x => x[3]).map(x => x[0])], ...D.n.map((q, i) => [`${2020 + Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, '0')}`, q, ...Object.values(D.cat).map(c => c[i]), ...D.types.filter(x => x[3]).map(x => x[3][i])])]));
    const svg = box.querySelector('.trend'), cur = svg.querySelector('.cur'), tip = box.querySelector('.trtip'), pts = svg.querySelector('.ln').points, last = v.length - 1;
    const at = i => { const q = pts[i]; cur.removeAttribute('hidden'); cur.querySelector('line').setAttribute('x1', q.x); cur.querySelector('line').setAttribute('x2', q.x); cur.querySelector('circle').setAttribute('cx', q.x); cur.querySelector('circle').setAttribute('cy', q.y); tip.innerHTML = `${monthName(i)}: <b>${fmt(v[i])}</b>`; };
    svg.addEventListener('pointermove', e => { const r = svg.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * 360; at(Math.max(0, Math.min(last, Math.round((px - 34) / 320 * last)))); });
    svg.addEventListener('pointerleave', () => { cur.setAttribute('hidden', ''); tip.innerHTML = `${monthName(last)}: <b>${fmt(v[last])}</b>`; });
  };
  draw();
}
function overlapChips(lvl, u) {
  const groups = ['cc','ad','sd','cd','cb'].filter(k => k !== lvl && (k !== 'cb' || BOARDS)).map(k => {
    const m = new Map(); let tot = 0;
    if (k === 'cb') for (const ed of u.eds) for (const [d, w] of BOARDS.ed[ed] || []) { const n = EDV[ed][6] * w; m.set(d, (m.get(d) || 0) + n); tot += n; }
    else for (const ed of u.w ? u.w.keys() : u.eds) { const d = EDM[ed] && EDM[ed][k]; if (d == null) continue; const n = EDV[ed][6] * (u.w ? u.w.get(ed) : 1); m.set(d, (m.get(d) || 0) + n); tot += n; }
    const list = [...m.entries()].sort((a, b) => b[1] - a[1]).filter(([, n]) => n / tot >= .01);
    return list.length ? `<div><span class="label">${LEVELS[k].short}</span><div class="chips" style="margin-top:4px">${list.map(([d, n]) => `<button type="button" class="chip" data-goto="${k}:${d}">${k === 'cb' ? cbName(d) : d} <span style="color:var(--faint);font-weight:500">${Math.round(n / tot * 100)}%</span></button>`).join('')}</div></div>` : '';
  }).filter(Boolean);
  return groups.length ? `<div class="sec"><h3>Overlaps with (share of voters)</h3><div class="grid1">${groups.join('')}</div></div>` : '';
}
function fundHTML(id) {
  const f = FUND.cc[String(id)]; if (!f) return '<p class="caption">No designations recorded.</p>';
  return `<div class="sec"><h3>Council discretionary funding, fiscal year 2027</h3><div class="tiles">${tile('Designated', money(f.total), `${fmt(f.n)} grants`)}${tile('Groups funded', fmt(f.orgs), '')}</div>
    <div class="stats">${Object.entries(f.by_category).map(([k, v]) => `<div class="stat"><span>${esc(k)}</span><b>${money(v)}</b></div>`).join('')}</div></div>
    <div class="sec"><h3>Largest grants</h3><div class="stats">${f.rows.slice(0, 8).map(r => `<div class="stat"><span title="${esc(r[6])}">${esc(r[0])}<small>${esc(r[2])} · ${esc(r[3])}</small></span><b>${money(r[1])}</b></div>`).join('')}</div>
    <div><button type="button" class="btn sm" data-fundlist="${id}">See all ${fmt(f.n)} grants</button></div></div>
    <p class="caption">From the Council’s funding disclosure as of ${esc(FUND.as_of)}. Citywide initiatives and the Speaker’s designations aren’t credited to a district.</p>`;
}
function zipHTML(id) {
  const a = DON.areas[id] || {}, c = a.cfb, f = a.fec, pop = +DON.pop[id] || 0;
  const tops = list => `<div class="stats">${list.map(([n, v]) => `<div class="stat"><span>${esc(n)}</span><b>${money(v)}</b></div>`).join('')}</div>`;
  return `${spotlight('zip', id)}
    <div class="sec"><h3>2025 city races</h3>${c ? `<div class="tiles">${tile('Given', money(c.total), `${fmt(c.donors)} donors`)}${tile('Per resident', pop ? '$' + (c.total / pop).toFixed(2) : '–', `${pf(c.small / c.total * 100, 0)} in gifts of $250 or less`)}</div>
      <div class="stats">${Object.entries(c.by_office).map(([k, v]) => `<div class="stat"><span>${esc(k)}</span><b>${money(v)}</b></div>`).join('')}</div><span class="label">Top recipients</span>${tops(c.top.slice(0, 6))}` : '<p class="caption">No contributions recorded.</p>'}</div>
    <div class="sec"><h3>Federal, 2025 and 2026</h3>${f ? `<div class="tiles">${tile('Given', money(f.total), `${fmt(f.donors)} donors`)}${tile('To Democrats', money((f.by_party || {}).Democratic || 0), `To Republicans ${money((f.by_party || {}).Republican || 0)}`)}</div><span class="label">Top recipients</span>${tops(f.top.slice(0, 6))}` : '<p class="caption">No itemized contributions recorded.</p>'}</div>
    <p class="caption">${pop ? `About ${fmt(pop)} residents. ` : ''}By the donor’s ZIP code. Federal totals only list donors who gave a committee more than $200.</p>`;
}
async function racesHTML(lvl, id) {
  const parts = [];
  for (const e of ELX.slice().reverse()) {
    const E = await loadElection(e.id);
    if (lvl === 'ed' && !E.same_lines_as_map) continue;
    const top = E.contests.filter(c => c.scope[0] === 'city' && !prep(c).proposal).sort((a, b) => b.ballots - a.ballots).slice(0, e.id.endsWith('primary') ? 2 : 1);
    const own = ['cc','ad','sd','cd'].includes(lvl) ? E.contests.filter(c => c.scope[0] === lvl && String(c.scope[1]) === String(id)) : lvl === 'boro' ? E.contests.filter(c => c.scope[0] === 'boro' && c.scope[1] === id && /Borough President/.test(c.office)) : [];
    for (const c of [...top, ...own]) {
      const save = state.res.round; state.res.round = c.rcv ? 'final' : '1';
      let r = null; try { r = unitRes(lvl, id, E, c); } finally { state.res.round = save; }
      if (!r || !r.tot) continue;
      parts.push(`<div class="race"><span class="when">${esc(ELSHORT[e.id])}${r.final ? ' · final round' : ''}</span><span class="what">${esc(c.title)}</span>${resBars(r, 3)}<p class="caption">${fmt(r.b)} ballots${r.partialCover ? ' · only part of this district voted in this race' : ''} · <button type="button" class="link" data-race='${esc(JSON.stringify([e.id, c.id]))}'>Map this race</button></p></div>`);
    }
  }
  return parts.length ? parts.join('') + (lvl === 'ed' ? '<p class="caption">Earlier elections used different election district lines. Open the district this one belongs to for those.</p>' : '') : '<p class="caption">No results found here.</p>';
}
function wireSheet(root) {
  root.querySelectorAll('[data-goto]').forEach(b => b.addEventListener('click', () => { const [k, ...v] = b.dataset.goto.split(':'); focusPlace(k, isId(k, v.join(':')), {zoom:true}); }));
  root.querySelectorAll('[data-polls]').forEach(b => b.addEventListener('click', async () => { if (!state.polls.has('eday')) { state.polls.add('eday'); await setPolls('eday', true); renderLineToggles(); writeHash(); } const l = layerById.get(state.focus.id); if (l) fitTo(l.getBounds(), 15, true); }));
  root.querySelectorAll('[data-fundlist]').forEach(b => b.addEventListener('click', () => openFundList(+b.dataset.fundlist)));
  root.querySelectorAll('[data-all]').forEach(b => b.addEventListener('click', () => openCompare([state.focus.id])));
  root.querySelectorAll('.hist[data-race]').forEach(b => b.addEventListener('click', () => { const [e, c] = JSON.parse(b.dataset.race); state.res.round = '1'; pickRace(e, c, 'lead'); mapOpen(true); }));
  const ce = root.querySelector('#cmpEl'); if (ce) ce.addEventListener('click', () => { state.res.round = '1'; const f = state.focus; pickRace('2026-general', 'governor-lieutenant-governor-nyc', 'change', 'Kathy C. Hochul / Adrienne E. Adams').then(() => { if (f && !state.focus) focusPlace(f.lvl, f.id, {keepTab:true}); mapOpen(true); }); });
  wireTrend(root); wirePlan(root); wireStand(root);
  root.querySelectorAll('.more-rows [data-tab]').forEach(b => b.addEventListener('click', () => { state.tab = b.dataset.tab; renderSheet().then(() => { if (NARROW()) $('#sheetTabs').scrollIntoView({block:'start'}); else $('#sheetBody').scrollTop = 0; }); }));
  const box = root.querySelector('#racesBox');
  if (box) { const fc = state.focus, tok = sheetToken; racesHTML(fc.lvl, fc.id).then(h => { if (tok === sheetToken) { box.innerHTML = h; box.querySelectorAll('[data-race]').forEach(b => b.addEventListener('click', () => { const [e, c] = JSON.parse(b.dataset.race); state.res.round = '1'; pickRace(e, c, 'lead'); })); } }).catch(() => { box.innerHTML = '<p class="caption">Results didn’t load. Try again.</p>'; }); }
}

// ---------- address ----------
function renderAddr() {
  const a = state.addr, el = $('#addrBlock');
  if (!a && state.hood && state.hood.area) { renderHood(el); return; }
  if (!a) { el.hidden = true; el.innerHTML = ''; return; }
  el.hidden = false; el.className = 'addr';
  if (a.ed == null) { el.innerHTML = `<div class="row1" style="display:flex;justify-content:space-between;gap:8px"><span class="lab">${esc(a.label)}</span><button type="button" class="link" id="addrX">Clear</button></div><p class="caption">This spot isn’t inside a mapped election district. It may be in a park, on the water, or outside the city.</p>`; }
  else {
    const m = EDM[a.ed];
    const city = (REPS.city || []).filter(c => c.area === 'Citywide' || c.area === m.boro).map(c => `${esc(c.office)}: <b>${esc(c.name)}</b>`).join(' · ');
    el.innerHTML = `<div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline"><span class="lab">${esc(a.label)}</span><button type="button" class="link" id="addrX">Clear</button></div>
      ${POLLS || !POLLS_ON ? pollSection(a.ed) : '<p class="caption">Loading your poll site</p>'}
      <div class="sec"><h3>Your representatives</h3><div class="grid1">${repList('ed', a.ed).map(repHTML).join('')}</div>${city ? `<p class="caption">${city}</p>` : ''}</div>
      <div class="sec"><h3>Your districts</h3><div class="chips">${[['ed', a.ed], ['cc', m.cc], ['ad', m.ad], ['sd', m.sd], ['cd', m.cd], ['cb', a.cb], ['tract', a.tract], ['boro', m.boro], ['zip', a.zip]].filter(([, v]) => v != null).map(([k, v]) => `<button type="button" class="chip" data-goto="${k}:${esc(v)}" aria-current="${state.focus && state.focus.lvl === k}">${esc(k === 'boro' ? v : k === 'ed' ? `Election district ${v}` : k === 'tract' ? `Census tract ${tractCode(v)}` : k === 'cb' ? unitLong(k, v) : unitName(k, v))}</button>`).join('')}</div></div>
      <p class="caption">${POLLS_ON ? 'Right on a district line? Confirm at' : 'Right on a district line, or looking for your poll site? Check'} <a href="https://findmypollsite.vote.nyc/" target="_blank" rel="noopener">findmypollsite.vote.nyc</a>.</p>`;
    el.querySelectorAll('[data-goto]').forEach(b => b.addEventListener('click', () => { const [k, ...v] = b.dataset.goto.split(':'); focusPlace(k, isId(k, v.join(':')), {zoom:true, keepAddr:true}); }));
  }
  $('#addrX').addEventListener('click', () => { state.addr = null; $('#q').value = ''; renderAddr(); renderLabels(); });
}
const findIn = CityCore.findIn;
// the city's address service answers in capitals: "90-15 SUTPHIN BOULEVARD, Jamaica, NY, USA"
const tidyAddr = t => String(t).replace(/, USA$/, '').replace(/^[^,]*/, a => a.replace(/[A-Z]{2,}/g, w => w[0] + w.slice(1).toLowerCase()));
// apartment and floor numbers are not in the city's address file, so leave them out of the lookup
const noUnit = t => t.replace(/[,\s]+(?:apt|apartment|unit|suite|ste|floor|fl|rm|room)\b\.?\s*#?\s*[\w-]+|\s*#\s*[\w-]+/gi, '');
async function gotoAddress(label, lat, lng, zip) {
  dropHood();
  await Promise.all([loadEds(), POLLS_ON ? loadPolls() : null, loadBoards().catch(() => null), loadSocial(), loadRoles(), loadTracts().catch(() => null), zip ? loadDon().catch(() => null) : null]);
  const ed = findIn(FEAT.ed, lng, lat, f => f.properties.id), tract = FEAT.tract ? findIn(FEAT.tract, lng, lat, f => f.properties.GEOID) : null;
  const cb = FEAT.cb ? findIn(FEAT.cb, lng, lat, f => f.properties.cb) : null;
  state.addr = {label, ll:[lat, lng], ed, tract, cb, zip: zip ? zipArea(zip) : null};
  $('#q').value = label;
  const lvl = state.level === 'zip' && !state.addr.zip ? 'cc' : state.level;
  const id = translateFocus({lvl:'ed', id:ed}, lvl);
  map.flyTo([lat, lng], Math.max(map.getZoom(), 15), {duration:.7, animate:!CALM});
  if (id != null) await focusPlace(lvl, id, {keepAddr:true}); else { renderSheet(); renderLabels(); }
  if (NARROW()) { mapOpen(false); scrollTo({top:0}); }
}
// ---------- neighborhoods ----------
// City Planning's names. Each one opens the districts that cover it, by share of its residents.
let HOODX = null, HOODT = null, hoodLayer = null, hoodsFailed = false;
const loadHoods = once(() => load('neighborhoods.json').then(d => { HOODX = d; HOODX.keys = d.names.map(([n, a]) => ({n, a, w:norm(n), key:slug(`${n} ${d.areas[a].b}`)})); }));
const loadHoodLines = once(() => load('neighborhoods.topo.json').then(t => { HOODT = new Map(topojson.feature(t, t.objects.n).features.map(f => [f.id, f])); }));
const hoodHas = (lvl, id) => { const a = state.hood && state.hood.area; return !!a && (lvl === 'boro' ? a.b === id : ['cc','ad','sd','cd'].includes(lvl) ? a[lvl].some(([d]) => d === id) : lvl === 'ed' && EDM[id] ? a.cc.some(([d]) => d === EDM[id].cc) : lvl === 'tract'); };
function dropHood() { state.hood = null; if (hoodLayer) { map.removeLayer(hoodLayer); hoodLayer = null; } }
function hoodMatches(t) {
  if (!HOODX || t.length < 2 || /\d/.test(t)) return [];
  let x = norm(t).replace(/['’.]/g, '').replace(/\s+/g, ' ').trim(), boro = null;
  const bm = x.match(/^(.+?),?\s+(manhattan|bronx|brooklyn|queens|staten island|ny|nyc|new york)$/); if (bm) { x = bm[1].replace(/,$/, ''); boro = /^(ny|nyc|new york)$/.test(bm[2]) ? null : bm[2]; }
  x = x.replace(/\s+neighborhood$/, ''); const al = HOODX.alias[x]; if (al) x = norm(al);
  const plain = s => s.replace(/['’.]/g, '').replace(/-/g, ' '); x = plain(x); if (x.length < 2) return [];
  const rank = h => { const w = plain(h.w); return w === x ? 0 : x.length < 3 ? 9 : w.startsWith(x) ? 1 : w.split(' ').some((_, i, a) => a.slice(i).join(' ').startsWith(x)) ? 2 : 9; };
  return HOODX.keys.map(h => [rank(h), h]).filter(([r, h]) => r < 9 && (!boro || h.a != null && norm(HOODX.areas[h.a].b) === boro)).sort((a, b) => a[0] - b[0] || HOODX.areas[b[1].a].pop - HOODX.areas[a[1].a].pop).slice(0, 5)
    .map(([, h]) => { const a = HOODX.areas[h.a]; return {g:'Neighborhoods', label:h.n, sub:`${a.b} · Council district${a.cc.length > 1 ? 's' : ''} ${a.cc.map(d => d[0]).join(', ')}`, tag:'', run:() => gotoHood(h.key)}; });
}
async function gotoHood(key, quiet) {
  await Promise.all([loadHoods(), loadHoodLines()]);
  const h = HOODX.keys.find(k => k.key === key); if (!h) { state.hood = null; return; }
  dropHood(); state.addr = null; if (!quiet) state.focus = null;
  state.hood = {key, name:h.n, i:h.a, area:HOODX.areas[h.a]};
  hoodLayer = L.geoJSON(HOODT.get(h.a), {renderer:ovRenderer, interactive:false, style:{fill:false, color:THEME.sel, weight:3.4, dashArray:'7 5'}}).addTo(map);
  if (!quiet) { restyle(); renderSheet(); writeHash(); }
  if (!state.focus) fitTo(hoodLayer.getBounds(), 15, !quiet);
  renderLabels();
  if (NARROW() && !quiet) { mapOpen(false); scrollTo({top:0}); }
}
function renderHood(el) {
  const h = state.hood, a = h.area, fc = state.focus; el.hidden = false; el.className = 'addr';
  const head = `<div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline"><span class="lab">${esc(h.name)}, ${esc(a.b)}</span><button type="button" class="link" id="hoodX">Clear</button></div>`;
  if (fc) el.innerHTML = head + '<button type="button" class="link" id="hoodBack" style="justify-self:start">See every district here</button>';
  else {
    const grouped = a.nta.length > 1 || norm(a.nta[0]) !== norm(h.name);
    const row = (k, [d, s]) => { const r = REPS[k] && REPS[k][String(d)]; return `<button type="button" class="hoodrow" data-goto="${k}:${d}"><span><b>${esc(k === 'cb' ? `${CB_BORO[Math.floor(d / 100)]} Community Board ${d % 100}` : r && !r.vacant ? r.name : unitName(k, d))}</b><span class="sub">${k === 'cb' ? 'Community district' : 'District'} ${k === 'cb' ? d % 100 : d}</span></span><span class="n">${a[k].length === 1 ? 'All residents' : s < 1 ? 'Under 1%' : Math.round(s) + '% of residents'}</span></button>`; };
    el.innerHTML = head + `<p class="caption">${fmt(a.pop)} residents in the 2020 Census.${grouped ? ` City Planning maps it as ${esc(a.nta.join('; '))}.` : ''}</p>` +
      [['cc','City Council'], ['ad','State Assembly'], ['sd','State Senate'], ['cd','Congress'], ['cb','Community board']].filter(([k]) => a[k]).map(([k, t]) => `<div class="sec"><h3>${t}</h3><div class="hoodrows">${a[k].map(x => row(k, x)).join('')}</div></div>`).join('') +
      '<p class="caption">Neighborhoods have no legal borders. For the exact answer for your home, search your address.</p>';
  }
  el.querySelectorAll('[data-goto]').forEach(b => b.addEventListener('click', () => { const [k, d] = b.dataset.goto.split(':'); focusPlace(k, +d, {keepHood:true, zoom:true}); }));
  $('#hoodX').addEventListener('click', () => { dropHood(); renderSheet(); writeHash(); });
  const back = $('#hoodBack'); if (back) back.addEventListener('click', () => { state.focus = null; restyle(); renderSheet(); writeHash(); fitTo(hoodLayer.getBounds(), 15, true); renderLabels(); });
}
const ZIP_TO_AREA = {};
function zipArea(z) {
  if (AGG.zip.has(z)) return z;
  if (!Object.keys(ZIP_TO_AREA).length && DON) for (const [a, lab] of Object.entries(DON.labels)) for (const x of String(lab).match(/\d{5}/g) || []) ZIP_TO_AREA[x] = a;
  return ZIP_TO_AREA[z] || null;
}

// ---------- compare ----------
function renderTray() {
  const lvl = state.level, ids = state.cmp[lvl], t = $('#tray');
  if (!ids.length) { t.hidden = true; return; }
  t.hidden = false;
  t.innerHTML = `<span class="lab">Compare</span>${ids.map(id => `<span class="chip">${esc(unitName(lvl, id))}<button type="button" data-unpin="${esc(id)}" aria-label="Remove ${esc(unitName(lvl, id))}">×</button></span>`).join('')}
    <button type="button" class="btn primary sm" id="trayOpen">${ids.length > 1 ? `Compare ${ids.length} side by side` : 'See every number'}</button><button type="button" class="btn ghost sm" id="trayClear">Clear</button>`;
  $$('#tray [data-unpin]').forEach(b => b.addEventListener('click', () => toggleCmp(isId(lvl, b.dataset.unpin))));
  $('#trayOpen').addEventListener('click', () => openCompare());
  $('#trayClear').addEventListener('click', () => { state.cmp[lvl] = []; restyle(); renderLabels(); renderTray(); renderSheetHead(); writeHash(); });
}
const openGroups = new Set(['Voters by party', 'Key numbers', 'Representatives', 'Donations', 'Homes']);
let cmpIds = [];
async function openCompare(ids) {
  cmpIds = ids || state.cmp[state.level];
  if (!cmpIds.length) return;
  await Promise.all([loadCensus(), loadDoors(), loadConds().catch(() => null), loadPolls(), state.level === 'cc' ? loadFund().catch(() => null) : null, state.level === 'zip' ? loadDon() : null]);
  renderCompare(); $('#cmpDlg').showModal();
}
function renderCompare() {
  const lvl = state.level, ids = cmpIds, st = state.status, o = st * 7;
  $('#cmpTitle').textContent = ids.length > 1 ? `Comparing ${ids.length} ${LEVELS[lvl].plural}` : unitLong(lvl, ids[0]);
  const groups = [];
  const group = (title, rows) => rows && groups.push(`<tbody><tr class="group"><td colspan="99"><button type="button" data-g="${esc(title)}" aria-expanded="${openGroups.has(title)}">${esc(title)}</button></td></tr></tbody><tbody ${openGroups.has(title) ? '' : 'hidden'} data-gb="${esc(title)}">${rows}</tbody>`);
  if (lvl === 'zip') {
    const all = ids.map(id => ({id, label:unitName(lvl, id), a:DON.areas[id] || {}}));
    const row = (name, fn) => `<tr><td>${name}</td>` + all.map(c => `<td>${fn(c)}</td>`).join('') + '</tr>';
    group('Donations', row('Residents (est.)', c => fmt(DON.pop[c.id])) + row('2025 city races', c => money(c.a.cfb ? c.a.cfb.total : 0)) + row('City donors', c => fmt(c.a.cfb ? c.a.cfb.donors : 0))
      + row('City, per resident', c => c.a.cfb && DON.pop[c.id] ? '$' + (c.a.cfb.total / DON.pop[c.id]).toFixed(2) : '–') + row('Federal 2025 and 2026', c => money(c.a.fec ? c.a.fec.total : 0)) + row('Federal donors', c => fmt(c.a.fec ? c.a.fec.donors : 0))
      + row('Federal to Democrats', c => money(c.a.fec && c.a.fec.by_party.Democratic || 0)) + row('Federal to Republicans', c => money(c.a.fec && c.a.fec.by_party.Republican || 0))
      + row('Top city recipient', c => c.a.cfb && c.a.cfb.top[0] ? esc(c.a.cfb.top[0][0]) : '–') + row('Top federal recipient', c => c.a.fec && c.a.fec.top[0] ? esc(c.a.fec.top[0][0]) : '–'));
    $('#cmpBody').innerHTML = `<div class="tablewrap"><table><thead><tr><th></th>${all.map(c => `<th>${esc(c.label)}</th>`).join('')}</tr></thead>${groups.join('')}</table></div>`;
    wireGroups(); $('#cmpNote').textContent = 'By donor ZIP code.'; $('#exEds').hidden = true; $('#exAll').textContent = 'Download all ZIP code areas';
    return;
  }
  const columns = ids.map(id => ({id, label:unitName(lvl, id), u:AGG[lvl].get(id), v:AGG[lvl].get(id).v, ctx:unitCtx(lvl, id)}));
  if (ids.length > 1) { const {v, ctx} = combined(lvl, ids); columns.push({label:'All together', v, u:{eds:ids.flatMap(id => AGG[lvl].get(id).eds)}, ctx, combined:true, ids}); }
  const all = [...columns, {label:'All of NYC', v:CITY, ref:true, u:{eds:[]}, ctx:cityCtx(), id:'__city'}];
  const head = `<tr><th>${['All voters', 'Active voters', 'Inactive voters'][st]}${lvl === 'tract' ? ' (est.)' : ''}</th>` + all.map(c => `<th class="${c.ref ? 'ref' : ''}">${esc(c.label)}</th>`).join('') + '</tr>';
  const row = (name, fn, cls = '') => `<tr><td>${name}</td>` + all.map(c => `<td class="${cls} ${c.ref ? 'ref' : ''}">${fn(c)}</td>`).join('') + '</tr>';
  const sumOf = (c, fn) => c.combined ? c.ids.reduce((s, id) => s + (fn(id) || 0), 0) : fn(c.id);
  if (['cc','ad','sd','cd','ed'].includes(lvl)) {
    const roles = lvl === 'ed' ? ['cc','ad','sd','cd'] : [lvl];
    group('Representatives', roles.map(k => row(ROLE[k], c => { if (c.ref || c.combined) return ''; const d = lvl === 'ed' ? EDM[c.id] && EDM[c.id][k] : c.id; const r = REPS[k] && REPS[k][String(d)]; return r ? esc(r.vacant ? 'Vacant' : r.name) : '–'; }, 'wrap')).join(''));
  }
  let r = row('Total', c => `<b>${fmt(c.v[o + 6])}</b>`);
  PARTIES.forEach((p, i) => { r += row(PNAME[p], c => `${fmt(c.v[o + i])}<span class="pct">${pf(share(c.v, st, i))}</span>`); });
  r += row('Democrats minus Republicans', c => gap(metricValue(c.v, 'margin', st))) + row('Inactive share', c => pf(c.v[6] ? c.v[20] / c.v[6] * 100 : null));
  group('Voters by party', r);
  if (state.metric === 'r' && curC() && resAvailable(curC(), lvl) && !vintageMode()) {
    const cc = curC(), names = candOptions(cc).slice(0, 8), resOf = c => c.combined || c.ref ? null : unitRes(lvl, c.id);
    let rr = names.map(nm => row(esc(nm), c => { const x = resOf(c); if (!x || !x.tot) return '–'; const it = x.items.find(i => i.name === nm); return it ? `${fmt(it.votes)}<span class="pct">${pf(it.votes / x.tot * 100)}</span>` : '–'; })).join('');
    rr += row('Ballots', c => { const x = resOf(c); return x ? fmt(x.b) : '–'; }) + row('Turnout', c => { const x = resOf(c); const t = x && turnoutOf(cc, lvl, c.id, x); return t != null ? pf(t) : '–'; });
    openGroups.add(`Election: ${cc.title}`); group(`Election: ${cc.title}`, rr);
  }
  for (const cat of CATS) group(cat.k === 'key' ? 'Key numbers' : cat.label, catItems(cat.k).map(i => row(esc(i.label), c => { const rv = ev(i, c.ctx); return `${fmtC(i, rv.x)}<span class="pct">${rv.moe != null ? fmtMoe(i, rv.moe) : ''}</span>${relDot(rv.rel)}`; })).join(''));
  const dOf = (c, k) => c.ref ? DCITY[DF[k]] : sumOf(c, id => { const a = doorsOf(lvl, id); return a ? a[DF[k]] : 0; });
  group('Homes', row('Homes', c => fmt(dOf(c, 'units'))) + row('Active voters per 100 homes', c => { const u = dOf(c, 'units'); return u >= 20 ? (c.v[13] / u * 100).toFixed(0) : '–'; })
    + HOME_SEG.map(([k, l]) => row(`In ${l}${k === 'u1_2' ? '' : ' unit'} buildings`, c => { const u = dOf(c, 'units'); return u ? pf(dOf(c, k) / u * 100) : '–'; })).join('')
    + row('In NYCHA', c => { const u = dOf(c, 'units'); return u ? pf(dOf(c, 'nycha') / u * 100) : '–'; }));
  if (CAGG && lvl !== 'tract') group('Neighborhood conditions, per 1,000', COND.map(k => row(`${esc(k.label)} <span class="pct">${esc(condWindow(k.src))}</span>`, c => {
    const n = c.ref ? CAGG.city[CF[k.k]] : sumOf(c, id => condCount(k.k, lvl, id));
    const den = dOf(c, k.per === 'hu' ? 'hu20' : 'pop20');
    return den >= (k.per === 'hu' ? 100 : 200) ? `${(n / den * 1000).toFixed(1)}<span class="pct">${fmt(n)}</span>` : `–<span class="pct">${fmt(n)}</span>`;
  })).join(''));
  if (lvl === 'cc' && FUND) group('Council discretionary funding, FY2027', row('Total designated', c => c.ref ? money(Object.values(FUND.cc).reduce((s, x) => s + x.total, 0)) : money(sumOf(c, id => FUND.cc[String(id)] ? FUND.cc[String(id)].total : 0))) + row('Grants', c => c.ref ? '' : fmt(sumOf(c, id => FUND.cc[String(id)] ? FUND.cc[String(id)].n : 0))));
  if (lvl === 'ed') group('Where it sits', ['cc','ad','sd','cd','boro'].map(k => row(k === 'boro' ? 'Borough' : LEVELS[k].short, c => c.combined || c.ref ? '' : esc(EDM[c.id] && EDM[c.id][k] != null ? EDM[c.id][k] : '–'))).join('')
    + (!POLLS_ON ? '' : row('Election Day poll site', c => { if (c.combined || c.ref) return ''; const p = POLLS.ed[String(c.id)]; return p && p[0] != null ? esc(POLLS.sites[p[0]][0]) : '–'; }, 'wrap')));
  $('#cmpBody').innerHTML = `<div class="tablewrap"><table><thead>${head}</thead>${groups.join('')}</table></div>
    <p class="caption" style="margin-top:10px">Census numbers are split into districts by 2020 Census blocks; ± is the 90% margin of error; <i class="reldot rel-medium"></i> medium and <i class="reldot rel-low"></i> low reliability. Homes: PLUTO 26v2. Conditions: NYC Open Data, per 1,000 residents or homes (2020 Census).</p>`;
  wireGroups();
  const parts = ids.map(id => [id, partial(lvl, id)]).filter(([, p]) => p);
  $('#cmpNote').textContent = parts.length ? parts.map(([id, p]) => `${unitName(lvl, id)} counts only its NYC part (${p.nyc_share}% of residents).`).join(' ') : `${TOUCH ? 'Tap' : 'Click'} a section name to open or close it.`;
  $('#exAll').textContent = `Download all ${LEVELS[lvl].plural}`;
  $('#exEds').textContent = lvl === 'tract' ? 'Download tract and election district pieces' : 'Download election districts inside';
  $('#exEds').hidden = lvl === 'ed';
}
function wireGroups() {
  $$('#cmpBody [data-g]').forEach(b => b.addEventListener('click', () => {
    const g = b.dataset.g, body = $(`#cmpBody tbody[data-gb="${CSS.escape(g)}"]`);
    body.hidden = !body.hidden; b.setAttribute('aria-expanded', !body.hidden); body.hidden ? openGroups.delete(g) : openGroups.add(g);
  }));
}
function combined(lvl, ids) {
  const v = new Array(21).fill(0); let n = 0;
  for (const id of ids) { const u = AGG[lvl].get(id); for (let i = 0; i < 21; i++) v[i] += u.v[i]; n += u.eds.length; }
  const k = CityCore.combine(model, lvl, ids), q = CityCore.combine(cvapModel, lvl, ids);
  return {v, n, ctx:{c:k.c, m:k.m, split:k.split, cvap:{c:q.c, m:q.m, split:q.split}, v}};
}

// funding list
let listRows = [], listName = '';
async function openFundList(d) {
  await loadFund();
  const f = FUND.cc[String(d)]; if (!f) return;
  const rep = REPS.cc[String(d)];
  $('#listTitle').textContent = `Council District ${d}: ${fmt(f.n)} grants, fiscal year 2027`;
  listRows = f.rows; listName = `nyc_council_district_${d}_discretionary_fy2027.csv`;
  $('#listNote').textContent = `${money(f.total)} total${rep && !rep.vacant ? `, designated by ${rep.name}` : ''}. NYC Council funding disclosure as of ${FUND.as_of}.`;
  $('#listQ').value = ''; renderList(); $('#listDlg').showModal();
}
function renderList() {
  const q = $('#listQ').value.trim().toLowerCase();
  const rows = listRows.filter(r => !q || r.join(' ').toLowerCase().includes(q));
  $('#listBody').innerHTML = `<div class="tablewrap"><table class="list"><thead><tr><th>Organization</th><th>Amount</th><th>Program</th><th>Agency</th><th>Status</th><th>Purpose</th></tr></thead><tbody>${rows.slice(0, 600).map(r => `<tr><td>${esc(r[0])}<div class="caption">${esc(r[5])}</div></td><td>${usd(r[1])}</td><td>${esc(r[2])}</td><td>${esc(r[3])}</td><td>${esc(r[4])}</td><td class="wrap">${esc(r[6])}</td></tr>`).join('')}</tbody></table></div>${rows.length > 600 ? `<p class="caption">Showing 600 of ${rows.length}. Download for all.</p>` : ''}`;
}
$('#listQ').addEventListener('input', renderList);
$('#listDl').addEventListener('click', () => saveCsv(listName, [['organization','amount','program','agency','status','address','purpose'], ...listRows]));

// ---------- what lawmakers are doing: bills and votes, refreshed every night from the two official APIs ----------
const LAWMAKERS = ['cc','ad','sd'], HOUSE = {cc:'City Council', ad:'State Assembly', sd:'State Senate'};
const LAWS = {};
const live = f => fetch('live/laws/' + f).then(r => { if (!r.ok) throw new Error(f); return r.json(); });
const lawIndex = once(() => live('index.json'));
const lastName = n => norm(n).replace(/[^a-z ]/g, '').split(' ').filter(w => w && !['jr','sr','ii','iii'].includes(w)).pop();
const firstName = n => norm(n).replace(/[^a-z ]/g, '').slice(0, 3);
async function loadLaws(k, session) {
  const ix = await lawIndex(), ses = session || ix.sessions[0], file = k === 'cc' ? 'cc.json' : `${k}_${ses}.json`;
  if (LAWS[file]) return LAWS[file];
  const D = await live(file);
  // which district each name holds today; people who left keep their bills but have no district
  D.now = D.people.map((n, i) => { for (const [d, r] of Object.entries(REPS[k])) if (!r.vacant && lastName(r.name) === lastName(n) && (k === 'cc' ? firstName(r.name) === firstName(n) : D.dist[i] === +d)) return +d; return null; });
  D.who = new Map(); D.now.forEach((d, i) => { if (d != null) { if (!D.who.has(d)) D.who.set(d, []); D.who.get(d).push(i); } });
  D.k = k; D.sessions = ix.sessions;
  return LAWS[file] = D;
}
const lawStatus = k => ({l:'Became law', b:k === 'cc' ? 'Passed, waiting on the mayor' : 'Passed both houses', p:`Passed the ${k === 'ad' ? 'Assembly' : 'Senate'}`, h:k === 'cc' ? 'Had a hearing' : 'Ready for a floor vote', c:k === 'cc' ? 'No hearing yet' : 'In committee', v:'Vetoed', x:'Withdrawn or closed'});
const LAW_ORDER = ['l','b','p','h','c','v','x'];
const billUrl = (D, b) => D.k === 'cc' ? `https://legistar.council.nyc.gov/gateway.aspx?m=l&id=/matter.aspx?key=${b[8]}` : `https://www.nysenate.gov/legislation/bills/${D.session}/${b[8]}`;
const nyDay = t => new Date(t).toLocaleDateString('en-US', {timeZone:'America/New_York', month:'short', day:'numeric', year:'numeric'});   // the jobs stamp their time in UTC
const shortDay = d => d ? new Date(d + 'T12:00').toLocaleDateString('en-US', {month:'short', day:'numeric', year:'numeric'}) : '';
const counted = (n, w) => `${fmt(n)} ${w}${n === 1 ? '' : 's'}`;
function memberWork(D, id) {
  const me = new Set(D.who.get(+id) || []), led = D.bills.filter(b => me.has(b[2])), signed = D.bills.filter(b => !me.has(b[2]) && b[3].some(i => me.has(i)));
  const has = g => g.some(i => me.has(i)), yes = [], no = [], none = [];
  for (const v of D.votes) (has(v[2]) ? yes : has(v[3]) ? no : has(v[4]) ? none : []).push(v);
  const pals = new Map(); for (const b of led) for (const i of b[3]) pals.set(i, (pals.get(i) || 0) + 1);
  return {led, signed, yes, no, none, pals:[...pals].sort((a, b) => b[1] - a[1]).slice(0, 3)};
}
const tally = (list, at) => { const m = new Map(); for (const b of list) m.set(b[at], (m.get(b[at]) || 0) + 1); return m; };
// 51 members: 26 pass a bill, 34 override a veto. Count only people who hold a seat today.
const PASS = 26, OVERRIDE = 34;
const backers = (D, b) => [...new Set([b[2], ...b[3]].map(i => D.now[i]).filter(d => d != null))];
const loadSteps = once(() => live('cc_steps.json')), loadHearings = once(() => live('hearings.json'));
const clockDay = d => new Date(d + 'T12:00').toLocaleDateString('en-US', {weekday:'long', month:'long', day:'numeric'});
const plainAgenda = t => (t === t.toUpperCase() ? t.charAt(0) + t.slice(1).toLowerCase() : t).replace(/^Oversight - /, 'Oversight: ').replace(/ - /g, ', ').replace(/\.$/, '');
const openMeetings = H => H.meetings.filter(m => m[0] >= TODAY);
const mailBill = (d, b) => { const r = REPS.cc[String(d)]; return r.email ? `mailto:${esc(r.email)}?subject=${encodeURIComponent(`${b[0]}: ${b[1]}`)}&body=${encodeURIComponent(`Dear Council Member ${r.name},\n\nI am writing about ${b[0]}, ${b[1]}.\n\n\n\nName:\nAddress:`)}` : ''; };
function billRow(D, b, by) {
  const go = D.k === 'cc' ? `<button type="button" class="billgo" data-lawdlg="cc:bill:${esc(b[0])}">${esc(b[1])}</button>` : `<a href="${esc(billUrl(D, b))}" target="_blank" rel="noopener">${esc(b[1])}</a>`, n = D.k === 'cc' && 'ch'.includes(b[4]) ? backers(D, b).length : 0;
  return `<li>${go}<div class="caption"><b class="st st-${b[4]}">${esc(lawStatus(D.k)[b[4]])}</b> · ${esc(b[0])}${by && b[2] >= 0 ? ` · ${esc(D.people[b[2]])}` : ''} · ${b[4] === 'l' ? 'Law' : 'Filed'} ${shortDay(b[4] === 'l' ? b[6] : b[5])}${n ? ` · ${counted(n, 'sponsor')}` : ''}</div></li>`;
}
const lawSource = D => `<p class="caption">Source: ${D.k === 'cc' ? 'New York City Council, Legistar API' : 'New York State Senate, Open Legislation API'}. Updated ${nyDay(D.updated)}. Counting bills doesn’t tell you how good someone is at the job. Much of the work is in hearings, the budget and the district office.</p>`;
async function workHTML(k, id) {
  let D; try { D = await loadLaws(k); } catch (e) { return '<p class="caption">Bills didn’t load. Try again in a minute.</p>'; }
  const r = REPS[k][String(id)]; if (!r || r.vacant) return '<p class="caption">This seat is vacant, so there is no record to show.</p>';
  let W = memberWork(D, id), fresh = '';
  // a session that just began has little in it, so fall back to the last one for members who served in it
  if (k !== 'cc' && !W.led.length && D.sessions[1]) { const P = await loadLaws(k, D.sessions[1]).catch(() => null); if (P && P.who.has(+id)) { fresh = `<p class="note">No bills yet in ${esc(D.label)}. This is ${esc(P.label)}.</p>`; D = P; W = memberWork(D, id); } }
  if (!W.led.length && !W.signed.length) return `<p class="caption">${esc(r.name)} has no bills on record for ${esc(D.label)} yet.</p>${lawSource(D)}`;
  const S = tally(W.led, 4), lab = lawStatus(k), n = W.led.length, V = W.yes.length + W.no.length + W.none.length, T = [...tally(W.led, 7)].filter(([t]) => D.topics[t] !== 'Not assigned').sort((a, b) => b[1] - a[1]).slice(0, 5), top = T.length ? T[0][1] : 1;
  const newest = [...W.led].sort((a, b) => b[5].localeCompare(a[5]) || b[0].localeCompare(a[0])).slice(0, 5);
  const tiles = [tile('Bills they lead', fmt(n), `in ${esc(D.label)}`), tile('Became law', fmt(S.get('l') || 0), S.get('b') ? `${fmt(S.get('b'))} more passed, ${k === 'cc' ? 'waiting on the mayor' : 'not signed yet'}` : '')];
  if (k === 'cc') tiles.push(tile('Other bills they signed on to', fmt(W.signed.length)), tile('Votes on bills', V ? `${fmt(W.yes.length)} yes, ${fmt(W.no.length)} no` : 'None yet', W.none.length ? `${fmt(W.none.length)} of ${fmt(V)} absent or abstained` : V ? `Voted all ${fmt(V)} times` : ''));
  return `${fresh}<div class="tiles">${tiles.join('')}</div>
    ${n ? `<div class="sec"><h3>Where their bills stand</h3><div class="pbar" role="img" aria-label="${LAW_ORDER.filter(s => S.get(s)).map(s => `${lab[s]} ${S.get(s)}`).join(', ')}">${LAW_ORDER.filter(s => S.get(s)).map(s => `<i class="lb lb-${s}" style="width:${S.get(s) / n * 100}%"></i>`).join('')}</div><div class="keys">${LAW_ORDER.filter(s => S.get(s)).map(s => `<span><i class="lb-${s}"></i>${esc(lab[s])} <b>${fmt(S.get(s))}</b></span>`).join('')}</div></div>
    ${T.length ? `<div class="sec"><h3>What their bills are about</h3><div class="grid1">${T.map(([t, c]) => `<button type="button" class="topicrow" data-lawdlg="${k}:bills:${t}:${id}"><span>${esc(D.topics[t])}</span><b>${fmt(c)}</b><i style="width:${c / top * 100}%"></i></button>`).join('')}</div></div>` : ''}
    <div class="sec"><h3>Newest bills</h3><ul class="bills">${newest.map(b => billRow(D, b)).join('')}</ul>${n > 5 ? `<button type="button" class="btn sm" data-lawdlg="${k}:bills::${id}">See all ${fmt(n)}</button>` : ''}</div>` : ''}
    ${W.no.length ? `<div class="sec"><h3>Voted no on</h3><ul class="bills">${W.no.slice(-5).reverse().map(v => billRow(D, D.bills[v[0]], true)).join('')}</ul>${W.no.length > 5 ? `<button type="button" class="btn sm" data-lawdlg="cc:no::${id}">See all ${fmt(W.no.length)}</button>` : ''}</div>` : ''}
    ${W.pals.length ? `<div class="sec"><h3>Who signs on to their bills most</h3><p>${W.pals.map(([i, c]) => `${esc(D.people[i])} (${fmt(c)})`).join(', ')}</p></div>` : ''}
    <button type="button" class="btn" data-lawdlg="${k}:members">Compare all ${D.who.size} NYC members</button>${lawSource(D)}`;
}
// the full view: topics and trends, every member, every bill
const LD = {k:'cc', view:'people', topic:'', who:'', status:'', q:'', sort:1, dir:-1, rows:[]};
async function openLaws(spec) {
  const [k, view, topic, who] = spec.split(':'); Object.assign(LD, {k:k === 'cd' || LAWMAKERS.includes(k) ? k : 'cc', view:k === 'cd' ? 'people' : ['people','topics','members','bills','no',...(k === 'cc' ? ['bill','hearings'] : [])].includes(view) ? view : 'people', topic:view === 'bills' && topic === 'ready' ? '' : topic || '', who:who || '', status:topic === 'ready' ? 'ready' : '', q:'', sort:1, dir:-1});
  if (!$('#lawsDlg').open) $('#lawsDlg').showModal();
  await drawLaws(); $('#lawsBody').scrollTop = 0;
}
async function drawLaws() {
  state.laws = [LD.k, LD.view, LD.topic, LD.who].join(':').replace(/:+$/, ''); writeHash();
  const body = $('#lawsBody'), k = LD.k, tab = LD.view === 'people' || LD.view === 'members' ? 'people' : LD.view === 'hearings' ? 'hearings' : 'bills';
  $('#lawsNav').innerHTML = `<div class="topics" role="group" aria-label="Which body">${['cc','ad','sd','cd'].map(x => `<button type="button" aria-pressed="${x === k}" data-lb="${x}">${x === 'cd' ? 'Congress' : HOUSE[x]}</button>`).join('')}</div>${k === 'cd' ? '' : `<div class="chips">${[['people','People'], ['bills','Bills'], ...(k === 'cc' ? [['hearings','Hearings']] : [])].map(([v, t]) => `<button type="button" class="chip" aria-pressed="${v === tab}" data-lv="${v}">${t}</button>`).join('')}</div>`}`;
  $$('#lawsNav [data-lb]').forEach(b => b.addEventListener('click', () => { Object.assign(LD, {k:b.dataset.lb, topic:'', who:'', status:'', view:b.dataset.lb === 'cd' ? 'people' : ['no','bill','hearings','topics'].includes(LD.view) ? 'bills' : LD.view, sort:1, dir:-1}); drawLaws(); }));
  $$('#lawsNav [data-lv]').forEach(b => b.addEventListener('click', () => { Object.assign(LD, {view:b.dataset.lv, topic:'', who:'', status:'', q:'', sort:1, dir:-1}); drawLaws(); }));
  if (LD.view === 'people') { await loadRoles(); if (LD.view === 'people' && LD.k === k) lawPeople(body); return; }
  let D; try { D = await loadLaws(k); if (k !== 'cc' && D.bills.length < 100 && D.sessions[1]) D = await loadLaws(k, D.sessions[1]); } catch (e) { body.innerHTML = '<p class="caption">Bills didn’t load. Try again in a minute.</p>'; $('#lawsNote').textContent = ''; return; }
  if (k !== LD.k) return;
  $('#lawsNote').textContent = `${k === 'cc' ? 'City Council' : 'NYC members of the ' + HOUSE[k]}, ${D.label}. Updated ${nyDay(D.updated)}.`;
  ({topics:lawTopics, members:lawMembers, bills:lawBills, no:lawBills, bill:lawBill, hearings:lawHearings})[LD.view](D, body);
}
function lawTopics(D, el) {
  const end = new Date(D.updated.slice(0, 10) + 'T12:00'), back = n => { const d = new Date(end); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10); }, a = back(90), b0 = back(180);
  const R = D.topics.map((t, i) => { const B = D.bills.filter(b => b[7] === i); return {t, i, n:B.length, law:B.filter(b => b[4] === 'l').length, now:B.filter(b => b[5] > a).length, was:B.filter(b => b[5] > b0 && b[5] <= a).length}; }).filter(r => r.t !== 'Not assigned').sort((x, y) => y.n - x.n);
  const moving = R.some(r => r.now) && b0 >= D.start, up = moving ? R.filter(r => r.now - r.was >= 3).sort((x, y) => (y.now - y.was) - (x.now - x.was)).slice(0, 3) : [];
  const none = D.bills.filter(b => D.topics[b[7]] === 'Not assigned').length, ready = D.k === 'cc' ? D.bills.filter(b => 'ch'.includes(b[4]) && backers(D, b).length >= PASS) : [];
  const S = tally(D.bills, 4), open = D.votes.filter(v => !v[3].length).length, max = R.length ? R[0].n : 1;
  LD.rows = [['topic','bills','became_law','filed_past_90_days','filed_90_days_before'], ...R.map(r => [r.t, r.n, r.law, r.now, r.was])];
  el.innerHTML = `<p class="lead">${fmt(D.bills.length)} bills so far. ${counted(S.get('l') || 0, 'bill')} became law${S.get('b') ? ` and ${fmt(S.get('b'))} ${D.k === 'cc' ? 'more passed and wait on the mayor' : 'more passed both houses'}` : ''}.${D.votes.length ? ` Nobody voted no on ${fmt(open)} of the ${fmt(D.votes.length)} bills that came to a full vote.` : ''}</p>
    ${up.length ? `<p class="lead"><b>Getting more attention:</b> ${up.map(r => `${esc(r.t)} (${fmt(r.now)} new bills in the past 90 days, ${fmt(r.was)} in the 90 before)`).join('; ')}.</p>` : ''}
    ${ready.length ? `<p class="lead"><b>${counted(ready.length, 'bill')}</b> ${ready.length === 1 ? 'has' : 'have'} ${PASS} or more sponsors and no vote yet. <button type="button" class="link" id="seeReady">See them</button></p>` : ''}
    <div class="tablewrap"><table class="list laws"><thead><tr><th>Topic</th><th>Bills</th><th>Became law</th>${moving ? '<th>New, past 90 days</th><th>90 days before</th>' : ''}</tr></thead><tbody>${R.map(r => `<tr><td><button type="button" class="link" data-tp="${r.i}">${esc(r.t)}</button><i class="mini" style="width:${r.n / max * 100}%"></i></td><td>${fmt(r.n)}</td><td>${fmt(r.law)}</td>${moving ? `<td>${fmt(r.now)}</td><td>${fmt(r.was)}</td>` : ''}</tr>`).join('')}</tbody></table></div><p class="caption">A bill’s topic is the committee it was sent to.${none ? ` ${counted(none, 'bill')} never had a topic committee, so ${none === 1 ? 'it isn’t' : 'they aren’t'} in this table.` : ''}</p>`;
  const sr = el.querySelector('#seeReady'); if (sr) sr.addEventListener('click', () => { Object.assign(LD, {view:'bills', topic:'', status:'ready'}); drawLaws(); });
  el.querySelectorAll('[data-tp]').forEach(b => b.addEventListener('click', () => { Object.assign(LD, {view:'bills', topic:b.dataset.tp}); drawLaws(); }));
}
function lawMembers(D, el) {
  const cc = D.k === 'cc', passed = D.k === 'ad' ? 'Passed the Assembly' : 'Passed the Senate';
  const H = cc ? ['Member','Bills they lead','Became law','Signed on to','Voted no','Absent or abstained'] : ['Member','Bills they lead',passed,'Became law'];
  const R = [...D.who.keys()].map(d => { const W = memberWork(D, d), S = tally(W.led, 4), g = s => S.get(s) || 0; return [REPS[D.k][String(d)].name, W.led.length, ...(cc ? [g('l'), W.signed.length, W.no.length, W.none.length] : [g('p') + g('b') + g('l') + g('v'), g('l')]), d]; });
  const c = LD.sort, last = R.length ? R[0].length - 1 : 0; R.sort((a, b) => (c ? a[c] - b[c] : a[0].localeCompare(b[0])) * LD.dir || a[last] - b[last]);
  LD.rows = [['member', ...H.slice(1).map(h => slug(h).replace(/-/g, '_')), 'district'], ...R];
  el.innerHTML = `<p class="caption">These count bills and votes. They don’t rate anyone. Members who joined midway have shorter records.</p><div class="tablewrap"><table class="list laws"><thead><tr>${H.map((h, i) => `<th aria-sort="${i === c ? (LD.dir < 0 ? 'descending' : 'ascending') : 'none'}"><button type="button" class="link" data-so="${i}">${h}${i === c ? (LD.dir < 0 ? ' ▾' : ' ▴') : ''}</button></th>`).join('')}</tr></thead><tbody>${R.map(r => `<tr><td><button type="button" class="link" data-mb="${r[last]}">${esc(r[0])}</button><div class="caption">District ${r[last]}</div></td>${r.slice(1, last).map(x => `<td>${fmt(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  el.querySelectorAll('[data-so]').forEach(b => b.addEventListener('click', () => { const i = +b.dataset.so; LD.dir = i === LD.sort ? -LD.dir : i ? -1 : 1; LD.sort = i; lawMembers(D, el); }));
  el.querySelectorAll('[data-mb]').forEach(b => b.addEventListener('click', () => goWork(D.k, +b.dataset.mb)));
}
function lawBills(D, el) {
  const lab = lawStatus(D.k), no = LD.view === 'no', opt = (v, t, on) => `<option value="${esc(v)}"${String(v) === String(on) ? ' selected' : ''}>${esc(t)}</option>`, used = new Set(D.bills.map(b => b[4]));
  el.innerHTML = `<div class="lawfilters"><input type="search" class="field" id="lawQ" placeholder="Word in the title, bill number or sponsor" aria-label="Find a bill" value="${esc(LD.q)}">
    <select class="field" id="lawT" aria-label="Topic">${opt('', 'Every topic', LD.topic)}${D.topics.map((t, i) => [t, i]).sort((a, b) => a[0].localeCompare(b[0])).map(([t, i]) => opt(i, t, LD.topic)).join('')}</select>
    <select class="field" id="lawS" aria-label="Status">${opt('', 'Any status', LD.status)}${LAW_ORDER.filter(s => used.has(s)).map(s => opt(s, lab[s], LD.status)).join('')}${D.k === 'cc' ? opt('ready', `${PASS} or more sponsors, no vote yet`, LD.status) : ''}</select>
    <select class="field" id="lawW" aria-label="Member">${opt('', 'Every member', LD.who)}${[...D.who.keys()].sort((a, b) => a - b).map(d => opt(d, `${REPS[D.k][String(d)].name}, ${d}`, LD.who)).join('')}</select></div><div id="lawHits"></div>${LD.topic === '' && !LD.who && !no ? '<button type="button" class="link" id="byTopic">See every topic and what’s growing</button>' : ''}`;
  const bt = $('#byTopic'); if (bt) bt.addEventListener('click', () => { Object.assign(LD, {view:'topics'}); drawLaws(); });
  const text = (X, b) => norm(`${b[1]} ${b[0]} ${b[2] >= 0 ? X.people[b[2]] : ''}`);
  let turn = 0;
  const pool = no ? memberWork(D, LD.who).no.map(v => D.bills[v[0]]) : D.bills;
  const run = () => {
    const words = norm(LD.q).split(/\s+/).filter(Boolean), me = new Set(D.who.get(+LD.who) || []);
    const R = pool.filter(b => (LD.topic === '' || b[7] === +LD.topic) && (!LD.status || (LD.status === 'ready' ? 'ch'.includes(b[4]) && backers(D, b).length >= PASS : b[4] === LD.status)) && (!LD.who || no || me.has(b[2])) && words.every(w => text(D, b).includes(w))).sort((a, b) => (LD.status === 'ready' ? backers(D, b).length - backers(D, a).length : 0) || b[5].localeCompare(a[5]) || b[0].localeCompare(a[0]));
    LD.rows = [['bill','title','lead_sponsor','other_sponsors','status','filed','last_action','topic','link'], ...R.map(b => [b[0], b[1], b[2] >= 0 ? D.people[b[2]] : '', D.k === 'cc' ? b[3].length : '', lab[b[4]], b[5], b[6], D.topics[b[7]], billUrl(D, b)])];
    $('#lawHits').innerHTML = `<p class="caption">${no ? `${esc(REPS.cc[LD.who].name)} voted no on ${counted(R.length, 'bill')}.` : R.length ? counted(R.length, 'bill') : `No ${HOUSE[D.k]} bills match.`}${R.length > 100 ? ' Showing the first 100.' : ''}</p><ul class="bills">${R.slice(0, 100).map(b => billRow(D, b, true)).join('')}</ul><p class="caption" id="lawElse"></p>`;
    // the same words in the other two houses, so a topic the Council doesn't handle still leads somewhere
    const t = ++turn; if (words.length && !no) Promise.all(LAWMAKERS.filter(k => k !== D.k).map(k => loadLaws(k).then(X => [k, X.bills.filter(b => words.every(w => text(X, b).includes(w))).length]).catch(() => null))).then(L => { const el = $('#lawElse'); if (t !== turn || !el) return; const hit = L.filter(x => x && x[1]); el.innerHTML = hit.length ? `The same words: ${hit.map(([k, c]) => `<button type="button" class="link" data-lx="${k}">${fmt(c)} in the ${HOUSE[k]}</button>`).join(', ')}` : ''; el.querySelectorAll('[data-lx]').forEach(b => b.addEventListener('click', () => { Object.assign(LD, {k:b.dataset.lx, topic:'', who:'', status:''}); drawLaws(); })); });
  };
  $('#lawQ').addEventListener('input', e => { LD.q = e.target.value; run(); });
  $('#lawT').addEventListener('change', e => { LD.topic = e.target.value; run(); }); $('#lawS').addEventListener('change', e => { LD.status = e.target.value; run(); });
  $('#lawW').addEventListener('change', e => { LD.who = e.target.value; if (no) { LD.view = 'bills'; drawLaws(); } else run(); });
  run();
}
async function lawBill(D, el) {
  const b = D.bills.find(x => x[0] === LD.topic); if (!b) { el.innerHTML = '<p class="caption">That bill isn’t in this term’s records.</p>'; return; }
  const [St, H] = await Promise.all([loadSteps().catch(() => null), loadHearings().catch(() => null)]); if (LD.view !== 'bill' || LD.topic !== b[0]) return;
  const on = backers(D, b), lead = D.now[b[2]], seats = Object.entries(REPS.cc).filter(([, r]) => !r.vacant).map(([d]) => +d), off = seats.filter(d => !on.includes(d)), open = 'ch'.includes(b[4]);
  const st = St && St.bills[b[0]] ? St.bills[b[0]].s : [], V = D.votes.filter(v => D.bills[v[0]] === b), next = H ? openMeetings(H).filter(m => m[6].some(x => x[0] === b[0])) : [];
  const mine = state.addr && EDM[state.addr.ed] ? EDM[state.addr.ed].cc : state.focus && state.focus.lvl === 'cc' ? state.focus.id : null, r = mine != null ? REPS.cc[String(mine)] : null;
  const who = d => REPS.cc[String(d)].name, need = PASS - on.length;
  const said = d => { const v = V[V.length - 1]; if (!v) return ''; const has = g => g.some(i => D.now[i] === d); return has(v[2]) ? 'yes' : has(v[3]) ? 'no' : has(v[4]) ? 'absent or abstained' : ''; };
  LD.rows = [['bill','member','district','signed_on','vote','email'], ...seats.map(d => [b[0], who(d), d, on.includes(d) ? 'yes' : 'no', said(d), REPS.cc[String(d)].email || ''])];
  el.innerHTML = `<button type="button" class="link" id="billBack">All bills</button>
    <h3 class="billname">${esc(b[1])}</h3><p class="caption"><b class="st st-${b[4]}">${esc(lawStatus('cc')[b[4]])}</b> · ${esc(b[0])} · ${esc(D.topics[b[7]])}${b[2] >= 0 ? ` · Led by ${esc(D.people[b[2]])}` : ''}</p>
    ${V.map(v => `<p class="lead"><b>${v[2].length} to ${v[3].length}</b> in the full Council on ${shortDay(v[1])}.${v[3].length ? ` No: ${v[3].map(i => esc(D.people[i])).join(', ')}.` : ''}${v[4].length ? ` ${counted(v[4].length, 'member')} absent or abstained.` : ''}</p>`).join('')}
    ${open ? `<div class="support" role="img" aria-label="${on.length} of 51 members have signed on. ${PASS} votes pass a bill."><i style="width:${on.length / 51 * 100}%"></i><em style="left:${PASS / 51 * 100}%"></em><em style="left:${OVERRIDE / 51 * 100}%"></em></div><div class="supkey"><span style="left:${PASS / 51 * 100}%">${PASS} to pass</span><span style="left:${OVERRIDE / 51 * 100}%">${OVERRIDE} beats a veto</span></div>
    <p class="lead"><b>${on.length} of 51</b> members have signed on${need > 0 ? `, ${need} short of the votes to pass` : ', enough to pass if they all vote yes'}. Members can vote yes without signing on.</p>` : ''}
    ${next.map(m => `<p class="note"><b>Next up:</b> ${esc(clockDay(m[0]))} at ${esc(m[1])}, ${esc(m[2])}, ${esc(plainAgenda(m[3]))}. <a href="https://council.nyc.gov/testify/" target="_blank" rel="noopener">How to speak</a></p>`).join('')}
    ${r && !r.vacant && open ? `<p class="lead">${esc(r.name)}, Council District ${mine}, ${on.includes(mine) ? 'has signed on.' : 'has not signed on.'}${r.email ? ` <a href="${mailBill(mine, b)}">Write to them</a>` : ''}</p>` : ''}
    <div class="billacts"><button type="button" class="btn sm" id="billCopy">Copy link to this bill</button><a class="btn sm" href="${esc(billUrl(D, b))}" target="_blank" rel="noopener">Read the bill</a></div>
    ${st.length ? `<h4>What has happened</h4><ol class="steps">${st.map(x => `<li><span>${shortDay(x[0])}</span>${esc(x[1])}</li>`).join('')}</ol>` : ''}
    <h4>Signed on (${on.length})</h4><div class="chips">${on.map(d => `<button type="button" class="chip" data-work="cc:${d}">${esc(who(d))}${d === lead ? ', lead' : ''}</button>`).join('')}</div>
    <details ${open ? '' : 'hidden'}><summary>Not signed on (${off.length})</summary><ul class="offlist">${off.map(d => `<li><button type="button" class="link" data-work="cc:${d}">${esc(who(d))}</button><span class="caption">District ${d}</span>${REPS.cc[String(d)].email ? `<a href="${mailBill(d, b)}">Write</a>` : ''}</li>`).join('')}</ul></details>`;
  $('#billBack').addEventListener('click', () => { Object.assign(LD, {view:'bills', topic:''}); drawLaws(); });
  $('#billCopy').addEventListener('click', async e => { const t = e.target; await copyLink(); t.textContent = 'Copied'; setTimeout(() => { t.textContent = 'Copy link to this bill'; }, 2000); });
}
async function lawHearings(D, el) {
  el.innerHTML = '<p class="caption">Loading</p>';
  const H = await loadHearings().catch(() => null); if (LD.view !== 'hearings') return;
  if (!H) { el.innerHTML = '<p class="caption">The calendar didn’t load. Try again in a minute.</p>'; return; }
  const L = openMeetings(H), days = [...new Set(L.map(m => m[0]))], short = f => { const b = D.bills.find(x => x[0] === f); return b ? `data-lawdlg="cc:bill:${esc(f)}"` : ''; };
  LD.rows = [['date','time','meeting','place','item','title','link'], ...L.flatMap(m => (m[6].length ? m[6] : [['', '']]).map(x => [m[0], m[1], m[2], m[3], x[0], x[1], m[4]]))];
  el.innerHTML = `<p class="lead">Anyone can speak at a committee hearing. Show up in person, or <a href="https://council.nyc.gov/testify/" target="_blank" rel="noopener">sign up to speak by Zoom</a>. You can also send written testimony until 72 hours after it ends. Land use hearings have their own sign-up.</p>${days.map(d => `<h4>${esc(clockDay(d))}</h4><ul class="bills">${L.filter(m => m[0] === d).map(m => `<li><a href="${esc(m[4])}" target="_blank" rel="noopener">${esc(m[2] === 'City Council' ? 'Full Council meeting' : m[2])}</a><div class="caption">${esc(m[1])} · ${esc(plainAgenda(m[3]))}${m[5] ? ` · ${esc(plainAgenda(m[5]))}` : ''}</div>${m[6].length ? `<ul class="agenda">${m[6].map(x => `<li>${short(x[0]) ? `<button type="button" class="link" ${short(x[0])}>${esc(x[1])}</button>` : esc(plainAgenda(x[1]))}</li>`).join('')}</ul>` : '<div class="caption">The agenda is on the official page when it’s ready</div>'}</li>`).join('')}</ul>`).join('') || '<p class="caption">Nothing on the calendar right now.</p>'}<p class="caption">From the Council’s calendar, updated ${nyDay(H.updated)}. Times and rooms can change, so check the official page before you go. Postponed meetings are left out.</p>`;
}
// who holds each seat, what they lead, and when they can last run
function lawPeople(el) {
  const k = LD.k, body = k === 'cd' ? 'Congress' : HOUSE[k], seats = Object.entries(REPS[k]).filter(([, r]) => !r.vacant).map(([d, r]) => ({d:+d, r, x:roleOf(k, d)})), out = seats.filter(s => s.x && s.x.limit === 2029), names = [...new Set(seats.flatMap(s => s.x ? s.x.com.map(c => c[0]) : []))].sort();
  const com = LD.topic.startsWith('c-') ? LD.topic.slice(2) : '', y = seats.length ? seats[0].r.next_election.slice(0, 4) : '';
  const rank = {Chair:0, 'Co-chair':1, 'Vice chair':2, 'Vice co-chair':3, 'Ranking member':4, Member:9}, at = s => (s.x && s.x.com.find(c => c[0] === com) || [])[1];
  let L = LD.topic === 'out' ? out : LD.topic === 'again' ? seats.filter(s => s.x && s.x.limit && s.x.limit > 2029) : LD.topic === 'lead' ? seats.filter(s => leads(s.x, s.r).length) : com ? seats.filter(at) : seats;
  L = [...L].sort((a, b) => com ? (rank[at(a)] ?? 8) - (rank[at(b)] ?? 8) || a.d - b.d : a.d - b.d);
  const opt = (v, t) => `<option value="${esc(v)}" ${v === LD.topic ? 'selected' : ''}>${esc(t)}</option>`, strip = t => t.replace(/<[^>]+>/g, '');
  LD.rows = [['district','member','party','leadership','committees','next_election','term_limited_in'], ...L.map(s => [s.d, s.r.name, s.r.party, leads(s.x, s.r).join('; '), s.x ? s.x.com.map(c => c[0] + (c[1] === 'Member' ? '' : ` (${c[1].toLowerCase()})`)).join('; ') : '', s.r.next_election || '', k === 'cc' ? s.x && s.x.limit || '' : 'no limit'])];
  const city = k === 'cc' && ROLES.city ? (REPS.city || []).filter(c => ROLES.city[`${c.office}|${c.area}`] === 2029).map(c => `${c.office === 'Borough President' ? `${c.area} Borough President` : c.office} ${c.name}`) : [];
  el.innerHTML = `<p class="lead">${k === 'cc' ? `All 51 seats are up in November ${y}. <b>${out.length} members are term limited</b> and can’t run for the Council then.` : `Every ${k === 'cd' ? 'House' : body.replace('State ', '')} seat is up in November ${y}. These offices have no term limit.`}</p>
    <select class="field pfil" id="pFil" aria-label="Who to show">${opt('', 'Everyone')}${k === 'cc' ? opt('out', 'Term limited in 2029') + opt('again', 'Can run again in 2029') : ''}${opt('lead', 'Leaders and committee chairs')}<optgroup label="On a committee">${names.map(n => opt('c-' + n, n)).join('')}</optgroup></select>
    <ul class="people">${L.map(s => { const t = termLine(k, s.d), l = leads(s.x, s.r), nt = s.r.next_term; return `<li><button type="button" class="link" data-goperson="${s.d}">${esc(s.r.name)}</button><span class="caption">District ${s.d}${s.r.party ? ` · ${esc(s.r.party)}` : ''}</span><span class="pl">${com ? `<b>${esc(at(s) === 'Member' ? 'Member' : at(s))}</b>` : l.map(esc).join('. ')}</span><span class="pt2">${nt && nt.new ? `Leaving. ${esc(nt.winner)} takes office ${longDate(nt.starts)}.` : k === 'cc' ? t : ''}</span></li>`; }).join('') || '<li class="caption">No one fits that.</li>'}</ul>
    ${city.length ? `<p class="caption">Also term limited in 2029: ${esc(listOf(city))}.</p>` : ''}
    <p class="caption">${k === 'cc' ? 'City officials can serve two full terms in a row, then must sit out at least one. Two back to back two year terms, like 2022 to 2025, count as one. ' : ''}${{cc:'Committees and terms come from the Council’s Legistar API.', ad:'Committees come from each member’s page on nyassembly.gov.', sd:'Committees come from the State Senate’s Open Legislation API.', cd:'Committees come from the congress-legislators project, built from the House Clerk’s lists.'}[k]}${ROLES.updated && ROLES.updated[k] ? ` Updated ${nyDay(ROLES.updated[k])}.` : ''} ${k === 'cd' ? '' : '<button type="button" class="link" id="pCount">Compare bill counts</button>'}</p>`;
  $('#lawsNote').textContent = counted(L.length, 'member');
  $('#pFil').addEventListener('change', e => { LD.topic = e.target.value; state.laws = [LD.k, LD.view, LD.topic].join(':').replace(/:+$/, ''); writeHash(); lawPeople(el); $('#pFil').focus(); });
  el.querySelectorAll('[data-goperson]').forEach(b => b.addEventListener('click', () => { $('#lawsDlg').close(); focusPlace(k, +b.dataset.goperson, {zoom:true}); }));
  const pc = $('#pCount'); if (pc) pc.addEventListener('click', () => { Object.assign(LD, {view:'members', topic:'', sort:1, dir:-1}); drawLaws(); });
}
async function goWork(k, d) { if ($('#lawsDlg').open) $('#lawsDlg').close(); await focusPlace(k, d, {zoom:true, keepAddr:true, keepHood:true}); state.tab = 'work'; await renderSheet(); if (NARROW()) $('#sheetTabs').scrollIntoView({block:'start'}); }
document.addEventListener('click', e => { const f = e.target.closest('[data-find]'); if (f) { if ($('#lawsDlg').open) $('#lawsDlg').close(); openFind(f.dataset.find, f.dataset.by || 'ed'); } });
document.addEventListener('click', e => { const w = e.target.closest('[data-work]'), l = e.target.closest('[data-lawdlg]'); if (w) { const [k, d] = w.dataset.work.split(':'); goWork(k, +d); } else if (l) openLaws(l.dataset.lawdlg); });
$('#lawsDlg').addEventListener('close', () => { state.laws = null; writeHash(); });
$('#lawsBtn').addEventListener('click', () => openLaws(state.focus && ['cc','ad','sd','cd'].includes(state.focus.lvl) ? `${state.focus.lvl}:people` : 'cc:people'));
$('#lawsDl').addEventListener('click', () => saveCsv(`nyc_${LD.k === 'cc' ? 'city_council' : LD.k === 'ad' ? 'state_assembly' : 'state_senate'}_${LD.view === 'no' ? 'no_votes' : LD.view}.csv`, LD.rows));

// ---------- downloads ----------
const COLS21 = ['total','active','inactive'].flatMap(s => [...PARTIES, 'total'].map(p => `${p}_${s}`));
const csvEsc = x => { const s = x == null ? '' : String(x); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const toCsv = rows => rows.map(r => r.map(csvEsc).join(',')).join('\r\n') + '\r\n';
const derived = v => [...PARTIES.map((p, i) => v[6] ? (v[i] / v[6] * 100).toFixed(2) : ''), v[6] ? ((v[0] - v[1]) / v[6] * 100).toFixed(2) : '', v[6] ? (v[20] / v[6] * 100).toFixed(2) : ''];
const DER_H = [...PARTIES.map(p => p + '_pct'), 'dem_minus_rep_pts', 'inactive_pct'];
const CEN_H = CI.flatMap(i => [i.col, i.col + '_moe', i.col + '_reliability']).concat(['share_of_residents_from_split_tracts', 'share_of_eligible_from_split_block_groups']);
const cenRow = ctx => CI.flatMap(i => { const r = ev(i, ctx); const nd = i.type === 'num' || i.type === 'usd' ? 0 : 1;
  return [r.x == null ? '' : r.x.toFixed(nd), r.moe == null ? '' : r.moe.toFixed(nd), r.rel]; }).concat([ctx && ctx.c ? ((ctx.split || 0) * 100).toFixed(1) : '', ctx && ctx.cvap ? ((ctx.cvap.split || 0) * 100).toFixed(1) : '']);
const HOME_H = ['homes','homes_1_2_units','homes_3_9_units','homes_10_49_units','homes_50plus_units','homes_nycha','residential_buildings','population_2020_census','housing_units_2020_census'];
const homeRow = a => a ? a.map(x => Math.round(x)) : HOME_H.map(() => '');
const COND_H = () => CONDS ? COND.flatMap(k => [k.k + '_count', k.k + '_per_1000']) : [];
const condRow = (lvl, id, counts, den) => CONDS ? COND.flatMap(k => {
  const n = counts ? counts[CF[k.k]] : condCount(k.k, lvl, id), d = den ? den[k.per === 'hu' ? DF.hu20 : DF.pop20] : condDen(k.k, lvl, id);
  return [n == null ? '' : n.toFixed(1), n != null && d >= (k.per === 'hu' ? 100 : 200) ? (n / d * 1000).toFixed(2) : ''];
}) : [];
const REP_H = lvl => lvl === 'ed' ? ['council_member','assembly_member','state_senator','member_of_congress'] : ['cc','ad','sd','cd'].includes(lvl) ? ['representative'] : [];
const repRow = (lvl, id) => (lvl === 'ed' ? ['cc','ad','sd','cd'] : ['cc','ad','sd','cd'].includes(lvl) ? [lvl] : []).map(k => { const d = lvl === 'ed' ? EDM[id] && EDM[id][k] : id; const r = REPS[k] && REPS[k][String(d)]; return r ? (r.vacant ? 'Vacant' : r.name) : ''; });
const FUND_H = lvl => lvl === 'cc' && FUND ? ['discretionary_fy2027_total','discretionary_fy2027_grants'] : [];
const fundRow = (lvl, id) => lvl === 'cc' && FUND ? (FUND.cc[String(id)] ? [FUND.cc[String(id)].total, FUND.cc[String(id)].n] : [0, 0]) : [];
const pollRow = id => { const p = POLLS && POLLS.ed[String(id)]; return p ? [p[0] != null ? POLLS.sites[p[0]][0] : '', p[0] != null ? `${POLLS.sites[p[0]][1]}, ${POLLS.sites[p[0]][2]}` : '', p[1] != null ? POLLS.sites[p[1]][0] : '', p[1] != null ? `${POLLS.sites[p[1]][1]}, ${POLLS.sites[p[1]][2]}` : ''] : ['', '', '', '']; };
const UNIT_H = lvl => ['district_type','district','name','election_districts',...COLS21,...DER_H,'nyc_share_of_residents_pct',...REP_H(lvl),...CEN_H,...HOME_H,...COND_H(),...FUND_H(lvl)];
const unitRow = (lvl, id) => { const u = AGG[lvl].get(id), p = partial(lvl, id);
  return [LEVELS[lvl].name, id, lvl === 'tract' ? unitLong(lvl, id) + (TINFO[id] && TINFO[id][0] ? ' (' + TINFO[id][0] + ')' : '') : unitName(lvl, id), lvl === 'tract' ? '' : u.eds.length,
    ...u.v.map(x => lvl === 'tract' ? x.toFixed(1) : x), ...derived(u.v), p ? p.nyc_share : (lvl === 'sd' || lvl === 'cd' ? 100 : ''), ...repRow(lvl, id), ...cenRow(unitCtx(lvl, id)),
    ...homeRow(doorsOf(lvl, id)), ...(lvl === 'tract' ? COND_H().map(() => '') : condRow(lvl, id)), ...fundRow(lvl, id)]; };
let dl = null;
async function saveCsv(name, rows) {
  const text = '﻿' + toCsv(rows);
  if (IN_PREVIEW) {
    try { dl = dl || await window.claude.use('downloads'); } catch (e) { dl = null; }
    if (dl) { try { await dl.save({filename:name, data:text}); toast(`Saved ${name}`); } catch (e) { if (e && e.code !== 'declined') toast('Download isn’t available here.'); } return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], {type:'text/csv;charset=utf-8'})); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast(`Downloaded ${name}`);
}
const STAMP = 'nov2026_acs2024';
const ZIP_H = ['zip_area','zip_codes','residents_est','city_2025_total','city_2025_contributions','city_2025_donors','city_2025_small_gifts','federal_2025_26_total','federal_contributions','federal_donors','federal_to_democrats','federal_to_republicans'];
const zipRow = id => { const a = DON.areas[id] || {}, c = a.cfb || {}, f = a.fec || {}; return [id, DON.labels[id], DON.pop[id], c.total || 0, c.n || 0, c.donors || 0, c.small || 0, f.total || 0, f.n || 0, f.donors || 0, (f.by_party || {}).Democratic || 0, (f.by_party || {}).Republican || 0]; };
async function prepExport(lvl) { await Promise.all([loadCensus(), loadDoors(), loadPolls(), loadConds().catch(() => null), lvl === 'cc' ? loadFund().catch(() => null) : null, lvl === 'zip' ? loadDon() : null]); }
async function exportUnits(lvl, ids, base, withTotals) {
  await prepExport(lvl);
  if (lvl === 'zip') return saveCsv(`${base}.csv`, [ZIP_H, ...ids.map(zipRow)]);
  const rows = [UNIT_H(lvl), ...ids.map(id => unitRow(lvl, id))];
  if (withTotals && ids.length > 1) {
    const {v, n, ctx} = combined(lvl, ids);
    const dsum = DOORS.fields.map((_, i) => ids.reduce((s, id) => s + ((doorsOf(lvl, id) || [])[i] || 0), 0));
    const csum = CONDS && lvl !== 'tract' ? CONDS.fields.map((_, i) => ids.reduce((s, id) => s + ((CAGG[lvl].get(id) || [])[i] || 0), 0)) : null;
    rows.push(['All picked together', ids.join(' + '), '', lvl === 'tract' ? '' : n, ...v.map(x => Math.round(x)), ...derived(v), '', ...REP_H(lvl).map(() => ''), ...cenRow(ctx), ...homeRow(dsum), ...(csum ? condRow(lvl, null, csum, dsum) : COND_H().map(() => '')), ...FUND_H(lvl).map(() => '')]);
  }
  if (withTotals) rows.push(['All of NYC', 'NYC', '', ED_WITH_VOTERS, ...CITY, ...derived(CITY), '', ...REP_H(lvl).map(() => ''), ...cenRow(cityCtx()), ...homeRow(DCITY), ...(CONDS ? condRow(lvl, null, CAGG.city, DCITY) : []), ...FUND_H(lvl).map(() => '')]);
  saveCsv(`${base}_${STAMP}.csv`, rows);
}
$('#exCmp').addEventListener('click', () => exportUnits(state.level, cmpIds, `nyc_${LEVELS[state.level].file}_picked`, true));
$('#exAll').addEventListener('click', () => exportUnits(state.level, state.level === 'ed' ? sortIds('ed').filter(id => AGG.ed.get(id).eds.length || CityCore.unit(model, 'ed', id)) : sortIds(state.level), `nyc_all_${LEVELS[state.level].file}s`));
$('#exEds').addEventListener('click', async () => {
  const lvl = state.level, ids = cmpIds; if (!ids.length) return;
  await prepExport(lvl);
  if (lvl === 'tract') {
    const rows = [['tract_geoid','tract','election_district','share_of_tract_residents_2020','share_of_ed_residents_2020','council_district','assembly_district','senate_district','congressional_district']];
    for (const t of ids) for (const [ed, wp, we] of TPIECES.get(t) || []) { const m = EDM[ed] || {}; rows.push([t, tractCode(t), ed, wp, we, m.cc, m.ad, m.sd, m.cd]); }
    return saveCsv(`nyc_tract_election_district_pieces_${STAMP}.csv`, rows);
  }
  const rows = [[`picked_${LEVELS[lvl].file}`, 'election_district', 'borough', 'council_district', 'assembly_district', 'senate_district', 'congressional_district', ...COLS21, ...DER_H, ...REP_H('ed'), ...(POLLS_ON ? ['election_day_poll_site', 'election_day_address', 'early_voting_site', 'early_voting_address'] : []), ...CEN_H, ...HOME_H, ...COND_H()]];
  for (const id of ids) for (const ed of AGG[lvl].get(id).eds) { const m = EDM[ed], v = EDV[ed]; rows.push([id, ed, m.boro, m.cc, m.ad, m.sd, m.cd, ...v, ...derived(v), ...repRow('ed', ed), ...(POLLS_ON ? pollRow(ed) : []), ...cenRow(unitCtx('ed', ed)), ...homeRow(doorsOf('ed', ed)), ...condRow('ed', ed)]); }
  saveCsv(`nyc_election_districts_in_picked_${LEVELS[lvl].file}_${STAMP}.csv`, rows);
});
function downloadResults() {
  const c = curC(), E = curE(); if (!c) return;
  const lvl = ['tract','zip'].includes(state.level) ? 'ed' : state.level;
  if (!resAvailable(c, lvl)) { toast(unavailText()); return; }
  const names = candOptions(c);
  const ids = lvl === 'ed' ? [...new Set(Object.keys(E.eds).map(Number))].sort((a, b) => a - b) : sortIds(lvl);
  const rows = [[lvl === 'ed' ? 'election_district' : LEVELS[lvl].name.toLowerCase().replace(/ /g, '_'), 'ballots', ...names.flatMap(n => [n, n + ' %']), 'turnout_pct', 'note']];
  for (const id of ids) {
    const r = unitRes(lvl, id); if (!r) continue;
    const t = turnoutOf(c, lvl, id, r);
    rows.push([id, r.b, ...names.flatMap(n => { const it = r.items.find(i => i.name === n); const v = it ? it.votes : 0; return [Math.round(v), r.tot ? (v / r.tot * 100).toFixed(2) : '']; }), t != null ? t.toFixed(2) : '', r.host ? `reported with ED ${r.host}` : r.partialCover ? 'only part of this district voted in this race' : '']);
  }
  saveCsv(`nyc_results_${state.res.e}_${slug(c.title)}${useFinal(c) ? '_final_round' : ''}_by_${lvl === 'ed' ? 'election_district_' + E.vintage : LEVELS[lvl].file}.csv`, rows);
}

// ---------- search: one box for places, people, topics and races ----------
const q = $('#q'), qList = $('#qList');
let qItems = [], qActive = -1, qAbort = null, qTimer = null;
const LEVEL_WORDS = [
  [/^(?:city\s*)?council(?:\s*district)?\s*#?\s*(\d{1,2})$|^cc\s*#?\s*(\d{1,2})$/i, 'cc'],
  [/^(?:state\s*)?assembly(?:\s*district)?\s*#?\s*(\d{1,2})$|^ad\s*#?\s*(\d{1,2})$/i, 'ad'],
  [/^(?:state\s*)?senate(?:\s*district)?\s*#?\s*(\d{1,2})$|^sd\s*#?\s*(\d{1,2})$/i, 'sd'],
  [/^congress(?:ional)?(?:\s*district)?\s*#?\s*(\d{1,2})$|^cd\s*#?\s*(\d{1,2})$|^ny\s*-?\s*(\d{1,2})$/i, 'cd'],
  [/^(?:ed|election\s*district)?\s*#?\s*([2-8]\d{4})$/i, 'ed']
];
const SYN = {doors:'homes', door:'homes', canvass:'homes', crime:'crime felonies', rats:'rodents', eviction:'evictions', donors:'given', donations:'given', citizens:'eligible', immigrants:'born outside', latino:'hispanic', rent:'rent renters', seniors:'65', young:'18 to 29', unregistered:'active voters per 100 eligible', registration:'active voters per 100 eligible', funding:'discretionary', bengali:'bengali bangladeshi'};
const norm = s => String(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
function placeMatches(t) {
  const out = [];
  for (const [re, lvl] of LEVEL_WORDS) {
    const m = t.match(re); if (!m) continue;
    const id = +(m[1] || m[2] || m[3]);
    if (AGG[lvl].has(id)) out.push({g:'Places', label:unitLong(lvl, id), sub:`${fmt(AGG[lvl].get(id).v[6])} voters`, tag:LEVELS[lvl].short, run:() => focusPlace(lvl, id, {zoom:true})});
  }
  const bm = t.toLowerCase().match(/^(?:(manhattan|bronx|brooklyn|queens|staten island)\s+)?(?:community\s*(?:board|district)|cb)\s*#?\s*(\d{1,2})?(?:[\s,]+(manhattan|bronx|brooklyn|queens|staten island))?$/);
  if (bm) { const bo = bm[1] || bm[3]; for (const [n, name] of Object.entries(CB_BORO)) { if (bo && name.toLowerCase() !== bo) continue; const max = {1:12, 2:12, 3:18, 4:14, 5:3}[n], ks = bm[2] ? [+bm[2]] : bo ? [1, 2, 3, 4, 5, 6] : []; for (const k of ks) if (k >= 1 && k <= max) { const id = +n * 100 + k; out.push({g:'Places', label:`${name} Community Board ${k}`, sub:'Community district', tag:'Board', run:() => focusPlace('cb', id, {zoom:true})}); } } }
  const zm = t.match(/^(?:zip\s*)?(1[01]\d{3})$/i);
  if (zm) out.push({g:'Places', label:`ZIP code ${zm[1]}`, sub:'Political donations by donor ZIP code', tag:'ZIP', run:async () => { await loadDon(); const a = zipArea(zm[1]); if (a) focusPlace('zip', a, {zoom:true}); else toast('That ZIP code isn’t in the city’s ZIP areas.'); }});
  if (/^36\d{9}$/.test(t)) out.push({g:'Places', label:`Census tract ${t}`, sub:'', tag:'Tract', run:async () => { await loadTracts(); if (AGG.tract.has(t)) focusPlace('tract', t, {zoom:true}); }});
  if (/^\d{1,2}$/.test(t)) for (const lvl of ['cc','ad','sd','cd']) { const id = +t; if (AGG[lvl].has(id)) out.push({g:'Places', label:unitLong(lvl, id), sub:`${fmt(AGG[lvl].get(id).v[6])} voters`, tag:LEVELS[lvl].short, run:() => focusPlace(lvl, id, {zoom:true})}); }
  if (t.length >= 3) for (const b of AGG.boro.keys()) if (b.toLowerCase().startsWith(t.toLowerCase())) out.push({g:'Places', label:b, sub:`${fmt(AGG.boro.get(b).v[6])} voters`, tag:'Borough', run:() => focusPlace('boro', b, {zoom:true})});
  if (t.length >= 3 && !/^\d/.test(t)) for (const k of ['cc','ad','sd','cd']) for (const [d, r] of Object.entries(REPS[k])) if (!r.vacant && norm(r.name).includes(norm(t))) out.push({g:'People', label:r.name, sub:`${ROLE[k]}, ${LEVELS[k].short} ${d}`, tag:'Rep', run:() => focusPlace(k, +d, {zoom:true})});
  return out.slice(0, 7);
}
function topicMatches(t) {
  if (t.length < 3 || /^\d/.test(t)) return [];
  const terms = norm(t).split(/\s+/).flatMap(w => [w, ...(SYN[w] ? SYN[w].split(' ') : [])]);
  const score = s => { const w = norm(s); return terms.reduce((n, x) => n + (w.includes(x) ? (w.startsWith(x) ? 3 : 2) : 0), 0); };
  const hits = [];
  for (const m of METRICS) hits.push([{g:'Map layers', label:m.label, sub:'Voters', run:() => setMetric(m.k)}, score(m.label)]);
  for (const i of CI) hits.push([{g:'Map layers', label:i.label, sub:'People', run:() => setMetric('c:' + i.k)}, score(i.label + ' ' + (i.desc || ''))]);
  for (const f of FIELD) hits.push([{g:'Map layers', label:f.label, sub:'Homes', run:() => setMetric('f:' + f.k)}, score(f.label + ' ' + f.desc)]);
  for (const c of COND) hits.push([{g:'Map layers', label:c.label, sub:'Neighborhood', run:() => setMetric('k:' + c.k)}, score(c.label + ' ' + c.g + ' ' + (c.desc || ''))]);
  for (const mm of MONEY) hits.push([{g:'Map layers', label:mm.label, sub:'Money', run:() => setMetric('m:' + mm.k)}, score(mm.label + ' ' + mm.desc)]);
  const races = [];
  for (const [eid, cid, title, cands, ballots] of ELIX.contests) {
    const cand = cands.find(n => terms.some(x => x.length >= 3 && norm(n).includes(x)));
    if (cand) races.push([{g:'Races', label:`${cand}`, sub:`${title} · ${ELSHORT[eid]}`, run:() => pickRace(eid, cid, 'share', cand)}, 4 + Math.log10(ballots + 1)]);
    else { const s = score(title); if (s > 1) races.push([{g:'Races', label:title, sub:ELSHORT[eid], run:() => pickRace(eid, cid, 'lead')}, s + Math.log10(ballots + 1) / 3]); }
  }
  const bills = [{g:'Bills', label:`Bills about “${t}”`, sub:'City Council, State Assembly and State Senate', run:() => { openLaws('cc:bills').then(() => { LD.q = t; drawLaws(); }); }}];
  return [...hits.filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1]).slice(0, 4), ...races.sort((a, b) => b[1] - a[1]).slice(0, 4)].map(([it]) => it).concat(HOODX || hoodsFailed ? bills : []);
}
// plain questions: spot what is being asked for and where, then hand over a ranked list. Word rules, no AI, nothing leaves the browser
const ASK = [
  [/(low|lowest|fewest|least|worst|poor)\b.*(turnout|vot(e|ed|ing|er turnout)\b)|(didn.?t|did not|don.?t|not) vote|non.?voters?/, 'h:3:t','le'], [/(high|highest|best|most)\b.*(turnout|voted\b)/, 'h:3:t','ge'], [/turnout/, 'h:3:t','le'],
  [/unregistered|not registered|register(ed)? to vote|registration/, 'c:reg','le'], [/no party|independents?|unaffiliated|swing voters?/, 'blank','ge'], [/democrats?\b/, 'dem','ge'], [/republicans?\b|gop\b/, 'rep','ge'],
  [/\bheat|hot water|boiler/, 'k:311_heat','ge'], [/evict/, 'k:evict_evict','ge'], [/\brats?\b|rodent|mice\b|mouse/, 'k:311_rodent','ge'], [/noise|loud/, 'k:311_noise','ge'], [/trash|garbage|dumping|litter|dirty/, 'k:311_trash','ge'], [/illegal(ly)? park|parking|blocked drive/, 'k:311_parking','ge'], [/homeless|encampment/, 'k:311_homeless','ge'], [/pothole|sidewalk|street ?lights?/, 'k:311_street','ge'],
  [/violations?|bad landlord|unsafe building|hazard/, 'k:hpd_c','ge'], [/repairs?\b|\bmold|leaks?\b/, 'k:311_housing','ge'], [/violent|violence|robber|assault|shooting/, 'k:nypd_violent','ge'], [/burglar|theft|stolen|larceny/, 'k:nypd_property','ge'],
  [/seniors?\b|elderly|older|retire/, 'c:age65p','ge'], [/renters?\b|tenants?\b/, 'c:renter','ge'], [/low.?income|poorest|poverty|lowest income/, 'c:med_inc','le'], [/wealth|rich(est)?\b|high.?income|highest income/, 'c:med_inc','ge'], [/immigrants?|foreign.?born|born outside/, 'c:fborn','ge'], [/nycha|public housing/, 'f:pnycha','ge'], [/big buildings?|high.?rise|towers?\b/, 'f:p50','ge']
];
function askPlace(t) {   // "in council 28", "in the bronx", "in astoria"
  const m = t.match(/\b(council|cc|assembly|ad|senate|sd)(?:\s*district)?\s*#?\s*(\d{1,2})\b/); if (m) { const l = {council:'cc', cc:'cc', assembly:'ad', ad:'ad', senate:'sd', sd:'sd'}[m[1]]; if (AGG[l].has(+m[2])) return `${l}:${+m[2]}`; }
  const b = [...AGG.boro.keys()].find(k => t.includes(k.toLowerCase())); if (b) return 'boro:' + b;
  const h = t.match(/\b(?:in|near|around)\s+(.{3,})$/), hit = h && HOODX ? hoodMatches(h[1].replace(/^the\s+/, ''))[0] : null; if (hit) { const k = HOODX.keys.find(x => x.n === hit.label); return k ? { hood:k.n, spec:`cc:${HOODX.areas[k.a].cc[0][0]}` } : ''; }
  return '';
}
function askMatches(text) {
  const t = norm(text), out = []; if (t.length < 3 || /^\d+$/.test(t)) return out;
  if (/term.?limit|run again|re.?elect|up for|next election|who.*running/.test(t)) out.push({g:'Answers', label:'Who can run again, and who is term limited', sub:'City Council, Assembly, Senate and Congress', run:() => openLaws('cc:people')});
  if (/hearing|testif|testimony|public meeting/.test(t)) out.push({g:'Answers', label:'Council hearings coming up', sub:'Dates, agendas and how to speak', run:() => openLaws('cc:hearings')});
  if (ROLES && ROLES.cc && /committee|chair/.test(t)) { const w = t.replace(/who|is|the|on|of|for|committees?|chair(s|ed|person)?|council|assembly|senate|members?/g, ' ').split(/\s+/).filter(x => x.length > 2); if (w.length) for (const k of ['cc','ad','sd','cd']) { const names = [...new Set(Object.values(ROLES[k] || {}).flatMap(x => x.com.map(c => c[0])))].filter(n => w.every(x => norm(n).includes(x))).sort((a, b) => norm(b).startsWith(w[0]) - norm(a).startsWith(w[0])); for (const n of names.slice(0, 2)) out.push({g:'Answers', label:`${n} committee`, sub:`${k === 'cd' ? 'Congress' : HOUSE[k]}: chair and members`, run:() => openLaws(`${k}:people:c-${n}`)}); } else out.push({g:'Answers', label:'Leaders and committee chairs', sub:'City Council', run:() => openLaws('cc:people:lead')}); }
  let rest = t; const goals = []; for (const [re, m, op] of ASK) { if (goals.length < 2 && re.test(rest) && !goals.some(g => g[0] === m)) { goals.push([m, op]); rest = rest.replace(re, ' '); } }
  if (goals.length) {
    const w = askPlace(t), spec = typeof w === 'string' ? w : w.spec, small = spec && !spec.startsWith('boro'), votes = goals.some(([m]) => m.startsWith('h:')), lvl = small ? 'ed' : votes || goals.some(([m]) => ['blank','dem','rep','c:reg'].includes(m)) ? 'cc' : 'cb', n = small ? 25 : spec ? 5 : 10;
    const where = !w ? '' : typeof w === 'object' ? ` around ${w.hood}` : ` in ${spec === 'boro:Bronx' ? 'the ' : ''}${unitLong(...(([l, ...r]) => [l, isId(l, r.join(':'))])(spec.split(':')))}`;
    out.push({g:'Answers', label:upper(goals.map(g => goalText(...g)).join(' and ')) + where, sub:`Top ${n} ${LEVELS[lvl].plural}, on the map${typeof w === 'object' ? `, in Council District ${spec.slice(3)}` : ''}`, run:() => openFind({within:spec, top:n, rules:goals.map(([m, op]) => [m, op, null])}, lvl)});
  }
  return out.slice(0, 5);
}
function renderSuggest(items, note) {
  qItems = items; qActive = items.length ? 0 : -1;
  if (!q.value.trim()) { qList.hidden = true; q.setAttribute('aria-expanded', 'false'); return; }
  let g = '', html = '';
  items.forEach((it, i) => { if (it.g !== g) { g = it.g; html += `<li class="grp" role="presentation">${esc(g)}</li>`; } html += `<li class="opt" role="option" id="qo${i}" aria-selected="${i === qActive}" data-i="${i}"><span><span class="lab">${esc(it.label)}</span>${it.sub ? `<span class="sub">${esc(it.sub)}</span>` : ''}</span>${it.tag ? `<span class="tag">${esc(it.tag)}</span>` : ''}</li>`; });
  if (note) html += `<li class="none">${note}</li>`;
  else if (!items.length) html += '<li class="none">No match. Try a street address, a neighborhood, a name, “Council 28”, or a question like “most evictions in the Bronx”.</li>';
  qList.innerHTML = html; qList.hidden = false; q.setAttribute('aria-expanded', 'true');
  $$('#qList [data-i]').forEach(li => li.addEventListener('mousedown', e => { e.preventDefault(); pick(+li.dataset.i); }));
}
function pick(i) { const it = qItems[i]; if (!it) return; qList.hidden = true; q.setAttribute('aria-expanded', 'false'); q.blur(); if (it.g !== 'Addresses') q.value = ''; it.run(); }
q.addEventListener('input', () => {
  const text = q.value.trim(); clearTimeout(qTimer); if (qAbort) qAbort.abort();
  if (!HOODX && text) loadHoods().then(() => { if (q.value.trim() === text && document.activeElement === q) q.dispatchEvent(new Event('input')); }).catch(() => { hoodsFailed = true; });
  const pm = placeMatches(text), asked = askMatches(text), local = [...pm.filter(p => p.g === 'Places'), ...asked, ...hoodMatches(text), ...pm.filter(p => p.g !== 'Places'), ...(asked.length ? text.split(/\s+/).length > 2 ? [] : topicMatches(text).slice(0, 3) : topicMatches(text))];
  const looksAddress = text.length >= 4 && /\d/.test(text) && /[a-z]/i.test(text) && !LEVEL_WORDS.some(([re]) => re.test(text));
  if (!looksAddress) { renderSuggest(local); return; }
  renderSuggest(local, 'Looking up addresses');
  qTimer = setTimeout(async () => {
    qAbort = new AbortController();
    try {
      const r = await fetch('https://geosearch.planninglabs.nyc/v2/autocomplete?text=' + encodeURIComponent(noUnit(text)), {signal:qAbort.signal});
      const d = await r.json();
      const addrs = (d.features || []).sort((x, y) => /B'WAY/.test(x.properties.name) - /B'WAY/.test(y.properties.name)).filter((f, i, all) => all.findIndex(o => String(o.geometry.coordinates) === String(f.geometry.coordinates)) === i).slice(0, 5).map(f => ({g:'Addresses', label:tidyAddr(f.properties.name), sub:[f.properties.neighbourhood || f.properties.locality, f.properties.borough, f.properties.postalcode].filter(Boolean).join(', '),
        run:() => gotoAddress(tidyAddr(f.properties.label || f.properties.name), f.geometry.coordinates[1], f.geometry.coordinates[0], f.properties.postalcode)}));
      if (q.value.trim() === text) renderSuggest([...addrs, ...local], addrs.length || local.length ? '' : 'The city’s address list doesn’t have that one. Check the house number and street name.');
    } catch (e) { if (e.name !== 'AbortError' && q.value.trim() === text) renderSuggest(local, IN_PREVIEW ? 'Address search works on the published site. Districts, ZIP codes, names and topics work here.' : 'Address search isn’t responding. Try again in a moment.'); }
  }, 220);
});
q.addEventListener('keydown', e => {
  if (qList.hidden) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault(); if (!qItems.length) return;
    qActive = (qActive + (e.key === 'ArrowDown' ? 1 : -1) + qItems.length) % qItems.length;
    $$('#qList [data-i]').forEach(li => li.setAttribute('aria-selected', +li.dataset.i === qActive));
    q.setAttribute('aria-activedescendant', 'qo' + qActive);
  } else if (e.key === 'Enter') { e.preventDefault(); if (qActive >= 0) pick(qActive); }
  else if (e.key === 'Escape') qList.hidden = true;
});
q.addEventListener('blur', () => setTimeout(() => { if (document.activeElement === q) return; qList.hidden = true; q.setAttribute('aria-expanded', 'false'); }, 150));
q.addEventListener('focus', () => { loadHoods().catch(() => {}); loadRoles(); if (q.value.trim() && !state.addr) q.dispatchEvent(new Event('input')); });

// ---------- dialogs, share, theme ----------
$$('dialog [data-close]').forEach(b => b.addEventListener('click', () => b.closest('dialog').close()));
$$('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));
$('#aboutBtn').addEventListener('click', async () => {
  $('#reachList').innerHTML = ['sd','cd'].flatMap(k => Object.entries(reach[k]).filter(([, r]) => r.nyc_share < 100).map(([id, r]) => `<li><b>${unitLong(k, id)}:</b> ${r.nyc_share}% of residents live in NYC. The rest are in ${esc(r.outside)}.</li>`)).join('');
  if (IN_PREVIEW) $('#dlEverything').textContent = 'The published site offers the full CSV bundle and SQLite database. Here, use the Download buttons in a place’s profile, the comparison table, or the race card.';
  $('#aboutDlg').showModal();
  try { await loadConds(); $('#condWindows').textContent = 'Latest windows: ' + Object.values(CONDS.sources).map(s => `${s.label}, ${monYr(s.start)} to ${monYr(s.end)}`).join('; ') + `. Last updated ${CONDS.updated.slice(0, 10)}.`; } catch (e) {}
});
let toastTimer;
function toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 2800); }
async function copyLink() {
  writeHash();
  try { await navigator.clipboard.writeText(location.href); toast('Link copied. It opens this exact view.'); }
  catch (e) { toast('Copy the address bar to share this view.'); }
}
const onTheme = () => { readTheme(); setTiles(); refreshMap(); };
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', onTheme);
new MutationObserver(onTheme).observe(document.documentElement, {attributes:true, attributeFilter:['data-theme']});
document.addEventListener('click', async e => {
  const a = e.target.closest('a[download]'); if (!a || !IN_PREVIEW) return;
  e.preventDefault(); toast('The full dataset downloads from the published site.');
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && state.focus && !document.querySelector('dialog[open]') && document.activeElement !== q) clearFocus(); });

// ---------- start ----------
try {
  await needLevel(state.level);
  await needMetric(state.metric);
  if (!levelsFor(state.metric).includes(state.level)) { state.level = levelsFor(state.metric)[0]; await needLevel(state.level); }
} catch (e) { state.metric = 'dem'; state.level = 'cc'; }
if (state.focus) await needLevel(state.focus.lvl).catch(() => { state.focus = null; });
if (state.focus && state.focus.lvl !== state.level) state.focus = null;
state.cmp[state.level] = state.cmp[state.level].filter(id => AGG[state.level].has(id));
$('#loading').remove(); document.body.classList.remove('booting');
if (NARROW()) $('#q').placeholder = 'Address, name or question';
renderLineToggles();
for (const k of state.lines) setLine(k, true);
for (const k of state.polls) setPolls(k, true);
if (state.hood) await gotoHood(state.hood.key, true).catch(() => { state.hood = null; });
refreshMap(); renderTray(); renderSheet();
if (state.focus) { const l = layerById.get(state.focus.id); if (l) fitTo(l.getBounds(), 14); }
else if (state.cmp[state.level].length) { const ls = state.cmp[state.level].map(id => layerById.get(id)).filter(Boolean); if (ls.length) fitTo(L.featureGroup(ls).getBounds(), 14); }
// Back, Forward, or a pasted link: show what the address says
addEventListener('popstate', async () => {
  if (!/(^#|&)view=/.test(location.hash)) return;
  restoring = true;
  try {
    const had = state.focus;
    closeFind(); Object.assign(state, {level:'cc', metric:'dem', status:0, cmode:'rate', focus:null, addr:null});
    Object.assign(state.res, {c:null, v:'lead', a:null, b:null, round:'1'});
    for (const k of state.lines) setLine(k, false);
    state.lines = new Set(DEFAULT_LINES); state.cmp[new URLSearchParams(location.hash.slice(1)).get('view')] = [];
    readHash();
    await needLevel(state.level); await needMetric(state.metric);
    if (state.focus && state.focus.lvl !== state.level) state.focus = null;
    if (state.find) { await findNeeds(); runFind(); showEdge(); }
    renderLineToggles(); for (const k of state.lines) setLine(k, true);
    refreshMap(); renderTray(); await renderSheet(); restyle(); renderLabels();
    const l = state.focus && layerById.get(state.focus.id);
    if (l) fitTo(l.getBounds(), 15, true); else if (had) fitTo(NYC, 12, true);
  } catch (e) { toast('That view didn’t load. Try again.'); }
  finally { restoring = false; }
});
// warm the rest in the background so profiles open instantly
const idle = window.requestIdleCallback || (f => setTimeout(f, 400));
const net = navigator.connection || {};
if (!net.saveData && !/2g|3g/.test(net.effectiveType || '')) idle(async () => {
  for (const get of [loadCensus, loadDoors, loadEds, ...(POLLS_ON ? [loadPolls] : [])]) { try { await get(); } catch (e) { return; } }   // one at a time, so a tap never waits behind these
});
if (state.laws) openLaws(state.laws);
if (state.find) { const f = state.focus, F = state.find; await openFind(F, state.level); if (f && state.find) focusPlace(f.lvl, f.id, {zoom:true}); }
})();
