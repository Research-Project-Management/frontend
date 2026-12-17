import { apiDelete, apiGet, apiPatch, apiPost } from '@/shared/lib/api';
import type { DeletionImpactInfo } from '../../types/group.types';
import type {
  CreateRunPayload,
  ExperimentRunItem,
  ListLogsParams,
  ListRunsParams,
  MetricPointItem,
  RunFacetsResponse,
  RunListResponse,
  RunLogItem,
  UpdateRunPayload,
} from '../../types/run.types';

const basePath = (spaceId: string) =>
  `/api/v1/spaces/${encodeURIComponent(spaceId)}/experiment-runs`;

export const runClient = {
  list(spaceId: string, params?: ListRunsParams) {
    const qs = new URLSearchParams();
    if (params?.experimentId) qs.set('experimentId', params.experimentId);
    if (params?.sweepId) qs.set('sweepId', params.sweepId);
    if (params?.status) qs.set('status', params.status);
    if (params?.device) qs.set('device', params.device);
    if (params?.tag) qs.set('tag', params.tag);
    if (params?.search) qs.set('search', params.search);
    if (params?.filterExpr) qs.set('filterExpr', params.filterExpr);
    if (params?.distributedGroup) qs.set('distributedGroup', params.distributedGroup);
    if (params?.collapseDdp) qs.set('collapseDdp', 'true');
    if (params?.benchmarkName) qs.set('benchmarkName', params.benchmarkName);
    if (params?.stalled) qs.set('stalled', 'true');
    if (params?.starred) qs.set('starred', 'true');
    if (params?.baseline) qs.set('baseline', 'true');
    if (params?.sota) qs.set('sota', 'true');
    if (params?.benchmarks) qs.set('benchmarks', 'true');
    if (params?.trashed) qs.set('trashed', 'true');
    if (params?.sortBy) qs.set('sortBy', params.sortBy);
    if (params?.sortDir) qs.set('sortDir', params.sortDir);
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.offset) qs.set('offset', String(params.offset));
    if (params?.cursor) qs.set('cursor', params.cursor);
    const query = qs.toString();
    return apiGet<RunListResponse>(`${basePath(spaceId)}${query ? `?${query}` : ''}`);
  },
  getFacets(spaceId: string, experimentId?: string) {
    const qs = experimentId ? `?experimentId=${encodeURIComponent(experimentId)}` : '';
    return apiGet<RunFacetsResponse>(`${basePath(spaceId)}/facets${qs}`);
  },
  checkImpact(spaceId: string, runIds: string[]) {
    return apiPost<DeletionImpactInfo>(`${basePath(spaceId)}/impact`, { runIds });
  },
  emptyTrash(spaceId: string) {
    return apiDelete<{ deletedRuns: number; deletedGroups: number }>(
      `${basePath(spaceId)}/trash`,
    );
  },
  getById(spaceId: string, runId: string) {
    return apiGet<ExperimentRunItem>(
      `${basePath(spaceId)}/${encodeURIComponent(runId)}`,
    );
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
  clone(spaceId: string, runId: string) {
    return apiPost<ExperimentRunItem>(
      `${basePath(spaceId)}/${encodeURIComponent(runId)}/clone`,
    );
  },
  hardRemove(spaceId: string, runId: string) {
    return apiDelete<{ deleted: boolean; permanent: boolean }>(
      `${basePath(spaceId)}/${encodeURIComponent(runId)}/permanent`,
    );
  },
  listMetrics(spaceId: string, runId: string, maxPoints = 500) {
    const qs = maxPoints ? `?maxPoints=${encodeURIComponent(String(maxPoints))}` : '';
    return apiGet<MetricPointItem[]>(
      `${basePath(spaceId)}/${encodeURIComponent(runId)}/metrics${qs}`,
    );
  },
  appendMetrics(
    spaceId: string,
    runId: string,
    points: Array<{ key: string; step: number; value: number }>,
  ) {
    return apiPost(
      `${basePath(spaceId)}/${encodeURIComponent(runId)}/metrics`,
      { points },
    );
  },
  listLogs(spaceId: string, runId: string, params?: ListLogsParams) {
    const qs = new URLSearchParams();
    if (params?.level && params.level !== 'all') qs.set('level', params.level);
    if (params?.search) qs.set('search', params.search);
    if (params?.afterId) qs.set('afterId', params.afterId);
    if (params?.afterSeq !== undefined) qs.set('afterSeq', String(params.afterSeq));
    if (params?.limit) qs.set('limit', String(params.limit));
    const query = qs.toString();
    return apiGet<RunLogItem[]>(
      `${basePath(spaceId)}/${encodeURIComponent(runId)}/logs${query ? `?${query}` : ''}`,
    );
  },
  appendLogs(
    spaceId: string,
    runId: string,
    entries: Array<{ level?: string; message: string }>,
  ) {
    return apiPost(
      `${basePath(spaceId)}/${encodeURIComponent(runId)}/logs`,
      { entries },
    );
  },
};
