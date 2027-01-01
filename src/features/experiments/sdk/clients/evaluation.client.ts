import { contractGetPath, contractPostPath } from '@/shared/lib/contract-api';
import type {
  EvaluationKind,
  EvaluationCapability,
  EvaluationSampleDiffResult,
  PowerTostReport,
  RliableMultiBenchmarkReport,
  RunEvaluationsResponse,
} from '../../types/evaluation.types';
import type { ExperimentRunItem } from '../../types/run.types';

export const evaluationClient = {
  listCapabilities(spaceId: string) {
    return contractGetPath('/api/v1/spaces/{spaceId}/experiments/evaluation-capabilities', { spaceId } as never) as Promise<EvaluationCapability[]>;
  },

  listForRun(
    spaceId: string,
    runId: string,
    params?: { kind?: EvaluationKind; key?: string; step?: number },
  ) {
    return contractGetPath('/api/v1/spaces/{spaceId}/experiment-runs/{id}/evaluations', { spaceId, id: runId } as never, {
      params,
    }) as Promise<RunEvaluationsResponse>;
  },

  appendForRun(
    spaceId: string,
    runId: string,
    entries: Array<{
      kind: EvaluationKind;
      key: string;
      step?: number;
      payload: Record<string, unknown>;
    }>,
  ) {
    return contractPostPath('/api/v1/spaces/{spaceId}/experiment-runs/{id}/evaluations', { spaceId, id: runId } as never, { entries } as never) as Promise<{ count: number }>;
  },

  compareSamples(
    spaceId: string,
    body: {
      baselineRunId: string;
      candidateRunId: string;
      key?: string;
      slice?: string;
    },
  ) {
    return contractPostPath('/api/v1/spaces/{spaceId}/experiment-runs/compare-samples', { spaceId } as never, body as never) as Promise<EvaluationSampleDiffResult>;
  },

  freezeRun(spaceId: string, runId: string, reason?: string) {
    return contractPostPath('/api/v1/spaces/{spaceId}/experiment-runs/{id}/freeze', { spaceId, id: runId } as never, { reason } as never) as Promise<ExperimentRunItem>;
  },

  analyzePowerAndTost(
    spaceId: string,
    body: {
      runIds: string[];
      metricKey: string;
      relativeMarginPct?: number;
      targetPower?: number;
    },
  ) {
    return contractPostPath('/api/v1/spaces/{spaceId}/experiment-runs/power-tost', { spaceId } as never, body as never) as Promise<PowerTostReport>;
  },

  computeRliable(
    spaceId: string,
    body: {
      runIds: string[];
      metricKey: string;
      direction?: 'maximize' | 'minimize';
      baselineMethod?: string;
    },
  ) {
    return contractPostPath('/api/v1/spaces/{spaceId}/experiment-runs/rliable', { spaceId } as never, body as never) as Promise<RliableMultiBenchmarkReport>;
  },
};
