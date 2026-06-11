// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * Intentionally flawed demo contract: a "launchpad vault" written as if it
 * were deploying to Ethereum L1, then ported to Mantle unchanged.
 * Every flaw below is caught by mantle-proof-auditor.
 */
contract LaunchpadVault {
    // mantle-007: 4 slots declared, 2 possible
    struct Position {
        bool active;        // 1 byte  -> slot 0
        uint256 amount;     // 32 bytes -> slot 1
        address owner;      // 20 bytes -> slot 2
        uint64 unlockAt;    // 8 bytes  -> slot 2? no: 20+8 fits, but bool above wastes
        uint8 tier;         // 1 byte
    }

    mapping(address => Position) public positions;
    address payable public treasury;
    uint256 public launchBlock;

    constructor(address payable _treasury) {
        treasury = _treasury;
        launchBlock = block.number;
    }

    // mantle-005: ETH-denominated price ported to Mantle (msg.value is MNT!)
    function mint() external payable {
        require(msg.value == 0.05 ether, "price: 0.05");
        positions[msg.sender] = Position(true, msg.value, msg.sender, uint64(block.timestamp + 7 days), 1);
    }

    // mantle-002: tx.origin auth — breaks for smart accounts / AI agent wallets
    function adminSweep() external {
        require(tx.origin == treasury, "not admin");
        // mantle-001: .transfer() relies on 2300 gas stipend
        treasury.transfer(address(this).balance);
    }

    // mantle-003: block.number used as a clock (L2 cadence != 12s)
    function isMature(address user) external view returns (bool) {
        return block.number > launchBlock + 50400; // "7 days" of L1 blocks
    }

    // mantle-006: heavy calldata — string metadata inflates Mantle DA fee
    function registerProject(
        string calldata name,
        string calldata description,
        string calldata logoUri,
        address token,
        uint256 hardCap,
        uint256 softCap,
        uint256 startTime,
        uint256 endTime
    ) external {
        // ...
    }

    // mantle-004: selfdestruct for "shutdown"
    function shutdown() external {
        require(tx.origin == treasury, "not admin");
        selfdestruct(treasury);
    }

    receive() external payable {}
}
