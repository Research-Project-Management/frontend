import { apiDelete, apiGet, apiPatch, apiPost } from '@/shared/lib/api';
import type {
  AskSweepTrialResponse,
  CreateSweepPayload,
  SweepAnalysisResponse,
  SweepItem,
  SweepMethod,
  UpdateSweepPayload,
} from '../types/sweep.types';

const basePath = (spaceId: string) =>
  `/api/v1/spaces/${encodeURIComponent(spaceId)}/experiment-governance/sweeps`;

export const sweepClient = {
  list(spaceId: string, experimentId?: string, method?: SweepMethod) {
    const sp = new URLSearchParams();
    if (experimentId) sp.set('experimentId', experimentId);
    if (method) sp.set('method', method);
    const qs = sp.toString();
    return apiGet<SweepItem[]>(`${basePath(spaceId)}${qs ? `?${qs}` : ''}`);
  },
  create(spaceId: string, body: CreateSweepPayload) {
    return apiPost<SweepItem>(basePath(spaceId), body);
  },
  update(spaceId: string, sweepId: string, body: UpdateSweepPayload) {
    return apiPatch<SweepItem>(
      `${basePath(spaceId)}/${encodeURIComponent(sweepId)}`,
      body,
    );
  },
  askTrial(spaceId: string, sweepId: string, body?: { runName?: string }) {
    return apiPost<AskSweepTrialResponse>(
      `${basePath(spaceId)}/${encodeURIComponent(sweepId)}/ask`,
      body ?? {},
    );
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
