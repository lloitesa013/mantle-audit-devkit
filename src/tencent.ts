/**
 * Tencent Hunyuan summary layer (ported from angelos_os/tencent_adapter.py).
 *
 * Default mode is `deterministic_adapter`: it produces a structured, reproducible
 * summary from the findings WITHOUT any network call — so the tool is fully
 * runnable offline and in CI. When HUNYUAN_API_KEY is set, it calls the real
 * Tencent Hunyuan OpenAI-compatible endpoint and records the live invocation id.
 *
 * Claim-safe boundary: this summary is a *cloud summarization layer*, NOT the
 * source of audit truth. The verified findings (and their measured gas) are the
 * truth; the summary only explains them.
 */
import { sha256Json } from "./canonical.js";
import type { Finding } from "./checks.js";

export const TENCENT_PROOF_SCHEMA = "mantle_audit_tencent_proof_v1";
const HUNYUAN_BASE = process.env.HUNYUAN_BASE_URL ?? "https://api.hunyuan.cloud.tencent.com/v1";

export interface TencentProof {
  schema: string;
  mode: string;            // "deterministic_adapter" | "hunyuan_live"
  service: string;
  region: string;
  model: string;
  invocation_id: string;
  summary: string;
  evidence_hash: string;
  integration_notes: Record<string, unknown>;
}

export interface AuditEvidence {
  target: string;
  verified: number;
  advisory: number;
  high: number;
  gas_findings: number;
  total_gas_saved: number;
  check_ids: string[];
}

export function auditEvidence(target: string, findings: Finding[]): AuditEvidence {
  const verified = findings.filter((f) => f.kind === "verified");
  const advisory = findings.filter((f) => f.kind === "advisory");
  const high = findings.filter((f) => f.severity === "high" && f.kind === "verified");
  const gasFindings = findings.filter((f) => f.category === "gas");
  const totalSaved = gasFindings.reduce((s, f) => s + (f.gas?.saved ?? 0), 0);
  return {
    target,
    verified: verified.length,
    advisory: advisory.length,
    high: high.length,
    gas_findings: gasFindings.length,
    total_gas_saved: totalSaved,
    check_ids: [...new Set(findings.map((f) => f.checkId))].sort(),
  };
}

function deterministicSummary(ev: AuditEvidence): string {
  const gasLine = ev.total_gas_saved > 0
    ? ` Measured gas savings across optimization findings total ${ev.total_gas_saved.toLocaleString()} gas.`
    : "";
  return (
    `Audit of ${ev.target}: ${ev.verified} verified finding(s) ` +
    `(${ev.high} high-severity) and ${ev.advisory} advisory note(s) across ` +
    `${ev.check_ids.length} Mantle-specific checks.${gasLine} ` +
    `This summary is a cloud summarization layer; the verified findings and ` +
    `measured gas are the source of truth, not this text.`
  );
}

async function liveSummary(ev: AuditEvidence, model: string): Promise<{ text: string; id: string }> {
  const apiKey = process.env.HUNYUAN_API_KEY!;
  const prompt =
    `You are a smart-contract audit assistant for the Mantle network. Summarize this audit ` +
    `result in 3-4 sentences for a developer. Be precise and do not invent findings beyond the ` +
    `data. Data: ${JSON.stringify(ev)}`;
  const res = await fetch(`${HUNYUAN_BASE}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: "You summarize Solidity audit results factually." },
        { role: "user", content: prompt },
      ],
      temperature: 0,
    }),
  });
  if (!res.ok) throw new Error(`Hunyuan API ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = (await res.json()) as {
    id?: string;
    choices?: { message?: { content?: string } }[];
  };
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error("Hunyuan returned no content");
  return { text, id: data.id ?? "hunyuan-live" };
}

export async function buildTencentProof(ev: AuditEvidence): Promise<TencentProof> {
  const service = process.env.TENCENT_CLOUD_SERVICE ?? "hunyuan-openai-compatible";
  const region = process.env.TENCENT_CLOUD_REGION ?? "ap-singapore";
  const model = process.env.TENCENT_HUNYUAN_MODEL ?? "hunyuan-lite";

  let mode = "deterministic_adapter";
  let invocationId = "local-deterministic-proof";
  let summary = deterministicSummary(ev);

  if (process.env.HUNYUAN_API_KEY) {
    try {
      const live = await liveSummary(ev, model);
      mode = "hunyuan_live";
      summary = live.text;
      invocationId = live.id;
    } catch (err) {
      // Fall back to deterministic summary but record the failure honestly.
      mode = "deterministic_adapter_after_live_error";
      invocationId = `live-error:${(err as Error).message.slice(0, 60)}`;
    }
  }

  const payload = { mode, service, region, model, invocation_id: invocationId, summary, evidence: ev };
  return {
    schema: TENCENT_PROOF_SCHEMA,
    mode,
    service,
    region,
    model,
    invocation_id: invocationId,
    summary,
    evidence_hash: sha256Json(payload),
    integration_notes: {
      requires_gpu: false,
      endpoint: `${HUNYUAN_BASE}/chat/completions`,
      live_upgrade_path: "Set HUNYUAN_API_KEY to replace the deterministic summary with a live Hunyuan call.",
      source_of_truth: "verified findings + measured gas, not this summary",
    },
  };
}
