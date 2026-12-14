'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  SEARCH_PROVIDER_TIMEOUT_MS,
  SPACE_SEARCH_GC_TIME,
  SPACE_SEARCH_STALE_TIME,
  spaceSearchKeys,
  withProviderTimeout,
} from './search.cache';
import { defaultSearchRegistry, type SearchProviderRegistry } from './search.strategies';
import type {
  SearchCategoryGroup,
  SearchQueryContext,
  SearchSpace,
  SearchTabId,
} from './search.types';

const MAX_PER_CATEGORY_ALL = 5;
const MAX_PER_CATEGORY_TAB = 20;
const DEBOUNCE_MS = 180;

export interface UseSpaceSearchOptions {
  open: boolean;
  space: SearchSpace;
  registry?: SearchProviderRegistry;
}

export function useSpaceSearch({
  open,
  space,
  registry = defaultSearchRegistry,
}: UseSpaceSearchOptions) {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [activeTab, setActiveTab] = useState<SearchTabId>('all');

  useEffect(() => {
    const trimmed = query.trim();
    const timer = window.setTimeout(
      () => setDebouncedQuery(trimmed),
      trimmed ? DEBOUNCE_MS : 0,
    );
    return () => window.clearTimeout(timer);
  }, [query]);

  const tabs = useMemo(() => registry.getTabsForSpace(space), [registry, space]);

  const reset = useCallback(() => {
    setQuery('');
    setDebouncedQuery('');
    setActiveTab('all');
  }, []);

  const spaceKey = space.kind === 'project' ? space.projectId : 'personal';

  useEffect(() => {
    setActiveTab('all');
  }, [spaceKey]);
  const hasQuery = debouncedQuery.length > 0;

  const { data: groups = [], isFetching } = useQuery<SearchCategoryGroup[]>({
    queryKey: spaceSearchKeys.query(spaceKey, activeTab, debouncedQuery),
    enabled: open && hasQuery,
    staleTime: SPACE_SEARCH_STALE_TIME,
    gcTime: SPACE_SEARCH_GC_TIME,
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      const limit =
        activeTab === 'all' ? MAX_PER_CATEGORY_ALL : MAX_PER_CATEGORY_TAB;
      const strategies =
        activeTab === 'all'
          ? registry.getForSpace(space)
          : (() => {
              const single = registry.getByCategory(activeTab);
              return single && single.supportsSpace(space) ? [single] : [];
            })();

      const baseCtx = {
        query: debouncedQuery,
        queryLower: debouncedQuery.toLowerCase(),
        space,
        limit,
      };

      // Per-provider fault & latency isolation: a failing or hanging endpoint
      // times out cleanly without blocking healthy categories.
      const settled = await Promise.allSettled(
        strategies.map(async (strategy) => {
          const items = await withProviderTimeout(
            (providerSignal) => {
              const ctx: SearchQueryContext = {
                ...baseCtx,
                signal: providerSignal,
              };
              return strategy.search(ctx);
            },
            SEARCH_PROVIDER_TIMEOUT_MS,
            signal,
          );
          return {
            category: strategy.category,
            label: strategy.label,
            items,
          };
        }),
      );

      const resolved: SearchCategoryGroup[] = [];
      for (const outcome of settled) {
        if (outcome.status === 'fulfilled' && outcome.value.items.length > 0) {
          resolved.push(outcome.value);
        }
      }
      return resolved;
    },
  });

  return {
    query,
    setQuery,
    debouncedQuery,
    hasQuery: query.trim().length > 0,
    activeTab,
    setActiveTab,
    tabs,
    groups: query.trim().length > 0 ? groups : [],
    isFetching: query.trim().length > 0 && isFetching,
    reset,
  };
}
