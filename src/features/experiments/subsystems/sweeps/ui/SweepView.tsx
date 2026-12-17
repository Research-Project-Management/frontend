'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  MoreVertical,
  Trash2,
} from 'lucide-react';
import { WorkspaceRowListSkeleton } from '@/shared/components/layout/WorkspaceSkeleton';
import { Badge } from '@/shared/components/ui/badge';
import { ConfirmDeleteDialog } from '@/shared/components/ui/confirm-delete-dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { WorkspaceEmptyState } from '@/shared/components/ui/WorkspaceEmptyState';
import { WorkspaceErrorState } from '@/shared/components/ui/WorkspaceErrorState';
import { cn } from '@/shared/lib/utils';
import { useExperimentsUIStore } from '../../../core/store/ui.store';
import type { ExperimentItem } from '../../../types/group.types';
import { useSweepsCoordinator } from '../core/sweep.coordinator';
import {
  formatShortDate,
  SWEEP_METHOD_LABELS,
} from '../core/sweep.vm';
import type { SweepMethod } from '../types/sweep.types';
import { SweepDetailPanel } from './SweepDetailPanel';

import { Button } from '@/shared/components/ui/button';
interface SweepViewProps {
  spaceId: string | null;
  groups: ExperimentItem[];
  method?: SweepMethod | null;
  canEdit?: boolean;
}

