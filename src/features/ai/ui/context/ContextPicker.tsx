'use client';

import React, { useCallback, useState } from 'react';
import { Button } from '@/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import type { ContextTab, SourceEntry } from '../../context/source.port';
import { LibraryTab } from './LibraryTab';
import { UploadedTab } from './UploadedTab';

export interface ContextPickerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  spaceId?: string | null;
  initialTab?: ContextTab;
  selectedIds?: ReadonlySet<string>;
  onSelect: (entries: SourceEntry[]) => void;
}

export function ContextPicker({
  open,
  onOpenChange,
  spaceId = null,
  initialTab = 'library',
  selectedIds,
  onSelect,
}: ContextPickerProps) {
  const [pending, setPending] = useState<Map<string, SourceEntry>>(new Map());

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      setPending(new Map());
      onOpenChange(nextOpen);
    },
    [onOpenChange],
  );

  const toggleEntry = useCallback((entry: SourceEntry) => {
    setPending((prev) => {
      const next = new Map(prev);
      if (next.has(entry.id)) {
        next.delete(entry.id);
      } else {
        next.set(entry.id, entry);
      }
      return next;
    });
  }, []);

  const handleQuickAttach = useCallback(
    (entry: SourceEntry) => {
      onSelect([entry]);
      setPending(new Map());
      onOpenChange(false);
    },
    [onSelect, onOpenChange],
  );

  const handleUploadedEntries = useCallback((entries: SourceEntry[]) => {
    if (entries.length === 0) return;
    setPending((prev) => {
      const next = new Map(prev);
      for (const entry of entries) {
        next.set(entry.id, entry);
      }
      return next;
    });
  }, []);

  const handleConfirm = () => {
    if (pending.size > 0) {
      onSelect(Array.from(pending.values()));
    }
    setPending(new Map());
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="w-[calc(100vw-1.5rem)] max-w-3xl h-[80dvh] max-h-[640px] flex flex-col p-0 gap-0 overflow-hidden">
        <DialogHeader
          className={
            initialTab === 'library'
              ? 'px-5 py-3.5 border-b border-border shrink-0 space-y-0'
              : 'px-5 pt-4 pb-3 shrink-0 space-y-0'
          }
        >
          <DialogTitle className="text-15 font-semibold text-foreground">
            {initialTab === 'uploaded'
              ? 'Browse uploaded files'
              : 'Attach from library'}
          </DialogTitle>
          <DialogDescription className="sr-only">
            {initialTab === 'uploaded'
              ? 'Select uploaded files to attach as context.'
              : 'Select items from your library to attach as context.'}
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          {open && initialTab === 'library' && (
            <LibraryTab
              spaceId={spaceId}
              pending={pending}
              selectedIds={selectedIds}
              onToggle={toggleEntry}
              onQuickAttach={handleQuickAttach}
            />
          )}
          {open && initialTab === 'uploaded' && (
            <UploadedTab
              spaceId={spaceId}
              pending={pending}
              selectedIds={selectedIds}
              onToggle={toggleEntry}
              onQuickAttach={handleQuickAttach}
              onUploadedEntries={handleUploadedEntries}
            />
          )}
        </div>

        <div
          className={
            initialTab === 'library'
              ? 'px-5 py-3 border-t border-border flex items-center justify-between bg-background shrink-0'
              : 'px-5 py-3 flex items-center justify-between bg-background shrink-0'
          }
        >
          <span className="text-12 text-muted-foreground tabular-nums">
            {pending.size > 0 ? `${pending.size} selected` : ''}
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleOpenChange(false)}
              className="h-8 text-12"
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={pending.size === 0}
              onClick={handleConfirm}
              className="h-8 text-12 bg-primary text-primary-foreground hover:bg-primary-hover"
            >
              Attach
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default ContextPicker;
