'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { MoreVertical, Trash2 } from 'lucide-react';
import { WorkspaceRowListSkeleton } from '@/shared/components/layout/WorkspaceSkeleton';
import { ArchivalTag } from '@/shared/components/ui/archival-tag';
import { ConfirmDeleteDialog } from '@/shared/components/ui/confirm-delete-dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { WorkspaceEmptyState } from '@/shared/components/ui/WorkspaceEmptyState';
import { WorkspaceErrorState } from '@/shared/components/ui/WorkspaceErrorState';
import { Progress } from '@/shared/components/ui/progress';
import { cn } from '@/shared/lib/utils';
import { useExperimentsUIStore } from '../../../core/store/ui.store';
import { useProtocolsCoordinator } from '../core/repro.coordinator';
import {
  computeProtocolVerification,
  formatShortDate,
} from '../core/repro.vm';
import { ProtocolDetailPanel } from './ProtocolDetailPanel';

import { Button } from '@/shared/components/ui/button';
interface ProtocolViewProps {
  spaceId: string | null;
  canEdit: boolean;
}

export function ProtocolView({ spaceId, canEdit }: ProtocolViewProps) {
  const selectedId = useExperimentsUIStore((s) => s.selectedDetailId);
  const setSelectedId = useExperimentsUIStore((s) => s.setSelectedDetailId);
  const [pendingDelete, setPendingDelete] = useState<{ id: string; title: string } | null>(
    null,
  );

  const searchQuery = useExperimentsUIStore((s) => s.viewSearchQuery);
  const {
    visibleProtocols,
    isLoading,
    isError,
    error,
    updateSteps,
    deleteProtocol,
    isDeleting,
    copyCommand,
  } = useProtocolsCoordinator(spaceId);

  const selectedProtocol = useMemo(
    () => visibleProtocols.find((p) => p.id === selectedId) ?? null,
    [visibleProtocols, selectedId],
  );

  useEffect(() => {
    if (!selectedProtocol || pendingDelete) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]')) return;
      setSelectedId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedProtocol, pendingDelete, setSelectedId]);

  if (isLoading) {
    return <WorkspaceRowListSkeleton rows={8} variant="work-items" />;
  }

  if (isError) {
    return (
      <WorkspaceErrorState
        title="Unable to load protocols"
        description="An error occurred while loading standardized lab protocols."
        error={error instanceof Error ? error : new Error('Failed to load protocols')}
      />
    );
  }

  if (visibleProtocols.length === 0) {
    if (searchQuery.trim()) {
      return (
        <WorkspaceEmptyState
          variant="search"
          title="No matching protocols"
          description="No lab protocols match your current search query."
        />
      );
    }
    return (
      <WorkspaceEmptyState
        variant="experiments"
        title="No research protocols defined"
        description="Document repeatable experimental procedures and step-by-step verification checklists."
      />
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col lg:flex-row overflow-hidden">
      {/* Master Protocol Catalog */}
      <div
        className={cn(
          'overflow-auto',
          selectedProtocol
            ? 'shrink-0 max-h-[38%] lg:max-h-none lg:flex-1 lg:min-w-0 border-b lg:border-b-0 border-border'
            : 'flex-1 min-h-0',
        )}
      >
        <table className="w-full min-w-[540px] border-collapse text-left text-13">
          <thead className="sticky top-0 z-10 border-b border-border bg-background text-12 font-medium text-foreground select-none">
            <tr className="h-8">
              <th scope="col" className="px-3 font-medium">Protocol</th>
              <th scope="col" className="px-3 font-medium">Version</th>
              <th scope="col" className="px-3 font-medium">DOI</th>
              <th scope="col" className="px-3 font-medium">Verification</th>
              <th scope="col" className="px-3 text-right font-medium">Updated</th>
              {canEdit && <th scope="col" className="w-11 px-1" aria-label="Actions" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {visibleProtocols.map((p) => {
              const isSelected = selectedProtocol?.id === p.id;
              const stats = computeProtocolVerification(p.steps);
              const toggleRow = () =>
                setSelectedId((prev) => (prev === p.id ? null : p.id));

              return (
                <tr
                  key={p.id}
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
                    title={p.title}
                    className="px-3 font-medium text-foreground truncate max-w-[280px]"
                  >
                    {p.title}
                  </td>
                  <td className="px-3 font-mono text-12 text-foreground">
                    {p.version.startsWith('v') ? p.version : `v${p.version}`}
                  </td>
                  <td className="px-3" onClick={(e) => e.stopPropagation()}>
                    {p.doi ? (
                      <ArchivalTag
                        value={p.doi}
                        type="doi"
                        href={`https://doi.org/${p.doi}`}
                      />
                    ) : (
                      <span className="text-muted-foreground text-12">—</span>
                    )}
                  </td>
                  <td className="px-3">
                    <div className="flex items-center gap-2">
                      <Progress
                        value={stats.percent}
                        aria-label={`Verification progress for ${p.title}`}
                        className="h-1.5 w-20 [&>[data-slot=progress-indicator]]:bg-success"
                      />
                      <span className="tabular-nums text-11 text-muted-foreground">
                        {stats.verified}/{stats.total}
                      </span>
                    </div>
                  </td>
                  <td className="px-3 text-right tabular-nums text-12 text-muted-foreground">
                    {formatShortDate(p.updatedAt)}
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
                            aria-label={`Actions for ${p.title}`}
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
                            onClick={() => setPendingDelete({ id: p.id, title: p.title })}
                            className="h-8 gap-2.5 px-2.5 text-12 font-normal whitespace-nowrap cursor-pointer rounded-md outline-none"
                          >
                            <Trash2 className="size-3.5 shrink-0" strokeWidth={1.5} />
                            <span>Delete protocol</span>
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

      {/* Full-Height Protocol Sheet */}
      {selectedProtocol && (
        <ProtocolDetailPanel
          key={selectedProtocol.id}
          protocol={selectedProtocol}
          canEdit={canEdit}
          onUpdateSteps={(steps) => updateSteps({ id: selectedProtocol.id, steps })}
          onCopyCommand={(cmd) => void copyCommand(cmd)}
          onClose={() => setSelectedId(null)}
        />
      )}

      <ConfirmDeleteDialog
        open={Boolean(pendingDelete)}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
        title="Delete protocol"
        description="This standardized lab protocol and its verification checklist will be permanently deleted."
        itemName={pendingDelete?.title}
        isLoading={isDeleting}
        onConfirm={async () => {
          if (!pendingDelete) return;
          const targetId = pendingDelete.id;
          try {
            await deleteProtocol(targetId);
            if (selectedId === targetId) setSelectedId(null);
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
