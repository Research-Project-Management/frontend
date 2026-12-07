'use client';

import React from 'react';
import { Trash2 } from 'lucide-react';
import { ConfirmDeleteDialog } from '@/shared/components/ui/confirm-delete-dialog';
import {
  useRunDeletionImpactCoordinator,
  useRunMutationsCoordinator,
} from '../../core/coordinator/run.coordinator';

interface DeleteRunModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  spaceId: string | null;
  payload: { runIds: string[]; label: string; permanent?: boolean } | null;
}

export function DeleteRunModal({
  open,
  onOpenChange,
  spaceId,
  payload,
}: DeleteRunModalProps) {
  const { deleteRuns, isDeleting, hardDeleteRuns, isHardDeleting } =
    useRunMutationsCoordinator(spaceId);
  const { impact } = useRunDeletionImpactCoordinator(
    spaceId,
    payload?.runIds ?? [],
    Boolean(open && payload?.runIds.length),
  );

  if (!payload) return null;

  const isPermanent = Boolean(payload.permanent);
  const isPlural = payload.runIds.length > 1;
  const targetNoun = isPlural ? 'selected runs' : 'selected run';

  const warningParts: string[] = [];
  if (impact && impact.manuscriptSyncCount > 0) {
    const syncNoun =
      impact.manuscriptSyncCount === 1 ? 'manuscript item' : 'manuscript items';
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
  const impactNote =
    warningParts.length > 0
      ? ` Warning: referenced by ${warningParts.join(' and ')}.`
      : '';

  return (
    <ConfirmDeleteDialog
      open={open}
      onOpenChange={onOpenChange}
      title={isPermanent ? 'Delete permanently' : 'Move to trash'}
      description={
        isPermanent
          ? `This permanently erases the ${targetNoun} along with step metrics and console logs.${impactNote}`
          : `Move the ${targetNoun} to trash? Trashed runs can be restored at any time.${impactNote}`
      }
      itemName={payload.label}
      confirmLabel={isPermanent ? 'Delete permanently' : 'Move to trash'}
      loadingLabel={isPermanent ? 'Deleting...' : 'Moving...'}
      isLoading={isPermanent ? isHardDeleting : isDeleting}
      icon={<Trash2 className="size-4 shrink-0" strokeWidth={1.5} />}
      onConfirm={async () => {
        if (isPermanent) {
          await hardDeleteRuns(payload.runIds);
        } else {
          await deleteRuns(payload.runIds);
        }
        onOpenChange(false);
      }}
    />
  );
}
