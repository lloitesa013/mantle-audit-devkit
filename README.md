# Mantle Proof-Carrying Auditor (mpa)

**Track 5 — AI DevTools (Mantle Turing Test Hackathon 2026)**

A Mantle-specific contract audit assistant whose findings **carry their own
proof**. Every output is one of exactly two things:

- **VERIFIED** — the pattern is deterministically present, with the exact
  line, and a stated verification method (static rule or runnable gas test)
- **ADVISORY** — a heuristic, *honestly labeled*, never presented as a
  confirmed vulnerability

No hallucinated CVEs, no LLM-invented findings in the report path.

## Why Mantle-specific

Generic linters miss the things that actually bite teams porting contracts to
Mantle:

| Check | What it catches |
|---|---|
| `mantle-001` | `.transfer()/.send()` 2300-gas stipend (MNT gas schedule ≠ L1) |
| `mantle-002` | `tx.origin` auth — breaks smart accounts & **AI agent wallets** |
| `mantle-003` | `block.number` as a clock (L2 cadence ≠ 12s) |
| `mantle-004` | `selfdestruct` semantics drift |
| `mantle-005` | **ETH-denominated `msg.value` prices — on Mantle msg.value is MNT** |
| `mantle-006` | heavy calldata → Mantle DA/rollup fee component (EigenDA) |
| `mantle-007` | struct storage packing — computes slots declared vs. optimal |

## Quick start

```bash
npm install
npm run demo                       # audits sample/LaunchpadVault.sol
npx tsx src/cli.ts audit path/to/Contract.sol --out reports
npx tsx src/cli.ts audit path/to/Contract.sol --json
```

Exit code is non-zero when verified high-severity findings exist — drop the
included GitHub Action (`.github/workflows/audit.yml`) into any repo and PRs
with regressions fail CI with a full report artifact.

## Demo

`sample/LaunchpadVault.sol` is an L1 contract "ported to Mantle unchanged" —
the auditor catches all seven classes including the MNT mispricing
(`require(msg.value == 0.05 ether)` charges 0.05 *MNT*, not 0.05 ETH) and a
struct that wastes storage slots.
