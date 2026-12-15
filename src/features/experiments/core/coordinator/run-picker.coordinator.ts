'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRunByIdQuery, useRunsQuery } from '../../sdk/queries/run.queries';
import type { ExperimentRunItem } from '../../types/run.types';
import { ensureExperimentsPortsRegistered } from './ports.bootstrap';

ensureExperimentsPortsRegistered();

export function useDebouncedSearchValue(rawValue: string, delayMs = 200): string {
  const trimmed = rawValue.trim();
  const [debounced, setDebounced] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(
      () => {
        setDebounced(trimmed);
      },
      trimmed ? delayMs : 0,
    );
    return () => window.clearTimeout(timer);
  }, [trimmed, delayMs]);

  return trimmed ? debounced : '';
}

function matchesRunQuery(run: ExperimentRunItem, lowerQuery: string): boolean {
  if (!lowerQuery) return true;
  return (
    run.name.toLowerCase().includes(lowerQuery) ||
    (run.experiment?.name ?? '').toLowerCase().includes(lowerQuery) ||
    (run.device ?? '').toLowerCase().includes(lowerQuery)
  );
}

export interface UseRunPickerSearchParams {
  spaceId: string | null;
  query: string;
  enabled: boolean;
  fallbackRuns: readonly ExperimentRunItem[];
  pinnedRunId?: string | null;
}

export function useRunPickerSearchCoordinator({
  spaceId,
  query,
  enabled,
  fallbackRuns,
  pinnedRunId,
}: UseRunPickerSearchParams) {
  const cleanQuery = enabled ? query.trim() : '';
  const debouncedQuery = useDebouncedSearchValue(cleanQuery);

  const searchQuery = useRunsQuery(
    spaceId,
    {
      trashed: false,
      search: debouncedQuery,
      limit: 100,
      sortBy: 'createdAt',
      sortDir: 'desc',
    },
    Boolean(spaceId && enabled && debouncedQuery.length > 0),
  );

  const serverItems = searchQuery.data?.items;

  const pinnedInKnown = useMemo(() => {
    if (!pinnedRunId) return true;
    return (
      fallbackRuns.some((r) => r.id === pinnedRunId) ||
      Boolean(serverItems?.some((r) => r.id === pinnedRunId))
    );
  }, [pinnedRunId, fallbackRuns, serverItems]);

  const pinnedRunQuery = useRunByIdQuery(
    spaceId,
    pinnedRunId ?? null,
    Boolean(spaceId && enabled && pinnedRunId && !pinnedInKnown),
  );

  const runs = useMemo(() => {
    const base: ExperimentRunItem[] =
      debouncedQuery.length > 0 && serverItems
        ? [...serverItems]
        : cleanQuery.length > 0
          ? fallbackRuns.filter((r) => matchesRunQuery(r, cleanQuery.toLowerCase()))
          : [...fallbackRuns];

    if (pinnedRunId && !base.some((r) => r.id === pinnedRunId)) {
      const pinned =
        fallbackRuns.find((r) => r.id === pinnedRunId) ?? pinnedRunQuery.data ?? null;
      if (pinned) {
        return [pinned, ...base];
      }
    }
    return base;
  }, [
    debouncedQuery,
    serverItems,
    cleanQuery,
    fallbackRuns,
    pinnedRunId,
    pinnedRunQuery.data,
  ]);

  return {
    runs,
    hasAnyRuns: fallbackRuns.length > 0 || runs.length > 0,
    isSearching: searchQuery.isFetching,
  };
}
