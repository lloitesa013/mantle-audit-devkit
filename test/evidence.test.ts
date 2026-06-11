import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { runChecks, type Finding } from "../src/checks.js";
import { loadGasResults, attachGas } from "../src/gas.js";
import { auditEvidence, buildTencentProof, TENCENT_PROOF_SCHEMA } from "../src/tencent.js";
import {
  buildEvidencePacket,
  packetHashBytes32,
  NON_CLAIMS,
  EVIDENCE_PACKET_SCHEMA,
  type GasResult,
} from "../src/evidence.js";
import { sha256Json } from "../src/canonical.js";

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const TARGET = "sample/LaunchpadVault.sol";
const GAS_PATH = join(REPO_ROOT, "reports", "gas.json");
const CREATED_AT = "2026-06-11T00:00:00Z"; // fixed for determinism

function buildFindings(): { findings: Finding[]; gasResults: GasResult[] } {
  const source = readFileSync(join(REPO_ROOT, "sample", "LaunchpadVault.sol"), "utf8");
  const gasResults = loadGasResults(GAS_PATH);
  const findings = attachGas(runChecks(TARGET, source), gasResults);
  return { findings, gasResults };
}

test("buildTencentProof without HUNYUAN_API_KEY uses the deterministic adapter", () => {
  assert.equal(
    process.env.HUNYUAN_API_KEY,
    undefined,
    "this test assumes no live Hunyuan key in the environment",
  );
  const { findings } = buildFindings();
  const ev = auditEvidence(TARGET, findings);

  return (async () => {
    const proof = await buildTencentProof(ev);
    assert.equal(proof.schema, TENCENT_PROOF_SCHEMA);
    assert.equal(proof.mode, "deterministic_adapter");
    assert.equal(proof.invocation_id, "local-deterministic-proof");
    assert.ok(proof.summary.length > 0);
  })();
});

test("tencent evidence_hash is 64 hex and stable across two calls with the same input", async () => {
  const { findings } = buildFindings();
  const ev = auditEvidence(TARGET, findings);
  const a = await buildTencentProof(ev);
  const b = await buildTencentProof(ev);
  assert.match(a.evidence_hash, /^[0-9a-f]{64}$/);
  assert.equal(a.evidence_hash, b.evidence_hash, "evidence_hash must be deterministic");
});

test("evidence packet hash recomputes from the packet without the packet_hash field", async () => {
  const { findings, gasResults } = buildFindings();
  const ev = auditEvidence(TARGET, findings);
  const tencentProof = await buildTencentProof(ev);

  const packet = buildEvidencePacket({
    target: TARGET,
    findings,
    gasResults,
    tencentProof,
    createdAt: CREATED_AT,
  });

  assert.equal(packet.schema, EVIDENCE_PACKET_SCHEMA);
  assert.match(packet.packet_hash, /^[0-9a-f]{64}$/);

  const { packet_hash, ...body } = packet;
  assert.equal(
    sha256Json(body),
    packet_hash,
    "sha256Json(packet without packet_hash) must equal packet.packet_hash",
  );

  // bytes32 helper just 0x-prefixes the same hash
  assert.equal(packetHashBytes32(packet), "0x" + packet.packet_hash);
});

test("packet building is deterministic for fixed inputs", async () => {
  const { findings, gasResults } = buildFindings();
  const ev = auditEvidence(TARGET, findings);
  const tencentProof = await buildTencentProof(ev);
  const mk = () =>
    buildEvidencePacket({ target: TARGET, findings, gasResults, tencentProof, createdAt: CREATED_AT });
  assert.equal(mk().packet_hash, mk().packet_hash);
});

test("NON_CLAIMS are embedded, non-empty, and match the canonical list", async () => {
  const { findings, gasResults } = buildFindings();
  const ev = auditEvidence(TARGET, findings);
  const tencentProof = await buildTencentProof(ev);
  const packet = buildEvidencePacket({
    target: TARGET,
    findings,
    gasResults,
    tencentProof,
    createdAt: CREATED_AT,
  });

  assert.ok(Array.isArray(packet.non_claims) && packet.non_claims.length > 0);
  assert.deepEqual(packet.non_claims, [...NON_CLAIMS]);
  assert.ok(
    packet.non_claims.some((c) => /not a substitute for a full/i.test(c)),
    "the 'not a substitute for a full security audit' claim-safe line must be present",
  );
});

test("verified and advisory arrays are separated strictly by finding kind", async () => {
  const { findings, gasResults } = buildFindings();
  const ev = auditEvidence(TARGET, findings);
  const tencentProof = await buildTencentProof(ev);
  const packet = buildEvidencePacket({
    target: TARGET,
    findings,
    gasResults,
    tencentProof,
    createdAt: CREATED_AT,
  });

  assert.ok(packet.findings.verified.every((f) => f.kind === "verified"));
  assert.ok(packet.findings.advisory.every((f) => f.kind === "advisory"));
  assert.equal(
    packet.findings.verified.length + packet.findings.advisory.length,
    findings.length,
  );
  // counts mirror the arrays
  assert.equal(packet.summary_counts.verified, packet.findings.verified.length);
  assert.equal(packet.summary_counts.advisory, packet.findings.advisory.length);
});

test("summary_counts.total_gas_saved equals the sum of findings' gas.saved", async () => {
  const { findings, gasResults } = buildFindings();
  const ev = auditEvidence(TARGET, findings);
  const tencentProof = await buildTencentProof(ev);
  const packet = buildEvidencePacket({
    target: TARGET,
    findings,
    gasResults,
    tencentProof,
    createdAt: CREATED_AT,
  });

  const expected = findings.reduce((s, f) => s + (f.gas?.saved ?? 0), 0);
  assert.equal(packet.summary_counts.total_gas_saved, expected);

  if (existsSync(GAS_PATH)) {
    // gas.json is present in this repo: mantle-007 links storage-packing:Position (22152 saved)
    assert.ok(expected > 0, "expected measured gas to be attributed when gas.json is present");
    const linked = findings.filter((f) => f.gas);
    assert.ok(linked.length >= 1, "at least one finding should carry attached gas");
  }
});
