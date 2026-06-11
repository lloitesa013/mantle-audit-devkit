/**
 * Mantle-specific check pack.
 *
 * Claim-safe rule: every finding is either
 *   kind: "verified"  — the pattern is deterministically present (exact line),
 *                       and where applicable a runnable proof is attached
 *   kind: "advisory"  — heuristic; honestly labeled as requiring human review
 * We never present an advisory as a confirmed vulnerability.
 */

export interface GasEvidence {
  before: number;          // measured gas for the unoptimized form
  after: number;           // measured gas for the optimized form
  saved: number;           // before - after
  unit: "gas";
  method: string;          // how it was measured (which harness / what op)
}

export interface Finding {
  checkId: string;
  title: string;
  severity: "high" | "medium" | "low" | "info";
  kind: "verified" | "advisory";
  category: "security" | "gas";   // what this finding is about
  line: number;            // 1-based
  snippet: string;
  message: string;
  mantleNote: string;      // why this matters specifically on Mantle
  proof?: string;          // how to reproduce/verify (command or test)
  gasEstimateKey?: string; // links to a measured GasEvidence by key (filled post-measurement)
  gas?: GasEvidence;       // real before/after, injected after Hardhat measurement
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
      category: "security",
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
        "Executable: `npm run test:proofs` deploys a recipient whose receive() " +
        "writes a storage slot; .transfer() to it reverts (out of the 2300 stipend) " +
        "while call{value:}() succeeds. (test-proofs/gas-stipend.test.cjs)",
    };
  });

/* ── 2. tx.origin auth ────────────────────────────────────────────────── */
export const checkTxOrigin: Check = (ctx) =>
  grepLines(ctx, /\btx\.origin\b/, (line, snippet) => ({
    checkId: "mantle-002-tx-origin",
    title: "tx.origin used (authentication bypass / AA incompatibility)",
    severity: "high",
    kind: "verified",
    category: "security",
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
    category: "security",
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
    category: "security",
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
        category: "security",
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
        category: "gas",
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
        category: "gas",
        line,
        snippet: `struct ${name} { … ${sizes.length} fields … }`,
        message:
          `Reordering fields packs ${name} into ${opt} storage slot(s) instead of ${seq}. ` +
          `Each saved cold slot is one fewer SSTORE (~22,100 gas) on first write per instance. ` +
          `Run \`npm run gas\` to attach the exact measured before/after for this struct.`,
        mantleNote:
          "Storage writes are part of the L2 execution fee on Mantle; for high-volume " +
          "consumer dApps (the hackathon's target workload) packed structs compound savings.",
        gasEstimateKey: `storage-packing:${name}`,
        proof:
          "Measured: Hardhat deploys original vs. packed harness and records SSTORE gas " +
          "(npm run gas). Slot layout is also deterministic from Solidity packing rules.",
      });
    }
  }
  return out;
};

/* ── helpers for body/function-scoped checks ──────────────────────────── */
interface FunctionBlock {
  name: string;
  header: string;        // the full `function ...(...) ... {` header text
  params: string;
  body: string;
  startLine: number;     // 1-based line of the function keyword
  modifiers: string;     // text between ) and {
}

