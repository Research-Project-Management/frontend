import type { SweepMethod } from '../../../types/common.types';

export type { SweepMethod };
export type SweepStatus = 'active' | 'paused' | 'completed';
export type MetricDirection = 'maximize' | 'minimize';

export type SearchParameterSpec =
  | { type: 'float'; min: number; max: number; log?: boolean }
  | { type: 'int'; min: number; max: number; step?: number }
  | { type: 'categorical'; choices: Array<string | number | boolean> };

export interface SecondaryObjectiveSpec {
  key: string;
  direction: MetricDirection;
  weight?: number;
}

export interface AshaPrunerConfig {
  enabled: boolean;
  minResource: number;
  reductionFactor: number;
  maxResource?: number;
}

export interface SweepItem {
  id: string;
  spaceId: string;
  experimentId: string;
  name: string;
  method: SweepMethod;
  status?: SweepStatus;
  maxTrials?: number | null;
  searchSpace?: Record<string, SearchParameterSpec>;
  prunerConfig?: AshaPrunerConfig;
  secondaryObjectives?: SecondaryObjectiveSpec[];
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
  maxTrials?: number;
  searchSpace?: Record<string, SearchParameterSpec>;
  prunerConfig?: AshaPrunerConfig;
  secondaryObjectives?: SecondaryObjectiveSpec[];
}

export interface UpdateSweepPayload {
  name?: string;
  status?: SweepStatus;
  maxTrials?: number | null;
}

export interface AskSweepTrialResponse {
  trialNumber: number;
  sweepId: string;
  runId: string;
  runName: string;
  objectiveKey: string;
  objectiveDirection: MetricDirection;
  hyperparameters: Record<string, string | number | boolean | null>;
}

export interface SweepTrialRunItem {
  id: string;
  name: string;
  status?: string;
  createdAt?: string;
  exitReason?: string | null;
  hyperparameters?: Record<string, string | number | boolean | null>;
  summaryMetrics?: Record<string, number>;
}

export interface SweepAnalysisResponse {
  sweepId: string;
  trialCount: number;
  prunedCount?: number;
  searchSpace?: Record<string, SearchParameterSpec>;
  prunerConfig?: AshaPrunerConfig;
  secondaryObjectives?: SecondaryObjectiveSpec[];
  paretoOptimalRunIds?: string[];
  bestRun: { id: string; name: string; objectiveValue: number | null } | null;
  parameterImportance?: Array<{ key: string; correlation: number }>;
  sweep?: {
    id: string;
    status?: SweepStatus;
    maxTrials?: number | null;
    objectiveKey?: string;
    objectiveDirection?: MetricDirection;
    runs?: SweepTrialRunItem[];
  };
}
