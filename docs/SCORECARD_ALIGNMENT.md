# Scorecard Alignment - Mantle Audit DevKit

How the project maps to **Track 5: AI DevTools / Tencent Cloud sponsor** for
the Mantle Turing Test Hackathon 2026. The live Mantle Sepolia publish path is
implemented, but the final tx is pending test MNT because the official faucet
reported low reserves during submission prep.

## Judging dimensions

| Dimension | How we satisfy it | Where |
|---|---|---|
| **Business potential** | Solves the trust blocker for AI audit adoption: every claim is split into VERIFIED vs ADVISORY, gas is measured not estimated, and the audit becomes a re-verifiable artifact. | `README.md`, `.github/workflows/audit.yml`, `src/cli.ts` |
| **Project completion** | Runnable end to end today: 12 working checks, real gas measurement, sealing pipeline, publish-ready Mantle registry path, and a static viewer that recomputes the hash. | `src/checks.ts`, `scripts/measure_gas.cjs`, `src/evidence.ts`, `web/`, `reports/` |
| **Mantle ecosystem fit** | Checks are Mantle-aware: MNT-vs-ETH value confusion, EigenDA calldata cost, account-abstraction / agent-wallet risks, L2 block cadence, and MNT gas stipend behavior. | `src/checks.ts`, `sample/LaunchpadVault.sol`, `sample/*RegistryUpgradeable.sol` |
| **Tencent x Mantle integration** | Tencent Hunyuan produces the audit summary, but verified findings and measured gas remain the source of truth. The Hunyuan proof is embedded into the sealed packet that the Mantle registry publishes. | `src/tencent.ts`, `src/evidence.ts`, `.env.example` |

## Deployment Award readiness

| Requirement | Status | Where |
|---|---|---|
| **Contract** | `MantleEvidenceRegistry.sol` is implemented and publish-ready. `--publish` deploys on first run and reuses `MANTLE_REGISTRY_ADDRESS` afterward. | `contracts/MantleEvidenceRegistry.sol`, `scripts/deploy_and_publish.mjs` |
| **On-chain function** | `publishEvidence(bytes32,string,string,string,string)` stores a publication and emits `EvidencePublished` when run from a funded wallet. | `contracts/MantleEvidenceRegistry.sol`, `src/cli.ts` |
| **Frontend** | Static viewer loads a packet, renders findings/gas/AI summary, and recomputes canonical SHA-256 in-browser for MATCH/MISMATCH. | `web/index.html`, `web/app.js` |
| **Video** | Primary 90-second cut works without live tx. Optional 3-minute on-chain addendum is ready if test MNT arrives. | `docs/DEMO_SCRIPT.md` |
| **README** | Documents positioning, checks, VERIFIED/ADVISORY split, measured gas, Tencent layer, sealing, publish path, and non-claims. | `README.md` |

## One-line proof points

- **Proof-carrying:** every finding is `verified` or `advisory`; no LLM finding
  enters the verified path.
- **Measured gas:** 87,806 -> 65,632 (22,174), 176,814 -> 132,584 (44,230),
  and 198,169 -> 180,718 (17,451), from `npm run gas` -> `reports/gas.json`.
- **Real Mantle code:** Mantle's official ERC-8004 registry contracts were
  audited with zero security false alarms and a measured 44,230-gas optimization.
- **Re-verifiable:** canonical SHA-256 is computed identically in CLI and
  browser.
- **On-chain-ready:** `EvidencePublished(evidenceHash, ...)` on Mantle Sepolia
  is one funded-wallet run away; final tx is pending test MNT.
- **Claim-safe:** AI text is explicitly a summary layer, not the source of truth.
