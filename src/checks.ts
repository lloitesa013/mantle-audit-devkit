/**
 * Mantle-specific check pack.
 *
 * Claim-safe rule: every finding is either
 *   kind: "verified"  — the pattern is deterministically present (exact line),
 *                       and where applicable a runnable proof is attached
 *   kind: "advisory"  — heuristic; honestly labeled as requiring human review
 * We never present an advisory as a confirmed vulnerability.
 */

export interface Finding {
  checkId: string;
  title: string;
  severity: "high" | "medium" | "low" | "info";
  kind: "verified" | "advisory";
  line: number;            // 1-based
  snippet: string;
  message: string;
  mantleNote: string;      // why this matters specifically on Mantle
  proof?: string;          // how to reproduce/verify (command or test)
}

export interface CheckContext {
  source: string;
  lines: string[];
  file: string;
}

export type Check = (ctx: CheckContext) => Finding[];

const stripComments = (line: string) => line.replace(/\/\/.*$/, "");

function grepLines(
  ctx: CheckContext,
  re: RegExp,
  make: (line: number, text: string) => Finding | null,
): Finding[] {
  const out: Finding[] = [];
  ctx.lines.forEach((raw, i) => {
    const text = stripComments(raw);
    if (re.test(text)) {
      const f = make(i + 1, raw.trim());
      if (f) out.push(f);
    }
  });
  return out;
}

