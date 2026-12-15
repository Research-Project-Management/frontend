'use client';

/**
 * useCitationServerSearch.ts
 *
 * Encapsulates debounced server-side `.bib` search (with offset pagination)
 * and Library FTS search for CitationModal.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDebounce } from '@/shared/hooks/use-debounce';
import { pagesService } from '@/features/editor/core/sdk';
import type { BibEntry } from '@/features/editor/domain/latex/bib-parser';
import { useViewItems } from '@/features/library/sdk/queries/catalog.queries';
import { mapServerBibDtos, mergeUniqueBibEntries } from '../model/citation-specs';

const SERVER_BIB_PAGE_SIZE = 100;

export interface UseCitationServerSearchOptions {
  open: boolean;
  effectiveProjectId: string;
  libraryScope: string;
  rootId: string;
  search: string;
  selectedNav: string;
}

export function useCitationServerSearch({
  open,
  effectiveProjectId,
  libraryScope,
  rootId,
  search,
  selectedNav,
}: UseCitationServerSearchOptions) {
  const [serverItems, setServerItems] = useState<BibEntry[]>([]);
  const [serverBibTotal, setServerBibTotal] = useState(0);
  const [serverBibOffset, setServerBibOffset] = useState(0);
  const [isSearchingBibServer, setIsSearchingBibServer] = useState(false);
  const [isLoadingMoreServer, setIsLoadingMoreServer] = useState(false);

  const trimmedSearch = search.trim();
  const debouncedTrimmedSearch = useDebounce(trimmedSearch, 300);
  const debouncedServerSearch =
    trimmedSearch.length >= 2 && debouncedTrimmedSearch.length >= 2
      ? debouncedTrimmedSearch
      : '';

  const latestSearchQueryRef = useRef(trimmedSearch);
  useEffect(() => {
    latestSearchQueryRef.current = trimmedSearch;
  }, [trimmedSearch]);

  const { data: librarySearchData, isFetching: isSearchingLibraryServer } =
    useViewItems(libraryScope, 'all', {
      search: debouncedServerSearch,
      limit: SERVER_BIB_PAGE_SIZE,
      enabled: open && debouncedServerSearch.length >= 2,
    });

  const searchedLibraryItems = useMemo(
    () =>
      debouncedServerSearch.length >= 2 ? (librarySearchData?.items ?? []) : [],
    [debouncedServerSearch.length, librarySearchData?.items],
  );

  const resetServerSearch = useCallback(() => {
    setServerItems([]);
    setServerBibTotal(0);
    setServerBibOffset(0);
    setIsSearchingBibServer(false);
    setIsLoadingMoreServer(false);
  }, []);

  const appendResolvedEntry = useCallback((entry: BibEntry) => {
    setServerItems((prev) => mergeUniqueBibEntries([entry], prev));
  }, []);

  useEffect(() => {
    if (!effectiveProjectId || !open || trimmedSearch.length < 2) {
      let cancelled = false;
      queueMicrotask(() => {
        if (!cancelled) resetServerSearch();
      });
      return () => {
        cancelled = true;
      };
    }

    if (debouncedServerSearch.length < 2) {
      return undefined;
    }

    let active = true;
    queueMicrotask(() => {
      if (active) setIsSearchingBibServer(true);
    });

    void pagesService.citations
      .list(
        effectiveProjectId,
        debouncedServerSearch,
        SERVER_BIB_PAGE_SIZE,
        rootId || undefined,
        0,
      )
      .then((res) => {
        if (!active) return;
        const mapped = Array.isArray(res?.items) ? mapServerBibDtos(res.items) : [];
        setServerItems(mapped);
        setServerBibTotal(res?.total ?? mapped.length);
        setServerBibOffset(mapped.length);
        setIsSearchingBibServer(false);
      })
      .catch((_err: unknown) => {
        // Fall back cleanly to locally indexed results if server `.bib` search fails
        if (active) {
          setServerItems([]);
          setServerBibTotal(0);
          setServerBibOffset(0);
          setIsSearchingBibServer(false);
        }
      });

    return () => {
      active = false;
    };
  }, [
    open,
    effectiveProjectId,
    rootId,
    trimmedSearch,
    debouncedServerSearch,
    resetServerSearch,
  ]);

  const hasMoreServerResults =
    open &&
    Boolean(effectiveProjectId) &&
    (selectedNav === 'all' || selectedNav === 'bib') &&
    trimmedSearch.length >= 2 &&
    debouncedServerSearch === trimmedSearch &&
    serverBibOffset < serverBibTotal;

  const handleLoadMoreServerResults = useCallback(async () => {
    const activeQuery = trimmedSearch;
    if (
      !effectiveProjectId ||
      !open ||
      activeQuery.length < 2 ||
      isLoadingMoreServer ||
      serverBibOffset >= serverBibTotal
    ) {
      return;
    }

    setIsLoadingMoreServer(true);
    let res: Awaited<ReturnType<typeof pagesService.citations.list>> | null = null;
    try {
      res = await pagesService.citations.list(
        effectiveProjectId,
        activeQuery,
        SERVER_BIB_PAGE_SIZE,
        rootId || undefined,
        serverBibOffset,
      );
    } catch (_err: unknown) {
      // Keep already-loaded citation items intact if loading additional pages fails
      res = null;
    }

    if (res && latestSearchQueryRef.current === activeQuery) {
      const mapped = Array.isArray(res.items) ? mapServerBibDtos(res.items) : [];
      setServerItems((prev) => mergeUniqueBibEntries(prev, mapped));
      setServerBibTotal(res.total ?? serverBibOffset + mapped.length);
      setServerBibOffset((prevOffset) => prevOffset + mapped.length);
    }
    setIsLoadingMoreServer(false);
  }, [
    effectiveProjectId,
    isLoadingMoreServer,
    open,
    rootId,
    serverBibOffset,
    serverBibTotal,
    trimmedSearch,
  ]);

  return {
    serverItems,
    searchedLibraryItems,
    debouncedServerSearch,
    isSearchingBibServer,
    isSearchingLibraryServer,
    isLoadingMoreServer,
    hasMoreServerResults,
    resetServerSearch,
    appendResolvedEntry,
    handleLoadMoreServerResults,
  };
}
