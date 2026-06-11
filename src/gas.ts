/**
 * Loads measured gas results (reports/gas.json, produced by scripts/measure_gas.cjs)
 * and attaches them to findings via the gasEstimateKey link. This is what turns
 * the static "save N slots" claim into a measured before/after number.
 */
import { existsSync, readFileSync } from "node:fs";
import type { Finding } from "./checks.js";
import type { GasResult } from "./evidence.js";

interface GasFile {
  schema: string;
  network: string;
  results: GasResult[];
}

export function loadGasResults(path: string): GasResult[] {
  if (!existsSync(path)) return [];
  const parsed = JSON.parse(readFileSync(path, "utf8")) as GasFile;
  return parsed.results ?? [];
}

/** Attach measured gas to any finding whose gasEstimateKey matches a result. */
export function attachGas(findings: Finding[], results: GasResult[]): Finding[] {
  const byKey = new Map(results.map((r) => [r.key, r]));
  return findings.map((f) => {
    if (!f.gasEstimateKey) return f;
    const r = byKey.get(f.gasEstimateKey);
    if (!r) return f;
    return {
      ...f,
      gas: { before: r.before, after: r.after, saved: r.saved, unit: "gas", method: r.method },
    };
  });
}
