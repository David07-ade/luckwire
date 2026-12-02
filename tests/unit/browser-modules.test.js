// Loads the browser modules (core/*.js) into a sandbox with a fake window,
// localStorage and contract, and tests the cache, metrics, flags and live layer.
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const { ethers } = require('ethers');

const SITE = path.join(__dirname, '..', '..', 'site');
const read = (f) => fs.readFileSync(path.join(SITE, f), 'utf8');

function sandbox({ search = '', fetchImpl } = {}) {
  const store = new Map();
  const listeners = {};
  const win = {
    ethers, console, AbortController, setTimeout, clearTimeout, setInterval, clearInterval, performance, URL, URLSearchParams, Blob, Response, TextEncoder, TextDecoder,
    EventTarget, CustomEvent: class extends Event { constructor(t, o) { super(t); this.detail = o?.detail; } },
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
    location: { search, hash: '#/', protocol: 'http:', origin: 'http://localhost', pathname: '/' },
    navigator: { userAgent: 'test', onLine: true },
    document: { hidden: false, addEventListener() {}, getElementById: () => null, querySelector: () => null, body: { contains: () => true } },
    addEventListener: (t, f) => ((listeners[t] ||= []).push(f)),
    fetch: fetchImpl || (async () => ({ ok: false })),
    matchMedia: () => ({ matches: true }),
    LUCKWIRE: { chainId: 196, rpc: 'http://rpc.invalid', explorer: 'https://x', luckwire: '0x' + '11'.repeat(20), circuits: '0x' + '22'.repeat(20), drawCircuitId: 2, tokens: [{ symbol: 'OKB', address: ethers.ZeroAddress, decimals: 18 }] },
  };
  win.window = win; win.self = win;
  const ctx = vm.createContext(win);
  const load = (f) => vm.runInContext(read(f), ctx, { filename: f });
  return { win, ctx, load, store, listeners };
}

// a fake Luckwire contract: giveaways[id] = { status, closesAt, entries, picks }
function fakeContract(giveaways) {
  const calls = { count: 0, giveaway: 0, picks: 0 };
  return {
    calls,
    async count() { calls.count++; return BigInt(giveaways.length); },
    async giveaway(id) {
      calls.giveaway++;
      const x = giveaways[id]; if (!x) throw new Error('revert');
      return [{ host: '0x' + 'aa'.repeat(20), token: ethers.ZeroAddress, prize: 10n ** 18n, closesAt: BigInt(x.closesAt), seedBlock: 0n, fee: 100n, winnersWanted: 1n, status: BigInt(x.status), entriesHash: '0x' + '00'.repeat(32), title: `G${id}`, link: '' }, BigInt(x.entries), BigInt(x.picks.length)];
    },
    async picks(id) { calls.picks++; return giveaways[id].picks; },
  };
}

test('store: final giveaways are read once; live ones re-read after invalidate', async () => {
  const { win, load } = sandbox();
  const now = Math.floor(Date.now() / 1000);
  const pick = { winner: '0x' + 'bb'.repeat(20), position: 0n, seed: 5n, pool: 3n, output: 2n, circuitVerified: true, amount: 99n * 10n ** 16n };
  const fake = fakeContract([
    { status: 2, closesAt: now - 100, entries: 3, picks: [pick] }, // done (final)
    { status: 3, closesAt: now - 100, entries: 0, picks: [] }, // cancelled (final)
    { status: 0, closesAt: now + 1000, entries: 4, picks: [] }, // open (live)
  ]);
  win.LW = { C: win.LUCKWIRE, lwRead: fake };
  load('core/store.js');
  const S = win.LWStore;
  const first = await S.loadAll();
  assert.equal(first.count, 3);
  assert.deepEqual(JSON.parse(JSON.stringify(first.list.map((x) => x.id))), [2, 1, 0], 'newest first');
  assert.equal(first.list[2].picks[0].amount, (99n * 10n ** 16n).toString(), 'BigInts stored as strings');
  assert.equal(fake.calls.giveaway, 3);

  await S.loadAll(); // within TTL: nothing re-read
  assert.equal(fake.calls.giveaway, 3);

  S.invalidate(2); // a live event touched the open one
  await S.loadAll();
  assert.equal(fake.calls.giveaway, 4, 'only the invalidated live giveaway is re-read');

  await S.loadAll({ force: true }); // force skips final ones
  assert.equal(fake.calls.giveaway, 5);
  const info = S.info();
  assert.equal(info.final, 2);
  assert.ok(info.hitRate > 0);
});

