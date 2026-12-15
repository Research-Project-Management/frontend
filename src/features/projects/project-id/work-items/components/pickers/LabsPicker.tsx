'use client';

import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, FlaskConical, X } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/shared/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';
import { apiGet } from '@/shared/lib/api';
import { cn } from '@/shared/lib/utils';

export interface LabRunSelection {
  id: string;
  name: string;
}

interface ExperimentRunOption {
  id: string;
  name: string;
  status?: string;
  experiment?: { code?: string; name?: string };
}

type ExperimentRunsResponse =
  | ExperimentRunOption[]
  | {
      items?: ExperimentRunOption[];
      runs?: ExperimentRunOption[];
      data?: ExperimentRunOption[];
    };

export interface LabsPickerProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  selectedRuns: LabRunSelection[];
  onSelectionChange: (runs: LabRunSelection[]) => void;
  projectId: string;
  actionBtnClass?: string;
  isReadOnly?: boolean;
  defaultLabel?: string;
  children?: React.ReactNode;
}

export function LabsPicker({
  open,
  onOpenChange,
  selectedRuns,
  onSelectionChange,
  projectId,
  actionBtnClass,
  isReadOnly = false,
  defaultLabel = 'Labs',
  children,
}: LabsPickerProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const isOpen = open !== undefined ? open : internalOpen;
  const setIsOpen = onOpenChange !== undefined ? onOpenChange : setInternalOpen;

  const { data, isLoading } = useQuery({
    queryKey: ['work-item-exp-runs', projectId],
    queryFn: () =>
      apiGet<ExperimentRunsResponse>(
        `/api/v1/spaces/${encodeURIComponent(projectId)}/experiment-runs?limit=50`,
      ),
    enabled: isOpen && Boolean(projectId),
  });

  const runs = useMemo<ExperimentRunOption[]>(() => {
    const raw = data;
    if (Array.isArray(raw)) return raw;
    if (raw && typeof raw === 'object') {
      if (Array.isArray(raw.items)) return raw.items;
      if (Array.isArray(raw.runs)) return raw.runs;
      if (Array.isArray(raw.data)) return raw.data;
    }
    return [];
  }, [data]);

  const selectedIds = useMemo(
    () => new Set(selectedRuns.map((r) => r.id)),
    [selectedRuns],
  );

  const toggleRun = (run: ExperimentRunOption) => {
    if (selectedIds.has(run.id)) {
      onSelectionChange(selectedRuns.filter((r) => r.id !== run.id));
    } else {
      onSelectionChange([...selectedRuns, { id: run.id, name: run.name }]);
    }
  };

  const buttonText =
    selectedRuns.length === 0
      ? defaultLabel
      : selectedRuns.length === 1
        ? selectedRuns[0].name
        : `${defaultLabel} (${selectedRuns.length})`;

  const buttonTitle =
    selectedRuns.length > 0
      ? selectedRuns.map((r) => r.name).join(', ')
      : defaultLabel;

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild disabled={isReadOnly}>
        {children ? (
          children
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={cn(
              'h-7 px-2.5 text-12 font-normal rounded-md border border-border bg-background hover:bg-muted text-foreground flex items-center gap-1.5 cursor-pointer transition-colors shadow-none shrink-0 relative before:absolute before:-inset-1 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring',
              actionBtnClass,
              isOpen && 'bg-muted border-border',
              selectedRuns.length > 0 && 'font-medium',
            )}
            title={buttonTitle}
          >
            <FlaskConical className="size-3.5 shrink-0 text-foreground" />
            <span className="truncate max-w-[120px]">{buttonText}</span>
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent
        align="start"
        side="bottom"
        sideOffset={4}
        collisionPadding={12}
        className="w-68 p-0 rounded-md border border-border bg-popover shadow-overlay z-100 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <Command className="[&_[data-slot=command-input-wrapper]]:h-8 [&_[data-slot=command-input-wrapper]]:px-2.5 [&_[cmdk-input]]:h-8 [&_[cmdk-input]]:text-12">
          <CommandInput placeholder="Search lab runs..." aria-label="Search lab runs" />
          <CommandList className="max-h-56">
            <CommandEmpty className="py-3 text-12">
              {isLoading ? 'Loading lab runs...' : 'No lab runs found'}
            </CommandEmpty>
            {selectedRuns.length > 0 && (
              <>
                <CommandGroup className="p-1">
                  <CommandItem
                    value="__clear_labs__"
                    onSelect={() => onSelectionChange([])}
                    className="px-2 py-1.5 text-12 font-normal text-muted-foreground"
                  >
                    <X className="size-3.5 shrink-0" />
                    <span>Clear selection</span>
                  </CommandItem>
                </CommandGroup>
                <CommandSeparator />
              </>
            )}
            <CommandGroup className="p-1">
              {runs.map((run) => {
                const isSelected = selectedIds.has(run.id);
                const meta = [run.experiment?.code, run.status].filter(Boolean).join(' · ');
                return (
                  <CommandItem
                    key={run.id}
                    value={`${run.name} ${run.experiment?.code ?? ''} ${run.status ?? ''} ${run.id}`}
                    onSelect={() => toggleRun(run)}
                    className={cn(
                      'flex items-center justify-between px-2 py-1.5 text-12 font-normal gap-2',
                      isSelected && 'bg-muted font-medium',
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-foreground">{run.name}</div>
                      {meta && (
                        <div className="truncate text-11 text-muted-foreground">{meta}</div>
                      )}
                    </div>
                    {isSelected && <Check className="size-3.5 shrink-0 text-foreground" />}
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
