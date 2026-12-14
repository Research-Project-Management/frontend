import type {
  AcmDomainPreset,
  ExperimentRunItem,
  MetricPointItem,
  MetricSeriesSummary,
  RunFilterCriteria,
  RunSortOptions,
} from '../types/run.types';

export const ACM_DOMAIN_PRESETS: readonly AcmDomainPreset[] = [
  {
    id: 'ai-ml',
    label: 'Artificial Intelligence & Machine Learning',
    acmCategory: 'Computing methodologies',
    sampleParams: { backbone: 'phobert-base', lr: 0.00002, batch_size: 16, seed: 42 },
    sampleMetrics: { f1: 0.875, accuracy: 0.892, loss: 0.284 },
  },
  {
    id: 'systems',
    label: 'Computer Systems',
    acmCategory: 'Computer systems organization',
    sampleParams: { nodes: 4, concurrency: 128, cache_mb: 512 },
    sampleMetrics: { p95_latency_ms: 14.2, throughput_rps: 8450, error_rate: 0.001 },
  },
  {
    id: 'networks',
    label: 'Computer Networks',
    acmCategory: 'Networks',
    sampleParams: { topology: 'mesh', bandwidth_mbps: 1000, packet_bytes: 1460 },
    sampleMetrics: { avg_rtt_ms: 8.4, goodput_mbps: 912.5, packet_loss_pct: 0.02 },
  },
  {
    id: 'databases',
    label: 'Databases & Information Retrieval',
    acmCategory: 'Information systems',
    sampleParams: { index_type: 'HNSW', ef_search: 64, top_k: 10 },
    sampleMetrics: { recall_at_10: 0.964, qps: 1820, query_time_ms: 3.1 },
  },
  {
    id: 'security',
    label: 'Security & Privacy',
    acmCategory: 'Security and privacy',
    sampleParams: { attack_type: 'PGD', epsilon: 0.031, threshold: 0.5 },
    sampleMetrics: { detection_rate: 0.958, false_positive_rate: 0.014, auc_roc: 0.982 },
  },
  {
    id: 'software-eng',
    label: 'Software Engineering',
    acmCategory: 'Software and its engineering',
    sampleParams: { engine: 'libfuzzer', opt_level: '-O2', timeout_sec: 600 },
    sampleMetrics: { line_coverage_pct: 84.6, branch_coverage_pct: 76.2, bugs_found: 5 },
  },
] as const;

export function collectMetricKeys(runs: readonly ExperimentRunItem[]): string[] {
  const counts = new Map<string, number>();
  for (const run of runs) {
    if (!run.summaryMetrics) continue;
    for (const [key, value] of Object.entries(run.summaryMetrics)) {
      if (value !== null && value !== undefined) {
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([key]) => key);
}

export function collectParamKeys(runs: readonly ExperimentRunItem[]): string[] {
  const keys = new Set<string>();
  for (const run of runs) {
    if (!run.hyperparameters) continue;
    for (const key of Object.keys(run.hyperparameters)) {
      keys.add(key);
    }
  }
  return Array.from(keys).sort();
}

function formatCsvRaw(value: unknown): string {
  if (typeof value === 'string') return value;
  if (
    typeof value === 'number' ||
    typeof value === 'boolean' ||
    typeof value === 'bigint'
  ) {
    return String(value);
  }
  return JSON.stringify(value) ?? '';
}

function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const raw = formatCsvRaw(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replaceAll('"', '""')}"`;
  }
  return safe;
}

export function exportRunsToCsv(runs: readonly ExperimentRunItem[]): string {
  const paramKeys = collectParamKeys(runs);
  const metricKeys = collectMetricKeys(runs);

  const headers = [
    'id',
    'name',
    'experiment_code',
    'experiment_name',
    'status',
    'device',
    'git_branch',
    'git_commit',
    'duration_ms',
    'is_baseline',
    'is_sota',
    'started_at',
    ...paramKeys.map((k) => `param.${k}`),
    ...metricKeys.map((k) => `metric.${k}`),
  ];

  const lines: string[] = [headers.map(escapeCsvCell).join(',')];

  for (const run of runs) {
    const row: unknown[] = [
      run.id,
      run.name,
      run.experiment?.code ?? '',
      run.experiment?.name ?? '',
      run.status,
      run.device ?? '',
      run.gitBranch ?? '',
      run.gitCommit ?? '',
      run.durationMs ?? '',
      run.isBaseline,
      run.isSota,
      run.startedAt || run.createdAt,
      ...paramKeys.map((k) => run.hyperparameters?.[k] ?? ''),
      ...metricKeys.map((k) => run.summaryMetrics?.[k] ?? ''),
    ];
    lines.push(row.map(escapeCsvCell).join(','));
  }

  return `${lines.join('\n')}\n`;
}

export function collectDevices(runs: readonly ExperimentRunItem[]): string[] {
  const devices = new Set<string>();
  for (const run of runs) {
    const dev = run.device?.trim();
    if (dev) devices.add(dev);
  }
  return Array.from(devices).sort((a, b) => a.localeCompare(b));
}