function extractFunctions(source: string): FunctionBlock[] {
  const out: FunctionBlock[] = [];
  const headRe = /function\s+(\w+)\s*\(([^)]*)\)([^{;]*)\{/g;
  let m: RegExpExecArray | null;
  while ((m = headRe.exec(source)) !== null) {
    const [full, name, params, modifiers] = m;
    const bodyStart = m.index + full.length;
    // brace-match to find the function body end
    let depth = 1, i = bodyStart;
    for (; i < source.length && depth > 0; i++) {
      if (source[i] === "{") depth++;
      else if (source[i] === "}") depth--;
    }
    out.push({
      name,
      header: full,
      params,
      modifiers,
      body: source.slice(bodyStart, i - 1),
      startLine: source.slice(0, m.index).split("\n").length,
    });
  }
  return out;
}

function lineOffsetIn(source: string, fn: FunctionBlock, idxInBody: number): number {
  const absolute = source.indexOf(fn.body) + idxInBody;
  return source.slice(0, absolute).split("\n").length;
}

/* ── 8. storage variable read repeatedly inside a loop ────────────────── */
export const checkStorageReadInLoop: Check = (ctx) => {
  const out: Finding[] = [];
  // collect state variable names (top-level declarations, not inside functions)
  const stateVars = collectStateVars(ctx.source);
  for (const fn of extractFunctions(ctx.source)) {
    const loopRe = /\b(for|while)\s*\(/g;
    let lm: RegExpExecArray | null;
    while ((lm = loopRe.exec(fn.body)) !== null) {
      // brace-match the loop body
      const braceIdx = fn.body.indexOf("{", lm.index);
      if (braceIdx < 0) continue;
      let depth = 1, j = braceIdx + 1;
      for (; j < fn.body.length && depth > 0; j++) {
        if (fn.body[j] === "{") depth++;
        else if (fn.body[j] === "}") depth--;
      }
      const loopBody = fn.body.slice(braceIdx + 1, j - 1);
      for (const v of stateVars) {
        const reads = (loopBody.match(new RegExp(`\\b${v}\\b`, "g")) ?? []).length;
        if (reads >= 2) {
          out.push({
            checkId: "mantle-008-storage-read-in-loop",
            title: `state variable \`${v}\` read repeatedly inside a loop in ${fn.name}()`,
            severity: "low",
            kind: "advisory",
            category: "gas",
            line: lineOffsetIn(ctx.source, fn, lm.index),
            snippet: `${lm[1]} (...) { … ${v} read ${reads}× … }`,
            message:
              `\`${v}\` is a storage variable read ${reads} times inside a loop. Each read is a ` +
              `warm SLOAD (~100 gas) that compounds per iteration; cache it in a memory/stack ` +
              `local before the loop.`,
            mantleNote:
              "Loop SLOADs are pure L2 execution gas on Mantle and scale with iteration count — " +
              "caching is a direct user-fee reduction for batch/consumer flows.",
            proof:
              "Heuristic (occurrence count). Confirm by caching to a local and re-measuring with " +
              "npm run gas; SLOAD→MLOAD swap is a documented optimization.",
          });
          break; // one finding per loop is enough
        }
      }
    }
  }
  return out;
};

/* ── 9. public function with array/struct/string args could be external ── */
export const checkPublicCouldBeExternal: Check = (ctx) => {
  const out: Finding[] = [];
  for (const fn of extractFunctions(ctx.source)) {
    if (!/\bpublic\b/.test(fn.modifiers)) continue;
    // only flag when it takes a reference-type arg that would copy calldata→memory
    if (!/\b(calldata|memory)\b/.test(fn.params) && !/\b(string|bytes|\[\])\b/.test(fn.params)) continue;
    if (/\bvirtual\b/.test(fn.modifiers)) continue; // may need public for overrides
    out.push({
      checkId: "mantle-009-public-could-be-external",
      title: `public function ${fn.name}() with reference-type args could be external`,
      severity: "low",
      kind: "advisory",
      category: "gas",
      line: fn.startLine,
      snippet: fn.header.replace(/\s+/g, " ").slice(0, 90) + "…",
      message:
        `${fn.name}() is \`public\` and takes reference-type arguments. If it is never called ` +
        `internally, marking it \`external\` lets arguments stay in calldata instead of being ` +
        `copied to memory, saving gas per call.`,
      mantleNote:
        "calldata-vs-memory copies are L2 execution gas on Mantle; for hot user-facing entry " +
        "points this is a free saving once internal-call usage is confirmed absent.",
      proof:
        "Heuristic: requires confirming no internal callers. Change to external and re-measure " +
        "with npm run gas.",
    });
  }
  return out;
};

/* ── 10. loop counter increment without unchecked block ───────────────── */
export const checkUncheckedLoopIncrement: Check = (ctx) => {
  const out: Finding[] = [];
  for (const fn of extractFunctions(ctx.source)) {
    const forRe = /for\s*\([^;]*;[^;]*;\s*(\w+)\s*(?:\+\+|\+=\s*1)\s*\)/g;
    let fm: RegExpExecArray | null;
    while ((fm = forRe.exec(fn.body)) !== null) {
      // already inside an unchecked block? look back 60 chars of CODE (strip
      // comments so a comment mentioning "unchecked" can't suppress the finding)
      const before = fn.body
        .slice(Math.max(0, fm.index - 60), fm.index)
        .replace(/\/\/[^\n]*/g, "")
        .replace(/\/\*[\s\S]*?\*\//g, "");
      if (/\bunchecked\b/.test(before)) continue;
      out.push({
        checkId: "mantle-010-unchecked-increment",
        title: `loop counter \`${fm[1]}++\` not wrapped in unchecked in ${fn.name}()`,
        severity: "info",
        kind: "advisory",
        category: "gas",
        line: lineOffsetIn(ctx.source, fn, fm.index),
        snippet: fm[0].trim(),
        message:
          `The loop counter \`${fm[1]}\` increments under Solidity 0.8 overflow checks. When the ` +
          `counter provably cannot overflow, \`unchecked { ++${fm[1]}; }\` removes the check ` +
          `(~30–80 gas/iteration).`,
        mantleNote:
          "Per-iteration overflow checks are L2 execution gas on Mantle; in large batch loops the " +
          "saving compounds linearly with iteration count.",
        proof:
          "Advisory: only valid when overflow is impossible. Apply unchecked and re-measure with " +
          "npm run gas.",
      });
    }
  }
  return out;
};

/* ── 11. revert/require string longer than 32 bytes ───────────────────── */
export const checkLongRevertString: Check = (ctx) => {
  const out: Finding[] = [];
  // Single-statement scope: never cross a newline or ';' so the matched string
  // belongs to this require/revert (avoids spanning into later code).
  const re = /\b(require|revert)\s*\([^;\n]*?["']([^"'\n]{33,})["']/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(ctx.source)) !== null) {
    const line = ctx.source.slice(0, m.index).split("\n").length;
    out.push({
      checkId: "mantle-011-long-revert-string",
      title: `${m[1]}() message exceeds 32 bytes (${m[2].length} chars)`,
      severity: "info",
      kind: "verified",
      category: "gas",
      line,
      snippet: `${m[1]}(… "${m[2].slice(0, 40)}${m[2].length > 40 ? "…" : ""}")`,
      message:
        `The ${m[1]} string is ${m[2].length} bytes; strings over 32 bytes occupy extra words, ` +
        `raising both deployment cost and per-revert cost. Use a short code or a custom error ` +
        `(\`error X();\` + \`revert X();\`).`,
      mantleNote:
        "Deployment bytecode and revert data both contribute to Mantle fees (execution + DA). " +
        "Custom errors are the cheapest revert mechanism and cut both components.",
      proof:
        "Deterministic: string length is measured from source. Custom-error conversion is a " +
        "documented gas optimization.",
    });
  }
  return out;
};

/* ── 12. state variable never written → constant/immutable candidate ──── */
export const checkConstantCandidate: Check = (ctx) => {
  const out: Finding[] = [];
  const decls = collectStateVarDecls(ctx.source);
  for (const d of decls) {
    if (/\b(constant|immutable)\b/.test(d.decl)) continue;
    // Only value types can be constant/immutable — never mappings or arrays.
    if (/\bmapping\b/.test(d.decl) || /\[\s*\]/.test(d.decl)) continue;
    // Declaration initializer: an `=` that is not part of `==`, `=>`, `>=`,
    // `<=`, or `!=`. mapping `=>` is already excluded above.
    const declaredWithInit = /[^=!<>]=\s*[^=>][^;]*;/.test(d.decl) ? 1 : 0;
    // Runtime assignments to `name` (not `name[...]`, not `==`).
    const assignRe = new RegExp(`\\b${d.name}\\s*=(?![=>])`, "g");
    const assigns = (ctx.source.match(assignRe) ?? []).length;
    if (assigns <= declaredWithInit && declaredWithInit === 1) {
      out.push({
        checkId: "mantle-012-constant-candidate",
        title: `state variable \`${d.name}\` is set once and never reassigned`,
        severity: "info",
        kind: "advisory",
        category: "gas",
        line: d.line,
        snippet: d.decl.trim().slice(0, 80),
        message:
          `\`${d.name}\` appears to be initialized once and never reassigned. If it is set at ` +
          `declaration use \`constant\`; if set in the constructor use \`immutable\`. Both move ` +
          `the value into bytecode and replace each SLOAD (~2,100/100 gas) with a PUSH.`,
        mantleNote:
          "Eliminating storage reads removes L2 execution gas on every access on Mantle — a " +
          "compounding saving for frequently-read config values.",
        proof:
          "Heuristic (assignment count). Confirm no runtime writes, mark constant/immutable, and " +
          "re-measure with npm run gas.",
      });
    }
  }
  return out;
};

/* ── state variable collection helpers ────────────────────────────────── */
interface StateVarDecl { name: string; decl: string; line: number }

function topLevelRegions(source: string): string {
  // Blank function bodies (locals) AND struct bodies (struct fields are not
  // contract state variables — important for ERC-7201 namespaced-storage
  // contracts where most "vars" live inside structs).
  let out = source.replace(/struct\s+\w+\s*\{[^}]*\}/g, "struct _ {}");
  for (const fn of extractFunctions(source)) {
    out = out.split(fn.body).join(" ".repeat(Math.min(fn.body.length, 1)));
  }
  return out;
}

const STATE_VAR_RE =
  /\b(address|bool|string|bytes\d*|uint\d*|int\d*|mapping\s*\([^)]*\))\s+(?:public\s+|private\s+|internal\s+|constant\s+|immutable\s+)*(\w+)\s*(=[^;]+)?;/g;

