import { contractPostPath } from '@/shared/lib/contract-api';
import type { ApiSchema } from '@/shared/lib/typed-api';
import type { SpaceType } from '@/shared/types/space.types';

type QueryDto = ApiSchema<'QueryDto'>;
type ResumeDto = ApiSchema<'ResumeDto'>;
type RunAcceptedDto = ApiSchema<'RunAcceptedResponseDto'>;

export interface RunAccepted {
  runId: string;
  chatId: string;
  spaceId: string;
  spaceType: SpaceType;
  traceId: string;
  status: string;
}

function generateIdempotencyKey(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function mapRunAccepted(res: RunAcceptedDto): RunAccepted {
  return {
    runId: res.run_id,
    chatId: res.chat_id,
    spaceId: res.space_id,
    spaceType: res.space_type,
    traceId: res.trace_id,
    status: res.status,
  };
}

export async function startThreadRun(
  chatId: string,
  body: QueryDto,
  opts?: { idempotencyKey?: string; signal?: AbortSignal },
): Promise<RunAccepted> {
  const key = opts?.idempotencyKey ?? generateIdempotencyKey();
  const res = await contractPostPath<
    '/api/v1/ai/chat/{chatId}/runs',
    RunAcceptedDto
  >(
    '/api/v1/ai/chat/{chatId}/runs',
    { chatId },
    body,
    { headers: { 'Idempotency-Key': key }, signal: opts?.signal },
  );
  return mapRunAccepted(res);
}

export async function resumeThreadRun(
  chatId: string,
  body: ResumeDto,
  opts?: { idempotencyKey?: string; signal?: AbortSignal },
): Promise<RunAccepted> {
  const key = opts?.idempotencyKey ?? generateIdempotencyKey();
  const res = await contractPostPath<
    '/api/v1/ai/chat/{chatId}/runs/resume',
    RunAcceptedDto
  >(
    '/api/v1/ai/chat/{chatId}/runs/resume',
    { chatId },
    body,
    { headers: { 'Idempotency-Key': key }, signal: opts?.signal },
  );
  return mapRunAccepted(res);
}
