# Real-World Contract Audit

This document records running the Mantle Audit DevKit against a real-world,
well-known open-source contract to demonstrate ecosystem fit.

## Provenance (read this first — claim-safe)

The audited file `sample/RealMantle.sol` is the **canonical WETH9 contract**
(`Wrapped Ether`) by Dapphub — a genuinely famous, real-world open-source
contract. Its source is reproduced **verbatim** (license header, `pragma`, and
all logic) from the canonical reference implementation
(`github.com/gnosis/canonical-weth`, the same bytecode deployed as WETH at
`0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2` on Ethereum mainnet).

It is included here as a **representative real-world contract**, **NOT** as the
source of a specific Mantle deployment.

### Why this representative, and what I actually verified on Mantle

While preparing this audit I confirmed on the live Mantle mainnet explorer
(`mantlescan.xyz`, which `explorer.mantle.xyz` now redirects to) that the
**Wrapped MNT (WMNT)** contract is real and **verified**:

- Contract: **WMANTLE** (Wrapped MNT)
- Address: `0x78c1b0C915c4FAA5FffA6CAbf0219DA63d7f4cb8`
- Explorer: https://explorer.mantle.xyz/address/0x78c1b0C915c4FAA5FffA6CAbf0219DA63d7f4cb8
- Status on explorer: **Source Code Verified (Exact Match)**, compiler `v0.8.18`

WMNT is the Mantle wrapped-native-token analogue of WETH (same purpose:
deposit native gas token, mint a 1:1 ERC-20, withdraw native via a payable
transfer). However, I could **not** retrieve the genuine verified source bytes
of WMNT through any open channel at audit time:

- `explorer.mantle.xyz` (Blockscout) API returned `HTTP 502 Bad Gateway`
  consistently and now redirects to `mantlescan.xyz`.
- `mantlescan.xyz` / Etherscan V2 `getsourcecode` requires an API key
  (`"Missing/Invalid API Key"`) and rejects the deprecated V1 endpoint.
- Sourcify has no entry for WMNT or for USDT/USDC/mETH on chain 5000
  (`match: null`).

Per the project's claim-safety rule, I did **not** fabricate "the real WMNT
source." Instead I used the canonical WETH9 — a real, famous, verbatim
open-source contract of the same wrapped-native-token shape — and am stating
its provenance honestly. The `mantle-001` finding below is a genuine,
non-fabricated property of WETH9's `withdraw()` (`msg.sender.transfer(wad)`),
not invented to make a point.

## How the audit was run

```
npx tsx src/cli.ts audit sample/RealMantle.sol --json
```

The CLI exited non-zero (exit code 1) because it found a **verified
high-severity** finding — this is the intended CI-gating behavior.

## Findings by category

| | count |
|---|---|
| **Total findings** | 4 |
| security | 1 |
| gas | 3 |
| verified | 1 |
| advisory | 3 |
| high severity | 1 |
| info severity | 3 |
| verified-high (CI-failing) | 1 |

By check: `mantle-001-gas-stipend` ×1, `mantle-012-constant-candidate` ×3.

## Notable findings (verbatim from the tool output)

### 1. VERIFIED · HIGH — `mantle-001-gas-stipend` (security), line 41

- **Code**: `msg.sender.transfer(wad);`
- **message**: "Native-token transfer via .transfer()/.send() forwards a fixed
  2300 gas. Recipient contracts with non-trivial receive() will revert."
- **mantleNote**: "On Mantle the native token is MNT and the gas schedule
  differs from L1 Ethereum (tokenRatio-based pricing). Fixed-stipend
  assumptions are even less safe than on L1. Use call{value: ...}(\"\") with a
  reentrancy guard."
- **proof**: "Deploy a recipient with a receive() that writes one storage slot;
  .transfer() to it reverts while call{value:}() succeeds.
  (test/gas-stipend.test.cjs)"

### 2. ADVISORY · INFO — `mantle-012-constant-candidate` (gas), line 21

- **Code**: `uint8  public decimals = 18;`
- **message**: "`decimals` appears to be initialized once and never reassigned.
  If it is set at declaration use `constant`; if set in the constructor use
  `immutable`. Both move the value into bytecode and replace each SLOAD
  (~2,100/100 gas) with a PUSH."
- **mantleNote**: "Eliminating storage reads removes L2 execution gas on every
  access on Mantle — a compounding saving for frequently-read config values."

### 3. ADVISORY · INFO — `mantle-012-constant-candidate` (gas), line 19

- **Code**: `string public name     = "Wrapped Ether";`
- **message**: "`name` appears to be initialized once and never reassigned. If
  it is set at declaration use `constant`; if set in the constructor use
  `immutable`. Both move the value into bytecode and replace each SLOAD
  (~2,100/100 gas) with a PUSH."
- **mantleNote**: "Eliminating storage reads removes L2 execution gas on every
  access on Mantle — a compounding saving for frequently-read config values."

(A third `mantle-012` advisory fires identically for `symbol` at line 20.)
