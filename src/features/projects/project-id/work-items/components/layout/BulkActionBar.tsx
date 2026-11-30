'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Trash2,
  Calendar,
  User,
  RotateCcw,
  CheckCircle2,
  UserMinus,
  ChevronDown,
  Archive,
  Tag,
} from 'lucide-react';
import { addDays, format, endOfWeek } from 'date-fns';
import { Button } from '@/shared/components/ui/button';
import { ConfirmDeleteDialog } from '@/shared/components/ui/confirm-delete-dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { Separator } from '@/shared/components/ui/separator';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/components/ui/avatar';
import { LabelChip } from '@/features/projects/project-id/work-items/components/pickers/LabelPicker';
import {
  StatusIcon,
  PrioritySignalBarsIcon,
  UrgentPriorityBoxIcon,
  HighPriorityBoxIcon,
  MediumPriorityBoxIcon,
  LowPriorityBoxIcon,
  NonePriorityBoxIcon,
} from '@/shared/components/icons';
import type {
  Priority,
  ProjectMember,
  BulkActionBarProps,
} from '@/features/projects/project-id/work-items/types/item.types';
import { PRIORITY_CONFIG } from '@/features/projects/project-id/work-items/types/item.types';

export type { BulkActionBarProps };

const PRIORITY_ICONS: Record<Priority, React.ComponentType<{ className?: string }>> = {
  urgent: UrgentPriorityBoxIcon,
  high: HighPriorityBoxIcon,
  medium: MediumPriorityBoxIcon,
  low: LowPriorityBoxIcon,
  none: NonePriorityBoxIcon,
};