test('store: persisted cache survives a reload, so final giveaways cost no reads', async () => {
  const now = Math.floor(Date.now() / 1000);
  const data = [{ status: 2, closesAt: now - 5, entries: 1, picks: [] }, { status: 0, closesAt: now + 50, entries: 0, picks: [] }];
  const a = sandbox();
  a.win.LW = { C: a.win.LUCKWIRE, lwRead: fakeContract(data) };
  a.load('core/store.js');
  await a.win.LWStore.loadAll();
  await new Promise((r) => setTimeout(r, 350)); // debounced save
  const b = sandbox();
  for (const [k, v] of a.store) b.store.set(k, v);
  const fake = fakeContract(data);
  b.win.LW = { C: b.win.LUCKWIRE, lwRead: fake };
  b.load('core/store.js');
  await b.win.LWStore.loadAll();
  assert.equal(fake.calls.giveaway, 1, 'only the live giveaway is read on the second visit');
});

test('metrics: percentiles, error rate and degraded flag', () => {
  const { win, load } = sandbox();
  load('core/metrics.js');
  const M = win.LWMetrics;
  for (let i = 1; i <= 100; i++) M.call({ method: 'eth_call', ms: i, ok: true });
  let s = M.summary();
  assert.equal(s.calls, 100); assert.equal(s.failed, 0);
  assert.equal(s.p50, 51); assert.equal(s.p95, 96);
  assert.equal(s.degraded, false);
  for (let i = 0; i < 8; i++) M.call({ method: 'eth_blockNumber', ms: 10000, ok: false, err: 'timeout' });
  s = M.summary();
  assert.equal(s.failed, 8);
  assert.equal(s.degraded, true, '8 of the last 20 failed');
  assert.equal(s.byMethod.eth_blockNumber.fail, 8);
});

test('flags: defaults, remote values, URL overrides', async () => {
  const { win, load } = sandbox({
    search: '?flag.create=off&flag.banner=Maintenance',
    fetchImpl: async (url) => (url === '/api/flags' ? { ok: true, json: async () => ({ source: 'edge-config', flags: { picker: false } }) } : { ok: false }),
  });
  load('core/flags.js');
  const F = win.LWFlags;
  assert.equal(F.on('create'), false, 'URL override wins');
  assert.equal(F.get('banner'), 'Maintenance');
  assert.equal(F.on('picker'), true, 'default before load');
  await F.load(true);
  assert.equal(F.on('picker'), false, 'remote value after load');
  assert.equal(F.source(), 'edge-config');
  assert.equal(F.on('telemetry'), true, 'unspecified keep defaults');
});

test('rpc: fails over to the backup endpoint and records both attempts', async () => {
  const hits = [];
  const { win, load } = sandbox({
    fetchImpl: async (url, opts) => {
      hits.push(url);
      if (url.includes('primary')) throw new TypeError('Failed to fetch');
      const body = JSON.parse(opts.body);
      const one = (p) => ({ jsonrpc: '2.0', id: p.id, result: '0x10' });
      return { ok: true, status: 200, json: async () => (Array.isArray(body) ? body.map(one) : one(body)) };
    },
  });
  load('core/metrics.js'); load('core/rpc.js');
  const p = new win.LWRpc.MonitoredProvider(['http://primary', 'http://backup'], 196, win.LWMetrics);
  const n = await p.getBlockNumber();
  assert.equal(n, 16);
  assert.deepEqual(hits.slice(0, 2), ['http://primary', 'http://backup']);
  const s = win.LWMetrics.summary();
  assert.equal(s.failed, 1); assert.equal(s.calls, 2);
  p.destroy();
});
