import { test } from "node:test";
import assert from "node:assert/strict";
import {
  redactText,
  redactPayload,
  SENSITIVE_KEY_PARTS,
} from "../src/redact.js";

const TX_HASH = "0x" + "a".repeat(64); // 0x + 64 hex == a tx hash shape

test("redactText KEEPS a tx hash when the line has no secret keyword", () => {
  const line = `transaction confirmed: ${TX_HASH} on Mantle`;
  const out = redactText(line);
  assert.ok(out.includes(TX_HASH), "non-secret tx hash must be preserved verbatim");
  assert.equal(out, line, "a benign line must pass through unchanged");
});

test("redactText MASKS the hex on a line that contains a secret keyword", () => {
  const line = `private_key: ${TX_HASH}`;
  const out = redactText(line);
  assert.ok(!out.includes(TX_HASH), "hash must not survive on a secret line");
  assert.ok(out.includes("[REDACTED]"), "redaction marker must be present");
  // key name preserved
  assert.ok(/private[_-]?key/i.test(out));
});

test("key=value secrets get the value masked but the key name preserved", () => {
  const apiKey = redactText("api_key=sk-live-abc123XYZ");
  assert.equal(apiKey, "api_key=[REDACTED]");

  const secret = redactText("secret: hunter2");
  assert.equal(secret, "secret=[REDACTED]");

  const token = redactText("token=eyJhbGciOiJIUzI1NiJ9");
  assert.equal(token, "token=[REDACTED]");

  // the literal secret value must not leak
  assert.ok(!apiKey.includes("sk-live-abc123XYZ"));
  assert.ok(!secret.includes("hunter2"));
});

test("redactPayload masks keys containing sensitive parts, recursing into objects and arrays", () => {
  const input = {
    privateKey: "0xdeadbeef",
    apiKey: "sk-123",
    token: "jwt-here",
    name: "keep-me",
    count: 7,
    nested: {
      password: "hunter2",
      note: "this is fine",
      items: [{ seed: "12 word phrase" }, "plain-string", 42],
    },
  };
  const out = redactPayload(input) as Record<string, any>;

  // sensitive keys masked
  assert.equal(out.privateKey, "[REDACTED]");
  assert.equal(out.apiKey, "[REDACTED]");
  assert.equal(out.token, "[REDACTED]");
  assert.equal(out.nested.password, "[REDACTED]");
  assert.equal(out.nested.items[0].seed, "[REDACTED]");

  // non-secret values preserved through recursion
  assert.equal(out.name, "keep-me");
  assert.equal(out.count, 7);
  assert.equal(out.nested.note, "this is fine");
  assert.equal(out.nested.items[1], "plain-string");
  assert.equal(out.nested.items[2], 42);
});

test("SENSITIVE_KEY_PARTS is the documented non-empty list", () => {
  assert.ok(Array.isArray(SENSITIVE_KEY_PARTS) && SENSITIVE_KEY_PARTS.length > 0);
  for (const part of ["private", "secret", "token", "api_key"]) {
    assert.ok(SENSITIVE_KEY_PARTS.includes(part), `expected sensitive part: ${part}`);
  }
});
