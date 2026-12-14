'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { APP_EVENTS, onAppEvent } from '@/config/events';
import { STORAGE_KEYS, safeGetStorage, safeSetStorage } from '@/config/storage-keys';
import { getEffectiveBaseUrl } from '@/shared/lib/api';
import { copyToClipboard } from '@/shared/lib/clipboard';
import {
  EXPERIMENTS_CATALOG_VIEW_IDS,
  normalizeCompareUrlRunIds,
} from '@/shared/lib/experiments-routes';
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
  const configured = getEffectiveBaseUrl();
  if (configured) return configured;
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return '';
}

export async function copyTextWithFeedback(text: string): Promise<boolean> {
  return copyToClipboard(text);
}

export interface ExperimentsUrlQueryState {
  view: ExperimentsViewId | null;
  groupId: string | null;
  runId: string | null;
  compareRunIds: string[];
  rawKey: string;
}

export function buildExperimentsUrlRawKey(state: {
  view: ExperimentsViewId | null;
  groupId: string | null;
  runId: string | null;
  compareRunIds?: readonly string[] | null;
}): string {
  const effectiveView = state.view ?? 'all-runs';
  const effectiveGroupId = effectiveView === 'all-runs' ? (state.groupId ?? '') : '';
  const effectiveRunId = EXPERIMENTS_CATALOG_VIEW_IDS.has(effectiveView)
    ? (state.runId ?? '')
    : '';
  const effectiveCompare =
    effectiveView === 'compare-runs'
      ? normalizeCompareUrlRunIds(state.compareRunIds).join(',')
      : '';
  return `${state.view && state.view !== 'all-runs' ? state.view : ''}|${effectiveGroupId}|${effectiveRunId}|${effectiveCompare}`;
}

function parseUrlParams(search: string): ExperimentsUrlQueryState {
  const params = new URLSearchParams(search);
  const rawView = params.get('view')?.trim() ?? '';
  const view = VALID_VIEW_IDS.has(rawView) ? (rawView as ExperimentsViewId) : null;
  const effectiveView = view ?? 'all-runs';
  const groupId =
    effectiveView === 'all-runs' ? params.get('groupId')?.trim() || null : null;
  const runId = EXPERIMENTS_CATALOG_VIEW_IDS.has(effectiveView)
    ? params.get('runId')?.trim() || null
    : null;
  const rawRuns = params.get('runs')?.trim() ?? '';
  const compareRunIds =
    effectiveView === 'compare-runs' && rawRuns
      ? normalizeCompareUrlRunIds(rawRuns.split(','))
      : [];
  return {
    view,
    groupId,
    runId,
    compareRunIds,
    rawKey: buildExperimentsUrlRawKey({ view, groupId, runId, compareRunIds }),
  };
}

/**
 * Reactive URL query state adapter.
 * Subscribes to Next.js `useSearchParams()` when mounted inside App Router (so Global Command
 * Palette `Cmd+K` navigations on the same route react immediately), with safe fallback to
 * `window.location.search` only when `searchParams` is unavailable outside App Router.
 */
export function useExperimentsUrlQueryAdapter(): ExperimentsUrlQueryState {
  const searchParams = useSearchParams();
  const nextSearchString = searchParams !== null ? searchParams.toString() : null;

  const [fallbackSearch, setFallbackSearch] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.search : '',
  );

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onPopState = () => setFallbackSearch(window.location.search);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const effectiveSearch = nextSearchString !== null ? nextSearchString : fallbackSearch;

  return parseUrlParams(effectiveSearch);
}

/**
 * Synchronizes `view`, `groupId`, `runId`, and `compareRunIds` back to the browser URL bar via
 * `history.pushState` (view/group navigation) or `history.replaceState` (inspector/selection)
 * without triggering full Server Component refetches.
 */
export function syncExperimentsUrlState(
  next: {
    view: ExperimentsViewId;
    groupId: string | null;
    runId: string | null;
    compareRunIds?: readonly string[];
  },
  mode: 'push' | 'replace' = 'replace',
): void {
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

  if (next.runId && EXPERIMENTS_CATALOG_VIEW_IDS.has(next.view)) {
    url.searchParams.set('runId', next.runId);
  } else {
    url.searchParams.delete('runId');
  }

  if (next.view === 'compare-runs') {
    const compareIds = normalizeCompareUrlRunIds(next.compareRunIds);
    if (compareIds.length > 0) {
      url.searchParams.set('runs', compareIds.join(','));
    } else {
      url.searchParams.delete('runs');
    }
  } else {
    url.searchParams.delete('runs');
  }

  const nextHref = `${url.pathname}${url.search}${url.hash}`;
  const currentHref = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (nextHref !== currentHref) {
    if (mode === 'push' && typeof window.history.pushState === 'function') {
      window.history.pushState(window.history.state, '', nextHref);
    } else {
      window.history.replaceState(window.history.state, '', nextHref);
    }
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
