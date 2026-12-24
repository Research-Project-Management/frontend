'use client';

import React from 'react';
import {
  BookOpen,
  Calendar,
  FileText,
  Diamond,
  FlaskConical,
  Link2,
  ListTodo,
  Network,
  Paperclip,
  Plus,
  Tag,
  Upload,
  Users,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { cn } from '@/shared/lib/utils';
import { LabelChip, LabelPicker } from '@/features/projects/project-id/work-items/components/pickers/LabelPicker';
import { AvatarStack, MemberPicker } from '@/features/projects/project-id/work-items/components/pickers/MemberPicker';
import { RangeDatePicker } from '@/features/projects/project-id/work-items/components/pickers/DatePicker';
import { MilestonePicker } from '@/features/projects/project-id/work-items/components/pickers/MilestonePicker';
import { PriorityIcon, PriorityPicker } from '@/features/projects/project-id/work-items/components/pickers/PriorityPicker';
import { ParentHierarchyIcon, ParentPicker } from '@/features/projects/project-id/work-items/components/pickers/ParentPicker';
import type {
  Item,
  ItemMutationInput,
  Priority,
  ProjectMember,
} from '@/features/projects/project-id/work-items/types/item.types';
import type { ResolvedLabelEntry, ResolvedMember } from './detail-modal.helpers';
import { Button } from "@/shared/components/ui/button";

const pillBtnClass =
  'h-7 px-2.5 text-12 font-medium rounded-md border border-border bg-background hover:bg-muted text-foreground inline-flex items-center gap-1.5 cursor-pointer transition-colors shadow-none shrink-0 outline-none focus-visible:ring-1 focus-visible:ring-ring';

export interface DetailModalActionBarProps {
  isContentReadOnly: boolean;
  isReadOnly: boolean;
  workItemId: string | null;
  currentProjectId?: string;
  availableItems: Item[];
  members: ProjectMember[];
  priority: Priority;
  setPriority: (priority: Priority) => void;
  parentId: string | null;
  setParentId: (parentId: string | null) => void;
  parentItem: Item | null;
  assigneeId: string | null;
  setAssigneeId: (id: string | null) => void;
  assigneeIds: string[];
  setAssigneeIds: (ids: string[]) => void;
  labels: string[];
  setLabels: (labels: string[]) => void;
  startDate: string;
  setStartDate: (date: string) => void;
  dueDate: string;
  setDueDate: (date: string) => void;
  milestoneId: string | null;
  setMilestoneId: (id: string | null) => void;
  assignedMembers: ResolvedMember[];
  resolvedLabels: ResolvedLabelEntry[];
  formattedDateRange: string;
  currentPayload: ItemMutationInput;
  safeSave: (payload: ItemMutationInput, explicitItemId?: string) => void;
  openPriorityPopover: boolean;
  setOpenPriorityPopover: (open: boolean) => void;
  openParentPopover: boolean;
  setOpenParentPopover: (open: boolean) => void;
  openMilestonePopover: boolean;
  setOpenMilestonePopover: (open: boolean) => void;
  openMemberPopover: boolean;
  setOpenMemberPopover: (open: boolean) => void;
  openLabelPopover: boolean;
  setOpenLabelPopover: (open: boolean) => void;
  openDatePopover: boolean;
  setOpenDatePopover: (open: boolean) => void;
  setOpenRelationModal: (open: boolean) => void;
  setAttachDialogType: (type: 'page' | 'paper' | 'link' | null) => void;
  setIsExperimentPickerOpen: (open: boolean) => void;
  onStartChecklist: () => void;
  triggerFileUploadRef: React.MutableRefObject<(() => void) | null>;
}

export function DetailModalActionBar({
  isContentReadOnly,
  isReadOnly,
  workItemId,
  currentProjectId,
  availableItems,
  members,
  priority,
  setPriority,
  parentId,
  setParentId,
  parentItem,
  assigneeId,
  setAssigneeId,
  assigneeIds,
  setAssigneeIds,
  labels,
  setLabels,
  startDate,
  setStartDate,
  dueDate,
  setDueDate,
  milestoneId,
  setMilestoneId,
  assignedMembers,
  resolvedLabels,
  formattedDateRange,
  currentPayload,
  safeSave,
  openPriorityPopover,
  setOpenPriorityPopover,
  openParentPopover,
  setOpenParentPopover,
  openMilestonePopover,
  setOpenMilestonePopover,
  openMemberPopover,
  setOpenMemberPopover,
  openLabelPopover,
  setOpenLabelPopover,
  openDatePopover,
  setOpenDatePopover,
  setOpenRelationModal,
  setAttachDialogType,
  setIsExperimentPickerOpen,
  onStartChecklist,
  triggerFileUploadRef,
}: DetailModalActionBarProps) {
  const showMetadataRow =
    assignedMembers.length > 0 ||
    Boolean(startDate || dueDate) ||
    (priority && priority !== 'none') ||
    resolvedLabels.length > 0 ||
    Boolean(milestoneId && currentProjectId) ||
    Boolean(parentId);

  return (
    <>
      {!isContentReadOnly && (
        <div className="flex items-center flex-wrap gap-1.5">
          <div className="relative inline-flex items-center">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="ghost" className={cn("h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-2.5 text-inherit hover:bg-background justify-start", pillBtnClass)}>
                  <Plus className="size-3.5 shrink-0 text-muted-foreground" />
                  <span>Add</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="start"
                className="w-44 rounded-md border border-border p-1 bg-popover shadow-overlay z-110"
              >
                <DropdownMenuItem
                  onSelect={() => requestAnimationFrame(() => setOpenPriorityPopover(true))}
                  className="rounded-md py-1.5 text-12 text-foreground cursor-pointer"
                >
                  <PriorityIcon priority={priority} className="mr-2 size-3.5 shrink-0" />
                  <span>Priority</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => setOpenRelationModal(true)}
                  className="rounded-md py-1.5 text-12 text-foreground cursor-pointer"
                >
                  <Network className="mr-2 size-3.5 shrink-0 text-muted-foreground" />
                  <span>Relation</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => requestAnimationFrame(() => setOpenParentPopover(true))}
                  className="rounded-md py-1.5 text-12 text-foreground cursor-pointer"
                >
                  <ParentHierarchyIcon className="mr-2 size-3.5 shrink-0 text-muted-foreground" />
                  <span>Parent</span>
                </DropdownMenuItem>
                {Boolean(currentProjectId) && (
                  <DropdownMenuItem
                    onSelect={() => requestAnimationFrame(() => setOpenMilestonePopover(true))}
                    className="rounded-md py-1.5 text-12 text-foreground cursor-pointer"
                  >
                    <Diamond className="mr-2 size-3.5 shrink-0 text-muted-foreground" />
                    <span>Milestone</span>
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>

            {(!priority || priority === 'none') && (
              <PriorityPicker
                open={openPriorityPopover}
                onOpenChange={setOpenPriorityPopover}
                priority={priority}
                setPriority={(p) => {
                  setPriority(p);
                  safeSave({ ...currentPayload, priority: p });
                }}
                actionBtnClass="size-0 p-0 border-0 overflow-hidden pointer-events-none"
              />
            )}

            {!parentId && (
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
                isReadOnly={isReadOnly}
              >
                <Button
                  type="button"
                  tabIndex={-1}
                  aria-hidden="true"
                  variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent size-0 p-0 border-0 overflow-hidden pointer-events-none"
                />
              </ParentPicker>
            )}

            {!milestoneId && currentProjectId && (
              <MilestonePicker
                open={openMilestonePopover}
                onOpenChange={setOpenMilestonePopover}
                milestoneId={milestoneId}
                setMilestoneId={(nextId) => {
                  setMilestoneId(nextId);
                  safeSave(
                    { ...currentPayload, milestoneId: nextId ?? null },
                    workItemId || undefined,
                  );
                }}
                projectId={currentProjectId}
                isReadOnly={isReadOnly}
              >
                <Button
                  type="button"
                  tabIndex={-1}
                  aria-hidden="true"
                  variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent size-0 p-0 border-0 overflow-hidden pointer-events-none"
                />
              </MilestonePicker>
            )}
          </div>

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
            isReadOnly={isReadOnly}
          >
            <Button type="button" variant="ghost" className={cn("h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-2.5 text-inherit hover:bg-background justify-start", pillBtnClass)}>
              <Users className="size-3.5 shrink-0 text-muted-foreground" />
              <span>Members</span>
            </Button>
          </MemberPicker>

          <LabelPicker
            projectId={currentProjectId}
            open={openLabelPopover}
            onOpenChange={setOpenLabelPopover}
            labels={labels}
            setLabels={(l) => {
              const updated = typeof l === 'function' ? l(labels) : l;
              setLabels(updated);
              safeSave({ ...currentPayload, labels: updated });
            }}
            isReadOnly={isReadOnly}
          >
            <Button type="button" variant="ghost" className={cn("h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-2.5 text-inherit hover:bg-background justify-start", pillBtnClass)}>
              <Tag className="size-3.5 shrink-0 text-muted-foreground" />
              <span>Labels</span>
            </Button>
          </LabelPicker>

          <RangeDatePicker
            open={openDatePopover}
            onOpenChange={setOpenDatePopover}
            startDate={startDate}
            dueDate={dueDate}
            onApplyDates={({ startDate: nextStart, dueDate: nextDue }) => {
              setStartDate(nextStart || '');
              setDueDate(nextDue || '');
              safeSave({
                ...currentPayload,
                startDate: nextStart || null,
                dueDate: nextDue || null,
              });
            }}
            isReadOnly={isReadOnly}
          >
            <Button type="button" variant="ghost" className={cn("h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-2.5 text-inherit hover:bg-background justify-start", pillBtnClass)}>
              <Calendar className="size-3.5 shrink-0 text-muted-foreground" />
              <span>Dates</span>
            </Button>
          </RangeDatePicker>

          <Button type="button" onClick={onStartChecklist} variant="ghost" className={cn("h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-2.5 text-inherit hover:bg-background justify-start", pillBtnClass)}>
            <ListTodo className="size-3.5 shrink-0 text-muted-foreground" />
            <span>Checklist</span>
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="ghost" className={cn("h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-2.5 text-inherit hover:bg-background justify-start", pillBtnClass)}>
                <Paperclip className="size-3.5 shrink-0 text-muted-foreground" />
                <span>Attach</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="start"
              className="w-48 rounded-md border border-border p-1 bg-popover shadow-overlay z-110"
            >
              <DropdownMenuItem
                onSelect={() => triggerFileUploadRef.current?.()}
                className="rounded-md py-1.5 text-12 text-foreground cursor-pointer"
              >
                <Upload className="mr-2 size-3.5 shrink-0 text-muted-foreground" />
                <span>Upload from device</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => setAttachDialogType('link')}
                className="rounded-md py-1.5 text-12 text-foreground cursor-pointer"
              >
                <Link2 className="mr-2 size-3.5 shrink-0 text-muted-foreground" />
                <span>Paste link</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => setAttachDialogType('page')}
                className="rounded-md py-1.5 text-12 text-foreground cursor-pointer"
              >
                <FileText className="mr-2 size-3.5 shrink-0 text-muted-foreground" />
                <span>From Pages</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => setAttachDialogType('paper')}
                className="rounded-md py-1.5 text-12 text-foreground cursor-pointer"
              >
                <BookOpen className="mr-2 size-3.5 shrink-0 text-muted-foreground" />
                <span>From Library</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {Boolean(currentProjectId && workItemId) && (
            <Button
              type="button"
              onClick={() => setIsExperimentPickerOpen(true)}
              variant="ghost" className={cn("h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-2.5 text-inherit hover:bg-background justify-start", pillBtnClass)}
            >
              <FlaskConical className="size-3.5 shrink-0 text-muted-foreground" />
              <span>Labs</span>
            </Button>
          )}
        </div>
      )}

      {showMetadataRow && (
        <div className="flex flex-wrap items-start gap-x-5 gap-y-3 pt-1">
          {assignedMembers.length > 0 && (
            <div className="space-y-1">
              <div className="text-11 font-medium text-muted-foreground">Members</div>
              <div className="flex items-center gap-1.5 min-h-7">
                <AvatarStack users={assignedMembers} max={5} size="md" />
                {!isContentReadOnly && (
                  <Button
                    type="button"
                    aria-label="Edit members"
                    onClick={() => setOpenMemberPopover(true)}
                    variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent size-6 rounded-full border border-border bg-muted/60 hover:bg-muted text-muted-foreground hover:text-foreground inline-flex items-center justify-center cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    <Plus className="size-3.5 shrink-0" />
                  </Button>
                )}
              </div>
            </div>
          )}

          {(startDate || dueDate) && (
            <div className="space-y-1">
              <div className="text-11 font-medium text-muted-foreground">Dates</div>
              <Button
                type="button"
                disabled={isContentReadOnly}
                onClick={() => !isContentReadOnly && setOpenDatePopover(true)}
                variant="ghost" className={cn("h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-2.5 text-inherit hover:bg-background justify-start", pillBtnClass, isContentReadOnly && 'cursor-default hover:bg-background')}
              >
                <Calendar className="size-3.5 shrink-0 text-muted-foreground" />
                <span className="tabular-nums">{formattedDateRange}</span>
              </Button>
            </div>
          )}

          {priority && priority !== 'none' && (
            <div className="space-y-1">
              <div className="text-11 font-medium text-muted-foreground">Priority</div>
              <PriorityPicker
                open={openPriorityPopover}
                onOpenChange={setOpenPriorityPopover}
                priority={priority}
                isReadOnly={isContentReadOnly}
                setPriority={(p) => {
                  setPriority(p);
                  safeSave({ ...currentPayload, priority: p });
                }}
                actionBtnClass={cn(
                  pillBtnClass,
                  isContentReadOnly && 'cursor-default hover:bg-background',
                )}
              />
            </div>
          )}

          {resolvedLabels.length > 0 && (
            <div className="space-y-1">
              <div className="text-11 font-medium text-muted-foreground">Labels</div>
              <div className="flex items-center flex-wrap gap-1 min-h-7">
                {resolvedLabels.map((lbl) => (
                  <Button
                    key={lbl.id}
                    type="button"
                    disabled={isContentReadOnly}
                    onClick={() => setOpenLabelPopover(true)}
                    aria-label={`Edit label ${lbl.name}`}
                    variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent justify-start items-stretch inline-flex rounded-sm cursor-pointer disabled:cursor-default outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    <LabelChip name={lbl.name} color={lbl.color} size="md" />
                  </Button>
                ))}
                {!isContentReadOnly && (
                  <Button
                    type="button"
                    aria-label="Edit labels"
                    onClick={() => setOpenLabelPopover(true)}
                    variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent size-6 rounded-sm border border-border bg-muted/60 hover:bg-muted text-muted-foreground hover:text-foreground inline-flex items-center justify-center cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    <Plus className="size-3.5 shrink-0" />
                  </Button>
                )}
              </div>
            </div>
          )}

          {milestoneId && currentProjectId && (
            <div className="space-y-1">
              <div className="text-11 font-medium text-muted-foreground">Milestone</div>
              <MilestonePicker
                open={openMilestonePopover}
                onOpenChange={setOpenMilestonePopover}
                milestoneId={milestoneId}
                setMilestoneId={(nextId) => {
                  setMilestoneId(nextId);
                  safeSave(
                    { ...currentPayload, milestoneId: nextId ?? null },
                    workItemId || undefined,
                  );
                }}
                projectId={currentProjectId}
                isReadOnly={isContentReadOnly}
                actionBtnClass={cn(
                  pillBtnClass,
                  isContentReadOnly && 'cursor-default hover:bg-background',
                )}
              />
            </div>
          )}

          {parentId && (
            <div className="space-y-1">
              <div className="text-11 font-medium text-muted-foreground">Parent</div>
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
                isReadOnly={isContentReadOnly}
              >
                <Button
                  type="button"
                  disabled={isContentReadOnly}
                  variant="ghost" className={cn(
                    "h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-2.5 text-inherit hover:bg-background justify-start", pillBtnClass,
                    isContentReadOnly && 'cursor-default hover:bg-background',
                  )}
                >
                  <ParentHierarchyIcon className="size-3.5 shrink-0 text-muted-foreground" />
                  <span className="truncate max-w-[160px]">
                    {parentItem ? parentItem.identifier || parentItem.title : 'Parent item'}
                  </span>
                </Button>
              </ParentPicker>
            </div>
          )}
        </div>
      )}
    </>
  );
}
