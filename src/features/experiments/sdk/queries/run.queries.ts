import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { runClient } from '../clients/run.client';
import { experimentKeys } from '../keys';
import { sdkNotify } from '../ports';
import type { CreateRunPayload, UpdateRunPayload } from '../../types/run.types';

const LIVE_POLL_INTERVAL_MS = 5000;

export function useRunsQuery(spaceId: string | null, trashed = false, limit = 100) {
  return useQuery({
    queryKey: experimentKeys.runs(spaceId ?? '', trashed, limit),
    queryFn: () => runClient.list(spaceId ?? '', { trashed, limit }),
    enabled: Boolean(spaceId),
    refetchInterval: (query) => {
      const hasRunning = query.state.data?.items?.some((r) => r.status === 'running');
      return hasRunning ? LIVE_POLL_INTERVAL_MS : false;
    },
  });
}

export function useRunMetricsQuery(
  spaceId: string | null,
  runId: string | null,
  enabled = true,
  isLive = false,
) {
  return useQuery({
    queryKey: experimentKeys.runMetrics(spaceId ?? '', runId ?? ''),
    queryFn: () => runClient.listMetrics(spaceId ?? '', runId ?? ''),
    enabled: Boolean(spaceId && runId && enabled),
    refetchInterval: isLive ? LIVE_POLL_INTERVAL_MS : false,
  });
}

export function useRunLogsQuery(
  spaceId: string | null,
  runId: string | null,
  enabled = true,
  isLive = false,
) {
  return useQuery({
    queryKey: experimentKeys.runLogs(spaceId ?? '', runId ?? ''),
    queryFn: () => runClient.listLogs(spaceId ?? '', runId ?? ''),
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
