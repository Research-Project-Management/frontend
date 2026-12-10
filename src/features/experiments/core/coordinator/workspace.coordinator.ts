'use client';

import { useEffect, useRef } from 'react';
import { MEDIA_QUERY_TABLET, subscribeMediaQuery } from '@/shared/hooks/use-media-query';
import {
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

  const hydratedPrefsRef = useRef(false);
  const lastAppliedUrlKeyRef = useRef<string | null>(null);
  const prevSpaceIdRef = useRef<string | null>(space.spaceId);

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

  // 3. Reactive URL -> Store sync (handles initial deep link + live Global Command Palette Cmd+K jumps)
  useEffect(() => {
    if (lastAppliedUrlKeyRef.current === urlQuery.rawKey) return;
    lastAppliedUrlKeyRef.current = urlQuery.rawKey;

    if (urlQuery.view) {
      setActiveView(urlQuery.view);
    }
    if (urlQuery.groupId) {
      setSelectedGroupId(urlQuery.groupId);
      if (!urlQuery.view) {
        setActiveView('all-runs');
      }
    }
    if (urlQuery.runId) {
      setActiveRunId(urlQuery.runId);
    }
  }, [urlQuery, setActiveView, setSelectedGroupId, setActiveRunId]);

  // 4. Store -> URL sync for bookmarkable / shareable views, groups, and active runs
  useEffect(() => {
    if (!hydratedPrefsRef.current) return;
    syncExperimentsUrlState({
      view: activeView,
      groupId: selectedGroupId,
      runId: activeRunId,
    });
    lastAppliedUrlKeyRef.current = `${
      activeView !== 'all-runs' ? activeView : ''
    }|${activeView === 'all-runs' && selectedGroupId ? selectedGroupId : ''}|${
      activeRunId ?? ''
    }`;
  }, [activeView, selectedGroupId, activeRunId]);

  // 5. Reset selection when switching between spaces
  useEffect(() => {
    if (prevSpaceIdRef.current && space.spaceId && prevSpaceIdRef.current !== space.spaceId) {
      resetScopeSelection();
    }
    prevSpaceIdRef.current = space.spaceId;
  }, [space.spaceId, resetScopeSelection]);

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
