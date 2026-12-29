import { describe, expect, it } from 'vitest';
import {
  buildUpdatedManualEditMetadata,
  extractManualEditProvenance,
  parseVisualConditionRules,
  serializeVisualConditionRules,
} from '@/features/experiments/core/view-models/run.vm';
import { useExperimentsUIStore } from '@/features/experiments/core/store/ui.store';
import { formatDuration, formatMetricValue } from '@/features/experiments/domain/format.domain';
import {
  collectMetricKeys,
  exportRunsToCsv,
  filterRuns,
  parseMetricsJsonInput,
  sortRuns,
  summarizeMetricSeries,
} from '@/features/experiments/domain/run.domain';
import {
  extractOverlaySeries,
  filterCompareView,
  isDeltaImprovement,
  resolveCompareDirection,
} from '@/features/experiments/subsystems/comparison/domain/compare.domain';
import {
  buildCapsuleMarkdown,
  serializeCapsuleManifest,
  slugifyCapsuleFilename,
} from '@/features/experiments/subsystems/reproducibility/domain/repro.domain';
import {
  buildCurlIngestionSnippet,
  buildPythonIngestionSnippet,
  buildSdkIngestionSnippet,
  SDK_SNIPPET_LANGUAGES,
} from '@/features/experiments/subsystems/telemetry/domain/token.domain';
import { experimentKeys, serializeCanonicalKeyObject } from '@/features/experiments/sdk/keys';
import { serializeRunParamsKey } from '@/features/experiments/sdk/queries/run.queries';
import {
  buildExperimentsHref,
  MAX_COMPARE_URL_RUNS,
  normalizeCompareUrlRunIds,
} from '@/shared/lib/experiments-routes';
import type { ExperimentRunItem } from '@/features/experiments/types/run.types';
import { RESEARCH_DOMAIN_IDS } from '@/features/projects/shell/types/research.types';

