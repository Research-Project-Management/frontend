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

export interface SeedGroupSignificanceItem {
  metricKey: string;
  pValue: number | null;
  adjustedPValue?: number | null;
  adjustedSignificanceTier?: 'ns' | 'p<0.05' | 'p<0.01' | 'insufficient_seeds';
  hedgesG?: number | null;
  ci95Low: number | null;
  ci95High: number | null;
  candidateIqm?: number;
  isImprovement: boolean;
  isSignificant: boolean;
  significanceTier: 'ns' | 'p<0.05' | 'p<0.01' | 'insufficient_seeds';
}

export interface SeedGroupItem {
  groupKey: string;
  hyperparameters: Record<string, ScalarValue>;
  runIds: string[];
  n: number;
  metrics: Record<string, WelfordStatsSummary>;
  significance?: Record<string, SeedGroupSignificanceItem>;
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
  groupBySeed?: boolean;
  useSiunitx?: boolean;
  includeSignificance?: boolean;
  metricDirections?: Record<string, CompareMetricDirection>;
}

export interface ExportLatexResponse {
  latex: string;
  runCount: number;
}

export interface SyncLatexToPagePayload extends ExportLatexPayload {
  pageId: string;
  targetFilePath?: string;
}

export interface SyncLatexToPageResponse {
  syncId?: string | null;
  latex: string;
  runCount: number;
  pageId: string;
  fileId: string;
  filePath: string;
  action: 'created' | 'updated';
}

export interface PageSyncItem {
  id: string;
  spaceId: string;
  experimentId: string | null;
  pageId: string;
  docId: string | null;
  artifactType?: 'table' | 'figure' | 'macros';
  targetPath: string;
  tableLabel: string;
  runIds: string[];
  metricKeys: string[];
  syncedAt: string;
  driftStatus: 'up_to_date' | 'trashed_run' | 'metrics_changed' | 'new_sota_available';
  driftSummary: string;
  missingOrTrashedRunIds: string[];
  candidateBetterRunIds: string[];
}

export type FigureExportFormat = 'pgfplots' | 'svg';

export interface ExportFigurePayload {
  runIds: string[];
  metricKey: string;
  format?: FigureExportFormat;
  caption?: string;
  label?: string;
  xLabel?: string;
  yLabel?: string;
  groupBySeed?: boolean;
  maxPoints?: number;
}

export interface ExportFigureResponse {
  content: string;
  format: FigureExportFormat;
  extension: 'tex' | 'svg';
  seriesCount: number;
  runCount: number;
  latexSnippet: string;
}

export interface SyncFigureToPagePayload extends ExportFigurePayload {
  pageId: string;
  targetFilePath?: string;
}

export interface SyncFigureToPageResponse extends Omit<ExportFigureResponse, 'extension'> {
  extension?: 'tex' | 'svg';
  syncId?: string | null;
  pageId: string;
  fileId: string | null;
  filePath: string;
  action: 'created' | 'updated';
  artifactType?: string;
  docId?: string;
  path?: string;
  contentHash?: string;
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
