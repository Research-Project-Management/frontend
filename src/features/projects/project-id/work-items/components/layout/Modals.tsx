'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { ConfirmDeleteDialog } from '@/shared/components/ui/confirm-delete-dialog';
import type {
  ModalState,
  ModalsProps,
  DeleteModalProps,
} from '@/features/projects/project-id/work-items/types/item.types';

const CreateModal = dynamic(
  () =>
    import('@/features/projects/project-id/work-items/components/modals/CreateModal').then(
      (m) => m.CreateModal
    ),
  { ssr: false }
);
const DetailModal = dynamic(
  () =>
    import('@/features/projects/project-id/work-items/components/modals/DetailModal').then(
      (m) => m.DetailModal
    ),
  { ssr: false }
);
const AnalyticsDrawer = dynamic(
  () =>
    import(
      '@/features/projects/project-id/work-items/components/AnalyticsDrawer'
    ).then((m) => m.AnalyticsDrawer),
  { ssr: false }
);

export type { ModalState, ModalsProps, DeleteModalProps };

export function DeleteModal({
  open,
  onOpenChange,
  item,
  onConfirm,
  isDeleting = false,
}: DeleteModalProps) {
  return (
    <ConfirmDeleteDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Delete work item"
      description="This work item will be permanently removed. This action cannot be undone."
      itemName={item?.title || item?.identifier}
      confirmLabel="Delete work item"
      loadingLabel="Deleting..."
      onConfirm={onConfirm}
      isLoading={isDeleting}
      variant="destructive"
    />
  );
}

export function Modals({
  modal,
  onCloseModal,
  onSelectItem,
  columns,
  members,
  project,
  allItems,
  isSaving,
  isDeleting,
  isReadOnly,
  onCreateItem,
  onSaveItem,
  onDeleteItem,
  onConfirmDelete,
  onDuplicateItem,
  isAnalyticsOpen,
  onCloseAnalytics,
  analyticsItems,
  analyticsAssignees,
  projectId,
}: ModalsProps) {
  const handleModalOpenChange = (open: boolean) => {
    if (!open) onCloseModal();
  };

  return (
    <>
      {isAnalyticsOpen && (
        <AnalyticsDrawer
          isOpen={isAnalyticsOpen}
          onClose={onCloseAnalytics}
          project={project || undefined}
          projectId={projectId}
          items={analyticsItems}
          columns={columns}
          assignees={analyticsAssignees}
        />
      )}

      {modal.type === 'create' && (
        <CreateModal
          open={true}
          onOpenChange={handleModalOpenChange}
          columns={columns}
          members={members}
          initialData={modal.initialData}
          project={project || undefined}
          availableItems={allItems}
          onSubmit={onCreateItem}
          isSubmitting={isSaving}
        />
      )}

      {modal.type === 'detail' && (
        <DetailModal
          open={true}
          onOpenChange={handleModalOpenChange}
          item={modal.item}
          columns={columns}
          project={project}
          members={members}
          availableItems={allItems}
          onSave={onSaveItem}
          onSelectItem={onSelectItem}
          onDelete={onDeleteItem}
          onDuplicate={modal.item.id ? onDuplicateItem : undefined}
          isReadOnly={isReadOnly}
        />
      )}

      {modal.type === 'delete' && (
        <DeleteModal
          open={true}
          onOpenChange={handleModalOpenChange}
          item={modal.item}
          onConfirm={onConfirmDelete}
          isDeleting={isDeleting}
        />
      )}
    </>
  );
}
