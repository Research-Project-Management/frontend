'use client';

import React from 'react';
import { Check, Flag, Plus, X } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { cn } from '@/shared/lib/utils';
import type {
  Column,
  Item,
  ItemMutationInput,
  Priority,
  ProjectMember,
} from '@/features/projects/project-id/work-items/types/item.types';
import { StatePicker } from '@/features/projects/project-id/work-items/components/pickers/StatePicker';
import { PriorityPicker } from '@/features/projects/project-id/work-items/components/pickers/PriorityPicker';
import { MemberPicker } from '@/features/projects/project-id/work-items/components/pickers/MemberPicker';
import { SingleDatePicker } from '@/features/projects/project-id/work-items/components/pickers/DatePicker';
import { ParentPicker } from '@/features/projects/project-id/work-items/components/pickers/ParentPicker';
import { LabelChip, LabelPicker } from '@/features/projects/project-id/work-items/components/pickers/LabelPicker';
import { WorkItemExperimentsBlock } from './WorkItemExperimentsBlock';

export interface DetailModalPropertiesSidebarProps {
  workItemId?: string | null;
  isReadOnly: boolean;
  inspectorBtnClass: string;
  currentPayload: ItemMutationInput;
  safeSave: (payload: ItemMutationInput, targetId?: string) => void;
  openStatePopover: boolean;
  setOpenStatePopover: (open: boolean) => void;
  columnId: string;
  handleColumnChange: (colId: string) => void;
  columns: Column[];
  openPriorityPopover: boolean;
  setOpenPriorityPopover: (open: boolean) => void;
  priority: Priority;
  setPriority: (p: Priority) => void;
  openMemberPopover: boolean;
  setOpenMemberPopover: (open: boolean) => void;
  assigneeId: string | null;
  setAssigneeId: (id: string | null) => void;
  assigneeIds: string[];
  setAssigneeIds: (ids: string[]) => void;
  members: ProjectMember[];
  startDate: string;
  setStartDate: (d: string) => void;
  openStartDatePopover: boolean;
  setOpenStartDatePopover: (open: boolean) => void;
  dueDate: string;
  setDueDate: (d: string) => void;
  openDueDatePopover: boolean;
  setOpenDueDatePopover: (open: boolean) => void;
  openParentPopover: boolean;
  setOpenParentPopover: (open: boolean) => void;
  parentId: string | null;
  setParentId: (id: string | null) => void;
  availableItems: Item[];
  milestoneId: string | null;
  setMilestoneId: (id: string | null) => void;
  projectMilestones: Array<{ id: string; name: string }>;
  openLabelPopover: boolean;
  setOpenLabelPopover: (open: boolean) => void;
  labels: string[];
  setLabels: React.Dispatch<React.SetStateAction<string[]>>;
  resolvedLabels: Array<{ id: string; name: string; color: string }>;
  authorName: string;
  createdAtFormatted?: string | null;
  updatedAtFormatted?: string | null;
  descriptionLastEdited?: string | null;
}

