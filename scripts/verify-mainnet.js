const { ethers } = require('ethers');
const LW = '0xa26AfF69c0f1b978A8aa00F40c57AfE5ca5CbF83', CI = '0x4Cf4eDeA8d17635dE3289AfE6D32E884Cea93937', TR = '0x9a3616b5371f661B9858128A2874d6A203293C24';
(async () => {
  const p = new ethers.JsonRpcProvider('https://rpc.xlayer.tech', 196, { staticNetwork: true });
  const f = new ethers.Contract('0x1f09daefa827f02cbb40967cc91b259763760761', ['function isCPU(address) view returns (bool)'], p);
  const c = new ethers.Contract(CI, ['function circuitInfo(uint256) view returns (uint32,uint32,uint32,uint32)', 'function ownerOf(uint256) view returns (address)', 'function eval(uint256,bytes) view returns (bytes)', 'function name() view returns (string)', 'function transistors() view returns (address)'], p);
  const l = new ethers.Contract(LW, ['function circuits() view returns (address)', 'function drawCircuitId() view returns (uint256)', 'function owner() view returns (address)', 'function feeRecipient() view returns (address)', 'function feeBps() view returns (uint16)', 'function count() view returns (uint256)', 'function MIN_DRAW_GAS() view returns (uint256)'], p);
  const t = new ethers.Contract(TR, ['function minted() view returns (uint256)', 'function supplyCap() view returns (uint256)', 'function creator() view returns (address)'], p);
  console.log('code sizes', (await p.getCode(LW)).length / 2 - 1, (await p.getCode(CI)).length / 2 - 1);
  console.log('isCPU', await f.isCPU(CI), 'name', await c.name(), 'transistors match', (await c.transistors()).toLowerCase() === TR.toLowerCase());
  console.log('minted', await t.minted(), 'cap', await t.supplyCap(), 'creator', await t.creator());
  for (const id of [1, 2]) console.log('circuit', id, (await c.circuitInfo(id)).map(Number), 'owner', await c.ownerOf(id));
  console.log('luckwire circuits', await l.circuits(), 'drawId', await l.drawCircuitId(), 'owner', await l.owner(), 'fee', await l.feeBps(), 'to', await l.feeRecipient(), 'count', await l.count(), 'minGas', await l.MIN_DRAW_GAS());
  const pack = (s, n) => { const v = BigInt(s) | (BigInt(n) << 24n); return '0x' + [0, 1, 2, 3, 4].map((i) => Number((v >> BigInt(8 * i)) & 0xffn).toString(16).padStart(2, '0')).join(''); };
  for (const [s, n] of [[16777215, 65535], [123456, 7], [999999, 1000], [8355938, 14]]) { const o = await c.eval(2, pack(s, n)); const v = parseInt(o.slice(2, 4), 16) | (parseInt(o.slice(4, 6), 16) << 8); console.log(`eval(${s} mod ${n}) = ${v}`, v === s % n ? 'ok' : 'WRONG'); }
  const ownerBal = await p.getBalance(await l.owner()); console.log('owner OKB balance', ethers.formatEther(ownerBal));
})().catch((e) => console.log('ERR', e.shortMessage || e.message));
