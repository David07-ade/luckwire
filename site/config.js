// Filled in after the mainnet deploy. config.local.js (git-ignored) may override for local testing.
window.LUCKWIRE = {
  chainId: 196,
  chainName: 'X Layer',
  rpc: 'https://rpc.xlayer.tech',
  explorer: 'https://www.oklink.com/xlayer',
  luckwire: '', // Luckwire contract
  circuits: '', // TapeOut circuits contract of the Luckwire CPU
  stepCircuitId: 1,
  drawCircuitId: 2,
  tokens: [
    { symbol: 'OKB', address: '0x0000000000000000000000000000000000000000', decimals: 18 },
    { symbol: 'USD₮0', address: '0x779Ded0c9e1022225f8E0630b35a9b54bE713736', decimals: 6 },
    { symbol: 'USDC', address: '0x74b7F16337b8972027F6196A17a631aC6dE26d22', decimals: 6 },
  ],
};
