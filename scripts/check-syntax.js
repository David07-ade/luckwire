// Syntax-checks every site script and API function (no build step, so this is the "compile").
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const roots = ['site/core', 'site/pages', 'site/api', 'scripts'].map((d) => path.join(__dirname, '..', d));
const files = ['site/app.js', 'site/sw.js', 'site/docs.js', 'site/theatre.js', 'site/gates.js', 'site/config.js'].map((f) => path.join(__dirname, '..', f));
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.js') ? [path.join(d, e.name)] : []));
for (const r of roots) files.push(...walk(r));
let bad = 0;
for (const f of files) { try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); } catch (e) { bad++; console.error(String(e.stderr)); } }
for (const j of ['site/openapi.json', 'site/flags.json', 'site/manifest.webmanifest', 'site/vercel.json']) { try { JSON.parse(fs.readFileSync(path.join(__dirname, '..', j), 'utf8')); } catch (e) { bad++; console.error(j, e.message); } }
console.log(bad ? `${bad} file(s) failed` : `ok: ${files.length} scripts, 4 JSON files`);
process.exit(bad ? 1 : 0);
