'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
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
import { Tabs, TabsList, TabsTrigger } from '@/shared/components/ui/tabs';
import { cn } from '@/shared/lib/utils';
import type { ExperimentRunItem } from '../../../types/run.types';
import { useLatexExportCoordinator } from '../core/compare.coordinator';
import { collectMetricKeys } from '../core/compare.vm';
import type { LatexFormatStyle } from '../types/compare.types';
import { LatexManuscriptSyncBox } from './LatexManuscriptSyncBox';

type LatexExportMode = LatexFormatStyle | 'macros';

const STYLES: ReadonlyArray<{ id: LatexExportMode; label: string }> = [
  { id: 'booktabs', label: 'Booktabs' },
  { id: 'ieee', label: 'IEEEtran' },
  { id: 'plain', label: 'Plain' },
  { id: 'macros', label: 'Prose Macros' },
];

const exportLatexSchema = z.object({
  mode: z.enum(['booktabs', 'ieee', 'plain', 'macros']),
  chosenKeys: z.array(z.string()),
  caption: z.string(),
  tableLabel: z.string(),
  highlightBest: z.boolean(),
  groupBySeed: z.boolean(),
  includeSignificance: z.boolean(),
  useSiunitx: z.boolean(),
  selectedPageId: z.string(),
  targetFilePath: z.string(),
});

type ExportLatexFormValues = z.infer<typeof exportLatexSchema>;

const BASE_LATEX_DEFAULTS: ExportLatexFormValues = {
  mode: 'booktabs',
  chosenKeys: [],
  caption: '',
  tableLabel: '',
  highlightBest: true,
  groupBySeed: false,
  includeSignificance: true,
  useSiunitx: false,
  selectedPageId: '',
  targetFilePath: 'tables/results.tex',
};

interface ExportLatexModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  spaceId: string | null;
  isProject?: boolean;
  runs: ExperimentRunItem[];
  targetRunIds: string[];
}

