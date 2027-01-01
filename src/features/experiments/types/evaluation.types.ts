export type EvaluationKind =
  | 'confusion_matrix'
  | 'pr_curve'
  | 'roc_curve'
  | 'calibration'
  | 'histogram'
  | 'media_step'
  | 'eval_samples';

export type EvaluationCapabilityStatus = 'available' | 'planned';

export interface EvaluationCapability {
  id: EvaluationKind;
  label: string;
  description: string;
  acceptedSignalTypes: string[];
  manualInputSupported: boolean;
  rendererAvailable: boolean;
  status: EvaluationCapabilityStatus;
}

export interface ConfusionMatrixSummary {
  labels: string[];
  matrix: number[][];
  accuracy: number;
  macroF1: number;
  perClass: Array<{
    label: string;
    precision: number;
    recall: number;
    f1: number;
    support: number;
  }>;
}

export interface DiagnosticCurvePoint {
  x: number;
  y: number;
  threshold?: number;
  count?: number;
}

export interface HistogramPayload {
  binEdges: number[];
  counts: number[];
  mean?: number;
  std?: number;
  min?: number;
  max?: number;
  gradientHealth?: 'healthy' | 'vanishing' | 'exploding';
}

export interface MediaStepItem {
  artifactId?: string;
  url?: string;
  dataUri?: string;
  mimeType: string;
  caption?: string;
  target?: string;
  predicted?: string;
  score?: number;
}

export interface EvalSampleRow {
  sampleId: string;
  input: string;
  target: string;
  prediction: string;
  score?: number;
  loss?: number;
  correct?: boolean;
  slice?: string;
}

export interface RunEvaluationRecord {
  id: string;
  spaceId: string;
  runId: string;
  kind: EvaluationKind;
  key: string;
  step: number;
  payload: Record<string, unknown>;
  recordedAt: string;
}

export interface RunEvaluationsResponse {
  items: RunEvaluationRecord[];
  availableSteps: number[];
}

export type SampleDiffCategory =
  | 'improvement'
  | 'regression'
  | 'both_correct'
  | 'persistent_error';

export interface SampleDiffEntry {
  sampleId: string;
  slice: string;
  input: string;
  target: string;
  baselinePrediction: string;
  candidatePrediction: string;
  baselineCorrect: boolean;
  candidateCorrect: boolean;
  lossDelta: number | null;
  category: SampleDiffCategory;
}

export interface EvaluationSampleDiffResult {
  totalMatched: number;
  improvements: number;
  regressions: number;
  persistentErrors: number;
  bothCorrect: number;
  sliceBreakdown: Array<{
    slice: string;
    count: number;
    baselineAccuracy: number;
    candidateAccuracy: number;
    deltaAccuracy: number;
  }>;
  entries: SampleDiffEntry[];
}

export interface TostEquivalenceResult {
  pTost: number;
  pLower: number;
  pUpper: number;
  meanDiff: number;
  marginAbs: number;
  ci90Low: number;
  ci90High: number;
  isEquivalent: boolean;
}

export interface PowerAnalysisEstimate {
  recommendedSeedsPerGroup: number;
  achievedPower: number;
  effectSizeD: number;
  alpha: number;
  targetPower: number;
  powerAtCurrentSeeds: number | null;
  curve: Array<{ seeds: number; power: number }>;
}

export interface PowerTostReport {
  baselineLabel: string | null;
  power: PowerAnalysisEstimate;
  comparisons: Array<{
    candidateLabel: string;
    candidateSeeds: number;
    baselineSeeds: number;
    tost: TostEquivalenceResult | null;
    power: PowerAnalysisEstimate;
  }>;
}

export interface RliableMethodAggregate {
  methodName: string;
  benchmarkCount: number;
  totalRuns: number;
  iqm: number;
  iqmCi95Low: number;
  iqmCi95High: number;
  meanNormalized: number;
  medianNormalized: number;
  optimalityGap: number;
  probabilityOfImprovementVsBaseline: number;
  performanceProfile: Array<{ tau: number; fractionAbove: number }>;
}

export interface RliableMultiBenchmarkReport {
  benchmarks: string[];
  baselineMethod: string | null;
  methods: RliableMethodAggregate[];
}
