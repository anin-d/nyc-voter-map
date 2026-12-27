// Outlines for the neighborhood search: each area is the outer edge of its census tracts, cut from tracts.topo.json so the lines match.
// Out: site/data/neighborhoods.topo.json, geometries in the order of neighborhoods.json "areas".
const fs = require('fs'), path = require('path'), topojson = require('topojson-client');
const D = p => path.join(__dirname, '../site/data', p), J = p => JSON.parse(fs.readFileSync(p));
const T = J(D('tracts.topo.json')), N = J(D('neighborhoods.json')), nta = new Map(J(path.join(__dirname, '../raw/nta/tract_nta.json')).map(x => [x.geoid, x.ntacode]));
const obj = T.objects[Object.keys(T.objects)[0]], arcs = [], seen = new Map();
const re = a => { const k = a < 0 ? ~a : a; if (!seen.has(k)) { seen.set(k, arcs.length); arcs.push(T.arcs[k]); } return a < 0 ? ~seen.get(k) : seen.get(k); };
const geometries = N.areas.map((a, i) => { const m = topojson.mergeArcs(T, obj.geometries.filter(g => a.codes.includes(nta.get(g.properties.GEOID)))); return {type:m.type, id:i, arcs:m.arcs.map(p => p.map(r => r.map(re)))}; });
fs.writeFileSync(D('neighborhoods.topo.json'), JSON.stringify({type:'Topology', transform:T.transform, objects:{n:{type:'GeometryCollection', geometries}}, arcs}));
console.log(geometries.length, 'outlines,', arcs.length, 'of', T.arcs.length, 'arcs');
