require('@nomicfoundation/hardhat-ethers');
const FORK = process.env.FORK === '1';
module.exports = {
  solidity: { version: '0.8.24', settings: { optimizer: { enabled: true, runs: 200 }, evmVersion: 'cancun' } },
  networks: {
    hardhat: {
      hardfork: 'cancun',
      chainId: FORK ? 196 : 31337,
      chains: { 196: { hardforkHistory: { cancun: 0 } } },
      ...(FORK ? { forking: { url: 'https://rpc.xlayer.tech' } } : {}),
      blockGasLimit: 210_000_000,
      // DEMO=1: a node that mines a block every second, like X Layer (for recording the demo)
      ...(process.env.DEMO === '1' ? { mining: { auto: true, interval: 1000 } } : {}),
    },
  },
  mocha: { timeout: 600000 },
};
