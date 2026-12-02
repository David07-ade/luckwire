const { expect } = require('chai');
const { simulate, flatGates, intToBits, bitsToInt } = require('../circuits/netlist');
const { NB, SB, buildStep, buildDraw } = require('../circuits/luckwire');

const CPU = '0x00000000000000000000000000000000000000c1';
const step = buildStep();
const resolve = (cpu, id) => {
  if (cpu === CPU && id === 1n) return { net: step, nOut: NB };
  throw new Error('unknown ref');
};
const draw = buildDraw(CPU, 1);

function runStep(rem, bit, n) {
  const bits = [...intToBits(rem, NB), bit, ...intToBits(n, NB)];
  return Number(bitsToInt(simulate(step, NB, bits, resolve)));
}
function runDraw(seed, n) {
  const bits = [...intToBits(seed, SB), ...intToBits(n, NB)];
  return Number(bitsToInt(simulate(draw, NB, bits, resolve)));
}

// deterministic PRNG for reproducible random tests
let s = 0x9e3779b9;
const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s; };

describe('STEP circuit', () => {
  it('only NAND gates, outputs are the last NB signals', () => {
    expect(step.elems.every((e) => e.t === 0)).to.equal(true);
    expect(step.nandCount).to.be.below(260);
  });
  it('matches (2*rem+bit) mod n on edge cases', () => {
    const ns = [1, 2, 3, 7, 255, 256, 1000, 32768, 65534, 65535];
    for (const n of ns) for (const rem of [0, 1, n >> 1, n - 1]) for (const bit of [0, 1]) {
      if (rem >= n) continue;
      expect(runStep(rem, bit, n), `rem=${rem} bit=${bit} n=${n}`).to.equal((2 * rem + bit) % n);
    }
  });
  it('matches on 3000 random cases', () => {
    for (let i = 0; i < 3000; i++) {
      const n = (rnd() % 65535) + 1; const rem = rnd() % n; const bit = rnd() & 1;
      expect(runStep(rem, bit, n)).to.equal((2 * rem + bit) % n);
    }
  });
});

describe('DRAW circuit', () => {
  it(`is ${SB} REFs, ~${SB * 215} flattened gates`, () => {
    expect(draw.elems.length).to.equal(SB);
    expect(draw.elems.every((e) => e.t === 2)).to.equal(true);
    const g = flatGates(draw, resolve);
    console.log(`      step gates=${step.nandCount}, draw flattened gates=${g}`);
    expect(g).to.equal(SB * step.nandCount);
  });
  it('matches seed mod n on edge cases', () => {
    const seeds = [0, 1, 2, 0xffffff, 0x800000, 0x123456];
    for (const n of [1, 2, 3, 10, 4096, 65535]) for (const seed of seeds)
      expect(runDraw(seed, n), `seed=${seed} n=${n}`).to.equal(seed % n);
  });
  it('matches seed mod n on 400 random cases', () => {
    for (let i = 0; i < 400; i++) {
      const n = (rnd() % 65535) + 1; const seed = rnd() & 0xffffff;
      expect(runDraw(seed, n)).to.equal(seed % n);
    }
  });
  it('encodes REFs in the TapeOut wire format', () => {
    const hex = draw.encode();
    const refLen = 1 + 20 + 8 + 1 + 1 + 3 * (2 * NB + 1);
    expect((hex.length - 2) / 2).to.equal(SB * refLen);
    expect(hex.slice(2, 4)).to.equal('02');
  });
});
