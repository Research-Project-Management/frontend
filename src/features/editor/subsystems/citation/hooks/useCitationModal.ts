/**
 * useCitationModal.ts
 *
 * Deep cockpit hook for CitationModal:
 * - Resolves Personal Space ('user' library, 'personal' / userId space) vs Project Space via useEditorScope.
 * - Delegates `.bib` mutations to `useBibMutationActions` for Yjs-safe, cache-miss-safe reconciliation.
 */

import type React from 'react';
import { useState, useMemo, useEffect, useRef, useCallback, useDeferredValue } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useElementVirtualizer } from '@/features/editor/core';
import { filesQuery } from '@/features/editor/core/queries/document.queries';
import { resolveCurrentSessionCapability } from '@/features/editor/core/store/editor.store';
import { isEffectiveSessionReadOnly } from '@/features/editor/domain/permissions/editing-capability.policy';
import { useEditorCitations } from './useCitation';
import { useBibMutationActions } from './useBibMutationActions';
import { latexSymbolsIndex } from '@/features/editor/domain/latex/latex-symbols-index';
import {
  extractCitationKeys,
  formatCitationSnippet,
} from '../model/formatter';
import {
  CitationSpecs,
  mergeCitationSources,
  mapServerBibDtos,
  mergeUniqueBibEntries,
  type CitationStyle,
  type CitationPredicate,
} from '../model/citation-specs';
import { validateIdentifier } from '../model/schema';
import {
  buildRetractedCitationMap,
  type RetractedItemInfo,
} from '../model/retraction';
import type { BibEntry } from '@/features/editor/domain/latex/bib-parser';
import { pagesService } from '@/features/editor/core/sdk';
import { useCollections } from '@/features/library/sdk/queries/collections.queries';
import { useRetractedItems } from '@/features/library/subsystems/curation/sdk/curation.queries';
import {
  editorCommandBus,
  getActiveEditorEngine,
  useEditorScope,
  usePageStore,
} from '@/features/editor/core';
import { extractDocumentContentString } from '@/features/editor/domain/types/core.types';
import { resolveCitationScope } from '../model/scope';
import {
  buildCollectionTree,
  indexCollectionNodes,
  entryMatchesCollection,
  type CollectionNode,
} from '../model/collection-tree';

export type { CollectionNode, CitationStyle, CitationPredicate };
export { CitationSpecs };

export interface UseCitationPickerStateOptions {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items?: BibEntry[];
  onSelectCitation?: (snippet: string, citeKey: string, entry?: BibEntry) => void;
  projectId?: string;
  initialQuery?: string;
  initialKey?: string;
  citedKeys?: string[];
  targetBibFile?: string;
}

