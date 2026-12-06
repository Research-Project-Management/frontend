export type SweepMethod = 'grid' | 'random' | 'bayesian' | 'manual';
export type MetricDirection = 'maximize' | 'minimize';

export interface SweepItem {
  id: string;
  spaceId: string;
  experimentId: string;
  name: string;
  method: SweepMethod;
  objectiveKey: string;
  objectiveDirection: MetricDirection;
  bestRunId: string | null;
  createdAt: string;
  updatedAt: string;
  _count?: { runs: number };
}

export interface CreateSweepPayload {
  experimentId: string;
  name: string;
  method?: SweepMethod;
  objectiveKey: string;
  objectiveDirection?: MetricDirection;
}

export interface SweepAnalysisResponse {
  sweepId: string;
  trialCount: number;
  bestRun: { id: string; name: string; objectiveValue: number | null } | null;
  parameterImportance?: Array<{ key: string; correlation: number }>;
}
