// GeoJSON -> simplified, quantized TopoJSON. node pipeline/boards_topo.js in.geojson out.topo.json
const fs = require('fs'), S = require('topojson-server'), P = require('topojson-simplify');
let t = S.topology({cb: JSON.parse(fs.readFileSync(process.argv[2]))}); t = P.presimplify(t); t = P.simplify(t, 1.2e-9); t = require('topojson-client').quantize(t, 1e5);
for (const g of t.objects.cb.geometries) { g.id = g.properties.id; delete g.properties; }
fs.writeFileSync(process.argv[3], JSON.stringify(t));
