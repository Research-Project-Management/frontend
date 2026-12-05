import { apiGet } from '@/shared/lib/api';
import { normalizeSpaceId } from './flux';

export interface AuditMessage {
  role: string;
  content: string;
}

export interface ModelCallAuditRecord {
  traceId: string;
  spaceId: string;
  model: string;
  role: string;
  messages: AuditMessage[];
  outputPreview: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  ok: boolean;
  error?: string | null;
  ts: number;
}

export async function getTraceAudit(
  traceId: string,
  spaceId?: string | null,
): Promise<ModelCallAuditRecord[]> {
  const clean = normalizeSpaceId(spaceId);
  const qs = clean ? `?spaceId=${encodeURIComponent(clean)}` : '';
  const rows = await apiGet<
    Array<{
      trace_id: string;
      space_id: string;
      model: string;
      role: string;
      messages: AuditMessage[];
      output_preview: string;
      input_tokens: number;
      output_tokens: number;
      latency_ms: number;
      ok: boolean;
      error?: string | null;
      ts: number;
    }>
  >(`/api/v1/ai/traces/${encodeURIComponent(traceId)}/audit${qs}`);

  return (Array.isArray(rows) ? rows : []).map((r) => ({
    traceId: r.trace_id,
    spaceId: r.space_id,
    model: r.model,
    role: r.role,
    messages: r.messages ?? [],
    outputPreview: r.output_preview,
    inputTokens: r.input_tokens,
    outputTokens: r.output_tokens,
    latencyMs: r.latency_ms,
    ok: r.ok,
    error: r.error ?? null,
    ts: r.ts,
  }));
}
