import { contractDeletePath, contractGetPath, contractPatchPath, contractPostPath } from '@/shared/lib/contract-api';
import type {
  AskSweepTrialResponse,
  CreateSweepPayload,
  SweepAnalysisResponse,
  SweepItem,
  SweepMethod,
  UpdateSweepPayload,
} from '../types/sweep.types';

export const sweepClient = {
  list(spaceId: string, experimentId?: string, method?: SweepMethod) {
    return contractGetPath('/api/v1/spaces/{spaceId}/experiment-governance/sweeps', { spaceId } as never, { params: { experimentId, method } }) as Promise<SweepItem[]>;
  },
  create(spaceId: string, body: CreateSweepPayload) {
    return contractPostPath('/api/v1/spaces/{spaceId}/experiment-governance/sweeps', { spaceId } as never, body as never) as Promise<SweepItem>;
  },
  update(spaceId: string, sweepId: string, body: UpdateSweepPayload) {
    return contractPatchPath('/api/v1/spaces/{spaceId}/experiment-governance/sweeps/{id}', { spaceId, id: sweepId } as never, body as never) as Promise<SweepItem>;
  },
  askTrial(spaceId: string, sweepId: string, body?: { runName?: string }) {
    return contractPostPath('/api/v1/spaces/{spaceId}/experiment-governance/sweeps/{id}/ask', { spaceId, id: sweepId } as never, (body ?? {}) as never) as Promise<AskSweepTrialResponse>;
  },
  analyze(spaceId: string, sweepId: string) {
    return contractGetPath('/api/v1/spaces/{spaceId}/experiment-governance/sweeps/{id}/analysis', { spaceId, id: sweepId } as never) as Promise<SweepAnalysisResponse>;
  },
  remove(spaceId: string, sweepId: string) {
    return contractDeletePath('/api/v1/spaces/{spaceId}/experiment-governance/sweeps/{id}', { spaceId, id: sweepId } as never) as Promise<{ deleted: boolean }>;
  },
};
