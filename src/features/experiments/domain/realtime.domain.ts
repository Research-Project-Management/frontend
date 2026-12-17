import type {
  ExperimentRunItem,
  InfiniteRunListData,
  MetricPointItem,
  RunListCacheData,
  RunListResponse,
  RunLogItem,
} from '../types/run.types';

export interface IncomingRealtimeMetricPoint {
  readonly key: string;
  readonly step: number;
  readonly value: number;
  readonly recordedAt?: string;
}

export interface IncomingRealtimeLogEntry {
  readonly seq: number;
  readonly level: string;
  readonly message: string;
  readonly createdAt?: string;
}

export interface RealtimeMetricsMatrixCache {
  runIds: string[];
  metricKeys: string[];
  steps: Array<{
    step: number;
    values: Record<string, Record<string, number>>;
  }>;
  summaries: Record<
    string,
    Record<
      string,
      {
        min: number;
        max: number;
        lastValue: number;
        lastStep: number;
        count: number;
      }
    >
  >;
}

const DEFAULT_MAX_LOG_ENTRIES = 1000;
const DEFAULT_MAX_SERIES_POINTS = 1500;

function isInfiniteRunListData(
  value: RunListCacheData,
): value is InfiniteRunListData {
  return 'pages' in value && Array.isArray(value.pages);
}

function patchSingleRunListPage(
  current: RunListResponse,
  runId: string,
  updater: (existing: ExperimentRunItem) => ExperimentRunItem,
): RunListResponse {
  if (!Array.isArray(current.items)) {
    return current;
  }
  let changed = false;
  const nextItems = current.items.map((item) => {
    if (item.id !== runId) return item;
    changed = true;
    return updater(item);
  });
  return changed ? { ...current, items: nextItems } : current;
}

function removeRunFromSinglePage(
  current: RunListResponse,
  runId: string,
): RunListResponse {
  if (!Array.isArray(current.items)) {
    return current;
  }
  const filtered = current.items.filter((item) => item.id !== runId);
  if (filtered.length === current.items.length) {
    return current;
  }
  return {
    ...current,
    items: filtered,
    total: Math.max(0, current.total - (current.items.length - filtered.length)),
  };
}

export function patchRunInListResponse(
  current: RunListResponse | undefined,
  runId: string,
  updater: (existing: ExperimentRunItem) => ExperimentRunItem,
): RunListResponse | undefined;
export function patchRunInListResponse<TCache extends InfiniteRunListData>(
  current: TCache | undefined,
  runId: string,
  updater: (existing: ExperimentRunItem) => ExperimentRunItem,
): TCache | undefined;
export function patchRunInListResponse(
  current: RunListCacheData | undefined,
  runId: string,
  updater: (existing: ExperimentRunItem) => ExperimentRunItem,
): RunListCacheData | undefined;
export function patchRunInListResponse(
  current: RunListCacheData | undefined,
  runId: string,
  updater: (existing: ExperimentRunItem) => ExperimentRunItem,
): RunListCacheData | undefined {
  if (!current) {
    return current;
  }
  if (isInfiniteRunListData(current)) {
    let changed = false;
    const nextPages = current.pages.map((page) => {
      const nextPage = patchSingleRunListPage(page, runId, updater);
      if (nextPage !== page) changed = true;
      return nextPage;
    });
    return changed ? { ...current, pages: nextPages } : current;
  }
  return patchSingleRunListPage(current, runId, updater);
}

export function removeRunFromListResponse(
  current: RunListResponse | undefined,
  runId: string,
): RunListResponse | undefined;
export function removeRunFromListResponse<TCache extends InfiniteRunListData>(
  current: TCache | undefined,
  runId: string,
): TCache | undefined;
export function removeRunFromListResponse(
  current: RunListCacheData | undefined,
  runId: string,
): RunListCacheData | undefined;
export function removeRunFromListResponse(
  current: RunListCacheData | undefined,
  runId: string,
): RunListCacheData | undefined {
  if (!current) {
    return current;
  }
  if (isInfiniteRunListData(current)) {
    let totalRemoved = 0;
    const filteredPages = current.pages.map((page) => {
      if (!Array.isArray(page.items)) return page;
      const filtered = page.items.filter((item) => item.id !== runId);
      totalRemoved += page.items.length - filtered.length;
      return filtered.length === page.items.length
        ? page
        : { ...page, items: filtered };
    });
    if (totalRemoved === 0) {
      return current;
    }
    return {
      ...current,
      pages: filteredPages.map((page) => ({
        ...page,
        total: Math.max(0, page.total - totalRemoved),
      })),
    };
  }
  return removeRunFromSinglePage(current, runId);
}

export function mergeStreamMetricPoints(
  current: readonly MetricPointItem[] | undefined,
  runId: string,
  incoming: readonly IncomingRealtimeMetricPoint[],
  maxPointsPerKey = DEFAULT_MAX_SERIES_POINTS,
): MetricPointItem[] {
  const base = current ? [...current] : [];
  if (incoming.length === 0) return base;

  const byKeyAndStep = new Map<string, MetricPointItem>();
  for (const pt of base) {
    byKeyAndStep.set(`${pt.key}\u0000${pt.step}`, pt);
  }

  const nowIso = new Date().toISOString();
  for (const pt of incoming) {
    if (
      !pt ||
      typeof pt.key !== 'string' ||
      typeof pt.step !== 'number' ||
      !Number.isFinite(pt.step) ||
      typeof pt.value !== 'number' ||
      !Number.isFinite(pt.value)
    ) {
      continue;
    }
    const composite = `${pt.key}\u0000${pt.step}`;
    const existing = byKeyAndStep.get(composite);
    byKeyAndStep.set(composite, {
      id: existing?.id ?? `rt:${runId}:${pt.key}:${pt.step}`,
      runId,
      key: pt.key,
      step: pt.step,
      value: pt.value,
      recordedAt: pt.recordedAt ?? existing?.recordedAt ?? nowIso,
    });
  }

  const grouped = new Map<string, MetricPointItem[]>();
  for (const pt of byKeyAndStep.values()) {
    const bucket = grouped.get(pt.key);
    if (bucket) bucket.push(pt);
    else grouped.set(pt.key, [pt]);
  }

  const merged: MetricPointItem[] = [];
  for (const series of grouped.values()) {
    series.sort((a, b) => a.step - b.step);
    const trimmed =
      maxPointsPerKey > 0 && series.length > maxPointsPerKey
        ? series.slice(series.length - maxPointsPerKey)
        : series;
    merged.push(...trimmed);
  }

  merged.sort((a, b) => a.step - b.step || a.key.localeCompare(b.key));
  return merged;
}

