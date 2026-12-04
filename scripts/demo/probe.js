// Probe the local X Layer fork: is the real Luckwire contract there, and does the
// TapeOut DRAW circuit answer? The first circuit call warms the fork's state cache.
const { ethers } = require('ethers');
global.window = {}; require('../../site/config.js'); const C = window.LUCKWIRE;
const RPC = process.env.RPC || 'http://127.0.0.1:8545';
(async () => {
  const p = new ethers.JsonRpcProvider(RPC, undefined, { staticNetwork: true });
  const net = await p.getNetwork();
  const code = await p.getCode(C.luckwire);
  const lw = new ethers.Contract(C.luckwire, ['function count() view returns (uint256)', 'function circuitInput(uint256,uint256) pure returns (bytes)', 'function owner() view returns (address)', 'function drawCircuitId() view returns (uint256)', 'function circuits() view returns (address)'], p);
  const cir = new ethers.Contract(C.circuits, ['function eval(uint256 id, bytes inputs) view returns (bytes)'], p);
  console.log('chain', net.chainId, 'block', await p.getBlockNumber(), 'luckwire code bytes', (code.length - 2) / 2);
  console.log('giveaways on mainnet at fork', await lw.count(), 'owner', await lw.owner(), 'circuit', await lw.drawCircuitId(), await lw.circuits());
  const t0 = Date.now();
  const out = await cir.eval(C.drawCircuitId, await lw.circuitInput(11295915, 14));
  console.log('circuit eval(11295915 mod 14) ->', out, `${Date.now() - t0} ms`);
  const t1 = Date.now();
  await cir.eval(C.drawCircuitId, await lw.circuitInput(5736927, 5));
  console.log('second eval', `${Date.now() - t1} ms`);
})().catch((e) => { console.error(e); process.exit(1); });
