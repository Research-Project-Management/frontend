'use client';

import React, { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
  UploadCloud,
  Loader2,
  X,
  FileCode2,
} from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/shared/components/ui/dialog';
import { Button } from '@/shared/components/ui/button';
import { cn, formatBytes } from '@/shared/lib/utils';
import { UPLOAD_LIMITS } from '@/config/limits';
import { PageService } from '@/features/pages/services/page.service';
import { pageKeys } from '@/features/pages/hooks/use-page';
import { buildPageEditorHref } from '@/features/pages/utils/page-url';
import { isPersonalSpaceId } from '@/shared/lib/space-scope';

type DetectedImportFormat = 'zip' | 'docx' | 'md';

function detectImportFormat(fileName: string): DetectedImportFormat | null {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.zip')) return 'zip';
  if (lower.endsWith('.docx')) return 'docx';
  if (lower.endsWith('.md') || lower.endsWith('.markdown')) return 'md';
  return null;
}

const ACCEPT_EXTENSIONS =
  '.zip,application/zip,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.md,.markdown,text/markdown';

interface ImportDocumentModalProps {
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  spaceId: string;
}

export function ImportDocumentModal({
  isOpen,
  setIsOpen,
  spaceId,
}: ImportDocumentModalProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragDepthRef = useRef(0);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [detectedFormat, setDetectedFormat] = useState<DetectedImportFormat | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const maxSizeLabel = formatBytes(UPLOAD_LIMITS.DOCUMENT_IMPORT_BYTES);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && isSubmitting) return;
    if (!nextOpen) {
      dragDepthRef.current = 0;
      setSelectedFile(null);
      setDetectedFormat(null);
      setIsDragging(false);
    }
    setIsOpen(nextOpen);
  };

  const handleFileChange = (file?: File) => {
    if (!file) return;

    const fmt = detectImportFormat(file.name);
    if (!fmt) {
      toast.error('Supported formats: .zip, .docx, .md, .markdown');
      return;
    }

    if (file.size > UPLOAD_LIMITS.DOCUMENT_IMPORT_BYTES) {
      toast.error(`File size exceeds the ${maxSizeLabel} limit.`);
      return;
    }

    setSelectedFile(file);
    setDetectedFormat(fmt);
  };

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current += 1;
    setIsDragging(true);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragging(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFileChange(file);
  };

  const handleSubmit = async () => {
    if (!selectedFile || !detectedFormat || !spaceId) return;

    setIsSubmitting(true);
    const toastId = toast.loading(
      detectedFormat === 'zip'
        ? `Importing ${selectedFile.name}...`
        : `Converting and importing ${selectedFile.name}...`,
    );

    try {
      const result =
        detectedFormat === 'zip'
          ? await PageService.importZip(spaceId, selectedFile)
          : await PageService.convertDocument(spaceId, selectedFile, {
              format: detectedFormat,
            });

      await queryClient.invalidateQueries({ queryKey: pageKeys.all });
      toast.success(detectedFormat === 'zip' ? 'Archive imported' : 'Document imported', {
        id: toastId,
      });
      setIsOpen(false);
      setSelectedFile(null);
      setDetectedFormat(null);

      const newId = result?.pageId || result?.rootDocId;
      if (newId) {
        const isPersonal = isPersonalSpaceId(spaceId);
        const fileId = result?.rootDocId && result.rootDocId !== newId ? result.rootDocId : undefined;
        router.push(
          buildPageEditorHref(newId, {
            spaceKind: isPersonal ? 'personal' : 'project',
            spaceId: isPersonal ? null : spaceId,
            ...(fileId ? { fileId } : {}),
          }),
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Import failed', { id: toastId });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[480px] p-6 bg-background border border-border/80 shadow-raised-200 rounded-md gap-4">
        <DialogHeader>
          <DialogTitle className="text-16 font-semibold text-foreground tracking-tight">
            Import file
          </DialogTitle>
          <DialogDescription className="sr-only">
            Upload a LaTeX ZIP archive, Word (.docx), or Markdown (.md) document.
          </DialogDescription>
        </DialogHeader>

        {/* Hidden native input */}
        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPT_EXTENSIONS}
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) handleFileChange(file);
          }}
        />

        {/* Drag and Drop Zone */}
        {!selectedFile ? (
          <div
            onDragEnter={handleDragEnter}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={cn(
              'border border-dashed rounded-md p-6 flex flex-col items-center justify-center gap-2 text-center cursor-pointer transition-colors',
              isDragging
                ? 'border-primary bg-primary/5'
                : 'border-border/80 hover:border-border hover:bg-muted/30'
            )}
          >
            <div className="size-10 rounded-full bg-muted/60 flex items-center justify-center text-foreground">
              <UploadCloud className="size-5" />
            </div>
            <div className="space-y-0.5">
              <span className="text-12 font-semibold text-foreground">
                Click to browse or drag and drop
              </span>
              <p className="text-11 text-muted-foreground">
                ZIP archive, Word (.docx), or Markdown (.md) up to {maxSizeLabel}
              </p>
            </div>
          </div>
        ) : (
          <div className="border border-border rounded-md p-3.5 bg-muted/20 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="size-9 rounded-md bg-background border border-border flex items-center justify-center shrink-0">
                <FileCode2 className="size-4.5 text-foreground" />
              </div>
              <div className="min-w-0">
                <span className="text-12 font-medium text-foreground block truncate">
                  {selectedFile.name}
                </span>
                <span className="text-11 text-muted-foreground">
                  {formatBytes(selectedFile.size)}
                </span>
              </div>
            </div>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setSelectedFile(null);
                setDetectedFormat(null);
              }}
              aria-label="Remove selected file"
              className="size-7 p-0 rounded-md text-muted-foreground hover:text-foreground cursor-pointer relative before:absolute before:-inset-2 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
            >
              <X className="size-3.5" />
            </Button>
          </div>
        )}

        {/* Footer */}
        <DialogFooter className="flex justify-end gap-2 pt-3">
          <Button
            type="button"
            variant="ghost"
            onClick={() => setIsOpen(false)}
            disabled={isSubmitting}
            className="h-8 px-3 text-12 font-medium cursor-pointer text-foreground rounded-md hover:bg-muted relative before:absolute before:-inset-1 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring"
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={!selectedFile || isSubmitting}
            onClick={handleSubmit}
            className="h-8 px-3 text-12 font-medium cursor-pointer rounded-md shadow-none gap-1.5 relative before:absolute before:-inset-1 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
                <span>Importing...</span>
              </>
            ) : (
              'Import'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default ImportDocumentModal;
