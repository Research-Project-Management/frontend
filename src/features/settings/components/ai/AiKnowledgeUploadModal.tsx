'use client';

import React, { useRef, useState } from 'react';
import { Loader2, UploadCloud } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import { cn } from '@/shared/lib/utils';

export interface AiKnowledgeUploadModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accept?: string;
  targetSlot?: React.ReactNode;
  isUploading?: boolean;
  onFilesSelected: (files: File[]) => void | Promise<void>;
}

export function AiKnowledgeUploadModal({
  open,
  onOpenChange,
  accept,
  targetSlot,
  isUploading = false,
  onFilesSelected,
}: AiKnowledgeUploadModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isUploading) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (
      !(e.relatedTarget instanceof Node) ||
      !e.currentTarget.contains(e.relatedTarget)
    ) {
      setIsDragging(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (isUploading) return;
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length > 0) {
      void onFilesSelected(files);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length > 0) {
      void onFilesSelected(files);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && isUploading) return;
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="sm:max-w-[480px] flex flex-col p-6 overflow-hidden gap-4 rounded-lg border border-border bg-background shadow-raised-200">
        <DialogHeader className="p-0 shrink-0 text-left">
          <DialogTitle className="text-14 font-semibold text-foreground tracking-tight">
            Upload files
          </DialogTitle>
          <DialogDescription className="sr-only">
            Upload documents used as background knowledge for the AI assistant.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 min-h-0 flex-1">
          {targetSlot}

          <div
            role="button"
            tabIndex={0}
            aria-disabled={isUploading}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => {
              if (!isUploading) fileInputRef.current?.click();
            }}
            onKeyDown={(e) => {
              if (!isUploading && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={cn(
              'border border-dashed rounded-lg transition-colors text-center select-none py-10 px-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              isUploading
                ? 'cursor-wait opacity-70 border-border bg-muted/40'
                : isDragging
                  ? 'cursor-pointer border-primary bg-primary/10 ring-2 ring-primary scale-[0.99]'
                  : 'cursor-pointer border-border hover:border-border-hover hover:bg-muted',
            )}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept={accept}
              className="hidden"
              onChange={handleFileChange}
            />
            <div className="flex flex-col items-center justify-center gap-2.5">
              {isUploading ? (
                <Loader2
                  className="size-8 text-primary animate-spin motion-reduce:animate-none"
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
                  {isUploading ? (
                    'Uploading files…'
                  ) : (
                    <>
                      Drag and drop files here, or{' '}
                      <span className="text-primary underline-offset-2 hover:underline">
                        browse
                      </span>
                    </>
                  )}
                </p>
                <p className="text-11 text-foreground pt-0.5">
                  Supported formats: PDF, Markdown, CSV, TXT, and code files • max 20MB each
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isUploading}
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
