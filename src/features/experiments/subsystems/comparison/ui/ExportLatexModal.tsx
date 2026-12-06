'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, FileCode2 } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import { Input } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';
import { cn } from '@/shared/lib/utils';
import type { ExperimentRunItem } from '../../../types/run.types';
import { useLatexExportCoordinator } from '../core/compare.coordinator';
import { collectMetricKeys } from '../core/compare.vm';
import type { LatexFormatStyle } from '../types/compare.types';

const STYLES: ReadonlyArray<{ id: LatexFormatStyle; label: string }> = [
  { id: 'booktabs', label: 'Booktabs' },
  { id: 'ieee', label: 'IEEEtran' },
  { id: 'plain', label: 'Plain' },
];

interface ExportLatexModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  spaceId: string | null;
  runs: ExperimentRunItem[];
  targetRunIds: string[];
}

export function ExportLatexModal({
  open,
  onOpenChange,
  spaceId,
  runs,
  targetRunIds,
}: ExportLatexModalProps) {
  const { generateLatex, isGenerating, copyLatex, downloadTex } =
    useLatexExportCoordinator(spaceId);
  const generateRef = useRef(generateLatex);
  useEffect(() => {
    generateRef.current = generateLatex;
  }, [generateLatex]);

  const selectedRuns = useMemo(
    () => runs.filter((r) => targetRunIds.includes(r.id)),
    [runs, targetRunIds],
  );
  const allMetricKeys = useMemo(() => collectMetricKeys(selectedRuns), [selectedRuns]);

  const [style, setStyle] = useState<LatexFormatStyle>('booktabs');
  const [chosenKeys, setChosenKeys] = useState<string[]>([]);
  const [caption, setCaption] = useState('');
  const [tableLabel, setTableLabel] = useState('');
  const [highlightBest, setHighlightBest] = useState(true);
  const [latex, setLatex] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    setChosenKeys(allMetricKeys);
    setCopied(false);
  }, [open, allMetricKeys]);

  useEffect(() => {
    if (!open || targetRunIds.length === 0) {
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const payload = {
        runIds: targetRunIds,
        metricKeys: chosenKeys.length > 0 ? chosenKeys : allMetricKeys,
        style,
        caption: caption.trim() || undefined,
        label: tableLabel.trim() || undefined,
        highlightBest,
      };
      try {
        const res = await generateRef.current(payload);
        if (!cancelled) setLatex(res.latex);
      } catch (_err) {
        // Mutation errors surface via coordinator toast; clear stale preview when active.
        if (!cancelled) setLatex('');
      }
    }, 200);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    open,
    style,
    caption,
    tableLabel,
    highlightBest,
    allMetricKeys,
    chosenKeys,
    targetRunIds,
  ]);

  const toggleMetricKey = (key: string) => {
    setChosenKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const handleCopy = async () => {
    if (!latex || isGenerating) return;
    await copyLatex(latex);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const activeLabelRef = tableLabel.trim() || 'tab:results';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onCloseAutoFocus={(e) => e.preventDefault()}
        className="w-[calc(100vw-1.5rem)] sm:w-[600px] sm:max-w-[600px] max-h-[85dvh] flex flex-col p-0 gap-0 overflow-hidden border border-border bg-background shadow-raised-200 rounded-md font-sans"
      >
        <DialogHeader className="p-4 pb-3 border-b border-border bg-background shrink-0">
          <div className="flex items-center justify-between flex-wrap gap-2 pr-6">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="size-8 rounded-md bg-background flex items-center justify-center text-foreground border border-border shrink-0">
                <FileCode2
                  className="size-4 shrink-0 text-foreground"
                  strokeWidth={1.5}
                />
              </div>
              <div className="min-w-0">
                <DialogTitle className="text-14 font-semibold text-foreground tracking-tight">
                  LaTeX Export
                </DialogTitle>
                <DialogDescription className="text-12 text-muted-foreground truncate">
                  {selectedRuns.length === 1
                    ? selectedRuns[0].name
                    : 'Quantitative comparison table'}
                </DialogDescription>
              </div>
            </div>

            <div
              role="tablist"
              aria-label="LaTeX table style"
              className="flex items-center gap-1 bg-muted p-0.5 rounded-md border border-border"
            >
              {STYLES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={style === s.id}
                  onClick={() => setStyle(s.id)}
                  className={cn(
                    'px-2.5 py-1 text-12 font-medium rounded-sm transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring',
                    style === s.id
                      ? 'bg-background text-foreground border border-border-subtle'
                      : 'text-muted-foreground hover:text-foreground hover:bg-muted',
                  )}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3.5 bg-background">
          <div className="flex items-center justify-between flex-wrap gap-2">
            {allMetricKeys.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {allMetricKeys.map((key) => {
                  const active = chosenKeys.includes(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => toggleMetricKey(key)}
                      className={cn(
                        'h-6 px-2 rounded-sm border font-mono text-11 cursor-pointer transition-colors',
                        active
                          ? 'border-primary/40 bg-primary/10 text-primary font-medium'
                          : 'border-border bg-background text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {key}
                    </button>
                  );
                })}
              </div>
            ) : (
              <span className="text-12 text-muted-foreground">No scalar metrics recorded</span>
            )}

            <label className="inline-flex items-center gap-1.5 text-12 text-foreground cursor-pointer select-none">
              <Checkbox
                checked={highlightBest}
                onCheckedChange={(v) => setHighlightBest(Boolean(v))}
                className="size-3.5 border-border data-[state=checked]:border-primary"
              />
              <span>Highlight best</span>
            </label>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="col-span-2 space-y-1">
              <Label htmlFor="latex-caption" className="text-11 font-medium text-foreground">
                Caption
              </Label>
              <Input
                id="latex-caption"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Enter table caption"
                className="h-8 text-12 bg-background border-border rounded-md placeholder:text-muted-foreground"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="latex-label" className="text-11 font-medium text-foreground">
                Label
              </Label>
              <Input
                id="latex-label"
                value={tableLabel}
                onChange={(e) => setTableLabel(e.target.value)}
                placeholder="tab:results"
                className="h-8 text-12 font-mono bg-background border-border rounded-md placeholder:text-muted-foreground"
              />
            </div>
          </div>

          <pre className="p-3.5 bg-muted border border-border rounded-md font-mono text-11 overflow-x-auto max-h-[260px] text-foreground leading-relaxed select-all">
            {targetRunIds.length === 0
              ? '% Select runs to export LaTeX source.'
              : latex || (isGenerating ? '% Generating LaTeX table...' : '% Ready.')}
          </pre>
        </div>

        <div className="flex items-center justify-between flex-wrap gap-2 p-3 border-t border-border bg-background shrink-0">
          <span className="text-11 text-muted-foreground font-mono">
            Ref: <strong className="text-foreground font-medium">{`\\ref{${activeLabelRef}}`}</strong>
          </span>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!latex || isGenerating}
              onClick={() => void handleCopy()}
              className="h-8 px-3 text-12 font-medium gap-1.5 border-border bg-background text-foreground hover:bg-muted cursor-pointer rounded-md shadow-none"
            >
              {copied ? (
                <Check className="size-3.5 text-primary shrink-0" strokeWidth={1.5} />
              ) : (
                <Copy className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
              )}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </Button>

            <Button
              type="button"
              size="sm"
              disabled={!latex || isGenerating}
              onClick={() => downloadTex(latex, `${activeLabelRef.replace(/[^a-z0-9_-]/gi, '-')}.tex`)}
              className="h-8 px-3 text-12 font-medium gap-1.5 cursor-pointer rounded-md shadow-none"
            >
              <Download className="size-3.5 shrink-0" strokeWidth={1.5} />
              <span>Download .tex</span>
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
