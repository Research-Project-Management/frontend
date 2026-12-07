'use client';

import React, { useState } from 'react';
import { Folder, Trash2 } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { ConfirmDeleteDialog } from '@/shared/components/ui/confirm-delete-dialog';
import { useGroupMutationsCoordinator } from '../../core/coordinator/group.coordinator';
import { formatShortDate } from '../../core/view-models/run.vm';
import type { ExperimentItem } from '../../types/group.types';

interface TrashedGroupsBannerProps {
  spaceId: string | null;
  deletedGroups: ExperimentItem[];
  canEdit: boolean;
}

export function TrashedGroupsBanner({
  spaceId,
  deletedGroups,
  canEdit,
}: TrashedGroupsBannerProps) {
  const { restoreGroup, isRestoring, hardDeleteGroup, isHardDeleting } =
    useGroupMutationsCoordinator(spaceId);
  const [pendingDelete, setPendingDelete] = useState<{ id: string; name: string } | null>(
    null,
  );

  if (deletedGroups.length === 0) return null;

  return (
    <div className="border-b border-border bg-muted/20 px-4 py-3 space-y-2 select-none">
      <div className="flex items-center justify-between gap-2">
        <span className="text-11 font-medium text-muted-foreground">
          Deleted Groups
        </span>
      </div>

      <div className="space-y-1">
        {deletedGroups.map((group) => (
          <div
            key={group.id}
            className="flex items-center justify-between gap-3 rounded-md border border-border bg-background px-3 h-8 text-12"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Folder className="size-3.5 text-muted-foreground shrink-0" strokeWidth={1.5} />
              <span className="font-mono text-11 text-muted-foreground shrink-0">
                {group.code}
              </span>
              <span className="font-medium text-foreground truncate">{group.name}</span>
              {group.deletedAt && (
                <span className="hidden sm:inline tabular-nums text-11 text-muted-foreground shrink-0">
                  · deleted {formatShortDate(group.deletedAt)}
                </span>
              )}
            </div>

            {canEdit && (
              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isRestoring || isHardDeleting}
                  onClick={() => void restoreGroup(group.id)}
                  className="h-6 px-2 text-11 font-medium rounded-md text-foreground hover:bg-muted cursor-pointer shadow-none"
                >
                  Restore
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isRestoring || isHardDeleting}
                  onClick={() => setPendingDelete({ id: group.id, name: group.name })}
                  className="h-6 px-2 text-11 font-medium rounded-md text-destructive hover:bg-destructive/10 hover:text-destructive cursor-pointer shadow-none"
                >
                  Delete permanently
                </Button>
              </div>
            )}
          </div>
        ))}
      </div>

      <ConfirmDeleteDialog
        open={Boolean(pendingDelete)}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
        title="Delete group permanently"
        description="This permanently erases the experiment group and cannot be undone."
        itemName={pendingDelete?.name}
        confirmLabel="Delete permanently"
        loadingLabel="Deleting..."
        isLoading={isHardDeleting}
        icon={<Trash2 className="size-4 shrink-0" strokeWidth={1.5} />}
        onConfirm={async () => {
          if (!pendingDelete) return;
          await hardDeleteGroup(pendingDelete.id);
          setPendingDelete(null);
        }}
      />
    </div>
  );
}
