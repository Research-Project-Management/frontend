export function serializeCanonicalKeyObject(obj: object): string {
  const rec = obj as Record<string, unknown>;
  const definedKeys: string[] = [];
  for (const key of Object.keys(rec)) {
    if (rec[key] !== undefined) {
      definedKeys.push(key);
    }
  }
  if (definedKeys.length === 0) return '';
  definedKeys.sort();

  const sorted: Record<string, unknown> = {};
  for (let i = 0; i < definedKeys.length; i++) {
    const key = definedKeys[i];
    sorted[key] = rec[key];
  }
  return JSON.stringify(sorted);
}

interface CompareKeyOptions {
  baselineRunId?: string;
  metricDirections?: Readonly<Record<string, string>>;
  objectiveKeys?: readonly string[];
}

export const experimentKeys = {
  all: (spaceId: string) => ['experiments', spaceId] as const,
  groupsPrefix: (spaceId: string) => ['experiments', spaceId, 'groups'] as const,
  groups: (spaceId: string, includeDeleted = false) =>
    ['experiments', spaceId, 'groups', { includeDeleted }] as const,
  domainSpecs: (spaceId: string) => ['experiments', spaceId, 'domain-specs'] as const,
  evaluationCapabilities: (spaceId: string) =>
    ['experiments', spaceId, 'evaluation-capabilities'] as const,
  groupImpact: (spaceId: string, groupId: string) =>
    ['experiments', spaceId, 'group-impact', groupId] as const,
  runsPrefix: (spaceId: string) => ['experiments', spaceId, 'runs-list'] as const,
  runs: (spaceId: string, filterKey: string | object = 'default') =>
    [
      'experiments',
      spaceId,
      'runs-list',
      typeof filterKey === 'string'
        ? filterKey
        : serializeCanonicalKeyObject(filterKey) || '{}',
    ] as const,
  infiniteRuns: (spaceId: string, filterKey: string | object = 'default') =>
    [
      'experiments',
      spaceId,
      'runs-list',
      'infinite',
      typeof filterKey === 'string'
        ? filterKey
        : serializeCanonicalKeyObject(filterKey) || '{}',
    ] as const,
  runFacetsPrefix: (spaceId: string) => ['experiments', spaceId, 'run-facets'] as const,
  runFacets: (spaceId: string, experimentId = 'all') =>
    ['experiments', spaceId, 'run-facets', experimentId] as const,
  runsImpact: (spaceId: string, runIds: string | readonly string[]) =>
    [
      'experiments',
      spaceId,
      'runs-impact',
      typeof runIds === 'string' ? runIds : [...runIds].sort().join(','),
    ] as const,
  runById: (spaceId: string, runId: string) =>
    ['experiments', spaceId, 'run', runId] as const,
  runMetricsPrefix: (spaceId: string, runId: string) =>
    ['experiments', spaceId, 'runs', runId, 'metrics'] as const,
  runMetrics: (spaceId: string, runId: string, maxPoints = 500) =>
    ['experiments', spaceId, 'runs', runId, 'metrics', { maxPoints }] as const,
  runLogsPrefix: (spaceId: string, runId: string) =>
    ['experiments', spaceId, 'runs', runId, 'logs'] as const,
  runLogs: (spaceId: string, runId: string, filterKey: string | object = 'all') =>
    [
      'experiments',
      spaceId,
      'runs',
      runId,
      'logs',
      typeof filterKey === 'string'
        ? filterKey
        : serializeCanonicalKeyObject(filterKey) || 'all',
    ] as const,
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
  powerTost: (
    spaceId: string,
    runIds: string | readonly string[],
    metricKey: string,
    marginKey: string | number,
  ) =>
    [
      'experiments',
      spaceId,
      'power-tost',
      typeof runIds === 'string' ? runIds : [...runIds].sort().join(','),
      metricKey,
      String(marginKey),
    ] as const,
  rliable: (
    spaceId: string,
    runIds: string | readonly string[],
    metricKey: string,
    direction: string,
  ) =>
    [
      'experiments',
      spaceId,
      'rliable',
      typeof runIds === 'string' ? runIds : [...runIds].sort().join(','),
      metricKey,
      direction,
    ] as const,
  compare: (
    spaceId: string,
    runIds: readonly string[],
    directionsOrOptions: string | CompareKeyOptions = '',
    objectivesKey = '',
    baselineRunId = '',
  ) => {
    const dirKey =
      typeof directionsOrOptions === 'string'
        ? directionsOrOptions
        : directionsOrOptions.metricDirections
          ? Object.entries(directionsOrOptions.metricDirections)
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([k, v]) => `${k}:${v}`)
              .join(',')
          : '';
    const objKey =
      typeof directionsOrOptions === 'string'
        ? objectivesKey
        : directionsOrOptions.objectiveKeys
          ? [...directionsOrOptions.objectiveKeys].sort().join(',')
          : '';
    const baseKey =
      typeof directionsOrOptions === 'string'
        ? baselineRunId
        : directionsOrOptions.baselineRunId ?? '';
    return [
      'experiments',
      spaceId,
      'compare',
      [...runIds].sort().join(','),
      dirKey,
      objKey,
      baseKey,
    ] as const;
  },
  comparePrefix: (spaceId: string) => ['experiments', spaceId, 'compare'] as const,
  compareMatrixPrefix: (spaceId: string) =>
    ['experiments', spaceId, 'compare-matrix'] as const,
  compareMatrix: (spaceId: string, runIds: readonly string[], maxPoints = 500) =>
    [
      'experiments',
      spaceId,
      'compare-matrix',
      [...runIds].sort().join(','),
      maxPoints,
    ] as const,
  artifactsPrefix: (spaceId: string) => ['experiments', spaceId, 'artifacts'] as const,
  artifacts: (spaceId: string, kind?: string, stage?: string) =>
    [
      'experiments',
      spaceId,
      'artifacts',
      { kind: kind ?? 'all', stage: stage ?? 'all' },
    ] as const,
  protocols: (spaceId: string) => ['experiments', spaceId, 'protocols'] as const,
  sweeps: (spaceId: string, method?: string) =>
    method
      ? (['experiments', spaceId, 'sweeps', { method }] as const)
      : (['experiments', spaceId, 'sweeps'] as const),
  sweepAnalysisPrefix: (spaceId: string) =>
    ['experiments', spaceId, 'sweeps'] as const,
  sweepAnalysis: (spaceId: string, sweepId: string) =>
    ['experiments', spaceId, 'sweeps', sweepId, 'analysis'] as const,
  capsules: (spaceId: string) => ['experiments', spaceId, 'capsules'] as const,
  capsuleBundle: (spaceId: string, capsuleId: string) =>
    ['experiments', spaceId, 'capsules', capsuleId, 'bundle'] as const,
  auditLogsPrefix: (spaceId: string) => ['experiments', spaceId, 'audit-logs'] as const,
  auditLogs: (spaceId: string, entityId = 'all') =>
    ['experiments', spaceId, 'audit-logs', entityId] as const,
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
