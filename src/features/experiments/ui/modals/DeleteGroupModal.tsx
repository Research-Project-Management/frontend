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
    const syncNoun =
      impact.manuscriptSyncCount === 1
        ? 'synced manuscript item'
        : 'synced manuscript items';
    warningParts.push(
      `${impact.manuscriptSyncCount} ${syncNoun} (${impact.affectedPaths.slice(0, 2).join(', ')})`,
    );
  }
  if (impact && impact.capsuleCount > 0) {
    const capsuleNoun =
      impact.capsuleCount === 1
        ? 'reproducibility capsule'
        : 'reproducibility capsules';
    warningParts.push(`${impact.capsuleCount} ${capsuleNoun}`);
  }

  const description =
    warningParts.length > 0
      ? `Runs inside this group will move to trash. Warning: this affects ${warningParts.join(' and ')}.`
      : 'Runs recorded inside this group will move to trash and can be restored later.';

  return (
    <ConfirmDeleteDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Delete group"
      description={description}
      itemName={payload.name}
      confirmLabel="Delete group"
      loadingLabel="Deleting..."
      isLoading={isDeleting}
      icon={<Trash2 className="size-4 shrink-0" strokeWidth={1.5} />}
      onConfirm={async () => {
        await deleteGroup(payload.groupId);
        onOpenChange(false);
      }}
    />
  );
}
