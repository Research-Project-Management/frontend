'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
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

  const [style, setStyle] = useState<LatexFormatStyle>('booktabs');
  const [chosenKeys, setChosenKeys] = useState<string[]>([]);
  const [caption, setCaption] = useState('');
  const [tableLabel, setTableLabel] = useState('');
  const [highlightBest, setHighlightBest] = useState(true);
  const [groupBySeed, setGroupBySeed] = useState(false);
  const [includeSignificance, setIncludeSignificance] = useState(true);
  const [useSiunitx, setUseSiunitx] = useState(false);
  const [latex, setLatex] = useState('');
  const [copied, setCopied] = useState(false);
  const [selectedPageId, setSelectedPageId] = useState<string>('');
  const [targetFilePath, setTargetFilePath] = useState<string>('tables/results.tex');
  const [syncedPageLink, setSyncedPageLink] = useState<{ href: string; filePath: string } | null>(
    null,
  );

  useEffect(() => {
    if (!open) return;
    setChosenKeys(allMetricKeys);
    setCopied(false);
    setSyncedPageLink(null);
  }, [open, allMetricKeys]);

  useEffect(() => {
    if (!selectedPageId && manuscriptPages.length > 0) {
      setSelectedPageId(manuscriptPages[0].id);
    }
  }, [manuscriptPages, selectedPageId]);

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
        groupBySeed,
        includeSignificance,
        useSiunitx,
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
    groupBySeed,
    includeSignificance,
    useSiunitx,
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

  const handleSyncToPage = async () => {
    if (!selectedPageId || targetRunIds.length === 0 || isSyncingToPage) return;
    const res = await syncToPage({
      pageId: selectedPageId,
      targetFilePath: targetFilePath.trim() || undefined,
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
    setSyncedPageLink({
      href: buildPageHref(res.pageId, res.fileId),
      filePath: res.filePath,
    });
  };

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
              <label className="inline-flex items-center gap-1.5 text-12 text-foreground cursor-pointer select-none">
                <Checkbox
                  checked={groupBySeed}
                  onCheckedChange={(v) => setGroupBySeed(Boolean(v))}
                  className="size-3.5 border-border data-[state=checked]:border-primary"
                />
                <span>Group seeds (mean ± std)</span>
              </label>
              {groupBySeed && (
                <label className="inline-flex items-center gap-1.5 text-12 text-foreground cursor-pointer select-none">
                  <Checkbox
                    checked={includeSignificance}
                    onCheckedChange={(v) => setIncludeSignificance(Boolean(v))}
                    className="size-3.5 border-border data-[state=checked]:border-primary"
                  />
                  <span>p-value markers</span>
                </label>
              )}
              <label className="inline-flex items-center gap-1.5 text-12 text-foreground cursor-pointer select-none">
                <Checkbox
                  checked={useSiunitx}
                  onCheckedChange={(v) => setUseSiunitx(Boolean(v))}
                  className="size-3.5 border-border data-[state=checked]:border-primary"
                />
                <span>siunitx</span>
              </label>
              <label className="inline-flex items-center gap-1.5 text-12 text-foreground cursor-pointer select-none">
                <Checkbox
                  checked={highlightBest}
                  onCheckedChange={(v) => setHighlightBest(Boolean(v))}
                  className="size-3.5 border-border data-[state=checked]:border-primary"
                />
                <span>Highlight best</span>
              </label>
            </div>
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

          <pre className="p-3.5 bg-muted border border-border rounded-md font-mono text-11 overflow-x-auto max-h-[220px] text-foreground leading-relaxed select-all">
            {targetRunIds.length === 0
              ? '% Select runs to export LaTeX source.'
              : latex || (isGenerating ? '% Generating LaTeX table...' : '% Ready.')}
          </pre>

          {manuscriptPages.length > 0 && (
            <div className="rounded-md border border-border bg-muted/25 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-11 font-medium text-foreground">
                  Sync directly to LaTeX Page
                </span>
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
                <Select value={selectedPageId} onValueChange={setSelectedPageId}>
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

                <Input
                  value={targetFilePath}
                  onChange={(e) => setTargetFilePath(e.target.value)}
                  placeholder="tables/results.tex"
                  aria-label="Target LaTeX file path"
                  className="h-8 text-11 font-mono bg-background border-border rounded-md"
                />

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!selectedPageId || !latex || isSyncingToPage}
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
          <span className="text-11 text-muted-foreground font-mono">
            {`\\ref{${activeLabelRef}}`}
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
