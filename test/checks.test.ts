import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { runChecks, ALL_CHECKS, type Finding } from "../src/checks.js";

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const samplePath = (name: string) => join(REPO_ROOT, "sample", name);

function load(name: string): { file: string; findings: Finding[] } {
  const file = `sample/${name}`;
  const source = readFileSync(samplePath(name), "utf8");
  return { file, findings: runChecks(file, source) };
}

/** Distinct mantle-NNN prefixes present in a finding set. */
function checkPrefixes(findings: Finding[]): string[] {
  return [
    ...new Set(findings.map((f) => f.checkId.split("-").slice(0, 2).join("-"))),
  ].sort();
}

test("ALL_CHECKS is a non-empty list of check functions", () => {
  assert.ok(Array.isArray(ALL_CHECKS) && ALL_CHECKS.length > 0);
  for (const c of ALL_CHECKS) assert.equal(typeof c, "function");
});

test("LaunchpadVault fires mantle-001..007 with the correct verified/advisory split", () => {
  const { findings } = load("LaunchpadVault.sol");

  // every security check 001..007 is represented
  for (const id of ["001", "002", "003", "004", "005", "006", "007"]) {
    assert.ok(
      findings.some((f) => f.checkId.startsWith(`mantle-${id}`)),
      `expected mantle-${id} to fire on LaunchpadVault`,
    );
  }
  assert.deepEqual(checkPrefixes(findings), [
    "mantle-001",
    "mantle-002",
    "mantle-003",
    "mantle-004",
    "mantle-005",
    "mantle-006",
    "mantle-007",
  ]);

  const verified = findings.filter((f) => f.kind === "verified");
  const advisory = findings.filter((f) => f.kind === "advisory");
  const high = findings.filter(
    (f) => f.severity === "high" && f.kind === "verified",
  );

  // exactly 3 high-severity verified findings
  assert.equal(high.length, 3, "LaunchpadVault must yield exactly 3 high verified findings");

  // verified + advisory partition the whole set
  assert.equal(verified.length + advisory.length, findings.length);
  // ground truth from this sample: 7 verified, 1 advisory (8 total)
  assert.equal(findings.length, 8);
  assert.equal(verified.length, 7);
  assert.equal(advisory.length, 1);
});

test("every finding declares a valid kind, severity and category", () => {
  const { findings } = load("LaunchpadVault.sol");
  for (const f of findings) {
    assert.ok(["verified", "advisory"].includes(f.kind));
    assert.ok(["high", "medium", "low", "info"].includes(f.severity));
    assert.ok(["security", "gas"].includes(f.category));
    assert.ok(typeof f.line === "number" && f.line >= 1);
  }
});

test("BatchDistributor fires mantle-008..012", () => {
  const { findings } = load("BatchDistributor.sol");
  for (const id of ["008", "009", "010", "011", "012"]) {
    assert.ok(
      findings.some((f) => f.checkId.startsWith(`mantle-${id}`)),
      `expected mantle-${id} to fire on BatchDistributor`,
    );
  }
  assert.deepEqual(checkPrefixes(findings), [
    "mantle-008",
    "mantle-009",
    "mantle-010",
    "mantle-011",
    "mantle-012",
  ]);
});

test("no false positives: mantle-011 and mantle-012 do NOT fire on LaunchpadVault", () => {
  const { findings } = load("LaunchpadVault.sol");
  assert.ok(
    !findings.some((f) => f.checkId.startsWith("mantle-011")),
    "mantle-011 (long revert string) must not fire on LaunchpadVault",
  );
  assert.ok(
    !findings.some((f) => f.checkId.startsWith("mantle-012")),
    "mantle-012 (constant candidate) must not fire on LaunchpadVault",
  );
});

test("no cross-contamination: gas-only checks 008..010 do not fire on the security sample", () => {
  const { findings } = load("LaunchpadVault.sol");
  for (const id of ["008", "009", "010"]) {
    assert.ok(
      !findings.some((f) => f.checkId.startsWith(`mantle-${id}`)),
      `mantle-${id} must not fire on LaunchpadVault`,
    );
  }
});
