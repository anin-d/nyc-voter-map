// The page's own copy of the voter roll. enroll.json keeps 21 numbers per election district; 9 of them are sums of the others,
// so the page downloads 12 and adds up the rest. Run after enroll.json changes: node pipeline/voters_build.js
const fs = require('fs'), path = require('path'), D = f => path.join(__dirname, '../site/data', f), E = JSON.parse(fs.readFileSync(D('enroll.json')));
const pack = v => [...v.slice(7, 13), ...v.slice(14, 20)];
const unpack = a => { const act = a.slice(0, 6), ina = a.slice(6), s = x => x.reduce((p, q) => p + q, 0), all = act.map((x, i) => x + ina[i]); return [...all, s(all), ...act, s(act), ...ina, s(ina)]; };
const ed = {}; for (const [k, v] of Object.entries(E.ed)) { ed[k] = pack(v); if (JSON.stringify(unpack(ed[k])) !== JSON.stringify(v)) throw new Error('sums do not hold in ' + k); }
fs.writeFileSync(D('voters.json'), JSON.stringify({asof: E.asof, ed})); console.log(Object.keys(ed).length, 'election districts, every sum checked,', fs.statSync(D('voters.json')).size, 'bytes');
