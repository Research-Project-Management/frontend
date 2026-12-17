import { useSyncExternalStore } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { patchRunInListResponse } from '../../domain/realtime.domain';
import { runClient } from '../clients/run.client';
import { experimentKeys, serializeCanonicalKeyObject } from '../keys';
import {
  isExperimentsRealtimeConnected,
  sdkNotify,
  sdkNotifyError,
  subscribeExperimentsRealtimeStatus,
} from '../ports';
import type {
  CreateRunPayload,
  ExperimentRunItem,
  ListLogsParams,
  ListRunsParams,
  RunListCacheData,
  UpdateRunPayload,
} from '../../types/run.types';

function invalidateMany(
  qc: ReturnType<typeof useQueryClient>,
  keys: ReadonlyArray<readonly unknown[]>,
): void {
  for (const queryKey of keys) {
    void qc.invalidateQueries({ queryKey });
  }
}

function applyRunToCache(
  qc: ReturnType<typeof useQueryClient>,
  spaceId: string,
  run: ExperimentRunItem,
): void {
  qc.setQueriesData<RunListCacheData>(
    { queryKey: experimentKeys.runsPrefix(spaceId) },
    (old) => patchRunInListResponse(old, run.id, () => run),
  );
  qc.setQueryData(experimentKeys.runById(spaceId, run.id), run);
}

const LIVE_POLL_INTERVAL_MS = 5000;
const subscribeClientOnly = () => false;

function useIsExperimentsRealtimeConnected(): boolean {
  return useSyncExternalStore(
    subscribeExperimentsRealtimeStatus,
    isExperimentsRealtimeConnected,
    subscribeClientOnly,
  );
}

function formatTrashPurgeSummary(deletedRuns: number, deletedGroups: number): string | undefined {
  const parts: string[] = [];
  if (deletedRuns > 0) {
    parts.push(`${deletedRuns} ${deletedRuns === 1 ? 'run' : 'runs'}`);
  }
  if (deletedGroups > 0) {
    parts.push(`${deletedGroups} ${deletedGroups === 1 ? 'group' : 'groups'}`);
  }
  return parts.length > 0 ? `Permanently deleted ${parts.join(' and ')}.` : undefined;
}

export function serializeRunParamsKey(params?: ListRunsParams): string {
  if (!params) return 'default';
  return serializeCanonicalKeyObject(params) || '{}';
}

export function useRunsQuery(spaceId: string | null, params?: ListRunsParams, enabled = true) {
  const realtimeConnected = useIsExperimentsRealtimeConnected();
  const scopeSpaceId = spaceId ?? '';
  return useQuery({
    queryKey: experimentKeys.runs(scopeSpaceId, params ?? 'default'),
    queryFn: () => runClient.list(scopeSpaceId, params),
    enabled: Boolean(spaceId && enabled),
    staleTime: 15_000,
    placeholderData: (previousData, previousQuery) =>
      previousQuery?.queryKey[1] === scopeSpaceId ? previousData : undefined,
    refetchInterval: (query) => {
      if (realtimeConnected || isExperimentsRealtimeConnected()) return false;
      const hasRunning = query.state.data?.items?.some((r) => r.status === 'running');
      return hasRunning ? LIVE_POLL_INTERVAL_MS : false;
    },
  });
}

const initialCursorParam: string | undefined = undefined;

export function useInfiniteRunsQuery(
  spaceId: string | null,
  params?: Omit<ListRunsParams, 'cursor' | 'offset'>,
  enabled = true,
) {
  const realtimeConnected = useIsExperimentsRealtimeConnected();
  const scopeSpaceId = spaceId ?? '';
  return useInfiniteQuery({
    queryKey: experimentKeys.infiniteRuns(scopeSpaceId, params ?? 'default'),
    initialPageParam: initialCursorParam,
    queryFn: ({ pageParam }) =>
      runClient.list(scopeSpaceId, { ...params, cursor: pageParam }),
    getNextPageParam: (lastPage) =>
      lastPage.hasNextPage ? (lastPage.nextCursor ?? undefined) : undefined,
    enabled: Boolean(spaceId && enabled),
    staleTime: 15_000,
    placeholderData: (previousData, previousQuery) =>
      previousQuery?.queryKey[1] === scopeSpaceId ? previousData : undefined,
    refetchInterval: (query) => {
      if (realtimeConnected || isExperimentsRealtimeConnected()) return false;
      const hasRunning = query.state.data?.pages?.some((page) =>
        page.items.some((r) => r.status === 'running'),
      );
      return hasRunning ? LIVE_POLL_INTERVAL_MS : false;
    },
  });
}