export function useCitationPickerState({
  open,
  onOpenChange,
  items: propsItems,
  onSelectCitation,
  projectId: propsProjectId,
  initialQuery = '',
  initialKey = '',
  citedKeys: propsCitedKeys,
  targetBibFile,
}: UseCitationPickerStateOptions) {
  const editorScope = useEditorScope({ projectId: propsProjectId });
  const rootId = editorScope.rootPageId;

  const { spaceId: effectiveProjectId, libraryScope } = useMemo(
    () =>
      resolveCitationScope({
        spaceType: editorScope.spaceKind,
        propProjectId: propsProjectId,
        storeProjectId: editorScope.projectId || undefined,
        storeSpaceId: editorScope.spaceId || undefined,
        pageId: rootId || undefined,
      }),
    [
      editorScope.spaceKind,
      editorScope.projectId,
      editorScope.spaceId,
      propsProjectId,
      rootId,
    ],
  );

  const [search, setSearch] = useState('');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [sortBy, setSortBy] = useState<'default' | 'year-desc' | 'year-asc' | 'title-asc' | 'author-asc'>('default');
  const [selectedNav, setSelectedNav] = useState<string>('library');
  const [serverItems, setServerItems] = useState<BibEntry[]>([]);
  const [isSearchingServer, setIsSearchingServer] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const { data: projectFiles = [] } = useQuery({
    ...filesQuery(rootId),
    enabled: Boolean(rootId) && open,
  });

  const { libraryItems } = useEditorCitations({
    projectId: propsProjectId,
    pageId: rootId || undefined,
    enabled: open,
  });

  const { collections: serverCollections } = useCollections({
    spaceId: libraryScope,
    enabled: open,
  });

  const fallbackActiveContent = usePageStore((s) =>
    extractDocumentContentString(s.activeFilePage?.content ?? s.currentPage?.content),
  );

  const citedKeys = useMemo(() => {
    if (propsCitedKeys && propsCitedKeys.length > 0) return propsCitedKeys;
    if (!open) return [];
    const engineContent = getActiveEditorEngine()?.getContent();
    if (engineContent) return extractCitationKeys(engineContent);
    return extractCitationKeys(fallbackActiveContent);
  }, [propsCitedKeys, open, fallbackActiveContent]);

  const citedKeysSet = useMemo(
    () => new Set(citedKeys.map((k) => k.toLowerCase())),
    [citedKeys],
  );

  const localBaseItems = useMemo<BibEntry[]>(() => {
    if (propsItems && propsItems.length > 0) return propsItems;
    return mergeCitationSources(latexSymbolsIndex.getCitations(''), libraryItems);
  }, [propsItems, libraryItems]);

  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setSearch(initialQuery || '');
      setSelectedKey(initialKey || null);
      setSelectedKeys(new Set());
      setSelectedNav('library');
      setServerItems([]);
    });
    const rafId = requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [open, initialQuery, initialKey]);

  useEffect(() => {
    if (!effectiveProjectId || !open || search.trim().length < 2) {
      let cancelled = false;
      queueMicrotask(() => {
        if (!cancelled) setServerItems([]);
      });
      return () => {
        cancelled = true;
      };
    }

    let active = true;
    const timer = setTimeout(async () => {
      setIsSearchingServer(true);
      let res: Awaited<ReturnType<typeof pagesService.citations.list>> | null = null;
      try {
        res = await pagesService.citations.list(
          effectiveProjectId,
          search.trim(),
          25,
          rootId || undefined,
        );
      } catch (_err) {
        res = null;
      }
      if (active) {
        if (Array.isArray(res?.items)) {
          const mapped = mapServerBibDtos(res.items);
          setServerItems((prev) => mergeUniqueBibEntries(mapped, prev));
        }
        setIsSearchingServer(false);
      }
    }, 300);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [open, effectiveProjectId, rootId, search]);

  const allMergedItems = useMemo(
    () => mergeUniqueBibEntries(localBaseItems, serverItems),
    [localBaseItems, serverItems],
  );

  const { data: retractedItems } = useRetractedItems(libraryScope, open);
  const retractedMap = useMemo(
    () => buildRetractedCitationMap(allMergedItems, retractedItems),
    [allMergedItems, retractedItems],
  );
  const [pendingRetracted, setPendingRetracted] = useState<{
    entry: BibEntry;
    info: RetractedItemInfo;
  } | null>(null);

  const collectionTree = useMemo<CollectionNode[]>(
    () => buildCollectionTree(serverCollections),
    [serverCollections],
  );
  const collectionNodeMap = useMemo(
    () => indexCollectionNodes(collectionTree),
    [collectionTree],
  );

  const navSpecMap = useMemo<Record<string, CitationPredicate>>(() => {
    const specs: Record<string, CitationPredicate> = {
      all: CitationSpecs.all(),
      library: CitationSpecs.isLibrarySource(),
      bib: CitationSpecs.isBibSource(),
      cited: CitationSpecs.isCitedInDoc(citedKeysSet),
    };
    for (const [id, node] of collectionNodeMap.entries()) {
      specs[id] = (entry) => entryMatchesCollection(entry, node);
    }
    return specs;
  }, [citedKeysSet, collectionNodeMap]);

  const navCounts = useMemo(() => {
    let libraryCount = 0;
    let bibCount = 0;
    let citedCount = 0;
    const directEntriesByCollection = new Map<string, Set<string>>();

    const isLibrary = CitationSpecs.isLibrarySource();
    const isBib = CitationSpecs.isBibSource();
    for (const entry of allMergedItems) {
      if (isLibrary(entry)) libraryCount++;
      if (isBib(entry)) bibCount++;
      if (citedKeysSet.has(entry.key)) citedCount++;
      const colIds = entry.collectionIds ?? (entry.collectionId ? [entry.collectionId] : null);
      if (colIds) {
        for (const cid of colIds) {
          let set = directEntriesByCollection.get(cid);
          if (!set) {
            set = new Set<string>();
            directEntriesByCollection.set(cid, set);
          }
          set.add(entry.key);
        }
      }
    }

    const counts: Record<string, number> = {
      all: allMergedItems.length,
      library: libraryCount,
      bib: bibCount,
      cited: citedCount,
    };

    interface CollectionTreeLike {
      id: string;
      children?: readonly CollectionTreeLike[];
    }
    const aggregateNode = (node: CollectionTreeLike): Set<string> => {
      const merged = new Set<string>(directEntriesByCollection.get(node.id));
      if (node.children) {
        for (const child of node.children) {
          for (const key of aggregateNode(child)) {
            merged.add(key);
          }
        }
      }
      counts[node.id] = merged.size;
      return merged;
    };

    for (const root of collectionTree) {
      aggregateNode(root);
    }
    return counts;
  }, [allMergedItems, citedKeysSet, collectionTree]);

  const navFilteredItems = useMemo(() => {
    const spec = navSpecMap[selectedNav];
    return spec ? allMergedItems.filter(spec) : allMergedItems;
  }, [allMergedItems, selectedNav, navSpecMap]);

  const deferredSearch = useDeferredValue(search);

  const filteredItems = useMemo(() => {
    const querySpec = CitationSpecs.matchesQuery(deferredSearch);
    const items = navFilteredItems.filter(querySpec);
    if (sortBy === 'year-desc') {
      return [...items].sort((a, b) => (Number(b.year) || 0) - (Number(a.year) || 0));
    }
    if (sortBy === 'year-asc') {
      return [...items].sort((a, b) => (Number(a.year) || 0) - (Number(b.year) || 0));
    }
    if (sortBy === 'title-asc') {
      return [...items].sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    }
    if (sortBy === 'author-asc') {
      return [...items].sort((a, b) =>
        (a.authors?.[0] || a.author || '').localeCompare(b.authors?.[0] || b.author || ''),
      );
    }
    return items;
  }, [navFilteredItems, deferredSearch, sortBy]);

  const effectiveSelectedKey = useMemo(() => {
    if (filteredItems.length === 0) return null;
    const exists =
      selectedKey !== null &&
      filteredItems.some((item) => item.key.toLowerCase() === selectedKey.toLowerCase());
    return exists ? selectedKey : filteredItems[0].key;
  }, [filteredItems, selectedKey]);

  const selectedEntry = useMemo(() => {
    if (!effectiveSelectedKey) return filteredItems[0] || null;
    return (
      allMergedItems.find(
        (item) => item.key.toLowerCase() === effectiveSelectedKey.toLowerCase(),
      ) ||
      filteredItems[0] ||
      null
    );
  }, [allMergedItems, filteredItems, effectiveSelectedKey]);

  const isIdentifier = useMemo(() => validateIdentifier(search).isIdentifier, [search]);

  const onResolvedEntry = useCallback((newEntry: BibEntry) => {
    setServerItems((prev) => mergeUniqueBibEntries([newEntry], prev));
    setSelectedKey(newEntry.key);
  }, []);

  const {
    isResolving,
    isAddingToBib,
    isSyncingCollection,
    ensureBibtexInProject,
    commitAddEntriesToBib,
    handleResolveIdentifier,
    handleSyncCollection,
  } = useBibMutationActions({
    effectiveProjectId,
    rootId,
    targetBibFile,
    libraryItems,
    projectFiles,
    search,
    onOpenChange,
    onResolvedEntry,
  });

  const toggleSelectKey = useCallback((key: string) => {
    const lower = key.toLowerCase();
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(lower)) next.delete(lower);
      else next.add(lower);
      return next;
    });
    setSelectedKey(key);
  }, []);

  const insertCitation = useCallback(
    (entriesToInsert: BibEntry | BibEntry[]) => {
      const list = Array.isArray(entriesToInsert) ? entriesToInsert : [entriesToInsert];
      if (list.length === 0) return;

      const keysString = list.map((e) => e.key).join(', ');
      const snippet = formatCitationSnippet(keysString);

      if (onSelectCitation) {
        onSelectCitation(snippet, list[0].key, list[0]);
      } else {
        const engine = getActiveEditorEngine();
        if (isEffectiveSessionReadOnly(resolveCurrentSessionCapability()) || engine?.isReadOnly?.()) {
          onOpenChange(false);
          return;
        }
        if (engine) {
          engine.insertText(snippet);
          engine.focus();
        } else {
          editorCommandBus.dispatch({ type: 'editor:insert-text', text: snippet });
          editorCommandBus.dispatch({ type: 'editor:focus' });
        }

        for (const entry of list) {
          if (entry.source === 'library' || entry.sourceFile === 'workspace-library') {
            void ensureBibtexInProject(entry);
          }
        }
      }

      onOpenChange(false);
    },
    [onSelectCitation, onOpenChange, ensureBibtexInProject],
  );

  const selectedEntries = useMemo<BibEntry[]>(() => {
    if (selectedKeys.size > 0) {
      return filteredItems.filter((item) => selectedKeys.has(item.key.toLowerCase()));
    }
    return selectedEntry ? [selectedEntry] : [];
  }, [selectedKeys, filteredItems, selectedEntry]);

  const handleAddToBib = useCallback(() => {
    if (selectedEntries.length === 0 || isAddingToBib || !effectiveProjectId) return;
    const retracted = selectedEntries.find((e) => retractedMap.has(e.key));
    if (retracted) {
      setPendingRetracted({ entry: retracted, info: retractedMap.get(retracted.key)! });
      return;
    }
    void commitAddEntriesToBib(selectedEntries);
  }, [commitAddEntriesToBib, effectiveProjectId, isAddingToBib, retractedMap, selectedEntries]);

  const handleSelectItem = useCallback(
    (entry: BibEntry) => {
      setSelectedKey(entry.key);
      const info = retractedMap.get(entry.key);
      if (info) {
        setPendingRetracted({ entry, info });
        return;
      }
      if (onSelectCitation) {
        insertCitation(entry);
        return;
      }
      const entriesToAdd =
        selectedKeys.size > 0 && selectedKeys.has(entry.key.toLowerCase())
          ? selectedEntries
          : [entry];
      const retractedInSelection = entriesToAdd.find((e) => retractedMap.has(e.key));
      if (retractedInSelection) {
        setPendingRetracted({
          entry: retractedInSelection,
          info: retractedMap.get(retractedInSelection.key)!,
        });
        return;
      }
      void commitAddEntriesToBib(entriesToAdd);
    },
    [commitAddEntriesToBib, insertCitation, onSelectCitation, retractedMap, selectedEntries, selectedKeys],
  );

  const handleSelectCard = useCallback(
    (entry: BibEntry, e?: React.MouseEvent) => {
      if (e && (e.metaKey || e.ctrlKey)) {
        toggleSelectKey(entry.key);
        return;
      }
      setSelectedKey(entry.key);
    },
    [toggleSelectKey],
  );

  const isLargeCardsList = filteredItems.length >= 25;
  const cardsVirtualizer = useElementVirtualizer({
    count: filteredItems.length,
    getScrollElement: () => listRef.current,
    estimateSize: () => 85,
    overscan: 5,
    enabled: isLargeCardsList,
  });

  const scrollToIndex = (index: number) => {
    if (!listRef.current) return;
    const el = listRef.current.querySelector<HTMLElement>(`[data-index="${index}"]`);
    if (el) el.scrollIntoView({ block: 'nearest' });
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const currIndex = filteredItems.findIndex(
        (it) => it.key.toLowerCase() === effectiveSelectedKey?.toLowerCase(),
      );
      const nextIndex = Math.min(currIndex + 1, Math.max(filteredItems.length - 1, 0));
      if (filteredItems[nextIndex]) {
        setSelectedKey(filteredItems[nextIndex].key);
        scrollToIndex(nextIndex);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const currIndex = filteredItems.findIndex(
        (it) => it.key.toLowerCase() === effectiveSelectedKey?.toLowerCase(),
      );
      const prevIndex = Math.max(currIndex - 1, 0);
      if (filteredItems[prevIndex]) {
        setSelectedKey(filteredItems[prevIndex].key);
        scrollToIndex(prevIndex);
      }
    } else if (e.key === 'Enter') {
      if (onSelectCitation) {
        if (selectedEntry) {
          e.preventDefault();
          handleSelectItem(selectedEntry);
        }
      } else if (selectedEntries.length > 0) {
        e.preventDefault();
        handleAddToBib();
      }
    }
  };

  return {
    effectiveProjectId,
    rootId,
    search,
    setSearch,
    selectedKey: effectiveSelectedKey,
    selectedKeys,
    selectedEntries,
    toggleSelectKey,
    sortBy,
    setSortBy,
    selectedNav,
    setSelectedNav,
    isSearchingServer,
    isResolving,
    isAddingToBib,
    isSyncingCollection,
    searchInputRef,
    listRef,
    citedKeysSet,
    collectionTree,
    navCounts,
    filteredItems,
    selectedEntry,
    isIdentifier,
    pendingRetracted,
    setPendingRetracted,
    isLargeCardsList,
    cardsVirtualizer,
    handleSelectItem,
    handleSelectCard,
    handleKeyDown,
    handleResolveIdentifier,
    handleAddToBib,
    commitAddEntriesToBib,
    handleSyncCollection,
    insertCitation,
  };
}
