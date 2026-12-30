'use client';

import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FlaskConical, Search, X } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import { contractGetPath } from '@/shared/lib/contract-api';
import { cn } from '@/shared/lib/utils';
import { Input } from '@/shared/components/ui/input';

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
  defaultLabel = 'Experiments',
  children,
}: LabsPickerProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [draftRuns, setDraftRuns] = useState<LabRunSelection[]>(selectedRuns);

  const isOpen = open !== undefined ? open : internalOpen;
  const setIsOpen = onOpenChange !== undefined ? onOpenChange : setInternalOpen;

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setDraftRuns(selectedRuns);
      setSearchQuery('');
    }
    setIsOpen(nextOpen);
  };

  const { data, isLoading } = useQuery({
    queryKey: ['work-item-exp-runs', projectId],
    queryFn: () =>
      contractGetPath('/api/v1/spaces/{spaceId}/experiment-runs', { spaceId: projectId } as never, { params: { limit: 50 } }) as Promise<ExperimentRunsResponse>,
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

  const filteredRuns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return runs;
    return runs.filter((run) => {
      const code = run.experiment?.code?.toLowerCase() ?? '';
      return run.name.toLowerCase().includes(q) || code.includes(q);
    });
  }, [runs, searchQuery]);

  const draftIds = useMemo(() => new Set(draftRuns.map((r) => r.id)), [draftRuns]);

  const handleToggleRun = (run: ExperimentRunOption) => {
    setDraftRuns((prev) =>
      prev.some((r) => r.id === run.id)
        ? prev.filter((r) => r.id !== run.id)
        : [...prev, { id: run.id, name: run.name }],
    );
  };

  const handleConfirm = () => {
    onSelectionChange(draftRuns);
    setIsOpen(false);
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
    <>
      {children ? (
        <span
          className="inline-flex"
          onClick={() => {
            if (!isReadOnly) handleOpenChange(true);
          }}
        >
          {children}
        </span>
      ) : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isReadOnly}
          onClick={() => handleOpenChange(true)}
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

      {isOpen && (
        <Dialog open={isOpen} onOpenChange={handleOpenChange}>
          <DialogContent
            showCloseButton={false}
            onCloseAutoFocus={(e) => e.preventDefault()}
            onKeyDown={(e) => e.stopPropagation()}
            className="sm:max-w-[520px] max-h-[85dvh] p-0 gap-0 flex flex-col overflow-hidden bg-background border border-border shadow-raised-200 rounded-md"
          >
            <DialogTitle className="sr-only">Select experiment runs</DialogTitle>
            <DialogDescription className="sr-only">
              Search and select experiment runs to link with this work item.
            </DialogDescription>

            <div className="h-11 px-3.5 flex items-center gap-2.5 shrink-0">
              <Search className="size-4 text-muted-foreground shrink-0" strokeWidth={1.5} />
              <Input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Type to search lab runs..."
                aria-label="Search lab runs"
                className="h-auto w-auto rounded-none border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0 text-[length:inherit] flex-1 min-w-0 h-full bg-transparent text-13 text-foreground placeholder:text-muted-foreground outline-none border-none"
              />
              <Button
                type="button"
                onClick={() => handleOpenChange(false)}
                aria-label="Close"
                variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent size-7 inline-flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer shrink-0"
              >
                <X className="size-4 shrink-0" strokeWidth={1.5} />
              </Button>
            </div>

            <div
              role="listbox"
              aria-multiselectable="true"
              aria-label="Lab runs"
              className="flex-1 min-h-0 max-h-72 overflow-y-auto px-2 py-1.5 space-y-0.5"
            >
              {isLoading ? (
                <div className="py-10 text-center text-12 text-muted-foreground">
                  Loading runs...
                </div>
              ) : filteredRuns.length === 0 ? (
                <div className="py-10 text-center text-12 text-muted-foreground">
                  {runs.length === 0 ? 'No runs available' : 'No matching runs found'}
                </div>
              ) : (
                filteredRuns.map((run) => {
                  const checked = draftIds.has(run.id);
                  return (
                    <div
                      key={run.id}
                      role="option"
                      tabIndex={0}
                      aria-selected={checked}
                      onClick={() => handleToggleRun(run)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleToggleRun(run);
                        }
                      }}
                      className="w-full h-8 px-2.5 rounded-md text-13 flex items-center justify-start gap-2.5 text-left hover:bg-muted text-foreground transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring select-none"
                    >
                      <Checkbox
                        checked={checked}
                        tabIndex={-1}
                        aria-hidden="true"
                        className="size-3.5 border-border data-[state=checked]:border-primary pointer-events-none shrink-0"
                      />
                      <div className="flex flex-1 items-center gap-2 min-w-0">
                        {run.experiment?.code && (
                          <span className="font-mono text-11 text-muted-foreground shrink-0">
                            {run.experiment.code}
                          </span>
                        )}
                        <span className="truncate text-13 text-foreground">{run.name}</span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 shrink-0">
              {draftRuns.length > 0 ? (
                <div className="flex items-center gap-2 text-12 text-muted-foreground">
                  <span className="tabular-nums">{draftRuns.length} selected</span>
                  <Button
                    type="button"
                    onClick={() => setDraftRuns([])}
                    variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent text-foreground hover:underline cursor-pointer"
                  >
                    Clear
                  </Button>
                </div>
              ) : (
                <div />
              )}

              <div className="flex items-center gap-2 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handleOpenChange(false)}
                  className="h-8 px-3 text-13 font-medium rounded-md cursor-pointer"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  onClick={handleConfirm}
                  className="h-8 px-3 text-13 font-medium rounded-md shadow-none cursor-pointer"
                >
                  Done
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
