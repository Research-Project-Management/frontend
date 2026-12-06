export type ScalarValue = string | number | boolean | null;
export type ParamMap = Record<string, ScalarValue>;
export type MetricMap = Record<string, number>;

export type ExperimentsViewId =
  | 'all-runs'
  | 'starred'
  | 'benchmarks'
  | 'compare-runs'
  | 'sweeps'
  | 'artifacts'
  | 'protocols'
  | 'capsules'
  | 'tokens'
  | 'trash';

export type InspectorSectionId =
  | 'overview'
  | 'metrics'
  | 'params'
  | 'logs'
  | 'notes';

export type InspectorTab = InspectorSectionId;

export type RunSearchMode = 'all' | 'name_group' | 'branch_device';

export type RunOrderBy = 'startedAt' | 'durationMs' | 'name' | 'status';

export type SortDirection = 'asc' | 'desc';

export type RunColumnKey =
  | 'group'
  | 'status'
  | 'metrics'
  | 'device'
  | 'git'
  | 'duration'
  | 'startedAt';

export interface RunDisplayOptions {
  columns: Record<RunColumnKey, boolean>;
  orderBy: RunOrderBy;
  orderDirection: SortDirection;
}

export type ExperimentsModalId =
  | 'create-group'
  | 'rename-group'
  | 'delete-group'
  | 'log-run'
  | 'delete-run'
  | 'export-latex'
  | 'create-sweep'
  | 'create-artifact'
  | 'create-protocol'
  | 'create-capsule'
  | 'issue-token'
  | 'revoke-token';

export interface ModalPayloadMap {
  'create-group': undefined;
  'rename-group': {
    groupId: string;
    code: string;
    name: string;
    domain?: 'ai-ml' | 'systems' | 'networks' | 'databases' | 'security' | 'software-eng';
    hypothesis: string | null;
    protocolId?: string | null;
  };
  'delete-group': { groupId: string; code: string; name: string };
  'log-run': { experimentId?: string } | undefined;
  'delete-run': { runIds: string[]; label: string; permanent?: boolean };
  'export-latex': { runIds?: string[] } | undefined;
  'create-sweep': { experimentId?: string } | undefined;
  'create-artifact': undefined;
  'create-protocol': undefined;
  'create-capsule': { runId?: string } | undefined;
  'issue-token': undefined;
  'revoke-token': { tokenId: string; tokenName: string };
}

export type ActiveModalState = {
  [K in ExperimentsModalId]: {
    id: K;
    payload: ModalPayloadMap[K];
  };
}[ExperimentsModalId];
