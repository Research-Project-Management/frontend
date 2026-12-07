'use client';

import { useEffect, useRef } from 'react';
import { MEDIA_QUERY_TABLET, subscribeMediaQuery } from '@/shared/hooks/use-media-query';
import {
  readDeepLinkedGroupIdFromLocation,
  readDeepLinkedRunIdFromLocation,
  useExperimentsRealtimeAdapter,
} from '../adapters/realtime.adapter';
import { useActiveExperimentsSpaceAdapter } from '../adapters/space.adapter';
import { useExperimentsUIStore } from '../store/ui.store';
import { ensureExperimentsPortsRegistered } from './ports.bootstrap';

ensureExperimentsPortsRegistered();

export function useExperimentsWorkspaceCoordinator(propProjectId?: string) {
  const space = useActiveExperimentsSpaceAdapter(propProjectId);
  useExperimentsRealtimeAdapter(space.spaceId);

  const resetScopeSelection = useExperimentsUIStore((s) => s.resetScopeSelection);
  const setSidebarOpen = useExperimentsUIStore((s) => s.setSidebarOpen);
  const setInspectorOpen = useExperimentsUIStore((s) => s.setInspectorOpen);
  const setActiveRunId = useExperimentsUIStore((s) => s.setActiveRunId);
  const setSelectedGroupId = useExperimentsUIStore((s) => s.setSelectedGroupId);

  const prevSpaceIdRef = useRef<string | null>(space.spaceId);

  useEffect(() => {
    const deepLinkedGroupId = readDeepLinkedGroupIdFromLocation();
    if (deepLinkedGroupId) {
      setSelectedGroupId(deepLinkedGroupId);
    }
    const deepLinkedRunId = readDeepLinkedRunIdFromLocation();
    if (deepLinkedRunId) {
      setActiveRunId(deepLinkedRunId);
    }
  }, [setActiveRunId, setSelectedGroupId]);

  useEffect(() => {
    if (prevSpaceIdRef.current && space.spaceId && prevSpaceIdRef.current !== space.spaceId) {
      resetScopeSelection();
    }
    prevSpaceIdRef.current = space.spaceId;
  }, [space.spaceId, resetScopeSelection]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }
    if (window.matchMedia(MEDIA_QUERY_TABLET).matches) {
      setSidebarOpen(false);
      setInspectorOpen(false);
    }
    return subscribeMediaQuery(MEDIA_QUERY_TABLET, (matches) => {
      if (matches) {
        setSidebarOpen(false);
        setInspectorOpen(false);
      }
    });
  }, [setSidebarOpen, setInspectorOpen]);

  return space;
}
