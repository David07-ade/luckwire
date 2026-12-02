// Minimal TapeOut netlist builder, encoder and reference simulator.
// Wire format (verified against the X Layer circuits contract):
//   NAND  00 a:u24 b:u24
//   REF   02 cpu:20B id:u64 nIns:u8 nOut:u8 ins:u24*nIns
// Signals: 0 = const0, 1 = const1, inputs = 2..1+nIn, then each element
// appends its outputs. Circuit outputs = the last nOut element signals.

const ZERO = 0;
const ONE = 1;

class Netlist {
  constructor(nIn) {
    this.nIn = nIn;
    this.next = 2 + nIn;
    this.elems = [];
    this.nandCount = 0;
  }
  input(i) {
    if (i < 0 || i >= this.nIn) throw new Error(`input ${i} out of range`);
    return 2 + i;
  }
  _check(s) {
    if (!Number.isInteger(s) || s < 0 || s >= this.next) throw new Error(`bad signal ${s}`);
  }
  nand(a, b) {
    this._check(a); this._check(b);
    this.elems.push({ t: 0, a, b });
    this.nandCount++;
    return this.next++;
  }
  not(a) { return this.nand(a, a); }
  ref(cpu, id, ins, nOut) {
    ins.forEach((s) => this._check(s));
    if (ins.length > 255 || nOut > 255) throw new Error('REF pin count > 255');
    this.elems.push({ t: 2, cpu: cpu.toLowerCase(), id: BigInt(id), ins: [...ins], nOut });
    const outs = [];
    for (let i = 0; i < nOut; i++) outs.push(this.next++);
    return outs;
  }
  encode() {
    const parts = [];
    const u24 = (v) => v.toString(16).padStart(6, '0');
    for (const e of this.elems) {
      if (e.t === 0) parts.push('00' + u24(e.a) + u24(e.b));
      else {
        parts.push(
          '02' + e.cpu.replace(/^0x/, '').padStart(40, '0') +
          e.id.toString(16).padStart(16, '0') +
          e.ins.length.toString(16).padStart(2, '0') +
          e.nOut.toString(16).padStart(2, '0') +
          e.ins.map(u24).join('')
        );
      }
    }
    return '0x' + parts.join('');
  }
}

// Simulate a netlist on a bit array. `resolve(cpu, id)` returns {net, nOut}
// for REF targets. Returns the output bit array.
function simulate(net, nOut, inBits, resolve) {
  const sig = new Uint8Array(net.next);
  sig[0] = 0; sig[1] = 1;
  for (let i = 0; i < net.nIn; i++) sig[2 + i] = inBits[i] ? 1 : 0;
  let p = 2 + net.nIn;
  for (const e of net.elems) {
    if (e.t === 0) sig[p++] = (sig[e.a] & sig[e.b]) ^ 1;
    else {
      const t = resolve(e.cpu, e.id);
      const out = simulate(t.net, t.nOut, e.ins.map((s) => sig[s]), resolve);
      for (const b of out) sig[p++] = b;
    }
  }
  if (p - (2 + net.nIn) < nOut) throw new Error('too few signals for outputs');
  return Array.from(sig.slice(p - nOut, p));
}

// Flattened gate count (what circuitInfo reports and what eval gas scales with).
function flatGates(net, resolve) {
  let n = 0;
  for (const e of net.elems) n += e.t === 0 ? 1 : flatGates(resolve(e.cpu, e.id).net, resolve);
  return n;
}

// TapeOut packs bits LSB-first per byte, i.e. a little-endian integer.
function packBits(bits) {
  const bytes = new Uint8Array(Math.ceil(bits.length / 8));
  bits.forEach((b, i) => { if (b) bytes[i >> 3] |= 1 << (i & 7); });
  return '0x' + Buffer.from(bytes).toString('hex');
}
function intToBits(v, width) {
  const out = []; let x = BigInt(v);
  for (let i = 0; i < width; i++) { out.push(Number(x & 1n)); x >>= 1n; }
  return out;
}
function bitsToInt(bits) {
  let v = 0n;
  for (let i = bits.length - 1; i >= 0; i--) v = (v << 1n) | BigInt(bits[i]);
  return v;
}
function unpackBytes(hex, width) {
  const buf = Buffer.from(hex.replace(/^0x/, ''), 'hex');
  const bits = [];
  for (let i = 0; i < width; i++) bits.push(((buf[i >> 3] ?? 0) >> (i & 7)) & 1);
  return bits;
}

module.exports = { Netlist, simulate, flatGates, packBits, intToBits, bitsToInt, unpackBytes, ZERO, ONE };
