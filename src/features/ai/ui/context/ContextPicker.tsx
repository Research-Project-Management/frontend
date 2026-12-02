'use client';

import React, { useCallback, useState } from 'react';
import { BookOpen, FileUp } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import { cn } from '@/shared/lib/utils';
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
  const [selectedTab, setSelectedTab] = useState<ContextTab | null>(null);
  const activeTab: ContextTab = selectedTab ?? initialTab;
  const [pending, setPending] = useState<Map<string, SourceEntry>>(new Map());

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      setPending(new Map());
      setSelectedTab(null);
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
      setSelectedTab(null);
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
    setSelectedTab(null);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="w-[calc(100vw-1.5rem)] max-w-3xl h-[80dvh] max-h-[640px] flex flex-col p-0 gap-0 overflow-hidden">
        <DialogHeader className="px-5 py-3.5 border-b border-border shrink-0 flex flex-row items-center justify-between gap-3 space-y-0">
          <div>
            <DialogTitle className="text-15 font-semibold text-foreground">
              {activeTab === 'uploaded'
                ? 'Attach uploaded files'
                : 'Attach from library'}
            </DialogTitle>
            <DialogDescription className="sr-only">
              Select items from your library or uploaded files to attach as context.
            </DialogDescription>
          </div>
          <div
            role="tablist"
            aria-label="Context source type"
            className="inline-flex items-center gap-1 p-0.5 rounded-md bg-muted text-12 font-medium text-muted-foreground mr-6"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'library'}
              onClick={() => setSelectedTab('library')}
              className={cn(
                'inline-flex items-center gap-1.5 px-2.5 py-1 rounded transition-colors cursor-pointer',
                activeTab === 'library'
                  ? 'bg-background text-foreground'
                  : 'hover:text-foreground',
              )}
            >
              <BookOpen className="size-3.5" aria-hidden="true" />
              <span>Library</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'uploaded'}
              onClick={() => setSelectedTab('uploaded')}
              className={cn(
                'inline-flex items-center gap-1.5 px-2.5 py-1 rounded transition-colors cursor-pointer',
                activeTab === 'uploaded'
                  ? 'bg-background text-foreground'
                  : 'hover:text-foreground',
              )}
            >
              <FileUp className="size-3.5" aria-hidden="true" />
              <span>Uploaded</span>
            </button>
          </div>
        </DialogHeader>

        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          {open && activeTab === 'library' && (
            <LibraryTab
              spaceId={spaceId}
              pending={pending}
              selectedIds={selectedIds}
              onToggle={toggleEntry}
              onQuickAttach={handleQuickAttach}
            />
          )}
          {open && activeTab === 'uploaded' && (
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

        <div className="px-5 py-3 border-t border-border flex items-center justify-between bg-background shrink-0">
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
