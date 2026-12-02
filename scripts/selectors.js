const { ethers } = require('ethers');
const addr = process.argv[2];
(async () => {
  const p = new ethers.JsonRpcProvider('https://rpc.xlayer.tech', 196, { staticNetwork: true });
  const code = await p.getCode(addr);
  const b = Buffer.from(code.slice(2), 'hex');
  const sels = new Set();
  for (let i = 0; i < b.length - 5; i++) if (b[i] === 0x63) { sels.add(b.slice(i + 1, i + 5).toString('hex')); }
  console.log('size', b.length, 'selectors', [...sels].join(' '));
})();
