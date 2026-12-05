import { apiPost } from '@/shared/lib/api';

export interface RunAccepted {
  runId: string;
  chatId: string;
  spaceId: string;
  traceId: string;
  status: string;
}

function generateIdempotencyKey(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function mapRunAccepted(res: {
  run_id: string;
  chat_id: string;
  space_id: string;
  trace_id: string;
  status: string;
}): RunAccepted {
  return {
    runId: res.run_id,
    chatId: res.chat_id,
    spaceId: res.space_id,
    traceId: res.trace_id,
    status: res.status,
  };
}

export async function startThreadRun(
  chatId: string,
  body: Record<string, unknown>,
  opts?: { idempotencyKey?: string; signal?: AbortSignal },
): Promise<RunAccepted> {
  const key = opts?.idempotencyKey ?? generateIdempotencyKey();
  const res = await apiPost<{
    run_id: string;
    chat_id: string;
    space_id: string;
    trace_id: string;
    status: string;
  }>(`/api/v1/ai/chat/${encodeURIComponent(chatId)}/runs`, body, {
    headers: { 'Idempotency-Key': key },
    signal: opts?.signal,
  });
  return mapRunAccepted(res);
}

export async function resumeThreadRun(
  chatId: string,
  body: Record<string, unknown>,
  opts?: { idempotencyKey?: string; signal?: AbortSignal },
): Promise<RunAccepted> {
  const key = opts?.idempotencyKey ?? generateIdempotencyKey();
  const res = await apiPost<{
    run_id: string;
    chat_id: string;
    space_id: string;
    trace_id: string;
    status: string;
  }>(`/api/v1/ai/chat/${encodeURIComponent(chatId)}/runs/resume`, body, {
    headers: { 'Idempotency-Key': key },
    signal: opts?.signal,
  });
  return mapRunAccepted(res);
}
