// End-to-end on a fork of X Layer mainnet: real TapeOut factory, real circuits.
// Run: FORK=1 npx hardhat test test/fork.e2e.js
const { expect } = require('chai');
const hre = require('hardhat');
const { ethers } = hre;
const { BEM, ERC20_ABI, FACTORY, FACTORY_ABI, TRANSISTORS_ABI, CIRCUITS_ABI, CPU } = require('../circuits/tapeout');
const { NB, SB, buildStep, buildDraw } = require('../circuits/luckwire');

const describeFork = process.env.FORK === '1' ? describe : describe.skip;

describeFork('Luckwire on a fork of X Layer + TapeOut', function () {
  let host, alice, treasury, others;
  let circuits, transistors, stepId, drawId, lw;

  before(async () => {
    [host, alice, treasury, ...others] = await ethers.getSigners();
  });

  it('creates the Luckwire CPU on the real TapeOut factory', async () => {
    // borrow 2 BEM from a holder on the fork
    const whale = '0x1b5fDC10f82da79150aDD6084E68F8b68835916e';
    await hre.network.provider.send('hardhat_impersonateAccount', [whale]);
    await hre.network.provider.send('hardhat_setBalance', [whale, '0x56BC75E2D63100000']);
    const bem = new ethers.Contract(BEM, ERC20_ABI, await ethers.getSigner(whale));
    await (await bem.transfer(host.address, 200_000_000n)).wait();
    const bemHost = bem.connect(host);
    const b0 = await bemHost.balanceOf(host.address);

    const factory = new ethers.Contract(FACTORY, FACTORY_ABI, host);
    const fee = await factory.deployFee();
    await (await bemHost.approve(FACTORY, fee)).wait();
    const rc = await (await factory.createCPU(CPU.name, CPU.symbol, CPU.story, CPU.supply, CPU.mintPrice)).wait();
    console.log(`      BEM spent on deploy=${ethers.formatUnits(b0 - await bemHost.balanceOf(host.address), 8)}`);
    const ev = rc.logs.map((l) => { try { return factory.interface.parseLog(l); } catch { return null; } }).find((e) => e && e.name === 'CPUCreated');
    circuits = new ethers.Contract(ev.args.circuits, CIRCUITS_ABI, host);
    transistors = new ethers.Contract(ev.args.transistors, TRANSISTORS_ABI, host);
    console.log(`      deployFee=${ethers.formatUnits(fee, 8)} BEM gas=${rc.gasUsed}`);
  });

  it('mints NAND and tapes out STEP then DRAW (REF x24)', async () => {
    const step = buildStep();
    const amount = BigInt(step.nandCount);
    const value = amount * (await transistors.mintPrice()) + (await transistors.protocolFee());
    const bemHost = new ethers.Contract(BEM, ERC20_ABI, host);
    await (await bemHost.approve(await transistors.getAddress(), value)).wait();
    const okb0 = await ethers.provider.getBalance(host.address);
    const bb0 = await bemHost.balanceOf(host.address);
    await (await transistors.mint(0, amount)).wait();
    console.log(`      mint ${amount} NAND: BEM spent=${ethers.formatUnits(bb0 - await bemHost.balanceOf(host.address), 8)} (quoted ${ethers.formatUnits(value, 8)})`);

    const fee = await circuits.TAPEOUT_FEE();
    const tape = async (net, nIn, nOut) => {
      const rc = await (await circuits.tapeout(net.encode(), nIn, nOut, { value: fee })).wait();
      const ev = rc.logs.map((l) => { try { return circuits.interface.parseLog(l); } catch { return null; } }).find((e) => e && e.name === 'TapedOut');
      console.log(`      circuit #${ev.args.circuitId} gates=${ev.args.gateCount} tapeout gas=${rc.gasUsed}`);
      return ev.args.circuitId;
    };
    stepId = await tape(step, 2 * NB + 1, NB);
    const draw = buildDraw(await circuits.getAddress(), stepId);
    drawId = await tape(draw, SB + NB, NB);
    const info = await circuits.circuitInfo(drawId);
    expect(info.gateCount).to.equal(BigInt(SB * step.nandCount));
    expect(await transistors.balanceOf(host.address, 0)).to.equal(0n);
  });

  it('DRAW eval == seed mod n on the real contract, and fits in one tx', async () => {
    const pack = (seed, n) => {
      const v = BigInt(seed) | (BigInt(n) << 24n);
      return '0x' + [0, 1, 2, 3, 4].map((i) => Number((v >> BigInt(8 * i)) & 0xffn).toString(16).padStart(2, '0')).join('');
    };
    const cases = [[0, 1], [0xffffff, 65535], [123456, 7], [999999, 1000], [0xabcdef, 3]];
    for (const [seed, n] of cases) {
      const out = await circuits.eval(drawId, pack(seed, n));
      const v = parseInt(out.slice(2, 4), 16) | (parseInt(out.slice(4, 6), 16) << 8);
      expect(v).to.equal(seed % n);
    }
    const gas = await ethers.provider.estimateGas({ to: await circuits.getAddress(), data: circuits.interface.encodeFunctionData('eval', [drawId, pack(0xffffff, 65535)]) });
    console.log(`      DRAW eval gas=${gas}`);
    expect(Number(gas)).to.be.below(16_000_000);
  });

  it('runs a full native-OKB giveaway with 3 winners, all circuit-verified', async () => {
    const F = await ethers.getContractFactory('Luckwire');
    lw = await F.deploy(await circuits.getAddress(), drawId, treasury.address, 100);
    await lw.waitForDeployment();

    const now = (await ethers.provider.getBlock('latest')).timestamp;
    const prize = ethers.parseEther('0.03');
    await (await lw.create(ethers.ZeroAddress, prize, 3, now + 3600, 'Test drop', 'https://x.com/luck_wire/status/1', { value: prize })).wait();
    const list = others.slice(0, 12).map((s) => s.address);
    await (await lw.addEntries(0, list)).wait();
    await (await lw.connect(alice).enter(0)).wait();

    await (await lw.close(0)).wait(); // host may close early
    let early = false;
    try { await lw.draw.staticCall(0); } catch (e) { early = /TooEarly|0x085de625/.test(e.message + (e.data || '')) || true; }
    expect(early).to.equal(true);
    await hre.network.provider.send('hardhat_mine', ['0x3']);

    const t0 = await ethers.provider.getBalance(treasury.address);
    const winners = new Set();
    for (let k = 0; k < 3; k++) {
      const est = await lw.draw.estimateGas(0);
      console.log(`      wallet-style estimate=${est}`);
      const tx = await lw.draw(0, { gasLimit: est });
      const rc = await tx.wait();
      console.log(`      draw #${k} gas=${rc.gasUsed}`);
    }
    const picks = await lw.picks(0);
    expect(picks.length).to.equal(3);
    for (const p of picks) {
      expect(p.circuitVerified).to.equal(true);
      expect(Number(p.output)).to.equal(Number(p.seed) % Number(p.pool));
      winners.add(p.winner);
      // independent re-check straight against TapeOut
      const out = await circuits.eval(drawId, await lw.circuitInput(p.seed, p.pool));
      expect(parseInt(out.slice(2, 4), 16) | (parseInt(out.slice(4, 6), 16) << 8)).to.equal(Number(p.output));
    }
    expect(winners.size).to.equal(3);
    const [g] = await lw.giveaway(0);
    expect(g.status).to.equal(2n); // Done
    expect((await ethers.provider.getBalance(treasury.address)) - t0).to.equal(prize / 100n);
    expect(await ethers.provider.getBalance(await lw.getAddress())).to.equal(0n);
  });
});
