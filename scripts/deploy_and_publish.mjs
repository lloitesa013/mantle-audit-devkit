/**
 * Deploys MantleEvidenceRegistry (if MANTLE_REGISTRY_ADDRESS is unset) and
 * publishes one evidence hash on Mantle. Ported from the reference Python repo's
 * web3/scripts/deploy_and_publish.mjs.
 *
 * Required env: MANTLE_RPC_URL, MANTLE_PRIVATE_KEY
 * Args: --evidence-hash 0x.. --track 5 --agent-id .. --uri .. --gate ..
 */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { ethers } from "ethers";
import solc from "solc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, "..");
const contractPath = path.join(repoRoot, "contracts", "MantleEvidenceRegistry.sol");

const EXPLORER = process.env.MANTLE_EXPLORER || "https://explorer.sepolia.mantle.xyz";

function arg(name, fallback = "") {
  const index = process.argv.indexOf(`--${name}`);
  if (index >= 0 && process.argv[index + 1]) return process.argv[index + 1];
  return fallback;
}

function normalizeBytes32(value) {
  if (!value) throw new Error("--evidence-hash is required");
  const hex = value.startsWith("0x") ? value : `0x${value}`;
  if (!ethers.isHexString(hex, 32)) throw new Error("evidence hash must be 32 bytes hex");
  return hex;
}

function compileRegistry() {
  const source = fs.readFileSync(contractPath, "utf8");
  const input = {
    language: "Solidity",
    sources: { "MantleEvidenceRegistry.sol": { content: source } },
    settings: { outputSelection: { "*": { "*": ["abi", "evm.bytecode.object"] } } },
  };
  const output = JSON.parse(solc.compile(JSON.stringify(input)));
  const errors = (output.errors || []).filter((i) => i.severity === "error");
  if (errors.length) throw new Error(errors.map((i) => i.formattedMessage).join("\n"));
  return output.contracts["MantleEvidenceRegistry.sol"].MantleEvidenceRegistry;
}

async function main() {
  const rpcUrl = process.env.MANTLE_RPC_URL;
  const privateKey = process.env.MANTLE_PRIVATE_KEY;
  if (!rpcUrl || !privateKey) throw new Error("Set MANTLE_RPC_URL and MANTLE_PRIVATE_KEY before publishing.");

  const evidenceHash = normalizeBytes32(arg("evidence-hash", process.env.MANTLE_EVIDENCE_HASH || ""));
  const track = arg("track", process.env.MANTLE_TRACK || "5");
  const agentId = arg("agent-id", process.env.MANTLE_AGENT_ID || "mantle-audit-devkit");
  const uri = arg("uri", process.env.MANTLE_EVIDENCE_URI || "");
  const gate = arg("gate", process.env.MANTLE_GATE || "ALLOW");

  const provider = new ethers.JsonRpcProvider(rpcUrl);
  const wallet = new ethers.Wallet(privateKey, provider);
  const compiled = compileRegistry();
  const abi = compiled.abi;
  let registryAddress = process.env.MANTLE_REGISTRY_ADDRESS || "";

  if (!registryAddress) {
    const factory = new ethers.ContractFactory(abi, compiled.evm.bytecode.object, wallet);
    const contract = await factory.deploy();
    await contract.waitForDeployment();
    registryAddress = await contract.getAddress();
    console.error(`deployed registry: ${registryAddress}`);
  }

  const registry = new ethers.Contract(registryAddress, abi, wallet);
  const tx = await registry.publishEvidence(evidenceHash, track, agentId, uri, gate);
  const receipt = await tx.wait();
  const event = receipt.logs
    .map((log) => {
      try { return registry.interface.parseLog(log); } catch { return null; }
    })
    .find((p) => p && p.name === "EvidencePublished");

  console.log(JSON.stringify({
    registryAddress,
    txHash: receipt.hash,
    blockNumber: receipt.blockNumber,
    proofId: event ? event.args.proofId : null,
    evidenceHash,
    track,
    agentId,
    gate,
    uri,
    explorerTx: `${EXPLORER}/tx/${receipt.hash}`,
    explorerRegistry: `${EXPLORER}/address/${registryAddress}`,
  }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
