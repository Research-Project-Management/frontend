'use client';

import React, { useState, useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, Search } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { Badge } from '@/shared/components/ui/badge';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { PlaneEmptyState } from '@/shared/components/ui/PlaneEmptyState';
import { cn } from '@/shared/lib/utils';
import {
  extractDocumentContentString,
  libraryBibtexModalSchema,
  type LibraryBibtexModalFormValues,
} from '@/features/editor/domain/types/core.types';
import { appendBibEntryToSource } from '@/features/editor/domain/latex/bib-parser';
import { latexSymbolsIndex } from '@/features/editor/domain/latex/latex-symbols-index';
import { formatItemToBibtex } from '@/features/editor/subsystems/citation';
import { pagesService } from '@/features/editor/sdk/pages.service';
import { useViewItems } from '@/features/library/sdk/queries/catalog.queries';
import type { Item } from '@/features/library/types/core.types';
import { navigationCoordinator } from '@/features/editor/subsystems/navigation';
import {
  invalidateFileTreeQueries,
  pageKeys,
} from '@/features/editor/core/queries/document.queries';
import {
  getEditorEngineForFile,
  lruDocumentCache,
  sessionCoordinator,
  usePageStore,
  useSettingsStore,
  workspaceCoordinator,
  resolveEditorScope,
  resolveEditorScopeFromState,
} from '@/features/editor/core';
import { DEFAULT_BIB_FILE } from '@/features/editor/domain/constants/editor.constants';

export interface LibraryTabPaneProps {
  parentPageId: string | null;
  createFile: {
    mutate: (
      variables: { parentPageId: string; title: string; content?: string },
      options?: {
        onSuccess?: (created: { id: string }) => void;
        onSettled?: () => void;
      },
    ) => void;
  };
  setSearchParams: (params: Record<string, string>) => void;
  onClose: () => void;
}

