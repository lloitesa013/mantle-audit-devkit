# Demo Script - Mantle Audit DevKit

Two scripts: a tight **90-second** version (problem -> proof -> MATCH) that is
safe to record without live test MNT, and an optional **3-minute** version that
adds the live Hunyuan summary and a real on-chain publish on Mantle Sepolia if
the throwaway wallet is funded before submission.

**Before you record (do not film this):**

```bash
npm install
npm run gas          # writes reports/gas.json with real before/after numbers
npm run demo:seal    # writes reports/LaunchpadVault.evidence.json
```

For the optional 3-minute version also prepare `.env`:

```bash
cp .env.example .env
# fill HUNYUAN_API_KEY and MANTLE_PRIVATE_KEY (throwaway wallet, funded from faucet)
```

---

## 90-second script (primary submission cut)

**Tagline to land at the end:** "You don't trust the auditor. You verify it."

| Time | Shot | What you say / do | Exact command |
|---|---|---|---|
| 0:00-0:12 | Title card or talking head | "Every AI audit tool has the same problem: it hallucinates, and you can't tell a real finding from an invented one. Mantle Audit DevKit makes every finding carry its own proof." | - |
| 0:12-0:35 | Terminal | Run the seal. Point at VERIFIED vs ADVISORY, the 3 high-severity verified findings, and measured gas. | `npm run demo:seal` |
| 0:35-0:45 | Terminal (scroll) | "These aren't estimates. Storage packing is measured on Hardhat: 87,806 -> 65,632 gas. Verified findings are deterministic and exact-line; advisory findings are clearly labeled." | scroll report output |
| 0:45-1:05 | Browser | Open the static viewer. It renders findings, measured gas, AI summary, and non-claims, then recomputes the SHA-256 of the exact packet in-browser. | open `web/index.html` |
| 1:05-1:20 | Browser | Paste the sealed `packet_hash` into the verification box. It turns green: MATCH. Say: "The packet is sealed and publish-ready; once funded, this same hash is emitted by the Mantle registry." | paste `packet_hash` |
| 1:20-1:30 | Browser / close | "Change one byte and it goes red. That's the pitch: proof-carrying audits on Mantle. You don't trust the auditor; you verify it." | - |

**Notes for the 90-second cut:**
- The hash to paste is printed by `npm run demo:seal` as `packet_hash = ...`.
  Prefix it with `0x` if the UI expects a bytes32 value.
- Do not claim a live Mantle transaction unless you have a real explorer tx.
- `web/index.html` auto-loads `reports/LaunchpadVault.evidence.json`. If it
  does not, use the file picker and choose that file.

---

## Optional 3-minute script (only if funded)

Use this version only if the throwaway Mantle Sepolia wallet is funded before
submission. It builds on the 90-second loop, then proves the Tencent integration
and the on-chain anchor are real.

| Time | Shot | What you say / do | Exact command |
|---|---|---|---|
| 0:00-0:15 | Title / talking head | "AI audit tools hallucinate and give you no proof. This is an evidence layer for AI contract audits on Mantle: every finding is verified or honestly advisory, sealed, and publishable on-chain." | - |
| 0:15-0:30 | Editor | Show `sample/LaunchpadVault.sol`, an L1-style contract ported to Mantle unchanged. Point at `tx.origin`, `.transfer()`, and `require(msg.value == 0.05 ether)`. | open sample |
| 0:30-1:00 | Terminal | Audit it live with a live AI summary and publish on Mantle in one command. Narrate checks `mantle-001` through `mantle-007`, 3 high. | `npx tsx src/cli.ts audit sample/LaunchpadVault.sol --seal --publish` |
| 1:00-1:20 | Terminal | Point at the Hunyuan line. "Tencent Hunyuan summarizes the audit, but the verified findings and measured gas are the source of truth." | highlight summary line |
| 1:20-1:45 | Terminal -> Browser | The publish step prints `txHash`, `explorerTx`, and `explorerRegistry`. Open the explorer tx link. | open `explorerTx` |
| 1:45-2:05 | Explorer | Show confirmed Mantle Sepolia tx and `EvidencePublished` with the `evidenceHash`. | explorer tx |
| 2:05-2:25 | Browser viewer | Show findings, measured gas table (22,174 + 17,451 gas), live Hunyuan summary, and non-claims block. | open `web/index.html` |
| 2:25-2:45 | Browser viewer | Paste explorer `evidenceHash`. Green MATCH. Edit one character; red MISMATCH. | paste explorer hash |
| 2:45-3:00 | Close | "Deterministic findings, measured gas, an AI summary that knows its place, and an on-chain proof anyone can re-check." | - |

**Commands recap:**

```bash
npm run gas
npm run demo:seal
npx tsx src/cli.ts audit sample/LaunchpadVault.sol --seal --publish
npx tsx src/cli.ts audit sample/BatchDistributor.sol
```

**Recording tips:**
- If the faucet is out of reserves, record the 90-second script and describe the
  publish path as ready but pending test MNT.
- The first `--publish` deploys the registry; set `MANTLE_REGISTRY_ADDRESS` in
  `.env` afterward so later runs reuse it and confirm faster.
- Keep terminal font large; VERIFIED/ADVISORY and measured gas must be readable.
