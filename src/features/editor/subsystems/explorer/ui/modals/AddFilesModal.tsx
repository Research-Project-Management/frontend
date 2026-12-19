'use client';

import React from 'react';
import { X } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import {
  usePageStore,
  resolveEditorScopeFromState,
} from '@/features/editor/core';

import type { AddFilesModalProps } from '../../model/add-files.types';
import { UploadTabPane } from './UploadTabPane';
import { UrlTabPane } from './UrlTabPane';
import { ProjectImportTabPane } from './ProjectImportTabPane';
import { Button } from '@/shared/components/ui/button';

export function AddFilesModal({
  open,
  onOpenChange,
  defaultTab = 'upload',
  parentPageId: propParentPageId,
  projectId,
  onPickItems,
}: AddFilesModalProps) {
  const parentPageId = usePageStore(
    (s) => resolveEditorScopeFromState(s, { pageId: propParentPageId, projectId }).rootPageId || null,
  );

  const isUrlMode = defaultTab === 'url';
  const isProjectMode = defaultTab === 'project';
  const isFolderMode = defaultTab === 'upload-folder';
  const title = isUrlMode
    ? 'Import from URL'
    : isProjectMode
      ? 'Import from another page'
      : isFolderMode
        ? 'Upload folder'
        : 'Upload files';
  const handleClose = () => onOpenChange(false);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="w-[95vw] sm:max-w-[480px] flex flex-col p-6 gap-4 overflow-hidden bg-background border border-border shadow-raised-200 rounded-lg text-foreground select-none"
      >
        <div className="flex items-center justify-between shrink-0">
          <DialogTitle className="text-14 font-semibold text-foreground tracking-tight">
            {title}
          </DialogTitle>
          <DialogDescription className="sr-only">{title}</DialogDescription>
          <Button variant="ghost"
            type="button"
            onClick={handleClose}
            className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0 text-inherit whitespace-normal size-7 flex items-center justify-center rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-border relative after:absolute after:-inset-1.5 after:content-['']"
            aria-label="Close dialog"
          >
            <X className="size-4" />
          </Button>
        </div>

        <div className="flex flex-col">
          {isUrlMode ? (
            <UrlTabPane
              parentPageId={parentPageId}
              projectId={projectId}
              onClose={handleClose}
            />
          ) : isProjectMode ? (
            <ProjectImportTabPane
              parentPageId={parentPageId}
              projectId={projectId}
              onClose={handleClose}
            />
          ) : (
            <UploadTabPane
              mode={isFolderMode ? 'folder' : 'files'}
              onPickItems={onPickItems}
              onClose={handleClose}
            />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
