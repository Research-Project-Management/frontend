'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useParams } from 'next/navigation';
import { UploadCloud, FolderUp } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/shared/components/ui/dialog';
import { Button } from '@/shared/components/ui/button';
import { SearchableCollectionSelect } from '@/features/library/ui/primitives/SearchableCollectionSelect';
import { useCollectionsQuery } from '@/features/library/core/coordinator/collection.coordinator';
import { useLibraryCacheSynchronizer } from '@/features/library/core/coordinator/item-action.coordinator';
import { useActiveLibrarySpace } from '@/features/library/core/coordinator/navigation.coordinator';
import { useProcessModalStore } from '@/features/library/subsystems/ingestion/core/process-modal.store';
import type { Collection } from '@/features/library/types/core.types';
import { cn } from '@/shared/lib/utils';
import { toast } from 'sonner';
import {
  LIBRARY_UPLOAD_EXTENSIONS,
  partitionLibraryUploadFiles,
} from '@/features/library/subsystems/ingestion/domain/upload-file-policy';
import { UPLOAD_LIMITS } from '@/config/limits';

interface UploadFilesModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  spaceId?: string;
  defaultCollectionId?: string;
  initialFiles?: File[];
  mode?: 'file' | 'folder';
  onSuccess?: () => void;
}

