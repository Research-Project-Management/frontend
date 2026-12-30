'use client';

import React from 'react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/components/ui/dialog';
import { Textarea } from '@/shared/components/ui/textarea';
import type { DetailModalProps } from '@/features/projects/project-id/work-items/types/item.types';
import { Activities } from './Activities';
import { Attachments } from './Attachments';
import { DetailModalActionBar } from './DetailModalActionBar';
import { DetailModalChecklist } from './DetailModalChecklist';
import { DetailModalHeader } from './DetailModalHeader';
import { LinkedExperimentsSection } from './LinkedExperimentsSection';
import { Relations } from './Relations';
import { autoResizeTextarea } from './detail-modal.helpers';
import { useDetailModal } from './use-detail-modal';

export type { DetailModalProps };

export function DetailModal(props: DetailModalProps) {
  const {
    open,
    onOpenChange,
    columns,
    members = [],
    onDelete,
    onDuplicate,
    onSelectItem,
    isReadOnly = false,
  } = props;

  const modal = useDetailModal(props);

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) modal.handleClose();
        else onOpenChange(true);
      }}
    >
      <DialogContent
        showCloseButton={false}
        onOpenAutoFocus={(e) => e.preventDefault()}
        className="w-[calc(100vw-1.5rem)] sm:w-[92vw] max-w-[calc(100vw-1.5rem)] sm:max-w-[1080px] h-auto max-h-[88dvh] sm:max-h-[85dvh] p-0 gap-0 rounded-lg border border-border overflow-hidden bg-background flex flex-col shadow-raised-200"
      >
        <DialogTitle className="sr-only">{modal.title || 'Work item details'}</DialogTitle>
        <DialogDescription className="sr-only">
          Edit work item title, description, properties, sub-items, relations, attachments, and activity
        </DialogDescription>

        <DetailModalHeader
          columns={columns}
          columnId={modal.columnId}
          onColumnChange={modal.handleColumnChange}
          isArchived={modal.isArchived}
          isAutosaving={false}
          copiedLink={modal.copiedLink}
          onCopyLink={modal.handleCopyLink}
          isReadOnly={isReadOnly}
          onDuplicate={onDuplicate}
          canArchive={Boolean(!isReadOnly && modal.workItemId)}
          onArchiveItem={modal.handleArchiveItem}
          onRestoreItem={modal.handleRestoreItem}
          onDelete={onDelete}
          onClose={modal.handleClose}
        />

        <div className="flex-1 min-h-0 flex flex-col lg:flex-row divide-y lg:divide-y-0 lg:divide-x divide-border overflow-y-auto lg:overflow-hidden">
          <div className="shrink-0 lg:shrink lg:flex-1 min-w-0 lg:overflow-y-auto px-4 sm:px-6 pt-3 sm:pt-4 pb-4 sm:pb-5 space-y-4 bg-background">
            <Textarea
              ref={modal.titleTextareaRef}
              rows={1}
              value={modal.title}
              maxLength={255}
              onChange={(e) => {
                modal.setTitle(e.target.value);
                autoResizeTextarea(e.currentTarget);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  modal.descriptionTextareaRef.current?.focus();
                }
              }}
              placeholder="Work item title"
              aria-label="Work item title"
              disabled={modal.isContentReadOnly}
              className="w-full min-h-0 resize-none overflow-hidden rounded-md !border-transparent hover:!border-transparent focus:!border-transparent focus-visible:!border-transparent bg-transparent px-2.5 py-1.5 -mx-2.5 text-16 sm:text-18 font-semibold leading-snug text-foreground placeholder:text-muted-foreground shadow-none !outline-none focus:!outline-none focus-visible:!outline-none !ring-0 focus:!ring-0 focus-visible:!ring-0 tracking-tight transition-colors disabled:opacity-100 disabled:cursor-default disabled:hover:!border-transparent"
            />

            <DetailModalActionBar
              isContentReadOnly={modal.isContentReadOnly}
              isReadOnly={isReadOnly}
              workItemId={modal.workItemId}
              currentProjectId={modal.currentProjectId}
              availableItems={modal.availableItems}
              members={members}
              priority={modal.priority}
              setPriority={modal.setPriority}
              parentId={modal.parentId}
              setParentId={modal.setParentId}
              parentItem={modal.parentItem}
              assigneeId={modal.assigneeId}
              setAssigneeId={modal.setAssigneeId}
              assigneeIds={modal.assigneeIds}
              setAssigneeIds={modal.setAssigneeIds}
              labels={modal.labels}
              setLabels={modal.setLabels}
              startDate={modal.startDate}
              setStartDate={modal.setStartDate}
              dueDate={modal.dueDate}
              setDueDate={modal.setDueDate}
              milestoneId={modal.milestoneId}
              setMilestoneId={modal.setMilestoneId}
              assignedMembers={modal.assignedMembers}
              resolvedLabels={modal.resolvedLabels}
              formattedDateRange={modal.formattedDateRange}
              currentPayload={modal.currentPayload}
              safeSave={modal.safeSave}
              openPriorityPopover={modal.openPriorityPopover}
              setOpenPriorityPopover={modal.setOpenPriorityPopover}
              openParentPopover={modal.openParentPopover}
              setOpenParentPopover={modal.setOpenParentPopover}
              openMilestonePopover={modal.openMilestonePopover}
              setOpenMilestonePopover={modal.setOpenMilestonePopover}
              openMemberPopover={modal.openMemberPopover}
              setOpenMemberPopover={modal.setOpenMemberPopover}
              openLabelPopover={modal.openLabelPopover}
              setOpenLabelPopover={modal.setOpenLabelPopover}
              openDatePopover={modal.openDatePopover}
              setOpenDatePopover={modal.setOpenDatePopover}
              setOpenRelationModal={modal.setOpenRelationModal}
              setAttachDialogType={modal.setAttachDialogType}
              setIsExperimentPickerOpen={modal.setIsExperimentPickerOpen}
              onStartChecklist={() => {
                modal.setIsAddingSubItem(true);
                requestAnimationFrame(() => modal.subItemInputRef.current?.focus());
              }}
              triggerFileUploadRef={modal.triggerFileUploadRef}
            />

            <div className="space-y-2">
              <div className="text-13 font-medium text-foreground">Description</div>
              <Textarea
                ref={modal.descriptionTextareaRef}
                value={modal.description}
                aria-label="Work item description"
                onChange={(e) => modal.setDescription(e.target.value)}
                placeholder={
                  modal.isContentReadOnly
                    ? 'No description provided.'
                    : 'Add a more detailed description...'
                }
                disabled={modal.isContentReadOnly}
                rows={4}
                className="w-full resize-none rounded-md border border-border bg-background hover:border-foreground/25 focus:border-ring focus:bg-background p-3 text-13 text-foreground placeholder:text-muted-foreground shadow-none focus-visible:ring-1 focus-visible:ring-ring leading-relaxed min-h-[96px] transition-colors disabled:opacity-100 disabled:cursor-default disabled:hover:border-border"
              />
            </div>

            <DetailModalChecklist
              subItems={modal.subItems}
              setSubItems={modal.setSubItems}
              isAddingSubItem={modal.isAddingSubItem}
              setIsAddingSubItem={modal.setIsAddingSubItem}
              newSubItemTitle={modal.newSubItemTitle}
              setNewSubItemTitle={modal.setNewSubItemTitle}
              subItemInputRef={modal.subItemInputRef}
              isContentReadOnly={modal.isContentReadOnly}
              availableItems={modal.availableItems}
              currentProjectId={modal.currentProjectId}
              defaultUnstartedColumnId={modal.defaultUnstartedColumnId}
              defaultCompletedColumnId={modal.defaultCompletedColumnId}
              canSelectItem={Boolean(onSelectItem)}
              onSelectTargetItem={modal.handleNavigateToItem}
              onAddSubItem={modal.handleAddSubItem}
              onUpdateSubItem={(payload) => modal.updateSubItemMutation.mutate(payload)}
              onDeleteSubItem={(payload) => modal.deleteSubItemMutation.mutate(payload)}
            />

            <Relations
              relations={modal.relations}
              currentItemId={modal.workItemId || undefined}
              availableItems={modal.availableItems}
              columns={columns}
              openModal={modal.openRelationModal}
              onOpenModalChange={modal.setOpenRelationModal}
              hideWhenEmpty={true}
              onSelectItem={modal.handleNavigateToItem}
              onAddRelation={(newRel) => {
                const prevRelations = modal.relations;
                const updated = [...modal.relations, newRel];
                modal.setRelations(updated);
                const target = newRel.targetId || newRel.targetWorkItemId;
                if (modal.workItemId && target) {
                  modal.addRelationMutation.mutate(
                    {
                      id: modal.workItemId,
                      itemId: modal.workItemId,
                      workItemId: modal.workItemId,
                      type: newRel.type,
                      targetId: target,
                      targetWorkItemId: target,
                    },
                    { onError: () => modal.setRelations(prevRelations) },
                  );
                } else {
                  modal.safeSave({ ...modal.currentPayload, relations: updated });
                }
              }}
              onRemoveRelation={(relId, targetItemId) => {
                const prevRelations = modal.relations;
                const updated = modal.relations.filter((r) => r.id !== relId);
                modal.setRelations(updated);
                if (modal.workItemId) {
                  modal.removeRelationMutation.mutate(
                    {
                      id: modal.workItemId,
                      itemId: modal.workItemId,
                      workItemId: modal.workItemId,
                      relationId: relId,
                      targetId: targetItemId,
                      targetWorkItemId: targetItemId,
                    },
                    { onError: () => modal.setRelations(prevRelations) },
                  );
                } else {
                  modal.safeSave({ ...modal.currentPayload, relations: updated });
                }
              }}
              isReadOnly={modal.isContentReadOnly}
            />

            <Attachments
              attachments={modal.attachments}
              itemId={modal.workItemId || undefined}
              projectId={modal.currentProjectId}
              hideWhenEmpty={true}
              openDialogType={modal.attachDialogType}
              onOpenDialogTypeChange={modal.setAttachDialogType}
              triggerFileUploadRef={modal.triggerFileUploadRef}
              onRenameAttachment={modal.attachmentHandlers.handleRenameAttachment}
              onRemoveAttachment={modal.attachmentHandlers.handleRemoveAttachment}
              onAttachPage={modal.attachmentHandlers.handleAttachPage}
              onDetachPage={modal.attachmentHandlers.handleDetachPage}
              onAttachPaper={modal.attachmentHandlers.handleAttachPaper}
              onDetachPaper={modal.attachmentHandlers.handleDetachPaper}
              onAttachFile={modal.attachmentHandlers.handleAttachFile}
              onAttachFiles={modal.attachmentHandlers.handleAttachFiles}
              onDetachFile={modal.attachmentHandlers.handleDetachFile}
              onAttachLink={modal.attachmentHandlers.handleAttachLink}
              onDetachLink={modal.attachmentHandlers.handleDetachLink}
              isReadOnly={modal.isContentReadOnly}
            />

            <LinkedExperimentsSection
              projectId={modal.currentProjectId}
              itemId={modal.workItemId}
              isReadOnly={modal.isContentReadOnly}
              onNavigate={modal.handleClose}
              pickerOpen={modal.isExperimentPickerOpen}
              onPickerOpenChange={modal.setIsExperimentPickerOpen}
            />
          </div>

          <aside className="w-full lg:w-[380px] xl:w-[412px] shrink-0 bg-muted/15 lg:overflow-y-auto p-4 sm:p-5">
            <Activities
              commentText={modal.commentText}
              setCommentText={modal.setCommentText}
              commentTextareaRef={modal.commentTextareaRef}
              onSaveComment={modal.handleSaveComment}
              onUpdateComment={modal.handleUpdateComment}
              onDeleteComment={modal.handleDeleteComment}
              onReactComment={modal.handleReactComment}
              attachmentLinks={(modal.attachments.files || []).map((item) => ({
                name: item.name,
                url: item.url,
              }))}
              commentCaretPosition={modal.commentCaretPosition}
              onCommentCaretChange={modal.setCommentCaretPosition}
              canComment={modal.canComment}
              isSavingComment={modal.createCommentMutation.isPending}
              isUpdatingComment={modal.updateCommentMutation.isPending}
              activityLoading={modal.activityLoading}
              activityError={Boolean(modal.activityError)}
              activities={modal.visibleActivities}
              isReadOnly={modal.isContentReadOnly}
            />
          </aside>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default DetailModal;
