'use client';

import React, { useMemo, useState } from 'react';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { Textarea } from '@/shared/components/ui/textarea';
import { useRunDiagnosticsCoordinator } from '../../core/coordinator/evaluation.coordinator';
import type { EvaluationKind } from '../../types/evaluation.types';
import type { ExperimentRunItem } from '../../types/run.types';
import {
  ConfusionMatrixCard,
  DiagnosticCurveCard,
  EvalSamplesCard,
  HistogramCard,
  MediaStepCard,
} from './DiagnosticsCards';

const MANUAL_EVAL_KINDS: ReadonlyArray<{ id: EvaluationKind; label: string; sample: string }> = [
  {
    id: 'confusion_matrix',
    label: 'Confusion Matrix',
    sample: '{"labels":["neg","pos"],"matrix":[[48,2],[3,47]]}',
  },
  {
    id: 'pr_curve',
    label: 'PR Curve',
    sample: '{"points":[{"x":0,"y":1},{"x":0.5,"y":0.92},{"x":1,"y":0.85}]}',
  },
  {
    id: 'roc_curve',
    label: 'ROC Curve',
    sample: '{"points":[{"x":0,"y":0},{"x":0.1,"y":0.88},{"x":1,"y":1}]}',
  },
  {
    id: 'calibration',
    label: 'Calibration',
    sample: '{"points":[{"x":0.2,"y":0.18,"count":25},{"x":0.8,"y":0.82,"count":75}]}',
  },
  {
    id: 'histogram',
    label: 'Gradient / Weight Histogram',
    sample: '{"binEdges":[-0.02,-0.01,0,0.01,0.02],"counts":[8,34,40,10]}',
  },
  {
    id: 'eval_samples',
    label: 'Eval Samples',
    sample: '{"rows":[{"sampleId":"s1","input":"sample","target":"pos","prediction":"pos","correct":true,"slice":"core"}]}',
  },
];

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function toEvaluationKind(val: string): EvaluationKind | null {
  return MANUAL_EVAL_KINDS.find((m) => m.id === val)?.id ?? null;
}

interface DiagnosticsSectionProps {
  spaceId: string | null;
  run: ExperimentRunItem;
  enabled?: boolean;
  isAdding?: boolean;
  onAddingChange?: (open: boolean) => void;
}

