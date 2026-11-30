'use client';

/**
 * QuickOpenModal.tsx
 *
 * Canonical Fast Fuzzy File Switcher Modal Ctrl+P (Block 7: UI Shell / Modals Layer).
 * Location: `features/editor/subsystems/navigation/ui/QuickOpenModal.tsx`
 */

import React from 'react';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  CommandDialog,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
} from '@/shared/components/ui/command';
import { cn } from '@/shared/lib/utils';
import { usePageStore, resolveEditorScopeFromState } from '@/features/editor/core';
import { navigationCoordinator } from '../coordinator/navigation.coordinator';
import { filesQuery } from '@/features/editor/core/queries/document.queries';
import type { PageFile } from '@/features/editor/domain/types/core.types';
import { getFileIcon } from '@/features/editor/core/surface/file-icon';

export interface QuickOpenModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function QuickOpenModal({ open, onOpenChange }: QuickOpenModalProps) {
  const params = useParams<{ pageId?: string; projectId?: string }>();
  const rootId = usePageStore(
    (s) =>
      resolveEditorScopeFromState(s, {
        pageId: params?.pageId,
        projectId: params?.projectId,
      }).rootPageId,
  );
  const activeFileId = usePageStore((s) => s.activeFilePage?.id);

  const { data: pageFiles = [] } = useQuery({
    ...filesQuery(rootId || ''),
    enabled: Boolean(rootId) && open,
  });

  const handleSelectFile = (file: PageFile) => {
    if (!file) return;
    navigationCoordinator.openDocument({
      fileId: file.id,
      title: file.title || 'untitled.tex',
      path: file.path,
    });
    onOpenChange(false);
  };

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Quick open file"
      description="Quickly switch between files by searching"
      showCloseButton={false}
      className="w-[95vw] sm:max-w-lg"
    >
      <CommandInput
        aria-label="Search files"
        placeholder="Type a file name to jump to..."
      />
      <CommandList className="max-h-80 p-1">
        <CommandEmpty className="py-8 text-center text-xs text-muted-foreground">
          No matching files found.
        </CommandEmpty>
        <CommandGroup heading="Files">
          {pageFiles.map((file: PageFile) => {
            const displayPath = file.path || file.title || 'untitled.tex';
            const { icon: IconComp, color } = getFileIcon(displayPath, {
              monochrome: true,
            });
            const isActive = file.id === activeFileId;

            return (
              <CommandItem
                key={file.id}
                value={`${file.path || file.title || ''} ${file.id}`}
                onSelect={() => handleSelectFile(file)}
                className={cn(
                  'flex items-center justify-between px-3 py-2 text-xs rounded-md cursor-pointer',
                  isActive && 'bg-muted/60',
                )}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <IconComp className={cn('size-4 shrink-0', color)} />
                  <span
                    className={cn(
                      'truncate font-medium text-foreground',
                      isActive && 'font-semibold',
                    )}
                  >
                    {displayPath}
                  </span>
                </div>

                {isActive && (
                  <span className="text-11 font-mono px-1.5 py-0.5 rounded-sm bg-muted border border-border/60 text-muted-foreground shrink-0">
                    Active
                  </span>
                )}
              </CommandItem>
            );
          })}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
