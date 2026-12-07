import {
  formatClockTime,
  formatDuration,
  formatMetricValue,
  formatShortDate,
} from '../../domain/format.domain';
import {
  ACM_DOMAIN_PRESETS,
  collectMetricKeys,
  collectParamKeys,
  exportRunsToCsv,
  parseMetricsJsonInput,
  parseParamsJsonInput,
  summarizeMetricSeries,
} from '../../domain/run.domain';
import type { RunOrderBy, SortDirection } from '../../types/common.types';
import type {
  ExperimentRunItem,
  MetricPointItem,
  MetricSeriesSummary,
  RunStatus,
} from '../../types/run.types';

export {
  ACM_DOMAIN_PRESETS,
  formatClockTime,
  formatDuration,
  formatMetricValue,
  formatShortDate,
  collectMetricKeys,
  collectParamKeys,
  exportRunsToCsv,
  parseMetricsJsonInput,
  parseParamsJsonInput,
};

export interface StatusPresentation {
  label: string;
  tone: 'warning' | 'success' | 'destructive' | 'muted';
  isCancelled: boolean;
}

export function getRunStatusPresentation(status: RunStatus): StatusPresentation {
  switch (status) {
    case 'running':
      return { label: 'Running', tone: 'warning', isCancelled: false };
    case 'completed':
      return { label: 'Completed', tone: 'success', isCancelled: false };
    case 'failed':
      return { label: 'Failed', tone: 'destructive', isCancelled: false };
    case 'cancelled':
    default:
      return { label: 'Cancelled', tone: 'muted', isCancelled: true };
  }
}

export function getDefaultRunSortDirection(column: RunOrderBy): SortDirection {
  if (column === 'name' || column === 'status') return 'asc';
  return 'desc';
}

export function buildMetricSeriesViewModel(
  points: readonly MetricPointItem[],
): MetricSeriesSummary[] {
  return summarizeMetricSeries(points);
}

export interface RunRowPresentation {
  id: string;
  name: string;
  groupLabel: string;
  device: string;
  gitRef: string | null;
  gitCommitShort: string | null;
  durationLabel: string;
  startedDateLabel: string;
  statusMeta: StatusPresentation;
}

export function toRunRowPresentation(run: ExperimentRunItem): RunRowPresentation {
  return {
    id: run.id,
    name: run.name || 'Untitled run',
    groupLabel: run.experiment?.name?.trim() || '—',
    device: run.device?.trim() || '—',
    gitRef: run.gitBranch?.trim() || null,
    gitCommitShort: run.gitCommit ? run.gitCommit.slice(0, 7) : null,
    durationLabel: formatDuration(run.durationMs),
    startedDateLabel: formatShortDate(run.startedAt || run.createdAt),
    statusMeta: getRunStatusPresentation(run.status),
  };
}
