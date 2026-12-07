import { apiGet, apiPost } from '@/shared/lib/api';
import type {
  EvaluationKind,
  EvaluationSampleDiffResult,
  PowerTostReport,
  RliableMultiBenchmarkReport,
  RunEvaluationsResponse,
} from '../../types/evaluation.types';
import type { ExperimentRunItem } from '../../types/run.types';

const basePath = (spaceId: string) =>
  `/api/v1/spaces/${encodeURIComponent(spaceId)}/experiment-runs`;

export const evaluationClient = {
  listForRun(
    spaceId: string,
    runId: string,
    params?: { kind?: EvaluationKind; key?: string; step?: number },
  ) {
    const qs = new URLSearchParams();
    if (params?.kind) qs.set('kind', params.kind);
    if (params?.key) qs.set('key', params.key);
    if (typeof params?.step === 'number') qs.set('step', String(params.step));
    const suffix = qs.toString();
    return apiGet<RunEvaluationsResponse>(
      `${basePath(spaceId)}/${encodeURIComponent(runId)}/evaluations${suffix ? `?${suffix}` : ''}`,
    );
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
    return apiPost<{ count: number }>(
      `${basePath(spaceId)}/${encodeURIComponent(runId)}/evaluations`,
      { entries },
    );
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
    return apiPost<EvaluationSampleDiffResult>(
      `${basePath(spaceId)}/compare-samples`,
      body,
    );
  },

  freezeRun(spaceId: string, runId: string, reason?: string) {
    return apiPost<ExperimentRunItem>(
      `${basePath(spaceId)}/${encodeURIComponent(runId)}/freeze`,
      { reason },
    );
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
    return apiPost<PowerTostReport>(`${basePath(spaceId)}/power-tost`, body);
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
    return apiPost<RliableMultiBenchmarkReport>(
      `${basePath(spaceId)}/rliable`,
      body,
    );
  },
};
