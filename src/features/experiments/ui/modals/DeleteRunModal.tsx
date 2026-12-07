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
  const warningParts: string[] = [];
  if (impact && impact.manuscriptSyncCount > 0) {
    warningParts.push(
      `${impact.manuscriptSyncCount} manuscript artifact(s) (${impact.affectedPaths.slice(0, 2).join(', ')})`,
    );
  }
  if (impact && impact.capsuleCount > 0) {
    warningParts.push(`${impact.capsuleCount} reproducibility capsule(s)`);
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
          ? `This will permanently erase the selected run and all associated step metrics and logs.${impactNote}`
          : `Move the selected run to trash? Trashed runs can be restored at any time.${impactNote}`
      }
      itemName={payload.label}
      confirmLabel={isPermanent ? 'Delete permanently' : 'Move to trash'}
      loadingLabel="Processing..."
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
