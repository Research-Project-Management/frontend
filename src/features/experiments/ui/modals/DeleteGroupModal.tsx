'use client';

import React from 'react';
import { Trash2 } from 'lucide-react';
import { ConfirmDeleteDialog } from '@/shared/components/ui/confirm-delete-dialog';
import {
  useGroupDeletionImpactCoordinator,
  useGroupMutationsCoordinator,
} from '../../core/coordinator/group.coordinator';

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
  const { impact } = useGroupDeletionImpactCoordinator(
    spaceId,
    payload?.groupId ?? null,
    Boolean(open && payload?.groupId),
  );

  if (!payload) return null;

  const warningParts: string[] = [];
  if (impact && impact.manuscriptSyncCount > 0) {
    warningParts.push(
      `${impact.manuscriptSyncCount} synced manuscript item(s) (${impact.affectedPaths.slice(0, 2).join(', ')})`,
    );
  }
  if (impact && impact.capsuleCount > 0) {
    warningParts.push(`${impact.capsuleCount} reproducibility capsule(s)`);
  }

  const description =
    warningParts.length > 0
      ? `Runs inside this group will move to trash. Warning: this affects ${warningParts.join(' and ')}.`
      : 'Runs recorded inside this group will be moved out of active views into trash.';

  return (
    <ConfirmDeleteDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Delete group"
      description={description}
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
