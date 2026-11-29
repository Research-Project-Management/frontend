'use client';

import React, { useState, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { useProjectsQuery } from '@/features/projects/shell/hooks/use-project';
import { useWorkspaceContextStore } from '@/features/shell/store/workspace-context.store';
import {
  useDrafts,
  useCreateDraft,
  useUpdateDraft,
  useDuplicateDraft,
  usePublishDraft,
  useDeleteDraft,
} from '../hooks/use-drafts';
import { EmptyState } from '../components/layout/EmptyState';
import { PlaneErrorState } from '@/shared/components/ui/PlaneErrorState';
import { ListView } from '../components/views/ListView';
import { PageLayout, PageContent } from '@/shared/components/layout/PageLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import {
  WorkspaceRowListSkeleton,
  WorkspaceViewTransition,
} from '@/shared/components/layout/WorkspaceSkeleton';
import { DraftsIcon } from '@/shared/components/icons';
import { Button } from '@/shared/components/ui/button';
import type { WorkItemDraft } from '../types/draft.types';
import type { Priority } from '@/features/projects/project-id/work-items/types/work-item.types';

const EditorModal = dynamic(
  () => import('../components/modals/EditorModal').then((m) => m.EditorModal),
  { ssr: false }
);
const MoveToProjectModal = dynamic(
  () => import('../components/modals/MoveToProjectModal').then((m) => m.MoveToProjectModal),
  { ssr: false }
);
const ConfirmDeleteDialog = dynamic(
  () => import('@/shared/components/ui/confirm-delete-dialog').then((m) => m.ConfirmDeleteDialog),
  { ssr: false }
);