export function filterRuns(
  runs: readonly ExperimentRunItem[],
  criteria: RunFilterCriteria,
): ExperimentRunItem[] {
  const q = criteria.search?.trim().toLowerCase() ?? '';
  const mode = criteria.searchMode ?? 'all';

  return runs.filter((run) => {
    if (criteria.experimentId && run.experimentId !== criteria.experimentId) return false;
    if (criteria.status && run.status !== criteria.status) return false;
    if (criteria.device && run.device !== criteria.device) return false;
    if (criteria.tag && !(run.tags ?? []).includes(criteria.tag)) return false;
    if (criteria.onlyStarred && !run.isStarred) return false;
    if (criteria.onlyBaselinesOrSota && !run.isBaseline && !run.isSota) return false;
    if (criteria.onlyStalled && !run.isStalled) return false;

    if (!q) return true;

    const matchNameGroup =
      run.name.toLowerCase().includes(q) ||
      (run.experiment?.code.toLowerCase().includes(q) ?? false) ||
      (run.experiment?.name.toLowerCase().includes(q) ?? false);

    const matchBranchDevice =
      (run.gitBranch?.toLowerCase().includes(q) ?? false) ||
      (run.gitCommit?.toLowerCase().includes(q) ?? false) ||
      (run.device?.toLowerCase().includes(q) ?? false);

    if (mode === 'name_group') return matchNameGroup;
    if (mode === 'branch_device') return matchBranchDevice;
    return matchNameGroup || matchBranchDevice || (run.notes?.toLowerCase().includes(q) ?? false);
  });
}

function compareDynamicField(
  va: unknown,
  vb: unknown,
  dir: number,
): number | null {
  const aMissing =
    va === null ||
    va === undefined ||
    (typeof va === 'number' && !Number.isFinite(va));
  const bMissing =
    vb === null ||
    vb === undefined ||
    (typeof vb === 'number' && !Number.isFinite(vb));
  if (aMissing && bMissing) return null;
  if (aMissing) return 1;
  if (bMissing) return -1;
  if (typeof va === 'number' && typeof vb === 'number') {
    if (va !== vb) return (va - vb) * dir;
    return null;
  }
  const sA = typeof va === 'string' || typeof va === 'boolean' || typeof va === 'number' ? String(va) : '';
  const sB = typeof vb === 'string' || typeof vb === 'boolean' || typeof vb === 'number' ? String(vb) : '';
  const cmp = sA.localeCompare(sB) * dir;
  return cmp !== 0 ? cmp : null;
}

export function sortRuns(
  runs: readonly ExperimentRunItem[],
  options: RunSortOptions,
): ExperimentRunItem[] {
  const dir = options.orderDirection === 'asc' ? 1 : -1;
  return [...runs].sort((a, b) => {
    if (options.orderBy.startsWith('metric:')) {
      const key = options.orderBy.slice('metric:'.length);
      const cmp = compareDynamicField(a.summaryMetrics?.[key], b.summaryMetrics?.[key], dir);
      if (cmp !== null) return cmp;
    } else if (options.orderBy.startsWith('param:')) {
      const key = options.orderBy.slice('param:'.length);
      const cmp = compareDynamicField(a.hyperparameters?.[key], b.hyperparameters?.[key], dir);
      if (cmp !== null) return cmp;
    }

    switch (options.orderBy) {
      case 'name':
        return a.name.localeCompare(b.name) * dir;
      case 'status':
        return a.status.localeCompare(b.status) * dir;
      case 'durationMs': {
        const da = a.durationMs ?? -1;
        const db = b.durationMs ?? -1;
        return (da - db) * dir;
      }
      case 'startedAt':
      default: {
        const ta = new Date(a.startedAt || a.createdAt).getTime();
        const tb = new Date(b.startedAt || b.createdAt).getTime();
        return (ta - tb) * dir;
      }
    }
  });
}

export function summarizeMetricSeries(
  points: readonly MetricPointItem[],
): MetricSeriesSummary[] {
  const byKey = new Map<string, MetricPointItem[]>();
  for (const pt of points) {
    const list = byKey.get(pt.key);
    if (list) list.push(pt);
    else byKey.set(pt.key, [pt]);
  }

  const summaries: MetricSeriesSummary[] = [];
  for (const [key, list] of byKey.entries()) {
    const ordered = [...list].sort((a, b) => a.step - b.step);
    let minVal = ordered.length > 0 ? ordered[0].value : 0;
    let maxVal = ordered.length > 0 ? ordered[0].value : 0;
    for (let i = 1; i < ordered.length; i++) {
      const v = ordered[i].value;
      if (v < minVal) minVal = v;
      if (v > maxVal) maxVal = v;
    }
    summaries.push({
      key,
      count: ordered.length,
      latest: ordered[ordered.length - 1]?.value ?? 0,
      min: minVal,
      max: maxVal,
      points: ordered.map((item) => ({ step: item.step, value: item.value })),
    });
  }
  return summaries.sort((a, b) => a.key.localeCompare(b.key));
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseMetricsJsonInput(raw: string): {
  value: Record<string, number> | null;
  error: string | null;
} {
  const trimmed = raw.trim();
  if (!trimmed) return { value: {}, error: null };
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (!isPlainRecord(parsed)) {
      return { value: null, error: 'Metrics must be a JSON object of numeric values.' };
    }
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      const num =
        typeof v === 'number'
          ? v
          : typeof v === 'string' && v.trim() !== ''
            ? Number(v)
            : Number.NaN;
      if (!Number.isFinite(num)) {
        return { value: null, error: `Metric "${k}" must be a finite number.` };
      }
      out[k] = num;
    }
    return { value: out, error: null };
  } catch (_err) {
    return { value: null, error: 'Invalid JSON syntax for summary metrics.' };
  }
}

export function parseParamsJsonInput(raw: string): {
  value: Record<string, string | number | boolean | null> | null;
  error: string | null;
} {
  const trimmed = raw.trim();
  if (!trimmed) return { value: {}, error: null };
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (!isPlainRecord(parsed)) {
      return { value: null, error: 'Hyperparameters must be a JSON key-value object.' };
    }
    const out: Record<string, string | number | boolean | null> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (v === null || typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
        out[k] = v;
      } else {
        out[k] = JSON.stringify(v);
      }
    }
    return { value: out, error: null };
  } catch (_err) {
    return { value: null, error: 'Invalid JSON syntax for hyperparameters.' };
  }
}
