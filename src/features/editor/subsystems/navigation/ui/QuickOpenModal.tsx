'use client';

/**
 * QuickOpenModal.tsx
 *
 * Canonical Fast Fuzzy File Switcher Modal Ctrl+P (Block 7: UI Shell / Modals Layer).
 * Pre-filters and ranks matching files in memory and caps DOM mounts at 80 rows
 * when `pageFiles.length > 80` so `cmdk` never mounts thousands of DOM items at once.
 */

import React, { useCallback, useMemo, useState } from 'react';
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
import { navigationCoordinator } from '@/features/editor/core/navigation/navigation.coordinator';
import { filesQuery } from '@/features/editor/core/queries/document.queries';
import type { PageFile } from '@/features/editor/domain/types/core.types';
import { getFileIcon } from '@/features/editor/core/surface/file-icon';

const QUICK_OPEN_MAX_VISIBLE = 80;

function scoreQuickOpenCandidate(displayPath: string, fileId: string, needleLower: string): number {
  const pathLower = displayPath.toLowerCase();
  const slashIdx = pathLower.lastIndexOf('/');
  const leafLower = slashIdx !== -1 ? pathLower.slice(slashIdx + 1) : pathLower;

  if (leafLower === needleLower || pathLower === needleLower) return 1000 - pathLower.length;
  if (leafLower.startsWith(needleLower)) return 800 - leafLower.length;
  if (pathLower.startsWith(needleLower)) return 700 - pathLower.length;
  const leafSubIdx = leafLower.indexOf(needleLower);
  if (leafSubIdx !== -1) return 600 - leafSubIdx * 4 - leafLower.length;
  const pathSubIdx = pathLower.indexOf(needleLower);
  if (pathSubIdx !== -1) return 500 - pathSubIdx * 2;
  if (fileId.toLowerCase().includes(needleLower)) return 300;

  // Ordered subsequence match compatible with cmdk fuzzy matching
  let qIdx = 0;
  let consecutiveBonus = 0;
  let prevMatchIdx = -2;
  for (let i = 0; i < pathLower.length && qIdx < needleLower.length; i++) {
    if (pathLower.charCodeAt(i) === needleLower.charCodeAt(qIdx)) {
      if (i === prevMatchIdx + 1) consecutiveBonus += 5;
      prevMatchIdx = i;
      qIdx++;
    }
  }
  return qIdx === needleLower.length ? 100 + consecutiveBonus - pathLower.length : -1;
}

export function filterAndCapQuickOpenFiles(
  pageFiles: readonly PageFile[],
  rawQuery: string,
  activeFileId?: string | null,
  maxItems = QUICK_OPEN_MAX_VISIBLE,
): readonly PageFile[] {
  if (pageFiles.length <= maxItems) {
    return pageFiles;
  }

  const needle = rawQuery.trim().toLowerCase();
  if (!needle) {
    if (!activeFileId) return pageFiles.slice(0, maxItems);
    const out: PageFile[] = [];
    const activeMatch = pageFiles.find((f) => f.id === activeFileId);
    if (activeMatch) out.push(activeMatch);
    for (const f of pageFiles) {
      if (out.length >= maxItems) break;
      if (f.id !== activeFileId) out.push(f);
    }
    return out;
  }

  const scored: Array<{ file: PageFile; score: number }> = [];
  for (const file of pageFiles) {
    const displayPath = file.path || file.title || 'untitled.tex';
    const baseScore = scoreQuickOpenCandidate(displayPath, file.id, needle);
    if (baseScore >= 0) {
      scored.push({
        file,
        score: baseScore + (file.id === activeFileId ? 25 : 0),
      });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, maxItems).map((entry) => entry.file);
}

export interface QuickOpenModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function QuickOpenModal({ open, onOpenChange }: QuickOpenModalProps) {
  const [query, setQuery] = useState('');
  const params = useParams<{ pageId?: string; projectId?: string }>();
  const rootId = usePageStore(
    (s) =>
      resolveEditorScopeFromState(s, {
        pageId: params?.pageId,
        projectId: params?.projectId,
      }).rootPageId,
  );
  const activeFileId = usePageStore((s) => s.activeFilePage?.id);

  const handleDialogOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen) setQuery('');
      onOpenChange(nextOpen);
    },
    [onOpenChange],
  );

  const { data: pageFiles = [] } = useQuery({
    ...filesQuery(rootId || ''),
    enabled: Boolean(rootId) && open,
  });

  const visibleFiles = useMemo(
    () => filterAndCapQuickOpenFiles(pageFiles, query, activeFileId, QUICK_OPEN_MAX_VISIBLE),
    [pageFiles, query, activeFileId],
  );

  const handleSelectFile = (file: PageFile) => {
    if (!file) return;
    navigationCoordinator.openDocument({
      fileId: file.id,
      title: file.title || 'untitled.tex',
      path: file.path,
    });
    handleDialogOpenChange(false);
  };

  return (
    <CommandDialog
      open={open}
      onOpenChange={handleDialogOpenChange}
      title="Quick open file"
      description="Quickly switch between files by searching"
      showCloseButton={false}
      className="w-[95vw] sm:max-w-lg"
    >
      <CommandInput
        aria-label="Search files"
        placeholder="Type a file name to jump to..."
        value={query}
        onValueChange={setQuery}
      />
      <CommandList className="max-h-80 p-1">
        <CommandEmpty className="py-8 text-center text-xs text-muted-foreground">
          No matching files found.
        </CommandEmpty>
        <CommandGroup heading="Files">
          {visibleFiles.map((file: PageFile) => {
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
