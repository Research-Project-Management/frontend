'use client';

import React, { useState } from 'react';
import {
  Trash2,
  Calendar,
  User,
  CheckCircle2,
  ChevronDown,
  Tag,
} from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { ConfirmDeleteDialog } from '@/shared/components/ui/confirm-delete-dialog';
import { PrioritySignalBarsIcon } from '@/shared/components/icons';
import { StatePicker } from '@/features/projects/project-id/work-items/components/pickers/StatePicker';
import { PriorityPicker } from '@/features/projects/project-id/work-items/components/pickers/PriorityPicker';
import { MemberPicker } from '@/features/projects/project-id/work-items/components/pickers/MemberPicker';
import { DatePicker } from '@/features/projects/project-id/work-items/components/pickers/DatePicker';
import { LabelPicker } from '@/features/projects/project-id/work-items/components/pickers/LabelPicker';
import type {
  Priority,
  BulkActionBarProps,
} from '@/features/projects/project-id/work-items/types/item.types';

export type { BulkActionBarProps };

const TRIGGER_BTN_CLASS =
  'h-8 text-12 font-medium text-foreground hover:bg-muted flex items-center gap-1.5 px-2.5 rounded-md cursor-pointer shrink-0 shadow-none border-0 bg-transparent';

export const BulkActionBar: React.FC<BulkActionBarProps> = ({
  projectId,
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
  onDeleteSelected,
  isUpdating = false,
}) => {
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [stateOpen, setStateOpen] = useState(false);
  const [priorityOpen, setPriorityOpen] = useState(false);
  const [assigneeOpen, setAssigneeOpen] = useState(false);
  const [dueDateOpen, setDueDateOpen] = useState(false);
  const [labelOpen, setLabelOpen] = useState(false);

  const count = selectedIds.length;

  if (count === 0) return null;

  return (
    <>
      <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-[calc(50%+4.9px)] z-50 bg-background/95 backdrop-blur-md border border-border rounded-md px-3 py-1.5 h-11 flex items-center gap-1 w-max max-w-[calc(100vw-2rem)] overflow-x-auto no-scrollbar shadow-overlay animate-in fade-in slide-in-from-bottom-3 duration-150 select-none">
        {/* Selection count + indeterminate minus checkbox to clear */}
        <Button
          type="button"
          onClick={onClearSelection}
          aria-label="Clear selection"
          variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-2 text-inherit hover:bg-transparent justify-start flex items-center gap-2 px-2 py-1 rounded-md hover:bg-muted text-12 font-medium text-foreground cursor-pointer transition-colors shrink-0 outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          <Checkbox
            checked="indeterminate"
            tabIndex={-1}
            aria-hidden="true"
            className="pointer-events-none data-[state=indeterminate]:bg-background data-[state=indeterminate]:text-foreground data-[state=indeterminate]:border-border"
          />
          <span className="font-mono text-11 tabular-nums">{count} selected</span>
        </Button>

        {/* State */}
        <StatePicker
          open={stateOpen}
          onOpenChange={setStateOpen}
          columnId=""
          columns={columns}
          isReadOnly={isUpdating}
          setColumnId={(colId) => onUpdateState(colId)}
        >
          <Button variant="ghost" size="sm" disabled={isUpdating} className={TRIGGER_BTN_CLASS}>
            <CheckCircle2 className="size-3.5 text-foreground shrink-0" />
            <span>State</span>
            <ChevronDown className="size-3 text-muted-foreground shrink-0" />
          </Button>
        </StatePicker>

        {/* Priority */}
        <PriorityPicker
          open={priorityOpen}
          onOpenChange={setPriorityOpen}
          priority={'none' as Priority}
          isReadOnly={isUpdating}
          setPriority={(p) => onUpdatePriority(p)}
        >
          <Button variant="ghost" size="sm" disabled={isUpdating} className={TRIGGER_BTN_CLASS}>
            <PrioritySignalBarsIcon className="size-3.5 shrink-0" />
            <span>Priority</span>
            <ChevronDown className="size-3 text-muted-foreground shrink-0" />
          </Button>
        </PriorityPicker>

        {/* Assignee */}
        <MemberPicker
          open={assigneeOpen}
          onOpenChange={setAssigneeOpen}
          assigneeId={null}
          members={members}
          disabled={isUpdating}
          setAssigneeId={(id) => onUpdateAssignee(id)}
        >
          <Button variant="ghost" size="sm" disabled={isUpdating} className={TRIGGER_BTN_CLASS}>
            <User className="size-3.5 text-foreground shrink-0" />
            <span>Assignee</span>
            <ChevronDown className="size-3 text-muted-foreground shrink-0" />
          </Button>
        </MemberPicker>

        {/* Due Date (real calendar picker) */}
        <DatePicker
          open={dueDateOpen}
          onOpenChange={setDueDateOpen}
          date={undefined}
          label="Due date"
          isReadOnly={isUpdating}
          onSelectDate={(iso) => onUpdateDueDate(iso)}
        >
          <Button variant="ghost" size="sm" disabled={isUpdating} className={TRIGGER_BTN_CLASS}>
            <Calendar className="size-3.5 text-foreground shrink-0" />
            <span>Due date</span>
            <ChevronDown className="size-3 text-muted-foreground shrink-0" />
          </Button>
        </DatePicker>

        {/* Labels (reuses project LabelPicker with search + checkboxes) */}
        {labels.length > 0 && onAddLabel && (
          <LabelPicker
            projectId={projectId}
            open={labelOpen}
            onOpenChange={setLabelOpen}
            selectedLabelIds={[]}
            disabled={isUpdating}
            onToggleLabel={(labelId) => {
              onAddLabel(labelId);
              setLabelOpen(false);
            }}
          >
            <Button variant="ghost" size="sm" disabled={isUpdating} className={TRIGGER_BTN_CLASS}>
              <Tag className="size-3.5 text-foreground shrink-0" />
              <span>Labels</span>
              <ChevronDown className="size-3 text-muted-foreground shrink-0" />
            </Button>
          </LabelPicker>
        )}

        {/* Delete */}
        <Button
          variant="ghost"
          size="sm"
          disabled={isUpdating}
          onClick={() => setDeleteDialogOpen(true)}
          aria-label="Delete selected work items"
          className="h-8 text-12 font-medium text-destructive hover:text-destructive hover:bg-destructive/10 flex items-center gap-1.5 px-2.5 rounded-md cursor-pointer shrink-0"
        >
          <Trash2 className="size-3.5 shrink-0" />
          <span>Delete</span>
        </Button>
      </div>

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
    </>
  );
};
