/**
 * Canonical JSON + SHA-256, byte-compatible with the Python evidence layer
 * (angelos_os/dorahacks_common.py: json.dumps(sort_keys, ensure_ascii,
 * separators=(",",":"))). Keeping the exact same serialization means an
 * evidence hash produced here equals the one produced by the reference
 * Python implementation for the same payload — the audit packet is portable.
 */
import { createHash } from "node:crypto";

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };

function ensureAsciiString(s: string): string {
  // JSON.stringify already escapes ", \, and control chars. Python's
  // ensure_ascii additionally escapes every non-ASCII code unit as \uXXXX.
  const base = JSON.stringify(s);
  let out = "";
  for (let i = 0; i < base.length; i++) {
    const code = base.charCodeAt(i);
    out += code > 0x7f ? "\\u" + code.toString(16).padStart(4, "0") : base[i];
  }
  return out;
}

export function canonicalJson(value: unknown): string {
  const v = value as Json;
  if (v === null) return "null";
  if (typeof v === "boolean") return v ? "true" : "false";
  if (typeof v === "number") {
    if (!Number.isFinite(v)) throw new Error("cannot serialize non-finite number");
    return JSON.stringify(v);
  }
  if (typeof v === "string") return ensureAsciiString(v);
  if (Array.isArray(v)) return "[" + v.map(canonicalJson).join(",") + "]";
  if (typeof v === "object") {
    const keys = Object.keys(v).sort();
    return "{" + keys.map((k) => ensureAsciiString(k) + ":" + canonicalJson(v[k])).join(",") + "}";
  }
  throw new Error("unsupported value in canonical JSON: " + typeof v);
}

export function sha256Json(payload: unknown): string {
  return createHash("sha256").update(canonicalJson(payload), "utf8").digest("hex");
}
