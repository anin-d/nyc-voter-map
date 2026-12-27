// The small file the page opens with: district and borough outlines, their labels, and which districts each election
// district sits in. Same points as nyc.topo.json, without the 4,214 election district outlines (those load when needed).
// Run after web_assets.py:  node pipeline/split_map.js
const fs = require('fs'), path = require('path');
const {feature} = require('topojson-client'), {topology} = require('topojson-server');
const D = path.join(process.env.CITYOPEN_ROOT || path.join(__dirname, '..'), 'site/data');
const J = f => JSON.parse(fs.readFileSync(path.join(D, f), 'utf8'));
const full = J('nyc.topo.json'), labels = J('labels.json');
const LV = ['cc', 'ad', 'sd', 'cd', 'boro'];
// decode the arcs but keep the whole number grid, so no point moves
const grid = {...full, transform:undefined, arcs:full.arcs.map(a => { let x = 0, y = 0; return a.map(([dx, dy]) => [x += dx, y += dy]); })};
const t = topology(Object.fromEntries(LV.map(k => [k, feature(grid, full.objects[k])])));
t.arcs = t.arcs.map(a => { let x = 0, y = 0; return a.map(([px, py]) => { const d = [px - x, py - y]; x = px; y = py; return d; }); });
t.transform = full.transform; delete t.bbox;
t.members = Object.fromEntries(full.objects.ed.geometries.map(g => g.properties).map(p => [p.id, LV.map(k => p[k])]));
t.labels = Object.fromEntries(Object.entries(labels).filter(([k]) => k !== 'ed'));
fs.writeFileSync(path.join(D, 'districts.topo.json'), JSON.stringify(t));
console.log('districts.topo.json', t.arcs.length, 'arcs,', Object.keys(t.members).length, 'election districts listed');
