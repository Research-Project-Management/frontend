'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';
import { Check, Copy, Download, SlidersHorizontal } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import type { ExperimentRunItem } from '../../../types/run.types';
import { useLatexExportCoordinator } from '../core/compare.coordinator';
import { collectMetricKeys } from '../core/compare.vm';
import type { CompareMetricDirection } from '../types/compare.types';
import {
  BASE_LATEX_DEFAULTS,
  EXPORT_MODES,
  exportLatexSchema,
  ExportLatexOptionsPanel,
  type ExportLatexFormValues,
  type LatexExportMode,
} from './ExportLatexOptionsPanel';
import { LatexPageSyncBox } from './LatexPageSyncBox';

interface ExportLatexModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  spaceId: string | null;
  isProject?: boolean;
  runs: ExperimentRunItem[];
  targetRunIds: string[];
  metricDirections?: Record<string, CompareMetricDirection>;
}

export function ExportLatexModal({
  open,
  onOpenChange,
  spaceId,
  isProject = false,
  runs,
  targetRunIds,
  metricDirections,
}: ExportLatexModalProps) {
  const {
    generateLatex,
    generateMacros,
    isGenerating,
    syncToPage,
    syncMacrosToPage,
    isSyncingToPage,
    experimentPages,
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
  const [showOptions, setShowOptions] = useState(false);
  const [syncedPageLink, setSyncedPageLink] = useState<{ href: string; filePath: string } | null>(null);
  const [syncErr, setSyncErr] = useState<string | null>(null);
  const [prevOpen, setPrevOpen] = useState(open);
  const copiedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
        copiedTimerRef.current = null;
      }
    };
  }, []);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (!open) {
      setLatex('');
      setCopied(false);
      setShowOptions(false);
      setSyncedPageLink(null);
      setSyncErr(null);
    }
  }

  const { register, control, reset, getValues, setValue } = useForm<ExportLatexFormValues>({
    resolver: zodResolver(exportLatexSchema),
    defaultValues: BASE_LATEX_DEFAULTS,
  });

  const wasOpenRef = useRef(false);
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      reset({
        ...BASE_LATEX_DEFAULTS,
        chosenKeys: allMetricKeys,
        selectedPageId: experimentPages[0]?.id ?? '',
      });
    }
    wasOpenRef.current = open;
  }, [open, allMetricKeys, experimentPages, reset]);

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
  const effectivePageId = watched.selectedPageId || experimentPages[0]?.id || '';

  useEffect(() => {
    if (!open || targetRunIds.length === 0) return undefined;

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
                metricDirections,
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
  }, [open, mode, caption, tableLabel, highlightBest, groupBySeed, includeSignificance, useSiunitx, allMetricKeys, chosenKeys, targetRunIds, metricDirections]);

  const toggleMetricKey = (key: string) => {
    const cur = getValues('chosenKeys');
    if (cur.includes(key) && cur.length <= 1) return;
    setValue('chosenKeys', cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key]);
  };

  const handleCopy = async () => {
    if (!latex || isGenerating) return;
    const ok = await copyLatex(latex);
    if (ok) {
      setCopied(true);
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
      copiedTimerRef.current = window.setTimeout(() => {
        copiedTimerRef.current = null;
        setCopied(false);
      }, 1800);
    }
  };

  const activeLabelRef = tableLabel.trim() || 'tab:results';
  const defaultPath = isMacros ? 'tables/experiments_macros.tex' : 'tables/results.tex';

  const handleSyncToPage = async () => {
    const vals = getValues();
    if (!effectivePageId || targetRunIds.length === 0 || isSyncingToPage) return;
    const keys = vals.chosenKeys.length > 0 ? vals.chosenKeys : allMetricKeys;
    setSyncErr(null);
    try {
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
              metricDirections,
            });
      setSyncedPageLink({
        href: buildPageHref(res.pageId, res.fileId),
        filePath: res.filePath,
      });
    } catch (err) {
      setSyncErr(err instanceof Error ? err.message : 'Failed to sync LaTeX to page');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onCloseAutoFocus={(e) => e.preventDefault()}
        className="w-[calc(100vw-1.5rem)] sm:w-[600px] sm:max-w-[600px] max-h-[86dvh] flex flex-col p-0 gap-0 overflow-hidden border border-border bg-background shadow-raised-200 rounded-md font-sans"
      >
        <DialogHeader className="px-5 pt-4 pb-2 bg-background shrink-0">
          <DialogTitle className="flex items-center gap-2 text-14 font-semibold text-foreground tracking-tight">
            <span>Export LaTeX</span>
            <span className="text-12 font-normal text-muted-foreground">
              {targetRunIds.length} {targetRunIds.length === 1 ? 'run' : 'runs'}
            </span>
          </DialogTitle>
          <DialogDescription className="sr-only">
            Configure LaTeX table style, inline prose macros, and page synchronization.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-y-auto px-5 pt-2 pb-5 space-y-3 bg-background">
          <div className="flex items-center justify-between gap-2">
            <Select
              value={mode}
              onValueChange={(val) => {
                if (val !== 'booktabs' && val !== 'ieee' && val !== 'plain' && val !== 'macros') {
                  return;
                }
                const next: LatexExportMode = val;
                setValue('mode', next);
                const curPath = getValues('targetFilePath').trim();
                if (next === 'macros' && (!curPath || curPath === 'tables/results.tex')) {
                  setValue('targetFilePath', 'tables/experiments_macros.tex');
                } else if (next !== 'macros' && curPath === 'tables/experiments_macros.tex') {
                  setValue('targetFilePath', 'tables/results.tex');
                }
              }}
            >
              <SelectTrigger
                aria-label="Export format"
                className="w-[160px] h-8 text-12 bg-background border-border rounded-md cursor-pointer"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent
                position="popper"
                className="bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
              >
                {EXPORT_MODES.map((m) => (
                  <SelectItem
                    key={m.id}
                    value={m.id}
                    className="text-12 rounded-md py-1.5 px-2"
                  >
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <div className="flex items-center gap-1">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    onClick={() => setShowOptions((v) => !v)}
                    aria-label="Options"
                    aria-expanded={showOptions}
                    className={cn(
                      'size-6 cursor-pointer',
                      showOptions
                        ? 'bg-muted text-foreground'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <SlidersHorizontal className="size-3.5" strokeWidth={1.5} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom" sideOffset={6}>
                  Options
                </TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    disabled={!latex || isGenerating}
                    onClick={() => void handleCopy()}
                    aria-label={copied ? 'Copied' : 'Copy LaTeX'}
                    className="size-6 text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    {copied ? (
                      <Check className="size-3.5" strokeWidth={1.75} />
                    ) : (
                      <Copy className="size-3.5" strokeWidth={1.5} />
                    )}
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom" sideOffset={6}>
                  {copied ? 'Copied' : 'Copy LaTeX'}
                </TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    disabled={!latex || isGenerating}
                    onClick={() =>
                      downloadTex(
                        latex,
                        isMacros
                          ? 'experiments_macros.tex'
                          : `${activeLabelRef.replace(/[^a-z0-9_-]/gi, '-')}.tex`,
                      )
                    }
                    aria-label="Download .tex"
                    className="size-6 text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <Download className="size-3.5" strokeWidth={1.5} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom" sideOffset={6}>
                  Download .tex
                </TooltipContent>
              </Tooltip>
            </div>
          </div>

          {showOptions && (
            <ExportLatexOptionsPanel
              allMetricKeys={allMetricKeys}
              chosenKeys={chosenKeys}
              onToggleMetricKey={toggleMetricKey}
              isMacros={isMacros}
              groupBySeed={groupBySeed}
              includeSignificance={includeSignificance}
              useSiunitx={useSiunitx}
              highlightBest={highlightBest}
              onToggleOption={(field, value) => setValue(field, value)}
              register={register}
            />
          )}

          <pre className="min-h-[210px] max-h-[40dvh] p-3.5 bg-muted/50 border border-border rounded-md font-mono text-11 overflow-auto text-foreground leading-relaxed select-all">
            {targetRunIds.length === 0
              ? '% Select runs to export LaTeX source.'
              : latex || (isGenerating ? '% Generating LaTeX source...' : '% Ready.')}
          </pre>

          <LatexPageSyncBox
            pages={experimentPages}
            selectedPageId={effectivePageId}
            onSelectPageId={(id) => setValue('selectedPageId', id)}
            targetFilePath={targetFilePath}
            onTargetFilePathChange={(p) => setValue('targetFilePath', p)}
            placeholderPath={defaultPath}
            hasSource={Boolean(latex && !isGenerating)}
            isSyncing={isSyncingToPage}
            syncedPageLink={syncedPageLink}
            onSync={() => void handleSyncToPage()}
            onNavigateAway={() => onOpenChange(false)}
          />
          {syncErr && (
            <p role="alert" className="text-12 text-destructive">
              {syncErr}
            </p>
          )}
        </div>

        <DialogFooter className="px-5 pt-2 pb-4 bg-background shrink-0 flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="h-8 px-3 text-13 font-medium rounded-md cursor-pointer"
          >
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
