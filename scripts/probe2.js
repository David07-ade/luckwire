const { ethers } = require('ethers');
const { FACTORY } = require('../circuits/tapeout');
(async () => {
  const p = new ethers.JsonRpcProvider('https://rpc.xlayer.tech', 196, { staticNetwork: true });
  const f = new ethers.Contract(FACTORY, ['function bem() view returns (address)','function deployFee() view returns (uint256)','function protocolFee() view returns (uint256)','function MAX_MINT_PRICE() view returns (uint256)','function MAX_DEPLOY_FEE() view returns (uint256)','function MAX_PROTOCOL_FEE() view returns (uint256)','function cpus(uint256) view returns (address)','function cpuCount() view returns (uint256)'], p);
  const bem = await f.bem();
  const t = new ethers.Contract(bem, ['function decimals() view returns (uint8)','function symbol() view returns (string)','function totalSupply() view returns (uint256)'], p);
  console.log('bem', bem, await t.symbol(), await t.decimals(), ethers.formatUnits(await t.totalSupply(), await t.decimals()));
  for (const k of ['deployFee','protocolFee','MAX_MINT_PRICE','MAX_DEPLOY_FEE','MAX_PROTOCOL_FEE']) console.log(k, (await f[k]()).toString());
  const n = await f.cpuCount();
  const last = await f.cpus(n - 1n);
  const c = new ethers.Contract(last, ['function TAPEOUT_FEE() view returns (uint256)','function transistors() view returns (address)','function nextId() view returns (uint256)'], p);
  console.log('last cpu circuits', last, 'TAPEOUT_FEE', (await c.TAPEOUT_FEE()).toString(), 'nextId', await c.nextId());
  const tr = new ethers.Contract(await c.transistors(), ['function mintPrice() view returns (uint256)','function protocolFee() view returns (uint256)','function supplyCap() view returns (uint256)','function minted() view returns (uint256)','function creator() view returns (address)'], p);
  console.log('transistors', await c.transistors(), 'mintPrice', (await tr.mintPrice()).toString(), 'pfee', (await tr.protocolFee()).toString(), 'cap', await tr.supplyCap(), 'minted', await tr.minted(), 'creator', await tr.creator());
  for (const [a,label] of [['0x1059Ad62cAbB6a6925bb65aA617300556c60A51B','tbeacon'],['0xf70d1ed4f62CF3780157B0b421b7E2F45bD0991C','cbeacon']]) {
    const b = new ethers.Contract(a, ['function implementation() view returns (address)'], p); console.log(label, await b.implementation());
  }
})();
