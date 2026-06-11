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

    /* --- Mantle's real ERC-8004 ValidationStatus struct (audited live) --- */
    // As declared in mantlenetworkio/erc-8004-contracts ValidationRegistryUpgradeable.sol
    // (7 slots): the auditor flags it; here we measure the packing it recommends.
    struct ValidationStatusOriginal {
        address validatorAddress; // 20  slot0
        uint256 agentId;          // 32  slot1
        uint8 response;           // 1   slot2
        bytes32 responseHash;     // 32  slot3
        string tag;               // dyn slot4 (pointer)
        uint256 lastUpdate;       // 32  slot5
        bool hasResponse;         // 1   slot6  → 7 slots
    }

    // Reorder so address+uint8+bool share one slot and uint256s/bytes32 follow → 5 slots.
    struct ValidationStatusPacked {
        uint256 agentId;          // slot0
        bytes32 responseHash;     // slot1
        uint256 lastUpdate;       // slot2
        address validatorAddress; // slot3 (20)
        uint8 response;           // slot3 (21)
        bool hasResponse;         // slot3 (22)
        string tag;               // slot4 (pointer)  → 5 slots
    }

    ValidationStatusOriginal private vo;
    ValidationStatusPacked private vp;

    function writeValidationOriginal() external {
        vo = ValidationStatusOriginal({
            validatorAddress: msg.sender, agentId: 1, response: 50,
            responseHash: keccak256("x"), tag: "ok", lastUpdate: block.timestamp, hasResponse: true
        });
    }

    function writeValidationPacked() external {
        vp = ValidationStatusPacked({
            agentId: 1, responseHash: keccak256("x"), lastUpdate: block.timestamp,
            validatorAddress: msg.sender, response: 50, hasResponse: true, tag: "ok"
        });
    }
}
