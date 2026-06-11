/**
 * Measures REAL gas for the optimization harnesses and writes reports/gas.json.
 * Run: npx hardhat run scripts/measure_gas.cjs   (add --network mantleSepolia or
 * MANTLE_FORK=1 to measure on a Mantle fork).
 *
 * Each result is { key, label, before, after, saved, unit, method }. `key`
 * matches a Finding.gasEstimateKey so the auditor can attach the measured delta.
 */
const fs = require("node:fs");
const path = require("node:path");
const hre = require("hardhat");

async function txGas(contract, method) {
  const tx = await contract[method]();
  const receipt = await tx.wait();
  return Number(receipt.gasUsed);
}

async function callGas(contract, method) {
  // view function: estimate execution gas
  return Number(await contract[method].estimateGas());
}

async function main() {
  const results = [];

  // 1) storage packing — first-write SSTORE cost, unpacked vs packed
  const Packing = await hre.ethers.getContractFactory("StoragePackingHarness");
  const packing = await Packing.deploy();
  await packing.waitForDeployment();
  const before = await txGas(packing, "writeUnpacked");
  const after = await txGas(packing, "writePacked");
  results.push({
    key: "storage-packing:Position",
    label: "Position struct: unpacked (3 slots) vs packed (2 slots) first write",
    before,
    after,
    saved: before - after,
    unit: "gas",
    method: "Hardhat tx gasUsed on StoragePackingHarness.writeUnpacked vs writePacked",
  });

  // 1b) real Mantle ERC-8004 ValidationStatus struct: 7 slots vs 5 slots
  const voBefore = await txGas(packing, "writeValidationOriginal");
  const voAfter = await txGas(packing, "writeValidationPacked");
  results.push({
    key: "storage-packing:ValidationStatus",
    label: "Mantle ERC-8004 ValidationStatus: 7 slots vs 5 slots first write",
    before: voBefore,
    after: voAfter,
    saved: voBefore - voAfter,
    unit: "gas",
    method: "Hardhat tx gasUsed on StoragePackingHarness.writeValidationOriginal vs writeValidationPacked",
  });

  // 2) loop storage-read caching + unchecked increment
  const Loop = await hre.ethers.getContractFactory("LoopCacheHarness");
  const loop = await Loop.deploy();
  await loop.waitForDeployment();
  const loopBefore = await callGas(loop, "sumStorage");
  const loopAfter = await callGas(loop, "sumCached");
  results.push({
    key: "loop-cache:demo",
    label: "64-iteration loop: storage reads vs cached memory + unchecked increment",
    before: loopBefore,
    after: loopAfter,
    saved: loopBefore - loopAfter,
    unit: "gas",
    method: "Hardhat estimateGas on LoopCacheHarness.sumStorage vs sumCached",
  });

  const network = hre.network.name;
  const out = { schema: "mantle_audit_gas_results_v1", network, results };
  const outPath = path.join(__dirname, "..", "reports", "gas.json");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(out, null, 2) + "\n");

  for (const r of results) {
    console.log(`${r.label}\n  before=${r.before}  after=${r.after}  saved=${r.saved} gas (${network})`);
  }
  console.log(`\ngas results → ${outPath}`);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
