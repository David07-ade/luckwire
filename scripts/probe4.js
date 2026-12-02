const { ethers } = require('ethers');
(async () => {
  const p = new ethers.JsonRpcProvider('https://rpc.xlayer.tech', 196, { staticNetwork: true });
  for (const a of ['0x2CcF8aa17F5DF9Fb5D51C9de12135a913fF29f7A','0x360E68faCcca8cA495c1B759Fd9EEe466db9FB32','0x58eaD5b41Cfd3627791D439402dd65571c286484']) {
    const c = new ethers.Contract(a, ['function token0() view returns (address)','function token1() view returns (address)','function getReserves() view returns (uint112,uint112,uint32)','function slot0() view returns (uint160,int24,uint16,uint16,uint16,uint8,bool)','function fee() view returns (uint24)'], p);
    try {
      const t0 = await c.token0(), t1 = await c.token1();
      const sym = async (t) => { try { const e = new ethers.Contract(t, ['function symbol() view returns (string)','function decimals() view returns (uint8)'], p); return [await e.symbol(), await e.decimals()]; } catch { return ['?', 18]; } };
      const s0 = await sym(t0), s1 = await sym(t1);
      let info = '';
      try { const r = await c.getReserves(); info = `v2 reserves ${ethers.formatUnits(r[0], s0[1])} ${s0[0]} / ${ethers.formatUnits(r[1], s1[1])} ${s1[0]}`; }
      catch { const s = await c.slot0(); const px = (Number(s[0]) / 2 ** 96) ** 2 * 10 ** (Number(s0[1]) - Number(s1[1])); info = `v3 fee ${await c.fee()} price ${px} ${s1[0]} per ${s0[0]}`; }
      console.log(a, s0[0], s1[0], info);
    } catch (e) { console.log(a, 'not a pool'); }
  }
})();
