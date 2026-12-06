'use client';

import React from 'react';
import { Trash2 } from 'lucide-react';
import { ConfirmDeleteDialog } from '@/shared/components/ui/confirm-delete-dialog';
import { useGroupMutationsCoordinator } from '../../core/coordinator/group.coordinator';

interface DeleteGroupModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  spaceId: string | null;
  payload: { groupId: string; code: string; name: string } | null;
}

export function DeleteGroupModal({
  open,
  onOpenChange,
  spaceId,
  payload,
}: DeleteGroupModalProps) {
  const { deleteGroup, isDeleting } = useGroupMutationsCoordinator(spaceId);

  if (!payload) return null;

  return (
    <ConfirmDeleteDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Delete group"
      description="Runs recorded inside this group will be moved out of active views."
      itemName={payload.name}
      confirmLabel="Delete group"
      loadingLabel="Processing..."
      isLoading={isDeleting}
      icon={<Trash2 className="size-4 shrink-0" strokeWidth={1.5} />}
      onConfirm={async () => {
        await deleteGroup(payload.groupId);
        onOpenChange(false);
      }}
    />
  );
}
