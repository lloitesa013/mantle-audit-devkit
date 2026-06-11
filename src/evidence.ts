/**
 * Evidence packet sealing.
 *
 * Takes the audit findings (+ measured gas + Tencent summary) and seals them
 * into a tamper-evident packet whose `packet_hash` is a canonical SHA-256 of
 * the content. That hash is what gets published on Mantle; anyone can recompute
 * it from the packet JSON and compare against the on-chain EvidencePublished
 * event — that is the "proof-carrying" guarantee.
 *
 * Claim-safe: verified vs advisory are kept separate and `non_claims` is always
 * embedded so the packet can never be read as a clean bill of health.
 */
import { sha256Json } from "./canonical.js";
import { redactPayload, REDACTION_REPORT } from "./redact.js";
import type { Finding } from "./checks.js";
import type { TencentProof } from "./tencent.js";

export const EVIDENCE_PACKET_SCHEMA = "mantle_audit_evidence_packet_v1";
export const PRODUCT = "Mantle Audit DevKit";

export const NON_CLAIMS = [
  "This is an automated static + gas analysis, NOT a substitute for a full manual security audit.",
  "Advisory findings are heuristics that require human review; they are not confirmed vulnerabilities.",
  "Gas figures are measured on a Hardhat harness; real Mantle costs also include the EigenDA data-fee component.",
  "Absence of findings does not imply the contract is safe.",
] as const;

export interface GasResult {
  key: string;
  label: string;
  before: number;
  after: number;
  saved: number;
  unit: "gas";
  method: string;
}

export interface EvidencePacket {
  schema: string;
  product: string;
  track: "5";
  target_contract: string;
  created_at: string;
  summary_counts: {
    verified: number;
    advisory: number;
    high: number;
    gas_findings: number;
    total_gas_saved: number;
  };
  findings: { verified: Finding[]; advisory: Finding[] };
  gas_results: GasResult[];
  tencent_proof: TencentProof;
  non_claims: string[];
  redaction: typeof REDACTION_REPORT;
  packet_hash: string;
}

export function buildEvidencePacket(args: {
  target: string;
  findings: Finding[];
  gasResults: GasResult[];
  tencentProof: TencentProof;
  createdAt: string;
}): EvidencePacket {
  const { target, findings, gasResults, tencentProof, createdAt } = args;

  const verified = findings.filter((f) => f.kind === "verified");
  const advisory = findings.filter((f) => f.kind === "advisory");
  const high = verified.filter((f) => f.severity === "high");
  const gasFindings = findings.filter((f) => f.category === "gas");

  // Only attribute gas that is actually linked to a finding in THIS contract
  // (claim-safe: don't sum unrelated measured demos into this audit's total).
  const linkedKeys = new Set(findings.filter((f) => f.gas).map((f) => f.gasEstimateKey));
  const attributedGas = gasResults.filter((g) => linkedKeys.has(g.key));
  const totalSaved = findings.reduce((s, f) => s + (f.gas?.saved ?? 0), 0);

  // Everything except the hash itself feeds the hash (claim-safe: redacted first).
  const sealedBody = redactPayload({
    schema: EVIDENCE_PACKET_SCHEMA,
    product: PRODUCT,
    track: "5",
    target_contract: target,
    created_at: createdAt,
    summary_counts: {
      verified: verified.length,
      advisory: advisory.length,
      high: high.length,
      gas_findings: gasFindings.length,
      total_gas_saved: totalSaved,
    },
    findings: { verified, advisory },
    gas_results: attributedGas,
    tencent_proof: tencentProof,
    non_claims: [...NON_CLAIMS],
    redaction: REDACTION_REPORT,
  }) as Omit<EvidencePacket, "packet_hash">;

  return { ...sealedBody, packet_hash: sha256Json(sealedBody) };
}

/** 0x-prefixed bytes32 form of the packet hash, for on-chain publishing. */
export function packetHashBytes32(packet: EvidencePacket): string {
  return "0x" + packet.packet_hash;
}
