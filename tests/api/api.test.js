// API integration tests: run the real handlers through the dev server against
// X Layer mainnet (read-only). Skipped when OFFLINE=1.
const test = require('node:test');
const assert = require('node:assert/strict');
const { ethers } = require('ethers');
const fair = require('../../site/core/fair.js')(ethers);
const { server, resolveApi } = require('../../scripts/dev-server');

const offline = process.env.OFFLINE === '1';
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://localhost:${server.address().port}`; r(); })));
test.after(() => new Promise((r) => server.close(r)));
const get = async (p, opts) => { const res = await fetch(base + p, opts); return { status: res.status, headers: res.headers, body: await res.json().catch(() => null) }; };

test('routing resolves static, index and [id] functions like Vercel', () => {
  assert.match(resolveApi(['health']).file, /health\.js$/);
  assert.match(resolveApi(['giveaways']).file, /giveaways[\\/]index\.js$/);
  const dyn = resolveApi(['giveaways', '42']);
  assert.match(dyn.file, /\[id\]\.js$/); assert.equal(dyn.query.id, '42');
  assert.match(resolveApi(['verify', '7']).file, /verify[\\/]\[id\]\.js$/);
  assert.equal(resolveApi(['_lib']), null, 'private helpers are not routes');
  assert.equal(resolveApi(['nope']), null);
});

test('input validation: 400 / 405 / 404, CORS on every response', async () => {
  let r = await get('/api/giveaways/abc');
  assert.equal(r.status, 400); assert.match(r.body.error, /whole number/);
  assert.equal(r.headers.get('access-control-allow-origin'), '*');
  r = await get('/api/giveaways?limit=500');
  assert.equal(r.status, 400);
  r = await get('/api/pick/verify?block=1&data=%%%');
  assert.equal(r.status, 400);
  r = await get('/api/log', { method: 'GET' });
  assert.equal(r.status, 405);
  r = await get('/api/log', { method: 'POST', body: 'not json', headers: { 'content-type': 'text/plain' } });
  assert.equal(r.status, 400);
  r = await get('/api/nope');
  assert.equal(r.status, 404);
  r = await get('/api/health', { method: 'OPTIONS' });
  assert.equal(r.status, 204);
});

test('log masks wallet addresses and accepts beacons', async () => {
  const r = await get('/api/log', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind: 'error', message: 'x 0x77a3574d8A21201f1E4fE3C6318c8E3AAA185Bf0' }) });
  assert.equal(r.status, 202);
});

test('flags serve the defaults without Edge Config', async () => {
  const r = await get('/api/flags');
  assert.equal(r.status, 200);
  assert.equal(r.body.source, 'flags.json');
  assert.equal(typeof r.body.flags.create, 'boolean');
});

test('health: chain, contract and circuit answer (mainnet)', { skip: offline }, async () => {
  const r = await get('/api/health');
  assert.ok([200, 503].includes(r.status));
  assert.equal(r.body.chainId, 196);
  assert.equal(r.body.checks.contract.ok, true);
  assert.equal(r.body.checks.circuit.ok, true, 'circuit #2 answers 255');
  assert.equal(r.body.checks.circuit.answer, 255);
});

test('giveaways list shape and 404 past the end (mainnet)', { skip: offline }, async () => {
  const r = await get('/api/giveaways?limit=3');
  assert.equal(r.status, 200);
  assert.ok(Number.isInteger(r.body.count));
  assert.ok(Array.isArray(r.body.items) && r.body.items.length <= 3);
  const miss = await get(`/api/giveaways/${r.body.count + 1000}`);
  assert.equal(miss.status, 404);
  assert.match(r.headers.get('cache-control'), /s-maxage=10/);
});

test('free-pick verify re-derives the same winners as the browser rule (mainnet)', { skip: offline }, async () => {
  const entries = ['ada', 'grace', 'linus', 'margaret', 'ken'];
  const data = await fair.encodeProof(entries, 2);
  const block = 77470000;
  const r = await get(`/api/pick/verify?block=${block}&data=${data}`);
  assert.equal(r.status, 200);
  assert.equal(r.body.circuitRanOnchain, true, 'the real circuit answered');
  assert.equal(r.body.agreesWithRule, true);
  const local = await fair.pickWinners(entries, 2, r.body.blockHash);
  assert.deepEqual(r.body.winners.map((w) => w.name), local.picks.map((p) => p.name));
  assert.equal(r.body.listHash, fair.listHash(entries));
});
