'use client';

import React from 'react';
import { Paperclip } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/utils';
import type {
  Column,
  Item,
  Priority,
  ProjectMember,
} from '@/features/projects/project-id/work-items/types/item.types';
import { SingleDatePicker } from '@/features/projects/project-id/work-items/components/pickers/DatePicker';
import {
  LabsPicker,
  type LabRunSelection,
} from '@/features/projects/project-id/work-items/components/pickers/LabsPicker';
import { LabelPicker } from '@/features/projects/project-id/work-items/components/pickers/LabelPicker';
import { MemberPicker } from '@/features/projects/project-id/work-items/components/pickers/MemberPicker';
import { MilestonePicker } from '@/features/projects/project-id/work-items/components/pickers/MilestonePicker';
import { ParentPicker } from '@/features/projects/project-id/work-items/components/pickers/ParentPicker';
import { PriorityPicker } from '@/features/projects/project-id/work-items/components/pickers/PriorityPicker';
import { StatePicker } from '@/features/projects/project-id/work-items/components/pickers/StatePicker';

const pillBtnClass =
  'h-8 px-2.5 text-12 font-medium rounded-md border border-border bg-background hover:bg-muted text-foreground flex items-center gap-1.5 cursor-pointer transition-colors shadow-none shrink-0 relative before:absolute before:-inset-1 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring outline-none';

export interface CreateModalPropertiesBarProps {
  projectId: string;
  isSubmitting: boolean;
  columns: Column[];
  members: ProjectMember[];
  availableItems: Item[];
  columnId: string;
  setColumnId: (id: string) => void;
  priority: Priority;
  setPriority: (priority: Priority) => void;
  assigneeId: string | null;
  assigneeIds: string[];
  setAssignees: (ids: string[]) => void;
  labels: string[];
  setLabels: (labels: string[]) => void;
  startDate: string;
  setStartDate: (date: string) => void;
  dueDate: string;
  setDueDate: (date: string) => void;
  milestoneId: string | null;
  setMilestoneId: (id: string | null) => void;
  parentId: string | null;
  setParentId: (id: string | null) => void;
  selectedLabs: LabRunSelection[];
  onLabsChange: (runs: LabRunSelection[]) => void;
  showAttachCenter: boolean;
  totalAttachments: number;
  onToggleAttachCenter: () => void;
  openStatePopover: boolean;
  setOpenStatePopover: (open: boolean) => void;
  openPriorityPopover: boolean;
  setOpenPriorityPopover: (open: boolean) => void;
  openMemberPopover: boolean;
  setOpenMemberPopover: (open: boolean) => void;
  openLabelPopover: boolean;
  setOpenLabelPopover: (open: boolean) => void;
  openStartDatePopover: boolean;
  setOpenStartDatePopover: (open: boolean) => void;
  openDueDatePopover: boolean;
  setOpenDueDatePopover: (open: boolean) => void;
  openMilestonePopover: boolean;
  setOpenMilestonePopover: (open: boolean) => void;
  openParentPopover: boolean;
  setOpenParentPopover: (open: boolean) => void;
  openLabsPopover: boolean;
  setOpenLabsPopover: (open: boolean) => void;
}

