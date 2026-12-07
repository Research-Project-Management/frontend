'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm, useWatch } from 'react-hook-form';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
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

const exportLatexSchema = z.object({
  style: z.enum(['booktabs', 'ieee', 'plain']),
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
  style: 'booktabs',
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
    isGenerating,
    syncToPage,
    isSyncingToPage,
    manuscriptPages,
    buildPageHref,
    copyLatex,
    downloadTex,
  } = useLatexExportCoordinator(spaceId, isProject, open);
  const generateRef = useRef(generateLatex);
  useEffect(() => {
    generateRef.current = generateLatex;
  }, [generateLatex]);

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
  const style = watched.style ?? 'booktabs';
  const chosenKeys = watched.chosenKeys ?? allMetricKeys;
  const caption = watched.caption ?? '';
  const tableLabel = watched.tableLabel ?? '';
  const highlightBest = watched.highlightBest ?? true;
  const groupBySeed = watched.groupBySeed ?? false;
  const includeSignificance = watched.includeSignificance ?? true;
  const useSiunitx = watched.useSiunitx ?? false;
  const effectivePageId = watched.selectedPageId || manuscriptPages[0]?.id || '';

  useEffect(() => {
    if (!open || targetRunIds.length === 0) return;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await generateRef.current({
          runIds: targetRunIds,
          metricKeys: chosenKeys.length > 0 ? chosenKeys : allMetricKeys,
          style,
          caption: caption.trim() || undefined,
          label: tableLabel.trim() || undefined,
          highlightBest,
          groupBySeed,
          includeSignificance,
          useSiunitx,
        });
        if (!cancelled) setLatex(res.latex);
      } catch (_err) {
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
    groupBySeed,
    includeSignificance,
    useSiunitx,
    allMetricKeys,
    chosenKeys,
    targetRunIds,
  ]);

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

  const handleSyncToPage = async () => {
    const vals = getValues();
    if (!effectivePageId || targetRunIds.length === 0 || isSyncingToPage) return;
    const res = await syncToPage({
      pageId: effectivePageId,
      targetFilePath: vals.targetFilePath.trim() || undefined,
      runIds: targetRunIds,
      metricKeys: vals.chosenKeys.length > 0 ? vals.chosenKeys : allMetricKeys,
      style: vals.style,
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
    { field: 'groupBySeed', label: 'Aggregate seeds', checked: groupBySeed, visible: true },
    { field: 'includeSignificance', label: 'p-value markers', checked: includeSignificance, visible: groupBySeed },
    { field: 'useSiunitx', label: 'siunitx', checked: useSiunitx, visible: true },
    { field: 'highlightBest', label: 'Highlight best', checked: highlightBest, visible: true },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onCloseAutoFocus={(e) => e.preventDefault()}
        className="w-[calc(100vw-1.5rem)] sm:w-[600px] sm:max-w-[600px] max-h-[85dvh] flex flex-col p-0 gap-0 overflow-hidden border border-border bg-background shadow-raised-200 rounded-md font-sans"
      >
        <DialogHeader className="p-4 pb-3 border-b border-border bg-background shrink-0">
          <div className="flex items-center justify-between flex-wrap gap-2 pr-6">
            <div className="min-w-0">
              <DialogTitle className="text-14 font-semibold text-foreground tracking-tight">
                Export LaTeX
              </DialogTitle>
              <DialogDescription className="sr-only">
                Configure LaTeX table style, metrics, and manuscript synchronization.
              </DialogDescription>
            </div>

            <div
              role="tablist"
              aria-label="LaTeX table style"
              className="flex items-center gap-0.5 bg-muted p-0.5 rounded-md"
            >
              {STYLES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={style === s.id}
                  onClick={() => setValue('style', s.id)}
                  className={cn(
                    'h-6 px-2.5 text-12 font-medium rounded-sm transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring',
                    style === s.id
                      ? 'bg-background text-foreground'
                      : 'text-muted-foreground hover:text-foreground',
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
              <span className="text-12 text-muted-foreground">No scalar metrics recorded</span>
            )}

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
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="col-span-2 space-y-1">
              <Label htmlFor="latex-caption" className="text-11 font-medium text-foreground">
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
              <Label htmlFor="latex-label" className="text-11 font-medium text-foreground">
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

          <pre className="p-3.5 bg-muted border border-border rounded-md font-mono text-11 overflow-x-auto max-h-[220px] text-foreground leading-relaxed select-all">
            {targetRunIds.length === 0
              ? '% Select runs to export LaTeX source.'
              : latex || (isGenerating ? '% Generating LaTeX table...' : '% Ready.')}
          </pre>

          {manuscriptPages.length > 0 && (
            <div className="rounded-md border border-border bg-muted/25 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-11 font-medium text-foreground">Sync directly to LaTeX Page</span>
                {syncedPageLink && (
                  <Link
                    href={syncedPageLink.href}
                    onClick={() => onOpenChange(false)}
                    className="inline-flex items-center gap-1 text-11 font-medium text-primary hover:underline"
                  >
                    <span>Open {syncedPageLink.filePath}</span>
                    <ArrowUpRight className="size-3 shrink-0" strokeWidth={1.5} />
                  </Link>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_170px_auto] gap-2">
                <Controller
                  control={control}
                  name="selectedPageId"
                  render={({ field }) => (
                    <Select value={field.value || effectivePageId} onValueChange={field.onChange}>
                      <SelectTrigger
                        size="sm"
                        aria-label="Target manuscript page"
                        className="text-12 bg-background border-border rounded-md cursor-pointer"
                      >
                        <SelectValue placeholder="Select manuscript page" />
                      </SelectTrigger>
                      <SelectContent
                        position="popper"
                        className="max-h-56 bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
                      >
                        {manuscriptPages.map((pg) => (
                          <SelectItem key={pg.id} value={pg.id} className="text-12 rounded-md py-1.5 px-2">
                            {pg.title || 'Untitled Manuscript'}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />

                <Input
                  placeholder="tables/results.tex"
                  aria-label="Target LaTeX file path"
                  className="h-8 text-11 font-mono bg-background border-border rounded-md"
                  {...register('targetFilePath')}
                />

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!effectivePageId || !latex || isSyncingToPage}
                  onClick={() => void handleSyncToPage()}
                  className="h-8 px-3 text-12 font-medium border-border bg-background text-foreground hover:bg-muted cursor-pointer rounded-md shadow-none shrink-0"
                >
                  {isSyncingToPage ? 'Syncing...' : 'Sync to page'}
                </Button>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between flex-wrap gap-2 p-3 border-t border-border bg-background shrink-0">
          <span className="text-11 text-muted-foreground font-mono">{`\\ref{${activeLabelRef}}`}</span>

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
              onClick={() => downloadTex(latex, `${activeLabelRef.replace(/[^a-z0-9_-]/gi, '-')}.tex`)}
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
