import { useSyncExternalStore } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { patchRunInListResponse } from '../../domain/realtime.domain';
import { runClient } from '../clients/run.client';
import { experimentKeys } from '../keys';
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
  RunListResponse,
  UpdateRunPayload,
} from '../../types/run.types';

function applyRunToCache(
  qc: ReturnType<typeof useQueryClient>,
  spaceId: string,
  run: ExperimentRunItem,
): void {
  qc.setQueriesData<RunListResponse>(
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
  const sortedEntries = Object.entries(params)
    .filter(([, value]) => value !== undefined)
    .sort(([a], [b]) => a.localeCompare(b));
  return JSON.stringify(
    sortedEntries.reduce<Record<string, unknown>>((acc, [key, value]) => {
      acc[key] = value;
      return acc;
    }, {}),
  );
}

export function useRunsQuery(spaceId: string | null, params?: ListRunsParams, enabled = true) {
  const realtimeConnected = useIsExperimentsRealtimeConnected();
  const scopeSpaceId = spaceId ?? '';
  return useQuery({
    queryKey: experimentKeys.runs(scopeSpaceId, params ?? 'default'),
    queryFn: () => runClient.list(scopeSpaceId, params),
    enabled: Boolean(spaceId && enabled),
    placeholderData: (previousData, previousQuery) =>
      previousQuery?.queryKey[1] === scopeSpaceId ? previousData : undefined,
    refetchInterval: (query) => {
      if (realtimeConnected || isExperimentsRealtimeConnected()) return false;
      const hasRunning = query.state.data?.items?.some((r) => r.status === 'running');
      return hasRunning ? LIVE_POLL_INTERVAL_MS : false;
    },
  });
}

export function useRunFacetsQuery(spaceId: string | null, experimentId?: string | null) {
  return useQuery({
    queryKey: experimentKeys.runFacets(spaceId ?? '', experimentId ?? 'all'),
    queryFn: () => runClient.getFacets(spaceId ?? '', experimentId ?? undefined),
    enabled: Boolean(spaceId),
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
        void qc.invalidateQueries({ queryKey: experimentKeys.runsPrefix(spaceId) });
        void qc.invalidateQueries({ queryKey: experimentKeys.runFacetsPrefix(spaceId) });
        void qc.invalidateQueries({ queryKey: experimentKeys.groupsPrefix(spaceId) });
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
        void qc.invalidateQueries({ queryKey: experimentKeys.runMetricsPrefix(spaceId, runId) });
        void qc.invalidateQueries({ queryKey: experimentKeys.runById(spaceId, runId) });
      }
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.runsPrefix(spaceId) });
        void qc.invalidateQueries({ queryKey: experimentKeys.runFacetsPrefix(spaceId) });
        void qc.invalidateQueries({ queryKey: experimentKeys.comparePrefix(spaceId) });
        void qc.invalidateQueries({ queryKey: experimentKeys.compareMatrixPrefix(spaceId) });
        void qc.invalidateQueries({ queryKey: experimentKeys.sweepAnalysisPrefix(spaceId) });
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

export function useCreateRunMutation(spaceId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateRunPayload) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return runClient.create(spaceId, body);
    },
    onSuccess: (res) => {
      if (spaceId) {
        qc.setQueryData(experimentKeys.runById(spaceId, res.id), res);
        void qc.invalidateQueries({ queryKey: experimentKeys.runsPrefix(spaceId) });
        void qc.invalidateQueries({ queryKey: experimentKeys.runFacetsPrefix(spaceId) });
        void qc.invalidateQueries({ queryKey: experimentKeys.groupsPrefix(spaceId) });
        if (res.sweepId) {
          void qc.invalidateQueries({ queryKey: experimentKeys.sweeps(spaceId) });
        }
      }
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
      if (spaceId) {
        qc.setQueryData(experimentKeys.runById(spaceId, res.id), res);
        void qc.invalidateQueries({ queryKey: experimentKeys.runsPrefix(spaceId) });
        void qc.invalidateQueries({ queryKey: experimentKeys.runFacetsPrefix(spaceId) });
        void qc.invalidateQueries({ queryKey: experimentKeys.groupsPrefix(spaceId) });
        if (res.sweepId) {
          void qc.invalidateQueries({ queryKey: experimentKeys.sweeps(spaceId) });
        }
      }
      sdkNotify.success(
        res?.name ? `Cloned as "${res.name}"` : 'Run cloned',
        { id: 'exp-run-mutation' },
      );
    },
    onError: (err) => {
      sdkNotifyError('Failed to clone run', err, 'exp-run-clone-err');
    },
  });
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

      const affectsListFilterOrSort =
        body.status !== undefined ||
        body.isStarred !== undefined ||
        body.isBaseline !== undefined ||
        body.isSota !== undefined ||
        body.device !== undefined ||
        body.tags !== undefined ||
        body.benchmarkName !== undefined ||
        body.sweepId !== undefined ||
        body.name !== undefined ||
        body.summaryMetrics !== undefined ||
        body.hyperparameters !== undefined;

      if (affectsListFilterOrSort) {
        void qc.invalidateQueries({ queryKey: experimentKeys.runsPrefix(spaceId) });
      }

      const affectsFacets =
        body.status !== undefined ||
        body.isStarred !== undefined ||
        body.isBaseline !== undefined ||
        body.isSota !== undefined ||
        body.device !== undefined ||
        body.tags !== undefined ||
        body.summaryMetrics !== undefined ||
        body.hyperparameters !== undefined;

      if (affectsFacets) {
        void qc.invalidateQueries({ queryKey: experimentKeys.runFacetsPrefix(spaceId) });
      }

      if (body.status !== undefined) {
        void qc.invalidateQueries({ queryKey: experimentKeys.groupsPrefix(spaceId) });
      }

      if (
        body.sweepId !== undefined ||
        body.status !== undefined ||
        body.summaryMetrics !== undefined ||
        body.hyperparameters !== undefined
      ) {
        void qc.invalidateQueries({ queryKey: experimentKeys.sweeps(spaceId) });
      }

      if (
        body.name !== undefined ||
        body.isBaseline !== undefined ||
        body.isSota !== undefined ||
        body.summaryMetrics !== undefined ||
        body.hyperparameters !== undefined ||
        body.benchmarkName !== undefined
      ) {
        void qc.invalidateQueries({ queryKey: experimentKeys.comparePrefix(spaceId) });
      }
    },
    onError: (err) => {
      sdkNotifyError('Failed to update run', err, 'exp-run-update-err');
    },
  });
}

