'use client';

import React, { useMemo, useState } from 'react';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { Textarea } from '@/shared/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import {
  useEvaluationCapabilitiesCoordinator,
  useRunDiagnosticsCoordinator,
} from '../../core/coordinator/evaluation.coordinator';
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
    label: 'Confusion matrix',
    sample: '{"labels":["neg","pos"],"matrix":[[48,2],[3,47]]}',
  },
  {
    id: 'pr_curve',
    label: 'Precision–recall curve',
    sample: '{"points":[{"x":0,"y":1},{"x":0.5,"y":0.92},{"x":1,"y":0.85}]}',
  },
  {
    id: 'roc_curve',
    label: 'ROC curve',
    sample: '{"points":[{"x":0,"y":0},{"x":0.1,"y":0.88},{"x":1,"y":1}]}',
  },
  {
    id: 'calibration',
    label: 'Calibration curve',
    sample: '{"points":[{"x":0.2,"y":0.18,"count":25},{"x":0.8,"y":0.82,"count":75}]}',
  },
  {
    id: 'histogram',
    label: 'Histogram',
    sample: '{"binEdges":[-0.02,-0.01,0,0.01,0.02],"counts":[8,34,40,10]}',
  },
  {
    id: 'eval_samples',
    label: 'Evaluation samples',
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
  const { capabilities } = useEvaluationCapabilitiesCoordinator(spaceId, enabled);
  const manualKinds = useMemo(() => {
    const registered = capabilities.filter(
      (capability) =>
        capability.status === 'available' &&
        capability.manualInputSupported &&
        capability.rendererAvailable,
    );
    if (registered.length === 0) return MANUAL_EVAL_KINDS;
    return registered.flatMap((capability) => {
      const preset = MANUAL_EVAL_KINDS.find((item) => item.id === capability.id);
      return preset ? [{ ...preset, label: capability.label }] : [];
    });
  }, [capabilities]);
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

  const addForm = (
    <Dialog open={isAdding} onOpenChange={(nextOpen) => onAddingChange?.(nextOpen)}>
      <DialogContent className="w-[calc(100%-2rem)] max-w-[480px] gap-0 overflow-hidden rounded-md border border-border bg-background p-0 shadow-raised-200">
        <DialogHeader className="px-5 pb-2 pt-4 text-left">
          <DialogTitle className="text-14 font-semibold tracking-tight">Add evaluation</DialogTitle>
        </DialogHeader>

        <div className="space-y-3 px-5 py-3">
          <div className="grid grid-cols-[minmax(0,1fr)_80px] gap-2">
            <div className="space-y-1">
              <Label className="text-12 font-medium text-foreground">Type</Label>
              <Select
                value={evalKind}
                onValueChange={(next) => {
                  const k = toEvaluationKind(next);
                  if (!k) return;
                  setEvalKind(k);
                  const preset = manualKinds.find((m) => m.id === k);
                  if (preset) setEvalPayload(preset.sample);
                }}
              >
                <SelectTrigger aria-label="Evaluation kind" className="h-8 text-12 bg-background border-border rounded-md">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="text-12">
                  {manualKinds.map((m) => (
                    <SelectItem key={m.id} value={m.id} className="text-12">
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="diagnostic-step" className="text-12 font-medium text-foreground">Step</Label>
              <Input
                id="diagnostic-step"
                type="number"
                min={0}
                value={evalStep}
                onChange={(e) => setEvalStep(e.target.value)}
                aria-label="Evaluation step"
                className="h-8 text-12 font-mono bg-background border-border rounded-md"
              />
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="diagnostic-key" className="text-12 font-medium text-foreground">Metric key</Label>
            <Input
              id="diagnostic-key"
              type="text"
              value={evalKey}
              onChange={(e) => setEvalKey(e.target.value)}
              placeholder="e.g. val_cm"
              aria-label="Evaluation key"
              className="h-8 text-12 font-mono bg-background border-border rounded-md"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="diagnostic-payload" className="text-12 font-medium text-foreground">Payload (JSON)</Label>
            <Textarea
              id="diagnostic-payload"
              rows={6}
              value={evalPayload}
              onChange={(e) => setEvalPayload(e.target.value)}
              aria-label="Evaluation JSON payload"
              className="font-mono text-12 bg-background border-border rounded-md resize-y min-h-[140px]"
            />
          </div>
          {evalErr && <p className="text-12 text-destructive">{evalErr}</p>}
        </div>

        <DialogFooter className="flex-row items-center justify-end gap-2 px-5 pb-4 pt-2">
          <Button type="button" variant="outline" onClick={() => onAddingChange?.(false)} className="h-8 text-12">
            Cancel
          </Button>
          <Button type="button" disabled={isAppendingEvaluation} onClick={() => void submitEvaluation()} className="h-8 text-12">
            {isAppendingEvaluation ? 'Saving...' : 'Save evaluation'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );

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