export function SweepView({ spaceId, groups, method, canEdit = false }: SweepViewProps) {
  const selectedSweepId = useExperimentsUIStore((s) => s.selectedDetailId);
  const setSelectedSweepId = useExperimentsUIStore((s) => s.setSelectedDetailId);
  const storeMethod = useExperimentsUIStore((s) => s.sweepMethod);
  const effectiveMethod = method !== undefined ? method : storeMethod;
  const [pendingDelete, setPendingDelete] = useState<{ id: string; name: string } | null>(
    null,
  );
  const { visibleSweeps, isLoading, isError, error, deleteSweep, isDeleting } =
    useSweepsCoordinator(spaceId, effectiveMethod);
  const searchQuery = useExperimentsUIStore((s) => s.viewSearchQuery);
  const groupMap = useMemo(() => new Map(groups.map((g) => [g.id, g])), [groups]);

  const selectedSweep = useMemo(
    () => visibleSweeps.find((sw) => sw.id === selectedSweepId) ?? null,
    [visibleSweeps, selectedSweepId],
  );

  useEffect(() => {
    if (!selectedSweep || pendingDelete) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]')) return;
      setSelectedSweepId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedSweep, pendingDelete, setSelectedSweepId]);

  if (isLoading) {
    return <WorkspaceRowListSkeleton rows={8} variant="work-items" />;
  }

  if (isError) {
    return (
      <WorkspaceErrorState
        title="Unable to load sweeps"
        description="An error occurred while loading hyperparameter sweeps."
        error={error instanceof Error ? error : new Error('Failed to load sweeps')}
      />
    );
  }

  if (visibleSweeps.length === 0) {
    if (Boolean(searchQuery.trim()) || effectiveMethod !== null) {
      return (
        <WorkspaceEmptyState
          variant="search"
          title="No matching sweeps"
          description="No hyperparameter sweeps match your current search or method filter."
        />
      );
    }
    return (
      <WorkspaceEmptyState
        variant="experiments"
        title="No hyperparameter sweeps"
        description="Create a sweep to track Bayesian, grid, or random search trials against an objective metric."
      />
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col lg:flex-row overflow-hidden">
      {/* Master Table */}
      <div
        className={cn(
          'overflow-auto',
          selectedSweep
            ? 'shrink-0 max-h-[38%] lg:max-h-none lg:flex-1 lg:min-w-0 border-b lg:border-b-0 border-border'
            : 'flex-1 min-h-0',
        )}
      >
        <table className="w-full min-w-[560px] border-collapse text-left text-13">
          <thead className="sticky top-0 z-10 border-b border-border bg-background text-12 font-medium text-foreground select-none">
            <tr className="h-8">
              <th scope="col" className="px-3 font-medium">Sweep</th>
              <th scope="col" className="px-3 font-medium">Group</th>
              <th scope="col" className="px-3 font-medium">Method</th>
              <th scope="col" className="px-3 font-medium">Objective</th>
              <th scope="col" className="px-3 text-right font-medium">Trials</th>
              <th scope="col" className="px-3 text-right font-medium">Created</th>
              {canEdit && <th scope="col" className="w-11 px-1" aria-label="Actions" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {visibleSweeps.map((sw) => {
              const isSelected = selectedSweep?.id === sw.id;
              const grp = groupMap.get(sw.experimentId);
              const toggleRow = () =>
                setSelectedSweepId((prev) => (prev === sw.id ? null : sw.id));

              return (
                <tr
                  key={sw.id}
                  tabIndex={0}
                  aria-selected={isSelected}
                  onClick={toggleRow}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      toggleRow();
                    }
                  }}
                  className={cn(
                    'group h-8 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary',
                    isSelected
                      ? 'bg-primary/10 ring-1 ring-inset ring-primary/30 font-medium'
                      : 'hover:bg-muted',
                  )}
                >
                  <td
                    title={sw.name}
                    className="px-3 font-medium text-foreground truncate max-w-[240px]"
                  >
                    {sw.name}
                  </td>
                  <td
                    title={grp?.name}
                    className="px-3 text-13 text-muted-foreground truncate max-w-[200px]"
                  >
                    {grp?.name ?? '—'}
                  </td>
                  <td className="px-3">
                    <Badge variant="secondary" className="h-5 text-11">
                      {SWEEP_METHOD_LABELS[sw.method]}
                    </Badge>
                  </td>
                  <td className="px-3 font-mono text-12 text-foreground">
                    <span
                      title={
                        sw.objectiveDirection === 'maximize'
                          ? 'Maximize objective'
                          : 'Minimize objective'
                      }
                      className="inline-flex items-center gap-1"
                    >
                      <span>{sw.objectiveKey}</span>
                      {sw.objectiveDirection === 'maximize' ? (
                        <ArrowUpRight
                          className="size-3.5 text-muted-foreground shrink-0"
                          strokeWidth={1.5}
                        />
                      ) : (
                        <ArrowDownRight
                          className="size-3.5 text-muted-foreground shrink-0"
                          strokeWidth={1.5}
                        />
                      )}
                    </span>
                  </td>
                  <td className="px-3 text-right font-mono tabular-nums text-12 text-foreground">
                    {(() => {
                      const { _count: swCounts } = sw;
                      return swCounts?.runs ?? 0;
                    })()}
                  </td>
                  <td className="px-3 text-right tabular-nums text-12 text-muted-foreground">
                    {formatShortDate(sw.createdAt)}
                  </td>
                  {canEdit && (
                    <td
                      className="w-11 px-1.5 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <DropdownMenu modal={false}>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon-xs"
                            type="button"
                            aria-label={`Actions for ${sw.name}`}
                            className="relative inline-flex size-6 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-background border border-transparent hover:border-border data-[state=open]:bg-background data-[state=open]:border-border data-[state=open]:text-foreground opacity-0 [@media(hover:none)]:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100 data-[state=open]:opacity-100 transition-all cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-2 md:before:hidden"
                          >
                            <MoreVertical className="size-3.5 shrink-0" strokeWidth={1.5} />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent
                          align="end"
                          sideOffset={4}
                          collisionPadding={12}
                          onCloseAutoFocus={(e) => e.preventDefault()}
                          className="min-w-[11rem] w-max p-1.5 rounded-md border border-border bg-popover text-popover-foreground z-50 shadow-raised-200 select-none"
                        >
                          <DropdownMenuItem
                            variant="destructive"
                            onClick={() => setPendingDelete({ id: sw.id, name: sw.name })}
                            className="h-8 gap-2.5 px-2.5 text-12 font-normal whitespace-nowrap cursor-pointer rounded-md outline-none"
                          >
                            <Trash2 className="size-3.5 shrink-0" strokeWidth={1.5} />
                            <span>Delete sweep</span>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Full-Height Sweep Detail Workspace */}
      {selectedSweep && (
        <SweepDetailPanel
          key={selectedSweep.id}
          spaceId={spaceId}
          sweep={selectedSweep}
          canEdit={canEdit}
          onClose={() => setSelectedSweepId(null)}
        />
      )}

      <ConfirmDeleteDialog
        open={Boolean(pendingDelete)}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
        title="Delete sweep"
        description="Trial runs remain intact, but this sweep configuration and optimization history will be permanently removed."
        itemName={pendingDelete?.name}
        isLoading={isDeleting}
        onConfirm={async () => {
          if (!pendingDelete) return;
          const targetId = pendingDelete.id;
          try {
            await deleteSweep(targetId);
            if (selectedSweepId === targetId) setSelectedSweepId(null);
          } catch (_err) {
            setPendingDelete(null);
            return;
          }
          setPendingDelete(null);
        }}
      />
    </div>
  );
}
