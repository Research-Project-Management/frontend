import { apiDelete, apiGet, apiPost } from '@/shared/lib/api';
import type {
  CreateSweepPayload,
  SweepAnalysisResponse,
  SweepItem,
} from '../types/sweep.types';

const basePath = (spaceId: string) =>
  `/api/v1/spaces/${encodeURIComponent(spaceId)}/experiment-governance/sweeps`;

export const sweepClient = {
  list(spaceId: string) {
    return apiGet<SweepItem[]>(basePath(spaceId));
  },
  create(spaceId: string, body: CreateSweepPayload) {
    return apiPost<SweepItem>(basePath(spaceId), body);
  },
  analyze(spaceId: string, sweepId: string) {
    return apiGet<SweepAnalysisResponse>(
      `${basePath(spaceId)}/${encodeURIComponent(sweepId)}/analysis`,
    );
  },
  remove(spaceId: string, sweepId: string) {
    return apiDelete<{ deleted: boolean }>(
      `${basePath(spaceId)}/${encodeURIComponent(sweepId)}`,
    );
  },
};