/* ── 1. transfer()/send() gas stipend ─────────────────────────────────── */
export const checkTransferSend: Check = (ctx) =>
  grepLines(ctx, /\.\s*(transfer|send)\s*\(/, (line, snippet) => {
    if (/\b(safeTransfer|transferFrom|safeTransferFrom)\b/.test(snippet)) return null;
    return {
      checkId: "mantle-001-gas-stipend",
      title: "transfer()/send() relies on the 2300 gas stipend",
      severity: "high",
      kind: "verified",
      line,
      snippet,
      message:
        "Native-token transfer via .transfer()/.send() forwards a fixed 2300 gas. " +
        "Recipient contracts with non-trivial receive() will revert.",
      mantleNote:
        "On Mantle the native token is MNT and the gas schedule differs from L1 Ethereum " +
        "(tokenRatio-based pricing). Fixed-stipend assumptions are even less safe than on L1. " +
        "Use call{value: ...}(\"\") with a reentrancy guard.",
      proof:
        "Deploy a recipient with a receive() that writes one storage slot; " +
        ".transfer() to it reverts while call{value:}() succeeds. (test/gas-stipend.test.cjs)",
    };
  });

/* ── 2. tx.origin auth ────────────────────────────────────────────────── */
export const checkTxOrigin: Check = (ctx) =>
  grepLines(ctx, /\btx\.origin\b/, (line, snippet) => ({
    checkId: "mantle-002-tx-origin",
    title: "tx.origin used (authentication bypass / AA incompatibility)",
    severity: "high",
    kind: "verified",
    line,
    snippet,
    message: "tx.origin authentication is phishable and breaks under account abstraction.",
    mantleNote:
      "Agentic wallets and smart accounts (exactly what the Mantle AI ecosystem promotes) " +
      "never have tx.origin == msg.sender. This check exists because AI-agent-driven " +
      "contracts are first-class citizens on Mantle.",
    proof: "Static: any contract calling through an intermediary makes tx.origin != msg.sender.",
  }));

/* ── 3. block.number used as a clock ──────────────────────────────────── */
export const checkBlockNumberTime: Check = (ctx) =>
  grepLines(ctx, /block\.number\s*[+\-<>*]|[+\-<>]\s*block\.number/, (line, snippet) => ({
    checkId: "mantle-003-block-number-clock",
    title: "block.number used in time arithmetic",
    severity: "medium",
    kind: "verified",
    line,
    snippet,
    message: "Block height is used as a proxy for elapsed time.",
    mantleNote:
      "Mantle L2 block cadence is not Ethereum's ~12s and may change with network upgrades. " +
      "Durations derived from block counts silently shift. Use block.timestamp.",
    proof: "Static: L2 block time != L1 block time is a documented Mantle property.",
  }));

/* ── 4. selfdestruct ──────────────────────────────────────────────────── */
export const checkSelfdestruct: Check = (ctx) =>
  grepLines(ctx, /\bselfdestruct\s*\(/, (line, snippet) => ({
    checkId: "mantle-004-selfdestruct",
    title: "selfdestruct is deprecated and semantics-shifted",
    severity: "medium",
    kind: "verified",
    line,
    snippet,
    message: "Post-Dencun, selfdestruct no longer clears code except same-tx creation.",
    mantleNote:
      "Mantle tracks upstream EVM changes; relying on selfdestruct for upgrades or refunds " +
      "is broken on current Mantle EVM versions.",
    proof: "Static: EIP-6780 behavior, verifiable on a Mantle fork.",
  }));

/* ── 5. native-token (MNT) assumption ─────────────────────────────────── */
export const checkNativeTokenAssumption: Check = (ctx) => {
  const out: Finding[] = [];
  ctx.lines.forEach((raw, i) => {
    const text = stripComments(raw);
    if (/msg\.value\s*(==|>=|<=|>|<)\s*[\d_.]+\s*ether\b/.test(text)) {
      out.push({
        checkId: "mantle-005-native-mnt",
        title: "msg.value compared against an `ether`-denominated literal",
        severity: "medium",
        kind: "verified",
        line: i + 1,
        snippet: raw.trim(),
        message:
          "A fixed `N ether` literal is compared against msg.value, implying a price " +
          "denominated in the native token.",
        mantleNote:
          "On Mantle, msg.value is MNT, not ETH. `1 ether` is just 1e18 wei of MNT — " +
          "an ETH-priced mint/fee ported unchanged is mispriced by the MNT/ETH ratio. " +
          "Price in USD via an oracle, or document MNT denomination explicitly.",
        proof:
          "Static: native token on Mantle is MNT (chain config). Price impact = ETH/MNT ratio.",
      });
    }
  });
  return out;
};

/* ── 6. calldata size → Mantle DA fee ─────────────────────────────────── */
export const checkCalldataDaFee: Check = (ctx) => {
  const out: Finding[] = [];
  const fnRe = /function\s+(\w+)\s*\(([^)]*)\)/g;
  let m: RegExpExecArray | null;
  while ((m = fnRe.exec(ctx.source)) !== null) {
    const [, name, params] = m;
    const line = ctx.source.slice(0, m.index).split("\n").length;
    const heavy = (params.match(/\b(string|bytes)\b(?!\d)/g) ?? []).length;
    const total = params.trim() === "" ? 0 : params.split(",").length;
    if (heavy >= 2 || total >= 7) {
      out.push({
        checkId: "mantle-006-calldata-da",
        title: `function ${name} carries heavy calldata (${total} params, ${heavy} dynamic)`,
        severity: "low",
        kind: "advisory",
        line,
        snippet: `function ${name}(${params.trim().slice(0, 80)}…)`,
        message: "Large calldata payloads inflate the per-tx data fee.",
        mantleNote:
          "Mantle's tx cost = L2 execution + DA/rollup data component (EigenDA). The data " +
          "component scales with calldata bytes, so packing structs, using bytes32 over " +
          "string, and uint96/uint128 packing directly cuts user fees.",
        proof:
          "Measure: estimateGas + Mantle gas oracle on a fork for original vs packed " +
          "signature (scaffold in test/calldata-fee.test.cjs).",
      });
    }
  }
  return out;
};

/* ── 7. storage packing ───────────────────────────────────────────────── */
const TYPE_BYTES: Record<string, number> = {
  bool: 1, address: 20, uint8: 1, uint16: 2, uint32: 4, uint48: 6, uint64: 8,
  uint96: 12, uint128: 16, uint160: 20, uint192: 24, uint256: 32, uint: 32,
  int8: 1, int16: 2, int32: 4, int64: 8, int128: 16, int256: 32, int: 32,
  bytes1: 1, bytes2: 2, bytes4: 4, bytes8: 8, bytes16: 16, bytes32: 32,
};

function slotsSequential(sizes: number[]): number {
  let slots = 0, used = 0;
  for (const s of sizes) {
    if (used + s > 32) { slots += 1; used = s; }
    else used += s;
  }
  if (used > 0) slots += 1;
  return slots;
}

function slotsOptimal(sizes: number[]): number {
  // first-fit decreasing
  const sorted = [...sizes].sort((a, b) => b - a);
  const bins: number[] = [];
  for (const s of sorted) {
    const i = bins.findIndex((b) => b + s <= 32);
    if (i === -1) bins.push(s);
    else bins[i] += s;
  }
  return bins.length;
}

export const checkStoragePacking: Check = (ctx) => {
  const out: Finding[] = [];
  const structRe = /struct\s+(\w+)\s*\{([^}]*)\}/g;
  let m: RegExpExecArray | null;
  while ((m = structRe.exec(ctx.source)) !== null) {
    const [, name, rawBody] = m;
    const body = rawBody.replace(/\/\/[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
    const line = ctx.source.slice(0, m.index).split("\n").length;
    const sizes: number[] = [];
    for (const field of body.split(";")) {
      const t = field.trim().split(/\s+/)[0];
      if (!t) continue;
      sizes.push(TYPE_BYTES[t] ?? 32); // unknown/dynamic types take a full slot
    }
    if (sizes.length < 2) continue;
    const seq = slotsSequential(sizes);
    const opt = slotsOptimal(sizes);
    if (opt < seq) {
      out.push({
        checkId: "mantle-007-storage-packing",
        title: `struct ${name}: ${seq} slots declared, ${opt} possible (save ${seq - opt})`,
        severity: "low",
        kind: "verified",
        line,
        snippet: `struct ${name} { … ${sizes.length} fields … }`,
        message:
          `Reordering fields packs ${name} into ${opt} storage slot(s) instead of ${seq}, ` +
          `saving ~${(seq - opt) * 20000} gas on first write per instance.`,
        mantleNote:
          "Storage writes are part of the L2 execution fee on Mantle; for high-volume " +
          "consumer dApps (the hackathon's target workload) packed structs compound savings.",
        proof:
          "Deterministic: slot layout computed from Solidity packing rules; " +
          "verify with `forge inspect`/hardhat storage layout or the generated gas test.",
      });
    }
  }
  return out;
};

export const ALL_CHECKS: Check[] = [
  checkTransferSend,
  checkTxOrigin,
  checkBlockNumberTime,
  checkSelfdestruct,
  checkNativeTokenAssumption,
  checkCalldataDaFee,
  checkStoragePacking,
];

export function runChecks(file: string, source: string): Finding[] {
  const ctx: CheckContext = { file, source, lines: source.split(/\r?\n/) };
  return ALL_CHECKS.flatMap((c) => c(ctx)).sort((a, b) => a.line - b.line);
}
