const { ethers } = require('ethers');
const { FACTORY, FACTORY_ABI, CPU } = require('../circuits/tapeout');
(async () => {
  const p = new ethers.JsonRpcProvider('https://rpc.xlayer.tech', 196, { staticNetwork: true });
  const f = new ethers.Contract(FACTORY, [...FACTORY_ABI, 'function protocolFee() view returns (uint256)','function cpuCount() view returns (uint256)'], p);
  const fee = await f.deployFee();
  console.log('deployFee', ethers.formatEther(fee), 'protocolFee', ethers.formatEther(await f.protocolFee()), 'cpuCount', await f.cpuCount());
  const impl = await p.getStorage(FACTORY, '0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc');
  console.log('impl', impl);
  const from = '0x571d447f4f24688eC35Ccf07f1D6993655F6aF15';
  const data = f.interface.encodeFunctionData('createCPU', [CPU.name, CPU.symbol, CPU.story, CPU.supply, CPU.mintPrice]);
  try { console.log('estimate', await p.estimateGas({ from, to: FACTORY, data, value: fee })); } catch (e) { console.log('estimate err', e.shortMessage || e.message, e.data); }
})();
