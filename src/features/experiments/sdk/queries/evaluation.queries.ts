import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { patchRunInListResponse } from '../../domain/realtime.domain';
import type { EvaluationKind } from '../../types/evaluation.types';
import type { RunListCacheData } from '../../types/run.types';
import { evaluationClient } from '../clients/evaluation.client';
import { experimentKeys } from '../keys';
import { sdkNotify, sdkNotifyError } from '../ports';

export function useEvaluationCapabilitiesQuery(
  spaceId: string | null,
  enabled = true,
) {
  return useQuery({
    queryKey: experimentKeys.evaluationCapabilities(spaceId ?? 'none'),
    queryFn: () => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return evaluationClient.listCapabilities(spaceId);
    },
    enabled: Boolean(spaceId && enabled),
    staleTime: 5 * 60_000,
  });
}

export function useRunEvaluationsQuery(
  spaceId: string | null,
  runId: string | null,
  kind?: EvaluationKind,
  enabled = true,
) {
  return useQuery({
    queryKey: experimentKeys.runEvaluations(
      spaceId ?? 'none',
      runId ?? 'none',
      kind ?? 'all',
    ),
    queryFn: () => {
      if (!spaceId || !runId) throw new Error('Run is not selected');
      return evaluationClient.listForRun(spaceId, runId, { kind });
    },
    enabled: Boolean(spaceId && runId && enabled),
    staleTime: 10_000,
  });
}

export function useAppendRunEvaluationsMutation(
  spaceId: string | null,
  runId: string | null,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (
      entries: Array<{
        kind: EvaluationKind;
        key: string;
        step?: number;
        payload: Record<string, unknown>;
      }>,
    ) => {
      if (!spaceId || !runId) throw new Error('Run is not selected');
      return evaluationClient.appendForRun(spaceId, runId, entries);
    },
    onSuccess: () => {
      if (spaceId && runId) {
        void qc.invalidateQueries({
          queryKey: experimentKeys.runEvaluationsPrefix(spaceId, runId),
        });
      }
      sdkNotify.success('Diagnostic evaluation logged', {
        id: 'exp-eval-append',
      });
    },
    onError: (err) => {
      sdkNotifyError('Failed to log evaluation', err, 'exp-eval-append-err');
    },
  });
}

export function useCompareSamplesQuery(
  spaceId: string | null,
  baselineRunId: string | null,
  candidateRunId: string | null,
  slice?: string,
  enabled = true,
) {
  return useQuery({
    queryKey: experimentKeys.sampleDiff(
      spaceId ?? 'none',
      baselineRunId ?? 'none',
      candidateRunId ?? 'none',
      slice ?? 'all',
    ),
    queryFn: () => {
      if (!spaceId || !baselineRunId || !candidateRunId) {
        throw new Error('Comparison runs are not selected');
      }
      return evaluationClient.compareSamples(spaceId, {
        baselineRunId,
        candidateRunId,
        slice,
      });
    },
    enabled: Boolean(
      spaceId &&
        baselineRunId &&
        candidateRunId &&
        baselineRunId !== candidateRunId &&
        enabled,
    ),
    staleTime: 15_000,
  });
}

export function useFreezeRunMutation(spaceId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ runId, reason }: { runId: string; reason?: string }) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      if (!runId) throw new Error('Run is not selected');
      return evaluationClient.freezeRun(spaceId, runId, reason);
    },
    onSuccess: (frozenRun) => {
      if (spaceId) {
        qc.setQueriesData<RunListCacheData>(
          { queryKey: experimentKeys.runsPrefix(spaceId) },
          (old) => patchRunInListResponse(old, frozenRun.id, () => frozenRun),
        );
        qc.setQueryData(experimentKeys.runById(spaceId, frozenRun.id), frozenRun);
      }
      sdkNotify.success('Run frozen', { id: 'exp-run-freeze' });
    },
    onError: (err) => {
      sdkNotifyError('Failed to freeze run', err, 'exp-run-freeze-err');
    },
  });
}

export function usePowerTostQuery(
  spaceId: string | null,
  runIds: readonly string[],
  metricKey: string | null,
  relativeMarginPct = 0.02,
  enabled = true,
) {
  return useQuery({
    queryKey: experimentKeys.powerTost(
      spaceId ?? 'none',
      runIds,
      metricKey ?? 'none',
      relativeMarginPct,
    ),
    queryFn: () => {
      if (!spaceId || !metricKey) {
        throw new Error('Power/TOST parameters are not ready');
      }
      return evaluationClient.analyzePowerAndTost(spaceId, {
        runIds: [...runIds],
        metricKey,
        relativeMarginPct,
      });
    },
    enabled: Boolean(spaceId && metricKey && runIds.length >= 2 && enabled),
    staleTime: 15_000,
  });
}

export function useRliableReportQuery(
  spaceId: string | null,
  runIds: readonly string[],
  metricKey: string | null,
  direction: 'maximize' | 'minimize' = 'maximize',
  enabled = true,
) {
  return useQuery({
    queryKey: experimentKeys.rliable(
      spaceId ?? 'none',
      runIds,
      metricKey ?? 'none',
      direction,
    ),
    queryFn: () => {
      if (!spaceId || !metricKey) {
        throw new Error('RLiable report parameters are not ready');
      }
      return evaluationClient.computeRliable(spaceId, {
        runIds: [...runIds],
        metricKey,
        direction,
      });
    },
    enabled: Boolean(spaceId && metricKey && runIds.length >= 2 && enabled),
    staleTime: 15_000,
  });
}