export function mergeStreamLogEntries(
  current: readonly RunLogItem[] | undefined,
  runId: string,
  incoming: readonly IncomingRealtimeLogEntry[],
  maxEntries = DEFAULT_MAX_LOG_ENTRIES,
): RunLogItem[] {
  const base = current ? [...current] : [];
  if (incoming.length === 0) return base;

  const bySeq = new Map<number, RunLogItem>();
  for (const row of base) {
    bySeq.set(row.seq, row);
  }

  const nowIso = new Date().toISOString();
  for (const entry of incoming) {
    if (
      !entry ||
      typeof entry.seq !== 'number' ||
      !Number.isFinite(entry.seq) ||
      typeof entry.message !== 'string'
    ) {
      continue;
    }
    const prev = bySeq.get(entry.seq);
    bySeq.set(entry.seq, {
      id: prev?.id ?? `rt-log:${runId}:${entry.seq}`,
      runId,
      seq: entry.seq,
      level: entry.level || 'info',
      message: entry.message,
      createdAt: entry.createdAt ?? prev?.createdAt ?? nowIso,
    });
  }

  const sorted = Array.from(bySeq.values()).sort((a, b) => a.seq - b.seq);
  return maxEntries > 0 && sorted.length > maxEntries
    ? sorted.slice(sorted.length - maxEntries)
    : sorted;
}

export function mergePointsIntoMetricsMatrix(
  current: RealtimeMetricsMatrixCache | undefined,
  runId: string,
  incoming: readonly IncomingRealtimeMetricPoint[],
): RealtimeMetricsMatrixCache | undefined {
  if (!current || !current.runIds.includes(runId) || incoming.length === 0) {
    return current;
  }

  const valid = incoming.filter(
    (p) =>
      p &&
      typeof p.key === 'string' &&
      typeof p.step === 'number' &&
      Number.isFinite(p.step) &&
      typeof p.value === 'number' &&
      Number.isFinite(p.value),
  );
  if (valid.length === 0) return current;

  const metricKeySet = new Set(current.metricKeys);
  const stepMap = new Map<number, Record<string, Record<string, number>>>();
  for (const row of current.steps) {
    const clonedValues: Record<string, Record<string, number>> = {};
    for (const [rId, cells] of Object.entries(row.values)) {
      clonedValues[rId] = { ...cells };
    }
    stepMap.set(row.step, clonedValues);
  }

  const nextSummaries: RealtimeMetricsMatrixCache['summaries'] = {
    ...current.summaries,
    [runId]: { ...(current.summaries[runId] ?? {}) },
  };
  const runSummary = nextSummaries[runId];

  for (const pt of valid) {
    metricKeySet.add(pt.key);
    let stepBucket = stepMap.get(pt.step);
    if (!stepBucket) {
      stepBucket = {};
      stepMap.set(pt.step, stepBucket);
    }
    let runBucket = stepBucket[runId];
    if (!runBucket) {
      runBucket = {};
      stepBucket[runId] = runBucket;
    }
    const hadExistingStep = Object.prototype.hasOwnProperty.call(runBucket, pt.key);
    const prevValAtStep = runBucket[pt.key];
    runBucket[pt.key] = pt.value;

    const prevSummary = runSummary[pt.key];
    if (!prevSummary) {
      runSummary[pt.key] = {
        min: pt.value,
        max: pt.value,
        lastValue: pt.value,
        lastStep: pt.step,
        count: 1,
      };
    } else {
      let nextMin = Math.min(prevSummary.min, pt.value);
      let nextMax = Math.max(prevSummary.max, pt.value);
      if (hadExistingStep && (prevValAtStep === prevSummary.min || prevValAtStep === prevSummary.max)) {
        nextMin = pt.value;
        nextMax = pt.value;
        for (const bucket of stepMap.values()) {
          const val = bucket[runId]?.[pt.key];
          if (typeof val === 'number' && Number.isFinite(val)) {
            if (val < nextMin) nextMin = val;
            if (val > nextMax) nextMax = val;
          }
        }
      }
      runSummary[pt.key] = {
        min: nextMin,
        max: nextMax,
        lastValue: pt.step >= prevSummary.lastStep ? pt.value : prevSummary.lastValue,
        lastStep: Math.max(prevSummary.lastStep, pt.step),
        count: hadExistingStep ? prevSummary.count : prevSummary.count + 1,
      };
    }
  }

  const nextSteps = Array.from(stepMap.entries())
    .sort(([a], [b]) => a - b)
    .map(([step, values]) => ({ step, values }));

  return {
    ...current,
    metricKeys: Array.from(metricKeySet),
    steps: nextSteps,
    summaries: nextSummaries,
  };
}
