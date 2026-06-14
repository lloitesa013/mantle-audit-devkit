# Final Submission Notes

## Submission stance

Mantle Audit DevKit is submitted as a **proof-carrying AI audit evidence layer**
for Track 5. The core artifact is not an LLM opinion; it is a sealed evidence
packet with deterministic findings, measured gas, a Tencent Hunyuan summary
layer, and canonical SHA-256 verification in both CLI and browser.

## Live Mantle publish status

The Mantle Sepolia publish path is implemented and ready:

```bash
npx tsx src/cli.ts audit sample/LaunchpadVault.sol --seal --publish --out reports
```

The final live transaction is pending because the throwaway wallet had `0 MNT`
and the available funding routes were blocked during final preparation:

- Official Mantle Sepolia faucet: reserve reported low.
- QuickNode Mantle Sepolia faucet: requires a small Ethereum mainnet balance on
  the destination wallet.
- thirdweb Mantle Sepolia faucet: faucet unavailable on the Free plan.
- Chainlink Mantle Sepolia faucet: provides LINK, not native MNT gas.

We are not claiming a live Mantle tx unless an explorer link is added. The
contract, publish script, packet hash, and browser verification loop are included
so the same evidence hash can be anchored immediately once test MNT is available.

## Primary demo path

Use the 90-second demo cut:

1. Run `npm run gas`.
2. Run `npm run demo:seal`.
3. Open `web/index.html`.
4. Load `reports/LaunchpadVault.evidence.json`.
5. Paste the sealed `packet_hash` and show browser-side MATCH.
6. Edit one byte and show MISMATCH.

## Winning proof points

- 12 Mantle-aware checks: 7 security + 5 gas / maintainability checks.
- Verified vs advisory split prevents LLM hallucinations from becoming facts.
- Real Hardhat gas measurements: 22,174, 44,230, and 17,451 gas saved.
- Real Mantle ERC-8004 registry audit: one measured gas win and zero security
  false alarms.
- Static web viewer independently recomputes the packet hash.
- Publish path emits `EvidencePublished` on Mantle Sepolia when funded.
