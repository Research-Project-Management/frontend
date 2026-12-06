import type { MetricMap, ParamMap, RunOrderBy, RunSearchMode, SortDirection } from './common.types';

export type RunStatus = 'running' | 'completed' | 'failed' | 'cancelled';

export interface ExperimentRunItem {
  id: string;
  spaceId: string;
  experimentId: string;
  sweepId: string | null;
  protocolId: string | null;
  name: string;
  status: RunStatus;
  device: string | null;
  gitBranch: string | null;
  gitCommit: string | null;
  durationMs: number | null;
  hyperparameters: ParamMap;
  summaryMetrics: MetricMap;
  notes: string | null;
  isStarred: boolean;
  isBaseline: boolean;
  isSota: boolean;
  createdById: string;
  startedAt: string;
  finishedAt: string | null;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
  experiment?: { id: string; code: string; name: string };
  artifacts?: Array<{
    role: 'input' | 'output';
    artifact: { id: string; name: string; version: string; kind: string };
  }>;
  _count?: { artifacts: number; logs: number; metrics: number };
}

export interface RunListResponse {
  items: ExperimentRunItem[];
  total: number;
}

export interface MetricPointItem {
  id: string;
  runId: string;
  key: string;
  step: number;
  value: number;
  recordedAt: string;
}

export interface RunLogItem {
  id: string;
  runId: string;
  seq: number;
  level: string;
  message: string;
  createdAt: string;
}

export interface CreateRunPayload {
  experimentId: string;
  sweepId?: string;
  protocolId?: string;
  name: string;
  status?: RunStatus;
  device?: string;
  gitBranch?: string;
  gitCommit?: string;
  hyperparameters?: Record<string, unknown>;
  summaryMetrics?: Record<string, unknown>;
  notes?: string;
}

export interface UpdateRunPayload {
  name?: string;
  sweepId?: string | null;
  protocolId?: string | null;
  status?: RunStatus;
  device?: string | null;
  gitBranch?: string | null;
  gitCommit?: string | null;
  notes?: string | null;
  isStarred?: boolean;
  isBaseline?: boolean;
  isSota?: boolean;
  hyperparameters?: Record<string, unknown>;
  summaryMetrics?: Record<string, unknown>;
}

export interface RunFilterCriteria {
  search?: string;
  searchMode?: RunSearchMode;
  status?: RunStatus | null;
  experimentId?: string | null;
  device?: string | null;
  onlyStarred?: boolean;
  onlyBaselinesOrSota?: boolean;
}

export interface MetricSeriesPoint {
  readonly step: number;
  readonly value: number;
}

export interface MetricSeriesSummary {
  key: string;
  count: number;
  latest: number;
  min: number;
  max: number;
  points: readonly MetricSeriesPoint[];
}

export type AcmDomainId =
  | 'ai-ml'
  | 'systems'
  | 'networks'
  | 'databases'
  | 'security'
  | 'software-eng';

export interface AcmDomainPreset {
  readonly id: AcmDomainId;
  readonly label: string;
  readonly acmCategory: string;
  readonly sampleParams: ParamMap;
  readonly sampleMetrics: MetricMap;
}

export interface RunSortOptions {
  orderBy: RunOrderBy;
  orderDirection: SortDirection;
}