describe('Experiments Frontend Pure Domain', () => {
  const sampleRuns: ExperimentRunItem[] = [
    {
      id: 'run-1',
      spaceId: 'space-1',
      experimentId: 'exp-1',
      sweepId: null,
      protocolId: null,
      name: 'phobert-baseline',
      status: 'completed',
      device: 'RTX 4090',
      gitBranch: 'main',
      gitCommit: 'abc1234',
      durationMs: 125_000,
      hyperparameters: { lr: 1e-4 },
      summaryMetrics: { f1: 0.84, loss: 0.32 },
      notes: null,
      isStarred: false,
      isBaseline: true,
      isSota: false,
      createdById: 'user-1',
      startedAt: '2026-12-05T00:00:00Z',
      finishedAt: '2026-12-05T00:02:05Z',
      deletedAt: null,
      createdAt: '2026-12-05T00:00:00Z',
      updatedAt: '2026-12-05T00:02:05Z',
      experiment: { id: 'exp-1', code: 'EXP-01', name: 'NLP' },
    },
  ];

  it('keeps the six stable experiment domain identifiers', () => {
    expect(RESEARCH_DOMAIN_IDS).toHaveLength(6);
    expect(RESEARCH_DOMAIN_IDS).toEqual([
      'ai-ml',
      'systems',
      'networks',
      'databases',
      'security',
      'software-eng',
    ]);
  });

  it('formats durations and metric values cleanly', () => {
    expect(formatDuration(null)).toBe('--');
    expect(formatDuration(45_000)).toBe('45s');
    expect(formatDuration(125_000)).toBe('2m 5s');
    expect(formatMetricValue(0.84567)).toBe('0.8457');
    expect(formatMetricValue(null)).toBe('--');
  });

  it('collects sorted metric keys, filters runs, and summarizes metric curves by step', () => {
    expect(collectMetricKeys(sampleRuns)).toEqual(['f1', 'loss']);
    expect(filterRuns(sampleRuns, { search: 'rtx', status: 'completed' })).toHaveLength(1);
    expect(filterRuns(sampleRuns, { status: 'failed' })).toHaveLength(0);

    const curves = summarizeMetricSeries([
      { id: '1', runId: 'run-1', key: 'loss', step: 2, value: 0.32, recordedAt: '' },
      { id: '2', runId: 'run-1', key: 'loss', step: 1, value: 0.55, recordedAt: '' },
    ]);
    expect(curves).toHaveLength(1);
    expect(curves[0].points.map((p) => p.step)).toEqual([1, 2]);
    expect(curves[0].min).toBe(0.32);
    expect(curves[0].max).toBe(0.55);
    expect(curves[0].latest).toBe(0.32);
  });

  it('builds valid multi-language SDK ingestion snippets across all 6 languages including Colab / Kaggle', () => {
    expect(SDK_SNIPPET_LANGUAGES.map((l) => l.id)).toEqual([
      'python',
      'colab',
      'typescript',
      'go',
      'rust',
      'curl',
    ]);
    const params = {
      apiBaseUrl: 'https://api.flux.local/',
      token: 'flx_exp_secret',
      experimentId: 'exp-1',
    };
    const py = buildPythonIngestionSnippet(params);
    const colab = buildSdkIngestionSnippet('colab', params);
    const curl = buildCurlIngestionSnippet(params);
    expect(py).toContain('https://api.flux.local/api/v1/experiments/ingest');
    expect(py).toContain('/artifacts/upload');
    expect(colab).toContain('google.colab');
    expect(colab).toContain('kaggle_secrets');
    expect(curl).toContain('x-experiment-token: $TOKEN');

    for (const lang of SDK_SNIPPET_LANGUAGES) {
      const snippet = buildSdkIngestionSnippet(lang.id, params);
      expect(snippet).toContain('/api/v1/experiments/ingest');
      expect(snippet).toContain('flx_exp_secret');
    }
  });

  it('exports experiment runs to RFC 4180 CSV with sorted param.* and metric.* columns', () => {
    const runsWithQuotes: ExperimentRunItem[] = [
      ...sampleRuns,
      {
        ...sampleRuns[0],
        id: 'run-2',
        name: 'lora, "rank=8"',
        hyperparameters: { lr: 2e-4, rank: 8 },
        summaryMetrics: { f1: 0.91 },
      },
    ];

    const csv = exportRunsToCsv(runsWithQuotes);
    const [header, row1, row2] = csv.trim().split('\n');
    expect(header).toContain('param.lr,param.rank,metric.f1,metric.loss');
    expect(row1).toContain('phobert-baseline,EXP-01,NLP,completed,RTX 4090,main,abc1234');
    expect(row2).toContain('"lora, ""rank=8"""');
    expect(row2).toContain('0.0002,8,0.91,');
  });

  it('serializes capsule manifest and generates reproducibility README markdown', () => {
    const capsule = {
      id: 'cap-1',
      spaceId: 'space-1',
      runId: 'run-1',
      name: 'NLP PhoBERT Repro v1',
      gitCommit: 'abc1234',
      dockerDigest: null,
      baseImage: 'pytorch/pytorch:2.4.0-cuda12.1',
      pythonVersion: '3.11',
      cudaVersion: '12.1',
      manifest: {
        schemaVersion: '1.0',
        completeness: { score: 80, missing: ['artifacts'] },
      },
      createdAt: '2026-12-06T00:00:00Z',
    };

    expect(slugifyCapsuleFilename(capsule.name)).toBe('nlp-phobert-repro-v1');
    expect(serializeCapsuleManifest(capsule)).toContain('"schemaVersion": "1.0"');
    const md = buildCapsuleMarkdown(capsule, 'phobert-baseline');
    expect(md).toContain('# Reproducibility Capsule: NLP PhoBERT Repro v1');
    expect(md).toContain('git checkout abc1234');
    expect(md).toContain('docker pull pytorch/pytorch:2.4.0-cuda12.1');
  });

  it('evaluates delta direction accurately and extracts multi-run curve overlays', () => {
    expect(resolveCompareDirection('val_loss')).toBe('minimize');
    expect(resolveCompareDirection('p95_latency_ms')).toBe('minimize');
    expect(resolveCompareDirection('f1')).toBe('maximize');
    expect(resolveCompareDirection('f1', { f1: 'minimize' })).toBe('minimize');
    expect(resolveCompareDirection('custom_score', { custom_score: 'minimize' })).toBe('minimize');

    const filtered = filterCompareView(
      {
        baselineRunId: 'r1',
        metricKeys: ['f1', 'loss'],
        metricDirections: { f1: 'minimize', loss: 'minimize' },
        bestRunIds: { f1: 'r1', loss: 'r2' },
        paramDiffs: [{ key: 'lr', values: { r1: 1e-4, r2: 2e-4 }, differs: true }],
        rows: [
          {
            runId: 'r1',
            name: 'baseline',
            isBaseline: true,
            isSota: false,
            isParetoOptimal: true,
            metrics: { f1: 0.82, loss: 0.45 },
            deltas: { f1: null, loss: null },
          },
          {
            runId: 'r2',
            name: 'trial',
            isBaseline: false,
            isSota: true,
            isParetoOptimal: true,
            metrics: { f1: 0.91, loss: 0.28 },
            deltas: { f1: 0.09, loss: -0.17 },
          },
        ],
      },
      { query: '', diffsOnly: true },
    );
    expect(filtered.directions.f1).toBe('minimize');
    expect(filtered.bestByMetric.f1).toBe(0.82);
    expect(filtered.bestByMetric.loss).toBe(0.28);

    // Increase on minimize metric (e.g. +0.12 loss) is a regression (false), decrease (-0.12) is an improvement (true)
    expect(isDeltaImprovement(0.12, 'minimize')).toBe(false);
    expect(isDeltaImprovement(-0.12, 'minimize')).toBe(true);
    expect(isDeltaImprovement(0.05, 'maximize')).toBe(true);
    expect(isDeltaImprovement(0, 'maximize')).toBe(null);

    const charts = extractOverlaySeries(
      {
        runIds: ['r1', 'r2'],
        metricKeys: ['loss'],
        steps: [
          { step: 1, values: { r1: { loss: 0.9 }, r2: { loss: 0.8 } } },
          { step: 2, values: { r1: { loss: 0.5 }, r2: { loss: 0.3 } } },
        ],
        summaries: {},
      },
      { r1: 'baseline', r2: 'proposed' },
    );
    expect(charts).toHaveLength(1);
    expect(charts[0].series).toHaveLength(2);
    expect(charts[0].series[1].runName).toBe('proposed');
    expect(charts[0].series[1].lastValue).toBe(0.3);
  });

  it('produces deterministic server-paginated query keys and filters runs by tag & stalled state', () => {
    const keyA = experimentKeys.runs('space-1', {
      limit: 50,
      offset: 0,
      sortBy: 'durationMs',
      sortDir: 'asc',
      tag: 'camera-ready',
    });
    const keyB = experimentKeys.runs('space-1', {
      tag: 'camera-ready',
      sortDir: 'asc',
      sortBy: 'durationMs',
      offset: 0,
      limit: 50,
    });
    expect(keyA).toEqual(keyB);

    const taggedAndStalledRuns: ExperimentRunItem[] = [
      {
        ...sampleRuns[0],
        id: 'r-tagged',
        tags: ['camera-ready', 'seed:42'],
        isStalled: false,
      },
      {
        ...sampleRuns[0],
        id: 'r-stalled',
        status: 'running',
        tags: ['debug'],
        isStalled: true,
      },
    ];

    expect(filterRuns(taggedAndStalledRuns, { tag: 'camera-ready' }).map((r) => r.id)).toEqual([
      'r-tagged',
    ]);
    expect(filterRuns(taggedAndStalledRuns, { onlyStalled: true }).map((r) => r.id)).toEqual([
      'r-stalled',
    ]);
  });

  it('tracks manual-edit provenance in systemMetadata and isolates compareRunIds from selectedRunIds', () => {
    const meta1 = buildUpdatedManualEditMetadata(
      { gpuCount: 2 },
      'metrics',
      { f1: 0.84, loss: 0.32 },
      { f1: 0.86, loss: 0.32, mmlu: 0.71 },
      '2026-12-07T12:00:00.000Z',
    );
    const prov1 = extractManualEditProvenance(meta1);
    expect(prov1.editedMetricKeys).toEqual({
      f1: '2026-12-07T12:00:00.000Z',
      mmlu: '2026-12-07T12:00:00.000Z',
    });
    expect(prov1.editedParamKeys).toEqual({});

    useExperimentsUIStore.getState().resetScopeSelection();
    useExperimentsUIStore.getState().selectAllRuns(['run-1', 'run-2']);
    useExperimentsUIStore.getState().setCompareRunIds(['run-1', 'run-2', 'run-3']);
    useExperimentsUIStore.getState().removeCompareRun('run-2');
    expect(useExperimentsUIStore.getState().compareRunIds).toEqual(['run-1', 'run-3']);
    expect(Array.from(useExperimentsUIStore.getState().selectedRunIds)).toEqual([
      'run-1',
      'run-2',
    ]);
    useExperimentsUIStore.getState().clearCompareRuns();
    expect(useExperimentsUIStore.getState().compareRunIds).toEqual([]);
    expect(useExperimentsUIStore.getState().selectedRunIds.size).toBe(2);
    useExperimentsUIStore.getState().resetScopeSelection();
  });

  it('keeps active run and inspector visibility coherent across navigation', () => {
    const store = useExperimentsUIStore.getState();
    store.reset();

    store.setActiveRunId('run-1');
    expect(useExperimentsUIStore.getState()).toMatchObject({
      activeRunId: 'run-1',
      isInspectorOpen: true,
    });

    store.setActiveRunId(null);
    expect(useExperimentsUIStore.getState()).toMatchObject({
      activeRunId: null,
      isInspectorOpen: false,
    });

    store.setActiveRunId('run-1');
    store.setActiveView('compare-runs');
    expect(useExperimentsUIStore.getState()).toMatchObject({
      activeRunId: null,
      isInspectorOpen: false,
    });

    store.setActiveView('all-runs');
    store.setActiveRunId('run-1');
    store.setSelectedGroupId('group-2');
    expect(useExperimentsUIStore.getState()).toMatchObject({
      activeRunId: null,
      isInspectorOpen: false,
    });

    store.reset();
  });

  it('builds canonical experiments URLs with scoped query params, URI encoding, and compare run cap', () => {
    expect(buildExperimentsHref()).toBe('/experiments');
    expect(buildExperimentsHref({ view: 'all-runs', groupId: 'grp/1', runId: 'run 1' })).toBe(
      '/experiments?groupId=grp%2F1&runId=run+1',
    );
    expect(buildExperimentsHref({ spaceId: 'proj/a b', view: 'starred', groupId: 'g1', runId: 'r1' })).toBe(
      '/spaces/proj%2Fa%20b/experiments?view=starred&runId=r1',
    );
    expect(buildExperimentsHref({ view: 'sweeps', groupId: 'g1', runId: 'r1', compareRunIds: ['r1'] })).toBe(
      '/experiments?view=sweeps',
    );

    const manyIds = Array.from({ length: MAX_COMPARE_URL_RUNS + 5 }, (_, i) => `r${i}`);
    const normalized = normalizeCompareUrlRunIds([' r1 ', '', 'r1', ...manyIds]);
    expect(normalized).toHaveLength(MAX_COMPARE_URL_RUNS);
    expect(normalized[0]).toBe('r1');
    expect(normalized.filter((id) => id === 'r1')).toHaveLength(1);

    expect(
      buildExperimentsHref({
        spaceId: 'p1',
        view: 'compare-runs',
        runId: 'ignored',
        compareRunIds: [' r1 ', 'r2', 'r1'],
      }),
    ).toBe('/spaces/p1/experiments?view=compare-runs&runs=r1%2Cr2');
  });

  it('defuses CSV formula injection, validates metrics JSON strictly, and handles dynamic sort & large metric series', () => {
    const csv = exportRunsToCsv([
      {
        ...sampleRuns[0],
        name: '=HYPERLINK("http://evil")',
        device: '+calc',
        gitBranch: '-cmd',
        gitCommit: '@SUM(A1)',
        notes: null,
        hyperparameters: { note: '\tleading-tab' },
        summaryMetrics: { acc: 0.9 },
      },
    ]);
    expect(csv).toContain("'=HYPERLINK(");
    expect(csv).toContain(",'+calc,");
    expect(csv).toContain(",'-cmd,");
    expect(csv).toContain(",'@SUM(A1),");
    expect(csv).toContain(",'\tleading-tab,");

    expect(parseMetricsJsonInput('{"a": 1, "b": "2.5"}')).toEqual({
      value: { a: 1, b: 2.5 },
      error: null,
    });
    for (const bad of ['{"a": null}', '{"a": ""}', '{"a": true}', '{"a": false}', '{"a": []}']) {
      const res = parseMetricsJsonInput(bad);
      expect(res.value).toBeNull();
      expect(res.error).toContain('finite number');
    }

    const sortableRuns: ExperimentRunItem[] = [
      { ...sampleRuns[0], id: 'r-none', summaryMetrics: {}, hyperparameters: {} },
      { ...sampleRuns[0], id: 'r-high', summaryMetrics: { loss: 0.9 }, hyperparameters: { lr: 0.1 } },
      { ...sampleRuns[0], id: 'r-low', summaryMetrics: { loss: 0.1 }, hyperparameters: { lr: 0.001 } },
    ];
    expect(
      sortRuns(sortableRuns, { orderBy: 'metric:loss', orderDirection: 'asc' }).map((r) => r.id),
    ).toEqual(['r-low', 'r-high', 'r-none']);
    expect(
      sortRuns(sortableRuns, { orderBy: 'param:lr', orderDirection: 'desc' }).map((r) => r.id),
    ).toEqual(['r-high', 'r-low', 'r-none']);

    const largeSeries = Array.from({ length: 150_000 }, (_, i) => ({
      id: `m-${i}`,
      runId: 'run-1',
      key: 'loss',
      step: i,
      value: i === 0 ? -2.5 : i * 0.001,
      recordedAt: '2026-12-09T00:00:00Z',
    }));
    const summaries = summarizeMetricSeries(largeSeries);
    expect(summaries).toHaveLength(1);
    expect(summaries[0].min).toBe(-2.5);
    expect(summaries[0].max).toBeCloseTo(149.999, 4);

    const serialized = serializeVisualConditionRules([
      { scope: 'param', key: 'note', op: '=', value: 'A and "B"' },
      { scope: 'metric', key: 'loss', op: '<', value: '0.5' },
    ]);
    const parsedBack = parseVisualConditionRules(serialized);
    expect(parsedBack).toHaveLength(2);
    expect(parsedBack[0]).toMatchObject({ scope: 'param', key: 'note', op: '=', value: 'A and "B"' });
    expect(parsedBack[1]).toMatchObject({ scope: 'metric', key: 'loss', op: '<', value: '0.5' });

    // Flyweight canonical key serializer produces order-independent JSON keys without reduce objects
    const k1 = serializeCanonicalKeyObject({
      sortBy: 'createdAt',
      limit: 100,
      search: undefined,
      offset: 0,
    });
    const k2 = serializeCanonicalKeyObject({
      offset: 0,
      limit: 100,
      sortBy: 'createdAt',
    });
    expect(k1).toBe(k2);
    expect(k1).toBe('{"limit":100,"offset":0,"sortBy":"createdAt"}');
    expect(serializeRunParamsKey(undefined)).toBe('default');
    expect(serializeRunParamsKey({ limit: 50, sortBy: 'name' })).toBe(
      '{"limit":50,"sortBy":"name"}',
    );
    expect(experimentKeys.runs('s1', { limit: 50, sortBy: 'name' })[3]).toBe(
      '{"limit":50,"sortBy":"name"}',
    );
  });
});
