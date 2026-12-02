// Filled in after the mainnet deploy. config.local.js (git-ignored) may override for local testing.
window.LUCKWIRE = {
  chainId: 196,
  chainName: 'X Layer',
  rpc: 'https://rpc.xlayer.tech',
  rpcFallbacks: ['https://xlayerrpc.okx.com'], // used only after the primary fails
  explorer: 'https://www.oklink.com/xlayer',
  luckwire: '0xa26AfF69c0f1b978A8aa00F40c57AfE5ca5CbF83', // Luckwire contract
  circuits: '0x4Cf4eDeA8d17635dE3289AfE6D32E884Cea93937', // TapeOut circuits contract of the Luckwire CPU
  stepCircuitId: 1,
  drawCircuitId: 2,
  tokens: [
    { symbol: 'OKB', address: '0x0000000000000000000000000000000000000000', decimals: 18 },
    { symbol: 'USD₮0', address: '0x779Ded0c9e1022225f8E0630b35a9b54bE713736', decimals: 6 },
    { symbol: 'USDC', address: '0x74b7F16337b8972027F6196A17a631aC6dE26d22', decimals: 6 },
  ],
};
// localhost only: config.local.js may set window.LUCKWIRE_LOCAL = { ... } to point at a fork
if (window.LUCKWIRE_LOCAL) Object.assign(window.LUCKWIRE, window.LUCKWIRE_LOCAL);