export function LibraryTabPane({
  parentPageId,
  createFile,
  setSearchParams,
  onClose,
}: LibraryTabPaneProps) {
  const queryClient = useQueryClient();
  const mainBibFile = useSettingsStore((s) => s.mainBibFile);
  const resolvedBibFile =
    !mainBibFile || mainBibFile.trim() === '' || mainBibFile.trim().toLowerCase() === 'auto'
      ? DEFAULT_BIB_FILE
      : mainBibFile.trim();
  const [librarySearch, setLibrarySearch] = useState('');
  const [hasInitializedSelection, setHasInitializedSelection] = useState(false);
  const [selectedItemIds, setSelectedItemIds] = useState<Set<string>>(() => new Set());
  const [isExportingBib, setIsExportingBib] = useState(false);

  const {
    register: registerLibraryBibtex,
    handleSubmit: handleSubmitLibraryBibtex,
    formState: { errors: libraryBibtexErrors },
  } = useForm<LibraryBibtexModalFormValues>({
    resolver: zodResolver(libraryBibtexModalSchema),
    defaultValues: { fileName: resolvedBibFile },
  });

  const libraryScope = usePageStore((s) =>
    resolveEditorScopeFromState(s, { pageId: parentPageId }).libraryScope,
  );
  const { data: libraryData, isLoading: isLoadingLibrary } = useViewItems(
    libraryScope,
    'all',
    librarySearch,
  );
  const libraryItems: Item[] = useMemo(() => libraryData?.items ?? [], [libraryData]);

  // Default select all once when library items load for the first time
  if (!hasInitializedSelection && libraryItems.length > 0) {
    setHasInitializedSelection(true);
    setSelectedItemIds(new Set(libraryItems.map((i) => i.id)));
  }

  const handleToggleSelectAll = () => {
    setHasInitializedSelection(true);
    if (libraryItems.length > 0 && selectedItemIds.size === libraryItems.length) {
      setSelectedItemIds(new Set());
    } else {
      setSelectedItemIds(new Set(libraryItems.map((i) => i.id)));
    }
  };

  const handleToggleItem = (id: string) => {
    setHasInitializedSelection(true);
    setSelectedItemIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleExportFromLibrary = async (data: LibraryBibtexModalFormValues) => {
    if (!parentPageId || selectedItemIds.size === 0) return;
    const targetName = data.fileName.trim() || resolvedBibFile;
    const chosenItems = libraryItems.filter((i) => selectedItemIds.has(i.id));

    setIsExportingBib(true);
    try {
      const scope = resolveEditorScope({ pageId: parentPageId });
      const activePageId = scope.rootPageId || parentPageId || undefined;
      const targetSpaceId = scope.effectiveScopeId || parentPageId;
      const res = await pagesService.citations.upsertEntries(targetSpaceId, {
        entries: chosenItems,
        targetBibFile: targetName,
        ...(activePageId ? { pageId: activePageId } : {}),
      });
      const resolvedPath = res.filePath || targetName;
      const createdId = res.docId || resolvedPath;
      const isRealtime = Boolean(res.docId && sessionCoordinator.isRealtimeConnected(res.docId));

      let authoritativeContent: string | undefined = undefined;
      if (!isRealtime && res.docId) {
        sessionCoordinator.cancelPendingAutoSave(res.docId);
        if (!lruDocumentCache.isDirty(res.docId)) {
          lruDocumentCache.evictModel(res.docId);
        }
        try {
          const freshDoc = await pagesService.docs.getById(res.docId);
          const text = extractDocumentContentString(freshDoc?.content);
          if (text) {
            authoritativeContent = text;
            if (getEditorEngineForFile(res.docId)) {
              sessionCoordinator.applyServerDocSnapshot({
                docId: res.docId,
                content: text,
                rev: freshDoc?.rev,
                evictYjs: false,
              });
            }
            latexSymbolsIndex.indexFile(res.docId, resolvedPath, text);
          }
        } catch (_fetchErr) {
          authoritativeContent = undefined;
        }
      }

      latexSymbolsIndex.refreshFromServer(targetSpaceId, 50);
      invalidateFileTreeQueries(queryClient, {
        parentPageId,
        pageId: activePageId ?? parentPageId,
      });
      void queryClient.invalidateQueries({ queryKey: pageKeys.detail(createdId) });
      void queryClient.invalidateQueries({ queryKey: ['page-document', createdId] });

      navigationCoordinator.openDocument({
        fileId: createdId,
        title: resolvedPath,
        path: resolvedPath,
        ...(authoritativeContent !== undefined ? { content: authoritativeContent } : {}),
      });
      setSearchParams({ file: createdId });
      onClose();
      setIsExportingBib(false);
    } catch (_err) {
      const wsFiles = workspaceCoordinator.getProjectFiles() || [];
      const existingWsBib = wsFiles.find(
        (f) => (f.path || f.title || '').toLowerCase() === targetName.toLowerCase(),
      );

      if (existingWsBib) {
        const cachedModel = lruDocumentCache.getModel(existingWsBib.id);
        let baseContent =
          cachedModel && cachedModel.isAuthoritative !== false
            ? cachedModel.content
            : undefined;
        if (baseContent === undefined) {
          try {
            const fetched = await pagesService.docs.getById(existingWsBib.id);
            baseContent = extractDocumentContentString(fetched?.content);
          } catch (_readErr) {
            baseContent = undefined;
          }
        }
        if (baseContent !== undefined && !sessionCoordinator.isRealtimeConnected(existingWsBib.id)) {
          let merged = baseContent;
          for (const item of chosenItems) {
            const key = item.citationKey || item.id;
            if (key && merged.includes(`{${key},`)) continue;
            const snippet = formatItemToBibtex(item);
            if (snippet) merged = appendBibEntryToSource(merged, snippet);
          }
          lruDocumentCache.updateContent(existingWsBib.id, merged, true);
          sessionCoordinator.notifyContentChange(existingWsBib.id, merged);
          latexSymbolsIndex.indexFile(existingWsBib.id, targetName, merged);
          navigationCoordinator.openDocument({
            fileId: existingWsBib.id,
            title: targetName,
            path: targetName,
            content: merged,
          });
        } else {
          navigationCoordinator.openDocument({
            fileId: existingWsBib.id,
            title: targetName,
            path: targetName,
          });
        }
        setSearchParams({ file: existingWsBib.id });
        onClose();
        setIsExportingBib(false);
        return;
      }

      const bibEntries = chosenItems
        .map((item) => formatItemToBibtex(item))
        .filter(Boolean)
        .join('\n\n');

      createFile.mutate(
        {
          parentPageId,
          title: targetName,
          content: bibEntries ? `${bibEntries}\n` : '',
        },
        {
          onSuccess: (created: { id: string }) => {
            navigationCoordinator.openDocument({
              fileId: created.id,
              title: targetName,
              path: targetName,
              content: bibEntries ? `${bibEntries}\n` : '',
            });
            setSearchParams({ file: created.id });
            onClose();
          },
          onSettled: () => {
            setIsExportingBib(false);
          },
        },
      );
    }
  };

  return (
    <div className="flex-1 flex flex-col justify-between">
      <div className="space-y-3 pt-1">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex-1 space-y-1">
            <label className="text-12 font-medium text-foreground">
              BibTeX file name
            </label>
            <Input
              {...registerLibraryBibtex('fileName')}
              aria-label="BibTeX file name"
            placeholder="references.bib"
              className="h-8 text-12 bg-muted/40 rounded-md border-border/60 focus:bg-background"
            />
            {libraryBibtexErrors.fileName && (
              <p className="text-11 text-destructive">{libraryBibtexErrors.fileName.message}</p>
            )}
          </div>
          <div className="flex-1 space-y-1">
            <label className="text-12 font-medium text-foreground">
              Search library
            </label>
            <div className="relative">
              <Search className="size-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" strokeWidth={1.5} />
              <Input
                value={librarySearch}
                onChange={(e) => setLibrarySearch(e.target.value)}
                aria-label="Search library"
            placeholder="Filter papers..."
                className="h-8 text-12 pl-8 bg-muted/40 rounded-md border-border/60 focus:bg-background"
              />
            </div>
          </div>
        </div>

        {/* Library items list with open hairlines */}
        <div className="space-y-1 pt-1">
          <div className="flex items-center justify-between text-11 pb-1.5 px-1 border-b border-border/60 text-muted-foreground font-medium">
            <div className="flex items-center gap-2">
              <Checkbox
                id="select-all"
                checked={
                  libraryItems.length > 0 &&
                  selectedItemIds.size === libraryItems.length
                }
                onCheckedChange={handleToggleSelectAll}
              />
              <label
                htmlFor="select-all"
                className="text-11 font-medium cursor-pointer text-foreground"
              >
                Select all
              </label>
            </div>
            <span>
              {selectedItemIds.size} of {libraryItems.length} selected
            </span>
          </div>

          <div className="max-h-48 overflow-y-auto divide-y divide-border/60 px-1 thin-scrollbar">
            {isLoadingLibrary ? (
              <div className="divide-y divide-border/60">
                {Array.from({ length: 4 }).map((_, idx) => (
                  <div key={idx} className="flex items-center gap-2.5 py-2.5 px-2">
                    <Skeleton className="size-4 rounded-sm shrink-0" />
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <Skeleton className="h-3.5 w-3/4 rounded-sm" />
                      <Skeleton className="h-3 w-1/2 rounded-sm opacity-70" />
                    </div>
                  </div>
                ))}
              </div>
            ) : libraryItems.length === 0 ? (
              <PlaneEmptyState
                isCompact
                variant="citations"
                title="No references found"
                description="Add papers in Library first, then import them here as BibTeX."
              />
            ) : (
              libraryItems.map((item) => {
                const isSelected = selectedItemIds.has(item.id);
                return (
                  <div
                    key={item.id}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isSelected}
                    onClick={() => handleToggleItem(item.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleToggleItem(item.id);
                      }
                    }}
                    className={cn(
                      'flex items-start gap-2.5 py-2 px-1 hover:bg-muted/20 transition-colors cursor-pointer text-12 outline-none focus-visible:ring-1 focus-visible:ring-border rounded-sm',
                      isSelected && 'bg-muted/15',
                    )}
                  >
                    <Checkbox
                      checked={isSelected}
                      onCheckedChange={() => handleToggleItem(item.id)}
                      onClick={(e) => e.stopPropagation()}
                      onKeyDown={(e) => e.stopPropagation()}
                      aria-label={`Select ${item.title || 'Untitled Reference'}`}
                      className="mt-0.5"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-foreground truncate">
                        {item.title || 'Untitled Reference'}
                      </div>
                      <div className="text-11 text-muted-foreground flex items-center gap-2 mt-0.5">
                        {item.citationKey && (
                          <Badge
                            variant="outline"
                            className="text-10 px-1 py-0 h-4 font-mono font-normal"
                          >
                            {item.citationKey}
                          </Badge>
                        )}
                        {item.date && (
                          <span>
                            {typeof item.date === 'string'
                              ? item.date.slice(0, 4)
                              : ''}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-4 border-t border-border mt-4">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onClose}
          className="w-full sm:w-auto h-8 px-4 text-12 font-medium cursor-pointer rounded-md border-border bg-background hover:bg-muted text-foreground shadow-none"
        >
          Cancel
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={selectedItemIds.size === 0 || isExportingBib}
          onClick={handleSubmitLibraryBibtex(handleExportFromLibrary)}
          className="w-full sm:w-auto h-8 px-4 text-12 font-medium cursor-pointer rounded-md bg-primary hover:bg-primary-hover text-primary-foreground shadow-none gap-1.5"
        >
          {isExportingBib && (
            <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" strokeWidth={1.5} />
          )}
          <span>Import references</span>
        </Button>
      </div>
    </div>
  );
}

