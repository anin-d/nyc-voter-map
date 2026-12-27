// districts.topo.json must hold exactly the shapes, memberships and labels of the full files it is cut from
const fs = require('fs'), path = require('path'), {feature} = require('topojson-client');
const J = f => JSON.parse(fs.readFileSync(path.join(__dirname, '../site/data', f), 'utf8'));
const full = J('nyc.topo.json'), small = J('districts.topo.json'), labels = J('labels.json');
let bad = 0, n = 0, pts = 0;
const rings = g => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).flat();
const area = r => { let s = 0; for (let i = 1; i < r.length; i++) s += (r[i - 1][0] - r[0][0]) * (r[i][1] - r[0][1]) - (r[i][0] - r[0][0]) * (r[i - 1][1] - r[0][1]); return s; };
// a ring may start at a different point, so compare the points as a set plus the signed area
const key = g => rings(g).map(r => { pts += r.length; return [...new Set(r.map(p => p.map(v => v.toFixed(9)).join(',')))].sort().join(' ') + '|' + area(r).toExponential(6); }).sort().join('#');
for (const k of ['cc', 'ad', 'sd', 'cd', 'boro']) {
  const a = feature(full, full.objects[k]).features, b = new Map(feature(small, small.objects[k]).features.map(f => [f.properties[k], f]));
  if (a.length !== b.size) bad++;
  for (const f of a) { n++; const g = b.get(f.properties[k]); if (!g || key(f.geometry) !== key(g.geometry)) { bad++; console.log('differs', k, f.properties[k]); } }
  if (JSON.stringify(labels[k]) !== JSON.stringify(small.labels[k])) { bad++; console.log('labels differ', k); }
}
const eds = full.objects.ed.geometries;
for (const {properties:p} of eds) { n++; if (JSON.stringify([p.cc, p.ad, p.sd, p.cd, p.boro]) !== JSON.stringify(small.members[p.id])) bad++; }
if (eds.length !== Object.keys(small.members).length) bad++;
// apartment numbers come off an address, street names never do
const src = fs.readFileSync(path.join(__dirname, '../site/app.js'), 'utf8').match(/const noUnit = (.*);/)[1], noUnit = eval(src);
for (const [q, want] of [['90-15 sutphin blvd apt 3b', '90-15 sutphin blvd'], ['250 broadway #1800', '250 broadway'], ['250 broadway, floor 18', '250 broadway'], ['20 roome st, unit 4', '20 roome st'], ['250 broadway fl 18, new york', '250 broadway, new york'],
  ['1 main st apt. 2', '1 main st'], ...['42 flatbush ave', '15 steuben st', '100 floral blvd', '1 e 161 st bronx', '55 fleet st', '9 unity ave', '10 stevens ave', '20 apthorp pl', '350 5 avenue'].map(x => [x, x])]) if (noUnit(q) !== want) { bad++; console.log('address', q, '->', noUnit(q)); }
// the voter file the page downloads must add back up to the full one
const V = J('voters.json'), R = J('enroll.json'), tot = a => a.reduce((x, y) => x + y, 0);
if (V.asof !== R.asof || Object.keys(V.ed).length !== Object.keys(R.ed).length) bad++;
for (const [k, v] of Object.entries(R.ed)) { n++; const a = V.ed[k] || [], c = a.slice(0, 6), i = a.slice(6), t = c.map((x, q) => x + i[q]); if (JSON.stringify([...t, tot(t), ...c, tot(c), ...i, tot(i)]) !== JSON.stringify(v)) { bad++; console.log('voters differ', k); } }
console.log(`start file: ${n} shapes and memberships, ${pts} points, ${bad} differ`); process.exit(bad ? 1 : 0);