const EMPTY_FILES: File[] = [];
export function UploadFilesModal({
  open,
  onOpenChange,
  spaceId,
  defaultCollectionId,
  initialFiles = EMPTY_FILES,
  mode = 'file',
  onSuccess,
}: UploadFilesModalProps) {
  const { queryClient } = useLibraryCacheSynchronizer(spaceId);
  const routeParams = useParams<{ collectionId?: string }>();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const startBatchUpload = useProcessModalStore((s) => s.startBatchUpload);
  const isFolderMode = mode === 'folder';

  const collectionsQuery = useCollectionsQuery(spaceId);
  const collections = collectionsQuery.data ?? [];

  const { isProject: isProjectSpace, name: activeSpaceName } = useActiveLibrarySpace();
  const rootLibraryName = activeSpaceName;

  const defaultActiveId = defaultCollectionId || routeParams?.collectionId || '';
  const [prevOpen, setPrevOpen] = useState(open);
  const [userCollectionOverride, setUserCollectionOverride] = useState<string | null>(null);
  if (prevOpen !== open) {
    setPrevOpen(open);
    setUserCollectionOverride(null);
  }
  const selectedCollectionId =
    userCollectionOverride !== null
      ? userCollectionOverride === '' || collections.some((c: Collection) => c.id === userCollectionOverride)
        ? userCollectionOverride
        : ''
      : defaultActiveId && collections.some((c: Collection) => c.id === defaultActiveId)
        ? defaultActiveId
        : '';
  const collectionSelectionPending = Boolean(defaultActiveId && collectionsQuery.isPending);
  const [isDragging, setIsDragging] = useState(false);

  const handleUploadFiles = useCallback(
    (files: FileList | File[]) => {
      const rawFiles = Array.from(files);
      if (rawFiles.length === 0) return;
      if (collectionSelectionPending) return;

      const { accepted: supportedFiles, rejected: rejectedFiles } =
        partitionLibraryUploadFiles(rawFiles);
      if (supportedFiles.length === 0) {
        toast.error('Unsupported file format', {
          description:
            'Please upload PDF or supported bibliography files (.bib, .ris, .csl, .json, .csv, .xml, .nbib, .txt).',
        });
        return;
      }
      if (rejectedFiles.length > 0) {
        const skipped = rejectedFiles.length;
        toast.warning(`Skipped ${skipped} unsupported file${skipped === 1 ? '' : 's'}.`);
      }

      const targetCollection = selectedCollectionId || undefined;

      onOpenChange(false);

      void startBatchUpload(supportedFiles, {
        spaceId,
        collectionId: targetCollection,
        queryClient,
        onSuccess,
      });
    },
    [
      selectedCollectionId,
      collectionSelectionPending,
      onOpenChange,
      startBatchUpload,
      spaceId,
      queryClient,
      onSuccess,
    ],
  );

  const autoUploadedRef = useRef<File[] | null>(null);
  useEffect(() => {
    if (!open) {
      autoUploadedRef.current = null;
      return;
    }
    if (collectionSelectionPending) return;
    if (initialFiles.length > 0 && autoUploadedRef.current !== initialFiles) {
      autoUploadedRef.current = initialFiles;
      handleUploadFiles(initialFiles);
    }
  }, [open, initialFiles, collectionSelectionPending, handleUploadFiles]);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget)) {
      setIsDragging(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleUploadFiles(e.dataTransfer.files);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      handleUploadFiles(e.target.files);
      e.target.value = '';
    }
  };

  const handleFolderInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      // Folder uploads use the same policy as file uploads and drag-and-drop.
      // Keeping the filtering in handleUploadFiles prevents unsupported files
      // from bypassing the shared validation and avoids a second, stale helper.
      handleUploadFiles(e.target.files);
      e.target.value = '';
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-[480px] flex flex-col p-6 overflow-hidden gap-4 rounded-lg border border-border bg-background shadow-raised-200"
      >
        <DialogHeader className="p-0 shrink-0 text-left">
          <DialogTitle className="text-14 font-semibold text-foreground tracking-tight">
            {isFolderMode ? 'Upload Folder' : 'Upload Documents'}
          </DialogTitle>
          <DialogDescription className="sr-only">
            {isFolderMode ? 'Upload a folder of papers or bibliographic files.' : 'Upload papers or bibliographic files.'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 min-h-0 flex-1">
          <div className="flex items-center gap-2.5">
            <span className="text-11 font-medium text-foreground shrink-0">
              Target Collection:
            </span>
            <SearchableCollectionSelect
              ariaLabel="Collection"
              value={selectedCollectionId || 'root'}
              onValueChange={(val) => setUserCollectionOverride(val === 'root' ? '' : val)}
              collections={collections}
              rootOption={{
                value: 'root',
                label: rootLibraryName,
                icon: isProjectSpace ? 'folder' : 'library',
              }}
              placeholder={rootLibraryName}
              triggerClassName="h-8 text-13 w-auto min-w-[160px] max-w-[240px] shadow-none"
            />
          </div>

          <div
            role="button"
            tabIndex={0}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => {
              if (collectionSelectionPending) return;
              if (isFolderMode) folderInputRef.current?.click();
              else fileInputRef.current?.click();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                if (collectionSelectionPending) return;
                if (isFolderMode) {
                  folderInputRef.current?.click();
                } else {
                  fileInputRef.current?.click();
                }
              }
            }}
            className={cn(
              'border border-dashed rounded-lg transition-colors text-center cursor-pointer select-none py-10 px-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              collectionSelectionPending
                ? 'cursor-wait border-border bg-muted/50 opacity-70'
                : isDragging
                ? 'border-primary bg-primary/10 ring-2 ring-primary scale-[0.99]'
                : 'border-border hover:border-border-hover hover:bg-muted',
            )}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept={LIBRARY_UPLOAD_EXTENSIONS.join(',')}
              className="hidden"
              onChange={handleFileInputChange}
            />
            <input
              ref={folderInputRef}
              type="file"
              webkitdirectory=""
              directory=""
              multiple
              className="hidden"
              onChange={handleFolderInputChange}
            />
            <div className="flex flex-col items-center justify-center gap-2.5">
              {isFolderMode ? (
                <FolderUp
                  className="size-8 text-foreground transition-colors"
                  strokeWidth={1.5}
                />
              ) : (
                <UploadCloud
                  className="size-8 text-foreground transition-colors"
                  strokeWidth={1.5}
                />
              )}
              <div className="space-y-1">
                <p className="text-13 font-medium text-foreground">
                  {isFolderMode ? (
                    <>
                      Drop a folder here, or{' '}
                      <span className="text-primary underline-offset-2 hover:underline">
                        browse folder
                      </span>
                    </>
                  ) : (
                    <>
                      Drop files here, or{' '}
                      <span className="text-primary underline-offset-2 hover:underline">
                        browse
                      </span>
                    </>
                  )}
                </p>
                <p className="text-12 text-muted-foreground">
                  PDF, BibTeX, RIS, CSL-JSON, and other citation formats
                </p>
                <p className="text-11 text-muted-foreground/80">
                  Up to {UPLOAD_LIMITS.LIBRARY_INGESTION_BYTES / (1024 * 1024)} MB per file
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="text-13 h-8 px-3.5 cursor-pointer"
          >
            Cancel
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default UploadFilesModal;
