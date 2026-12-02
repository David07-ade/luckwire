// Unit tests for site/core/fair.js: the rules shared by the browser, the API
// and the contract. Run: node --test tests/unit
const test = require('node:test');
const assert = require('node:assert/strict');
const { ethers } = require('ethers');
const fair = require('../../site/core/fair.js')(ethers);
const { simulate, intToBits, bitsToInt, packBits, unpackBytes } = require('../../circuits/netlist');
const { NB, SB, buildStep, buildDraw } = require('../../circuits/luckwire');

const CPU = '0x00000000000000000000000000000000000000c1';
const step = buildStep();
const draw = buildDraw(CPU, 1);
const resolve = (cpu, id) => { if (cpu === CPU && id === 1n) return { net: step, nOut: NB }; throw new Error('unknown ref'); };
let s = 0x2545f491;
const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s; };

// the browser's byte packing, fed through the real DRAW netlist
function circuitViaBytes(seed, pool) {
  const hex = fair.packInput(seed, pool);
  const bits = unpackBytes(hex, SB + NB);
  const outBits = simulate(draw, NB, bits, resolve);
  return { viaOutOf: fair.outOf(packBits(outBits)), direct: Number(bitsToInt(outBits)) };
}

test('parseEntries trims, drops blanks, dedupes case-insensitively, keeps first spelling, caps length', () => {
  const out = fair.parseEntries('  Alice \n\nbob\nALICE\r\nBob \n' + 'x'.repeat(100));
  assert.deepEqual(out, ['Alice', 'bob', 'x'.repeat(80)]);
  assert.deepEqual(fair.parseEntries(''), []);
});

test('listHash is keccak256 of the newline-joined UTF-8 list (unicode included)', () => {
  const e = ['ünïcødé', '🍀 lucky', 'plain'];
  assert.equal(fair.listHash(e), ethers.keccak256(ethers.toUtf8Bytes('ünïcødé\n🍀 lucky\nplain')));
  assert.notEqual(fair.listHash(['a', 'b']), fair.listHash(['b', 'a']), 'order matters');
});

test('drawSeed mirrors Solidity uint24(keccak256(abi.encode(bh, id, k, entriesHash)))', () => {
  const bh = '0x' + '11'.repeat(32), eh = '0x' + 'ab'.repeat(32);
  const full = BigInt(ethers.keccak256(ethers.AbiCoder.defaultAbiCoder().encode(['bytes32', 'uint256', 'uint256', 'bytes32'], [bh, 7, 2, eh])));
  assert.equal(fair.drawSeed(bh, 7, 2, eh), Number(full & 0xffffffn));
  assert.ok(fair.drawSeed(bh, 7, 2, eh) < 2 ** 24);
  assert.notEqual(fair.drawSeed(bh, 7, 2, eh), fair.drawSeed(bh, 7, 3, eh), 'k changes the seed');
});

test('packInput/outOf match the DRAW circuit bit layout (edge cases)', () => {
  const cases = [[0, 1], [0xffffff, 65535], [0xffffff, 1], [12345, 2], [65535, 65535], [1, 65534], [0x800000, 3], [0xabcdef, 1000]];
  for (const [seed, pool] of cases) {
    const r = circuitViaBytes(seed, pool);
    assert.equal(r.direct, seed % pool, `netlist ${seed} mod ${pool}`);
    assert.equal(r.viaOutOf, seed % pool, `outOf ${seed} mod ${pool}`);
  }
  assert.equal(fair.packInput(0xffffff, 65535), '0xffffffffff');
});

test('packInput/outOf match the DRAW circuit on 150 random inputs', () => {
  for (let i = 0; i < 150; i++) {
    const seed = rnd() & 0xffffff, pool = (rnd() % 65535) + 1;
    assert.equal(circuitViaBytes(seed, pool).viaOutOf, seed % pool, `${seed} mod ${pool}`);
  }
});

test('remPath walks the 24 STEP remainders and ends at seed mod pool', () => {
  for (let i = 0; i < 200; i++) {
    const seed = rnd() & 0xffffff, pool = (rnd() % 5000) + 1;
    const p = fair.remPath(seed, pool);
    assert.equal(p.length, 24);
    assert.equal(p[23], seed % pool);
    assert.ok(p.every((r) => r >= 0 && r < pool));
  }
});

test('pickWinners: deterministic, without replacement, capped at the entry count', async () => {
  const entries = Array.from({ length: 30 }, (_, i) => `user${i}`);
  const bh = '0x' + '5a'.repeat(32);
  const a = await fair.pickWinners(entries, 10, bh);
  const b = await fair.pickWinners(entries, 10, bh);
  assert.deepEqual(a, b);
  assert.equal(new Set(a.picks.map((p) => p.position)).size, 10, 'no repeats');
  a.picks.forEach((p, k) => { assert.equal(p.pool, 30 - k); assert.equal(p.name, entries[p.position]); });
  const all = await fair.pickWinners(['x', 'y', 'z'], 9, bh);
  assert.equal(all.picks.length, 3);
  assert.deepEqual(all.picks.map((p) => p.name).sort(), ['x', 'y', 'z']);
  assert.equal(a.agrees, true);
  assert.equal(a.allOnchain, false, 'local evaluator is not onchain');
});

test('pickWinners: a different block hash gives a different draw', async () => {
  const entries = Array.from({ length: 1000 }, (_, i) => `e${i}`);
  const x = await fair.pickWinners(entries, 3, '0x' + '01'.repeat(32));
  const y = await fair.pickWinners(entries, 3, '0x' + '02'.repeat(32));
  assert.notDeepEqual(x.picks.map((p) => p.position), y.picks.map((p) => p.position));
});

test('pickWinners uses the injected circuit and reports disagreement', async () => {
  const liar = async () => ({ out: 0, onchain: true });
  const r = await fair.pickWinners(['a', 'b', 'c', 'd', 'e'], 2, '0x' + '77'.repeat(32), liar);
  assert.equal(r.allOnchain, true);
  assert.equal(r.picks[0].out, 0);
  // seed % pool is almost never 0 for both draws; the flag must notice
  if (r.picks.some((p) => p.seed % p.pool !== 0)) assert.equal(r.agrees, false);
});

test('pick distribution is roughly uniform (chi-square sanity check)', async () => {
  const n = 10, counts = new Array(n).fill(0), runs = 3000;
  const entries = Array.from({ length: n }, (_, i) => String(i));
  for (let i = 0; i < runs; i++) {
    const bh = ethers.keccak256(ethers.toBeHex(i, 32));
    counts[(await fair.pickWinners(entries, 1, bh)).picks[0].position]++;
  }
  const exp = runs / n, chi = counts.reduce((a, c) => a + (c - exp) ** 2 / exp, 0);
  assert.ok(chi < 27.9, `chi-square ${chi.toFixed(1)} too high for 9 dof (p=0.001): ${counts}`);
});

test('proof links round-trip and reject garbage', async () => {
  const e = ['Ada', 'Grace', 'Linus', '🍀'];
  const data = await fair.encodeProof(e, 2);
  assert.match(data, /^[A-Za-z0-9_-]+$/);
  assert.deepEqual(await fair.decodeProof(data), { v: 1, e, w: 2 });
  await assert.rejects(fair.decodeProof('not valid!'));
  await assert.rejects(fair.decodeProof('AAAA'));
  const tooMany = await fair.encodeProof(['a', 'b'], 9);
  assert.equal((await fair.decodeProof(tooMany)).w, 2, 'winners capped to entries');
});
