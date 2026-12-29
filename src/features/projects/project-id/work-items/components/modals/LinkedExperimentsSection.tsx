'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import { contractDeletePath, contractGetPath, contractPostPath } from '@/shared/lib/contract-api';
import { buildExperimentsHref } from '@/shared/lib/experiments-routes';
import { Input } from '@/shared/components/ui/input';

const DEFAULT_VISIBLE_COUNT = 5;

interface WorkItemExperimentLinkRecord {
  id: string;
  workItemId: string;
  entityId: string;
  title: string | null;
}

interface ExperimentRunOption {
  id: string;
  name: string;
  status: string;
  experiment?: { code: string; name: string };
}

export interface LinkedExperimentsSectionProps {
  projectId?: string | null;
  itemId?: string | null;
  isReadOnly?: boolean;
  onNavigate?: () => void;
  pickerOpen?: boolean;
  onPickerOpenChange?: (open: boolean) => void;
}

export function LinkedExperimentsSection({
  projectId,
  itemId,
  isReadOnly = false,
  onNavigate,
  pickerOpen,
  onPickerOpenChange,
}: LinkedExperimentsSectionProps) {
  const qc = useQueryClient();
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRunIds, setSelectedRunIds] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);

  const effectivePickerOpen = pickerOpen ?? isPickerOpen;
  const setEffectivePickerOpen = (nextOpen: boolean) => {
    setIsPickerOpen(nextOpen);
    onPickerOpenChange?.(nextOpen);
    if (!nextOpen) {
      setSearchQuery('');
      setSelectedRunIds([]);
    }
  };

  const enabled = Boolean(projectId && itemId);
  const linksKey = ['work-item-exp-links', projectId ?? '', itemId ?? ''] as const;

  const linksQuery = useQuery({
    queryKey: linksKey,
    queryFn: () =>
      contractGetPath('/api/v1/spaces/{spaceId}/experiments/work-item-links', { spaceId: projectId ?? '' } as never, { params: { workItemId: itemId ?? '' } }) as Promise<WorkItemExperimentLinkRecord[]>,
    enabled,
  });

  const links = useMemo(() => {
    const raw = linksQuery.data as
      | WorkItemExperimentLinkRecord[]
      | { links?: WorkItemExperimentLinkRecord[]; items?: WorkItemExperimentLinkRecord[]; data?: WorkItemExperimentLinkRecord[] }
      | null
      | undefined;
    if (Array.isArray(raw)) return raw;
    if (raw && typeof raw === 'object') {
      if (Array.isArray(raw.links)) return raw.links;
      if (Array.isArray(raw.items)) return raw.items;
      if (Array.isArray(raw.data)) return raw.data;
    }
    return [];
  }, [linksQuery.data]);

  const runsQuery = useQuery({
    queryKey: ['work-item-exp-runs', projectId ?? ''],
    queryFn: () =>
      contractGetPath('/api/v1/spaces/{spaceId}/experiment-runs', { spaceId: projectId ?? '' } as never, { params: { limit: 50 } }) as Promise<{ items: ExperimentRunOption[] }>,
    enabled: Boolean(enabled && (effectivePickerOpen || links.length > 0)),
  });

  const linkMutation = useMutation({
    mutationFn: (run: ExperimentRunOption) =>
      contractPostPath('/api/v1/spaces/{spaceId}/experiments/work-item-links', { spaceId: projectId ?? '' } as never, {
        workItemId: itemId,
        entityId: run.id,
        title: run.name,
      } as never),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: linksKey });
    },
    onError: (err) => {
      const detail = err instanceof Error ? err.message.trim() : '';
      toast.error('Failed to link experiment run', {
        id: 'wi-exp-link-err',
        description:
          detail && detail.toLowerCase() !== 'failed to link experiment run'
            ? detail
            : undefined,
      });
    },
  });

  const unlinkMutation = useMutation({
    mutationFn: (entityId: string) =>
      contractDeletePath('/api/v1/spaces/{spaceId}/experiments/work-item-links', { spaceId: projectId ?? '' } as never, undefined, { params: { workItemId: itemId ?? '', entityId } }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: linksKey });
    },
    onError: (err) => {
      const detail = err instanceof Error ? err.message.trim() : '';
      toast.error('Failed to unlink experiment run', {
        id: 'wi-exp-unlink-err',
        description:
          detail && detail.toLowerCase() !== 'failed to unlink experiment run'
            ? detail
            : undefined,
      });
    },
  });

  const runs = useMemo(() => {
    const raw = runsQuery.data as
      | ExperimentRunOption[]
      | { items?: ExperimentRunOption[]; runs?: ExperimentRunOption[]; data?: ExperimentRunOption[] }
      | null
      | undefined;
    if (Array.isArray(raw)) return raw;
    if (raw && typeof raw === 'object') {
      if (Array.isArray(raw.items)) return raw.items;
      if (Array.isArray(raw.runs)) return raw.runs;
      if (Array.isArray(raw.data)) return raw.data;
    }
    return [];
  }, [runsQuery.data]);

  const runById = useMemo(() => new Map(runs.map((r) => [r.id, r])), [runs]);
  const linkedRunIds = useMemo(() => new Set(links.map((l) => l.entityId)), [links]);
  const attachableRuns = useMemo(
    () => runs.filter((r) => !linkedRunIds.has(r.id)),
    [runs, linkedRunIds],
  );

  const filteredRuns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return attachableRuns;
    return attachableRuns.filter((run) => {
      const code = run.experiment?.code?.toLowerCase() ?? '';
      return run.name.toLowerCase().includes(q) || code.includes(q);
    });
  }, [attachableRuns, searchQuery]);

  if (!enabled) return null;

  const hiddenCount = Math.max(0, links.length - DEFAULT_VISIBLE_COUNT);
  const visibleLinks = isExpanded ? links : links.slice(0, DEFAULT_VISIBLE_COUNT);

  const handleToggleRun = (runId: string) => {
    setSelectedRunIds((prev) =>
      prev.includes(runId)
        ? prev.filter((id) => id !== runId)
        : [...prev, runId],
    );
  };

  const handleSubmitSelected = async () => {
    if (selectedRunIds.length === 0 || isSubmitting) return;
    const selectedRuns = selectedRunIds
      .map((id) => runById.get(id))
      .filter((r): r is ExperimentRunOption => Boolean(r));
    if (selectedRuns.length === 0) return;

    setIsSubmitting(true);
    try {
      await Promise.allSettled(selectedRuns.map((run) => linkMutation.mutateAsync(run)));
      setEffectivePickerOpen(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      {links.length > 0 && (
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-13 font-medium text-foreground">Experiments</span>
              <span className="font-mono text-11 text-muted-foreground tabular-nums">
                {links.length}
              </span>
            </div>

            {!isReadOnly && (
              <Button
                type="button"
                onClick={() => setEffectivePickerOpen(true)}
                aria-label="Link experiment run"
                title="Link experiment run"
                variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-1 text-inherit hover:bg-transparent p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <Plus className="size-3.5 shrink-0" aria-hidden="true" />
              </Button>
            )}
          </div>

          <div className="flex flex-col gap-0.5">
            {visibleLinks.map((link) => {
              const matchedRun = runById.get(link.entityId);
              const label = matchedRun?.name || link.title || link.entityId.slice(0, 8);
              const href = buildExperimentsHref({ spaceId: projectId, runId: link.entityId });
              return (
                <div
                  key={link.id}
                  className="group flex items-center justify-between gap-2 rounded-md px-2 h-8 hover:bg-muted transition-colors"
                >
                  <Link
                    href={href}
                    onClick={onNavigate}
                    title={
                      matchedRun?.experiment?.code
                        ? `${matchedRun.experiment.code} · ${label}`
                        : label
                    }
                    className="flex items-center gap-2 min-w-0 flex-1 outline-none focus-visible:ring-1 focus-visible:ring-ring rounded-xs"
                  >
                    {matchedRun?.experiment?.code && (
                      <span className="font-mono text-11 text-muted-foreground shrink-0">
                        {matchedRun.experiment.code}
                      </span>
                    )}
                    <span className="text-13 text-foreground truncate">{label}</span>
                  </Link>

                  {!isReadOnly && (
                    <Button
                      type="button"
                      disabled={unlinkMutation.isPending}
                      onClick={() => void unlinkMutation.mutateAsync(link.entityId)}
                      aria-label={`Unlink ${label}`}
                      title={`Unlink ${label}`}
                      variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent inline-flex size-6 items-center justify-center rounded-md text-muted-foreground opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 hover:text-destructive transition-all cursor-pointer shrink-0 outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    >
                      <X className="size-3.5" aria-hidden="true" />
                    </Button>
                  )}
                </div>
              );
            })}

            {hiddenCount > 0 && (
              <Button
                type="button"
                onClick={() => setIsExpanded((prev) => !prev)}
                variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-2 text-inherit hover:bg-transparent justify-start px-2 h-7 text-11 font-medium text-muted-foreground hover:text-foreground text-left cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                {isExpanded ? 'Show less' : `Show ${hiddenCount} more`}
              </Button>
            )}
          </div>
        </div>
      )}

      {!isReadOnly && (
        <Dialog
          open={effectivePickerOpen}
          onOpenChange={(nextOpen) => {
            if (!nextOpen && isSubmitting) return;
            setEffectivePickerOpen(nextOpen);
          }}
        >
          <DialogContent
            showCloseButton={false}
            onCloseAutoFocus={(e) => e.preventDefault()}
            className="sm:max-w-[520px] max-h-[85dvh] p-0 gap-0 flex flex-col overflow-hidden bg-background border border-border shadow-raised-200 rounded-md"
          >
            <DialogTitle className="sr-only">Link experiment runs</DialogTitle>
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
                placeholder="Type to search experiment runs..."
                aria-label="Search experiment runs"
                className="h-auto w-auto rounded-none border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0 text-[length:inherit] flex-1 min-w-0 h-full bg-transparent text-13 text-foreground placeholder:text-muted-foreground outline-none border-none"
              />
              <Button
                type="button"
                disabled={isSubmitting}
                onClick={() => setEffectivePickerOpen(false)}
                aria-label="Close"
                variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent size-7 inline-flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer shrink-0 disabled:opacity-50"
              >
                <X className="size-4 shrink-0" strokeWidth={1.5} />
              </Button>
            </div>

            <div
              role="listbox"
              aria-multiselectable="true"
              aria-label="Experiment runs"
              className="flex-1 min-h-0 max-h-72 overflow-y-auto px-2 py-1.5 space-y-0.5"
            >
              {runsQuery.isLoading ? (
                <div className="py-10 text-center text-12 text-muted-foreground">
                  Loading runs...
                </div>
              ) : filteredRuns.length === 0 ? (
                <div className="py-10 text-center text-12 text-muted-foreground">
                  {attachableRuns.length === 0
                    ? 'No unlinked runs available'
                    : 'No matching runs found'}
                </div>
              ) : (
                filteredRuns.map((run) => {
                  const checked = selectedRunIds.includes(run.id);
                  return (
                    <div
                      key={run.id}
                      role="option"
                      tabIndex={0}
                      aria-selected={checked}
                      onClick={() => handleToggleRun(run.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleToggleRun(run.id);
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
              {selectedRunIds.length > 0 ? (
                <div className="flex items-center gap-2 text-12 text-muted-foreground">
                  <span className="tabular-nums">{selectedRunIds.length} selected</span>
                  <Button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setSelectedRunIds([])}
                    variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent text-foreground hover:underline cursor-pointer disabled:opacity-50"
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
                  disabled={isSubmitting}
                  onClick={() => setEffectivePickerOpen(false)}
                  className="h-8 px-3 text-13 font-medium rounded-md cursor-pointer"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  onClick={() => void handleSubmitSelected()}
                  disabled={selectedRunIds.length === 0 || isSubmitting}
                  className="h-8 px-3 text-13 font-medium rounded-md shadow-none cursor-pointer"
                >
                  {isSubmitting
                    ? 'Adding...'
                    : selectedRunIds.length > 0
                      ? `Add (${selectedRunIds.length})`
                      : 'Add'}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
