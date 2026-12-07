import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { EvaluationKind } from '../../types/evaluation.types';
import { evaluationClient } from '../clients/evaluation.client';
import { experimentKeys } from '../keys';
import { sdkNotify, sdkNotifyError } from '../ports';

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
    queryFn: () => evaluationClient.listForRun(spaceId!, runId!, { kind }),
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
    ) => evaluationClient.appendForRun(spaceId!, runId!, entries),
    onSuccess: () => {
      if (spaceId && runId) {
        void qc.invalidateQueries({
          queryKey: experimentKeys.runEvaluations(spaceId, runId, 'all'),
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
    queryFn: () =>
      evaluationClient.compareSamples(spaceId!, {
        baselineRunId: baselineRunId!,
        candidateRunId: candidateRunId!,
        slice,
      }),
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
    mutationFn: ({ runId, reason }: { runId: string; reason?: string }) =>
      evaluationClient.freezeRun(spaceId!, runId, reason),
    onSuccess: () => {
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.all(spaceId) });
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
  const sortedKey = [...runIds].sort().join(',');
  return useQuery({
    queryKey: experimentKeys.powerTost(
      spaceId ?? 'none',
      sortedKey,
      metricKey ?? 'none',
      String(relativeMarginPct),
    ),
    queryFn: () =>
      evaluationClient.analyzePowerAndTost(spaceId!, {
        runIds: [...runIds],
        metricKey: metricKey!,
        relativeMarginPct,
      }),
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
  const sortedKey = [...runIds].sort().join(',');
  return useQuery({
    queryKey: experimentKeys.rliable(
      spaceId ?? 'none',
      sortedKey,
      metricKey ?? 'none',
      direction,
    ),
    queryFn: () =>
      evaluationClient.computeRliable(spaceId!, {
        runIds: [...runIds],
        metricKey: metricKey!,
        direction,
      }),
    enabled: Boolean(spaceId && metricKey && runIds.length >= 2 && enabled),
    staleTime: 15_000,
  });
}