export function CreateModalPropertiesBar({
  projectId,
  isSubmitting,
  columns,
  members,
  availableItems,
  columnId,
  setColumnId,
  priority,
  setPriority,
  assigneeId,
  assigneeIds,
  setAssignees,
  labels,
  setLabels,
  startDate,
  setStartDate,
  dueDate,
  setDueDate,
  milestoneId,
  setMilestoneId,
  parentId,
  setParentId,
  selectedLabs,
  onLabsChange,
  showAttachCenter,
  totalAttachments,
  onToggleAttachCenter,
  openStatePopover,
  setOpenStatePopover,
  openPriorityPopover,
  setOpenPriorityPopover,
  openMemberPopover,
  setOpenMemberPopover,
  openLabelPopover,
  setOpenLabelPopover,
  openStartDatePopover,
  setOpenStartDatePopover,
  openDueDatePopover,
  setOpenDueDatePopover,
  openMilestonePopover,
  setOpenMilestonePopover,
  openParentPopover,
  setOpenParentPopover,
  openLabsPopover,
  setOpenLabsPopover,
}: CreateModalPropertiesBarProps) {
  return (
    <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap py-0.5">
      {/* 1. Status / Column */}
      <StatePicker
        open={openStatePopover}
        onOpenChange={setOpenStatePopover}
        columnId={columnId}
        setColumnId={setColumnId}
        columns={columns}
        actionBtnClass={pillBtnClass}
        isReadOnly={isSubmitting}
      />

      {/* 2. Priority */}
      <PriorityPicker
        open={openPriorityPopover}
        onOpenChange={setOpenPriorityPopover}
        priority={priority}
        setPriority={setPriority}
        actionBtnClass={pillBtnClass}
        defaultLabel="Priority"
      />

      {/* 3. Assignees */}
      <MemberPicker
        open={openMemberPopover}
        onOpenChange={setOpenMemberPopover}
        assigneeId={assigneeId}
        setAssigneeId={(id) => setAssignees(id ? [id] : [])}
        assigneeIds={assigneeIds}
        setAssigneeIds={setAssignees}
        isMulti={true}
        members={members}
        actionBtnClass={pillBtnClass}
        triggerLabel="Assignees"
      />

      {/* 4. Labels */}
      <LabelPicker
        projectId={projectId}
        open={openLabelPopover}
        onOpenChange={setOpenLabelPopover}
        labels={labels}
        setLabels={(l) => {
          const updated = typeof l === 'function' ? l(labels) : l;
          setLabels(updated);
        }}
        actionBtnClass={pillBtnClass}
      />

      {/* 5. Start date */}
      <SingleDatePicker
        label="Start date"
        date={startDate}
        onSelectDate={setStartDate}
        open={openStartDatePopover}
        onOpenChange={setOpenStartDatePopover}
        actionBtnClass={pillBtnClass}
      />

      {/* 6. Due date */}
      <SingleDatePicker
        label="Due date"
        date={dueDate}
        onSelectDate={setDueDate}
        open={openDueDatePopover}
        onOpenChange={setOpenDueDatePopover}
        actionBtnClass={pillBtnClass}
      />

      {/* 7. Milestone */}
      <MilestonePicker
        open={openMilestonePopover}
        onOpenChange={setOpenMilestonePopover}
        milestoneId={milestoneId}
        setMilestoneId={setMilestoneId}
        projectId={projectId}
        actionBtnClass={pillBtnClass}
        isReadOnly={isSubmitting}
      />

      {/* 8. Parent */}
      <ParentPicker
        open={openParentPopover}
        onOpenChange={setOpenParentPopover}
        parentId={parentId}
        setParentId={setParentId}
        items={availableItems}
        actionBtnClass={pillBtnClass}
      />

      {/* 9. Labs */}
      {Boolean(projectId) && (
        <LabsPicker
          open={openLabsPopover}
          onOpenChange={setOpenLabsPopover}
          selectedRuns={selectedLabs}
          onSelectionChange={onLabsChange}
          projectId={projectId}
          actionBtnClass={pillBtnClass}
          isReadOnly={isSubmitting}
        />
      )}

      {/* 10. Attach */}
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={onToggleAttachCenter}
        className={cn(
          pillBtnClass,
          (showAttachCenter || totalAttachments > 0) &&
            'border-ring bg-muted text-foreground font-medium',
        )}
      >
        <Paperclip className="h-3.5 w-3.5 mr-1" />
        <span>
          {totalAttachments > 0 ? `Attach (${totalAttachments})` : 'Attach'}
        </span>
      </Button>
    </div>
  );
}
