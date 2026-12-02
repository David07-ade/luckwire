// TapeOut on X Layer (chainId 196): addresses and the ABI fragments Luckwire uses.
const FACTORY = '0x1f09daefa827f02cbb40967cc91b259763760761';
const BEM = '0x60e62Efa9405d6873C5deaBD4E6CC91c25363952'; // 8 decimals; TapeOut deploy/mint fees are paid in BEM
const ERC20_ABI = ['function approve(address,uint256) returns (bool)','function balanceOf(address) view returns (uint256)','function transfer(address,uint256) returns (bool)','function allowance(address,address) view returns (uint256)'];

const FACTORY_ABI = [
  'function createCPU(string name, string symbol, string story, uint256 transistorSupply, uint256 mintPrice) payable returns (address transistors, address circuits)',
  'function deployFee() view returns (uint256)',
  'function bem() view returns (address)',
  'event CPUCreated(address indexed circuits, address indexed transistors, address indexed creator, string name, uint256 supply, uint256 mintPrice)',
];
const TRANSISTORS_ABI = [
  'function mint(uint256 id, uint256 amount) payable',
  'function mintPrice() view returns (uint256)',
  'function protocolFee() view returns (uint256)',
  'function balanceOf(address, uint256) view returns (uint256)',
];
const CIRCUITS_ABI = [
  'function tapeout(bytes nl, uint32 nIn, uint32 nOut) payable returns (uint256 id)',
  'function TAPEOUT_FEE() view returns (uint256)',
  'function eval(uint256 id, bytes inputs) view returns (bytes)',
  'function circuitInfo(uint256 id) view returns (uint32 nIn, uint32 nOut, uint32 nState, uint32 gateCount)',
  'function ownerOf(uint256 id) view returns (address)',
  'event TapedOut(uint256 indexed circuitId, address indexed author, uint32 gateCount, uint32 nState)',
];

// The Luckwire CPU, as it will be created on mainnet.
const CPU = {
  name: 'Luckwire',
  symbol: 'LUCK',
  story: 'Provably fair giveaways. The DRAW circuit picks every Luckwire winner: seed mod entries, built from NAND gates.',
  supply: 100000n,
  mintPrice: 1n, // smallest unit (BEM has 8 decimals)
};

module.exports = { BEM, ERC20_ABI, FACTORY, FACTORY_ABI, TRANSISTORS_ABI, CIRCUITS_ABI, CPU };
