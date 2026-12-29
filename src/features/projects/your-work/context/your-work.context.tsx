'use client';

import React, { createContext, useContext, useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { useYourWork } from '../hooks/use-your-work';
import { useSpaceStore } from '@/features/shell/store/space.store';
import { isPersonalSpaceRoute } from '@/features/shell/lib/space-routing';
import {
  calculateStatusBreakdown,
  calculatePriorityBreakdown,
  getWorkItemSpaceId,
} from '../utils/your-work.utils';
import type {
  YourWorkItem,
  YourWorkActivityEvent,
  YourWorkRecentItem,
  SpaceWorkloadBreakdown,
  UserProfileData,
} from '../schemas/your-work.schema';
import type { ProjectMap } from '../utils/your-work.utils';

export interface SelectedWorkItemState {
  workItemId: string;
  spaceId: string;
  workItem?: YourWorkItem;
}

export interface YourWorkContextType {
  currentUserId?: string | null;
  // Selected space state
  selectedSpaceId: string | null;
  selectedSpace: SpaceWorkloadBreakdown | null;
  setSelectedSpaceId: (spaceId: string | null) => void;
  // Modal state & handlers
  selectedWorkItem: SelectedWorkItemState | null;
  openWorkItem: (workItemId: string, fallbackProjectId?: string) => void;
  closeWorkItem: () => void;
  // Filtered items & metrics
  allWorkItems: YourWorkItem[];
  assigned: YourWorkItem[];
  created: YourWorkItem[];
  dueSoon: YourWorkItem[];
  overdue: YourWorkItem[];
  activities: YourWorkActivityEvent[];
  recent: YourWorkRecentItem[];
  statusBreakdown: Record<string, number>;
  priorityBreakdown: Record<string, number>;
  spaceBreakdown: SpaceWorkloadBreakdown[];
  workItemProjectMap: ProjectMap;
  userData?: UserProfileData;
  // Raw / Unfiltered counts
  totalCounts: {
    assigned: number;
    created: number;
    dueSoon: number;
    overdue: number;
    activity: number;
  };
  // Loading & query status
  isLoading: boolean;
  isLoadingYourWork: boolean;
  isLoadingProjects: boolean;
  isRefetching: boolean;
  isError: boolean;
  error: Error | null;
  isEmpty: boolean;
  refetch: () => Promise<unknown>;
  invalidate: () => void;
}

const YourWorkContext = createContext<YourWorkContextType | null>(null);

export function YourWorkProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const activeSpace = useSpaceStore((s) => s.activeSpace);
  const activeSpaceProjectId =
    !isPersonalSpaceRoute(pathname) && activeSpace.type === 'project'
      ? activeSpace.spaceId
      : null;

  const [selectedSpaceId, setSelectedSpaceIdState] = useState<string | null>(
    activeSpaceProjectId
  );
  const prevActiveSpaceProjectIdRef = useRef<string | null | undefined>(undefined);
  // Personal Your Work is cross-space by default. When the shell is currently
  // inside a project, request that project scope directly instead of fetching
  // every project and filtering the result in the browser.
  const base = useYourWork(activeSpaceProjectId ?? undefined);

  // Sync with active space (Personal vs Project) or initial URL query parameter
  useEffect(() => {
    const isInitialMount = prevActiveSpaceProjectIdRef.current === undefined;
    const spaceChanged = prevActiveSpaceProjectIdRef.current !== activeSpaceProjectId;
    prevActiveSpaceProjectIdRef.current = activeSpaceProjectId;

    if (isInitialMount && typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search);
      const proj = urlParams.get('project');
      if (proj) {
        setSelectedSpaceIdState(proj);
        return;
      }
    }
    if (spaceChanged) {
      setSelectedSpaceIdState(activeSpaceProjectId);
      if (!isInitialMount && typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        if (activeSpaceProjectId) {
          url.searchParams.set('project', activeSpaceProjectId);
        } else {
          url.searchParams.delete('project');
        }
        window.history.replaceState(null, '', url.toString());
      }
    }
  }, [activeSpaceProjectId]);

  const setSelectedSpaceId = useCallback((id: string | null) => {
    setSelectedSpaceIdState(id);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (id) {
        url.searchParams.set('project', id);
      } else {
        url.searchParams.delete('project');
      }
      window.history.replaceState(null, '', url.toString());
    }
  }, []);

  // Filter items if a space is selected
  const filteredAssigned = useMemo(() => {
    if (!selectedSpaceId) return base.assigned;
    return base.assigned.filter((t) => getWorkItemSpaceId(t) === selectedSpaceId);
  }, [base.assigned, selectedSpaceId]);

  const filteredCreated = useMemo(() => {
    if (!selectedSpaceId) return base.created;
    return base.created.filter((t) => getWorkItemSpaceId(t) === selectedSpaceId);
  }, [base.created, selectedSpaceId]);

  const filteredDueSoon = useMemo(() => {
    if (!selectedSpaceId) return base.dueSoon;
    return base.dueSoon.filter((item) => getWorkItemSpaceId(item) === selectedSpaceId);
  }, [base.dueSoon, selectedSpaceId]);

  const filteredOverdue = useMemo(() => {
    if (!selectedSpaceId) return base.overdue;
    return base.overdue.filter((item) => getWorkItemSpaceId(item) === selectedSpaceId);
  }, [base.overdue, selectedSpaceId]);

  const filteredRecent = useMemo(() => {
    if (!selectedSpaceId) return base.recent;
    return base.recent.filter((item) => {
      const itemSpaceId = item.spaceId || item.project?.id;
      return itemSpaceId === selectedSpaceId;
    });
  }, [base.recent, selectedSpaceId]);

  const filteredActivities = useMemo(() => {
    if (!selectedSpaceId) return base.activities;
    return base.activities.filter((act) => {
      const actProjId = typeof act.project === 'object' ? act.project?.id : act.project;
      return actProjId === selectedSpaceId;
    });
  }, [base.activities, selectedSpaceId]);

  const filteredAllWorkItems = useMemo(() => {
    const map = new Map<string, YourWorkItem>();
    [...filteredAssigned, ...filteredCreated].forEach((t) => {
      if (t.id && !map.has(t.id)) {
        map.set(t.id, t);
      }
    });
    return Array.from(map.values());
  }, [filteredAssigned, filteredCreated]);

  const [selectedWorkItem, setSelectedWorkItem] = useState<SelectedWorkItemState | null>(null);

  const openWorkItem = useCallback(
    (workItemId: string, fallbackSpaceId?: string) => {
      const workItem = filteredAllWorkItems.find((t) => t.id === workItemId);
      const spaceId = workItem ? getWorkItemSpaceId(workItem) : fallbackSpaceId || null;

      if (spaceId) {
        setSelectedWorkItem({
          workItemId,
          spaceId,
          workItem,
        });
      }
    },
    [filteredAllWorkItems],
  );

  const closeWorkItem = useCallback(() => {
    setSelectedWorkItem(null);
  }, []);

  // Selected space metadata
  const selectedSpace = useMemo(() => {
    if (!selectedSpaceId) return null;
    return (
      base.spaceBreakdown.find((p) => p.spaceId === selectedSpaceId) || null
    );
  }, [base.spaceBreakdown, selectedSpaceId]);

  // Recompute breakdowns for the filtered view (prefer server breakdown when unfiltered)
  const statusBreakdown = useMemo(() => {
    if (!selectedSpaceId) return base.statusBreakdown;
    if (selectedSpace?.stateGroupBreakdown) return selectedSpace.stateGroupBreakdown;
    return calculateStatusBreakdown(filteredAssigned);
  }, [base.statusBreakdown, filteredAssigned, selectedSpaceId, selectedSpace]);

  const priorityBreakdown = useMemo(() => {
    if (!selectedSpaceId) return base.priorityBreakdown;
    return calculatePriorityBreakdown(filteredAssigned);
  }, [base.priorityBreakdown, filteredAssigned, selectedSpaceId]);

  const totalCounts = useMemo(
    () => ({
      assigned: base.assigned.length,
      created: base.created.length,
      dueSoon: base.dueSoon.length,
      overdue: base.overdue.length,
      activity: base.activities.length,
    }),
    [
      base.assigned.length,
      base.created.length,
      base.dueSoon.length,
      base.overdue.length,
      base.activities.length,
    ],
  );

  const contextValue: YourWorkContextType = useMemo(
    () => ({
      currentUserId: base.currentUserId,
      selectedSpaceId,
      selectedSpace,
      setSelectedSpaceId,
      selectedWorkItem,
      openWorkItem,
      closeWorkItem,
      allWorkItems: filteredAllWorkItems,
      assigned: filteredAssigned,
      created: filteredCreated,
      dueSoon: filteredDueSoon,
      overdue: filteredOverdue,
      activities: filteredActivities,
      recent: filteredRecent,
      statusBreakdown,
      priorityBreakdown,
      spaceBreakdown: base.spaceBreakdown,
      workItemProjectMap: base.workItemProjectMap,
      userData: base.userData,
      totalCounts,
      isLoading: base.isLoading,
      isLoadingYourWork: base.isLoadingYourWork,
      isLoadingProjects: base.isLoadingProjects,
      isRefetching: base.isRefetching,
      isError: base.isError,
      error: base.error,
      isEmpty: base.isEmpty,
      refetch: base.refetch,
      invalidate: base.invalidate,
    }),
    [
      base.currentUserId,
      selectedSpaceId,
      selectedSpace,
      setSelectedSpaceId,
      selectedWorkItem,
      openWorkItem,
      closeWorkItem,
      filteredAllWorkItems,
      filteredAssigned,
      filteredCreated,
      filteredDueSoon,
      filteredOverdue,
      filteredActivities,
      filteredRecent,
      statusBreakdown,
      priorityBreakdown,
      base.spaceBreakdown,
      base.workItemProjectMap,
      base.userData,
      totalCounts,
      base.isLoading,
      base.isLoadingYourWork,
      base.isLoadingProjects,
      base.isRefetching,
      base.isError,
      base.error,
      base.isEmpty,
      base.refetch,
      base.invalidate,
    ],
  );

  return (
    <YourWorkContext.Provider value={contextValue}>
      {children}
    </YourWorkContext.Provider>
  );
}

export function useOptionalYourWorkContext(): YourWorkContextType | null {
  return useContext(YourWorkContext);
}

export function useYourWorkContext(): YourWorkContextType {
  const context = useContext(YourWorkContext);
  if (!context) {
    throw new Error('useYourWorkContext must be used within a YourWorkProvider');
  }
  return context;
}
