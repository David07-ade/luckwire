// Build: bundle + minify the site's own scripts into one file, stamp
// content-hash versions on every asset URL (so browsers and the service worker
// can cache them forever), and regenerate the service worker's precache list.
// Sources stay as plain files in site/core, site/pages etc. for editing and tests.
//   node scripts/build.js          write site/lw.min.js, index.html, docs.html, sw.js
//   node scripts/build.js --check  fail if the committed build is stale (CI)
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const esbuild = require('esbuild');

const SITE = path.join(__dirname, '..', 'site');
// LF everywhere, so a Windows (CRLF) checkout and CI (LF) hash the same bytes
const lf = (s) => s.replace(/\r\n/g, '\n');
const read = (f) => lf(fs.readFileSync(path.join(SITE, f), 'utf8'));
const hash = (s) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 10);

// load order matters: each file is an IIFE that reads globals set by earlier ones
const SOURCES = [
  'core/metrics.js', 'core/rpc.js', 'core/flags.js', 'core/fair.js', 'core/chain.js', 'core/util.js',
  'core/store.js', 'core/live.js', 'core/notify.js', 'core/wallet.js',
  'theatre.js', 'gates.js', 'pages/home.js', 'pages/giveaway.js', 'pages/admin.js', 'app.js',
];

function build() {
  const joined = SOURCES.map((f) => `/* ${f} */\n${read(f)}\n;`).join('\n');
  const js = esbuild.transformSync(joined, { minify: true, target: 'es2020', legalComments: 'none' }).code;
  const css = esbuild.transformSync(read('app.css'), { loader: 'css', minify: true }).code;
  const docsJs = esbuild.transformSync(read('docs.js'), { minify: true, target: 'es2020' }).code;
  const docsCss = esbuild.transformSync(read('docs.css'), { loader: 'css', minify: true }).code;
  const v = {
    js: hash(js), css: hash(css), docsJs: hash(docsJs), docsCss: hash(docsCss),
    ethers: hash(read('vendor/ethers.umd.min.js')), config: hash(read('config.js')),
  };
  const out = { 'lw.min.js': js, 'app.min.css': css, 'docs.min.js': docsJs, 'docs.min.css': docsCss };

  // index.html: swap the asset block between the build markers
  let index = read('index.html');
  index = index.replace(/<!-- build:css -->[\s\S]*?<!-- \/build:css -->/, `<!-- build:css --><link rel="stylesheet" href="/app.min.css?v=${v.css}"><!-- /build:css -->`);
  index = index.replace(/<!-- build:js -->[\s\S]*?<!-- \/build:js -->/, `<!-- build:js -->
  <script src="/vendor/ethers.umd.min.js?v=${v.ethers}" defer></script>
  <script src="/config.js?v=${v.config}" defer></script>
  <script src="/lw.min.js?v=${v.js}" defer></script>
  <!-- /build:js -->`);
  out['index.html'] = index;
  let docs = read('docs.html');
  docs = docs.replace(/<!-- build:css -->[\s\S]*?<!-- \/build:css -->/, `<!-- build:css --><link rel="stylesheet" href="/app.min.css?v=${v.css}"><link rel="stylesheet" href="/docs.min.css?v=${v.docsCss}"><!-- /build:css -->`);
  docs = docs.replace(/<!-- build:js -->[\s\S]*?<!-- \/build:js -->/, `<!-- build:js --><script src="/docs.min.js?v=${v.docsJs}" defer></script><!-- /build:js -->`);
  out['docs.html'] = docs;

  // service worker: versioned precache list
  const shell = [
    '/', '/docs', '/spec', '/manifest.webmanifest', '/flags.json', '/openapi.json',
    `/app.min.css?v=${v.css}`, `/docs.min.css?v=${v.docsCss}`, `/docs.min.js?v=${v.docsJs}`,
    `/vendor/ethers.umd.min.js?v=${v.ethers}`, `/config.js?v=${v.config}`, `/lw.min.js?v=${v.js}`,
    '/icons/icon-192.png', '/icons/icon-512.png',
  ];
  let sw = read('sw.js');
  sw = sw.replace(/const VERSION = '[^']*';/, `const VERSION = 'lw-${hash(Object.values(v).join('') + out['index.html'] + out['docs.html'])}';`);
  sw = sw.replace(/const SHELL = \[[\s\S]*?\];/, `const SHELL = ${JSON.stringify(shell, null, 2).replace(/"/g, "'")};`);
  out['sw.js'] = sw;
  return { out, v, sizes: { js: js.length, css: css.length } };
}

const { out, v, sizes } = build();
if (process.argv.includes('--check')) {
  const stale = Object.keys(out).filter((f) => !fs.existsSync(path.join(SITE, f)) || read(f) !== lf(out[f]));
  if (stale.length) { console.error('Build is stale, run `npm run build`:', stale.join(', ')); process.exit(1); }
  console.log('build is up to date');
} else {
  for (const [f, c] of Object.entries(out)) fs.writeFileSync(path.join(SITE, f), c);
  console.log(`built lw.min.js ${(sizes.js / 1024).toFixed(1)} KB, app.min.css ${(sizes.css / 1024).toFixed(1)} KB, versions ${JSON.stringify(v)}`);
}
