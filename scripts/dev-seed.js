// Local UI harness: deploys mocks + Luckwire to a running `npx hardhat node`,
// seeds a finished and an open giveaway, writes site/config.local.js.
const hre = require('hardhat');
const fs = require('fs');
const { ethers } = hre;
(async () => {
  const [host, ...rest] = await ethers.getSigners();
  const mc = await (await ethers.getContractFactory('MockCircuits')).deploy();
  const usdt = await (await ethers.getContractFactory('MockUSDT')).deploy();
  const lw = await (await ethers.getContractFactory('Luckwire')).deploy(await mc.getAddress(), 2, rest[18].address, 100);
  const now = async () => (await ethers.provider.getBlock('latest')).timestamp;
  await (await lw.create(ethers.ZeroAddress, ethers.parseEther('0.05'), 2, (await now()) + 600, 'Launch week drop: 0.05 OKB for 2 followers', 'https://x.com/luck_wire/status/1', { value: ethers.parseEther('0.05') })).wait();
  await (await lw.addEntries(0, rest.slice(0, 14).map((s) => s.address))).wait();
  await (await lw.close(0)).wait();
  await hre.network.provider.send('hardhat_mine', ['0x3']);
  await (await lw.draw(0)).wait(); await (await lw.draw(0)).wait();
  await usdt.mint(host.address, 100_000_000n); await usdt.approve(await lw.getAddress(), 10_000_000n);
  await (await lw.create(await usdt.getAddress(), 10_000_000n, 1, (await now()) + 86400, '10 USD₮0 for one person who reposts', '')).wait();
  await (await lw.addEntries(1, rest.slice(0, 5).map((s) => s.address))).wait();
  const cfg = `Object.assign(window.LUCKWIRE, ${JSON.stringify({ chainId: 31337, chainName: 'Hardhat', rpc: 'http://127.0.0.1:8545', explorer: 'https://www.oklink.com/xlayer', luckwire: await lw.getAddress(), circuits: await mc.getAddress(), drawCircuitId: 2 })});
window.LUCKWIRE.tokens[1] = { symbol: 'USD₮0', address: '${await usdt.getAddress()}', decimals: 6 };`;
  fs.writeFileSync('site/config.local.js', cfg);
  console.log('seeded', await lw.getAddress());
})().catch((e) => { console.error(e); process.exit(1); });
