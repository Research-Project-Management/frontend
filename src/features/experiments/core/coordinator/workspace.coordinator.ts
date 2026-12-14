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
  const space = useActiveExperimentsSpaceAdapter(propProjectId);
  const urlQuery = useExperimentsUrlQueryAdapter();

  const activeView = useExperimentsUIStore((s) => s.activeView);
  const setActiveView = useExperimentsUIStore((s) => s.setActiveView);
  const selectedGroupId = useExperimentsUIStore((s) => s.selectedGroupId);
  const setSelectedGroupId = useExperimentsUIStore((s) => s.setSelectedGroupId);
  const activeRunId = useExperimentsUIStore((s) => s.activeRunId);
  const setActiveRunId = useExperimentsUIStore((s) => s.setActiveRunId);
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
  const runPageSize = useExperimentsUIStore((s) => s.runPageSize);
  const setRunPageSize = useExperimentsUIStore((s) => s.setRunPageSize);
  const resetScopeSelection = useExperimentsUIStore((s) => s.resetScopeSelection);
  const lastSpaceId = useExperimentsUIStore((s) => s.lastSpaceId);
  const syncActiveSpace = useExperimentsUIStore((s) => s.syncActiveSpace);

  const hydratedPrefsRef = useRef(false);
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
    if (hydratedPrefsRef.current) return;
    hydratedPrefsRef.current = true;

    const prefs = readPersistedExperimentsPreferences();
    if (prefs.sidebarWidth !== undefined) setSidebarWidth(prefs.sidebarWidth);
    if (prefs.inspectorWidth !== undefined) setInspectorWidth(prefs.inspectorWidth);
    if (prefs.runPageSize !== undefined) setRunPageSize(prefs.runPageSize);
    if (prefs.displayOptions !== undefined) setDisplayOptions(prefs.displayOptions);

    const isCompact =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia(MEDIA_QUERY_TABLET).matches;
    if (isCompact) {
      setSidebarOpen(false);
      setInspectorOpen(false);
    } else if (prefs.isSidebarOpen !== undefined) {
      setSidebarOpen(prefs.isSidebarOpen);
    }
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
    if (!hydratedPrefsRef.current) return;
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

    const resolvedView = urlQuery.view ?? (urlQuery.groupId || isSubsequentUrlChange ? 'all-runs' : null);
    const resolvedGroupId = urlQuery.groupId ?? (isSubsequentUrlChange ? null : undefined);
    if (resolvedView) {
      prevNavKeyRef.current = `${resolvedView}|${urlQuery.groupId ?? ''}`;
    }

    if (urlQuery.view) {
      setActiveView(urlQuery.view);
    } else if (isSubsequentUrlChange && !urlQuery.groupId) {
      setActiveView('all-runs');
    }

    if (urlQuery.groupId) {
      setSelectedGroupId(urlQuery.groupId);
      if (!urlQuery.view) {
        setActiveView('all-runs');
      }
    } else if (resolvedGroupId === null) {
      setSelectedGroupId(null);
    }

    if (urlQuery.runId) {
      setActiveRunId(urlQuery.runId);
    } else if (isSubsequentUrlChange) {
      setActiveRunId(null);
    }

    if (urlQuery.view === 'compare-runs' && urlQuery.compareRunIds.length > 0) {
      setCompareRunIds(urlQuery.compareRunIds);
    }
  }, [
    urlQuery,
    space.isLoading,
    space.spaceId,
    lastSpaceId,
    setActiveView,
    setSelectedGroupId,
    setActiveRunId,
    setCompareRunIds,
  ]);

  // 4. Store -> URL sync for bookmarkable / shareable views, groups, runs, and compare selections
  useEffect(() => {
    if (!hydratedPrefsRef.current || space.isLoading || (space.spaceId && lastSpaceId !== space.spaceId)) {
      return;
    }
    const effectiveGroupForNav = activeView === 'all-runs' ? (selectedGroupId ?? '') : '';
    const navKey = `${activeView}|${effectiveGroupForNav}`;
    const mode = prevNavKeyRef.current !== null && prevNavKeyRef.current !== navKey ? 'push' : 'replace';
    prevNavKeyRef.current = navKey;

    syncExperimentsUrlState(
      {
        view: activeView,
        groupId: selectedGroupId,
        runId: activeRunId,
        compareRunIds,
      },
      mode,
    );
    lastAppliedUrlKeyRef.current = buildExperimentsUrlRawKey({
      view: activeView,
      groupId: selectedGroupId,
      runId: activeRunId,
      compareRunIds,
    });
  }, [
    activeView,
    selectedGroupId,
    activeRunId,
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