export default function DraftsPage() {
  const { projects = [] } = useProjectsQuery();
  const activeSpace = useWorkspaceContextStore((s) => s.activeSpace);
  const activeProjectId =
    activeSpace.type === 'project' ? activeSpace.projectId ?? undefined : undefined;

  // Modal States
  const [isEditorModalOpen, setIsEditorModalOpen] = useState(false);
  const [editingDraft, setEditingDraft] = useState<WorkItemDraft | null>(null);

  const [isMoveModalOpen, setIsMoveModalOpen] = useState(false);
  const [movingDraft, setMovingDraft] = useState<WorkItemDraft | null>(null);

  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deletingDraft, setDeletingDraft] = useState<WorkItemDraft | null>(null);

  // Queries & Mutations: Fetch all personal drafts of user (cross-space userId)
  const { data, isLoading, isError, error } = useDrafts();
  const rawDrafts = React.useMemo(() => data?.drafts ?? [], [data?.drafts]);
  const drafts = React.useMemo(() => {
    if (activeSpace.type === 'project' && activeProjectId) {
      return rawDrafts.filter((d) => !d.projectId || d.projectId === activeProjectId);
    }
    return rawDrafts;
  }, [rawDrafts, activeSpace.type, activeProjectId]);
  const total = drafts.length;

  const createDraft = useCreateDraft();
  const updateDraft = useUpdateDraft();
  const duplicateDraft = useDuplicateDraft();
  const publishDraft = usePublishDraft();
  const deleteDraft = useDeleteDraft();

  // Action Handlers
  const handleOpenCreate = useCallback(() => {
    setEditingDraft(null);
    setIsEditorModalOpen(true);
  }, []);

  const handleEdit = useCallback((draft: WorkItemDraft) => {
    setEditingDraft(draft);
    setIsEditorModalOpen(true);
  }, []);

  const handleDuplicate = useCallback(async (draft: WorkItemDraft) => {
    await duplicateDraft.mutateAsync(draft.id);
  }, [duplicateDraft]);

  const handleOpenMove = useCallback((draft: WorkItemDraft) => {
    setMovingDraft(draft);
    setIsMoveModalOpen(true);
  }, []);

  const handleOpenDelete = useCallback((draft: WorkItemDraft) => {
    setDeletingDraft(draft);
    setIsDeleteModalOpen(true);
  }, []);

  const handleSaveDraft = async (formData: {
    title: string;
    description: string;
    priority: Priority;
    columnId?: string;
    projectId?: string;
    labels?: string[];
    startDate?: string;
    dueDate?: string;
  }) => {
    if (editingDraft) {
      await updateDraft.mutateAsync({
        id: editingDraft.id,
        input: {
          title: formData.title,
          description: formData.description,
          content: formData.description,
          priority: formData.priority,
          columnId: formData.columnId,
          projectId: formData.projectId,
          labels: formData.labels,
          startDate: formData.startDate,
          dueDate: formData.dueDate,
        },
      });
    } else {
      await createDraft.mutateAsync({
        title: formData.title,
        description: formData.description,
        content: formData.description,
        priority: formData.priority,
        columnId: formData.columnId,
        projectId: formData.projectId || activeProjectId,
        labels: formData.labels,
        startDate: formData.startDate,
        dueDate: formData.dueDate,
      });
    }
  };

  const handleConfirmMove = async (draftId: string, targetProjectId: string) => {
    await publishDraft.mutateAsync({
      id: draftId,
      input: { projectId: targetProjectId },
    });
    setIsMoveModalOpen(false);
  };

  const handleConfirmDelete = async (draftId: string) => {
    await deleteDraft.mutateAsync(draftId);
    setIsDeleteModalOpen(false);
  };

  return (
    <PageLayout>
      <PageHeader
        title="Drafts"
        icon={DraftsIcon}
        actions={
          <div className="flex items-center gap-2">
            {total !== undefined && total > 0 && (
              <span className="px-1.5 py-0.5 rounded text-11 font-mono font-medium text-muted-foreground bg-muted">
                {total}
              </span>
            )}
            <Button
              onClick={handleOpenCreate}
              size="sm"
              className="h-8 px-3 text-12 font-medium relative before:absolute before:-inset-1 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring cursor-pointer"
            >
              Draft a work item
            </Button>
          </div>
        }
      />

      <PageContent maxWidth="full" noPadding>
        {isLoading ? (
          <WorkspaceRowListSkeleton variant="drafts" rows={8} />
        ) : isError ? (
          <PlaneErrorState
            title="Failed to load drafts"
            description="We encountered an issue fetching your drafts. Please check your network connection."
            error={error}
          />
        ) : drafts.length === 0 ? (
          <EmptyState onCreateDraft={handleOpenCreate} />
        ) : (
          <WorkspaceViewTransition>
            <ListView
              drafts={drafts}
              onEdit={handleEdit}
              onDuplicate={handleDuplicate}
              onMoveToProject={handleOpenMove}
              onDelete={handleOpenDelete}
            />
          </WorkspaceViewTransition>
        )}
      </PageContent>

      {/* Create / Edit Draft Modal matching Image 3 */}
      {isEditorModalOpen && (
        <EditorModal
          isOpen={isEditorModalOpen}
          onClose={() => setIsEditorModalOpen(false)}
          draft={editingDraft}
          projects={projects}
          onSave={handleSaveDraft}
          isSaving={createDraft.isPending || updateDraft.isPending}
        />
      )}

      {/* Move to Project Modal */}
      {isMoveModalOpen && (
        <MoveToProjectModal
          isOpen={isMoveModalOpen}
          onClose={() => setIsMoveModalOpen(false)}
          draft={movingDraft}
          projects={projects}
          onMove={handleConfirmMove}
          isMoving={publishDraft.isPending}
        />
      )}

      {/* Delete Confirmation Modal */}
      {isDeleteModalOpen && (
        <ConfirmDeleteDialog
          open={isDeleteModalOpen}
          onOpenChange={(open) => !open && setIsDeleteModalOpen(false)}
          title="Delete draft"
          description="Are you sure you want to delete this draft? This action cannot be undone and your draft work item will be permanently removed."
          itemName={deletingDraft ? deletingDraft.title || 'Untitled Draft' : undefined}
          onConfirm={async () => {
            if (deletingDraft) await handleConfirmDelete(deletingDraft.id);
          }}
          isLoading={deleteDraft.isPending}
          confirmLabel="Delete draft"
          loadingLabel="Deleting..."
          cancelLabel="Cancel"
        />
      )}
    </PageLayout>
  );
}
