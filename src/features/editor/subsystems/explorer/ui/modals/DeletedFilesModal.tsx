'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileCode2, Image as ImageIcon, Loader2, RotateCcw, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import { Button } from '@/shared/components/ui/button';
import { pagesService } from '@/features/editor/core/sdk';
import { invalidateFileTreeQueries } from '@/features/editor/core/queries/document.queries';
import { editorCommandBus } from '@/features/editor/core';

export interface DeletedFilesModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  parentPageId: string | null;
}

export function DeletedFilesModal({
  open,
  onOpenChange,
  parentPageId,
}: DeletedFilesModalProps) {
  const queryClient = useQueryClient();
  const [restoringId, setRestoringId] = useState<string | null>(null);

  const queryKey = ['pages', 'detail', parentPageId ?? '', 'deleted-files'] as const;

  const { data: deletedFiles = [], isLoading } = useQuery({
    queryKey,
    queryFn: () => pagesService.docs.getDeletedFiles(parentPageId ?? ''),
    enabled: open && Boolean(parentPageId),
  });

  const restoreMutation = useMutation({
    mutationFn: async (item: { id: string; label: string }) => {
      setRestoringId(item.id);
      await pagesService.docs.restore(item.id);
      return item;
    },
    onSuccess: (item) => {
      void queryClient.invalidateQueries({ queryKey });
      invalidateFileTreeQueries(queryClient, {
        parentPageId: parentPageId || undefined,
        includeDeleted: false,
      });
      editorCommandBus.dispatch({ type: 'filetree:updated' });
      toast.success(`Restored ${item.label}`, { id: 'restore-deleted-file' });
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Could not restore file', {
        id: 'restore-deleted-file',
      });
    },
    onSettled: () => {
      setRestoringId(null);
    },
  });

  const handleClose = () => onOpenChange(false);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="w-[95vw] sm:max-w-[480px] flex flex-col p-6 gap-4 overflow-hidden bg-background border border-border shadow-raised-200 rounded-lg text-foreground select-none"
      >
        <div className="flex items-center justify-between shrink-0">
          <div>
            <DialogTitle className="text-14 font-semibold text-foreground tracking-tight">
              Deleted files
            </DialogTitle>
            <DialogDescription className="text-12 text-muted-foreground mt-0.5">
              Restore removed documents or binary assets back to the file tree.
            </DialogDescription>
          </div>
          <Button variant="ghost"
            type="button"
            onClick={handleClose}
            className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0 text-inherit whitespace-normal size-7 flex items-center justify-center rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-border"
            aria-label="Close dialog"
          >
            <X className="size-4" strokeWidth={1.5} />
          </Button>
        </div>

        <div className="max-h-[320px] min-h-[140px] overflow-y-auto rounded-md border border-border bg-surface/40 divide-y divide-border">
          {isLoading ? (
            <div className="flex h-[140px] items-center justify-center gap-2 text-12 text-muted-foreground">
              <Loader2 className="size-4 animate-spin" strokeWidth={1.5} />
              <span>Loading deleted files...</span>
            </div>
          ) : deletedFiles.length === 0 ? (
            <div className="flex h-[140px] flex-col items-center justify-center px-4 text-center">
              <p className="text-13 font-medium text-foreground">No deleted files</p>
              <p className="text-12 text-muted-foreground mt-0.5">
                Files removed from this page will appear here for recovery.
              </p>
            </div>
          ) : (
            deletedFiles.map((file) => {
              const displayPath = (file.path || file.title || 'untitled').replace(
                /^\/+/,
                '',
              );
              const isBusy = restoringId === file.id;
              return (
                <div
                  key={file.id}
                  className="flex items-center justify-between gap-3 px-3 py-2.5 hover:bg-muted/40 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {file.type === 'FILE' ? (
                      <ImageIcon
                        className="size-4 text-muted-foreground shrink-0"
                        strokeWidth={1.5}
                      />
                    ) : (
                      <FileCode2
                        className="size-4 text-muted-foreground shrink-0"
                        strokeWidth={1.5}
                      />
                    )}
                    <div className="min-w-0">
                      <p
                        className="text-12 font-medium text-foreground truncate"
                        title={displayPath}
                      >
                        {displayPath}
                      </p>
                      {file.updatedAt && (
                        <p className="text-11 text-muted-foreground">
                          Deleted {new Date(file.updatedAt).toLocaleDateString()}
                        </p>
                      )}
                    </div>
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={restoreMutation.isPending}
                    onClick={() =>
                      restoreMutation.mutate({ id: file.id, label: displayPath })
                    }
                    className="h-7 px-2.5 text-12 font-medium rounded-md border-border bg-background hover:bg-muted text-foreground shadow-none shrink-0 gap-1.5 cursor-pointer"
                  >
                    {isBusy ? (
                      <Loader2 className="size-3 animate-spin" strokeWidth={1.5} />
                    ) : (
                      <RotateCcw className="size-3" strokeWidth={1.5} />
                    )}
                    <span>Restore</span>
                  </Button>
                </div>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-end pt-1">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleClose}
            className="h-8 px-4 text-12 font-medium cursor-pointer rounded-md border-border bg-background hover:bg-muted text-foreground shadow-none"
          >
            Done
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
