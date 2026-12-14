'use client';

import React, { useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { X } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/shared/components/ui/tabs';
import { cn } from '@/shared/lib/utils';
import { useSampleDiffCoordinator } from '../../../core/coordinator/evaluation.coordinator';
import type { SampleDiffCategory } from '../../../types/evaluation.types';
import type { CompareRunRow } from '../types/compare.types';

interface CompareSampleDiffPanelProps {
  spaceId: string | null;
  rows: CompareRunRow[];
  baselineRunId: string | null;
}

const VIRTUAL_SAMPLE_THRESHOLD = 30;
const SAMPLE_ROW_HEIGHT = 32;

const CATEGORY_TABS: ReadonlyArray<{
  id: SampleDiffCategory | 'all';
  label: string;
}> = [
  { id: 'all', label: 'All' },
  { id: 'regression', label: 'Regressions' },
  { id: 'improvement', label: 'Improvements' },
  { id: 'persistent_error', label: 'Persistent' },
];

export function CompareSampleDiffPanel({
  spaceId,
  rows,
  baselineRunId,
}: CompareSampleDiffPanelProps) {
  const effectiveBaseline = baselineRunId || rows[0]?.runId || null;
  const candidateOptions = rows.filter((r) => r.runId !== effectiveBaseline);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<SampleDiffCategory | 'all'>('all');
  const [sliceFilter, setSliceFilter] = useState<string>('');
  const [selectedSampleId, setSelectedSampleId] = useState<string | null>(null);
  const scrollParentRef = useRef<HTMLDivElement | null>(null);

  const effectiveCandidate =
    candidateOptions.find((r) => r.runId === selectedCandidateId)?.runId ??
    candidateOptions[0]?.runId ??
    null;

  const { diff, isLoading } = useSampleDiffCoordinator(
    spaceId,
    effectiveBaseline,
    effectiveCandidate,
    sliceFilter || undefined,
    Boolean(effectiveBaseline && effectiveCandidate),
  );

  const sliceCacheKey = `${effectiveBaseline ?? ''}:${effectiveCandidate ?? ''}`;
  const [cachedSliceState, setCachedSliceState] = useState<{
    key: string;
    slices: NonNullable<typeof diff>['sliceBreakdown'];
  }>({ key: sliceCacheKey, slices: [] });
  if (!sliceFilter && diff?.sliceBreakdown) {
    if (
      cachedSliceState.key !== sliceCacheKey ||
      cachedSliceState.slices !== diff.sliceBreakdown
    ) {
      setCachedSliceState({ key: sliceCacheKey, slices: diff.sliceBreakdown });
    }
  } else if (cachedSliceState.key !== sliceCacheKey) {
    setCachedSliceState({ key: sliceCacheKey, slices: [] });
  }
  const availableSlices =
    !sliceFilter && diff?.sliceBreakdown
      ? diff.sliceBreakdown
      : cachedSliceState.slices.length > 0
        ? cachedSliceState.slices
        : (diff?.sliceBreakdown ?? []);

  const visibleEntries =
    diff?.entries.filter(
      (e) => categoryFilter === 'all' || e.category === categoryFilter,
    ) ?? [];
  const isVirtualized = visibleEntries.length >= VIRTUAL_SAMPLE_THRESHOLD;

  const rowVirtualizer = useVirtualizer({
    count: isVirtualized ? visibleEntries.length : 0,
    getScrollElement: () => scrollParentRef.current,
    estimateSize: () => SAMPLE_ROW_HEIGHT,
    overscan: 10,
    enabled: isVirtualized,
  });

  if (!effectiveBaseline || !effectiveCandidate) return null;

  if (isLoading && !diff) {
    return (
      <section className="space-y-2">
        <Skeleton className="h-5 w-48 rounded-sm" />
        <Skeleton className="h-36 w-full rounded-md" />
      </section>
    );
  }

  if (!diff || diff.totalMatched === 0) return null;

  const virtualItems = isVirtualized ? rowVirtualizer.getVirtualItems() : [];
  const useVirtualSlice = isVirtualized && virtualItems.length > 0;
  const paddingTop = useVirtualSlice ? (virtualItems[0]?.start ?? 0) : 0;
  const totalSize = useVirtualSlice ? rowVirtualizer.getTotalSize() : 0;
  const lastVirtualItem = useVirtualSlice
    ? virtualItems[virtualItems.length - 1]
    : undefined;
  const paddingBottom =
    useVirtualSlice && lastVirtualItem
      ? Math.max(0, totalSize - lastVirtualItem.end)
      : 0;
  const renderedEntries = useVirtualSlice
    ? virtualItems
        .map((vRow) => visibleEntries[vRow.index])
        .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry))
    : isVirtualized
      ? visibleEntries.slice(0, VIRTUAL_SAMPLE_THRESHOLD)
      : visibleEntries;

  const selectedEntry =
    visibleEntries.find((e) => e.sampleId === selectedSampleId) ?? null;

  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <h3 className="text-13 font-semibold text-foreground tracking-tight">
            Sample Predictions Diff
          </h3>
          <span className="font-mono text-11 text-muted-foreground tabular-nums">
            {`+${diff.improvements} improved · −${diff.regressions} regressed · ${diff.persistentErrors} persistent`}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {candidateOptions.length > 1 && (
            <Select
              value={effectiveCandidate}
              onValueChange={(next) => {
                setSelectedCandidateId(next);
                setSliceFilter('');
                setSelectedSampleId(null);
              }}
            >
              <SelectTrigger
                size="sm"
                aria-label="Candidate run for sample diff"
                className="data-[size=sm]:h-7 w-44 text-12 bg-background border-border rounded-md cursor-pointer"
              >
                <SelectValue placeholder="Candidate run" />
              </SelectTrigger>
              <SelectContent
                position="popper"
                className="bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
              >
                {candidateOptions.map((c) => (
                  <SelectItem key={c.runId} value={c.runId} className="text-12 py-1 px-2">
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          <Tabs
            value={categoryFilter}
            onValueChange={(val) => {
              if (
                val === 'all' ||
                val === 'regression' ||
                val === 'improvement' ||
                val === 'persistent_error' ||
                val === 'both_correct'
              ) {
                setCategoryFilter(val);
              }
            }}
          >
            <TabsList aria-label="Sample diff outcome filter" className="h-7 p-0.5 rounded-md">
              {CATEGORY_TABS.map((tab) => (
                <TabsTrigger
                  key={tab.id}
                  value={tab.id}
                  className="h-6 px-2 text-11 rounded-sm shadow-none cursor-pointer"
                >
                  {tab.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </div>
      </div>

      {(availableSlices.length > 1 || Boolean(sliceFilter)) && (
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="xs"
            aria-pressed={!sliceFilter}
            onClick={() => setSliceFilter('')}
            className={cn(
              'font-mono text-11 cursor-pointer',
              !sliceFilter && 'border-foreground/30 bg-muted text-foreground font-medium',
            )}
          >
            All slices
          </Button>
          {availableSlices.map((s) => {
            const active = sliceFilter === s.slice;
            return (
              <Button
                key={s.slice}
                type="button"
                variant="outline"
                size="xs"
                aria-pressed={active}
                onClick={() => setSliceFilter(active ? '' : s.slice)}
                className={cn(
                  'font-mono text-11 tabular-nums cursor-pointer',
                  active && 'border-foreground/30 bg-muted text-foreground font-medium',
                )}
              >
                {`${s.slice} (${s.deltaAccuracy >= 0 ? '+' : ''}${(s.deltaAccuracy * 100).toFixed(1)}%)`}
              </Button>
            );
          })}
        </div>
      )}

      <div
        ref={scrollParentRef}
        className="max-h-[420px] overflow-auto rounded-md border border-border bg-background"
      >
        <table className="w-full min-w-[680px] border-collapse text-left text-12">
          <thead className="sticky top-0 z-10 border-b border-border bg-muted/95 backdrop-blur-xs text-11 text-muted-foreground select-none">
            <tr className="h-8">
              <th className="px-3 font-medium">Sample</th>
              <th className="px-3 font-medium">Slice</th>
              <th className="px-3 font-medium">Input</th>
              <th className="px-3 font-medium">Target</th>
              <th className="px-3 font-medium">Baseline</th>
              <th className="px-3 font-medium">Candidate</th>
              <th className="px-3 font-medium text-right">Shift</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {visibleEntries.length === 0 ? (
              <tr className="h-12">
                <td
                  colSpan={7}
                  className="px-3 text-center text-12 text-muted-foreground"
                >
                  No matching samples for current filter.
                </td>
              </tr>
            ) : (
              <>
                {paddingTop > 0 && (
                  <tr aria-hidden="true">
                    <td
                      colSpan={7}
                      style={{ height: `${paddingTop}px`, padding: 0, border: 0 }}
                    />
                  </tr>
                )}
                {renderedEntries.map((entry) => {
                  const isSelected = selectedEntry?.sampleId === entry.sampleId;
                  return (
                    <tr
                      key={entry.sampleId}
                      tabIndex={0}
                      aria-selected={isSelected}
                      onClick={() =>
                        setSelectedSampleId((prev) =>
                          prev === entry.sampleId ? null : entry.sampleId,
                        )
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedSampleId((prev) =>
                            prev === entry.sampleId ? null : entry.sampleId,
                          );
                        }
                      }}
                      className={cn(
                        'h-8 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary',
                        isSelected
                          ? 'bg-primary/10 ring-1 ring-inset ring-primary/30 font-medium'
                          : 'hover:bg-muted',
                      )}
                    >
                      <td className="px-3 font-mono text-11 text-foreground whitespace-nowrap">
                        {entry.sampleId}
                      </td>
                      <td className="px-3 font-mono text-11 text-muted-foreground truncate max-w-[120px]">
                        {entry.slice || '—'}
                      </td>
                      <td className="px-3 max-w-[240px] truncate text-foreground" title={entry.input}>
                        {entry.input}
                      </td>
                      <td
                        className="px-3 font-mono text-11 text-foreground max-w-[160px] truncate"
                        title={entry.target}
                      >
                        {entry.target}
                      </td>
                      <td
                        className="px-3 font-mono text-11 text-muted-foreground max-w-[160px] truncate"
                        title={entry.baselinePrediction}
                      >
                        {entry.baselinePrediction}
                      </td>
                      <td
                        className="px-3 font-mono text-11 text-foreground max-w-[160px] truncate"
                        title={entry.candidatePrediction}
                      >
                        {entry.candidatePrediction}
                      </td>
                      <td className="px-3 text-right font-mono text-11 whitespace-nowrap">
                        <span
                          className={cn(
                            entry.category === 'improvement'
                              ? 'text-success'
                              : entry.category === 'regression'
                                ? 'text-destructive'
                                : 'text-muted-foreground',
                          )}
                        >
                          {entry.category === 'improvement'
                            ? 'Fixed'
                            : entry.category === 'regression'
                              ? 'Regressed'
                              : entry.category === 'persistent_error'
                                ? 'Both wrong'
                                : 'Both right'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
                {paddingBottom > 0 && (
                  <tr aria-hidden="true">
                    <td
                      colSpan={7}
                      style={{ height: `${paddingBottom}px`, padding: 0, border: 0 }}
                    />
                  </tr>
                )}
              </>
            )}
          </tbody>
        </table>
      </div>

      {selectedEntry && (
        <div className="rounded-md border border-border bg-canvas p-3.5 space-y-3 text-12 select-text">
          <div className="flex items-center justify-between gap-2 select-none">
            <span className="font-mono text-11 font-medium text-foreground">
              Sample {selectedEntry.sampleId}
              {selectedEntry.slice ? ` · [${selectedEntry.slice}]` : ''}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => setSelectedSampleId(null)}
              aria-label="Close sample comparison"
              className="text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X className="size-3.5 shrink-0" strokeWidth={1.5} />
            </Button>
          </div>
          <div className="space-y-1">
            <div className="text-11 font-medium text-muted-foreground">Input</div>
            <div className="rounded-md border border-border bg-background p-2.5 text-foreground whitespace-pre-wrap break-words leading-relaxed">
              {selectedEntry.input}
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            <div className="space-y-1 min-w-0">
              <div className="text-11 font-medium text-muted-foreground">Target (Ground Truth)</div>
              <div className="rounded-md border border-border bg-background p-2.5 font-mono text-11 text-foreground whitespace-pre-wrap break-words">
                {selectedEntry.target}
              </div>
            </div>
            <div className="space-y-1 min-w-0">
              <div className="text-11 font-medium text-muted-foreground">Baseline Output</div>
              <div className="rounded-md border border-border bg-background p-2.5 font-mono text-11 text-muted-foreground whitespace-pre-wrap break-words">
                {selectedEntry.baselinePrediction}
              </div>
            </div>
            <div className="space-y-1 min-w-0">
              <div className="text-11 font-medium text-muted-foreground">Candidate Output</div>
              <div className="rounded-md border border-border bg-background p-2.5 font-mono text-11 text-foreground whitespace-pre-wrap break-words">
                {selectedEntry.candidatePrediction}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
