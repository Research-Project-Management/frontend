import type {
  CompareMetricDirection,
  CompareRunsResponse,
  MetricsMatrixResponse,
  OverlayChartModel,
  OverlayRunSeries,
  ParamDiffRow,
} from '../types/compare.types';

const MINIMIZE_METRIC_PATTERN =
  /(loss|err|perplexity|ppl|wer|cer|mae|mse|rmse|latency|rtt|jitter|time|memory|false_positive|drop)/i;

export function resolveCompareDirection(
  key: string,
  directions?: Readonly<Record<string, CompareMetricDirection>>,
): CompareMetricDirection {
  const explicit = directions?.[key];
  if (explicit === 'minimize' || explicit === 'maximize') return explicit;
  return MINIMIZE_METRIC_PATTERN.test(key) ? 'minimize' : 'maximize';
}

export function isDeltaImprovement(
  delta: number | null | undefined,
  direction: CompareMetricDirection,
): boolean | null {
  if (typeof delta !== 'number' || !Number.isFinite(delta) || Math.abs(delta) < 1e-12) {
    return null;
  }
  return direction === 'minimize' ? delta < 0 : delta > 0;
}

export function filterCompareView(
  data: CompareRunsResponse,
  options: { query: string; diffsOnly: boolean },
): {
  metricKeys: string[];
  paramDiffs: ParamDiffRow[];
  bestByMetric: Record<string, number>;
  directions: Record<string, CompareMetricDirection>;
} {
  const q = options.query.trim().toLowerCase();

  const metricKeys = q
    ? data.metricKeys.filter((k) => k.toLowerCase().includes(q))
    : data.metricKeys;

  const paramDiffs = data.paramDiffs.filter((diff) => {
    if (options.diffsOnly && !diff.differs) return false;
    if (!q) return true;
    return diff.key.toLowerCase().includes(q);
  });

  const bestByMetric: Record<string, number> = {};
  const directions: Record<string, CompareMetricDirection> = {};

  for (const key of metricKeys) {
    const dir = resolveCompareDirection(key, data.metricDirections);
    directions[key] = dir;
    const nums = data.rows
      .map((r) => r.metrics[key])
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    if (nums.length > 0) {
      bestByMetric[key] = dir === 'minimize' ? Math.min(...nums) : Math.max(...nums);
    }
  }

  return { metricKeys, paramDiffs, bestByMetric, directions };
}

export function extractOverlaySeries(
  matrix: MetricsMatrixResponse | null,
  runNames: Readonly<Record<string, string>>,
): OverlayChartModel[] {
  if (!matrix || matrix.metricKeys.length === 0 || matrix.steps.length === 0) {
    return [];
  }

  const charts: OverlayChartModel[] = [];

  for (const metricKey of matrix.metricKeys) {
    const series: OverlayRunSeries[] = [];
    let minStep = Number.POSITIVE_INFINITY;
    let maxStep = Number.NEGATIVE_INFINITY;
    let minVal = Number.POSITIVE_INFINITY;
    let maxVal = Number.NEGATIVE_INFINITY;

    for (const runId of matrix.runIds) {
      const pts: Array<{ step: number; value: number }> = [];
      for (const stepRow of matrix.steps) {
        const val = stepRow.values[runId]?.[metricKey];
        if (typeof val === 'number' && Number.isFinite(val)) {
          pts.push({ step: stepRow.step, value: val });
          if (stepRow.step < minStep) minStep = stepRow.step;
          if (stepRow.step > maxStep) maxStep = stepRow.step;
          if (val < minVal) minVal = val;
          if (val > maxVal) maxVal = val;
        }
      }
      if (pts.length > 0) {
        series.push({
          runId,
          runName: runNames[runId] ?? runId.slice(0, 8),
          lastValue: pts[pts.length - 1]?.value ?? 0,
          points: pts,
        });
      }
    }

    if (series.length > 0) {
      charts.push({
        metricKey,
        minStep: Number.isFinite(minStep) ? minStep : 0,
        maxStep: Number.isFinite(maxStep) ? maxStep : 1,
        minVal: Number.isFinite(minVal) ? minVal : 0,
        maxVal: Number.isFinite(maxVal) ? maxVal : 1,
        series,
      });
    }
  }

  return charts;
}
