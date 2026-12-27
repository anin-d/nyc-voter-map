// How each district voted at the top of the ballot, election by election -> site/data/history.json
// Added up from the certified results files already on the site. Turnout uses the same voter rolls the map uses.
const fs = require('fs'), path = require('path'), D = p => path.join(__dirname, '../site/data', p), J = p => JSON.parse(fs.readFileSync(D(p)));
const topo = J('districts.topo.json').members, feb = J('roll_2026-02-20.json').ed;
const RACES = [['2024-general', 'president-vice-president-nyc', 'President', 'Nov 2024'], ['2025-primary', 'democratic-mayor-citywide', 'Democratic primary for mayor, first choices', 'June 2025'], ['2025-general', 'mayor-nyc', 'Mayor', 'Nov 2025'], ['2026-general', 'governor-lieutenant-governor-nyc', 'Governor', 'Nov 2026']];
const L = {cc: 0, ad: 1, sd: 2, cd: 3, boro: 4}, out = {races: [], rows: Object.fromEntries(Object.keys(L).map(k => [k, {}]))};
RACES.forEach(([e, c, office, when], ri) => {
  const E = J(`results/${e}.json`), C = E.contests.find(x => x.id === c), li = new Map(C.lines.map((l, i) => [l, i + 1]));
  const cands = C.candidates.map(x => ({n: x.name, i: x.lines.map(l => li.get(l)), p: (x.lines[0].match(/\(([^)]+)\)$/) || [])[1] || '', v: x.votes})).sort((a, b) => b.v - a.v).slice(0, 3);
  out.races.push({e, c, office, when, cands: cands.map(x => [x.n, x.p])});
  const add = (lvl, key, f) => { if (key == null) return; const o = out.rows[lvl][key] = out.rows[lvl][key] || []; const r = o[ri] = o[ri] || {b: 0, t: 0, r: 0, c: cands.map(() => 0)}; f(r); };
  for (const [ed, r] of Object.entries(C.rows)) for (const lvl in L) add(lvl, (E.eds[ed] || [])[L[lvl]], o => { o.b += r[0]; for (let j = 1; j < r.length; j++) o.t += r[j]; cands.forEach((x, k) => { for (const j of x.i) o.c[k] += r[j]; }); });
  const roll = e === '2026-general' ? Object.entries(E.roll.ed).map(([d, n]) => [E.eds[d], n]) : e === '2025-general' ? Object.entries(feb).filter(([d]) => topo[d]).map(([d, v]) => [topo[d], v[4]]) : [];
  for (const [m, n] of roll) for (const lvl in L) add(lvl, m[L[lvl]], o => { o.r += n; });
});
for (const lvl in L) for (const k in out.rows[lvl]) out.rows[lvl][k] = out.rows[lvl][k].map(r => r ? [r.b, r.t, r.r || null, ...r.c] : null);
fs.writeFileSync(D('history.json'), JSON.stringify(out)); console.log(out.races.map(r => r.when + ' ' + r.cands.map(c => c[0]).join(', ')).join('\n'), fs.statSync(D('history.json')).size, 'bytes');
