import type { AcmDomainId, MetricMap, ParamMap, RunOrderBy, RunSearchMode, SortDirection } from './common.types';

export type RunStatus = 'running' | 'completed' | 'failed' | 'cancelled';

export interface ExperimentRunItem {
  id: string;
  spaceId: string;
  experimentId: string;
  sweepId: string | null;
  protocolId: string | null;
  name: string;
  captureSource: 'manual' | 'sdk' | 'system' | 'clone';
  status: RunStatus;
  device: string | null;
  gitRepository: string | null;
  gitBranch: string | null;
  gitCommit: string | null;
  durationMs: number | null;
  hyperparameters: ParamMap;
  summaryMetrics: MetricMap;
  systemMetadata?: Record<string, unknown>;
  tags?: string[];
  exitReason?: string | null;
  lastHeartbeatAt?: string | null;
  isStalled?: boolean;
  notes: string | null;
  isStarred: boolean;
  isBaseline: boolean;
  isSota: boolean;
  distributedGroup?: string | null;
  worldSize?: number | null;
  nodeRank?: number | null;
  benchmarkName?: string | null;
  isFrozen?: boolean;
  frozenAt?: string | null;
  frozenReason?: string | null;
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
  nextCursor?: string | null;
  hasNextPage?: boolean;
}

export interface InfiniteRunListData {
  pages: RunListResponse[];
  pageParams: readonly unknown[];
}

export type RunListCacheData = RunListResponse | InfiniteRunListData;

export interface RunFacetsResponse {
  counts: {
    all: number;
    starred: number;
    benchmarks: number;
    trash: number;
    stalled: number;
  };
  devices: string[];
  tags: string[];
  metricKeys?: string[];
  paramKeys?: string[];
}

export interface ListRunsParams {
  experimentId?: string;
  sweepId?: string;
  status?: RunStatus;
  device?: string;
  tag?: string;
  search?: string;
  filterExpr?: string;
  distributedGroup?: string;
  collapseDdp?: boolean;
  benchmarkName?: string;
  stalled?: boolean;
  starred?: boolean;
  baseline?: boolean;
  sota?: boolean;
  benchmarks?: boolean;
  trashed?: boolean;
  sortBy?:
    | 'createdAt'
    | 'updatedAt'
    | 'durationMs'
    | 'name'
    | 'status'
    | `metric:${string}`
    | `param:${string}`;
  sortDir?: SortDirection;
  limit?: number;
  offset?: number;
  cursor?: string;
}

export interface ListLogsParams {
  level?: string;
  search?: string;
  afterId?: string;
  afterSeq?: number;
  limit?: number;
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
  benchmarkName?: string;
  distributedGroup?: string;
  worldSize?: number;
  nodeRank?: number;
  gitBranch?: string;
  gitRepository?: string;
  gitCommit?: string;
  hyperparameters?: Record<string, unknown>;
  summaryMetrics?: Record<string, unknown>;
  tags?: string[];
  notes?: string;
  systemMetadata?: Record<string, unknown>;
}

export interface UpdateRunPayload {
  name?: string;
  sweepId?: string | null;
  protocolId?: string | null;
  status?: RunStatus;
  device?: string | null;
  benchmarkName?: string | null;
  distributedGroup?: string | null;
  worldSize?: number | null;
  nodeRank?: number | null;
  gitBranch?: string | null;
  gitRepository?: string | null;
  gitCommit?: string | null;
  tags?: string[];
  notes?: string | null;
  isStarred?: boolean;
  isBaseline?: boolean;
  isSota?: boolean;
  hyperparameters?: Record<string, unknown>;
  summaryMetrics?: Record<string, unknown>;
  systemMetadata?: Record<string, unknown>;
}

export interface RunFilterCriteria {
  search?: string;
  searchMode?: RunSearchMode;
  status?: RunStatus | null;
  experimentId?: string | null;
  device?: string | null;
  tag?: string | null;
  onlyStarred?: boolean;
  onlyBaselinesOrSota?: boolean;
  onlyStalled?: boolean;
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

export type { AcmDomainId };

export interface AcmDomainSpec {
  readonly id: AcmDomainId;
  readonly label: string;
  readonly acmCategory: string;
}

export interface RunSortOptions {
  orderBy: RunOrderBy;
  orderDirection: SortDirection;
}
