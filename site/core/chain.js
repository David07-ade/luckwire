/* Chain access: ABIs, the monitored read provider, contract handles and the
   circuit call. Everything else talks to X Layer through window.LW. */
(() => {
  'use strict';
  const C = window.LUCKWIRE;
  const { ethers } = window;
  const Fair = window.LWFair;

  const LW_ABI = [
    'function count() view returns (uint256)',
    'function giveaway(uint256) view returns (tuple(address host,address token,uint128 prize,uint64 closesAt,uint64 seedBlock,uint16 fee,uint8 winnersWanted,uint8 status,bytes32 entriesHash,string title,string link) g, uint256 entries, uint256 drawn)',
    'function picks(uint256) view returns (tuple(address winner,uint32 position,uint24 seed,uint16 pool,uint16 output,bool circuitVerified,uint128 amount)[])',
    'function entrants(uint256,uint256,uint256) view returns (address[])',
    'function entered(uint256,address) view returns (bool)',
    'function feeBps() view returns (uint16)',
    'function feeRecipient() view returns (address)',
    'function owner() view returns (address)',
    'function owed(address,address) view returns (uint256)',
    'function circuitInput(uint256,uint256) pure returns (bytes)',
    'function create(address token,uint256 amount,uint8 winners,uint64 closesAt,string title,string link) payable returns (uint256)',
    'function enter(uint256)',
    'function addEntries(uint256,address[])',
    'function close(uint256)',
    'function draw(uint256) returns (address)',
    'function cancel(uint256)',
    'function withdraw(address)',
    'event Created(uint256 indexed id, address indexed host, address token, uint256 prize, uint8 winners, uint64 closesAt, string title, string link)',
    'event Entered(uint256 indexed id, address indexed entrant, uint256 count)',
    'event Closed(uint256 indexed id, uint64 seedBlock, uint256 entries, bytes32 entriesHash)',
    'event Rearmed(uint256 indexed id, uint64 seedBlock)',
    'event Drawn(uint256 indexed id, uint256 indexed k, address indexed winner, uint256 position, uint256 seed, uint256 pool, uint256 output, uint256 amount, uint256 fee)',
    'event Cancelled(uint256 indexed id)',
    'event CircuitFallback(uint256 indexed id, uint256 k)',
    'event Owed(address indexed token, address indexed to, uint256 amount)',
    'error NotHost()', 'error NotOwner()', 'error BadParams()', 'error WrongStatus()', 'error TooEarly()',
    'error EntriesClosed()', 'error Full()', 'error AlreadyEntered()', 'error TransferFailed()', 'error Reentrancy()', 'error LowGas()',
  ];
  const CIRCUITS_ABI = ['function eval(uint256 id, bytes inputs) view returns (bytes)'];
  const ERC20_ABI = ['function approve(address,uint256) returns (bool)', 'function allowance(address,address) view returns (uint256)', 'function balanceOf(address) view returns (uint256)'];

  const urls = [C.rpc, ...(C.rpcFallbacks || [])];
  const read = new window.LWRpc.MonitoredProvider(urls, C.chainId, window.LWMetrics);
  const lwRead = C.luckwire ? new ethers.Contract(C.luckwire, LW_ABI, read) : null;
  const circuitsRead = C.circuits ? new ethers.Contract(C.circuits, CIRCUITS_ABI, read) : null;
  const lwIface = new ethers.Interface(LW_ABI);
  const fair = Fair;

  /** Run the real DRAW circuit (a read). Falls back to local mod, flagged onchain:false. */
  async function runCircuit(seed, pool) {
    if (!circuitsRead) return { out: seed % pool, onchain: false };
    try { return { out: fair.outOf(await circuitsRead.eval(C.drawCircuitId, fair.packInput(seed, pool))), onchain: true }; }
    catch { return { out: seed % pool, onchain: false }; }
  }

  window.LW = { C, ethers, read, lwRead, circuitsRead, lwIface, fair, runCircuit, LW_ABI, ERC20_ABI, coder: ethers.AbiCoder.defaultAbiCoder() };
})();