function collectStateVarDecls(source: string): StateVarDecl[] {
  const region = topLevelRegions(source);
  const out: StateVarDecl[] = [];
  let m: RegExpExecArray | null;
  STATE_VAR_RE.lastIndex = 0;
  while ((m = STATE_VAR_RE.exec(region)) !== null) {
    const name = m[2];
    if (!name) continue;
    out.push({
      name,
      decl: m[0],
      line: source.indexOf(m[0]) >= 0 ? source.slice(0, source.indexOf(m[0])).split("\n").length : 1,
    });
  }
  return out;
}

function collectStateVars(source: string): string[] {
  return collectStateVarDecls(source)
    .filter((d) => !/\b(constant|immutable)\b/.test(d.decl))
    .map((d) => d.name);
}

export const ALL_CHECKS: Check[] = [
  checkTransferSend,
  checkTxOrigin,
  checkBlockNumberTime,
  checkSelfdestruct,
  checkNativeTokenAssumption,
  checkCalldataDaFee,
  checkStoragePacking,
  checkStorageReadInLoop,
  checkPublicCouldBeExternal,
  checkUncheckedLoopIncrement,
  checkLongRevertString,
  checkConstantCandidate,
];

export function runChecks(file: string, source: string): Finding[] {
  const ctx: CheckContext = { file, source, lines: source.split(/\r?\n/) };
  return ALL_CHECKS.flatMap((c) => c(ctx)).sort((a, b) => a.line - b.line);
}