export function useDeleteRunsMutation(spaceId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (runIds: string[]) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      await Promise.all(runIds.map((id) => runClient.remove(spaceId, id)));
      return { count: runIds.length };
    },
    onSuccess: ({ count }) => {
      sdkNotify.success(
        count === 1 ? 'Run moved to trash' : `${count} runs moved to trash`,
        { id: 'exp-run-trash' },
      );
    },
    onSettled: () => {
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.runsPrefix(spaceId) });
        void qc.invalidateQueries({ queryKey: experimentKeys.runFacetsPrefix(spaceId) });
        void qc.invalidateQueries({ queryKey: experimentKeys.groupsPrefix(spaceId) });
        void qc.invalidateQueries({ queryKey: experimentKeys.comparePrefix(spaceId) });
        void qc.invalidateQueries({ queryKey: experimentKeys.sweeps(spaceId) });
        void qc.invalidateQueries({ queryKey: experimentKeys.artifactsPrefix(spaceId) });
      }
    },
    onError: (err) => {
      sdkNotifyError('Failed to move runs to trash', err, 'exp-run-trash-err');
    },
  });
}

export function useRestoreRunsMutation(spaceId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (runIds: string[]) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      await Promise.all(runIds.map((id) => runClient.restore(spaceId, id)));
      return { count: runIds.length };
    },
    onSuccess: ({ count }) => {
      sdkNotify.success(
        count === 1 ? 'Run restored' : `${count} runs restored`,
        { id: 'exp-run-trash' },
      );
    },
    onSettled: () => {
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.runsPrefix(spaceId) });
        void qc.invalidateQueries({ queryKey: experimentKeys.runFacetsPrefix(spaceId) });
        void qc.invalidateQueries({ queryKey: experimentKeys.groupsPrefix(spaceId) });
      }
    },
    onError: (err) => {
      sdkNotifyError('Failed to restore runs', err, 'exp-run-trash-err');
    },
  });
}

export function useHardDeleteRunsMutation(spaceId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (runIds: string[]) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      await Promise.all(runIds.map((id) => runClient.hardRemove(spaceId, id)));
      return { count: runIds.length };
    },
    onSuccess: ({ count }) => {
      sdkNotify.success(
        count === 1 ? 'Run permanently deleted' : `${count} runs permanently deleted`,
        { id: 'exp-run-trash' },
      );
    },
    onSettled: (_data, _err, runIds) => {
      if (spaceId) {
        for (const id of runIds) {
          qc.removeQueries({ queryKey: experimentKeys.runById(spaceId, id) });
        }
        void qc.invalidateQueries({ queryKey: experimentKeys.runsPrefix(spaceId) });
        void qc.invalidateQueries({ queryKey: experimentKeys.runFacetsPrefix(spaceId) });
        void qc.invalidateQueries({ queryKey: experimentKeys.groupsPrefix(spaceId) });
        void qc.invalidateQueries({ queryKey: experimentKeys.comparePrefix(spaceId) });
        void qc.invalidateQueries({ queryKey: experimentKeys.compareMatrixPrefix(spaceId) });
        void qc.invalidateQueries({ queryKey: experimentKeys.sweeps(spaceId) });
        void qc.invalidateQueries({ queryKey: experimentKeys.artifactsPrefix(spaceId) });
        void qc.invalidateQueries({ queryKey: experimentKeys.capsules(spaceId) });
      }
    },
    onError: (err) => {
      sdkNotifyError('Failed to delete runs permanently', err, 'exp-run-trash-err');
    },
  });
}
