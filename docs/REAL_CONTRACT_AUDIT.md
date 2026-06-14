# Real Contract Audit - Mantle's ERC-8004 Registries

The strongest ecosystem-fit test for this DevTool is whether it can produce
specific, measured, non-hallucinated results on real Mantle code. We pointed
Mantle Audit DevKit at Mantle's official ERC-8004 registry contracts: the agent
identity infrastructure directly relevant to this hackathon.

## Provenance

Source pulled verbatim from the official Mantle repository
[`mantlenetworkio/erc-8004-contracts`](https://github.com/mantlenetworkio/erc-8004-contracts),
`master`, `contracts/`:

| File | Role |
|---|---|
| `sample/IdentityRegistryUpgradeable.sol` | ERC-721 agent identity registry |
| `sample/ReputationRegistryUpgradeable.sol` | Agent reputation / feedback registry |
| `sample/ValidationRegistryUpgradeable.sol` | Agent validation registry |

These are real OpenZeppelin-upgradeable contracts using UUPS and ERC-7201-style
namespaced storage, not toy examples.

## Results

```bash
npx tsx src/cli.ts audit sample/ValidationRegistryUpgradeable.sol --seal --out reports
```

| Contract | Verified | Advisory | High-sev security | Hallucinated findings |
|---|---:|---:|---:|---:|
| IdentityRegistryUpgradeable | 0 | 2 | 0 | 0 |
| ReputationRegistryUpgradeable | 0 | 15 | 0 | 0 |
| ValidationRegistryUpgradeable | **1** | 3 | 0 | 0 |

Two points matter:

1. **Zero hallucinated vulnerabilities.** On well-audited OZ-style code, the
   DevKit correctly reports no security findings and surfaces only modest,
   reviewable gas opportunities.

2. **A real measured optimization in Mantle's own struct.** The one verified
   finding is `mantle-007` on `ValidationStatus`: 7 declared slots, 5 possible
   slots, saving 2 storage slots.

The Hardhat harness mirrors the `ValidationStatus` layout and measures the
first-write cost of the original ordering vs. the packed ordering:

| Measurement | Before | After | Saved |
|---|---:|---:|---:|
| `ValidationStatus` first write | 176,814 | 132,584 | **44,230 gas** |

The static slot analysis predicted "save 2 cold slots"; the measured gas delta
confirms the same order of magnitude. Static reasoning and execution evidence
agree.

## Why this matters for Track 5

The demo is not an abstract audit sample. It audits the agent-identity layer this
hackathon is built around, finds one measurable gas optimization, and produces a
sealed, publish-ready evidence packet with zero false security alarms. That is
the core Track 5 thesis: AI audit output should be claim-safe, measured, and
re-verifiable.

> Reproduce: `npm install && npm run gas && npx tsx src/cli.ts audit sample/ValidationRegistryUpgradeable.sol --seal --out reports`
