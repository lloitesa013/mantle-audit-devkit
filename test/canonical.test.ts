import { test } from "node:test";
import assert from "node:assert/strict";
import { canonicalJson, sha256Json } from "../src/canonical.js";

test("sha256Json is stable and key-order-independent", () => {
  const a = sha256Json({ a: 1, b: 2 });
  const b = sha256Json({ b: 2, a: 1 });
  assert.equal(a, b, "hash must not depend on insertion order of keys");
  // stable across repeated calls
  assert.equal(sha256Json({ a: 1, b: 2 }), a);
});

test("key-order independence holds for nested objects", () => {
  const x = sha256Json({ outer: { p: 1, q: 2 }, list: [1, 2] });
  const y = sha256Json({ list: [1, 2], outer: { q: 2, p: 1 } });
  assert.equal(x, y);
});

test("canonicalJson sorts keys and emits no spaces", () => {
  const s = canonicalJson({ z: 1, a: { d: [3, 2, 1], c: "hello" }, b: true });
  assert.equal(s, '{"a":{"c":"hello","d":[3,2,1]},"b":true,"z":1}');
  // no whitespace at all (canonical form uses separators (",",":") )
  assert.ok(!/\s/.test(s), "canonical JSON must contain no whitespace");
  // keys appear in sorted order
  assert.ok(s.indexOf('"a"') < s.indexOf('"b"'));
  assert.ok(s.indexOf('"b"') < s.indexOf('"z"'));
});

test("array element order is preserved (not sorted)", () => {
  assert.equal(canonicalJson([3, 1, 2]), "[3,1,2]");
});

test("known fixed input yields a fixed 64-hex hash", () => {
  const fixture = { z: 1, a: { d: [3, 2, 1], c: "hello" }, b: true };
  const h = sha256Json(fixture);
  // 64 lowercase hex characters
  assert.match(h, /^[0-9a-f]{64}$/);
  // golden value computed once from this implementation; locks the wire format
  assert.equal(
    h,
    "d33037e635782851cc0bacd928e3f4c5d6a959ccd24e9508955d31e2690a44f1",
  );
});
