# Mantle Audit DevKit

**An evidence layer for AI contract audits on Mantle.** Every finding is
proof-carrying — either **VERIFIED** (deterministic, exact line, measured
before/after gas) or **ADVISORY** (an honest heuristic) — sealed into a
tamper-evident evidence packet whose SHA-256 can be published on Mantle. Anyone
can recompute the hash locally and, after publish, match the on-chain
`EvidencePublished` event.

> Track 5 — AI DevTools (Tencent Cloud sponsor) · Mantle Turing Test Hackathon 2026

AI audit tools are everywhere and they all have the same problem: they
hallucinate, and you can't tell a real finding from an invented one. The Mantle
Audit DevKit fixes the trust gap. It doesn't ask you to believe the model — it
hands you a proof for every line.

---

## Why this isn't just another AI audit wrapper

We don't compete with the existing toolchain — we **sit on top of it as an
evidence + proof layer**.

| Tool | What it does | What we add |
|---|---|---|
| **Slither** | Static analysis / detectors | We ingest the same static signal but split it into *verified* vs *advisory* and attach Mantle-specific reasoning per finding |
| **Foundry / Hardhat** | Compile, test, measure gas | We **consume** real Hardhat gas measurements (`npm run gas`) and bind them to findings as before/after evidence — not estimates |
| **Tenderly** | Simulation & debugging | We turn a result into a *sealed, hashable artifact* anyone can independently re-verify |
| **OZ Defender** | CI / monitoring / admin | We drop into CI as a gate (fail PRs on verified-high) and anchor each audit's hash on-chain |

The deliverable here is not "another model that finds bugs." It is the **proof
envelope** around an audit: deterministic findings, measured gas, a clearly-
labeled AI summary, and an on-chain hash that ties them together. That envelope
is what's missing from every AI audit product today.

---

## The 12 Mantle-specific checks

Each check knows *why it matters on Mantle specifically* (MNT gas schedule,
EigenDA data-fee, AA-first ecosystem, L2 block cadence).

| Check | Severity / kind | One-liner |
|---|---|---|
| `mantle-001` | high · verified | `.transfer()/.send()` relies on the fixed 2300-gas stipend |
| `mantle-002` | high · verified | `tx.origin` auth — breaks smart accounts & AI-agent wallets (AA) |
| `mantle-003` | medium · verified | `block.number` used as a clock (L2 cadence ≠ 12s) |
| `mantle-004` | medium · verified | `selfdestruct` semantics shifted post-Dencun (EIP-6780) |
| `mantle-005` | medium · verified | `msg.value == N ether` mispriced — on Mantle `msg.value` is **MNT**, not ETH |
| `mantle-006` | low · advisory | heavy calldata inflates the Mantle DA / rollup data fee (EigenDA) |
| `mantle-007` | low · verified | struct storage packing — slots declared vs. optimal (measured gas) |
| `mantle-008` | low · advisory | state variable read repeatedly inside a loop (cache the SLOAD) |
| `mantle-009` | low · advisory | `public` function with reference-type args could be `external` |
| `mantle-010` | info · advisory | loop counter increment not wrapped in `unchecked` |
| `mantle-011` | info · verified | `require`/`revert` string longer than 32 bytes |
| `mantle-012` | info · advisory | state variable set once → `constant` / `immutable` candidate |

**Samples included:**
- `sample/LaunchpadVault.sol` — security-heavy, an "L1 contract ported to Mantle
  unchanged." Fires `mantle-001` through `mantle-007`, including **3 high-severity**
  verified findings.
- `sample/BatchDistributor.sol` — gas-focused. Fires `mantle-008` through
  `mantle-012`.
