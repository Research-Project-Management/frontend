'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import { Button } from '@/shared/components/ui/button';
import {
  useImportFromUserMutation,
  useLibraryCountsQuery,
  useViewItems,
} from '@/features/library/core/coordinator/item-action.coordinator';
import { useCollections } from '@/features/library/core/coordinator/collection.coordinator';
import {
  formatCreatorCompact,
  normalizeAuthors,
} from '@/features/library/core/view-models/library.view-model';
import type { Item } from '@/features/library/types/core.types';
import { ImportPersonalDetailPane } from '@/features/library/subsystems/ingestion/ui/import-personal/ImportPersonalDetailPane';
import {
  ImportPersonalListPane,
  type ImportPersonalSortBy,
  type IndexedPersonalItemMeta,
} from '@/features/library/subsystems/ingestion/ui/import-personal/ImportPersonalListPane';
import { ImportPersonalSidebar } from '@/features/library/subsystems/ingestion/ui/import-personal/ImportPersonalSidebar';
import { getCanonicalSpaceId, isProjectSpaceId } from '@/shared/lib/space-scope';

interface ImportPersonalModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  spaceId: string;
  projectName: string;
  existingTitles?: string[];
  onSuccess?: () => void;
}

export default function ImportPersonalModal({
  open,
  onOpenChange,
  spaceId,
  projectName,
  existingTitles = [],
  onSuccess,
}: ImportPersonalModalProps) {
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedScope, setSelectedScope] = useState<string>('all');
  const [sortBy, setSortBy] = useState<ImportPersonalSortBy>('default');
  const [pageLimit, setPageLimit] = useState<number>(200);
  const [activeItemId, setActiveItemId] = useState<string | null>(null);
  const [selectedIdsSet, setSelectedIdsSet] = useState<Set<string>>(
    () => new Set(),
  );
  const searchInputRef = useRef<HTMLInputElement>(null);

  const modalSessionKey = `${open ? 'open' : 'closed'}:${spaceId}`;
  const [prevSessionKey, setPrevSessionKey] = useState(modalSessionKey);
  if (prevSessionKey !== modalSessionKey) {
    const prevSpaceId = prevSessionKey.slice(prevSessionKey.indexOf(':') + 1);
    setPrevSessionKey(modalSessionKey);
    if (!open || prevSpaceId !== spaceId) {
      setSearch('');
      setDebouncedSearch('');
      setSelectedScope('all');
      setSortBy('default');
      setPageLimit(200);
      setActiveItemId(null);
      setSelectedIdsSet(new Set());
    }
  }

  useEffect(() => {
    if (!open) return undefined;
    const focusTimer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(focusTimer);
  }, [open]);

  const handleSearchChange = useCallback((nextSearch: string) => {
    setSearch(nextSearch);
    setPageLimit(200);
    if (!nextSearch.trim()) {
      setDebouncedSearch('');
    }
  }, []);

  const handleSelectScope = useCallback((scope: string) => {
    setSelectedScope(scope);
    setPageLimit(200);
  }, []);

  useEffect(() => {
    const trimmed = search.trim();
    if (!trimmed) return undefined;
    const timer = window.setTimeout(() => setDebouncedSearch(trimmed), 200);
    return () => window.clearTimeout(timer);
  }, [search]);

  const personalSpaceId = getCanonicalSpaceId() || '';
  const { collections: personalCollections } = useCollections(personalSpaceId);
  const { data: userLibraryCounts } = useLibraryCountsQuery(personalSpaceId);

  const activeView = selectedScope === 'unfiled' ? 'unfiled' : 'all';
  const activeCollectionId =
    selectedScope !== 'all' && selectedScope !== 'unfiled'
      ? selectedScope
      : undefined;
  const trimmedSearch = search.trim();
  const isAwaitingInitialDebounce = Boolean(trimmedSearch) && !debouncedSearch.trim();
  const effectiveSearch = trimmedSearch ? debouncedSearch.trim() || undefined : undefined;

  const { data, isLoading, isFetching } = useViewItems(personalSpaceId, activeView, {
    enabled: open && !isAwaitingInitialDebounce,
    limit: pageLimit,
    search: effectiveSearch,
    collectionId: activeCollectionId,
    checkInProjectId: isProjectSpaceId(spaceId) ? spaceId : undefined,
  });

  const rawItems: Item[] = useMemo(() => data?.items ?? [], [data?.items]);
  const totalAvailable = data?.total ?? rawItems.length;
  const hasMore = Boolean(data?.hasNextPage) || totalAvailable > rawItems.length;
  const remainingCount = Math.max(0, totalAvailable - rawItems.length);

  const collectionCounts = useMemo(() => {
    const counts: Record<string, number> = {
      all: userLibraryCounts?.total ?? data?.total ?? rawItems.length,
      unfiled: userLibraryCounts?.unfiled ?? 0,
    };
    for (const col of personalCollections) {
      counts[col.id] = col.itemCount ?? 0;
    }
    return counts;
  }, [
    userLibraryCounts?.total,
    userLibraryCounts?.unfiled,
    data?.total,
    rawItems.length,
    personalCollections,
  ]);

  const existingSet = useMemo(
    () => new Set(existingTitles.map((t) => t.toLowerCase().trim())),
    [existingTitles],
  );

  const indexedMeta = useMemo(() => {
    const map = new Map<string, IndexedPersonalItemMeta>();
    for (const it of rawItems) {
      const titleLower = (it.title || '').toLowerCase().trim();
      const authorText = formatCreatorCompact(normalizeAuthors(it));
      const isAlreadyInProject =
        (it as Item & { alreadyInProject?: boolean }).alreadyInProject === true ||
        (Boolean(titleLower) && existingSet.has(titleLower));
      map.set(it.id, { titleLower, authorText, isAlreadyInProject });
    }
    return map;
  }, [rawItems, existingSet]);

  const sortedItems = useMemo(() => {
    if (sortBy === 'default') return rawItems;
    const copy = [...rawItems];
    if (sortBy === 'year-desc') {
      return copy.sort((a, b) => (Number(b.year) || 0) - (Number(a.year) || 0));
    }
    if (sortBy === 'year-asc') {
      return copy.sort((a, b) => (Number(a.year) || 0) - (Number(b.year) || 0));
    }
    if (sortBy === 'title-asc') {
      return copy.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    }
    return copy.sort((a, b) => {
      const aAuthor = indexedMeta.get(a.id)?.authorText || '';
      const bAuthor = indexedMeta.get(b.id)?.authorText || '';
      return aAuthor.localeCompare(bAuthor);
    });
  }, [rawItems, sortBy, indexedMeta]);

  const activeItem = useMemo(
    () => sortedItems.find((i) => i.id === activeItemId) ?? sortedItems[0] ?? null,
    [sortedItems, activeItemId],
  );
  const effectiveActiveItemId = activeItem?.id ?? null;

  const selectableItems = useMemo(
    () => sortedItems.filter((it) => !indexedMeta.get(it.id)?.isAlreadyInProject),
    [sortedItems, indexedMeta],
  );

  const isAllSelectableSelected = useMemo(
    () =>
      selectableItems.length > 0 &&
      selectableItems.every((it) => selectedIdsSet.has(it.id)),
    [selectableItems, selectedIdsSet],
  );

  const effectiveSelectedIds = useMemo<string[]>(() => {
    if (selectedIdsSet.size > 0) {
      return Array.from(selectedIdsSet);
    }
    if (activeItem && !indexedMeta.get(activeItem.id)?.isAlreadyInProject) {
      return [activeItem.id];
    }
    return [];
  }, [selectedIdsSet, activeItem, indexedMeta]);

  const toggleSelectAll = useCallback(() => {
    if (isAllSelectableSelected) {
      const viewIds = new Set(selectableItems.map((it) => it.id));
      setSelectedIdsSet((prev) => {
        const next = new Set<string>();
        prev.forEach((id) => {
          if (!viewIds.has(id)) next.add(id);
        });
        return next;
      });
    } else {
      setSelectedIdsSet((prev) => {
        const next = new Set(prev);
        for (const it of selectableItems) next.add(it.id);
        return next;
      });
    }
  }, [isAllSelectableSelected, selectableItems]);

  const toggleCheck = useCallback((id: string, isAlreadyInProject: boolean) => {
    setActiveItemId(id);
    if (isAlreadyInProject) return;
    setSelectedIdsSet((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const importMutation = useImportFromUserMutation(spaceId);
  const isImporting = importMutation.isPending;

  const commitImport = useCallback(
    async (idsToImport: string[]) => {
      if (idsToImport.length === 0 || !spaceId || isImporting) return;
      let importedCount = idsToImport.length;
      try {
        const res = await importMutation.mutateAsync(idsToImport);
        importedCount = res.importedCount ?? idsToImport.length;
      } catch (err: unknown) {
        toast.error('Failed to add references', {
          description: err instanceof Error ? err.message : String(err),
          id: 'import-personal-refs',
        });
        return;
      }
      toast.success(
        `Added ${importedCount} reference${importedCount === 1 ? '' : 's'} to ${projectName}`,
        { id: 'import-user-refs' },
      );
      setSelectedIdsSet(new Set());
      onSuccess?.();
      onOpenChange(false);
    },
    [spaceId, isImporting, importMutation, projectName, onSuccess, onOpenChange],
  );

  const handleQuickImportItem = useCallback(
    (item: Item, isAlreadyInProject: boolean) => {
      setActiveItemId(item.id);
      if (isAlreadyInProject) return;
      const ids =
        selectedIdsSet.size > 0 && selectedIdsSet.has(item.id)
          ? Array.from(selectedIdsSet)
          : [item.id];
      void commitImport(ids);
    },
    [selectedIdsSet, commitImport],
  );

  const handleSearchKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (sortedItems.length === 0) return;
      const currentIdx = sortedItems.findIndex((i) => i.id === effectiveActiveItemId);
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        const nextIdx = currentIdx < sortedItems.length - 1 ? currentIdx + 1 : 0;
        setActiveItemId(sortedItems[nextIdx].id);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const prevIdx = currentIdx > 0 ? currentIdx - 1 : sortedItems.length - 1;
        setActiveItemId(sortedItems[prevIdx].id);
      } else if (e.key === 'Enter' && effectiveSelectedIds.length > 0) {
        e.preventDefault();
        void commitImport(effectiveSelectedIds);
      }
    },
    [sortedItems, effectiveActiveItemId, effectiveSelectedIds, commitImport],
  );

  const selectionCount = effectiveSelectedIds.length;
  const isSubmitDisabled = selectionCount === 0 || isImporting || !spaceId;

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (isImporting) return;
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="w-[calc(100vw-1.5rem)] sm:max-w-[1200px] h-[min(720px,90dvh)] max-h-[90dvh] p-0 gap-0 overflow-hidden rounded-lg border border-border bg-background flex flex-col select-none"
      >
        {/* Header — synchronized with CitationModal ("Add from Library") */}
        <div className="px-4 sm:px-5 pt-4 pb-3 border-b border-border flex items-center justify-between shrink-0 bg-background">
          <DialogTitle className="text-sm font-semibold text-foreground tracking-tight">
            Add from My Library
          </DialogTitle>
          <DialogDescription className="sr-only">
            Select references from your personal library to add to {projectName}.
          </DialogDescription>

          <DialogClose asChild>
            <Button variant="ghost"
              type="button"
              disabled={isImporting}
              className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent hover:bg-muted size-7 flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-border relative after:absolute after:-inset-1.5 after:content-['']"
              aria-label="Close"
            >
              <X className="size-4" />
            </Button>
          </DialogClose>
        </div>

        {/* 3-Pane Body: Collections Sidebar + Search/Card Stream + Reference Detail Preview */}
        <div className="flex-1 min-h-0 flex flex-col sm:flex-row overflow-hidden bg-background">
          <ImportPersonalSidebar
            selectedScope={selectedScope}
            onSelectScope={handleSelectScope}
            collections={personalCollections}
            collectionCounts={collectionCounts}
          />

          <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden bg-background">
            <ImportPersonalListPane
              search={search}
              onSearchChange={handleSearchChange}
              onKeyDown={handleSearchKeyDown}
              searchInputRef={searchInputRef}
              isLoading={isLoading}
              items={sortedItems}
              indexedMeta={indexedMeta}
              activeItemId={activeItem?.id ?? null}
              selectedIdsSet={selectedIdsSet}
              selectableCount={selectableItems.length}
              isAllSelectableSelected={isAllSelectableSelected}
              sortBy={sortBy}
              onSortChange={setSortBy}
              onToggleSelectAll={toggleSelectAll}
              onFocusItem={(item) => setActiveItemId(item.id)}
              onToggleCheck={toggleCheck}
              onQuickImportItem={handleQuickImportItem}
              hasMore={hasMore}
              isLoadingMore={isFetching && rawItems.length > 0}
              remainingCount={remainingCount}
              onLoadMore={() => setPageLimit((prev) => prev + 200)}
            />
          </div>

          <ImportPersonalDetailPane item={activeItem} />
        </div>

        {/* Footer — synchronized with CitationModal */}
        <div className="px-5 py-3 border-t border-border flex items-center justify-end gap-2 shrink-0 bg-background">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isImporting}
            onClick={() => onOpenChange(false)}
            className="h-8 px-3 text-xs cursor-pointer rounded-md border-border bg-background hover:bg-muted text-foreground"
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="default"
            size="sm"
            disabled={isSubmitDisabled}
            onClick={() => {
              void commitImport(effectiveSelectedIds);
            }}
            className="h-8 px-4 text-xs font-medium rounded-md bg-primary hover:bg-primary-hover text-primary-foreground cursor-pointer disabled:opacity-50 gap-1.5"
          >
            {isImporting && (
              <Loader2 className="size-3.5 animate-spin shrink-0 motion-reduce:animate-none" />
            )}
            <span>
              {isImporting
                ? 'Adding...'
                : selectionCount > 1
                  ? `Add ${selectionCount} to Library`
                  : 'Add to Library'}
            </span>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
