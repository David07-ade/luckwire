// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// Stands in for TapeOut's circuits contract: DRAW = seed mod n.
contract MockCircuits {
    uint8 public mode; // 0 = correct, 1 = wrong answer, 2 = revert
    function setMode(uint8 m) external { mode = m; }
    function eval(uint256, bytes calldata x) external view returns (bytes memory) {
        require(mode != 2, "broken");
        uint256 v;
        for (uint256 i; i < 5; ++i) v |= uint256(uint8(x[i])) << (8 * i);
        uint256 seed = v & 0xffffff;
        uint256 n = (v >> 24) & 0xffff;
        uint256 o = seed % n;
        if (mode == 1) o = (o + 1) % n;
        return abi.encodePacked(uint8(o), uint8(o >> 8));
    }
}

/// USDT-style token: transfer/transferFrom return nothing.
contract MockUSDT {
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;
    function mint(address to, uint256 a) external { balanceOf[to] += a; }
    function approve(address s, uint256 a) external { allowance[msg.sender][s] = a; }
    function transfer(address to, uint256 a) external { balanceOf[msg.sender] -= a; balanceOf[to] += a; }
    function transferFrom(address f, address to, uint256 a) external {
        allowance[f][msg.sender] -= a; balanceOf[f] -= a; balanceOf[to] += a;
    }
}

/// A winner that refuses native payments until told otherwise.
contract Rejecter {
    bool public accept;
    function setAccept(bool a) external { accept = a; }
    function enter(address lw, uint256 id) external {
        (bool ok,) = lw.call(abi.encodeWithSignature("enter(uint256)", id));
        require(ok, "enter");
    }
    function pull(address lw) external {
        (bool ok,) = lw.call(abi.encodeWithSignature("withdraw(address)", address(0)));
        require(ok, "pull");
    }
    receive() external payable { require(accept, "no"); }
}
