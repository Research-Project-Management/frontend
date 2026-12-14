'use client';

import React, { useMemo, useState } from 'react';
import { Award, Check, Flag, Search, X } from 'lucide-react';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/shared/components/ui/popover';
import { cn } from '@/shared/lib/utils';
import { useExperimentsUIStore } from '../../../core/store/ui.store';
import type { ExperimentRunItem } from '../../../types/run.types';
import { RunStatusGlyph } from '../../../ui/runs/RunStatusGlyph';

interface CompareRunTrayProps {
  availableRuns: ExperimentRunItem[];
  comparedIds: string[];
}

export function CompareRunTray({ availableRuns, comparedIds }: CompareRunTrayProps) {
  const toggleCompareRun = useExperimentsUIStore((s) => s.toggleCompareRun);
  const removeCompareRun = useExperimentsUIStore((s) => s.removeCompareRun);
  const [pickerQuery, setPickerQuery] = useState('');

  const runById = useMemo(() => {
    const map = new Map<string, ExperimentRunItem>();
    for (const run of availableRuns) {
      map.set(run.id, run);
    }
    return map;
  }, [availableRuns]);

  const comparedRuns = useMemo(
    () =>
      comparedIds.map((id) => ({
        id,
        run: runById.get(id) ?? null,
      })),
    [comparedIds, runById],
  );

  const filteredCandidates = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    if (!q) return availableRuns;
    return availableRuns.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        (r.experiment?.name ?? '').toLowerCase().includes(q) ||
        (r.device ?? '').toLowerCase().includes(q),
    );
  }, [availableRuns, pickerQuery]);

  const comparedSet = useMemo(() => new Set(comparedIds), [comparedIds]);

  return (
    <div
      role="region"
      aria-label="Compared runs selection"
      className="shrink-0 border-b border-border bg-muted/15 px-4 py-2 flex items-center justify-between flex-wrap gap-2 select-none"
    >
      <div className="flex items-center flex-wrap gap-1.5 min-w-0">
        <span className="text-12 font-medium text-foreground mr-1 whitespace-nowrap">
          Comparing (<span className="font-mono tabular-nums">{comparedIds.length}</span>)
        </span>

        {comparedRuns.map(({ id, run }) => {
          const label = run?.name ?? id.slice(0, 8);
          return (
            <Badge
              key={id}
              variant="secondary"
              className="h-6 pl-2 pr-1 gap-1.5 rounded-md font-normal text-12 text-foreground max-w-[220px]"
            >
              <span title={label} className="truncate">
                {label}
              </span>
              {run?.isBaseline && (
                <Flag className="size-3 text-muted-foreground shrink-0" strokeWidth={1.5} />
              )}
              {run?.isSota && (
                <Award className="size-3 text-muted-foreground shrink-0" strokeWidth={1.5} />
              )}
              <button
                type="button"
                onClick={() => removeCompareRun(id)}
                aria-label={`Remove ${label} from comparison`}
                className="inline-flex size-4 items-center justify-center rounded-xs text-muted-foreground hover:bg-background hover:text-foreground cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring shrink-0"
              >
                <X className="size-3 shrink-0" strokeWidth={1.5} />
              </button>
            </Badge>
          );
        })}

        <Popover>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="xs"
              className="h-6 px-2 text-12 font-medium rounded-md shadow-none cursor-pointer"
            >
              <span>Add runs</span>
            </Button>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            sideOffset={6}
            className="w-80 p-0 rounded-md border border-border bg-popover text-popover-foreground shadow-raised-200 overflow-hidden"
          >
            <div className="p-2 border-b border-border">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground"
                  strokeWidth={1.5}
                />
                <Input
                  value={pickerQuery}
                  onChange={(e) => setPickerQuery(e.target.value)}
                  placeholder="Search runs or groups..."
                  aria-label="Search runs to compare"
                  className="h-8 pl-8 text-12 bg-background border-border rounded-md"
                />
              </div>
            </div>
            <div
              role="group"
              aria-label="Available runs to compare"
              className="max-h-64 overflow-y-auto p-1 space-y-0.5"
            >
              {filteredCandidates.length === 0 ? (
                <p className="px-2.5 py-3 text-12 text-muted-foreground text-center">
                  No matching runs found.
                </p>
              ) : (
                filteredCandidates.map((run) => {
                  const checked = comparedSet.has(run.id);
                  return (
                    <button
                      key={run.id}
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      onClick={() => toggleCompareRun(run.id)}
                      className={cn(
                        'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-12 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary',
                        checked ? 'bg-muted font-medium' : 'hover:bg-muted',
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          'flex size-3.5 shrink-0 items-center justify-center rounded-[4px] border transition-colors',
                          checked
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-border bg-background',
                        )}
                      >
                        {checked && <Check className="size-2.5" strokeWidth={2.5} />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1 min-w-0">
                          <span className="truncate text-foreground">{run.name}</span>
                          {run.isBaseline && (
                            <Flag className="size-3 text-muted-foreground shrink-0" strokeWidth={1.5} />
                          )}
                          {run.isSota && (
                            <Award className="size-3 text-muted-foreground shrink-0" strokeWidth={1.5} />
                          )}
                        </div>
                        {run.experiment?.name && (
                          <div className="truncate text-11 text-muted-foreground font-normal">
                            {run.experiment.name}
                          </div>
                        )}
                      </div>
                      <RunStatusGlyph status={run.status} />
                    </button>
                  );
                })
              )}
            </div>
          </PopoverContent>
        </Popover>
      </div>

      {comparedIds.length < 2 && (
        <span className="text-11 text-muted-foreground">
          Select {2 - comparedIds.length} more {2 - comparedIds.length === 1 ? 'run' : 'runs'} to compute deltas
        </span>
      )}
    </div>
  );
}
