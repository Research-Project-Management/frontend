'use client';

import React, { useState } from 'react';
import { BookOpen, FileText, Link2, Loader2, Plus, Upload } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { useUploadFilesWithToast } from '@/features/projects/project-id/work-items/hooks/use-attachment';
import type {
  Attachment,
  AttachCenterData,
  AttachmentsProps,
} from '@/features/projects/project-id/work-items/types/item.types';
import { normalizeAttachments } from '@/features/projects/project-id/work-items/utils/modal';
import { AttachmentList } from './AttachmentCards';
import {
  AttachLinkDialog,
  AttachPageDialog,
  AttachPaperDialog,
} from './AttachmentDialogs';

export type { Attachment, AttachCenterData, AttachmentsProps };

export function Attachments({
  attachments,
  itemId: _itemId,
  projectId,
  onRenameAttachment: _onRenameAttachment,
  onRemoveAttachment,
  onAttachPage,
  onDetachPage,
  onAttachPaper,
  onDetachPaper,
  onAttachFile,
  onAttachFiles,
  onDetachFile,
  onAttachLink,
  onDetachLink,
  onCommentAttachment: _onCommentAttachment,
  onDownloadAttachment: _onDownloadAttachment,
  hideWhenEmpty = false,
  openDialogType,
  onOpenDialogTypeChange,
  triggerFileUploadRef,
  isReadOnly = false,
}: AttachmentsProps) {
  const normalized: AttachCenterData = React.useMemo(
    () => normalizeAttachments(attachments),
    [attachments],
  );

  const [internalPageOpen, setInternalPageOpen] = useState(false);
  const [internalPaperOpen, setInternalPaperOpen] = useState(false);
  const [internalLinkOpen, setInternalLinkOpen] = useState(false);

  const openPageDialog = internalPageOpen || openDialogType === 'page';
  const openPaperDialog = internalPaperOpen || openDialogType === 'paper';
  const openLinkDialog = internalLinkOpen || openDialogType === 'link';

  const setOpenPageDialog = (next: boolean) => {
    setInternalPageOpen(next);
    if (!next && openDialogType === 'page') onOpenDialogTypeChange?.(null);
  };
  const setOpenPaperDialog = (next: boolean) => {
    setInternalPaperOpen(next);
    if (!next && openDialogType === 'paper') onOpenDialogTypeChange?.(null);
  };
  const setOpenLinkDialog = (next: boolean) => {
    setInternalLinkOpen(next);
    if (!next && openDialogType === 'link') onOpenDialogTypeChange?.(null);
  };

  const uploadFilesWithToast = useUploadFilesWithToast();
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [uploadingFiles, setUploadingFiles] = useState(false);

  React.useEffect(() => {
    if (!triggerFileUploadRef) return;
    triggerFileUploadRef.current = () => fileInputRef.current?.click();
    return () => {
      triggerFileUploadRef.current = null;
    };
  }, [triggerFileUploadRef]);

  const handleDirectFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const fileList = Array.from(files);
    setUploadingFiles(true);
    let results: Array<{ file: File; url: string; fileId?: string }> | null = null;
    try {
      results = await uploadFilesWithToast(fileList, {
        projectId,
        showSuccessToast: true,
        successMessage: 'File attached successfully',
        errorMessage: 'Failed to upload file',
      });
    } catch (_err) {
      // Toast already handled by uploadFilesWithToast
    } finally {
      setUploadingFiles(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
    if (!results) return;
    if (onAttachFiles) {
      onAttachFiles(
        results.map(({ file: f, url: uploadedUrl, fileId }) => ({
          name: f.name,
          url: uploadedUrl,
          size: f.size,
          type: f.type,
          fileId,
        })),
      );
    } else {
      results.forEach(({ file: f, url: uploadedUrl, fileId }) => {
        onAttachFile?.({
          name: f.name,
          url: uploadedUrl,
          size: f.size,
          type: f.type,
          fileId,
        });
      });
    }
  };

  const totalAttachments =
    (normalized.pages?.length || 0) +
    (normalized.papers?.length || 0) +
    (normalized.files?.length || 0) +
    (normalized.links?.length || 0);

  if (totalAttachments === 0 && isReadOnly) {
    return null;
  }

  const showSection = !hideWhenEmpty || totalAttachments > 0 || uploadingFiles;

  return (
    <>
      {!isReadOnly && (
        <input
          ref={fileInputRef}
          type="file"
          multiple
          aria-label="Upload attachment files"
          className="hidden"
          onChange={handleDirectFileUpload}
        />
      )}

      {showSection && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-13 font-medium text-foreground">Attachments</span>

            {!isReadOnly && (
              <div className="flex items-center gap-1.5">
                {uploadingFiles && (
                  <span className="inline-flex items-center gap-1 text-11 text-muted-foreground select-none">
                    <Loader2 className="size-3 animate-spin shrink-0" />
                    <span>Uploading...</span>
                  </span>
                )}

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={uploadingFiles}
                      aria-label="Add attachment"
                      title="Add attachment"
                      className="size-6 rounded text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer shrink-0 shadow-none outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    >
                      <Plus className="size-3.5 shrink-0" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="end"
                    className="w-48 rounded-md border border-border p-1 bg-popover shadow-overlay"
                  >
                    <DropdownMenuItem
                      onSelect={() => setOpenPageDialog(true)}
                      className="rounded-md py-1.5 text-12 text-foreground cursor-pointer"
                    >
                      <FileText className="mr-2 size-3.5 shrink-0 text-muted-foreground" />
                      <span>Editor page</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => setOpenPaperDialog(true)}
                      className="rounded-md py-1.5 text-12 text-foreground cursor-pointer"
                    >
                      <BookOpen className="mr-2 size-3.5 shrink-0 text-muted-foreground" />
                      <span>Research paper</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => fileInputRef.current?.click()}
                      className="rounded-md py-1.5 text-12 text-foreground cursor-pointer"
                    >
                      <Upload className="mr-2 size-3.5 shrink-0 text-muted-foreground" />
                      <span>Upload file</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => setOpenLinkDialog(true)}
                      className="rounded-md py-1.5 text-12 text-foreground cursor-pointer"
                    >
                      <Link2 className="mr-2 size-3.5 shrink-0 text-muted-foreground" />
                      <span>External link</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            )}
          </div>

          {totalAttachments > 0 && (
            <AttachmentList
              normalized={normalized}
              projectId={projectId}
              isReadOnly={isReadOnly}
              onDetachPage={onDetachPage}
              onDetachPaper={onDetachPaper}
              onDetachFile={onDetachFile}
              onRemoveAttachment={onRemoveAttachment}
              onDetachLink={onDetachLink}
            />
          )}
        </div>
      )}

      <AttachPageDialog
        open={openPageDialog}
        onOpenChange={setOpenPageDialog}
        projectId={projectId}
        onAttachPage={onAttachPage}
      />

      <AttachPaperDialog
        open={openPaperDialog}
        onOpenChange={setOpenPaperDialog}
        projectId={projectId}
        onAttachPaper={onAttachPaper}
      />

      <AttachLinkDialog
        open={openLinkDialog}
        onOpenChange={setOpenLinkDialog}
        onAttachLink={onAttachLink}
      />
    </>
  );
}

export default Attachments;
