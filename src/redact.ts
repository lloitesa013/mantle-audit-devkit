/**
 * Secret redaction, ported from angelos_os/agent_policy_gate.py.
 *
 * The audit packet is published (its hash on-chain, its URI public), so before
 * sealing we recursively strip secrets. Invariant preserved from the source:
 * a tx hash (0x + 64 hex) is KEPT unless it appears on a line with a secret
 * keyword; only secret material is masked.
 */

export const SENSITIVE_KEY_PARTS = [
  "api_key", "apikey", "auth", "mnemonic", "password",
  "private", "secret", "seed", "token",
] as const;

const HEX_PRIVATE_KEY_RE = /\b0x[a-fA-F0-9]{64}\b/g;
const KEY_VALUE_SECRET_RE =
  /\b(api[_-]?key|secret|token|private[_-]?key|mnemonic|seed)\s*[:=]\s*([^\s,;]+)/gi;

function isSensitiveKey(key: string): boolean {
  const lowered = key.toLowerCase();
  return SENSITIVE_KEY_PARTS.some((part) => lowered.includes(part));
}

function redactHexIfSecretContext(text: string): string {
  return text.replace(HEX_PRIVATE_KEY_RE, (match, offset: number) => {
    const lineStart = text.lastIndexOf("\n", offset - 1) + 1;
    let lineEnd = text.indexOf("\n", offset);
    if (lineEnd < 0) lineEnd = text.length;
    const line = text.slice(lineStart, lineEnd).toLowerCase();
    return SENSITIVE_KEY_PARTS.some((p) => line.includes(p)) ? "[REDACTED_HEX_SECRET]" : match;
  });
}

export function redactText(text: string): string {
  const afterKv = text.replace(KEY_VALUE_SECRET_RE, (_m, key: string) => `${key}=[REDACTED]`);
  return redactHexIfSecretContext(afterKv);
}

export function redactPayload(value: unknown): unknown {
  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      out[key] = isSensitiveKey(key) ? "[REDACTED]" : redactPayload(item);
    }
    return out;
  }
  if (Array.isArray(value)) return value.map(redactPayload);
  if (typeof value === "string") return redactText(value);
  return value;
}

export const REDACTION_REPORT = {
  mode: "recursive_key_and_pattern_redaction",
  sensitive_key_parts: [...SENSITIVE_KEY_PARTS],
  hex_private_key_pattern: true,
} as const;
