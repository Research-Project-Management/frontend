'use client';

import React, { useState } from 'react';
import { ChevronDown, ChevronRight, MoreVertical, Trash2, X } from 'lucide-react';
import { WorkspaceRowListSkeleton } from '@/shared/components/layout/WorkspaceSkeleton';
import { ArchivalTag } from '@/shared/components/ui/archival-tag';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { ConfirmDeleteDialog } from '@/shared/components/ui/confirm-delete-dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { Input } from '@/shared/components/ui/input';
import { PlaneEmptyState } from '@/shared/components/ui/PlaneEmptyState';
import { PlaneErrorState } from '@/shared/components/ui/PlaneErrorState';
import { cn } from '@/shared/lib/utils';
import { useProtocolsCoordinator } from '../core/repro.coordinator';
import {
  computeProtocolVerification,
  formatShortDate,
} from '../core/repro.vm';
import type { ProtocolItem } from '../types/repro.types';

interface ProtocolViewProps {
  spaceId: string | null;
  canEdit: boolean;
}

export function ProtocolView({ spaceId, canEdit }: ProtocolViewProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftCmd, setDraftCmd] = useState('');
  const [pendingDelete, setPendingDelete] = useState<{ id: string; title: string } | null>(
    null,
  );

  const {
    visibleProtocols,
    isLoading,
    isError,
    error,
    updateSteps,
    deleteProtocol,
    isDeleting,
  } = useProtocolsCoordinator(spaceId);

  const handleToggleStep = (protocol: ProtocolItem, stepIdx: number) => {
    if (!canEdit) return;
    const nextSteps = protocol.steps.map((s, idx) =>
      idx === stepIdx ? { ...s, isVerified: !s.isVerified } : s,
    );
    updateSteps({ id: protocol.id, steps: nextSteps });
  };

  const handleRemoveStep = (protocol: ProtocolItem, stepIdx: number) => {
    if (!canEdit) return;
    const nextSteps = protocol.steps
      .filter((_, idx) => idx !== stepIdx)
      .map((s, idx) => ({ ...s, stepNumber: idx + 1 }));
    updateSteps({ id: protocol.id, steps: nextSteps });
  };

  const handleAddStep = (protocol: ProtocolItem) => {
    const cleanTitle = draftTitle.trim();
    if (!canEdit || !cleanTitle) return;
    const current = Array.isArray(protocol.steps) ? protocol.steps : [];
    const nextSteps = [
      ...current,
      {
        stepNumber: current.length + 1,
        title: cleanTitle,
        commandOrAction: draftCmd.trim() || cleanTitle,
        isVerified: false,
      },
    ];
    updateSteps({ id: protocol.id, steps: nextSteps });
    setDraftTitle('');
    setDraftCmd('');
  };

  if (isLoading) {
    return <WorkspaceRowListSkeleton rows={8} variant="work-items" />;
  }

  if (isError) {
    return (
      <PlaneErrorState
        title="Unable to load protocols"
        description="An error occurred while loading standardized lab protocols."
        error={error instanceof Error ? error : new Error('Failed to load protocols')}
      />
    );
  }

  if (visibleProtocols.length === 0) {
    return (
      <PlaneEmptyState
        variant="experiments"
        title="No research protocols defined"
        description="Document repeatable experimental procedures and step-by-step verification checklists."
      />
    );
  }

  return (
    <div className="h-full overflow-auto">
      <table className="w-full min-w-[640px] border-collapse text-left text-13">
        <thead className="sticky top-0 z-10 border-b border-border bg-background text-12 font-medium text-foreground select-none">
          <tr className="h-8">
            <th scope="col" className="w-8 pl-2" aria-label="Expand protocol" />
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
            const isExpanded = expandedId === p.id;
            const stats = computeProtocolVerification(p.steps);
            const toggleRow = () =>
              setExpandedId((prev) => (prev === p.id ? null : p.id));

            return (
              <React.Fragment key={p.id}>
                <tr
                  tabIndex={0}
                  aria-expanded={isExpanded}
                  onClick={toggleRow}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      toggleRow();
                    }
                  }}
                  className={cn(
                    'group h-8 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary',
                    isExpanded ? 'bg-muted/60 font-medium' : 'hover:bg-muted',
                  )}
                >
                  <td className="pl-2.5 text-muted-foreground">
                    {isExpanded ? (
                      <ChevronDown className="size-3.5 shrink-0" strokeWidth={1.5} />
                    ) : (
                      <ChevronRight className="size-3.5 shrink-0" strokeWidth={1.5} />
                    )}
                  </td>
                  <td className="px-3 text-foreground truncate max-w-[320px]">{p.title}</td>
                  <td className="px-3 font-mono text-12 text-foreground">
                    {p.version.startsWith('v') ? p.version : `v${p.version}`}
                  </td>
                  <td className="px-3">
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
                      <div
                        role="progressbar"
                        aria-label={`Verification progress for ${p.title}`}
                        aria-valuenow={stats.percent}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        className="h-1.5 w-20 rounded-full bg-muted overflow-hidden"
                      >
                        <div
                          style={{ width: `${stats.percent}%` }}
                          className="h-full bg-success transition-[width] duration-200 ease-out"
                        />
                      </div>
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
                          <button
                            type="button"
                            aria-label={`Actions for ${p.title}`}
                            className="relative inline-flex size-6 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-background border border-transparent hover:border-border data-[state=open]:bg-background data-[state=open]:border-border data-[state=open]:text-foreground opacity-0 [@media(hover:none)]:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100 data-[state=open]:opacity-100 transition-all cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-2 md:before:hidden"
                          >
                            <MoreVertical className="size-3.5 shrink-0" strokeWidth={1.5} />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent
                          align="end"
                          sideOffset={4}
                          collisionPadding={12}
                          onCloseAutoFocus={(e) => e.preventDefault()}
                          className="min-w-[11rem] w-max p-1.5 rounded-md border border-border bg-popover text-popover-foreground z-50 shadow-raised-200 select-none"
                        >
                          <DropdownMenuItem
                            onClick={() => setPendingDelete({ id: p.id, title: p.title })}
                            className="h-8 gap-2.5 px-2.5 text-12 font-normal whitespace-nowrap cursor-pointer text-destructive focus:text-destructive hover:bg-destructive/10 focus:bg-destructive/10 rounded-md outline-none"
                          >
                            <Trash2 className="size-3.5 text-destructive shrink-0" strokeWidth={1.5} />
                            <span>Delete protocol</span>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  )}
                </tr>

                {isExpanded && (
                  <tr>
                    <td colSpan={canEdit ? 7 : 6} className="p-0">
                      <div className="px-8 py-3 bg-muted/20 space-y-2.5">
                        {p.abstract && (
                          <p className="text-12 text-muted-foreground leading-relaxed max-w-[70ch]">
                            {p.abstract}
                          </p>
                        )}
                        {Array.isArray(p.steps) && p.steps.length > 0 ? (
                          <div className="space-y-1.5">
                            {p.steps.map((step, idx) => (
                              <div
                                key={`${p.id}-step-${step.stepNumber}-${idx}`}
                                className="flex items-start gap-2.5 rounded-md bg-background px-3 py-2 text-12"
                              >
                                <Checkbox
                                  checked={step.isVerified}
                                  disabled={!canEdit}
                                  onCheckedChange={() => handleToggleStep(p, idx)}
                                  aria-label={`Verify ${step.title}`}
                                  className="mt-0.5 size-3.5 border-border data-[state=checked]:border-primary shrink-0"
                                />
                                <div className="min-w-0 flex-1 space-y-1">
                                  <div className="flex items-center justify-between gap-2">
                                    <span
                                      className={cn(
                                        'font-medium text-foreground',
                                        step.isVerified && 'text-muted-foreground line-through',
                                      )}
                                    >
                                      {step.title}
                                    </span>
                                    <div className="flex items-center gap-1.5">
                                      {step.duration && (
                                        <span className="font-mono text-11 text-muted-foreground">
                                          {step.duration}
                                        </span>
                                      )}
                                      {canEdit && (
                                        <button
                                          type="button"
                                          aria-label={`Remove step ${step.title}`}
                                          onClick={() => handleRemoveStep(p, idx)}
                                          className="size-5 inline-flex items-center justify-center rounded-sm text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
                                        >
                                          <X className="size-3" strokeWidth={1.5} />
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                  {step.commandOrAction && (
                                    <pre className="rounded-sm bg-muted/50 px-2 py-1 font-mono text-11 text-foreground overflow-x-auto">
                                      {step.commandOrAction}
                                    </pre>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-12 text-muted-foreground">
                            No procedural steps recorded yet.
                          </p>
                        )}

                        {canEdit && (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <Input
                              value={draftTitle}
                              onChange={(e) => setDraftTitle(e.target.value)}
                              placeholder="New step title..."
                              aria-label="New protocol step title"
                              className="h-8 flex-1 min-w-[180px] text-12 bg-background border-border rounded-md"
                            />
                            <Input
                              value={draftCmd}
                              onChange={(e) => setDraftCmd(e.target.value)}
                              placeholder="Command (optional)"
                              aria-label="New protocol step command"
                              className="h-8 flex-1 min-w-[200px] text-11 font-mono bg-background border-border rounded-md"
                            />
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={!draftTitle.trim()}
                              onClick={() => handleAddStep(p)}
                              className="h-8 px-3 text-12 font-medium rounded-md shadow-none cursor-pointer"
                            >
                              Add step
                            </Button>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                )}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>

      <ConfirmDeleteDialog
        open={Boolean(pendingDelete)}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
        title="Delete protocol"
        description="Linked experiment groups and runs will detach from this protocol."
        itemName={pendingDelete?.title}
        confirmLabel="Delete protocol"
        loadingLabel="Deleting..."
        isLoading={isDeleting}
        icon={<Trash2 className="size-4 shrink-0" strokeWidth={1.5} />}
        onConfirm={async () => {
          if (!pendingDelete) return;
          await deleteProtocol(pendingDelete.id);
          setPendingDelete(null);
        }}
      />
    </div>
  );
}
