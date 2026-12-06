export const experimentKeys = {
  all: (spaceId: string) => ['experiments', spaceId] as const,
  groups: (spaceId: string) => ['experiments', spaceId, 'groups'] as const,
  runs: (spaceId: string, trashed = false, limit = 100) =>
    ['experiments', spaceId, 'runs', { trashed, limit }] as const,
  runMetrics: (spaceId: string, runId: string) =>
    ['experiments', spaceId, 'runs', runId, 'metrics'] as const,
  runLogs: (spaceId: string, runId: string) =>
    ['experiments', spaceId, 'runs', runId, 'logs'] as const,
  compare: (spaceId: string, runIds: readonly string[]) =>
    ['experiments', spaceId, 'compare', [...runIds].sort().join(',')] as const,
  compareMatrix: (spaceId: string, runIds: readonly string[]) =>
    ['experiments', spaceId, 'compare-matrix', [...runIds].sort().join(',')] as const,
  artifacts: (spaceId: string, kind?: string) =>
    ['experiments', spaceId, 'artifacts', { kind: kind ?? 'all' }] as const,
  protocols: (spaceId: string) => ['experiments', spaceId, 'protocols'] as const,
  sweeps: (spaceId: string) => ['experiments', spaceId, 'sweeps'] as const,
  sweepAnalysis: (spaceId: string, sweepId: string) =>
    ['experiments', spaceId, 'sweeps', sweepId, 'analysis'] as const,
  capsules: (spaceId: string) => ['experiments', spaceId, 'capsules'] as const,
  tokens: (spaceId: string) => ['experiments', spaceId, 'tokens'] as const,
};