export function useRunFacetsQuery(
  spaceId: string | null,
  experimentId?: string | null,
  enabled = true,
) {
  return useQuery({
    queryKey: experimentKeys.runFacets(spaceId ?? '', experimentId ?? 'all'),
    queryFn: () => runClient.getFacets(spaceId ?? '', experimentId ?? undefined),
    enabled: Boolean(spaceId && enabled),
    staleTime: 15_000,
  });
}

export function useRunsImpactQuery(
  spaceId: string | null,
  runIds: readonly string[],
  enabled = true,
) {
  return useQuery({
    queryKey: experimentKeys.runsImpact(spaceId ?? '', runIds),
    queryFn: () => runClient.checkImpact(spaceId ?? '', [...runIds]),
    enabled: Boolean(spaceId && runIds.length > 0 && enabled),
  });
}

export function useEmptyTrashMutation(spaceId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return runClient.emptyTrash(spaceId);
    },
    onSuccess: (res) => {
      if (spaceId) {
        invalidateMany(qc, [
          experimentKeys.runsPrefix(spaceId),
          experimentKeys.runFacetsPrefix(spaceId),
          experimentKeys.groupsPrefix(spaceId),
        ]);
      }
      sdkNotify.success('Trash emptied', {
        id: 'exp-trash-empty',
        description: formatTrashPurgeSummary(res.deletedRuns, res.deletedGroups),
      });
    },
    onError: (err) => {
      sdkNotifyError('Failed to empty trash', err, 'exp-trash-empty-err');
    },
  });
}

export function useRunByIdQuery(spaceId: string | null, runId: string | null, enabled = true) {
  return useQuery({
    queryKey: experimentKeys.runById(spaceId ?? '', runId ?? ''),
    queryFn: () => runClient.getById(spaceId ?? '', runId ?? ''),
    enabled: Boolean(spaceId && runId && enabled),
  });
}

export function useRunMetricsQuery(
  spaceId: string | null,
  runId: string | null,
  enabled = true,
  isLive = false,
  maxPoints = 500,
) {
  const realtimeConnected = useIsExperimentsRealtimeConnected();
  return useQuery({
    queryKey: experimentKeys.runMetrics(spaceId ?? '', runId ?? '', maxPoints),
    queryFn: () => runClient.listMetrics(spaceId ?? '', runId ?? '', maxPoints),
    enabled: Boolean(spaceId && runId && enabled),
    refetchInterval: () =>
      isLive && !realtimeConnected && !isExperimentsRealtimeConnected()
        ? LIVE_POLL_INTERVAL_MS
        : false,
  });
}

export function useAppendRunMetricsMutation(spaceId: string | null, runId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (points: Array<{ key: string; step: number; value: number }>) => {
      if (!spaceId || !runId) throw new Error('Run is not selected');
      return runClient.appendMetrics(spaceId, runId, points);
    },
    onSuccess: () => {
      if (spaceId && runId) {
        invalidateMany(qc, [
          experimentKeys.runMetricsPrefix(spaceId, runId),
          experimentKeys.runById(spaceId, runId),
        ]);
      }
      if (spaceId) {
        invalidateMany(qc, [
          experimentKeys.runsPrefix(spaceId),
          experimentKeys.runFacetsPrefix(spaceId),
          experimentKeys.comparePrefix(spaceId),
          experimentKeys.compareMatrixPrefix(spaceId),
          experimentKeys.sweepAnalysisPrefix(spaceId),
        ]);
      }
    },
    onError: (err) => {
      sdkNotifyError('Failed to append metric step', err, 'exp-run-metric-err');
    },
  });
}

