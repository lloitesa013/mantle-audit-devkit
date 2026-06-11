# Live Runbook — Tencent Hunyuan + Mantle on-chain proof

Everything in this DevKit runs fully offline by default (deterministic Tencent
summary, local evidence packet). This runbook turns on the two *live* pieces
that make the demo strongest: a real Hunyuan summary and a real on-chain
`EvidencePublished` transaction on Mantle Sepolia.

Do these once; then the demo and the web viewer show real, verifiable artifacts.

## 0. One-time setup

```bash
cd mantle_hackathon/mantle-proof-auditor
npm install
cp .env.example .env        # then fill in the two secrets below
```

## 1. Tencent Hunyuan API key (Track 5 sponsor)

1. In the Tencent Cloud console, enable **Hunyuan** and create an API key for the
   OpenAI-compatible endpoint (`https://api.hunyuan.cloud.tencent.com/v1`).
2. Put it in `.env`:
   ```
   HUNYUAN_API_KEY=sk-...
   TENCENT_HUNYUAN_MODEL=hunyuan-lite
   ```
3. Verify it switched from deterministic to live:
   ```bash
   npx tsx src/cli.ts audit sample/LaunchpadVault.sol --seal --out reports
   ```
   The console line `tencent summary (hunyuan_live): …` confirms a live call.
   If the key is missing/invalid it falls back to `deterministic_adapter` and
   records the reason honestly — it never fakes a live call.

## 2. Mantle Sepolia wallet + faucet (on-chain proof)

> Use a **dedicated throwaway wallet**. Never put a real wallet's key in `.env`.

1. Create a fresh wallet (e.g. a new MetaMask account) and copy its private key.
2. Get test MNT from the faucet: https://faucet.sepolia.mantle.xyz
3. Fill `.env`:
   ```
   MANTLE_RPC_URL=https://rpc.sepolia.mantle.xyz
   MANTLE_PRIVATE_KEY=0x...        # the throwaway wallet only
   MANTLE_CHAIN_ID=5003
   ```

## 3. Seal + publish on-chain

```bash
npm run gas                                   # measure real before/after gas
npx tsx src/cli.ts audit sample/LaunchpadVault.sol --seal --publish --out reports
```

The publish step prints JSON with `registryAddress`, `txHash`, `proofId`, and
`explorerTx`. Open `explorerTx` — you'll see the `EvidencePublished` event with
the packet hash.

**Reuse the registry** on later runs so you don't redeploy each time: copy the
printed `registryAddress` into `.env` as `MANTLE_REGISTRY_ADDRESS=0x...`.

## 4. Prove it in the browser (the killer demo moment)

```bash
# serve the repo root so the viewer can fetch reports/
python -m http.server 8099
# open http://127.0.0.1:8099/web/index.html
```

The viewer loads `reports/LaunchpadVault.evidence.json`, recomputes the packet
hash in-browser, and you paste the on-chain `evidenceHash` (from the explorer
event) into the box → it shows **MATCH**. That is the proof-carrying guarantee:
the published report is byte-for-byte what was anchored on Mantle.

## Submission artifacts produced

- `reports/LaunchpadVault.evidence.json` — the sealed audit packet (the URI)
- the Mantle Sepolia **contract address** (MantleEvidenceRegistry) — required field
- the **tx hash** of the `EvidencePublished` event — shown in the demo
- `reports/LaunchpadVault.audit.md` — human-readable report
