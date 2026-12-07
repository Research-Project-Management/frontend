'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Download, Send } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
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
import type { ExperimentRunItem } from '../../../types/run.types';
import { useFigureExportCoordinator } from '../core/compare.coordinator';
import type { FigureExportFormat } from '../types/compare.types';

interface ExportFigureModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  spaceId: string | null;
  isProject?: boolean;
  runs: ExperimentRunItem[];
  targetRunIds: string[];
  defaultMetricKey?: string;
}

export function ExportFigureModal({
  open,
  onOpenChange,
  spaceId,
  isProject = false,
  runs,
  targetRunIds,
  defaultMetricKey,
}: ExportFigureModalProps) {
  const {
    exportFigure,
    isExportingFigure,
    syncFigureToPage,
    isSyncingFigure,
    manuscriptPages,
    downloadFigureFile,
  } = useFigureExportCoordinator(spaceId, isProject, open);

  const selectedRuns = useMemo(() => {
    const idSet = new Set(targetRunIds);
    const matches = runs.filter((r) => idSet.has(r.id));
    return matches.length > 0 ? matches : runs.slice(0, 4);
  }, [runs, targetRunIds]);

  const availableMetrics = useMemo(() => {
    const keys = new Set<string>();
    for (const r of selectedRuns) {
      for (const k of Object.keys(r.summaryMetrics ?? {})) keys.add(k);
    }
    return Array.from(keys);
  }, [selectedRuns]);

  const [metricKey, setMetricKey] = useState('');
  const [format, setFormat] = useState<FigureExportFormat>('pgfplots');
  const [groupBySeed, setGroupBySeed] = useState(true);
  const [caption, setCaption] = useState('');
  const [label, setLabel] = useState('fig:convergence');
  const [selectedPageId, setSelectedPageId] = useState('');
  const [targetPath, setTargetPath] = useState('figures/convergence.tex');
  const [previewCode, setPreviewCode] = useState('');

  useEffect(() => {
    if (!open) return;
    const initialMetric = defaultMetricKey || availableMetrics[0] || 'loss';
    setMetricKey(initialMetric);
    setFormat('pgfplots');
    setGroupBySeed(true);
    setCaption(`Convergence curve for ${initialMetric}.`);
    setLabel(`fig:${initialMetric.replace(/[^a-zA-Z0-9_-]+/g, '_')}`);
    setTargetPath(`figures/${initialMetric.replace(/[^a-zA-Z0-9_-]+/g, '_')}.tex`);
    setPreviewCode('');
  }, [open, defaultMetricKey, availableMetrics]);

  useEffect(() => {
    if (!selectedPageId && manuscriptPages.length > 0) {
      setSelectedPageId(manuscriptPages[0].id);
    }
  }, [manuscriptPages, selectedPageId]);

  const handleFormatChange = (next: FigureExportFormat) => {
    setFormat(next);
    setTargetPath((prev) =>
      prev.replace(/\.(tex|svg)$/i, '') + (next === 'svg' ? '.svg' : '.tex'),
    );
  };

  const handleGenerate = async () => {
    if (!metricKey.trim() || selectedRuns.length === 0) return;
    const res = await exportFigure({
      runIds: selectedRuns.map((r) => r.id),
      metricKey: metricKey.trim(),
      format,
      caption: caption.trim() || undefined,
      label: label.trim() || undefined,
      groupBySeed,
    });
    setPreviewCode(res.content);
  };

  const handleSyncToPage = async () => {
    if (!selectedPageId || !metricKey.trim() || selectedRuns.length === 0) return;
    const res = await syncFigureToPage({
      pageId: selectedPageId,
      targetFilePath: targetPath.trim() || undefined,
      runIds: selectedRuns.map((r) => r.id),
      metricKey: metricKey.trim(),
      format,
      caption: caption.trim() || undefined,
      label: label.trim() || undefined,
      groupBySeed,
    });
    setPreviewCode(res.content);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[600px] max-h-[88dvh] overflow-y-auto p-6 bg-background border border-border shadow-raised-200 rounded-md">
        <DialogHeader>
          <DialogTitle className="text-14 font-semibold text-foreground tracking-tight">
            Export &amp; Sync Living Manuscript Figure
          </DialogTitle>
          <DialogDescription className="text-12 text-muted-foreground">
            Generate publication PGFPlots (.tex) or vector (.svg) curves from{' '}
            {selectedRuns.length} run(s) with provenance drift tracking.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3.5 text-12">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-11 font-medium text-foreground">Metric Key</Label>
              <Input
                value={metricKey}
                onChange={(e) => setMetricKey(e.target.value)}
                placeholder="loss"
                className="h-8 text-12 font-mono bg-background border-border rounded-md"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-11 font-medium text-foreground">Figure Format</Label>
              <Select
                value={format}
                onValueChange={(v) => handleFormatChange(v as FigureExportFormat)}
              >
                <SelectTrigger className="h-8 text-12 bg-background border-border rounded-md cursor-pointer">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent
                  position="popper"
                  className="bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
                >
                  <SelectItem value="pgfplots" className="text-12 py-1.5 px-2">
                    PGFPlots (.tex — native LaTeX font)
                  </SelectItem>
                  <SelectItem value="svg" className="text-12 py-1.5 px-2">
                    Vector SVG (.svg)
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-11 font-medium text-foreground">Caption</Label>
              <Input
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Training curve..."
                className="h-8 text-12 bg-background border-border rounded-md"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-11 font-medium text-foreground">Label</Label>
              <Input
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="fig:curve"
                className="h-8 text-12 font-mono bg-background border-border rounded-md"
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-12 text-foreground cursor-pointer">
            <Checkbox
              checked={groupBySeed}
              onCheckedChange={(v) => setGroupBySeed(Boolean(v))}
              className="size-3.5 border-border"
            />
            <span>Aggregate multi-seed runs with shaded ±1σ confidence band</span>
          </label>

          {manuscriptPages.length > 0 && (
            <div className="rounded-md border border-border bg-muted/20 p-3 space-y-2">
              <span className="text-11 font-medium text-foreground">
                Sync Directly to Pages Manuscript
              </span>
              <div className="grid grid-cols-[1fr_1fr_auto] items-center gap-2">
                <Select value={selectedPageId} onValueChange={setSelectedPageId}>
                  <SelectTrigger className="h-8 text-12 bg-background border-border rounded-md cursor-pointer">
                    <SelectValue placeholder="Select manuscript" />
                  </SelectTrigger>
                  <SelectContent
                    position="popper"
                    className="bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
                  >
                    {manuscriptPages.map((pg) => (
                      <SelectItem key={pg.id} value={pg.id} className="text-12 py-1 px-2">
                        {pg.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Input
                  value={targetPath}
                  onChange={(e) => setTargetPath(e.target.value)}
                  placeholder="figures/curve.tex"
                  className="h-8 text-11 font-mono bg-background border-border rounded-md"
                />

                <Button
                  type="button"
                  size="sm"
                  disabled={!selectedPageId || isSyncingFigure}
                  onClick={() => void handleSyncToPage()}
                  className="h-8 px-3 text-12 font-medium rounded-md shadow-none cursor-pointer gap-1.5"
                >
                  <Send className="size-3.5" strokeWidth={1.5} />
                  <span>{isSyncingFigure ? 'Syncing...' : 'Sync'}</span>
                </Button>
              </div>
            </div>
          )}

          {previewCode && (
            <pre className="max-h-48 overflow-auto rounded-md border border-border bg-muted/30 p-3 font-mono text-11 text-foreground whitespace-pre-wrap">
              {previewCode}
            </pre>
          )}
        </div>

        <DialogFooter className="flex items-center justify-between gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isExportingFigure}
            onClick={() => void handleGenerate()}
            className="h-8 px-3 text-12 font-medium rounded-md shadow-none cursor-pointer"
          >
            {isExportingFigure ? 'Generating...' : 'Preview Figure Code'}
          </Button>

          <div className="flex items-center gap-2">
            {previewCode && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  downloadFigureFile(
                    previewCode,
                    targetPath.split('/').pop() ||
                      (format === 'svg' ? 'figure.svg' : 'figure.tex'),
                    format,
                  )
                }
                className="h-8 px-3 text-12 font-medium rounded-md shadow-none cursor-pointer gap-1.5"
              >
                <Download className="size-3.5" strokeWidth={1.5} />
                <span>Download .{format === 'svg' ? 'svg' : 'tex'}</span>
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="h-8 px-3 text-12 rounded-md cursor-pointer"
            >
              Close
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
