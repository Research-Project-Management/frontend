export const experimentKeys = {
  all: (spaceId: string) => ['experiments', spaceId] as const,
  groups: (spaceId: string, includeDeleted = false) =>
    ['experiments', spaceId, 'groups', { includeDeleted }] as const,
  groupImpact: (spaceId: string, groupId: string) =>
    ['experiments', spaceId, 'group-impact', groupId] as const,
  runsPrefix: (spaceId: string) => ['experiments', spaceId, 'runs-list'] as const,
  runs: (spaceId: string, filterKey: string | Record<string, unknown>) =>
    [
      'experiments',
      spaceId,
      'runs-list',
      typeof filterKey === 'string'
        ? filterKey
        : JSON.stringify(
            Object.keys(filterKey)
              .sort()
              .reduce<Record<string, unknown>>((acc, k) => {
                acc[k] = filterKey[k];
                return acc;
              }, {}),
          ),
    ] as const,
  runFacetsPrefix: (spaceId: string) => ['experiments', spaceId, 'run-facets'] as const,
  runFacets: (spaceId: string, experimentId = 'all') =>
    ['experiments', spaceId, 'run-facets', experimentId] as const,
  runsImpact: (spaceId: string, runIdsKey: string) =>
    ['experiments', spaceId, 'runs-impact', runIdsKey] as const,
  runById: (spaceId: string, runId: string) =>
    ['experiments', spaceId, 'run', runId] as const,
  runMetricsPrefix: (spaceId: string, runId: string) =>
    ['experiments', spaceId, 'runs', runId, 'metrics'] as const,
  runMetrics: (spaceId: string, runId: string, maxPoints = 500) =>
    ['experiments', spaceId, 'runs', runId, 'metrics', { maxPoints }] as const,
  runLogsPrefix: (spaceId: string, runId: string) =>
    ['experiments', spaceId, 'runs', runId, 'logs'] as const,
  runLogs: (spaceId: string, runId: string, filterKey = 'all') =>
    ['experiments', spaceId, 'runs', runId, 'logs', filterKey] as const,
  runEvaluationsPrefix: (spaceId: string, runId: string) =>
    ['experiments', spaceId, 'runs', runId, 'evaluations'] as const,
  runEvaluations: (spaceId: string, runId: string, kind = 'all') =>
    ['experiments', spaceId, 'runs', runId, 'evaluations', kind] as const,
  sampleDiff: (
    spaceId: string,
    baselineRunId: string,
    candidateRunId: string,
    slice = 'all',
  ) =>
    [
      'experiments',
      spaceId,
      'sample-diff',
      baselineRunId,
      candidateRunId,
      slice,
    ] as const,
  powerTost: (spaceId: string, runIdsKey: string, metricKey: string, marginKey: string) =>
    ['experiments', spaceId, 'power-tost', runIdsKey, metricKey, marginKey] as const,
  rliable: (spaceId: string, runIdsKey: string, metricKey: string, direction: string) =>
    ['experiments', spaceId, 'rliable', runIdsKey, metricKey, direction] as const,
  compare: (
    spaceId: string,
    runIds: readonly string[],
    directionsKey = '',
    objectivesKey = '',
    baselineRunId = '',
  ) =>
    [
      'experiments',
      spaceId,
      'compare',
      [...runIds].sort().join(','),
      directionsKey,
      objectivesKey,
      baselineRunId,
    ] as const,
  compareMatrix: (spaceId: string, runIds: readonly string[], maxPoints = 500) =>
    [
      'experiments',
      spaceId,
      'compare-matrix',
      [...runIds].sort().join(','),
      maxPoints,
    ] as const,
  artifacts: (spaceId: string, kind?: string) =>
    ['experiments', spaceId, 'artifacts', { kind: kind ?? 'all' }] as const,
  protocols: (spaceId: string) => ['experiments', spaceId, 'protocols'] as const,
  sweeps: (spaceId: string) => ['experiments', spaceId, 'sweeps'] as const,
  sweepAnalysis: (spaceId: string, sweepId: string) =>
    ['experiments', spaceId, 'sweeps', sweepId, 'analysis'] as const,
  capsules: (spaceId: string) => ['experiments', spaceId, 'capsules'] as const,
  tokens: (spaceId: string) => ['experiments', spaceId, 'tokens'] as const,
  libraryPapers: (spaceId: string, search = '') =>
    ['experiments', spaceId, 'library-papers', search] as const,
  workItems: (spaceId: string, search = '') =>
    ['experiments', spaceId, 'work-items', search] as const,
  workItemLinks: (spaceId: string, entityId: string) =>
    ['experiments', spaceId, 'work-item-links', entityId] as const,
  experimentPages: (spaceId: string) =>
    ['experiments', spaceId, 'pages'] as const,
  pageSyncs: (spaceId: string, scopeKey = 'all') =>
    ['experiments', spaceId, 'page-syncs', scopeKey] as const,
};
