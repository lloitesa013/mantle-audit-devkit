# Audited in the wild — Mantle's own ERC-8004 registries

The strongest test of an "ecosystem-fit" DevTool is whether it finds *real,
specific* things in *real* ecosystem code. So we pointed Mantle Audit DevKit at
**Mantle's own ERC-8004 contracts** — the official Identity / Reputation /
Validation registries that the Turing Test Hackathon's agent-identity layer is
built on. Every participating agent gets an ERC-8004 identity from exactly these
contracts.

## Provenance (genuine, not a stand-in)

Source pulled verbatim from the official Mantle repo
[`mantlenetworkio/erc-8004-contracts`](https://github.com/mantlenetworkio/erc-8004-contracts)
(`master`), `contracts/`:

| File | Role |
|---|---|
| `sample/IdentityRegistryUpgradeable.sol` | ERC-721 agent identity registry (the agent NFT) |
| `sample/ReputationRegistryUpgradeable.sol` | agent reputation / feedback registry |
| `sample/ValidationRegistryUpgradeable.sol` | agent validation registry |

These are real, in-use, OpenZeppelin-upgradeable (UUPS + ERC-7201 namespaced
storage) contracts — not a textbook example.

## Results

```
npx tsx src/cli.ts audit sample/ValidationRegistryUpgradeable.sol --seal --out reports
```

| Contract | Verified | Advisory | High-sev security | Hallucinated findings |
|---|---:|---:|---:|---:|
| IdentityRegistryUpgradeable | 0 | 2 | 0 | 0 |
| ReputationRegistryUpgradeable | 0 | 15 | 0 | 0 |
| ValidationRegistryUpgradeable | **1** | 3 | 0 | 0 |

**Two things matter here, and they are the whole pitch:**

1. **Zero hallucinated vulnerabilities.** A tool that screams "CRITICAL" on
   every contract is noise. On well-audited OZ-based code, the DevKit correctly
   reports **no security findings** and surfaces only genuine, modest gas wins.
   That is the proof-carrying thesis demonstrated on real code: the verified
   path never invents anything.

2. **A real, measured optimization in Mantle's own struct.** The one verified
   finding is a storage-packing opportunity in `ValidationRegistryUpgradeable`:

   > `mantle-007` — **struct `ValidationStatus`: 7 slots declared, 5 possible (save 2)** (line 31)

   This is not an estimate. The DevKit ships a Hardhat harness mirroring the
   exact `ValidationStatus` layout and **measures** the first-write cost of the
   original vs. the packed ordering:

   | | Before | After | Saved |
   |---|---:|---:|---:|
   | `ValidationStatus` first write | 176,814 | 132,584 | **−44,230 gas** |

   The static slot analysis predicted "save 2 cold slots"; the measurement
   confirms ≈2 × 22,100 gas. Static reasoning and on-chain reality agree.

The advisories across all three contracts are honest heuristics — heavy calldata
(`mantle-006`, the EigenDA data-fee surface) and loop counters that could use
`unchecked` (`mantle-010`) — each clearly labeled as requiring human review, none
presented as a vulnerability.

## Why this is the ecosystem-fit demo

We didn't audit a toy. We audited the **agent-identity infrastructure of this
very hackathon**, found a measurable gas saving in Mantle's own contract, and
produced a sealable, on-chain-anchorable evidence packet for it — with zero
false alarms. That is what a Mantle-native AI DevTool is supposed to do.

> Reproduce: `npm install && npm run gas && npx tsx src/cli.ts audit sample/ValidationRegistryUpgradeable.sol --seal --out reports`
