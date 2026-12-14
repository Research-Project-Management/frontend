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

export type ConditionOperator = '<' | '<=' | '>' | '>=' | '=' | '!=';
export type ConditionScope = 'metric' | 'param';

export interface VisualConditionRule {
  id: string;
  scope: ConditionScope;
  key: string;
  op: ConditionOperator;
  value: string;
}

export const CONDITION_OPERATORS: ReadonlyArray<{
  value: ConditionOperator;
  label: string;
}> = [
  { value: '<', label: '<' },
  { value: '<=', label: '≤' },
  { value: '>', label: '>' },
  { value: '>=', label: '≥' },
  { value: '=', label: '=' },
  { value: '!=', label: '≠' },
];

export function formatConditionOperator(op: ConditionOperator): string {
  if (op === '<=') return '≤';
  if (op === '>=') return '≥';
  if (op === '!=') return '≠';
  return op;
}

const CONDITION_CLAUSE_RE =
  /^\s*(metrics\.|metric:|params\.|config\.|param:)([a-zA-Z0-9_./-]+)\s*(<=|>=|!=|=|<|>)\s*(.+?)\s*$/;

function toConditionOperator(raw: string): ConditionOperator | null {
  switch (raw) {
    case '<':
    case '<=':
    case '>':
    case '>=':
    case '=':
    case '!=':
      return raw;
    default:
      return null;
  }
}

function splitConditionClauses(expr: string): string[] {
  const clauses: string[] = [];
  let inQuote: '"' | "'" | null = null;
  let escaped = false;
  let start = 0;

  for (let i = 0; i < expr.length; i += 1) {
    const ch = expr[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\' && inQuote) {
      escaped = true;
      continue;
    }
    if ((ch === '"' || ch === "'") && (!inQuote || inQuote === ch)) {
      inQuote = inQuote === ch ? null : ch;
      continue;
    }
    if (!inQuote && /\s/.test(ch)) {
      const rest = expr.slice(i);
      const andMatch = /^\s+AND\s+/i.exec(rest);
      if (andMatch) {
        clauses.push(expr.slice(start, i));
        i += andMatch[0].length - 1;
        start = i + 1;
      }
    }
  }
  clauses.push(expr.slice(start));
  return clauses.map((c) => c.trim()).filter(Boolean);
}

function unquoteConditionValue(raw: string): string {
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'") && trimmed.length >= 2)
  ) {
    const quote = trimmed[0];
    return trimmed
      .slice(1, -1)
      .replaceAll(`\\${quote}`, quote)
      .replaceAll('\\\\', '\\');
  }
  return trimmed;
}

export function parseVisualConditionRules(expr: string): VisualConditionRule[] {
  const raw = expr.trim();
  if (!raw) return [];
  const clauses = splitConditionClauses(raw);
  const rules: VisualConditionRule[] = [];
  clauses.forEach((clause, idx) => {
    const match = CONDITION_CLAUSE_RE.exec(clause);
    if (!match) return;
    const prefix = match[1].toLowerCase();
    const scope: ConditionScope = prefix.startsWith('metric') ? 'metric' : 'param';
    const key = match[2].trim();
    const op = toConditionOperator(match[3]);
    if (!op) return;
    const cleanVal = unquoteConditionValue(match[4]);
    if (key && cleanVal) {
      rules.push({
        id: `${scope}:${key}:${op}:${cleanVal}:${idx}`,
        scope,
        key,
        op,
        value: cleanVal,
      });
    }
  });
  return rules;
}

export function serializeVisualConditionRules(
  rules: readonly Pick<VisualConditionRule, 'scope' | 'key' | 'op' | 'value'>[],
): string {
  return rules
    .map((r) => {
      const prefix = r.scope === 'metric' ? 'metrics.' : 'params.';
      const cleanVal = r.value.trim();
      const unquoted = unquoteConditionValue(cleanVal);
      const needsQuotes =
        /\s|["']/.test(unquoted) || /\band\b/i.test(unquoted);
      const rhs = needsQuotes
        ? `"${unquoted.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`
        : unquoted;
      return `${prefix}${r.key.trim()} ${r.op} ${rhs}`;
    })
    .join(' AND ');
}

export interface ManualEditProvenance {
  editedMetricKeys: Record<string, string>;
  editedParamKeys: Record<string, string>;
}

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

export function extractManualEditProvenance(
  systemMetadata?: Record<string, unknown>,
): ManualEditProvenance {
  const raw = systemMetadata?.manualEdits;
  const record = isPlainRecord(raw) ? raw : {};
  const toStringMap = (candidate: unknown): Record<string, string> => {
    if (!isPlainRecord(candidate)) {
      return {};
    }
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(candidate)) {
      if (typeof v === 'string' && v) out[k] = v;
    }
    return out;
  };
  return {
    editedMetricKeys: toStringMap(record.metrics),
    editedParamKeys: toStringMap(record.params),
  };
}

export function buildUpdatedManualEditMetadata(
  prevMetadata: Record<string, unknown> | undefined,
  scope: 'metrics' | 'params',
  previousMap: Record<string, unknown> | undefined,
  nextMap: Record<string, unknown>,
  timestampIso = new Date().toISOString(),
): Record<string, unknown> {
  const existing = extractManualEditProvenance(prevMetadata);
  const prevValues = previousMap ?? {};
  const updatedScopeMap: Record<string, string> = {
    ...(scope === 'metrics' ? existing.editedMetricKeys : existing.editedParamKeys),
  };

  for (const [key, nextVal] of Object.entries(nextMap)) {
    if (!Object.prototype.hasOwnProperty.call(prevValues, key) || prevValues[key] !== nextVal) {
      updatedScopeMap[key] = timestampIso;
    }
  }
  for (const existingKey of Object.keys(updatedScopeMap)) {
    if (!Object.prototype.hasOwnProperty.call(nextMap, existingKey)) {
      delete updatedScopeMap[existingKey];
    }
  }

  return {
    ...(prevMetadata ?? {}),
    manualEdits: {
      metrics: scope === 'metrics' ? updatedScopeMap : existing.editedMetricKeys,
      params: scope === 'params' ? updatedScopeMap : existing.editedParamKeys,
    },
  };
}