export function DetailModalPropertiesSidebar({
  workItemId,
  isReadOnly,
  inspectorBtnClass,
  currentPayload,
  safeSave,
  openStatePopover,
  setOpenStatePopover,
  columnId,
  handleColumnChange,
  columns,
  openPriorityPopover,
  setOpenPriorityPopover,
  priority,
  setPriority,
  openMemberPopover,
  setOpenMemberPopover,
  assigneeId,
  setAssigneeId,
  assigneeIds,
  setAssigneeIds,
  members,
  startDate,
  setStartDate,
  openStartDatePopover,
  setOpenStartDatePopover,
  dueDate,
  setDueDate,
  openDueDatePopover,
  setOpenDueDatePopover,
  openParentPopover,
  setOpenParentPopover,
  parentId,
  setParentId,
  availableItems,
  milestoneId,
  setMilestoneId,
  projectMilestones,
  openLabelPopover,
  setOpenLabelPopover,
  labels,
  setLabels,
  resolvedLabels,
  authorName,
  createdAtFormatted,
  updatedAtFormatted,
  descriptionLastEdited,
}: DetailModalPropertiesSidebarProps) {
  return (
    <div className="w-full rounded-md border border-border/60 bg-muted/20 p-3.5 space-y-3">
      <div className="space-y-3">
        <h3 className="text-11 font-semibold uppercase tracking-wider text-muted-foreground select-none">
          Properties
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-xs">
          {/* Status */}
          <div className="grid grid-cols-[84px_1fr] items-center gap-2 min-h-8">
            <span className="text-muted-foreground text-12 select-none">Status</span>
            <div className="flex items-center min-w-0">
              <StatePicker
                open={openStatePopover}
                onOpenChange={setOpenStatePopover}
                columnId={columnId}
                setColumnId={handleColumnChange}
                columns={columns}
                actionBtnClass={inspectorBtnClass}
                isReadOnly={isReadOnly}
              />
            </div>
          </div>

          {/* Priority */}
          <div className="grid grid-cols-[84px_1fr] items-center gap-2 min-h-8">
            <span className="text-muted-foreground text-12 select-none">Priority</span>
            <div className="flex items-center min-w-0">
              <PriorityPicker
                open={openPriorityPopover}
                onOpenChange={setOpenPriorityPopover}
                priority={priority}
                setPriority={(p) => {
                  setPriority(p);
                  safeSave({ ...currentPayload, priority: p });
                }}
                actionBtnClass={inspectorBtnClass}
              />
            </div>
          </div>

          {/* Assignees */}
          <div className="grid grid-cols-[84px_1fr] items-center gap-2 min-h-8">
            <span className="text-muted-foreground text-12 select-none">Assignees</span>
            <div className="flex items-center min-w-0">
              <MemberPicker
                open={openMemberPopover}
                onOpenChange={setOpenMemberPopover}
                assigneeId={assigneeId}
                setAssigneeId={(id) => {
                  setAssigneeId(id);
                  safeSave({ ...currentPayload, assigneeId: id });
                }}
                assigneeIds={assigneeIds}
                setAssigneeIds={(ids) => {
                  setAssigneeIds(ids);
                  setAssigneeId(ids[0] ?? null);
                  safeSave({
                    ...currentPayload,
                    assigneeIds: ids,
                    assigneeId: ids[0] ?? null,
                  });
                }}
                isMulti={true}
                members={members}
                actionBtnClass={inspectorBtnClass}
              />
            </div>
          </div>

          {/* Start date */}
          <div className="grid grid-cols-[84px_1fr] items-center gap-2 min-h-8">
            <span className="text-muted-foreground text-12 select-none">Start date</span>
            <div className="flex items-center gap-1 min-w-0">
              <SingleDatePicker
                label="Set date"
                date={startDate}
                onSelectDate={(d) => {
                  setStartDate(d);
                  safeSave({ ...currentPayload, startDate: d || null });
                }}
                open={openStartDatePopover}
                onOpenChange={setOpenStartDatePopover}
                actionBtnClass={inspectorBtnClass}
                isReadOnly={isReadOnly}
              />
              {startDate && !isReadOnly && (
                <button
                  type="button"
                  onClick={() => {
                    setStartDate('');
                    safeSave({ ...currentPayload, startDate: null });
                  }}
                  title="Clear start date"
                  aria-label="Clear start date"
                  className="inline-flex size-6 items-center justify-center rounded text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer shrink-0"
                >
                  <X className="size-3" />
                </button>
              )}
            </div>
          </div>

          {/* Due date */}
          <div className="grid grid-cols-[84px_1fr] items-center gap-2 min-h-8">
            <span className="text-muted-foreground text-12 select-none">Due date</span>
            <div className="flex items-center gap-1 min-w-0">
              <SingleDatePicker
                label="Set date"
                date={dueDate}
                onSelectDate={(d) => {
                  setDueDate(d);
                  safeSave({ ...currentPayload, dueDate: d || null });
                }}
                open={openDueDatePopover}
                onOpenChange={setOpenDueDatePopover}
                actionBtnClass={inspectorBtnClass}
                isReadOnly={isReadOnly}
              />
              {dueDate && !isReadOnly && (
                <button
                  type="button"
                  onClick={() => {
                    setDueDate('');
                    safeSave({ ...currentPayload, dueDate: null });
                  }}
                  title="Clear due date"
                  aria-label="Clear due date"
                  className="inline-flex size-6 items-center justify-center rounded text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer shrink-0"
                >
                  <X className="size-3" />
                </button>
              )}
            </div>
          </div>

          {/* Parent */}
          <div className="grid grid-cols-[84px_1fr] items-center gap-2 min-h-8">
            <span className="text-muted-foreground text-12 select-none">Parent</span>
            <div className="flex items-center min-w-0">
              <ParentPicker
                open={openParentPopover}
                currentItemId={workItemId}
                onOpenChange={setOpenParentPopover}
                parentId={parentId}
                setParentId={(pId) => {
                  setParentId(pId);
                  safeSave({ ...currentPayload, parentId: pId ?? null }, workItemId || undefined);
                }}
                items={availableItems}
                actionBtnClass={inspectorBtnClass}
                isReadOnly={isReadOnly}
              />
            </div>
          </div>

          {/* Milestone */}
          <div className="grid grid-cols-[84px_1fr] items-center gap-2 min-h-8">
            <span className="text-muted-foreground text-12 select-none">Milestone</span>
            <div className="flex items-center min-w-0">
              <DropdownMenu>
                <DropdownMenuTrigger asChild disabled={isReadOnly}>
                  <button
                    type="button"
                    className={cn(
                      inspectorBtnClass,
                      'max-w-full justify-start gap-1.5',
                      !milestoneId && 'text-muted-foreground',
                    )}
                  >
                    <Flag className="size-3.5 shrink-0" />
                    <span className="truncate">
                      {projectMilestones.find((m) => m.id === milestoneId)?.name ?? 'None'}
                    </span>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-56 p-1">
                  <DropdownMenuItem
                    onClick={() => {
                      setMilestoneId(null);
                      safeSave({ ...currentPayload, milestoneId: null }, workItemId || undefined);
                    }}
                    className="flex items-center justify-between text-12 cursor-pointer rounded-md"
                  >
                    <span className="text-muted-foreground">None</span>
                    {!milestoneId && <Check className="size-3.5 shrink-0" />}
                  </DropdownMenuItem>
                  {projectMilestones.map((m) => (
                    <DropdownMenuItem
                      key={m.id}
                      onClick={() => {
                        setMilestoneId(m.id);
                        safeSave({ ...currentPayload, milestoneId: m.id }, workItemId || undefined);
                      }}
                      className="flex items-center justify-between gap-2 text-12 cursor-pointer rounded-md"
                    >
                      <span className="truncate">{m.name}</span>
                      {milestoneId === m.id && <Check className="size-3.5 shrink-0" />}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>

          {/* Labels */}
          <div className="grid grid-cols-[84px_1fr] items-start gap-2 min-h-8 sm:col-span-2 lg:col-span-1">
            <span className="text-muted-foreground text-12 select-none leading-8">Labels</span>
            <div className="flex items-center flex-wrap gap-1.5 min-w-0 min-h-8">
              <LabelPicker
                open={openLabelPopover}
                onOpenChange={setOpenLabelPopover}
                labels={labels}
                setLabels={(l) => {
                  const updated = typeof l === 'function' ? l(labels) : l;
                  setLabels(updated);
                  safeSave({ ...currentPayload, labels: updated });
                }}
                actionBtnClass={inspectorBtnClass}
                isReadOnly={isReadOnly}
              >
                {resolvedLabels.length > 0 ? (
                  <button
                    type="button"
                    disabled={isReadOnly}
                    aria-label="Edit labels"
                    className="group/labels inline-flex items-center flex-wrap gap-1.5 py-1 rounded-md bg-transparent cursor-pointer text-left outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    {resolvedLabels.map((lbl) => (
                      <LabelChip
                        key={lbl.id}
                        name={lbl.name}
                        color={lbl.color}
                        size="md"
                        maxWidthClass="max-w-[160px]"
                        className="group-hover/labels:brightness-95 dark:group-hover/labels:brightness-110"
                      />
                    ))}
                    {!isReadOnly && (
                      <span
                        aria-hidden="true"
                        className="inline-flex items-center justify-center size-6 rounded-sm border border-dashed border-border text-muted-foreground group-hover/labels:text-foreground group-hover/labels:bg-muted transition-colors"
                      >
                        <Plus className="size-3 shrink-0" />
                      </span>
                    )}
                  </button>
                ) : undefined}
              </LabelPicker>
            </div>
          </div>
        </div>
      </div>

      {workItemId && (
        <WorkItemExperimentsBlock workItemId={workItemId} isReadOnly={isReadOnly} />
      )}

      {/* Concise Audit Metadata Footer */}
      {workItemId && (
        <div className="pt-2.5 border-t border-border/60 text-11 text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 select-none">
          <p>
            Created by <span className="text-foreground font-medium">{authorName}</span>
          </p>
          {createdAtFormatted && <p>{createdAtFormatted}</p>}
          {updatedAtFormatted && descriptionLastEdited && (
            <p>Updated {descriptionLastEdited}</p>
          )}
        </div>
      )}
    </div>
  );
}
