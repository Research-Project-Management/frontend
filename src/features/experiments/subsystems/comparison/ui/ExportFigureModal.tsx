'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Loader2 } from 'lucide-react';
import { z } from 'zod';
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

const exportFigureSchema = z.object({
  metricKey: z.string().trim().min(1, 'Metric key is required.'),
  format: z.enum(['pgfplots', 'svg']),
  groupBySeed: z.boolean(),
  caption: z.string(),
  label: z.string(),
  selectedPageId: z.string(),
  targetPath: z.string(),
});

type ExportFigureFormValues = z.infer<typeof exportFigureSchema>;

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
    experimentPages,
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

  const [previewCode, setPreviewCode] = useState('');
  const [actionErr, setActionErr] = useState<string | null>(null);
  const [prevOpen, setPrevOpen] = useState(open);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (!open) {
      setPreviewCode('');
      setActionErr(null);
    }
  }

  const { register, control, reset, getValues, setValue } =
    useForm<ExportFigureFormValues>({
      resolver: zodResolver(exportFigureSchema),
      defaultValues: {
        metricKey: '',
        format: 'pgfplots',
        groupBySeed: true,
        caption: '',
        label: 'fig:convergence',
        selectedPageId: '',
        targetPath: 'figures/convergence.tex',
      },
    });

  const wasOpenRef = useRef(false);
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      const initialMetric = defaultMetricKey?.trim() || availableMetrics[0] || '';
      const slug = initialMetric
        ? initialMetric.replace(/[^a-zA-Z0-9_-]+/g, '_')
        : 'figure';
      reset({
        metricKey: initialMetric,
        format: 'pgfplots',
        groupBySeed: true,
        caption: initialMetric ? `Convergence curve for ${initialMetric}.` : '',
        label: `fig:${slug}`,
        selectedPageId: experimentPages[0]?.id ?? '',
        targetPath: `figures/${slug}.tex`,
      });
    }
    wasOpenRef.current = open;
  }, [open, defaultMetricKey, availableMetrics, experimentPages, reset]);

  const watchedMetricKey = useWatch({ control, name: 'metricKey' });
  const watchedFormat = useWatch({ control, name: 'format' });
  const watchedGroupBySeed = useWatch({ control, name: 'groupBySeed' });
  const watchedPageId = useWatch({ control, name: 'selectedPageId' });
  const watchedTargetPath = useWatch({ control, name: 'targetPath' });
  const effectivePageId = watchedPageId || experimentPages[0]?.id || '';

  const handleFormatChange = (next: FigureExportFormat) => {
    setValue('format', next);
    setPreviewCode('');
    const curPath = getValues('targetPath');
    setValue(
      'targetPath',
      curPath.replace(/\.(tex|svg)$/i, '') + (next === 'svg' ? '.svg' : '.tex'),
    );
  };

  const handleGenerate = async () => {
    const vals = getValues();
    if (!vals.metricKey.trim() || selectedRuns.length === 0) return;
    setActionErr(null);
    try {
      const res = await exportFigure({
        runIds: selectedRuns.map((r) => r.id),
        metricKey: vals.metricKey.trim(),
        format: vals.format,
        caption: vals.caption.trim() || undefined,
        label: vals.label.trim() || undefined,
        groupBySeed: vals.groupBySeed,
      });
      setPreviewCode(res.content);
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'Failed to generate figure');
    }
  };

  const handleSyncToPage = async () => {
    const vals = getValues();
    if (!effectivePageId || !vals.metricKey.trim() || selectedRuns.length === 0) return;
    setActionErr(null);
    try {
      const res = await syncFigureToPage({
        pageId: effectivePageId,
        targetFilePath: vals.targetPath.trim() || undefined,
        runIds: selectedRuns.map((r) => r.id),
        metricKey: vals.metricKey.trim(),
        format: vals.format,
        caption: vals.caption.trim() || undefined,
        label: vals.label.trim() || undefined,
        groupBySeed: vals.groupBySeed,
      });
      setPreviewCode(res.content);
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'Failed to sync figure to page');
    }
  };

  const ext = watchedFormat === 'svg' ? 'svg' : 'tex';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onCloseAutoFocus={(e) => e.preventDefault()}
        className="sm:max-w-[560px] max-h-[88dvh] p-0 gap-0 flex flex-col overflow-hidden bg-background border border-border shadow-raised-200 rounded-md"
      >
        <DialogHeader className="px-5 pt-4 pb-2 bg-background shrink-0">
          <DialogTitle className="text-14 font-semibold text-foreground tracking-tight">
            Export Figure
          </DialogTitle>
          <DialogDescription className="sr-only">
            Generate PGFPlots or SVG convergence curves from selected experiment runs.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-4 text-12">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="fig-metric-key" className="text-12 font-medium text-foreground">
                Metric
              </Label>
              <Input
                id="fig-metric-key"
                placeholder="Metric name"
                className="h-8 text-12 font-mono bg-background border-border rounded-md"
                {...register('metricKey')}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fig-format" className="text-12 font-medium text-foreground">
                Format
              </Label>
              <Select
                value={watchedFormat}
                onValueChange={(v) => {
                  if (v === 'pgfplots' || v === 'svg') {
                    handleFormatChange(v);
                  }
                }}
              >
                <SelectTrigger
                  id="fig-format"
                  size="sm"
                  className="w-full text-12 bg-background border-border rounded-md cursor-pointer"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent
                  position="popper"
                  className="bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
                >
                  <SelectItem value="pgfplots" className="text-12 rounded-md py-1.5 px-2">
                    PGFPlots (.tex)
                  </SelectItem>
                  <SelectItem value="svg" className="text-12 rounded-md py-1.5 px-2">
                    SVG (.svg)
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="fig-caption" className="text-12 font-medium text-foreground">
                Caption
              </Label>
              <Input
                id="fig-caption"
                placeholder="Enter figure caption"
                className="h-8 text-12 bg-background border-border rounded-md"
                {...register('caption')}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fig-label" className="text-12 font-medium text-foreground">
                Label
              </Label>
              <Input
                id="fig-label"
                placeholder="fig:curve"
                className="h-8 text-12 font-mono bg-background border-border rounded-md"
                {...register('label')}
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-12 text-foreground cursor-pointer select-none">
            <Checkbox
              checked={watchedGroupBySeed}
              onCheckedChange={(v) => setValue('groupBySeed', Boolean(v))}
              className="size-3.5 border-border data-[state=checked]:border-primary"
            />
            <span>Aggregate seeds (±1σ band)</span>
          </label>

          {experimentPages.length > 0 && (
            <div className="rounded-md border border-border bg-muted/25 p-3 space-y-2">
              <span className="text-12 font-medium text-foreground">
                Sync to LaTeX Page
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_160px_auto] items-center gap-2">
                <Controller
                  control={control}
                  name="selectedPageId"
                  render={({ field }) => (
                    <Select
                      value={field.value || effectivePageId}
                      onValueChange={field.onChange}
                    >
                      <SelectTrigger
                        size="sm"
                        aria-label="Target page"
                        className="w-full min-w-0 text-12 bg-background border-border rounded-md cursor-pointer"
                      >
                        <SelectValue placeholder="Select page" />
                      </SelectTrigger>
                      <SelectContent
                        position="popper"
                        className="w-[var(--radix-select-trigger-width)] max-w-[min(24rem,calc(100vw-2rem))] max-h-56 bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
                      >
                        {experimentPages.map((pg) => (
                          <SelectItem
                            key={pg.id}
                            value={pg.id}
                            className="text-12 rounded-md py-1.5 px-2"
                          >
                            {pg.title || 'Untitled'}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />

                <Input
                  placeholder="figures/curve.tex"
                  aria-label="Target figure file path"
                  className="h-8 text-11 font-mono bg-background border-border rounded-md"
                  {...register('targetPath')}
                />

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!effectivePageId || isSyncingFigure}
                  onClick={() => void handleSyncToPage()}
                  className="h-8 px-3 text-12 font-medium rounded-md shadow-none cursor-pointer"
                >
                  {isSyncingFigure ? 'Syncing...' : 'Sync'}
                </Button>
              </div>
            </div>
          )}

          {actionErr && (
            <p role="alert" className="text-12 text-destructive">
              {actionErr}
            </p>
          )}

          {previewCode && (
            <pre className="max-h-80 overflow-auto rounded-md border border-border bg-muted p-3 font-mono text-11 text-foreground whitespace-pre-wrap select-all">
              {previewCode}
            </pre>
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

          {previewCode && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                downloadFigureFile(
                  previewCode,
                  watchedTargetPath.split('/').pop() || `figure.${ext}`,
                  watchedFormat,
                )
              }
              className="h-8 px-3 text-13 font-medium rounded-md shadow-none cursor-pointer"
            >
              Download .{ext}
            </Button>
          )}

          <Button
            type="button"
            size="sm"
            disabled={isExportingFigure || !watchedMetricKey.trim()}
            onClick={() => void handleGenerate()}
            className="h-8 px-3 text-13 font-medium rounded-md shadow-none cursor-pointer gap-1.5"
          >
            {isExportingFigure && <Loader2 className="size-3.5 animate-spin" />}
            {isExportingFigure ? 'Generating...' : 'Generate'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
