# Scorecard Alignment — Mantle Audit DevKit

How the project maps to the **Track 5 (AI DevTools, Tencent Cloud sponsor)**
judging dimensions for the Mantle Turing Test Hackathon 2026, plus the
Deployment Award requirements. Each row points at the concrete feature and file
that satisfies it.

## Judging dimensions

| Dimension | How we satisfy it | Where (file / feature) |
|---|---|---|
| **Business potential** | Solves the #1 blocker for AI audit adoption: trust. Findings are split into VERIFIED vs ADVISORY, gas is measured not estimated, and every audit is a re-verifiable artifact. Drops into CI as a gate and into any Mantle repo as a paid-style DevTool. Claim-safe positioning makes it sellable to teams who can't ship "AI says it's fine." | `README.md` ("Why this isn't just another AI audit wrapper"), `.github/workflows/audit.yml` (CI gate), `src/cli.ts` (non-zero exit on verified-high) |
| **Project completion** | End-to-end and runnable today: 12 working checks, real gas measurement, sealing pipeline, on-chain publish, and a web viewer that recomputes the hash. Two sample contracts exercise security and gas paths. Pre-generated reports + `gas.json` are committed. | `src/checks.ts` (12 checks, `ALL_CHECKS`), `scripts/measure_gas.cjs`, `src/evidence.ts` (`buildEvidencePacket`), `web/index.html` + `web/app.js`, `sample/LaunchpadVault.sol`, `sample/BatchDistributor.sol`, `reports/` |
| **Ecosystem fit with Mantle** | Every check is Mantle-aware: MNT-vs-ETH `msg.value` mispricing (`mantle-005`), EigenDA data-fee from calldata (`mantle-006`), `tx.origin`/AA for the agent-wallet ecosystem (`mantle-002`), L2 block cadence (`mantle-003`), and the MNT gas schedule for the 2300-stipend check (`mantle-001`). The evidence hash is anchored on Mantle Sepolia. | `src/checks.ts` (`mantleNote` on each finding), `contracts/MantleEvidenceRegistry.sol`, `.env.example` (chainId 5003, MNT, Sepolia RPC/explorer/faucet) |
| **Tencent × Mantle integration depth** | Tencent Hunyuan generates the audit summary (OpenAI-compatible endpoint, `hunyuan-lite`, region `ap-singapore`, `temperature: 0`), and its `evidence_hash` is part of the sealed packet that gets anchored on Mantle — directly tying the Tencent Cloud output to the on-chain Mantle proof. Deterministic-by-default means it's reproducible; `HUNYUAN_API_KEY` flips it live. Honest fallback on live error. | `src/tencent.ts` (`buildTencentProof`, `liveSummary`, `TENCENT_PROOF_SCHEMA`), `src/evidence.ts` (`tencent_proof` embedded in packet), `.env.example` (`HUNYUAN_API_KEY`) |

## Deployment Award requirements

| Requirement | How we satisfy it | Where (file / feature) |
|---|---|---|
| **Deployed + verified contract** | `MantleEvidenceRegistry.sol` is deployed to Mantle Sepolia by `--publish` (deploys on first run, reuses `MANTLE_REGISTRY_ADDRESS` after). Source is compiled with `solc` 0.8.30 and committed for verification. | `contracts/MantleEvidenceRegistry.sol`, `scripts/deploy_and_publish.mjs`, `npm run publish:mantle` |
| **On-chain function** | `publishEvidence(bytes32 evidenceHash, string track, string agentId, string uri, string gate)` stores a `Publication` and emits `EvidencePublished` — invoked on every `--publish`. | `contracts/MantleEvidenceRegistry.sol` (`publishEvidence`), `src/cli.ts` (publish path) |
| **Public frontend** | `web/index.html` + `web/app.js`: a static evidence viewer that loads a packet, renders findings / measured gas / AI summary, and **recomputes the SHA-256 in-browser** to match the on-chain `evidenceHash` (green MATCH / red MISMATCH). No backend required. | `web/index.html`, `web/app.js` |
| **2-minute video** | The 3-minute demo script includes a clean ~2-minute cut: live Hunyuan summary → real publish tx on the Mantle Sepolia explorer → in-browser MATCH. | `docs/DEMO_SCRIPT.md` |
| **README** | Full README leads with the evidence-layer positioning, contrasts with Slither/Foundry/Tenderly/Defender, documents all 12 checks, the VERIFIED/ADVISORY model, the measured gas, the Tencent layer, the on-chain proof, quick start, and non-claims. | `README.md` |

## One-line proof points (for fast judging)

- **Proof-carrying:** every finding is `verified` or `advisory` — `src/checks.ts`,
  separate arrays in the packet (`src/evidence.ts`).
- **Measured gas:** 87,784 → 65,632 (−22,152) and 198,169 → 180,718 (−17,451),
  from `npm run gas` → `reports/gas.json`.
- **Re-verifiable:** canonical SHA-256 (`src/canonical.ts`) computed identically
  in the CLI and in-browser (`web/app.js`).
- **On-chain:** `EvidencePublished(evidenceHash, ...)` on Mantle Sepolia
  (chainId 5003).
- **Claim-safe:** `NON_CLAIMS` always embedded (`src/evidence.ts`); AI summary is
  explicitly not the source of truth (`src/tencent.ts`).
