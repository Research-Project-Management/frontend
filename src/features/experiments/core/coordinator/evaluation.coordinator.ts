'use client';

import {
  useAppendRunEvaluationsMutation,
  useCompareSamplesQuery,
  useEvaluationCapabilitiesQuery,
  useFreezeRunMutation,
  usePowerTostQuery,
  useRliableReportQuery,
  useRunEvaluationsQuery,
} from '../../sdk/queries/evaluation.queries';

export function useEvaluationCapabilitiesCoordinator(
  spaceId: string | null,
  enabled = true,
) {
  const query = useEvaluationCapabilitiesQuery(spaceId, enabled);
  return {
    capabilities: query.data ?? [],
    isLoading: query.isLoading,
  };
}

export function useFreezeRunCoordinator(spaceId: string | null) {
  const freezeMutation = useFreezeRunMutation(spaceId);
  return {
    freezeRun: (targetRunId: string, reason?: string) =>
      freezeMutation.mutateAsync({ runId: targetRunId, reason }),
    isFreezing: freezeMutation.isPending,
  };
}

export function useRunDiagnosticsCoordinator(
  spaceId: string | null,
  runId: string | null,
  enabled = true,
) {
  const query = useRunEvaluationsQuery(spaceId, runId, undefined, enabled);
  const appendMutation = useAppendRunEvaluationsMutation(spaceId, runId);

  return {
    evaluations: query.data?.items ?? [],
    availableSteps: query.data?.availableSteps ?? [],
    isLoading: query.isLoading,
    appendEvaluation: appendMutation.mutateAsync,
    isAppendingEvaluation: appendMutation.isPending,
  };
}

export function useSampleDiffCoordinator(
  spaceId: string | null,
  baselineRunId: string | null,
  candidateRunId: string | null,
  slice?: string,
  enabled = true,
) {
  const query = useCompareSamplesQuery(
    spaceId,
    baselineRunId,
    candidateRunId,
    slice,
    enabled,
  );
  return {
    diff: query.data ?? null,
    isLoading: query.isLoading,
  };
}

export function useAdvancedStatisticsCoordinator(
  spaceId: string | null,
  runIds: readonly string[],
  metricKey: string | null,
  direction: 'maximize' | 'minimize' = 'maximize',
  relativeMarginPct = 0.02,
  enabled = true,
) {
  const powerTostQuery = usePowerTostQuery(
    spaceId,
    runIds,
    metricKey,
    relativeMarginPct,
    enabled,
  );
  const rliableQuery = useRliableReportQuery(
    spaceId,
    runIds,
    metricKey,
    direction,
    enabled,
  );

  return {
    powerTost: powerTostQuery.data ?? null,
    rliable: rliableQuery.data ?? null,
    isLoading: powerTostQuery.isLoading || rliableQuery.isLoading,
  };
}