export function useAppendRunLogsMutation(spaceId: string | null, runId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (entries: Array<{ level?: string; message: string }>) => {
      if (!spaceId || !runId) throw new Error('Run is not selected');
      return runClient.appendLogs(spaceId, runId, entries);
    },
    onSuccess: () => {
      if (spaceId && runId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.runLogsPrefix(spaceId, runId) });
      }
    },
    onError: (err) => {
      sdkNotifyError('Failed to append console log', err, 'exp-run-log-err');
    },
  });
}

export function useRunLogsQuery(
  spaceId: string | null,
  runId: string | null,
  enabled = true,
  isLive = false,
  params?: ListLogsParams,
) {
  const realtimeConnected = useIsExperimentsRealtimeConnected();
  return useQuery({
    queryKey: experimentKeys.runLogs(spaceId ?? '', runId ?? '', params ?? 'all'),
    queryFn: () => runClient.listLogs(spaceId ?? '', runId ?? '', params),
    enabled: Boolean(spaceId && runId && enabled),
    refetchInterval: () =>
      isLive && !realtimeConnected && !isExperimentsRealtimeConnected()
        ? LIVE_POLL_INTERVAL_MS
        : false,
  });
}

function onRunMaterialized(
  qc: ReturnType<typeof useQueryClient>,
  spaceId: string | null,
  res: ExperimentRunItem,
): void {
  if (!spaceId) return;
  qc.setQueryData(experimentKeys.runById(spaceId, res.id), res);
  invalidateMany(qc, [
    experimentKeys.runsPrefix(spaceId),
    experimentKeys.runFacetsPrefix(spaceId),
    experimentKeys.groupsPrefix(spaceId),
    ...(res.sweepId ? [experimentKeys.sweeps(spaceId)] : []),
  ]);
}

export function useCreateRunMutation(spaceId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateRunPayload) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return runClient.create(spaceId, body);
    },
    onSuccess: (res) => {
      onRunMaterialized(qc, spaceId, res);
      sdkNotify.success(`Run "${res.name}" logged`, { id: 'exp-run-mutation' });
    },
    onError: (err) => {
      sdkNotifyError('Failed to log run', err, 'exp-run-create-err');
    },
  });
}

export function useCloneRunMutation(spaceId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (runId: string) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return runClient.clone(spaceId, runId);
    },
    onSuccess: (res) => {
      onRunMaterialized(qc, spaceId, res);
      sdkNotify.success(res?.name ? `Cloned as "${res.name}"` : 'Run cloned', {
        id: 'exp-run-mutation',
      });
    },
    onError: (err) => {
      sdkNotifyError('Failed to clone run', err, 'exp-run-clone-err');
    },
  });
}

function hasAnyDefined(body: UpdateRunPayload, keys: ReadonlyArray<keyof UpdateRunPayload>): boolean {
  return keys.some((k) => body[k] !== undefined);
}

export function useUpdateRunMutation(spaceId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ runId, body }: { runId: string; body: UpdateRunPayload }) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return runClient.update(spaceId, runId, body);
    },
    onSuccess: (res, { body }) => {
      if (!spaceId) return;
      applyRunToCache(qc, spaceId, res);
      const keysToInvalidate: Array<readonly unknown[]> = [];
      if (
        hasAnyDefined(body, [
          'status', 'isStarred', 'isBaseline', 'isSota', 'device',
          'tags', 'benchmarkName', 'sweepId', 'name', 'summaryMetrics', 'hyperparameters',
        ])
      ) {
        keysToInvalidate.push(experimentKeys.runsPrefix(spaceId));
      }
      if (
        hasAnyDefined(body, [
          'status', 'isStarred', 'isBaseline', 'isSota', 'device',
          'tags', 'summaryMetrics', 'hyperparameters',
        ])
      ) {
        keysToInvalidate.push(experimentKeys.runFacetsPrefix(spaceId));
      }
      if (body.status !== undefined) {
        keysToInvalidate.push(experimentKeys.groupsPrefix(spaceId));
      }
      if (hasAnyDefined(body, ['sweepId', 'status', 'summaryMetrics', 'hyperparameters'])) {
        keysToInvalidate.push(experimentKeys.sweeps(spaceId));
      }
      if (
        hasAnyDefined(body, [
          'name', 'isBaseline', 'isSota', 'summaryMetrics', 'hyperparameters', 'benchmarkName',
        ])
      ) {
        keysToInvalidate.push(experimentKeys.comparePrefix(spaceId));
      }
      invalidateMany(qc, keysToInvalidate);
    },
    onError: (err) => {
      sdkNotifyError('Failed to update run', err, 'exp-run-update-err');
    },
  });
}

