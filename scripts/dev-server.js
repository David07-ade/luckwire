// Local dev server that mirrors Vercel: static files from site/, /api/* routed
// to the function files (including [id] dynamic segments), /docs rewrite.
// Usage: node scripts/dev-server.js [port]   (default 8790)
const http = require('http');
const fs = require('fs');
const path = require('path');

const SITE = path.join(__dirname, '..', 'site');
const PORT = Number(process.argv[2] || process.env.PORT || 8790);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };

// find the function for /api/a/b: exact file, index.js, or a [param].js sibling
function resolveApi(parts) {
  let dir = path.join(SITE, 'api'); const query = {};
  for (let i = 0; i < parts.length; i++) {
    const last = i === parts.length - 1, seg = parts[i];
    if (seg.startsWith('_')) return null;
    if (last) {
      if (fs.existsSync(path.join(dir, seg + '.js'))) return { file: path.join(dir, seg + '.js'), query };
      if (fs.existsSync(path.join(dir, seg, 'index.js'))) return { file: path.join(dir, seg, 'index.js'), query };
    } else if (fs.existsSync(path.join(dir, seg)) && fs.statSync(path.join(dir, seg)).isDirectory()) { dir = path.join(dir, seg); continue; }
    const dyn = fs.existsSync(dir) && fs.readdirSync(dir).find((f) => /^\[\w+\](\.js)?$/.test(f));
    if (!dyn) return null;
    query[dyn.replace(/[[\]]|\.js$/g, '')] = decodeURIComponent(seg);
    if (dyn.endsWith('.js')) return last ? { file: path.join(dir, dyn), query } : null;
    dir = path.join(dir, dyn);
  }
  return null;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const g = url.pathname.match(/^\/g\/([^/]+)\/?$/); // vercel.json rewrite: /g/:id -> /api/share?id=:id
  if (g) { url.pathname = '/api/share'; url.searchParams.set('id', decodeURIComponent(g[1])); }
  if (url.pathname.startsWith('/api/')) {
    const hit = resolveApi(url.pathname.slice(5).split('/').filter(Boolean));
    if (!hit) { res.statusCode = 404; return res.end('{"error":"no such endpoint","status":404}'); }
    const chunks = []; for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks).toString();
    let body = raw; try { body = raw ? JSON.parse(raw) : undefined; } catch { /* leave as string */ }
    req.query = { ...Object.fromEntries(url.searchParams), ...hit.query };
    req.body = body;
    try { return await require(hit.file)(req, res); } catch (e) { res.statusCode = 500; return res.end(JSON.stringify({ error: e.message })); }
  }
  let p = url.pathname === '/docs' || url.pathname === '/spec' ? '/docs.html' : url.pathname;
  if (p.endsWith('/')) p += 'index.html';
  const file = path.join(SITE, path.normalize(p));
  if (!file.startsWith(SITE) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.statusCode = 404; return res.end('not found'); }
  res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream');
  res.setHeader('Cache-Control', 'no-store');
  fs.createReadStream(file).pipe(res);
});

if (require.main === module) server.listen(PORT, () => console.log(`Luckwire dev server on http://localhost:${PORT}`));
module.exports = { server, resolveApi };
