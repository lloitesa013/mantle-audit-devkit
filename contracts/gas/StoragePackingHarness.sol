// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * Gas harness for the mantle-007 storage-packing finding.
 *
 * `Unpacked` mirrors the LaunchpadVault.Position layout (bool, uint256, address,
 * uint64, uint8 → 3 slots: the leading bool wastes slot 0). `Packed` reorders
 * the same fields so they fit in 2 slots. The auditor measures the first-write
 * gas of each and reports the real delta — turning the static "save N slots"
 * claim into a measured number.
 */
contract StoragePackingHarness {
    struct Unpacked {
        bool active;      // slot 0 (1 byte; the next field needs a full word, so slot 0 is wasted)
        uint256 amount;   // slot 1
        address owner;    // slot 2 (20 bytes)
        uint64 unlockAt;  // slot 2 (28 bytes)
        uint8 tier;       // slot 2 (29 bytes)
    }

    struct Packed {
        uint256 amount;   // slot 0
        address owner;    // slot 1 (20 bytes)
        uint64 unlockAt;  // slot 1 (20 + 8 = 28 bytes)
        uint8 tier;       // slot 1 (29 bytes)
        bool active;      // slot 1 (30 bytes) — all four small fields share slot 1
    }

    Unpacked private u;
    Packed private p;

    function writeUnpacked() external {
        u = Unpacked({ active: true, amount: 1e18, owner: msg.sender, unlockAt: uint64(block.timestamp), tier: 1 });
    }

    function writePacked() external {
        p = Packed({ amount: 1e18, owner: msg.sender, unlockAt: uint64(block.timestamp), tier: 1, active: true });
    }
}
