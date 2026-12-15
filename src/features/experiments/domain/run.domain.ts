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

const CSV_FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;
const CSV_QUOTE_NEEDED_RE = /[",\r\n]/;

function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') {
    if (value >= 0 && Number.isFinite(value)) return String(value);
    const numStr = String(value);
    return numStr.charCodeAt(0) === 45 ? `'${numStr}` : numStr;
  }

  const raw =
    typeof value === 'string'
      ? value
      : typeof value === 'bigint'
        ? String(value)
        : (JSON.stringify(value) ?? '');
  if (!raw) return '';

  const safe = CSV_FORMULA_PREFIX_RE.test(raw) ? `'${raw}` : raw;
  return CSV_QUOTE_NEEDED_RE.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

const CSV_FIXED_COLUMNS = 12;

export function exportRunsToCsv(runs: readonly ExperimentRunItem[]): string {
  const paramKeys = collectParamKeys(runs);
  const metricKeys = collectMetricKeys(runs);
  const totalCols = CSV_FIXED_COLUMNS + paramKeys.length + metricKeys.length;
  const rowBuffer = new Array<string>(totalCols);

  rowBuffer[0] = 'id';
  rowBuffer[1] = 'name';
  rowBuffer[2] = 'experiment_code';
  rowBuffer[3] = 'experiment_name';
  rowBuffer[4] = 'status';
  rowBuffer[5] = 'device';
  rowBuffer[6] = 'git_branch';
  rowBuffer[7] = 'git_commit';
  rowBuffer[8] = 'duration_ms';
  rowBuffer[9] = 'is_baseline';
  rowBuffer[10] = 'is_sota';
  rowBuffer[11] = 'started_at';
  for (let i = 0; i < paramKeys.length; i++) {
    rowBuffer[CSV_FIXED_COLUMNS + i] = escapeCsvCell(`param.${paramKeys[i]}`);
  }
  const metricOffset = CSV_FIXED_COLUMNS + paramKeys.length;
  for (let i = 0; i < metricKeys.length; i++) {
    rowBuffer[metricOffset + i] = escapeCsvCell(`metric.${metricKeys[i]}`);
  }

  const lines = new Array<string>(runs.length + 1);
  lines[0] = rowBuffer.join(',');

  for (let r = 0; r < runs.length; r++) {
    const run = runs[r];
    rowBuffer[0] = escapeCsvCell(run.id);
    rowBuffer[1] = escapeCsvCell(run.name);
    rowBuffer[2] = escapeCsvCell(run.experiment?.code ?? '');
    rowBuffer[3] = escapeCsvCell(run.experiment?.name ?? '');
    rowBuffer[4] = escapeCsvCell(run.status);
    rowBuffer[5] = escapeCsvCell(run.device ?? '');
    rowBuffer[6] = escapeCsvCell(run.gitBranch ?? '');
    rowBuffer[7] = escapeCsvCell(run.gitCommit ?? '');
    rowBuffer[8] = escapeCsvCell(run.durationMs ?? '');
    rowBuffer[9] = escapeCsvCell(run.isBaseline);
    rowBuffer[10] = escapeCsvCell(run.isSota);
    rowBuffer[11] = escapeCsvCell(run.startedAt || run.createdAt);
    for (let i = 0; i < paramKeys.length; i++) {
      rowBuffer[CSV_FIXED_COLUMNS + i] = escapeCsvCell(
        run.hyperparameters?.[paramKeys[i]] ?? '',
      );
    }
    for (let i = 0; i < metricKeys.length; i++) {
      rowBuffer[metricOffset + i] = escapeCsvCell(
        run.summaryMetrics?.[metricKeys[i]] ?? '',
      );
    }
    lines[r + 1] = rowBuffer.join(',');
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

function matchesRunNameOrGroup(run: ExperimentRunItem, q: string): boolean {
  return (
    run.name.toLowerCase().includes(q) ||
    (run.experiment?.code.toLowerCase().includes(q) ?? false) ||
    (run.experiment?.name.toLowerCase().includes(q) ?? false)
  );
}

function matchesRunBranchOrDevice(run: ExperimentRunItem, q: string): boolean {
  return (
    (run.gitBranch?.toLowerCase().includes(q) ?? false) ||
    (run.gitCommit?.toLowerCase().includes(q) ?? false) ||
    (run.device?.toLowerCase().includes(q) ?? false)
  );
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

    if (mode === 'name_group') return matchesRunNameOrGroup(run, q);
    if (mode === 'branch_device') return matchesRunBranchOrDevice(run, q);
    return (
      matchesRunNameOrGroup(run, q) ||
      matchesRunBranchOrDevice(run, q) ||
      (run.notes?.toLowerCase().includes(q) ?? false)
    );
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

/**
 * Schwartzian Transform (Decorate-Sort-Undecorate) + loop-invariant hoisting:
 * Pre-parses `Date.parse(...)` tie-breaker timestamps in O(N) into a typed Float64Array
 * instead of allocating 2*N*log(N) `Date` objects inside Array.prototype.sort().
 */
export function sortRuns(
  runs: readonly ExperimentRunItem[],
  options: RunSortOptions,
): ExperimentRunItem[] {
  const len = runs.length;
  if (len <= 1) return [...runs];

  const dir = options.orderDirection === 'asc' ? 1 : -1;
  const isMetricSort = options.orderBy.startsWith('metric:');
  const isParamSort = !isMetricSort && options.orderBy.startsWith('param:');
  const dynamicKey = isMetricSort
    ? options.orderBy.slice('metric:'.length)
    : isParamSort
      ? options.orderBy.slice('param:'.length)
      : '';
  const field = options.orderBy;

  const needTieTimestamps =
    isMetricSort ||
    isParamSort ||
    (field !== 'name' && field !== 'status' && field !== 'durationMs');

  const tieTimes = needTieTimestamps ? new Float64Array(len) : null;
  const indexed = new Array<{ run: ExperimentRunItem; idx: number }>(len);
  for (let i = 0; i < len; i++) {
    const run = runs[i];
    indexed[i] = { run, idx: i };
    if (tieTimes) {
      tieTimes[i] = Date.parse(run.startedAt || run.createdAt);
    }
  }

  indexed.sort((ea, eb) => {
    const a = ea.run;
    const b = eb.run;

    if (isMetricSort) {
      const cmp = compareDynamicField(a.summaryMetrics?.[dynamicKey], b.summaryMetrics?.[dynamicKey], dir);
      if (cmp !== null) return cmp;
    } else if (isParamSort) {
      const cmp = compareDynamicField(a.hyperparameters?.[dynamicKey], b.hyperparameters?.[dynamicKey], dir);
      if (cmp !== null) return cmp;
    }

    switch (field) {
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
      default:
        return (tieTimes![ea.idx] - tieTimes![eb.idx]) * dir;
    }
  });

  const sorted = new Array<ExperimentRunItem>(len);
  for (let i = 0; i < len; i++) {
    sorted[i] = indexed[i].run;
  }
  return sorted;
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
