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
import type { RunStatus } from '../../types/run.types';

const VIEW_ID_LIST: readonly ExperimentsViewId[] = [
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
];

export const DETAIL_PANEL_VIEW_IDS: ReadonlySet<ExperimentsViewId> = new Set([
  'sweeps',
  'artifacts',
  'protocols',
  'capsules',
]);

function parseExperimentsViewId(raw: string): ExperimentsViewId | null {
  return VIEW_ID_LIST.find((id) => id === raw) ?? null;
}

function parseRunStatusParam(raw: string): RunStatus | null {
  return raw === 'running' || raw === 'completed' || raw === 'failed' || raw === 'cancelled'
    ? raw
    : null;
}

const STATIC_ORDER_FIELDS: ReadonlySet<string> = new Set([
  'startedAt',
  'durationMs',
  'name',
  'status',
]);

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function parseRunOrderBy(val: unknown): RunDisplayOptions['orderBy'] | null {
  if (typeof val !== 'string') return null;
  if (val === 'startedAt' || val === 'durationMs' || val === 'name' || val === 'status') {
    return val;
  }
  if (val.startsWith('metric:')) {
    return `metric:${val.slice('metric:'.length)}`;
  }
  if (val.startsWith('param:')) {
    return `param:${val.slice('param:'.length)}`;
  }
  return STATIC_ORDER_FIELDS.has(val) ? 'startedAt' : null;
}

function parsePersistedDisplayOptions(raw: unknown): RunDisplayOptions | undefined {
  if (!isPlainObject(raw) || !isPlainObject(raw.columns)) return undefined;
  const orderBy = parseRunOrderBy(raw.orderBy);
  if (!orderBy) return undefined;
  if (raw.orderDirection !== 'asc' && raw.orderDirection !== 'desc') return undefined;
  const cols = raw.columns;
  return {
    columns: {
      group: typeof cols.group === 'boolean' ? cols.group : true,
      status: typeof cols.status === 'boolean' ? cols.status : true,
      metrics: typeof cols.metrics === 'boolean' ? cols.metrics : true,
      device: typeof cols.device === 'boolean' ? cols.device : false,
      git: typeof cols.git === 'boolean' ? cols.git : false,
      duration: typeof cols.duration === 'boolean' ? cols.duration : true,
      startedAt: typeof cols.startedAt === 'boolean' ? cols.startedAt : false,
    },
    orderBy,
    orderDirection: raw.orderDirection,
  };
}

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
  detailId: string | null;
  search: string;
  status: RunStatus | null;
  tag: string | null;
  compareRunIds: string[];
  rawKey: string;
}

export function buildExperimentsUrlRawKey(state: {
  view: ExperimentsViewId | null;
  groupId: string | null;
  runId: string | null;
  detailId?: string | null;
  search?: string | null;
  status?: RunStatus | null;
  tag?: string | null;
  compareRunIds?: readonly string[] | null;
}): string {
  const effectiveView = state.view ?? 'all-runs';
  const effectiveGroupId = effectiveView === 'all-runs' ? (state.groupId ?? '') : '';
  const effectiveRunId = EXPERIMENTS_CATALOG_VIEW_IDS.has(effectiveView)
    ? (state.runId ?? '')
    : '';
  const effectiveDetailId = DETAIL_PANEL_VIEW_IDS.has(effectiveView)
    ? (state.detailId ?? '')
    : '';
  const effectiveSearch = (state.search ?? '').trim();
  const effectiveStatus = EXPERIMENTS_CATALOG_VIEW_IDS.has(effectiveView)
    ? (state.status ?? '')
    : '';
  const effectiveTag = EXPERIMENTS_CATALOG_VIEW_IDS.has(effectiveView)
    ? (state.tag ?? '')
    : '';
  const effectiveCompare =
    effectiveView === 'compare-runs'
      ? normalizeCompareUrlRunIds(state.compareRunIds).join(',')
      : '';
  return `${state.view && state.view !== 'all-runs' ? state.view : ''}|${effectiveGroupId}|${effectiveRunId}|${effectiveCompare}|${effectiveDetailId}|${effectiveSearch}|${effectiveStatus}|${effectiveTag}`;
}

function parseUrlParams(search: string): ExperimentsUrlQueryState {
  const params = new URLSearchParams(search);
  const rawView = params.get('view')?.trim() ?? '';
  const view = parseExperimentsViewId(rawView);
  const effectiveView = view ?? 'all-runs';
  const groupId =
    effectiveView === 'all-runs' ? params.get('groupId')?.trim() || null : null;
  const runId = EXPERIMENTS_CATALOG_VIEW_IDS.has(effectiveView)
    ? params.get('runId')?.trim() || null
    : null;
  const detailId = DETAIL_PANEL_VIEW_IDS.has(effectiveView)
    ? params.get('detail')?.trim() || null
    : null;
  const searchVal = params.get('q')?.trim() ?? '';
  const status = EXPERIMENTS_CATALOG_VIEW_IDS.has(effectiveView)
    ? parseRunStatusParam(params.get('status')?.trim() ?? '')
    : null;
  const tag = EXPERIMENTS_CATALOG_VIEW_IDS.has(effectiveView)
    ? params.get('tag')?.trim() || null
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
    detailId,
    search: searchVal,
    status,
    tag,
    compareRunIds,
    rawKey: buildExperimentsUrlRawKey({
      view,
      groupId,
      runId,
      detailId,
      search: searchVal,
      status,
      tag,
      compareRunIds,
    }),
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
    detailId?: string | null;
    search?: string | null;
    status?: RunStatus | null;
    tag?: string | null;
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

  if (next.detailId && DETAIL_PANEL_VIEW_IDS.has(next.view)) {
    url.searchParams.set('detail', next.detailId);
  } else {
    url.searchParams.delete('detail');
  }

  const trimmedSearch = next.search?.trim() ?? '';
  if (trimmedSearch) {
    url.searchParams.set('q', trimmedSearch);
  } else {
    url.searchParams.delete('q');
  }

  if (EXPERIMENTS_CATALOG_VIEW_IDS.has(next.view) && next.status) {
    url.searchParams.set('status', next.status);
  } else {
    url.searchParams.delete('status');
  }

  if (EXPERIMENTS_CATALOG_VIEW_IDS.has(next.view) && next.tag) {
    url.searchParams.set('tag', next.tag);
  } else {
    url.searchParams.delete('tag');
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
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(rawDisplay);
    } catch (_err) {
      // Ignore malformed persisted display JSON
    }
    const displayOptions = parsePersistedDisplayOptions(parsed);
    if (displayOptions) {
      prefs.displayOptions = displayOptions;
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
