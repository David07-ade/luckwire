const { expect } = require('chai');
const hre = require('hardhat');
const { ethers } = hre;

const mine = (n) => hre.network.provider.send('hardhat_mine', ['0x' + n.toString(16)]);
const now = async () => (await ethers.provider.getBlock('latest')).timestamp;
const warp = async (s) => { await hre.network.provider.send('evm_increaseTime', [s]); await mine(1); };
async function reverts(p, name) {
  try { await p; } catch (e) { if (name) expect(e.message).to.contain(name); return; }
  throw new Error('expected revert ' + (name || ''));
}

describe('Luckwire contract (mock circuit)', () => {
  let host, a, b, c, fees, lw, mc, usdt, rest;
  const ONE = ethers.parseEther('1');

  beforeEach(async () => {
    [host, a, b, c, fees, ...rest] = await ethers.getSigners();
    mc = await (await ethers.getContractFactory('MockCircuits')).deploy();
    usdt = await (await ethers.getContractFactory('MockUSDT')).deploy();
    lw = await (await ethers.getContractFactory('Luckwire')).deploy(await mc.getAddress(), 2, fees.address, 100);
  });

  const createNative = async (winners = 1, amount = ONE) =>
    (await lw.create(ethers.ZeroAddress, amount, winners, (await now()) + 3600, 'Drop', 'https://x.com/luck_wire/status/1', { value: amount })).wait();

  it('rejects bad parameters', async () => {
    const t = (await now()) + 3600;
    await reverts(lw.create(ethers.ZeroAddress, ONE, 0, t, 'x', '', { value: ONE }), 'BadParams');
    await reverts(lw.create(ethers.ZeroAddress, ONE, 21, t, 'x', '', { value: ONE }), 'BadParams');
    await reverts(lw.create(ethers.ZeroAddress, ONE, 1, t, 'x', '', { value: 1 }), 'BadParams');
    await reverts(lw.create(ethers.ZeroAddress, ONE, 1, (await now()) - 1, 'x', '', { value: ONE }), 'BadParams');
    await reverts(lw.create(ethers.ZeroAddress, ONE, 1, t, 'x'.repeat(121), '', { value: ONE }), 'BadParams');
    await reverts(lw.connect(a).setFee(a.address, 10), 'NotOwner');
    await reverts(lw.setFee(a.address, 501), 'BadParams');
  });

  it('enter: once per wallet, closed after deadline; host lists skip dupes', async () => {
    await createNative();
    await lw.connect(a).enter(0);
    await reverts(lw.connect(a).enter(0), 'AlreadyEntered');
    await reverts(lw.connect(a).addEntries(0, [b.address]), 'NotHost');
    await lw.addEntries(0, [a.address, b.address, b.address, ethers.ZeroAddress, c.address]);
    const [, n] = await lw.giveaway(0);
    expect(n).to.equal(3n);
    expect(await lw.entrants(0, 0, 10)).to.deep.equal([a.address, b.address, c.address]);
    await warp(3601);
    await reverts(lw.connect(rest[0]).enter(0), 'EntriesClosed');
  });

  it('only the host may close early; anyone after the deadline', async () => {
    await createNative();
    await lw.connect(a).enter(0);
    await reverts(lw.connect(b).close(0), 'TooEarly');
    await warp(3601);
    await lw.connect(b).close(0);
    await reverts(lw.close(0), 'WrongStatus');
  });

  it('no entrants refunds the host; cancel only while empty', async () => {
    await createNative();
    await reverts(lw.connect(a).cancel(0), 'NotHost');
    const before = await ethers.provider.getBalance(host.address);
    const rc = await (await lw.cancel(0)).wait();
    expect(await ethers.provider.getBalance(host.address)).to.equal(before + ONE - rc.gasUsed * rc.gasPrice);

    await createNative();
    await lw.connect(a).enter(1);
    await reverts(lw.cancel(1), 'WrongStatus'); // no rug once people entered

    await createNative();
    await lw.close(2);
    const [g] = await lw.giveaway(2);
    expect(g.status).to.equal(3n); // Cancelled and refunded
  });

  it('draws distinct winners, splits the prize, takes the 1% fee', async () => {
    await createNative(3, 1000n);
    await lw.addEntries(0, rest.slice(0, 5).map((s) => s.address));
    await lw.close(0);
    await reverts(lw.draw(0), 'TooEarly');
    await mine(3);
    const f0 = await ethers.provider.getBalance(fees.address);
    for (let i = 0; i < 3; i++) await lw.draw(0);
    await reverts(lw.draw(0), 'WrongStatus');
    const p = await lw.picks(0);
    expect(new Set(p.map((x) => x.winner)).size).to.equal(3);
    expect(p.map((x) => Number(x.pool))).to.deep.equal([5, 4, 3]);
    p.forEach((x) => {
      expect(x.circuitVerified).to.equal(true);
      expect(Number(x.output)).to.equal(Number(x.seed) % Number(x.pool));
    });
    expect(p.map((x) => x.amount)).to.deep.equal([330n, 330n, 331n]); // 333/333/334 minus 1%
    expect((await ethers.provider.getBalance(fees.address)) - f0).to.equal(9n);
    expect(await ethers.provider.getBalance(await lw.getAddress())).to.equal(0n);
  });

  it('drawing everyone yields every position exactly once', async () => {
    await createNative(6, 6000n);
    await lw.addEntries(0, rest.slice(0, 6).map((s) => s.address));
    await lw.close(0); await mine(3);
    for (let i = 0; i < 6; i++) await lw.draw(0);
    const pos = (await lw.picks(0)).map((x) => Number(x.position)).sort();
    expect(pos).to.deep.equal([0, 1, 2, 3, 4, 5]);
  });

  it('fewer entrants than winners: winners shrink to entrants', async () => {
    await createNative(5, 1000n);
    await lw.connect(a).enter(0); await lw.connect(b).enter(0);
    await lw.close(0); await mine(3);
    await lw.draw(0); await lw.draw(0);
    const [g] = await lw.giveaway(0);
    expect(g.status).to.equal(2n);
    expect((await lw.picks(0)).map((x) => x.amount)).to.deep.equal([495n, 495n]);
  });

  it('re-arms when the seed block is older than 256 blocks', async () => {
    await createNative();
    await lw.connect(a).enter(0);
    await lw.close(0);
    await mine(300);
    const [g0] = await lw.giveaway(0);
    await lw.draw(0); // re-arm, no winner yet
    const [g1, , d1] = await lw.giveaway(0);
    expect(d1).to.equal(0n);
    expect(g1.seedBlock > g0.seedBlock).to.equal(true);
    await mine(3);
    await lw.draw(0);
    expect((await lw.picks(0))[0].winner).to.equal(a.address);
  });

  it('a wrong or reverting circuit never strands the prize (flagged unverified)', async () => {
    for (const mode of [1, 2]) {
      await mc.setMode(mode);
      const id = Number(await lw.count());
      await createNative(1, 1000n);
      await lw.addEntries(id, [a.address, b.address, c.address]);
      await lw.close(id); await mine(3);
      await lw.draw(id);
      const [p] = await lw.picks(id);
      expect(p.circuitVerified).to.equal(false);
      expect(Number(p.output)).to.equal(Number(p.seed) % 3);
    }
  });

  it('a winner that rejects OKB is credited and withdraws later', async () => {
    const r = await (await ethers.getContractFactory('Rejecter')).deploy();
    await createNative(1, 1000n);
    await r.enter(await lw.getAddress(), 0);
    await lw.close(0); await mine(3);
    await lw.draw(0);
    expect(await lw.owed(ethers.ZeroAddress, await r.getAddress())).to.equal(990n);
    await r.setAccept(true);
    await r.pull(await lw.getAddress());
    expect(await ethers.provider.getBalance(await r.getAddress())).to.equal(990n);
    expect(await lw.owed(ethers.ZeroAddress, await r.getAddress())).to.equal(0n);
  });

  it('USDT-style ERC-20 prizes (no return value)', async () => {
    await usdt.mint(host.address, 10_000_000n);
    await usdt.approve(await lw.getAddress(), 10_000_000n);
    const t = (await now()) + 60;
    await reverts(lw.create(await usdt.getAddress(), 10_000_000n, 2, t, 'USDT', '', { value: 1 }), 'BadParams');
    await lw.create(await usdt.getAddress(), 10_000_000n, 2, t, 'USDT', '');
    await lw.connect(a).enter(0); await lw.connect(b).enter(0);
    await lw.close(0); await mine(3);
    await lw.draw(0); await lw.draw(0);
    expect(await usdt.balanceOf(a.address)).to.equal(4_950_000n);
    expect(await usdt.balanceOf(b.address)).to.equal(4_950_000n);
    expect(await usdt.balanceOf(fees.address)).to.equal(100_000n);
  });

  it('circuitInput packs seed (24 bits) and pool (16 bits) LSB-first', async () => {
    expect(await lw.circuitInput(0x123456, 0xabcd)).to.equal('0x563412cdab');
  });
});