function useBatchRunActionMutation(
  spaceId: string | null,
  config: {
    action: (resolvedSpaceId: string, runId: string) => Promise<unknown>;
    successLabel: (count: number) => string;
    errorLabel: string;
    removeFromCache?: boolean;
    invalidateKeys: (resolvedSpaceId: string) => ReadonlyArray<readonly unknown[]>;
  },
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (runIds: string[]) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      await Promise.all(runIds.map((id) => config.action(spaceId, id)));
      return { count: runIds.length };
    },
    onSuccess: ({ count }) => {
      sdkNotify.success(config.successLabel(count), { id: 'exp-run-trash' });
    },
    onSettled: (_data, _err, runIds) => {
      if (!spaceId) return;
      if (config.removeFromCache) {
        for (const id of runIds) {
          qc.removeQueries({ queryKey: experimentKeys.runById(spaceId, id) });
        }
      }
      invalidateMany(qc, config.invalidateKeys(spaceId));
    },
    onError: (err) => {
      sdkNotifyError(config.errorLabel, err, 'exp-run-trash-err');
    },
  });
}

export function useDeleteRunsMutation(spaceId: string | null) {
  return useBatchRunActionMutation(spaceId, {
    action: (idSpace, id) => runClient.remove(idSpace, id),
    successLabel: (n) => (n === 1 ? 'Run moved to trash' : `${n} runs moved to trash`),
    errorLabel: 'Failed to move runs to trash',
    invalidateKeys: (s) => [
      experimentKeys.runsPrefix(s),
      experimentKeys.runFacetsPrefix(s),
      experimentKeys.groupsPrefix(s),
      experimentKeys.comparePrefix(s),
      experimentKeys.sweeps(s),
      experimentKeys.artifactsPrefix(s),
    ],
  });
}

export function useRestoreRunsMutation(spaceId: string | null) {
  return useBatchRunActionMutation(spaceId, {
    action: (idSpace, id) => runClient.restore(idSpace, id),
    successLabel: (n) => (n === 1 ? 'Run restored' : `${n} runs restored`),
    errorLabel: 'Failed to restore runs',
    invalidateKeys: (s) => [
      experimentKeys.runsPrefix(s),
      experimentKeys.runFacetsPrefix(s),
      experimentKeys.groupsPrefix(s),
    ],
  });
}

export function useHardDeleteRunsMutation(spaceId: string | null) {
  return useBatchRunActionMutation(spaceId, {
    action: (idSpace, id) => runClient.hardRemove(idSpace, id),
    successLabel: (n) => (n === 1 ? 'Run permanently deleted' : `${n} runs permanently deleted`),
    errorLabel: 'Failed to delete runs permanently',
    removeFromCache: true,
    invalidateKeys: (s) => [
      experimentKeys.runsPrefix(s),
      experimentKeys.runFacetsPrefix(s),
      experimentKeys.groupsPrefix(s),
      experimentKeys.comparePrefix(s),
      experimentKeys.compareMatrixPrefix(s),
      experimentKeys.sweeps(s),
      experimentKeys.artifactsPrefix(s),
      experimentKeys.capsules(s),
    ],
  });
}
