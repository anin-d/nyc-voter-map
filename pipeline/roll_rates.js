// Active voters per 100 eligible at every level, from the site's own census math (core.js). Usage: node roll_rates.js <enroll.json>
const fs = require('fs'), path = require('path'), core = require('../site/core.js');
const J = f => JSON.parse(fs.readFileSync(path.join(__dirname, '../site/data', f), 'utf8'));
const roll = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')).ed, cen = J('census.json'), cvap = J('cvap.json'), spec = J('indicators.json'), mem = J('districts.topo.json').members;
const EDM = Object.fromEntries(Object.entries(mem).map(([id, [cc, ad, sd, cd, boro]]) => [id, {cc, ad, sd, cd, boro}]));
const M = core.init(cvap, spec, EDM, {tractOf: a => a.slice(0, 11), popField: 'cvap'}), ind = spec.indicators.find(i => i.k === 'reg'), out = {};
const V = {ed:new Map(), cc:new Map(), ad:new Map(), sd:new Map(), cd:new Map(), boro:new Map(), tract:new Map()};
const add = (m, k, v, w = 1) => { if (k == null) return; let a = m.get(k); if (!a) m.set(k, a = new Array(21).fill(0)); for (let i = 0; i < 21; i++) a[i] += v[i] * w; };
for (const [ed, v] of Object.entries(roll)) { add(V.ed, +ed, v); const m = EDM[ed]; if (!m) continue;   // no boundary, so no census numbers either
  for (const l of ['cc', 'ad', 'sd', 'cd', 'boro']) add(V[l], m[l], v); }
for (const [ed, pieces] of Object.entries(cen.xw)) if (roll[ed]) for (const [ti, , , we] of pieces) add(V.tract, cen.tracts[ti], roll[ed], we);
for (const l of Object.keys(V)) {
  out[l] = {};
  for (const id of new Set([...V[l].keys(), ...M.W[l].keys()])) {
    const v = V[l].get(id) || new Array(21).fill(0), u = core.unit(M, l, id), r = u ? core.evaluate(M, ind, {c:u.c, m:u.m, split:u.split, v}) : {x:null, moe:null, rel:''};
    out[l][id] = [v[6], v[13], r.x, r.moe, r.rel];
  }
}
process.stdout.write(JSON.stringify(out));
