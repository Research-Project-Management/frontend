'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { isPersonalSpaceId } from '@/shared/lib/space-scope';
import {
  Calendar,
  CheckCircle2,
  Circle,
  ExternalLink,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  Unlink,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { cn, formatDate } from '@/shared/lib/utils';
import {
  useLinkMilestoneWorkItems,
  useMilestoneDetailQuery,
  useUnlinkMilestoneWorkItem,
} from '../hooks/use-milestones';
import type { Milestone } from '../types/milestone.types';
import { AddMilestoneWorkItemsModal } from './AddMilestoneWorkItemsModal';
import { MilestoneExperimentsSummary } from './MilestoneExperimentsSummary';
import { Button } from "@/shared/components/ui/button";

interface MilestoneRowProps {
  projectId: string;
  milestone: Milestone;
  defaultExpanded?: boolean;
  onEdit: (milestone: Milestone) => void;
  onToggleComplete: (milestone: Milestone) => void;
  onDelete: (milestone: Milestone) => void;
}

export function MilestoneRow({
  projectId,
  milestone,
  defaultExpanded = false,
  onEdit,
  onToggleComplete,
  onDelete,
}: MilestoneRowProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [addModalOpen, setAddModalOpen] = useState(false);

  useEffect(() => {
    if (defaultExpanded) setExpanded(true);
  }, [defaultExpanded]);

  const { data: detail, isLoading: detailLoading } = useMilestoneDetailQuery(
    projectId,
    expanded || addModalOpen ? milestone.id : null,
  );
  const linkWorkItems = useLinkMilestoneWorkItems(projectId);
  const unlinkWorkItem = useUnlinkMilestoneWorkItem(projectId);

  const handleLinkWorkItems = async (workItemIds: string[]) => {
    try {
      await linkWorkItems.mutateAsync({
        milestoneId: milestone.id,
        workItemIds,
      });
      setExpanded(true);
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : 'Failed to add work items',
      );
    }
  };

  const handleUnlinkWorkItem = (workItemId: string) => {
    unlinkWorkItem.mutate(
      {
        milestoneId: milestone.id,
        workItemId,
      },
      {
        onError: (err: unknown) => {
          toast.error(
            err instanceof Error ? err.message : 'Failed to remove work item',
          );
        },
      },
    );
  };

  const isCompleted = milestone.status === 'completed';
  const isCancelled = milestone.status === 'cancelled';
  const { totalItems, completedItems, completionPercentage } = milestone.progress;
  const getWorkItemHref = (workItemId: string) =>
    isPersonalSpaceId(projectId)
      ? `/work-items?itemId=${workItemId}`
      : `/spaces/${projectId}/work-items?itemId=${workItemId}`;

  const isOverdue =
    Boolean(milestone.targetDate) &&
    !isCompleted &&
    !isCancelled &&
    new Date(milestone.targetDate!) < getTodayStart();

  return (
    <div className="border-b border-border last:border-b-0 bg-background">
      {/* Main Row */}
      <div
        onClick={() => setExpanded((v) => !v)}
        className="group flex items-center gap-3 px-4 py-2.5 hover:bg-muted/35 transition-colors cursor-pointer"
      >
        {/* Status Indicator */}
        <Button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleComplete(milestone);
          }}
          title={isCompleted ? 'Reopen milestone' : 'Mark as completed'}
          aria-label={isCompleted ? 'Reopen milestone' : 'Mark as completed'}
          variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent relative shrink-0 cursor-pointer text-muted-foreground hover:text-foreground transition-colors outline-none rounded-full focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-2 [@media(pointer:fine)]:before:hidden"
        >
          {isCompleted ? (
            <CheckCircle2 className="size-4 text-success" />
          ) : (
            <Circle className="size-4 text-muted-foreground" />
          )}
        </Button>

        {/* Title */}
        <div className="flex-1 min-w-0 text-left">
          <h2
            className={cn(
              'text-13 font-medium truncate',
              isCompleted || isCancelled
                ? 'text-muted-foreground'
                : 'text-foreground',
            )}
          >
            {milestone.name}
          </h2>
        </div>

        {/* Compact % Progress on < 640px */}
        <span className="sm:hidden text-11 font-mono text-muted-foreground tabular-nums shrink-0">
          {completionPercentage}%
        </span>

        {/* Progress Bar + Count */}
        <div className="hidden sm:flex items-center gap-2 shrink-0 w-32">
          <div className="w-20 h-1.5 rounded-full bg-muted overflow-hidden shrink-0">
            <div
              className={cn(
                'h-full transition-colors duration-200',
                isCompleted || completionPercentage === 100
                  ? 'bg-success'
                  : 'bg-warning',
              )}
              style={{ width: `${completionPercentage}%` }}
            />
          </div>
          <span className="text-11 font-mono text-muted-foreground tabular-nums w-9 text-right">
            {completedItems}/{totalItems}
          </span>
        </div>

        {/* Target Date */}
        <div className="hidden md:flex items-center gap-1.5 w-28 justify-end shrink-0">
          {milestone.targetDate ? (
            <span
              className={cn(
                'inline-flex items-center gap-1 text-11 font-mono tabular-nums',
                isOverdue ? 'text-destructive font-medium' : 'text-muted-foreground',
              )}
            >
              {formatDate(milestone.targetDate)}
            </span>
          ) : (
            <span className="text-11 text-muted-foreground/40">—</span>
          )}
        </div>

        {/* Row Actions */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              onClick={(e) => e.stopPropagation()}
              aria-label="Milestone actions"
              variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent relative size-7 flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-opacity opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 data-[state=open]:opacity-100 cursor-pointer shrink-0 outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1.5 [@media(pointer:fine)]:before:hidden"
            >
              <MoreHorizontal className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44 p-1">
            <DropdownMenuItem
              onClick={() => onToggleComplete(milestone)}
              className="flex items-center gap-2 text-12 cursor-pointer rounded-md"
            >
              {isCompleted ? (
                <>
                  <RotateCcw className="size-3.5 text-muted-foreground" />
                  <span>Reopen</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="size-3.5 text-muted-foreground" />
                  <span>Mark completed</span>
                </>
              )}
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => setAddModalOpen(true)}
              className="flex items-center gap-2 text-12 cursor-pointer rounded-md"
            >
              <Plus className="size-3.5 text-muted-foreground" />
              <span>Add work items</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => onEdit(milestone)}
              className="flex items-center gap-2 text-12 cursor-pointer rounded-md"
            >
              <Pencil className="size-3.5 text-muted-foreground" />
              <span>Edit</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => onDelete(milestone)}
              className="flex items-center gap-2 text-12 text-destructive focus:text-destructive focus:bg-destructive/10 cursor-pointer rounded-md"
            >
              <Trash2 className="size-3.5 text-destructive" />
              <span>Delete</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Expanded Details & Work Items */}
      {expanded && (
        <div className="pl-7 pr-4 pb-3 pt-1">
          {milestone.description && (
            <p className="text-12 text-muted-foreground max-w-xl pb-2 mb-1">
              {milestone.description}
            </p>
          )}
          {detailLoading ? (
            <div className="py-2 text-12 text-muted-foreground">
              Loading work items...
            </div>
          ) : !detail || detail.workItems.length === 0 ? (
            <div className="py-2 flex items-center justify-between text-12 text-muted-foreground">
              <span>No work items yet.</span>
              <Button
                type="button"
                onClick={() => setAddModalOpen(true)}
                variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent justify-start inline-flex items-center gap-1 text-12 text-foreground hover:underline font-medium cursor-pointer"
              >
                <Plus className="size-3.5" />
                Add work items
              </Button>
            </div>
          ) : (
            <>
              <div className="divide-y divide-border/50">
                {detail.workItems.map((wi) => (
                  <div
                    key={wi.id}
                    className="group/item flex items-center justify-between gap-3 py-1.5 px-2 -mx-2 rounded-md hover:bg-muted/50 transition-colors text-12"
                  >
                    <Link
                      href={getWorkItemHref(wi.id)}
                      className="flex items-center gap-2 min-w-0 flex-1"
                    >
                      {wi.identifier && (
                        <span className="font-mono text-11 text-muted-foreground tabular-nums shrink-0 w-12">
                          {wi.identifier}
                        </span>
                      )}
                      <span
                        className={cn(
                          'truncate',
                          wi.completed
                            ? 'line-through text-muted-foreground'
                            : 'text-foreground',
                        )}
                      >
                        {wi.title}
                      </span>
                    </Link>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="inline-flex items-center gap-1.5 text-11 text-muted-foreground">
                        <span
                          className="size-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: wi.state.color }}
                        />
                        {wi.state.name}
                      </span>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            type="button"
                            aria-label="Work item actions"
                            variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent relative size-6 flex items-center justify-center rounded text-muted-foreground hover:text-foreground hover:bg-muted opacity-0 group-hover/item:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 data-[state=open]:opacity-100 transition-opacity cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1.5 [@media(pointer:fine)]:before:hidden"
                          >
                            <MoreHorizontal className="size-3.5" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48 p-1">
                          <DropdownMenuItem asChild className="text-12 cursor-pointer rounded-md">
                            <Link
                              href={getWorkItemHref(wi.id)}
                              className="flex items-center gap-2"
                            >
                              <ExternalLink className="size-3.5 text-muted-foreground" />
                              <span>Open work item</span>
                            </Link>
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => handleUnlinkWorkItem(wi.id)}
                            className="flex items-center gap-2 text-12 text-destructive focus:text-destructive focus:bg-destructive/10 cursor-pointer rounded-md"
                          >
                            <Unlink className="size-3.5 text-destructive" />
                            <span>Remove from milestone</span>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                ))}
              </div>
              <div className="pt-2">
                <Button
                  type="button"
                  onClick={() => setAddModalOpen(true)}
                  variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent justify-start inline-flex items-center gap-1 text-12 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                >
                  <Plus className="size-3.5" />
                  Add work items
                </Button>
              </div>
              <MilestoneExperimentsSummary
                projectId={projectId}
                workItemIds={detail.workItems.map((w) => w.id)}
              />
            </>
          )}
        </div>
      )}

      <AddMilestoneWorkItemsModal
        open={addModalOpen}
        onOpenChange={setAddModalOpen}
        projectId={projectId}
        linkedWorkItemIds={(detail?.workItems ?? []).map((w) => w.id)}
        isSubmitting={linkWorkItems.isPending}
        onConfirm={handleLinkWorkItems}
      />
    </div>
  );
}

function getTodayStart(): Date {
  return new Date(new Date().toDateString());
}
