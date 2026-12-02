'use client';

import React, { useState } from 'react';
import { Button } from '@/shared/components/ui/button';
import { ConfirmDeleteDialog } from '@/shared/components/ui/confirm-delete-dialog';

interface GeneralDangerProps {
  projectName: string;
  onDeleteProject: () => void;
  isDeleting?: boolean;
}

export function GeneralDanger({
  projectName,
  onDeleteProject,
  isDeleting,
}: GeneralDangerProps) {
  const [deleteOpen, setDeleteOpen] = useState(false);

  return (
    <div className="pt-2">
      <div className="rounded-lg border border-border bg-background overflow-hidden shadow-none">
        {/* Delete */}
        <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 max-w-xl">
            <h4 className="text-13 font-semibold text-foreground">Delete</h4>
            <p className="text-12 text-muted-foreground leading-relaxed">
              Permanently remove this project and all of its work items, pages, and files. This action cannot be undone.
            </p>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setDeleteOpen(true)}
            disabled={isDeleting}
            className="relative h-8 px-3.5 rounded-md border-destructive text-destructive hover:bg-destructive/10 text-12 font-medium shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1 md:before:hidden"
          >
            Delete
          </Button>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {deleteOpen && (
        <ConfirmDeleteDialog
          open={deleteOpen}
          onOpenChange={(open) => !open && setDeleteOpen(false)}
          onConfirm={() => {
            onDeleteProject();
            setDeleteOpen(false);
          }}
          title="Delete project"
          description={`Permanently delete "${projectName}"? All work items, pages, and files in this project will be removed and cannot be recovered.`}
          confirmLabel="Delete"
          cancelLabel="Cancel"
          isLoading={isDeleting}
        />
      )}
    </div>
  );
}