export const BulkActionBar: React.FC<BulkActionBarProps> = ({
  selectedIds = [],
  columns,
  members,
  labels = [],
  onClearSelection,
  onUpdateState,
  onUpdatePriority,
  onUpdateAssignee,
  onUpdateDueDate,
  onAddLabel,
  onClearLabels,
  onDeleteSelected,
  onArchiveSelected,
  onRestoreSelected,
  isArchivedView = false,
  isUpdating = false,
}) => {
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [archiveDialogOpen, setArchiveDialogOpen] = useState(false);
  const [restoreDialogOpen, setRestoreDialogOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted || selectedIds.length === 0 || typeof document === 'undefined') return null;

  const count = selectedIds.length;

  return createPortal(
    <>
      <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 bg-background/95 backdrop-blur-md border border-border rounded-md px-3.5 py-1.5 h-11 flex items-center gap-1.5 w-max max-w-[calc(100vw-2rem)] overflow-x-auto no-scrollbar shadow-overlay animate-in fade-in slide-in-from-bottom-3 duration-200 select-none">
        {/* Selection count badge */}
        <div className="flex items-center gap-1.5 bg-muted px-2 py-1 rounded-md text-12 font-medium text-foreground shrink-0">
          <span className="font-mono text-11 tabular-nums">{count} selected</span>
          <button
            type="button"
            onClick={onClearSelection}
            className="text-muted-foreground hover:text-foreground hover:bg-background/60 p-0.5 rounded-sm cursor-pointer transition-colors relative before:absolute before:-inset-1 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring outline-none"
            title="Clear selection"
            aria-label="Clear selection"
          >
            <X className="size-3 shrink-0" />
          </button>
        </div>

        <Separator orientation="vertical" className="h-4 mx-0.5" />

        {/* State Selector */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              disabled={isUpdating}
              className="h-8 text-12 font-medium text-foreground hover:bg-muted flex items-center gap-1.5 px-2.5 rounded-md cursor-pointer shrink-0 relative before:absolute before:-inset-1 md:before:hidden"
            >
              <CheckCircle2 className="size-3.5 text-foreground shrink-0" />
              <span>State</span>
              <ChevronDown className="size-3 text-muted-foreground shrink-0" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="center"
            className="w-48 p-1 rounded-md border-border bg-popover shadow-overlay"
          >
            {columns.map((col) => (
              <DropdownMenuItem
                key={col.id}
                onClick={() => onUpdateState(col.id)}
                className="text-12 cursor-pointer flex items-center gap-2 py-1.5 rounded-md"
              >
                <StatusIcon
                  id={col.id}
                  title={col.title || col.name}
                  group={col.group || col.slug}
                  color={col.color || col.accentColor}
                  className="size-3.5 shrink-0"
                />
                <span className="truncate">{col.title || col.name}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Priority Selector */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              disabled={isUpdating}
              className="h-8 text-12 font-medium text-foreground hover:bg-muted flex items-center gap-1.5 px-2.5 rounded-md cursor-pointer shrink-0 relative before:absolute before:-inset-1 md:before:hidden"
            >
              <PrioritySignalBarsIcon className="size-3.5 shrink-0" />
              <span>Priority</span>
              <ChevronDown className="size-3 text-muted-foreground shrink-0" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="center"
            className="w-40 p-1 rounded-md border-border bg-popover shadow-overlay"
          >
            {(Object.keys(PRIORITY_CONFIG) as Priority[]).map((pKey) => {
              const cfg = PRIORITY_CONFIG[pKey];
              const Icon = PRIORITY_ICONS[pKey] || NonePriorityBoxIcon;
              return (
                <DropdownMenuItem
                  key={pKey}
                  onClick={() => onUpdatePriority(pKey)}
                  className="text-12 cursor-pointer flex items-center gap-2 py-1.5 rounded-md text-foreground"
                >
                  <Icon className="size-3.5 shrink-0" />
                  <span>{cfg.label}</span>
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Assignee Selector */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              disabled={isUpdating}
              className="h-8 text-12 font-medium text-foreground hover:bg-muted flex items-center gap-1.5 px-2.5 rounded-md cursor-pointer shrink-0 relative before:absolute before:-inset-1 md:before:hidden"
            >
              <User className="size-3.5 text-foreground shrink-0" />
              <span>Assignee</span>
              <ChevronDown className="size-3 text-muted-foreground shrink-0" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="center"
            className="w-52 p-1 rounded-md border-border bg-popover shadow-overlay max-h-56 overflow-y-auto"
          >
            <DropdownMenuItem
              onClick={() => onUpdateAssignee(null)}
              className="text-12 cursor-pointer flex items-center gap-2 py-1.5 rounded-md text-muted-foreground"
            >
              <UserMinus className="size-3.5 shrink-0" />
              <span>Unassign</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {members.map((m: ProjectMember) => {
              const u = m.user || m;
              const memberId = m.user?.id || m.userId || m.id || u.id;
              const name = u.name || 'Member';
              return (
                <DropdownMenuItem
                  key={memberId}
                  onClick={() => onUpdateAssignee(memberId || null)}
                  className="text-12 cursor-pointer flex items-center gap-2 py-1.5 rounded-md"
                >
                  <Avatar className="size-4.5 rounded-full shrink-0">
                    <AvatarImage src={u.avatar || ''} />
                    <AvatarFallback className="text-9">
                      {name.slice(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <span className="truncate">{name}</span>
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Due Date Selector */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              disabled={isUpdating}
              className="h-8 text-12 font-medium text-foreground hover:bg-muted flex items-center gap-1.5 px-2.5 rounded-md cursor-pointer shrink-0 relative before:absolute before:-inset-1 md:before:hidden"
            >
              <Calendar className="size-3.5 text-foreground shrink-0" />
              <span>Due Date</span>
              <ChevronDown className="size-3 text-muted-foreground shrink-0" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="center"
            className="w-44 p-1 rounded-md border-border bg-popover shadow-overlay"
          >
            <DropdownMenuItem
              onClick={() => onUpdateDueDate(new Date().toISOString())}
              className="text-12 cursor-pointer py-1.5 rounded-md"
            >
              Today ({format(new Date(), 'MMM d')})
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => onUpdateDueDate(addDays(new Date(), 1).toISOString())}
              className="text-12 cursor-pointer py-1.5 rounded-md"
            >
              Tomorrow ({format(addDays(new Date(), 1), 'MMM d')})
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => onUpdateDueDate(endOfWeek(new Date()).toISOString())}
              className="text-12 cursor-pointer py-1.5 rounded-md"
            >
              End of week
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => onUpdateDueDate(addDays(new Date(), 7).toISOString())}
              className="text-12 cursor-pointer py-1.5 rounded-md"
            >
              In 1 week
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => onUpdateDueDate(null)}
              className="text-12 cursor-pointer py-1.5 rounded-md text-muted-foreground"
            >
              Clear due date
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Label Selector */}
        {labels && labels.length > 0 && onAddLabel && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                disabled={isUpdating}
                className="h-8 text-12 font-medium text-foreground hover:bg-muted flex items-center gap-1.5 px-2.5 rounded-md cursor-pointer shrink-0 relative before:absolute before:-inset-1 md:before:hidden"
              >
                <Tag className="size-3.5 text-foreground shrink-0" />
                <span>Label</span>
                <ChevronDown className="size-3 text-muted-foreground shrink-0" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="center"
              className="w-52 p-1 rounded-md border-border bg-popover shadow-overlay max-h-56 overflow-y-auto"
            >
              {labels.map((lbl) => (
                <DropdownMenuItem
                  key={lbl.id}
                  onClick={() => onAddLabel(lbl.id)}
                  className="text-12 cursor-pointer flex items-center gap-2 py-1.5 rounded-md"
                >
                  <LabelChip
                    name={lbl.name}
                    color={lbl.color}
                    maxWidthClass="max-w-[172px]"
                  />
                </DropdownMenuItem>
              ))}
              {onClearLabels && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={onClearLabels}
                    className="text-12 cursor-pointer py-1.5 rounded-md text-muted-foreground"
                  >
                    Clear all labels
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        <Separator orientation="vertical" className="h-4 mx-0.5" />

        {isArchivedView && onRestoreSelected && (
          <Button
            variant="ghost"
            size="sm"
            disabled={isUpdating}
            onClick={() => setRestoreDialogOpen(true)}
            className="h-8 text-12 font-medium text-foreground hover:bg-muted flex items-center gap-1.5 px-2.5 rounded-md cursor-pointer shrink-0 relative before:absolute before:-inset-1 md:before:hidden"
            title="Restore selected work items"
          >
            <RotateCcw className="size-3.5 shrink-0" />
            <span>Restore</span>
          </Button>
        )}

        {!isArchivedView && onArchiveSelected && (
          <Button
            variant="ghost"
            size="sm"
            disabled={isUpdating}
            onClick={() => setArchiveDialogOpen(true)}
            className="h-8 text-12 font-medium text-foreground hover:bg-muted flex items-center gap-1.5 px-2.5 rounded-md cursor-pointer shrink-0 relative before:absolute before:-inset-1 md:before:hidden"
            title="Archive selected work items"
          >
            <Archive className="size-3.5 shrink-0" />
            <span>Archive</span>
          </Button>
        )}

        <Button
          variant="ghost"
          size="sm"
          disabled={isUpdating}
          onClick={() => setDeleteDialogOpen(true)}
          className="h-8 text-12 font-medium text-destructive hover:text-destructive hover:bg-destructive/10 flex items-center gap-1.5 px-2.5 rounded-md cursor-pointer shrink-0 relative before:absolute before:-inset-1 md:before:hidden"
          title="Delete selected work items"
        >
          <Trash2 className="size-3.5 shrink-0" />
          <span>Delete</span>
        </Button>
      </div>

      <ConfirmDeleteDialog
        open={restoreDialogOpen}
        onOpenChange={setRestoreDialogOpen}
        title={`Restore ${count} work items?`}
        description={`These ${count} work items will be restored to active views.`}
        confirmLabel={`Restore ${count} items`}
        loadingLabel="Restoring..."
        icon={<RotateCcw className="size-4 shrink-0" />}
        variant="primary"
        isLoading={isUpdating}
        onConfirm={() => {
          setRestoreDialogOpen(false);
          onRestoreSelected?.();
        }}
      />

      <ConfirmDeleteDialog
        open={archiveDialogOpen}
        onOpenChange={setArchiveDialogOpen}
        title={`Archive ${count} work items?`}
        description={`These ${count} work items will be moved to the archive and hidden from active views.`}
        confirmLabel={`Archive ${count} items`}
        loadingLabel="Archiving..."
        icon={<Archive className="size-4 shrink-0" />}
        variant="primary"
        isLoading={isUpdating}
        onConfirm={() => {
          setArchiveDialogOpen(false);
          onArchiveSelected?.();
        }}
      />

      <ConfirmDeleteDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        title={`Delete ${count} work items?`}
        description={`Are you sure you want to delete these ${count} work items? This action cannot be undone.`}
        confirmLabel={`Delete ${count} items`}
        loadingLabel="Deleting..."
        variant="destructive"
        isLoading={isUpdating}
        onConfirm={() => {
          setDeleteDialogOpen(false);
          onDeleteSelected();
        }}
      />
    </>,
    document.body
  );
};
