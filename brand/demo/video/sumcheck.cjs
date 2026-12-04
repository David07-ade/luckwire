const j = require(require('path').resolve(process.argv[2]));
const all = []; const walk = (o) => { if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === 'object') { if (o.severity && o.code) all.push(o); Object.values(o).forEach(walk); } }; walk(j);
const seen = new Map(); all.forEach((x) => { const k = x.severity + '|' + x.code; seen.set(k, (seen.get(k) || []).concat([(x.selector || '') + ' @' + (x.time ?? '') + ' ' + String(x.sourceFile || x.file || '').split(/[\/]/).pop() + ' ' + (x.message || '').slice(0, 110)])); });
for (const [k, v] of seen) { console.log(k, v.length); [...new Set(v)].slice(0, 6).forEach((s) => console.log('   ', s)); }
const one = all.find((x) => x.code === 'nested_media_start_basis_ambiguous'); if (one) console.log('\nNMS:', one.message, '\nFIX:', one.fixHint);
