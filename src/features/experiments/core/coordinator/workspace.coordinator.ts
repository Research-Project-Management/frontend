'use client';

import { useEffect, useRef } from 'react';
import { MEDIA_QUERY_TABLET, subscribeMediaQuery } from '@/shared/hooks/use-media-query';
import {
  buildExperimentsUrlRawKey,
  persistExperimentsPreferences,
  readPersistedExperimentsPreferences,
  subscribeGlobalExperimentsSidebarToggle,
  syncExperimentsUrlState,
  useExperimentsUrlQueryAdapter,
} from '../adapters/env.adapter';
import { useActiveExperimentsSpaceAdapter } from '../adapters/space.adapter';
import { useExperimentsUIStore } from '../store/ui.store';
import { ensureExperimentsPortsRegistered } from './ports.bootstrap';
import { useExperimentsSpaceRealtimeCoordinator } from './realtime.coordinator';

export {
  persistSidebarAdvancedOpen,
  readSidebarAdvancedOpen,
} from '../adapters/env.adapter';

ensureExperimentsPortsRegistered();

export function useExperimentsWorkspaceCoordinator(propProjectId?: string) {
  const runPageSize = useExperimentsUIStore((s) => s.runPageSize);
  const initialBootstrapLimit =
    typeof window !== 'undefined'
      ? (readPersistedExperimentsPreferences().runPageSize ?? runPageSize)
      : runPageSize;
  const space = useActiveExperimentsSpaceAdapter(propProjectId, initialBootstrapLimit);
  const urlQuery = useExperimentsUrlQueryAdapter();

  const activeView = useExperimentsUIStore((s) => s.activeView);
  const setActiveView = useExperimentsUIStore((s) => s.setActiveView);
  const selectedGroupId = useExperimentsUIStore((s) => s.selectedGroupId);
  const setSelectedGroupId = useExperimentsUIStore((s) => s.setSelectedGroupId);
  const activeRunId = useExperimentsUIStore((s) => s.activeRunId);
  const setActiveRunId = useExperimentsUIStore((s) => s.setActiveRunId);
  const selectedDetailId = useExperimentsUIStore((s) => s.selectedDetailId);
  const setSelectedDetailId = useExperimentsUIStore((s) => s.setSelectedDetailId);
  const searchQuery = useExperimentsUIStore((s) => s.searchQuery);
  const setSearchQuery = useExperimentsUIStore((s) => s.setSearchQuery);
  const statusFilter = useExperimentsUIStore((s) => s.statusFilter);
  const setStatusFilter = useExperimentsUIStore((s) => s.setStatusFilter);
  const tagFilter = useExperimentsUIStore((s) => s.tagFilter);
  const setTagFilter = useExperimentsUIStore((s) => s.setTagFilter);
  const compareRunIds = useExperimentsUIStore((s) => s.compareRunIds);
  const setCompareRunIds = useExperimentsUIStore((s) => s.setCompareRunIds);

  const isSidebarOpen = useExperimentsUIStore((s) => s.isSidebarOpen);
  const setSidebarOpen = useExperimentsUIStore((s) => s.setSidebarOpen);
  const toggleSidebar = useExperimentsUIStore((s) => s.toggleSidebar);
  const sidebarWidth = useExperimentsUIStore((s) => s.sidebarWidth);
  const setSidebarWidth = useExperimentsUIStore((s) => s.setSidebarWidth);
  const inspectorWidth = useExperimentsUIStore((s) => s.inspectorWidth);
  const setInspectorWidth = useExperimentsUIStore((s) => s.setInspectorWidth);
  const setInspectorOpen = useExperimentsUIStore((s) => s.setInspectorOpen);
  const displayOptions = useExperimentsUIStore((s) => s.displayOptions);
  const setDisplayOptions = useExperimentsUIStore((s) => s.setDisplayOptions);
  const setRunPageSize = useExperimentsUIStore((s) => s.setRunPageSize);
  const resetScopeSelection = useExperimentsUIStore((s) => s.resetScopeSelection);
  const lastSpaceId = useExperimentsUIStore((s) => s.lastSpaceId);
  const syncActiveSpace = useExperimentsUIStore((s) => s.syncActiveSpace);

  const hydrationPhaseRef = useRef<'unhydrated' | 'hydrating' | 'ready'>('unhydrated');
  const skipStoreToUrlRef = useRef(false);
  const lastAppliedUrlKeyRef = useRef<string | null>(null);
  const prevNavKeyRef = useRef<string | null>(null);

  useExperimentsSpaceRealtimeCoordinator({
    spaceId: space.spaceId,
    enabled: Boolean(space.spaceId && !space.isLoading),
    onAccessRevoked: () => {
      if (space.isProject) {
        resetScopeSelection();
        space.switchToPersonalSpace();
      }
    },
  });

  // 1. Hydrate persisted layout & display preferences from global STORAGE_KEYS once on client mount
  useEffect(() => {
    if (hydrationPhaseRef.current !== 'unhydrated') return;

    const prefs = readPersistedExperimentsPreferences();
    const current = useExperimentsUIStore.getState();
    let didMutate = false;

    if (prefs.sidebarWidth !== undefined && prefs.sidebarWidth !== current.sidebarWidth) {
      setSidebarWidth(prefs.sidebarWidth);
      didMutate = true;
    }
    if (prefs.inspectorWidth !== undefined && prefs.inspectorWidth !== current.inspectorWidth) {
      setInspectorWidth(prefs.inspectorWidth);
      didMutate = true;
    }
    if (prefs.runPageSize !== undefined && prefs.runPageSize !== current.runPageSize) {
      setRunPageSize(prefs.runPageSize);
      didMutate = true;
    }
    if (prefs.displayOptions !== undefined) {
      setDisplayOptions(prefs.displayOptions);
      didMutate = true;
    }

    const isCompact =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia(MEDIA_QUERY_TABLET).matches;
    if (isCompact) {
      if (current.isSidebarOpen) {
        setSidebarOpen(false);
        didMutate = true;
      }
      if (current.isInspectorOpen) {
        setInspectorOpen(false);
        didMutate = true;
      }
    } else if (
      prefs.isSidebarOpen !== undefined &&
      prefs.isSidebarOpen !== current.isSidebarOpen
    ) {
      setSidebarOpen(prefs.isSidebarOpen);
      didMutate = true;
    }

    hydrationPhaseRef.current = didMutate ? 'hydrating' : 'ready';
  }, [
    setSidebarWidth,
    setInspectorWidth,
    setRunPageSize,
    setDisplayOptions,
    setSidebarOpen,
    setInspectorOpen,
  ]);

  // 2. Persist user preferences to global STORAGE_KEYS when modified on desktop
  useEffect(() => {
    if (hydrationPhaseRef.current === 'unhydrated') return;
    if (hydrationPhaseRef.current === 'hydrating') {
      hydrationPhaseRef.current = 'ready';
      return;
    }
    const isCompact =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia(MEDIA_QUERY_TABLET).matches;

    persistExperimentsPreferences({
      ...(!isCompact ? { isSidebarOpen } : {}),
      sidebarWidth,
      inspectorWidth,
      runPageSize,
      displayOptions,
    });
  }, [isSidebarOpen, sidebarWidth, inspectorWidth, runPageSize, displayOptions]);

  // 0. Reset stale space selection BEFORE URL effects run when switching spaces
  useEffect(() => {
    if (space.spaceId && !space.isLoading) {
      syncActiveSpace(space.spaceId);
    }
  }, [space.spaceId, space.isLoading, syncActiveSpace]);

  // 3. Reactive URL -> Store sync (handles initial deep link, Cmd+K jumps, and Back/Forward)
  useEffect(() => {
    if (space.isLoading || (space.spaceId && lastSpaceId !== space.spaceId)) {
      return;
    }
    if (lastAppliedUrlKeyRef.current === urlQuery.rawKey) return;
    const isSubsequentUrlChange = lastAppliedUrlKeyRef.current !== null;
    lastAppliedUrlKeyRef.current = urlQuery.rawKey;

    const current = useExperimentsUIStore.getState();
    const resolvedView =
      urlQuery.view ?? (urlQuery.groupId || isSubsequentUrlChange ? 'all-runs' : null);
    const resolvedGroupId = urlQuery.groupId ?? (isSubsequentUrlChange ? null : undefined);
    const nextView = resolvedView ?? current.activeView;
    const nextGroupId = resolvedGroupId !== undefined ? resolvedGroupId : current.selectedGroupId;
    prevNavKeyRef.current = `${nextView}|${nextView === 'all-runs' ? (nextGroupId ?? '') : ''}`;

    let mutatedStore = false;

    if (urlQuery.view && urlQuery.view !== current.activeView) {
      setActiveView(urlQuery.view);
      mutatedStore = true;
    } else if (isSubsequentUrlChange && !urlQuery.groupId && current.activeView !== 'all-runs') {
      setActiveView('all-runs');
      mutatedStore = true;
    }

    if (urlQuery.groupId) {
      if (current.selectedGroupId !== urlQuery.groupId) {
        setSelectedGroupId(urlQuery.groupId);
        mutatedStore = true;
      }
      if (!urlQuery.view && current.activeView !== 'all-runs') {
        setActiveView('all-runs');
        mutatedStore = true;
      }
    } else if (resolvedGroupId === null && current.selectedGroupId !== null) {
      setSelectedGroupId(null);
      mutatedStore = true;
    }

    if (urlQuery.runId) {
      if (current.activeRunId !== urlQuery.runId) {
        setActiveRunId(urlQuery.runId);
        mutatedStore = true;
      }
    } else if (isSubsequentUrlChange && current.activeRunId !== null) {
      setActiveRunId(null);
      mutatedStore = true;
    }

    const currentAfterNav = useExperimentsUIStore.getState();

    if (urlQuery.detailId) {
      if (currentAfterNav.selectedDetailId !== urlQuery.detailId) {
        setSelectedDetailId(urlQuery.detailId);
        mutatedStore = true;
      }
    } else if (isSubsequentUrlChange && currentAfterNav.selectedDetailId !== null) {
      setSelectedDetailId(null);
      mutatedStore = true;
    }

    if (urlQuery.status) {
      if (current.statusFilter !== urlQuery.status) {
        setStatusFilter(urlQuery.status);
        mutatedStore = true;
      }
    } else if (isSubsequentUrlChange && current.statusFilter !== null) {
      setStatusFilter(null);
      mutatedStore = true;
    }

    if (urlQuery.tag) {
      if (current.tagFilter !== urlQuery.tag) {
        setTagFilter(urlQuery.tag);
        mutatedStore = true;
      }
    } else if (isSubsequentUrlChange && current.tagFilter !== null) {
      setTagFilter(null);
      mutatedStore = true;
    }

    const currentAfterView = useExperimentsUIStore.getState();
    if (urlQuery.search) {
      if (currentAfterView.searchQuery !== urlQuery.search) {
        setSearchQuery(urlQuery.search);
        mutatedStore = true;
      }
    } else if (isSubsequentUrlChange && currentAfterView.searchQuery !== '') {
      setSearchQuery('');
      mutatedStore = true;
    }

    if (
      urlQuery.view === 'compare-runs' &&
      urlQuery.compareRunIds.length > 0 &&
      urlQuery.compareRunIds.join(',') !== current.compareRunIds.join(',')
    ) {
      setCompareRunIds(urlQuery.compareRunIds);
      mutatedStore = true;
    }

    if (mutatedStore) {
      skipStoreToUrlRef.current = true;
    }
  }, [
    urlQuery,
    space.isLoading,
    space.spaceId,
    lastSpaceId,
    setActiveView,
    setSelectedGroupId,
    setActiveRunId,
    setSelectedDetailId,
    setSearchQuery,
    setStatusFilter,
    setTagFilter,
    setCompareRunIds,
  ]);

  // 4. Store -> URL sync for bookmarkable / shareable views, groups, runs, filters, and compare selections
  useEffect(() => {
    if (
      hydrationPhaseRef.current === 'unhydrated' ||
      space.isLoading ||
      (space.spaceId && lastSpaceId !== space.spaceId)
    ) {
      return;
    }
    if (skipStoreToUrlRef.current) {
      skipStoreToUrlRef.current = false;
      return;
    }
    const effectiveGroupForNav = activeView === 'all-runs' ? (selectedGroupId ?? '') : '';
    const navKey = `${activeView}|${effectiveGroupForNav}`;
    const mode = prevNavKeyRef.current !== null && prevNavKeyRef.current !== navKey ? 'push' : 'replace';
    prevNavKeyRef.current = navKey;

    const urlSnapshot = {
      view: activeView,
      groupId: selectedGroupId,
      runId: activeRunId,
      detailId: selectedDetailId,
      search: searchQuery,
      status: statusFilter,
      tag: tagFilter,
      compareRunIds,
    };
    syncExperimentsUrlState(urlSnapshot, mode);
    lastAppliedUrlKeyRef.current = buildExperimentsUrlRawKey(urlSnapshot);
  }, [
    activeView,
    selectedGroupId,
    activeRunId,
    selectedDetailId,
    searchQuery,
    statusFilter,
    tagFilter,
    compareRunIds,
    space.isLoading,
    space.spaceId,
    lastSpaceId,
  ]);

  // 6. Responsive viewport & global APP_EVENTS.TOGGLE_EXPERIMENTS_SIDEBAR listener
  useEffect(() => {
    const unsubGlobalToggle = subscribeGlobalExperimentsSidebarToggle(toggleSidebar);
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return unsubGlobalToggle;
    }
    const unsubMedia = subscribeMediaQuery(MEDIA_QUERY_TABLET, (matches) => {
      if (matches) {
        setSidebarOpen(false);
        setInspectorOpen(false);
      } else {
        const saved = readPersistedExperimentsPreferences().isSidebarOpen;
        setSidebarOpen(saved ?? true);
      }
    });
    return () => {
      unsubGlobalToggle();
      unsubMedia();
    };
  }, [toggleSidebar, setSidebarOpen, setInspectorOpen]);

  return space;
}
