// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * Gas-focused demo contract. It has no high-severity security flaws, but it
 * leaves real gas on the table — the kind of thing a Mantle consumer dApp
 * (high tx volume) pays for repeatedly. mantle-audit-devkit flags each, and the
 * storage/loop optimizations are backed by measured before/after numbers.
 */
contract BatchDistributor {
    uint256 public rate = 100;        // mantle-012: set once at declaration → constant candidate
    address public owner;
    uint256[] public balances;

    constructor() {
        owner = msg.sender;
    }

    // mantle-009: public + array arg → could be external (calldata vs memory)
    function distribute(uint256[] memory amounts) public {
        // mantle-008: `rate` read from storage every iteration; mantle-010: counter increments under overflow checks
        for (uint256 i = 0; i < amounts.length; i++) {
            uint256 scaled = amounts[i] * rate;
            if (scaled > rate) balances.push(scaled);
        }
    }

    function withdraw(uint256 amount) external view {
        // mantle-011: revert string longer than 32 bytes on a single line
        require(amount <= balances[0], "withdrawal amount exceeds the available balance for this account");
    }
}