export function DiagnosticsSection({
  spaceId,
  run,
  enabled = true,
  isAdding = false,
  onAddingChange,
}: DiagnosticsSectionProps) {
  const {
    evaluations,
    availableSteps,
    isLoading,
    appendEvaluation,
    isAppendingEvaluation,
  } = useRunDiagnosticsCoordinator(spaceId, run.id, enabled);
  const [selectedStep, setSelectedStep] = useState<number | null>(null);
  const [evalKind, setEvalKind] = useState<EvaluationKind>('confusion_matrix');
  const [evalKey, setEvalKey] = useState('val_eval');
  const [evalStep, setEvalStep] = useState('0');
  const [evalPayload, setEvalPayload] = useState(MANUAL_EVAL_KINDS[0].sample);
  const [evalErr, setEvalErr] = useState<string | null>(null);

  const submitEvaluation = async () => {
    setEvalErr(null);
    let parsedRaw: unknown;
    try {
      parsedRaw = JSON.parse(evalPayload);
    } catch (_err) {
      // Surface JSON syntax errors inline before submitting
      setEvalErr('Invalid JSON payload.');
      return;
    }
    if (!isPlainRecord(parsedRaw)) {
      setEvalErr('Payload must be a JSON object.');
      return;
    }
    const cleanKey = evalKey.trim() || evalKind;
    const stepNum = Math.max(0, Number.parseInt(evalStep, 10) || 0);
    try {
      await appendEvaluation([
        { kind: evalKind, key: cleanKey, step: stepNum, payload: parsedRaw },
      ]);
      onAddingChange?.(false);
    } catch (err) {
      setEvalErr(err instanceof Error ? err.message : 'Failed to log evaluation');
    }
  };

  const activeStep =
    selectedStep !== null && availableSteps.includes(selectedStep)
      ? selectedStep
      : (availableSteps[availableSteps.length - 1] ?? null);

  const visibleItems = useMemo(() => {
    if (activeStep === null || availableSteps.length <= 1) return evaluations;
    return evaluations.filter((item) => item.step === activeStep);
  }, [evaluations, activeStep, availableSteps.length]);

  const addForm = isAdding ? (
    <div className="rounded-md border border-border bg-muted/20 p-2.5 space-y-2">
      <div className="grid grid-cols-[minmax(0,1fr)_64px] gap-1.5">
        <Select
          value={evalKind}
          onValueChange={(next) => {
            const k = toEvaluationKind(next);
            if (!k) return;
            setEvalKind(k);
            const preset = MANUAL_EVAL_KINDS.find((m) => m.id === k);
            if (preset) setEvalPayload(preset.sample);
          }}
        >
          <SelectTrigger size="sm" aria-label="Evaluation kind" className="h-7 text-11 bg-background border-border rounded-md">
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper" className="bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md">
            {MANUAL_EVAL_KINDS.map((m) => (
              <SelectItem key={m.id} value={m.id} className="text-11 rounded-md py-1 px-2">
                {m.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          type="number"
          min={0}
          value={evalStep}
          onChange={(e) => setEvalStep(e.target.value)}
          placeholder="Step"
          aria-label="Evaluation step"
          className="h-7 text-11 font-mono bg-background border-border rounded-md"
        />
      </div>
      <Input
        type="text"
        value={evalKey}
        onChange={(e) => setEvalKey(e.target.value)}
        placeholder="Metric key (e.g. val_cm)"
        aria-label="Evaluation key"
        className="h-7 text-11 font-mono bg-background border-border rounded-md"
      />
      <Textarea
        rows={3}
        value={evalPayload}
        onChange={(e) => setEvalPayload(e.target.value)}
        aria-label="Evaluation JSON payload"
        className="font-mono text-11 bg-background border-border rounded-md resize-y min-h-[60px]"
      />
      {evalErr && <p className="text-11 text-destructive">{evalErr}</p>}
      <div className="flex items-center justify-end gap-1.5">
        <Button type="button" variant="ghost" size="xs" onClick={() => onAddingChange?.(false)} className="text-11 cursor-pointer">
          Cancel
        </Button>
        <Button type="button" size="xs" disabled={isAppendingEvaluation} onClick={() => void submitEvaluation()} className="text-11 cursor-pointer">
          {isAppendingEvaluation ? 'Saving...' : 'Log evaluation'}
        </Button>
      </div>
    </div>
  ) : null;

  if (isLoading) {
    return (
      <div className="space-y-2">
        {addForm}
        <Skeleton className="h-28 w-full rounded-md" />
        <Skeleton className="h-24 w-full rounded-md" />
      </div>
    );
  }

  if (visibleItems.length === 0) {
    return (
      <div className="space-y-2">
        {addForm}
        <p className="text-12 text-muted-foreground">
          No diagnostic evaluations logged for this run.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {addForm}
      {availableSteps.length > 1 && activeStep !== null && (
        <div className="space-y-1 rounded-md border border-border bg-card px-2.5 py-2">
          <div className="flex items-center justify-between text-11">
            <span className="text-muted-foreground">Step timeline</span>
            <span className="font-mono font-medium text-foreground tabular-nums">
              {`Step ${activeStep}`}
            </span>
          </div>
          <input
            type="range"
            aria-label="Evaluation step slider"
            min={0}
            max={availableSteps.length - 1}
            value={Math.max(0, availableSteps.indexOf(activeStep))}
            onChange={(e) => {
              const idx = Number(e.target.value);
              if (availableSteps[idx] !== undefined) {
                setSelectedStep(availableSteps[idx]);
              }
            }}
            className="w-full accent-primary cursor-pointer"
          />
        </div>
      )}

      <div className="space-y-2.5">
        {visibleItems.map((item) => {
          if (item.kind === 'confusion_matrix') {
            return <ConfusionMatrixCard key={item.id} item={item} />;
          }
          if (
            item.kind === 'pr_curve' ||
            item.kind === 'roc_curve' ||
            item.kind === 'calibration'
          ) {
            return <DiagnosticCurveCard key={item.id} item={item} />;
          }
          if (item.kind === 'histogram') {
            return <HistogramCard key={item.id} item={item} />;
          }
          if (item.kind === 'media_step') {
            return <MediaStepCard key={item.id} item={item} />;
          }
          if (item.kind === 'eval_samples') {
            return <EvalSamplesCard key={item.id} item={item} />;
          }
          return null;
        })}
      </div>
    </div>
  );
}
