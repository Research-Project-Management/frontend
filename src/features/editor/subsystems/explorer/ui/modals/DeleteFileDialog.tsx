'use client';

import React from 'react';
import { ConfirmDeleteDialog } from '@/shared/components/ui/confirm-delete-dialog';
import { displayName } from '@/features/editor/domain/document/document-naming';

export interface DeleteFileDialogProps {
  fileToDelete: { id: string; title: string; isFolder?: boolean } | null;
  isPending: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export function DeleteFileDialog({
  fileToDelete,
  isPending,
  onClose,
  onConfirm,
}: DeleteFileDialogProps) {
  if (!fileToDelete) return null;

  const isFolder = Boolean(fileToDelete.isFolder);
  const label = isFolder ? fileToDelete.title : displayName(fileToDelete.title);

  return (
    <ConfirmDeleteDialog
      open={!!fileToDelete}
      onOpenChange={(open) => !open && onClose()}
      title={isFolder ? 'Delete folder' : 'Delete file'}
      description={
        <>
          Are you sure you want to delete{' '}
          <span className="font-medium text-foreground font-mono">{label}</span>?{' '}
          {isFolder
            ? 'This folder and all files inside it will be permanently deleted. This action cannot be undone.'
            : 'This action cannot be undone.'}
        </>
      }
      onConfirm={onConfirm}
      isLoading={isPending}
    />
  );
}
