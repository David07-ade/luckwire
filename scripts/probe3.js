const { ethers } = require('ethers');
(async () => {
  const p = new ethers.JsonRpcProvider('https://rpc.xlayer.tech', 196, { staticNetwork: true });
  const BEM = '0x60e62Efa9405d6873C5deaBD4E6CC91c25363952';
  const t = new ethers.Contract(BEM, ['function balanceOf(address) view returns (uint256)','event Transfer(address indexed from, address indexed to, uint256 value)'], p);
  const head = await p.getBlockNumber();
  const holders = new Map();
  // scan recent windows of 100 blocks for BEM transfers
  for (let i = 0; i < 60 && holders.size < 15; i++) {
    const to = head - i * 100;
    const logs = await p.getLogs({ address: BEM, fromBlock: to - 99, toBlock: to }).catch(() => []);
    for (const l of logs) { const e = t.interface.parseLog(l); if (!e) { console.log("other log", l.topics[0]); continue; } holders.set(e.args.to, 1); holders.set(e.args.from, 1); }
  }
  for (const h of holders.keys()) { const b = await t.balanceOf(h); if (b > 0n) console.log(h, ethers.formatUnits(b, 8), (await p.getCode(h)).length > 2 ? 'contract' : 'eoa'); }
  console.log('scanned to', head);
})();
