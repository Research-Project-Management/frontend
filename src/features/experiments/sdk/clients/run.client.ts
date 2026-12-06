import { apiDelete, apiGet, apiPatch, apiPost } from '@/shared/lib/api';
import type {
  CreateRunPayload,
  ExperimentRunItem,
  MetricPointItem,
  RunListResponse,
  RunLogItem,
  RunStatus,
  UpdateRunPayload,
} from '../../types/run.types';

const basePath = (spaceId: string) =>
  `/api/v1/spaces/${encodeURIComponent(spaceId)}/experiment-runs`;

export const runClient = {
  list(
    spaceId: string,
    params?: {
      experimentId?: string;
      status?: RunStatus;
      trashed?: boolean;
      starred?: boolean;
      search?: string;
      limit?: number;
      offset?: number;
    },
  ) {
    const qs = new URLSearchParams();
    if (params?.experimentId) qs.set('experimentId', params.experimentId);
    if (params?.status) qs.set('status', params.status);
    if (params?.trashed) qs.set('trashed', 'true');
    if (params?.starred) qs.set('starred', 'true');
    if (params?.search) qs.set('search', params.search);
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.offset) qs.set('offset', String(params.offset));
    const query = qs.toString();
    return apiGet<RunListResponse>(`${basePath(spaceId)}${query ? `?${query}` : ''}`);
  },
  create(spaceId: string, body: CreateRunPayload) {
    return apiPost<ExperimentRunItem>(basePath(spaceId), body);
  },
  update(spaceId: string, runId: string, body: UpdateRunPayload) {
    return apiPatch<ExperimentRunItem>(
      `${basePath(spaceId)}/${encodeURIComponent(runId)}`,
      body,
    );
  },
  remove(spaceId: string, runId: string) {
    return apiDelete<{ deleted: boolean }>(
      `${basePath(spaceId)}/${encodeURIComponent(runId)}`,
    );
  },
  restore(spaceId: string, runId: string) {
    return apiPost<ExperimentRunItem>(
      `${basePath(spaceId)}/${encodeURIComponent(runId)}/restore`,
    );
  },
  hardRemove(spaceId: string, runId: string) {
    return apiDelete<{ deleted: boolean; permanent: boolean }>(
      `${basePath(spaceId)}/${encodeURIComponent(runId)}/permanent`,
    );
  },
  listMetrics(spaceId: string, runId: string) {
    return apiGet<MetricPointItem[]>(
      `${basePath(spaceId)}/${encodeURIComponent(runId)}/metrics`,
    );
  },
  listLogs(spaceId: string, runId: string) {
    return apiGet<RunLogItem[]>(
      `${basePath(spaceId)}/${encodeURIComponent(runId)}/logs`,
    );
  },
};
