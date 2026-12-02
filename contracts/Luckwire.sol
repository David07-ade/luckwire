// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// TapeOut circuits contract (ERC-721 netlists on X Layer).
interface ICircuits {
    function eval(uint256 id, bytes calldata inputs) external view returns (bytes memory);
}

interface IERC20 {
    function balanceOf(address) external view returns (uint256);
}

/// @title Luckwire — provably fair giveaways on X Layer.
/// @notice A host locks the prize up front. When entries close, the winner is
/// picked by a TapeOut circuit (seed mod entries, built from NAND gates) fed
/// with a block hash nobody knew while entries were open. Winners are paid
/// automatically. Every input and output is stored so anyone can re-run the
/// circuit and check the result.
contract Luckwire {
    // ---- config -----------------------------------------------------------
    ICircuits public immutable circuits; // TapeOut circuits contract (our CPU)
    uint256 public immutable drawCircuitId; // DRAW circuit: seed[24], n[16] -> n[16]
    uint256 public constant MAX_ENTRIES = 65_535;
    uint256 public constant MAX_WINNERS = 20;
    uint256 public constant MAX_FEE_BPS = 500; // 5%
    uint256 public constant DRAW_DELAY = 2; // blocks between close and the seed block
    /// The DRAW circuit evaluates ~5,160 NAND gates (~13.9M gas). Requiring this
    /// much gas stops anyone from starving the circuit call to force the fallback.
    uint256 public constant MIN_DRAW_GAS = 14_200_000;

    address public owner;
    address public feeRecipient;
    uint16 public feeBps; // applies to giveaways created after a change

    // ---- giveaways --------------------------------------------------------
    enum Status { Open, Closed, Done, Cancelled }

    struct Giveaway {
        address host;
        address token; // address(0) = native OKB
        uint128 prize; // total prize, net of any token transfer tax
        uint64 closesAt; // unix seconds
        uint64 seedBlock; // set at close; its hash is the entropy
        uint16 fee; // fee bps snapshotted at creation
        uint8 winnersWanted;
        Status status;
        bytes32 entriesHash; // running keccak over every entrant, in order
        string title;
        string link; // the X post
    }

    struct Pick {
        address winner;
        uint32 position; // index into entrants
        uint24 seed; // circuit input
        uint16 pool; // circuit input n (entries still in the pool)
        uint16 output; // circuit output = seed mod pool
        bool circuitVerified; // TapeOut eval returned exactly this output
        uint128 amount; // paid to the winner
    }

    Giveaway[] internal _g;
    mapping(uint256 => address[]) internal _entrants;
    mapping(uint256 => mapping(address => bool)) public entered;
    mapping(uint256 => Pick[]) internal _picks;
    // sparse Fisher-Yates: virtual swap table so entrants[] stays intact
    mapping(uint256 => mapping(uint256 => uint256)) internal _swap;
    // payouts that could not be pushed (e.g. a contract winner that reverts)
    mapping(address => mapping(address => uint256)) public owed; // token => user => amount

    uint256 private _lock = 1;

    event Created(uint256 indexed id, address indexed host, address token, uint256 prize, uint8 winners, uint64 closesAt, string title, string link);
    event Entered(uint256 indexed id, address indexed entrant, uint256 count);
    event Closed(uint256 indexed id, uint64 seedBlock, uint256 entries, bytes32 entriesHash);
    event Rearmed(uint256 indexed id, uint64 seedBlock);
    event Drawn(uint256 indexed id, uint256 indexed k, address indexed winner, uint256 position, uint256 seed, uint256 pool, uint256 output, uint256 amount, uint256 fee);
    event Cancelled(uint256 indexed id);
    event CircuitFallback(uint256 indexed id, uint256 k);
    event Owed(address indexed token, address indexed to, uint256 amount);

    error NotHost();
    error NotOwner();
    error BadParams();
    error WrongStatus();
    error TooEarly();
    error EntriesClosed();
    error Full();
    error AlreadyEntered();
    error TransferFailed();
    error Reentrancy();
    error LowGas();

    modifier nonReentrant() {
        if (_lock != 1) revert Reentrancy();
        _lock = 2;
        _;
        _lock = 1;
    }

    constructor(address circuits_, uint256 drawCircuitId_, address feeRecipient_, uint16 feeBps_) {
        if (feeBps_ > MAX_FEE_BPS) revert BadParams();
        circuits = ICircuits(circuits_);
        drawCircuitId = drawCircuitId_;
        owner = msg.sender;
        feeRecipient = feeRecipient_;
        feeBps = feeBps_;
    }

    // ---- host -------------------------------------------------------------

    /// Lock a prize and open a giveaway. For native OKB send the prize as value;
    /// for an ERC-20 approve this contract first and pass the amount.
    function create(address token, uint256 amount, uint8 winners, uint64 closesAt, string calldata title, string calldata link)
        external payable nonReentrant returns (uint256 id)
    {
        if (winners == 0 || winners > MAX_WINNERS || closesAt <= block.timestamp) revert BadParams();
        if (bytes(title).length > 120 || bytes(link).length > 200) revert BadParams();
        uint256 prize;
        if (token == address(0)) {
            if (msg.value == 0 || amount != msg.value) revert BadParams();
            prize = msg.value;
        } else {
            if (msg.value != 0 || amount == 0) revert BadParams();
            uint256 before = IERC20(token).balanceOf(address(this));
            _call(token, abi.encodeWithSelector(0x23b872dd, msg.sender, address(this), amount)); // transferFrom
            prize = IERC20(token).balanceOf(address(this)) - before;
        }
        if (prize < winners || prize > type(uint128).max) revert BadParams();

        id = _g.length;
        Giveaway storage g = _g.push();
        g.host = msg.sender;
        g.token = token;
        g.prize = uint128(prize);
        g.closesAt = closesAt;
        g.fee = feeBps;
        g.winnersWanted = winners;
        emit Created(id, msg.sender, token, prize, winners, closesAt, title, link);
        g.title = title;
        g.link = link;
    }

    /// Host adds entrants collected elsewhere (e.g. wallets from X replies).
    /// Duplicates are skipped. Only while entries are open.
    function addEntries(uint256 id, address[] calldata who) external {
        Giveaway storage g = _open(id);
        if (msg.sender != g.host) revert NotHost();
        for (uint256 i; i < who.length; ++i) {
            if (who[i] != address(0) && !entered[id][who[i]]) _add(id, g, who[i]);
        }
    }

    /// Host may cancel and take the prize back only while nobody has entered.
    function cancel(uint256 id) external nonReentrant {
        Giveaway storage g = _g[id];
        if (msg.sender != g.host) revert NotHost();
        if (g.status != Status.Open || _entrants[id].length != 0) revert WrongStatus();
        _refund(id, g);
    }

    // ---- entrants ---------------------------------------------------------

    function enter(uint256 id) external {
        Giveaway storage g = _open(id);
        if (entered[id][msg.sender]) revert AlreadyEntered();
        _add(id, g, msg.sender);
    }

    // ---- anyone -----------------------------------------------------------

    /// After closesAt, anyone may close. The host may close early.
    /// Picks a seed block in the future, so the entropy is unknown at close.
    function close(uint256 id) public nonReentrant {
        Giveaway storage g = _g[id];
        if (g.status != Status.Open) revert WrongStatus();
        if (block.timestamp < g.closesAt && msg.sender != g.host) revert TooEarly();
        uint256 n = _entrants[id].length;
        if (n == 0) { _refund(id, g); return; }
        if (n < g.winnersWanted) g.winnersWanted = uint8(n);
        g.status = Status.Closed;
        g.seedBlock = uint64(block.number + DRAW_DELAY);
        emit Closed(id, g.seedBlock, n, g.entriesHash);
    }

    /// Picks the next winner with the TapeOut DRAW circuit and pays them.
    /// One winner per call (each eval runs ~5,000 NAND gates). Anyone may call.
    function draw(uint256 id) external nonReentrant returns (address winner) {
        Giveaway storage g = _g[id];
        if (g.status != Status.Closed) revert WrongStatus();
        if (block.number <= g.seedBlock) revert TooEarly();
        bytes32 bh = blockhash(g.seedBlock);
        if (bh == bytes32(0)) {
            // seed block is older than 256 blocks: pick a fresh future one
            g.seedBlock = uint64(block.number + DRAW_DELAY);
            emit Rearmed(id, g.seedBlock);
            return address(0);
        }
        uint256 k = _picks[id].length;
        uint256 n = _entrants[id].length;
        uint256 pool = n - k;
        uint24 seed = uint24(uint256(keccak256(abi.encode(bh, id, k, g.entriesHash))));

        // The TapeOut circuit is the rule. Solidity re-derives it as a guard so a
        // broken or upgraded circuit can never strand a prize.
        if (gasleft() < MIN_DRAW_GAS) revert LowGas();
        uint256 out = seed % pool;
        bool verified = _runCircuit(seed, pool) == out;
        if (!verified) emit CircuitFallback(id, k);

        // sparse Fisher-Yates without replacement
        uint256 position = _at(id, out);
        _swap[id][out] = _at(id, pool - 1) + 1;
        winner = _entrants[id][position];

        uint256 share = g.prize / g.winnersWanted;
        if (k == g.winnersWanted - 1) share = g.prize - share * k; // last winner takes the dust
        uint256 fee = (share * g.fee) / 10_000;
        uint256 amount = share - fee;

        _picks[id].push(Pick(winner, uint32(position), seed, uint16(pool), uint16(out), verified, uint128(amount)));
        if (k + 1 == g.winnersWanted) g.status = Status.Done;
        emit Drawn(id, k, winner, position, seed, pool, out, amount, fee);

        _pay(g.token, winner, amount);
        if (fee != 0) _pay(g.token, feeRecipient, fee);
    }

    /// Pull a payout that could not be pushed.
    function withdraw(address token) external nonReentrant {
        uint256 a = owed[token][msg.sender];
        owed[token][msg.sender] = 0;
        _send(token, msg.sender, a, true);
    }

    // ---- views ------------------------------------------------------------

    function count() external view returns (uint256) { return _g.length; }

    function giveaway(uint256 id) external view returns (Giveaway memory g, uint256 entries, uint256 drawn) {
        return (_g[id], _entrants[id].length, _picks[id].length);
    }

    function entrants(uint256 id, uint256 from, uint256 max) external view returns (address[] memory out) {
        address[] storage e = _entrants[id];
        if (from >= e.length) return out;
        uint256 to = from + max > e.length ? e.length : from + max;
        out = new address[](to - from);
        for (uint256 i = from; i < to; ++i) out[i - from] = e[i];
    }

    function picks(uint256 id) external view returns (Pick[] memory) { return _picks[id]; }

    /// The exact bytes fed to the TapeOut circuit, for independent re-checks:
    /// circuits.eval(drawCircuitId, circuitInput(seed, pool)).
    function circuitInput(uint256 seed, uint256 pool) public pure returns (bytes memory) {
        uint256 v = (seed & 0xffffff) | ((pool & 0xffff) << 24); // LSB-first bit packing
        return abi.encodePacked(uint8(v), uint8(v >> 8), uint8(v >> 16), uint8(v >> 24), uint8(v >> 32));
    }

    // ---- owner ------------------------------------------------------------

    function setFee(address recipient, uint16 bps) external {
        if (msg.sender != owner) revert NotOwner();
        if (bps > MAX_FEE_BPS) revert BadParams();
        feeRecipient = recipient;
        feeBps = bps;
    }

    function transferOwnership(address to) external {
        if (msg.sender != owner) revert NotOwner();
        owner = to;
    }

    // ---- internal ---------------------------------------------------------

    function _open(uint256 id) internal view returns (Giveaway storage g) {
        g = _g[id];
        if (g.status != Status.Open || block.timestamp >= g.closesAt) revert EntriesClosed();
    }

    function _add(uint256 id, Giveaway storage g, address who) internal {
        uint256 n = _entrants[id].length;
        if (n >= MAX_ENTRIES) revert Full();
        entered[id][who] = true;
        _entrants[id].push(who);
        g.entriesHash = keccak256(abi.encode(g.entriesHash, who));
        emit Entered(id, who, n + 1);
    }

    function _at(uint256 id, uint256 i) internal view returns (uint256) {
        uint256 v = _swap[id][i];
        return v == 0 ? i : v - 1;
    }

    /// Returns the circuit output, or type(uint256).max if the call failed.
    function _runCircuit(uint24 seed, uint256 pool) internal view returns (uint256) {
        try circuits.eval(drawCircuitId, circuitInput(seed, pool)) returns (bytes memory o) {
            if (o.length < 2) return type(uint256).max;
            return uint256(uint8(o[0])) | (uint256(uint8(o[1])) << 8);
        } catch {
            return type(uint256).max;
        }
    }

    function _refund(uint256 id, Giveaway storage g) internal {
        g.status = Status.Cancelled;
        emit Cancelled(id);
        _pay(g.token, g.host, g.prize);
    }

    function _pay(address token, address to, uint256 a) internal {
        if (a != 0) _send(token, to, a, false);
    }

    function _send(address token, address to, uint256 a, bool strict) internal {
        bool ok;
        if (token == address(0)) {
            (ok,) = to.call{value: a, gas: strict ? gasleft() : 50_000}("");
        } else {
            (bool s, bytes memory r) = token.call(abi.encodeWithSelector(0xa9059cbb, to, a)); // transfer
            ok = s && (r.length == 0 || abi.decode(r, (bool)));
        }
        if (!ok) {
            if (strict) revert TransferFailed();
            owed[token][to] += a;
            emit Owed(token, to, a);
        }
    }

    function _call(address token, bytes memory data) internal {
        (bool s, bytes memory r) = token.call(data);
        if (!s || (r.length != 0 && !abi.decode(r, (bool)))) revert TransferFailed();
    }
}
