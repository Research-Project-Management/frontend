'use client';

import React, { useState, useRef } from 'react';
import { UploadCloud, FolderUp } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/utils';
import { extractDroppedFileItems } from './directory-reader';
import { PANE_CANCEL_BUTTON_CLASS, PANE_FOOTER_CLASS } from './add-files-pane.styles';

export interface UploadTabPaneProps {
  mode?: 'files' | 'folder';
  onPickItems?: (items: { file: File; name: string }[]) => void;
  onClose: () => void;
}

const folderInputProps: React.InputHTMLAttributes<HTMLInputElement> & {
  webkitdirectory?: string;
  directory?: string;
} = {
  webkitdirectory: '',
  directory: '',
};

export function UploadTabPane({
  mode = 'files',
  onPickItems,
  onClose,
}: UploadTabPaneProps) {
  const isFolderMode = mode === 'folder';
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  const handleNativeFilesPicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (!picked.length) return;
    onClose();
    onPickItems?.(picked.map((f) => ({ file: f, name: f.name })));
  };

  const handleNativeFolderPicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (!picked.length) return;
    onClose();
    onPickItems?.(
      picked.map((f) => ({
        file: f,
        name: f.webkitRelativePath || f.name,
      })),
    );
  };

  const handleModalDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingOver(false);
    const allItems = await extractDroppedFileItems(e.dataTransfer);
    if (allItems.length > 0) {
      onClose();
      onPickItems?.(allItems);
    }
  };

  return (
    <div className="flex-1 flex flex-col justify-between">
      {/* Hidden inputs for upload */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        aria-label="Upload files"
        className="hidden"
        onChange={handleNativeFilesPicked}
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        aria-label="Upload folder"
        className="hidden"
        onChange={handleNativeFolderPicked}
        {...folderInputProps}
      />

      <div className="space-y-4">
        <div
          role="button"
          tabIndex={0}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingOver(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget)) {
              setIsDraggingOver(false);
            }
          }}
          onDrop={handleModalDrop}
          onClick={() => (isFolderMode ? folderInputRef.current?.click() : fileInputRef.current?.click())}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              if (isFolderMode) {
                folderInputRef.current?.click();
              } else {
                fileInputRef.current?.click();
              }
            }
          }}
          className={cn(
            'border border-dashed rounded-lg transition-colors text-center cursor-pointer select-none py-10 px-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            isDraggingOver
              ? 'border-primary bg-primary/10 ring-2 ring-primary scale-[0.99]'
              : 'border-border hover:border-border-hover hover:bg-muted',
          )}
        >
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
                    Drag and drop a folder here, or{' '}
                    <span className="text-primary underline-offset-2 hover:underline">
                      browse folder
                    </span>
                  </>
                ) : (
                  <>
                    Drag and drop files here, or{' '}
                    <span className="text-primary underline-offset-2 hover:underline">
                      browse
                    </span>
                  </>
                )}
              </p>
              <p className="text-11 text-muted-foreground pt-0.5">
                Max 50 MB per file
              </p>
            </div>
          </div>
        </div>

        <div className={PANE_FOOTER_CLASS}>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            className={PANE_CANCEL_BUTTON_CLASS}
          >
            Cancel
          </Button>
        </div>
      </div>
    </div>
  );
}
