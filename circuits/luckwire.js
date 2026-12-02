// Luckwire's two TapeOut circuits.
//
// STEP  (nIn = NB + 1 + NB, nOut = NB)
//   inputs : rem[NB], bit, n[NB]   with the invariant rem < n
//   output : (2*rem + bit) mod n   -- one step of binary long division
//
// DRAW  (nIn = SB + NB, nOut = NB)
//   inputs : seed[SB], n[NB]
//   output : seed mod n            -- the winner's position among n entries
//   Built as SB chained REFs to STEP (MSB of seed first). REFs burn no
//   transistors, so DRAW costs only the tapeout fee to publish.

const { Netlist, ZERO, ONE } = require('./netlist');

const NB = 16; // entry-count width: up to 65,535 entries
const SB = 24; // seed width: modulo bias <= n / 2^24

// a + b + c -> [sum, carry] in 9 NANDs
function fullAdder(net, a, b, c) {
  const n1 = net.nand(a, b);
  const n2 = net.nand(a, n1);
  const n3 = net.nand(b, n1);
  const x = net.nand(n2, n3); // a ^ b
  const n5 = net.nand(x, c);
  const n6 = net.nand(x, n5);
  const n7 = net.nand(c, n5);
  return [net.nand(n6, n7), net.nand(n1, n5)];
}

// carry out of a + b + c, without the sum (6 NANDs)
function carryOnly(net, a, b, c) {
  const n1 = net.nand(a, b);
  const n2 = net.nand(a, n1);
  const n3 = net.nand(b, n1);
  const x = net.nand(n2, n3);
  const n5 = net.nand(x, c);
  return net.nand(n1, n5);
}

function buildStep(nb = NB) {
  const net = new Netlist(2 * nb + 1);
  const rem = [...Array(nb)].map((_, i) => net.input(i));
  const bit = net.input(nb);
  const n = [...Array(nb)].map((_, i) => net.input(nb + 1 + i));

  // t = 2*rem + bit, width nb+1
  const t = [bit, ...rem];
  // d = t - n = t + ~n + 1 ; final carry = 1  <=>  t >= n
  let c = ONE;
  const d = [];
  for (let i = 0; i < nb; i++) {
    const [s, co] = fullAdder(net, t[i], net.not(n[i]), c);
    d.push(s); c = co;
  }
  const ge = carryOnly(net, t[nb], ONE, c); // top bit of ~n (zero-extended n) is 1
  const lt = net.not(ge);
  // result = ge ? d : t   (final NANDs last, so they are the circuit outputs)
  const p = d.map((di) => net.nand(di, ge));
  const q = t.slice(0, nb).map((ti) => net.nand(ti, lt));
  for (let i = 0; i < nb; i++) net.nand(p[i], q[i]);
  return net;
}

function buildDraw(stepCpu, stepId, nb = NB, sb = SB) {
  const net = new Netlist(sb + nb);
  const seed = [...Array(sb)].map((_, i) => net.input(i));
  const n = [...Array(nb)].map((_, i) => net.input(sb + i));
  let rem = Array(nb).fill(ZERO);
  for (let i = sb - 1; i >= 0; i--) rem = net.ref(stepCpu, stepId, [...rem, seed[i], ...n], nb);
  return net;
}

module.exports = { NB, SB, buildStep, buildDraw };
