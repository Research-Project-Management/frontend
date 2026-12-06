import type { ScalarValue } from '../../../types/common.types';

export type LatexFormatStyle = 'booktabs' | 'ieee' | 'plain';
export type CompareMetricDirection = 'maximize' | 'minimize';

export interface CompareMetricCell {
  value: number | null;
  deltaAbs: number | null;
  deltaPct: number | null;
  rank: number | null;
  isBest: boolean;
  isSecondBest: boolean;
}

export interface CompareRunRow {
  runId: string;
  name: string;
  isBaseline: boolean;
  isSota: boolean;
  metrics: Record<string, number | null>;
  deltas: Record<string, number | null>;
  cells?: Record<string, CompareMetricCell>;
  changedParams?: string[];
  ablationFactor?: string;
  isParetoOptimal?: boolean;
}

export interface ParamDiffRow {
  key: string;
  values: Record<string, ScalarValue | undefined>;
  differs: boolean;
}

export interface WelfordStatsSummary {
  mean: number;
  std: number;
  n: number;
  min: number;
  max: number;
}

export interface SeedGroupItem {
  groupKey: string;
  hyperparameters: Record<string, ScalarValue>;
  runIds: string[];
  n: number;
  metrics: Record<string, WelfordStatsSummary>;
}

export interface CompareRunsResponse {
  baselineRunId: string | null;
  metricKeys: string[];
  metricDirections?: Record<string, CompareMetricDirection>;
  bestRunIds?: Record<string, string | null>;
  secondBestRunIds?: Record<string, string | null>;
  paretoOptimalRunIds?: string[];
  rows: CompareRunRow[];
  paramDiffs: ParamDiffRow[];
  seedGroups?: SeedGroupItem[];
}

export interface MetricsMatrixStepRow {
  step: number;
  values: Record<string, Record<string, number>>;
}

export interface MetricsMatrixResponse {
  runIds: string[];
  metricKeys: string[];
  steps: MetricsMatrixStepRow[];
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

export interface ExportLatexPayload {
  runIds: string[];
  metricKeys: string[];
  style?: LatexFormatStyle;
  caption?: string;
  label?: string;
  highlightBest?: boolean;
}

export interface ExportLatexResponse {
  latex: string;
  runCount: number;
}

export interface OverlayRunSeries {
  runId: string;
  runName: string;
  lastValue: number;
  points: Array<{ step: number; value: number }>;
}

export interface OverlayChartModel {
  metricKey: string;
  minStep: number;
  maxStep: number;
  minVal: number;
  maxVal: number;
  series: OverlayRunSeries[];
}
