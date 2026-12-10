'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { APP_EVENTS, onAppEvent } from '@/config/events';
import { STORAGE_KEYS, safeGetStorage, safeSetStorage } from '@/config/storage-keys';
import { getEffectiveBaseUrl } from '@/shared/lib/api';
import { copyToClipboard } from '@/shared/lib/clipboard';
import type { ExperimentsViewId, RunDisplayOptions } from '../../types/common.types';

const VALID_VIEW_IDS: ReadonlySet<string> = new Set<ExperimentsViewId>([
  'all-runs',
  'starred',
  'benchmarks',
  'compare-runs',
  'sweeps',
  'artifacts',
  'protocols',
  'capsules',
  'tokens',
  'trash',
]);

export function resolveApiBaseUrl(): string {
  return getEffectiveBaseUrl();
}

export async function copyTextWithFeedback(text: string): Promise<boolean> {
  return copyToClipboard(text);
}

export interface ExperimentsUrlQueryState {
  view: ExperimentsViewId | null;
  groupId: string | null;
  runId: string | null;
  rawKey: string;
}

function parseUrlParams(search: string): ExperimentsUrlQueryState {
  const params = new URLSearchParams(search);
  const rawView = params.get('view')?.trim() ?? '';
  const view = VALID_VIEW_IDS.has(rawView) ? (rawView as ExperimentsViewId) : null;
  const groupId = params.get('groupId')?.trim() || null;
  const runId = params.get('runId')?.trim() || null;
  return {
    view,
    groupId,
    runId,
    rawKey: `${view ?? ''}|${groupId ?? ''}|${runId ?? ''}`,
  };
}

/**
 * Reactive URL query state adapter.
 * Subscribes to Next.js `useSearchParams()` when mounted inside App Router (so Global Command
 * Palette `Cmd+K` navigations on the same route react immediately), with safe fallback to
 * `window.location.search` in isolated unit tests.
 */
export function useExperimentsUrlQueryAdapter(): ExperimentsUrlQueryState {
  const searchParams = useSearchParams();
  const nextSearchString = searchParams ? searchParams.toString() : '';

  const [fallbackSearch, setFallbackSearch] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.search : '',
  );

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onPopState = () => setFallbackSearch(window.location.search);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const effectiveSearch = nextSearchString || fallbackSearch;

  return parseUrlParams(effectiveSearch);
}

/**
 * Synchronizes `view`, `groupId`, and `runId` back to the browser URL bar via
 * `history.replaceState` without triggering costly full Server Component refetches,
 * enabling bookmarkable / shareable experiment views.
 */
export function syncExperimentsUrlState(next: {
  view: ExperimentsViewId;
  groupId: string | null;
  runId: string | null;
}): void {
  if (typeof window === 'undefined' || !window.history?.replaceState) return;
  const url = new URL(window.location.href);

  if (next.view && next.view !== 'all-runs') {
    url.searchParams.set('view', next.view);
  } else {
    url.searchParams.delete('view');
  }

  if (next.groupId && next.view === 'all-runs') {
    url.searchParams.set('groupId', next.groupId);
  } else {
    url.searchParams.delete('groupId');
  }

  if (next.runId) {
    url.searchParams.set('runId', next.runId);
  } else {
    url.searchParams.delete('runId');
  }

  const nextHref = `${url.pathname}${url.search}${url.hash}`;
  const currentHref = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (nextHref !== currentHref) {
    window.history.replaceState(window.history.state, '', nextHref);
  }
}

export function subscribeGlobalExperimentsSidebarToggle(onToggle: () => void): () => void {
  return onAppEvent(APP_EVENTS.TOGGLE_EXPERIMENTS_SIDEBAR, onToggle);
}

export function readSidebarAdvancedOpen(): boolean {
  return safeGetStorage(STORAGE_KEYS.EXPERIMENTS_SIDEBAR_ADVANCED_OPEN) === 'true';
}

export function persistSidebarAdvancedOpen(open: boolean): void {
  safeSetStorage(STORAGE_KEYS.EXPERIMENTS_SIDEBAR_ADVANCED_OPEN, String(open));
}

export interface PersistedExperimentsPreferences {
  isSidebarOpen?: boolean;
  sidebarWidth?: number;
  inspectorWidth?: number;
  runPageSize?: number;
  displayOptions?: RunDisplayOptions;
}

export function readPersistedExperimentsPreferences(): PersistedExperimentsPreferences {
  const prefs: PersistedExperimentsPreferences = {};

  const rawVisible = safeGetStorage(STORAGE_KEYS.EXPERIMENTS_SIDEBAR_VISIBLE);
  if (rawVisible === 'true' || rawVisible === 'false') {
    prefs.isSidebarOpen = rawVisible === 'true';
  }

  const rawSidebarW = Number(safeGetStorage(STORAGE_KEYS.EXPERIMENTS_SIDEBAR_WIDTH));
  if (Number.isFinite(rawSidebarW) && rawSidebarW >= 200 && rawSidebarW <= 400) {
    prefs.sidebarWidth = rawSidebarW;
  }

  const rawInspectorW = Number(safeGetStorage(STORAGE_KEYS.EXPERIMENTS_INSPECTOR_WIDTH));
  if (Number.isFinite(rawInspectorW) && rawInspectorW >= 260 && rawInspectorW <= 640) {
    prefs.inspectorWidth = rawInspectorW;
  }

  const rawPageSize = Number(safeGetStorage(STORAGE_KEYS.EXPERIMENTS_PAGE_SIZE));
  if (Number.isFinite(rawPageSize) && rawPageSize >= 20 && rawPageSize <= 200) {
    prefs.runPageSize = rawPageSize;
  }

  const rawDisplay = safeGetStorage(STORAGE_KEYS.EXPERIMENTS_DISPLAY_OPTIONS);
  if (rawDisplay) {
    let parsed: Partial<RunDisplayOptions> | null = null;
    try {
      parsed = JSON.parse(rawDisplay) as Partial<RunDisplayOptions>;
    } catch (_err) {
      // Ignore malformed persisted display JSON
    }
    if (
      parsed &&
      typeof parsed === 'object' &&
      parsed.columns &&
      typeof parsed.columns === 'object' &&
      typeof parsed.orderBy === 'string' &&
      (parsed.orderDirection === 'asc' || parsed.orderDirection === 'desc')
    ) {
      prefs.displayOptions = parsed as RunDisplayOptions;
    }
  }

  return prefs;
}

export function persistExperimentsPreferences(patch: PersistedExperimentsPreferences): void {
  if (patch.isSidebarOpen !== undefined) {
    safeSetStorage(STORAGE_KEYS.EXPERIMENTS_SIDEBAR_VISIBLE, String(patch.isSidebarOpen));
  }
  if (patch.sidebarWidth !== undefined) {
    safeSetStorage(STORAGE_KEYS.EXPERIMENTS_SIDEBAR_WIDTH, String(Math.round(patch.sidebarWidth)));
  }
  if (patch.inspectorWidth !== undefined) {
    safeSetStorage(
      STORAGE_KEYS.EXPERIMENTS_INSPECTOR_WIDTH,
      String(Math.round(patch.inspectorWidth)),
    );
  }
  if (patch.runPageSize !== undefined) {
    safeSetStorage(STORAGE_KEYS.EXPERIMENTS_PAGE_SIZE, String(patch.runPageSize));
  }
  if (patch.displayOptions !== undefined) {
    safeSetStorage(STORAGE_KEYS.EXPERIMENTS_DISPLAY_OPTIONS, JSON.stringify(patch.displayOptions));
  }
}
