'use client';

import React, { createContext, useContext, useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { useYourWork } from '../hooks/use-your-work';
import { useSpaceStore } from '@/features/shell/store/space.store';
import { isPersonalSpaceRoute } from '@/features/shell/lib/space-routing';
import {
  calculateStatusBreakdown,
  calculatePriorityBreakdown,
  getWorkItemProjectId,
} from '../utils/your-work.utils';
import type {
  YourWorkItem,
  YourWorkActivityEvent,
  YourWorkRecentItem,
  ProjectWorkloadBreakdown,
  UserProfileData,
} from '../schemas/your-work.schema';
import type { ProjectMap } from '../utils/your-work.utils';

export interface SelectedWorkItemState {
  workItemId: string;
  projectId: string;
  workItem?: YourWorkItem;
}

export interface YourWorkContextType {
  currentUserId?: string | null;
  // Selected project state
  selectedProjectId: string | null;
  selectedProject: ProjectWorkloadBreakdown | null;
  setSelectedProjectId: (projectId: string | null) => void;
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
  projectBreakdown: ProjectWorkloadBreakdown[];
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

  const [selectedProjectId, setSelectedProjectIdState] = useState<string | null>(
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
        setSelectedProjectIdState(proj);
        return;
      }
    }
    if (spaceChanged) {
      setSelectedProjectIdState(activeSpaceProjectId);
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

  const setSelectedProjectId = useCallback((id: string | null) => {
    setSelectedProjectIdState(id);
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

  // Filter items if a project is selected
  const filteredAssigned = useMemo(() => {
    if (!selectedProjectId) return base.assigned;
    return base.assigned.filter((t) => getWorkItemProjectId(t) === selectedProjectId);
  }, [base.assigned, selectedProjectId]);

  const filteredCreated = useMemo(() => {
    if (!selectedProjectId) return base.created;
    return base.created.filter((t) => getWorkItemProjectId(t) === selectedProjectId);
  }, [base.created, selectedProjectId]);

  const filteredDueSoon = useMemo(() => {
    if (!selectedProjectId) return base.dueSoon;
    return base.dueSoon.filter((item) => getWorkItemProjectId(item) === selectedProjectId);
  }, [base.dueSoon, selectedProjectId]);

  const filteredOverdue = useMemo(() => {
    if (!selectedProjectId) return base.overdue;
    return base.overdue.filter((item) => getWorkItemProjectId(item) === selectedProjectId);
  }, [base.overdue, selectedProjectId]);

  const filteredRecent = useMemo(() => {
    if (!selectedProjectId) return base.recent;
    return base.recent.filter((item) => {
      const itemSpaceId = item.spaceId || item.project?.id || item.projectId;
      return itemSpaceId === selectedProjectId;
    });
  }, [base.recent, selectedProjectId]);

  const filteredActivities = useMemo(() => {
    if (!selectedProjectId) return base.activities;
    return base.activities.filter((act) => {
      const actProjId = typeof act.project === 'object' ? act.project?.id : act.project;
      return actProjId === selectedProjectId;
    });
  }, [base.activities, selectedProjectId]);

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
    (workItemId: string, fallbackProjectId?: string) => {
      const workItem = filteredAllWorkItems.find((t) => t.id === workItemId);
      const projectId = workItem ? getWorkItemProjectId(workItem) : fallbackProjectId || null;

      if (projectId) {
        setSelectedWorkItem({
          workItemId,
          projectId,
          workItem,
        });
      }
    },
    [filteredAllWorkItems],
  );

  const closeWorkItem = useCallback(() => {
    setSelectedWorkItem(null);
  }, []);

  // Selected project metadata
  const selectedProject = useMemo(() => {
    if (!selectedProjectId) return null;
    return (
      base.projectBreakdown.find((p) => p.projectId === selectedProjectId) || null
    );
  }, [base.projectBreakdown, selectedProjectId]);

  // Recompute breakdowns for the filtered view (prefer server breakdown when unfiltered)
  const statusBreakdown = useMemo(() => {
    if (!selectedProjectId) return base.statusBreakdown;
    if (selectedProject?.stateGroupBreakdown) return selectedProject.stateGroupBreakdown;
    return calculateStatusBreakdown(filteredAssigned);
  }, [base.statusBreakdown, filteredAssigned, selectedProjectId, selectedProject]);

  const priorityBreakdown = useMemo(() => {
    if (!selectedProjectId) return base.priorityBreakdown;
    return calculatePriorityBreakdown(filteredAssigned);
  }, [base.priorityBreakdown, filteredAssigned, selectedProjectId]);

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
      selectedProjectId,
      selectedProject,
      setSelectedProjectId,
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
      projectBreakdown: base.projectBreakdown,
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
      selectedProjectId,
      selectedProject,
      setSelectedProjectId,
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
      base.projectBreakdown,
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