- `sample/IdentityRegistryUpgradeable.sol`, `ReputationRegistryUpgradeable.sol`,
  `ValidationRegistryUpgradeable.sol` — **Mantle's own official ERC-8004
  registries** (the agent-identity layer this very hackathon runs on), pulled
  verbatim from [`mantlenetworkio/erc-8004-contracts`](https://github.com/mantlenetworkio/erc-8004-contracts).

> **Audited in the wild:** running the DevKit on Mantle's real ERC-8004 contracts
> finds a **measured 44,230-gas** storage-packing win in `ValidationStatus`
> (7 → 5 slots) and **zero hallucinated vulnerabilities**. See
> [docs/REAL_CONTRACT_AUDIT.md](docs/REAL_CONTRACT_AUDIT.md). That's the whole
> thesis on real ecosystem code: real findings, no false alarms.

---

## Proof-carrying findings: VERIFIED vs ADVISORY

Every finding is exactly one of two kinds, and they are never blurred together.

- **VERIFIED** — the pattern is deterministically present. The report gives the
  exact line, the matched code, and a stated verification method. For the storage-
  packing check it also carries a **measured before/after gas number** from
  Hardhat. These are facts, not opinions.
- **ADVISORY** — an honest heuristic (e.g. "this `public` function *could* be
  `external` if it has no internal callers"). It is labeled as requiring human
  review and is **never** presented as a confirmed vulnerability.

This split is enforced end to end: the CLI report, the evidence packet
(`findings.verified` / `findings.advisory` are separate arrays), and the web
viewer all keep them apart. No LLM-invented finding ever enters the verified path.

---

## Measured gas, not estimates

The gas savings in this repo are **real**, produced by `npm run gas`
(`scripts/measure_gas.cjs` deploys Hardhat harnesses and records `gasUsed`):

| Optimization | Before | After | Saved |
|---|---:|---:|---:|
| Storage packing (`Position` struct: 3 slots -> 2 slots, first write) | 87,806 | 65,632 | **22,174 gas** |
| Mantle ERC-8004 `ValidationStatus` (7 slots -> 5 slots, first write) | 176,814 | 132,584 | **44,230 gas** |
| Loop (64 iterations: storage reads -> cached memory + `unchecked` increment) | 198,169 | 180,718 | **17,451 gas** |

These numbers are written to `reports/gas.json` and attached to findings via the
`gasEstimateKey` link, so the report says "save N slots" **and** "here is the
measured cost of doing so." If `reports/gas.json` is absent the auditor still
runs — it just omits the measured deltas.

---

## Tencent Hunyuan summary layer

The DevKit produces a plain-language audit summary via Tencent Hunyuan — but it
is a **summary layer, not the source of truth**.

- **Default (offline / CI):** `deterministic_adapter` mode builds a structured,
  reproducible summary from the findings with **no network call**. The tool runs
  fully offline and in CI.
- **Live:** set `HUNYUAN_API_KEY` and it calls the real Hunyuan
  OpenAI-compatible endpoint (`hunyuan-lite`, region `ap-singapore`,
  `temperature: 0`), recording the live invocation id. If the live call fails it
  falls back to the deterministic summary and records the failure honestly
  (`deterministic_adapter_after_live_error`).

In both modes the summary's own `evidence_hash` is part of the sealed packet, and
the packet explicitly states: **the verified findings and measured gas are the
source of truth, not this text.** The summary explains the audit; it never
decides it.

---

## On-chain proof on Mantle

The sealing pipeline (`--seal`):

1. Run the 12 checks and attach measured gas.
2. Build the Tencent summary (deterministic or live).
3. Redact secrets, then seal everything into an **evidence packet** whose
   `packet_hash` is a canonical SHA-256 (sorted keys, ensure-ascii, no spaces —
   byte-identical to Python's `json.dumps`).

With `--publish`, that hash is written to **`MantleEvidenceRegistry.sol`** on
Mantle Sepolia via `publishEvidence(...)`, emitting an `EvidencePublished` event
with the `evidenceHash`, track, agent id, URI, and gate. The current submission
packet is sealed and publish-ready; the live Mantle Sepolia transaction is
pending test MNT because the official faucet reported low reserves during final
submission prep.

**The viewer closes the loop.** Open `web/index.html`, load the packet, and the
browser **recomputes the SHA-256 in-browser** (same canonical rules as the CLI)
and lets you paste either the sealed `packet_hash` for local verification or an
on-chain `evidenceHash` after publish. If they match, you get a green **MATCH**.
Tamper with one byte of the report and it goes red. That is the whole pitch in
one screen: you don't trust the auditor, you verify it.

- Mantle Sepolia explorer: https://explorer.sepolia.mantle.xyz
- Mantle Sepolia faucet: https://faucet.sepolia.mantle.xyz
- Final submission status: `docs/FINAL_SUBMISSION_NOTES.md`
- RPC: `https://rpc.sepolia.mantle.xyz` · chainId `5003` · native token **MNT**

---

## Quick start

```bash
npm install
npm run gas          # measure real before/after gas → reports/gas.json
npm run demo:seal    # audit sample/LaunchpadVault.sol, seal evidence packet → reports/
```

Then open `web/index.html` in a browser — it auto-loads
`reports/LaunchpadVault.evidence.json`, shows the findings + measured gas + AI
summary, and recomputes the hash so you can verify it.

**Live + on-chain (optional):**

```bash
cp .env.example .env
# fill HUNYUAN_API_KEY (live AI summary) and MANTLE_PRIVATE_KEY
# (a DEDICATED throwaway wallet funded from the faucet)
npx tsx src/cli.ts audit sample/LaunchpadVault.sol --seal --publish
```

`--publish` deploys `MantleEvidenceRegistry` (or reuses
`MANTLE_REGISTRY_ADDRESS`), publishes the packet hash, and prints the explorer
tx + registry links. Paste the on-chain `evidenceHash` into the web viewer to see
the MATCH.

Other useful commands:

```bash
npx tsx src/cli.ts audit path/to/Contract.sol            # markdown report
npx tsx src/cli.ts audit path/to/Contract.sol --json     # machine-readable
npx tsx src/cli.ts audit path/to/Contract.sol --out reports   # write files
```

Requires Node 24 (TypeScript, ESM, run with `tsx`).

---

## GitHub Action (drop-in CI gate)

`.github/workflows/audit.yml` audits every changed `.sol` file in a PR and
**fails the build on any verified-high finding** (the CLI exits non-zero when a
`verified` + `high` finding exists). Reports are uploaded as a CI artifact. Drop
it into any Mantle repo and regressions can't merge silently.

---

## Claim-safe / non-claims

The DevKit is deliberately conservative about what it asserts. `NON_CLAIMS` is
**always embedded in every sealed packet** (and shown in the viewer):

- This is an automated static + gas analysis, **NOT a substitute for a full
  manual security audit**.
- Advisory findings are heuristics that require human review; they are **not**
  confirmed vulnerabilities.
- Gas figures are measured on a Hardhat harness; real Mantle costs also include
  the EigenDA data-fee component.
- **Absence of findings does not imply the contract is safe.**

No live trading. No formal-verification claims. No hallucinated CVEs. The AI
summary is explicitly not the source of truth. What you get is honest,
reproducible, and provable.

---

MIT licensed. Built for the Mantle ecosystem.