export function ExportLatexModal({
  open,
  onOpenChange,
  spaceId,
  isProject = false,
  runs,
  targetRunIds,
}: ExportLatexModalProps) {
  const {
    generateLatex,
    generateMacros,
    isGenerating,
    syncToPage,
    syncMacrosToPage,
    isSyncingToPage,
    manuscriptPages,
    buildPageHref,
    copyLatex,
    downloadTex,
  } = useLatexExportCoordinator(spaceId, isProject, open);
  const generateRef = useRef(generateLatex);
  const macrosRef = useRef(generateMacros);
  useEffect(() => {
    generateRef.current = generateLatex;
    macrosRef.current = generateMacros;
  }, [generateLatex, generateMacros]);

  const selectedRuns = useMemo(
    () => runs.filter((r) => targetRunIds.includes(r.id)),
    [runs, targetRunIds],
  );
  const allMetricKeys = useMemo(() => collectMetricKeys(selectedRuns), [selectedRuns]);

  const [latex, setLatex] = useState('');
  const [copied, setCopied] = useState(false);
  const [syncedPageLink, setSyncedPageLink] = useState<{ href: string; filePath: string } | null>(null);
  const [prevOpen, setPrevOpen] = useState(open);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (!open) {
      setCopied(false);
      setSyncedPageLink(null);
    }
  }

  const { register, control, reset, getValues, setValue } = useForm<ExportLatexFormValues>({
    resolver: zodResolver(exportLatexSchema),
    defaultValues: BASE_LATEX_DEFAULTS,
  });

  useEffect(() => {
    if (!open) return;
    reset({
      ...BASE_LATEX_DEFAULTS,
      chosenKeys: allMetricKeys,
      selectedPageId: manuscriptPages[0]?.id ?? '',
    });
  }, [open, allMetricKeys, manuscriptPages, reset]);

  const watched = useWatch({ control });
  const mode = watched.mode ?? 'booktabs';
  const isMacros = mode === 'macros';
  const chosenKeys = watched.chosenKeys ?? allMetricKeys;
  const caption = watched.caption ?? '';
  const tableLabel = watched.tableLabel ?? '';
  const highlightBest = watched.highlightBest ?? true;
  const groupBySeed = watched.groupBySeed ?? false;
  const includeSignificance = watched.includeSignificance ?? true;
  const useSiunitx = watched.useSiunitx ?? false;
  const targetFilePath = watched.targetFilePath ?? 'tables/results.tex';
  const effectivePageId = watched.selectedPageId || manuscriptPages[0]?.id || '';

  useEffect(() => {
    if (!open || targetRunIds.length === 0) return;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const keys = chosenKeys.length > 0 ? chosenKeys : allMetricKeys;
      try {
        const res =
          mode === 'macros'
            ? await macrosRef.current({ runIds: targetRunIds, metricKeys: keys })
            : await generateRef.current({
                runIds: targetRunIds,
                metricKeys: keys,
                style: mode,
                caption: caption.trim() || undefined,
                label: tableLabel.trim() || undefined,
                highlightBest,
                groupBySeed,
                includeSignificance,
                useSiunitx,
              });
        if (!cancelled) setLatex(res.latex);
      } catch (_err) {
        // Error notification is handled by mutation onError handler
        if (!cancelled) setLatex('');
      }
    }, 200);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, mode, caption, tableLabel, highlightBest, groupBySeed, includeSignificance, useSiunitx, allMetricKeys, chosenKeys, targetRunIds]);

  const toggleMetricKey = (key: string) => {
    const cur = getValues('chosenKeys');
    setValue('chosenKeys', cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key]);
  };

  const handleCopy = async () => {
    if (!latex || isGenerating) return;
    await copyLatex(latex);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const activeLabelRef = tableLabel.trim() || 'tab:results';
  const defaultPath = isMacros ? 'tables/experiments_macros.tex' : 'tables/results.tex';

  const handleSyncToPage = async () => {
    const vals = getValues();
    if (!effectivePageId || targetRunIds.length === 0 || isSyncingToPage) return;
    const keys = vals.chosenKeys.length > 0 ? vals.chosenKeys : allMetricKeys;
    const res =
      vals.mode === 'macros'
        ? await syncMacrosToPage({
            pageId: effectivePageId,
            runIds: targetRunIds,
            metricKeys: keys,
            targetFilePath: vals.targetFilePath.trim() || 'tables/experiments_macros.tex',
          })
        : await syncToPage({
            pageId: effectivePageId,
            targetFilePath: vals.targetFilePath.trim() || undefined,
            runIds: targetRunIds,
            metricKeys: keys,
            style: vals.mode,
            caption: vals.caption.trim() || undefined,
            label: vals.tableLabel.trim() || undefined,
            highlightBest: vals.highlightBest,
            groupBySeed: vals.groupBySeed,
            includeSignificance: vals.includeSignificance,
            useSiunitx: vals.useSiunitx,
          });
    setSyncedPageLink({
      href: buildPageHref(res.pageId, res.fileId),
      filePath: res.filePath,
    });
  };

  const toggleItems: ReadonlyArray<{
    field: 'groupBySeed' | 'includeSignificance' | 'useSiunitx' | 'highlightBest';
    label: string;
    checked: boolean;
    visible: boolean;
  }> = [
    { field: 'groupBySeed', label: 'Aggregate seeds', checked: groupBySeed, visible: !isMacros },
    { field: 'includeSignificance', label: 'p-value markers', checked: includeSignificance, visible: !isMacros && groupBySeed },
    { field: 'useSiunitx', label: 'siunitx', checked: useSiunitx, visible: !isMacros },
    { field: 'highlightBest', label: 'Highlight best', checked: highlightBest, visible: !isMacros },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onCloseAutoFocus={(e) => e.preventDefault()}
        className="w-[calc(100vw-1.5rem)] sm:w-[820px] sm:max-w-[820px] max-h-[85dvh] flex flex-col p-0 gap-0 overflow-hidden border border-border bg-background shadow-raised-200 rounded-md font-sans"
      >
        <DialogHeader className="px-5 pt-4 pb-3 border-b border-border bg-background shrink-0">
          <div className="flex items-center justify-between flex-wrap gap-2 pr-6">
            <div className="min-w-0">
              <DialogTitle className="text-14 font-semibold text-foreground tracking-tight">
                Export LaTeX
              </DialogTitle>
              <DialogDescription className="sr-only">
                Configure LaTeX table style, inline prose macros, and manuscript synchronization.
              </DialogDescription>
            </div>

            <Tabs
              value={mode}
              onValueChange={(val) => {
                const next = val as LatexExportMode;
                setValue('mode', next);
                const curPath = getValues('targetFilePath').trim();
                if (next === 'macros' && (!curPath || curPath === 'tables/results.tex')) {
                  setValue('targetFilePath', 'tables/experiments_macros.tex');
                } else if (next !== 'macros' && curPath === 'tables/experiments_macros.tex') {
                  setValue('targetFilePath', 'tables/results.tex');
                }
              }}
            >
              <TabsList aria-label="LaTeX export mode" className="h-7 p-0.5 rounded-md">
                {STYLES.map((s) => (
                  <TabsTrigger
                    key={s.id}
                    value={s.id}
                    className="h-6 px-2.5 text-12 rounded-sm shadow-none cursor-pointer"
                  >
                    {s.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </div>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 bg-background">
          <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] gap-4 items-start">
            <div className="space-y-3.5 min-w-0">
              <div className="space-y-1.5">
                <Label className="text-12 font-medium text-foreground">Metrics</Label>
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
                              ? 'border-foreground/30 bg-muted text-foreground font-medium'
                              : 'border-border bg-background text-muted-foreground hover:text-foreground',
                          )}
                        >
                          {key}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-12 text-muted-foreground">No scalar metrics recorded</p>
                )}
              </div>

              {isMacros ? (
                <p className="text-12 text-muted-foreground leading-relaxed">
                  Generates deterministic <code className="font-mono text-11">\providecommand</code> macros for inline manuscript prose so numbers stay synchronized with empirical runs.
                </p>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-3">
                    {toggleItems
                      .filter((item) => item.visible)
                      .map((item) => (
                        <label
                          key={item.field}
                          className="inline-flex items-center gap-1.5 text-12 text-foreground cursor-pointer select-none"
                        >
                          <Checkbox
                            checked={item.checked}
                            onCheckedChange={(v) => setValue(item.field, Boolean(v))}
                            className="size-3.5 border-border data-[state=checked]:border-primary"
                          />
                          <span>{item.label}</span>
                        </label>
                      ))}
                  </div>

                  <div className="space-y-2.5">
                    <div className="space-y-1">
                      <Label htmlFor="latex-caption" className="text-12 font-medium text-foreground">
                        Caption
                      </Label>
                      <Input
                        id="latex-caption"
                        placeholder="Enter table caption"
                        className="h-8 text-12 bg-background border-border rounded-md placeholder:text-muted-foreground"
                        {...register('caption')}
                      />
                    </div>

                    <div className="space-y-1">
                      <Label htmlFor="latex-label" className="text-12 font-medium text-foreground">
                        Label
                      </Label>
                      <Input
                        id="latex-label"
                        placeholder="tab:results"
                        className="h-8 text-12 font-mono bg-background border-border rounded-md placeholder:text-muted-foreground"
                        {...register('tableLabel')}
                      />
                    </div>
                  </div>
                </>
              )}

              <LatexManuscriptSyncBox
                manuscriptPages={manuscriptPages}
                selectedPageId={effectivePageId}
                onSelectPageId={(id) => setValue('selectedPageId', id)}
                targetFilePath={targetFilePath}
                onTargetFilePathChange={(p) => setValue('targetFilePath', p)}
                placeholderPath={defaultPath}
                hasSource={Boolean(latex)}
                isSyncing={isSyncingToPage}
                syncedPageLink={syncedPageLink}
                onSync={() => void handleSyncToPage()}
                onNavigateAway={() => onOpenChange(false)}
              />
            </div>

            <div className="space-y-1.5 min-w-0">
              <Label className="text-12 font-medium text-foreground">Generated Source</Label>
              <pre className="min-h-[240px] max-h-[52dvh] p-3.5 bg-muted border border-border rounded-md font-mono text-11 overflow-auto text-foreground leading-relaxed select-all">
                {targetRunIds.length === 0
                  ? '% Select runs to export LaTeX source.'
                  : latex || (isGenerating ? '% Generating LaTeX source...' : '% Ready.')}
              </pre>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between flex-wrap gap-2 px-5 py-3 border-t border-border bg-background shrink-0">
          <span className="text-11 text-muted-foreground font-mono">
            {isMacros ? `\\input{${defaultPath}}` : `\\ref{${activeLabelRef}}`}
          </span>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!latex || isGenerating}
              onClick={() => void handleCopy()}
              className="h-8 px-3 text-12 font-medium border-border bg-background text-foreground hover:bg-muted cursor-pointer rounded-md shadow-none"
            >
              {copied ? 'Copied' : 'Copy'}
            </Button>

            <Button
              type="button"
              size="sm"
              disabled={!latex || isGenerating}
              onClick={() =>
                downloadTex(
                  latex,
                  isMacros
                    ? 'experiments_macros.tex'
                    : `${activeLabelRef.replace(/[^a-z0-9_-]/gi, '-')}.tex`,
                )
              }
              className="h-8 px-3 text-12 font-medium cursor-pointer rounded-md shadow-none"
            >
              Download .tex
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
