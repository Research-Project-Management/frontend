import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { runClient } from '../clients/run.client';
import { experimentKeys } from '../keys';
import { sdkNotify } from '../ports';
import type {
  CreateRunPayload,
  ListLogsParams,
  ListRunsParams,
  UpdateRunPayload,
} from '../../types/run.types';

const LIVE_POLL_INTERVAL_MS = 5000;

export function serializeRunParamsKey(params?: ListRunsParams): string {
  if (!params) return 'default';
  return JSON.stringify(params);
}

export function useRunsQuery(spaceId: string | null, params?: ListRunsParams, enabled = true) {
  const filterKey = serializeRunParamsKey(params);
  return useQuery({
    queryKey: experimentKeys.runs(spaceId ?? '', filterKey),
    queryFn: () => runClient.list(spaceId ?? '', params),
    enabled: Boolean(spaceId && enabled),
    refetchInterval: (query) => {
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
  const sortedKey = [...runIds].sort().join(',');
  return useQuery({
    queryKey: experimentKeys.runsImpact(spaceId ?? '', sortedKey),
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
        void qc.invalidateQueries({ queryKey: experimentKeys.all(spaceId) });
      }
      sdkNotify.success(
        `Emptied trash (${res.deletedRuns} runs, ${res.deletedGroups} groups)`,
        { id: 'exp-empty-trash' },
      );
    },
    onError: (err) => {
      sdkNotify.error(err instanceof Error ? err.message : 'Failed to empty trash', {
        id: 'exp-empty-trash-err',
      });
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
  return useQuery({
    queryKey: experimentKeys.runMetrics(spaceId ?? '', runId ?? '', maxPoints),
    queryFn: () => runClient.listMetrics(spaceId ?? '', runId ?? '', maxPoints),
    enabled: Boolean(spaceId && runId && enabled),
    refetchInterval: isLive ? LIVE_POLL_INTERVAL_MS : false,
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
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.all(spaceId) });
      }
      sdkNotify.success('Logged metric step', { id: 'exp-run-metric-add' });
    },
    onError: (err) => {
      sdkNotify.error(err instanceof Error ? err.message : 'Failed to log metric step', {
        id: 'exp-run-metric-err',
      });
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
        void qc.invalidateQueries({ queryKey: experimentKeys.runLogs(spaceId, runId) });
      }
      sdkNotify.success('Appended console log', { id: 'exp-run-log-add' });
    },
    onError: (err) => {
      sdkNotify.error(err instanceof Error ? err.message : 'Failed to append console log', {
        id: 'exp-run-log-err',
      });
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
  const filterKey = params ? JSON.stringify(params) : 'all';
  return useQuery({
    queryKey: experimentKeys.runLogs(spaceId ?? '', runId ?? '', filterKey),
    queryFn: () => runClient.listLogs(spaceId ?? '', runId ?? '', params),
    enabled: Boolean(spaceId && runId && enabled),
    refetchInterval: isLive ? LIVE_POLL_INTERVAL_MS : false,
  });
}

export function useCreateRunMutation(spaceId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateRunPayload) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return runClient.create(spaceId, body);
    },
    onSuccess: () => {
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.all(spaceId) });
      }
      sdkNotify.success('Experiment run logged', { id: 'exp-run-create' });
    },
    onError: (err) => {
      sdkNotify.error(err instanceof Error ? err.message : 'Failed to log run', {
        id: 'exp-run-create-err',
      });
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
    onSuccess: () => {
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.all(spaceId) });
      }
      sdkNotify.success('Cloned experiment run', { id: 'exp-run-clone' });
    },
    onError: (err) => {
      sdkNotify.error(err instanceof Error ? err.message : 'Failed to clone run', {
        id: 'exp-run-clone-err',
      });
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
    onSuccess: () => {
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.all(spaceId) });
      }
    },
    onError: (err) => {
      sdkNotify.error(err instanceof Error ? err.message : 'Failed to update run', {
        id: 'exp-run-update-err',
      });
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
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.all(spaceId) });
      }
      sdkNotify.success(
        count === 1 ? 'Run moved to trash' : `Moved ${count} runs to trash`,
        { id: 'exp-run-delete' },
      );
    },
    onError: (err) => {
      sdkNotify.error(err instanceof Error ? err.message : 'Failed to delete runs', {
        id: 'exp-run-delete-err',
      });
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
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.all(spaceId) });
      }
      sdkNotify.success(
        count === 1 ? 'Run restored' : `Restored ${count} runs`,
        { id: 'exp-run-restore' },
      );
    },
    onError: (err) => {
      sdkNotify.error(err instanceof Error ? err.message : 'Failed to restore runs', {
        id: 'exp-run-restore-err',
      });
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
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.all(spaceId) });
      }
      sdkNotify.success(
        count === 1 ? 'Run permanently deleted' : `Permanently deleted ${count} runs`,
        { id: 'exp-run-hard-delete' },
      );
    },
    onError: (err) => {
      sdkNotify.error(err instanceof Error ? err.message : 'Failed to delete runs permanently', {
        id: 'exp-run-hard-delete-err',
      });
    },
  });
}
