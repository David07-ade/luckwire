/* The fairness rules, in one place. Used by the browser, the read-only API
   and the test suite, so the seed and pick maths can never drift apart.
   UMD: window.LWFair in the browser, module.exports in Node. Pure functions;
   the circuit call is injected so tests can use the netlist simulator. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else root.LWFair = factory(root.ethers);
})(typeof self !== 'undefined' ? self : this, function (ethers) {
  'use strict';
  const coder = ethers.AbiCoder.defaultAbiCoder();
  const MASK24 = 0xffffffn;
  const MAX_ENTRY = 80;

  /** Free picker: one entry per line, trimmed, case-insensitive dedupe, 80 chars max. */
  function parseEntries(text) {
    const seen = new Set(), out = [];
    for (let line of String(text).split(/\r?\n/)) {
      line = line.trim(); if (!line) continue;
      const k = line.toLowerCase(); if (seen.has(k)) continue;
      seen.add(k); out.push(line.slice(0, MAX_ENTRY));
    }
    return out;
  }

  /** Fingerprint of a free-picker list. */
  const listHash = (entries) => ethers.keccak256(ethers.toUtf8Bytes(entries.join('\n')));

  /** Free picker seed k: keccak(blockHash, listHash, k) & 0xffffff. */
  const pickSeed = (blockHash, lh, k) => Number(BigInt(ethers.keccak256(coder.encode(['bytes32', 'bytes32', 'uint256'], [blockHash, lh, k]))) & MASK24);

  /** Contract seed k: uint24(keccak(abi.encode(blockhash, id, k, entriesHash))). Mirrors Luckwire.draw. */
  const drawSeed = (blockHash, id, k, entriesHash) => Number(BigInt(ethers.keccak256(coder.encode(['bytes32', 'uint256', 'uint256', 'bytes32'], [blockHash, id, k, entriesHash]))) & MASK24);

  /** 5-byte DRAW circuit input: seed (24 bits) | pool (16 bits) << 24, little-endian bytes. */
  function packInput(seed, pool) {
    const v = BigInt(seed) | (BigInt(pool) << 24n);
    return '0x' + [0, 1, 2, 3, 4].map((i) => Number((v >> BigInt(8 * i)) & 0xffn).toString(16).padStart(2, '0')).join('');
  }
  /** 16-bit little-endian circuit output. */
  const outOf = (hex) => parseInt(hex.slice(2, 4), 16) | (parseInt(hex.slice(4, 6), 16) << 8);

  /** The remainder path the 24 STEP circuits walk (MSB first): what the marble board draws. */
  function remPath(seed, pool) {
    const path = []; let rem = 0;
    for (let i = 23; i >= 0; i--) { rem = (2 * rem + ((seed >> i) & 1)) % pool; path.push(rem); }
    return path;
  }

  /**
   * Sparse Fisher-Yates without replacement, same as the contract.
   * evalFn(seed, pool) -> Promise<{ out, onchain }>; defaults to local mod.
   */
  async function pickWinners(entries, winners, blockHash, evalFn) {
    const run = evalFn || (async (s, p) => ({ out: s % p, onchain: false }));
    const lh = listHash(entries);
    const swap = new Map(); const at = (i) => (swap.has(i) ? swap.get(i) : i);
    const picks = []; let allOnchain = true, agrees = true;
    for (let k = 0; k < Math.min(winners, entries.length); k++) {
      const pool = entries.length - k;
      const seed = pickSeed(blockHash, lh, k);
      const r = await run(seed, pool);
      allOnchain = allOnchain && !!r.onchain; agrees = agrees && r.out === seed % pool;
      const pos = at(r.out); swap.set(r.out, at(pool - 1));
      picks.push({ name: entries[pos], position: pos, seed, pool, out: r.out });
    }
    return { listHash: lh, picks, allOnchain, agrees };
  }

  // ---- proof links: #/pick/<block>/<deflate-raw base64url JSON {v,e,w}> ----
  const b64u = (bytes) => {
    let s = ''; for (const b of bytes) s += String.fromCharCode(b);
    return (typeof btoa === 'function' ? btoa(s) : Buffer.from(s, 'binary').toString('base64')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  const unb64u = (str) => {
    const b = str.replace(/-/g, '+').replace(/_/g, '/');
    if (typeof atob === 'function') return Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
    return new Uint8Array(Buffer.from(b, 'base64'));
  };
  async function deflate(bytes) {
    if (typeof CompressionStream === 'function') return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
    return new Uint8Array(require('zlib').deflateRawSync(bytes));
  }
  async function inflate(bytes) {
    if (typeof DecompressionStream === 'function') return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    return new Uint8Array(require('zlib').inflateRawSync(bytes));
  }
  /** Encode {e: entries[], w: winners} for a proof link. */
  async function encodeProof(entries, winners) {
    return b64u(await deflate(new TextEncoder().encode(JSON.stringify({ v: 1, e: entries, w: winners }))));
  }
  /** Decode and validate a proof payload. Throws on anything malformed. */
  async function decodeProof(data) {
    if (!/^[A-Za-z0-9_-]+$/.test(String(data))) throw new Error('bad proof encoding');
    const obj = JSON.parse(new TextDecoder().decode(await inflate(unb64u(data))));
    if (!obj || !Array.isArray(obj.e) || !obj.e.length || obj.e.some((x) => typeof x !== 'string')) throw new Error('bad proof entries');
    const w = Number(obj.w);
    if (!Number.isInteger(w) || w < 1) throw new Error('bad proof winners');
    return { v: obj.v, e: obj.e, w: Math.min(w, obj.e.length) };
  }

  return { parseEntries, listHash, pickSeed, drawSeed, packInput, outOf, remPath, pickWinners, encodeProof, decodeProof, MAX_ENTRY };
});
