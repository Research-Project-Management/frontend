'use client';

import React, { useState } from 'react';
import { FilterFunnelIcon } from '@/shared/components/icons';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import { ARTIFACT_KIND_LABELS, ARTIFACT_STAGE_LABELS } from '../core/artifact.vm';
import type { ArtifactKind, ArtifactStage } from '../types/artifact.types';

const KINDS: readonly ArtifactKind[] = ['dataset', 'checkpoint', 'notebook', 'output'];
const STAGES: readonly ArtifactStage[] = ['production', 'staging', 'archived'];

interface ArtifactFilterPopoverProps {
  kind: ArtifactKind | null;
  stage: ArtifactStage | null;
  onKindChange: (next: ArtifactKind | null) => void;
  onStageChange: (next: ArtifactStage | null) => void;
}

export function ArtifactFilterPopover({
  kind,
  stage,
  onKindChange,
  onStageChange,
}: ArtifactFilterPopoverProps) {
  const [open, setOpen] = useState(false);
  const hasActive = kind !== null || stage !== null;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Filter artifacts"
              className={cn(
                'relative size-8 rounded-md border border-border bg-background text-foreground hover:bg-muted cursor-pointer transition-colors shrink-0 select-none shadow-none',
                (open || hasActive) && 'bg-muted',
              )}
            >
              <FilterFunnelIcon className="size-4 text-foreground shrink-0" />
              {hasActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-primary"
                />
              )}
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent side="bottom" sideOffset={6}>
          Filter artifacts
        </TooltipContent>
      </Tooltip>

      <PopoverContent
        align="end"
        sideOffset={6}
        className="w-60 p-2.5 rounded-md border border-border bg-popover text-popover-foreground shadow-raised-200 space-y-3 select-none text-12"
      >
        <div className="space-y-1">
          <div className="flex items-center justify-between px-1">
            <span className="text-12 font-medium text-foreground">Kind</span>
            {hasActive && (
              <button
                type="button"
                onClick={() => {
                  onKindChange(null);
                  onStageChange(null);
                }}
                className="text-11 font-medium text-primary hover:underline cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>
          <div className="space-y-0.5">
            {KINDS.map((item) => {
              const checked = kind === item;
              return (
                <label
                  key={item}
                  className={cn(
                    'flex items-center gap-2 px-1.5 py-1 rounded-md cursor-pointer hover:bg-muted text-12 text-foreground',
                    checked && 'font-medium',
                  )}
                >
                  <Checkbox
                    checked={checked}
                    onCheckedChange={() => onKindChange(checked ? null : item)}
                    className="size-3.5 border-border data-[state=checked]:border-primary shrink-0"
                  />
                  <span>{ARTIFACT_KIND_LABELS[item]}</span>
                </label>
              );
            })}
          </div>
        </div>

        <div className="space-y-1">
          <div className="px-1 text-12 font-medium text-foreground">Stage</div>
          <div className="space-y-0.5">
            {STAGES.map((item) => {
              const checked = stage === item;
              return (
                <label
                  key={item}
                  className={cn(
                    'flex items-center gap-2 px-1.5 py-1 rounded-md cursor-pointer hover:bg-muted text-12 text-foreground',
                    checked && 'font-medium',
                  )}
                >
                  <Checkbox
                    checked={checked}
                    onCheckedChange={() => onStageChange(checked ? null : item)}
                    className="size-3.5 border-border data-[state=checked]:border-primary shrink-0"
                  />
                  <span>{ARTIFACT_STAGE_LABELS[item]}</span>
                </label>
              );
            })}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
