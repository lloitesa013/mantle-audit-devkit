require("@nomicfoundation/hardhat-toolbox");

/**
 * Hardhat is used for two things:
 *  1) measuring REAL gas (before/after) for the optimization findings, so the
 *     auditor reports measured numbers instead of estimates;
 *  2) optionally forking Mantle Sepolia for fee-model-accurate measurement.
 *
 * @type import('hardhat/config').HardhatUserConfig
 */
module.exports = {
  solidity: {
    version: "0.8.24",
    settings: { optimizer: { enabled: true, runs: 200 } },
  },
  // Hardhat (mocha) proof tests live here; the TS unit tests under test/ run
  // separately via `npm test` (node:test) and must not be picked up by mocha.
  paths: { tests: "test-proofs" },
  networks: {
    hardhat: {
      // Set MANTLE_FORK=1 to measure against a Mantle Sepolia fork.
      forking: process.env.MANTLE_FORK
        ? { url: process.env.MANTLE_RPC_URL || "https://rpc.sepolia.mantle.xyz" }
        : undefined,
    },
    mantleSepolia: {
      url: process.env.MANTLE_RPC_URL || "https://rpc.sepolia.mantle.xyz",
      chainId: 5003,
      accounts: process.env.MANTLE_PRIVATE_KEY ? [process.env.MANTLE_PRIVATE_KEY] : [],
    },
    mantle: {
      url: "https://rpc.mantle.xyz",
      chainId: 5000,
      accounts: process.env.MANTLE_PRIVATE_KEY ? [process.env.MANTLE_PRIVATE_KEY] : [],
    },
  },
};
