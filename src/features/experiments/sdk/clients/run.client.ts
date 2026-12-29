import { contractDeletePath, contractGetPath, contractPatchPath, contractPostPath } from '@/shared/lib/contract-api';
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
    return contractGetPath<'/api/v1/spaces/{spaceId}/experiment-runs', RunListResponse>(
      '/api/v1/spaces/{spaceId}/experiment-runs', { spaceId },
      { params: Object.fromEntries(qs.entries()) },
    );
  },
  getFacets(spaceId: string, experimentId?: string) {
    return contractGetPath<'/api/v1/spaces/{spaceId}/experiment-runs/facets', RunFacetsResponse>(
      '/api/v1/spaces/{spaceId}/experiment-runs/facets', { spaceId },
      { params: experimentId ? { experimentId } : undefined },
    );
  },
  checkImpact(spaceId: string, runIds: string[]) {
    return contractPostPath<'/api/v1/spaces/{spaceId}/experiment-runs/impact', DeletionImpactInfo>(
      '/api/v1/spaces/{spaceId}/experiment-runs/impact', { spaceId }, { runIds } as never,
    );
  },
  emptyTrash(spaceId: string) {
    return contractDeletePath<'/api/v1/spaces/{spaceId}/experiment-runs/trash', { deletedRuns: number; deletedGroups: number }>(
      '/api/v1/spaces/{spaceId}/experiment-runs/trash', { spaceId },
    );
  },
  getById(spaceId: string, runId: string) {
    return contractGetPath<'/api/v1/spaces/{spaceId}/experiment-runs/{id}', ExperimentRunItem>(
      '/api/v1/spaces/{spaceId}/experiment-runs/{id}', { spaceId, id: runId },
    );
  },
  create(spaceId: string, body: CreateRunPayload) {
    return contractPostPath<'/api/v1/spaces/{spaceId}/experiment-runs', ExperimentRunItem>(
      '/api/v1/spaces/{spaceId}/experiment-runs', { spaceId }, body as never,
    );
  },
  update(spaceId: string, runId: string, body: UpdateRunPayload) {
    return contractPatchPath<'/api/v1/spaces/{spaceId}/experiment-runs/{id}', ExperimentRunItem>(
      '/api/v1/spaces/{spaceId}/experiment-runs/{id}', { spaceId, id: runId }, body as never,
    );
  },
  remove(spaceId: string, runId: string) {
    return contractDeletePath<'/api/v1/spaces/{spaceId}/experiment-runs/{id}', { deleted: boolean }>(
      '/api/v1/spaces/{spaceId}/experiment-runs/{id}', { spaceId, id: runId },
    );
  },
  restore(spaceId: string, runId: string) {
    return contractPostPath<'/api/v1/spaces/{spaceId}/experiment-runs/{id}/restore', ExperimentRunItem>(
      '/api/v1/spaces/{spaceId}/experiment-runs/{id}/restore', { spaceId, id: runId }, undefined,
    );
  },
  clone(spaceId: string, runId: string) {
    return contractPostPath<'/api/v1/spaces/{spaceId}/experiment-runs/{id}/clone', ExperimentRunItem>(
      '/api/v1/spaces/{spaceId}/experiment-runs/{id}/clone', { spaceId, id: runId }, undefined,
    );
  },
  hardRemove(spaceId: string, runId: string) {
    return contractDeletePath<'/api/v1/spaces/{spaceId}/experiment-runs/{id}/permanent', { deleted: boolean; permanent: boolean }>(
      '/api/v1/spaces/{spaceId}/experiment-runs/{id}/permanent', { spaceId, id: runId },
    );
  },
  listMetrics(spaceId: string, runId: string, maxPoints = 500) {
    return contractGetPath<'/api/v1/spaces/{spaceId}/experiment-runs/{id}/metrics', MetricPointItem[]>(
      '/api/v1/spaces/{spaceId}/experiment-runs/{id}/metrics', { spaceId, id: runId },
      { params: { maxPoints } },
    );
  },
  appendMetrics(
    spaceId: string,
    runId: string,
    points: Array<{ key: string; step: number; value: number }>,
  ) {
    return contractPostPath<'/api/v1/spaces/{spaceId}/experiment-runs/{id}/metrics', unknown>(
      '/api/v1/spaces/{spaceId}/experiment-runs/{id}/metrics', { spaceId, id: runId },
      { points } as never,
    );
  },
  listLogs(spaceId: string, runId: string, params?: ListLogsParams) {
    const qs = new URLSearchParams();
    if (params?.level && params.level !== 'all') qs.set('level', params.level);
    if (params?.search) qs.set('search', params.search);
    if (params?.afterId) qs.set('afterId', params.afterId);
    if (params?.afterSeq !== undefined) qs.set('afterSeq', String(params.afterSeq));
    if (params?.limit) qs.set('limit', String(params.limit));
    return contractGetPath<'/api/v1/spaces/{spaceId}/experiment-runs/{id}/logs', RunLogItem[]>(
      '/api/v1/spaces/{spaceId}/experiment-runs/{id}/logs', { spaceId, id: runId },
      { params: Object.fromEntries(qs.entries()) },
    );
  },
  appendLogs(
    spaceId: string,
    runId: string,
    entries: Array<{ level?: string; message: string }>,
  ) {
    return contractPostPath<'/api/v1/spaces/{spaceId}/experiment-runs/{id}/logs', unknown>(
      '/api/v1/spaces/{spaceId}/experiment-runs/{id}/logs', { spaceId, id: runId },
      { entries } as never,
    );
  },
};
