// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * Gas harness for the mantle-008 (storage read in loop) and mantle-010
 * (unchecked increment) findings. `sumStorage` re-reads a storage variable each
 * iteration with checked increment; `sumCached` caches it to memory and uses an
 * unchecked increment. The auditor measures both and reports the real delta.
 */
contract LoopCacheHarness {
    uint256 private factor = 3;
    uint256[] private data;

    constructor() {
        for (uint256 i = 0; i < 64; i++) data.push(i);
    }

    function sumStorage() external view returns (uint256 total) {
        for (uint256 i = 0; i < data.length; i++) {
            total += data[i] * factor; // factor re-read from storage each iteration
        }
    }

    function sumCached() external view returns (uint256 total) {
        uint256 f = factor;            // cached once
        uint256 len = data.length;     // cached once
        uint256[] memory d = data;     // cached once
        for (uint256 i = 0; i < len; ) {
            total += d[i] * f;
            unchecked { ++i; }
        }
    }
}
