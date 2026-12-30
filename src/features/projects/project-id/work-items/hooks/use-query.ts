'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { isPersonalSpaceId } from '@/shared/lib/space-scope';
import {
  clearOfflineWorkItemCache,
  readCachedProjectItems,
  writeCachedProjectItems,
} from '@/features/projects/project-id/work-items/utils/offline-db';
import {
  workItemApi,
  AVAILABLE_LABEL_COLORS,
  DEFAULT_LABEL_COLOR,
} from '@/features/projects/project-id/work-items/services/item.service';
import {
  DEFAULT_WORK_ITEM_PAGE_SIZE,
  MapDedupeMergeStrategy,
  resolveNextPageParam,
} from '@/features/projects/project-id/work-items/utils/pagination.strategy';
import type { Item } from '@/features/projects/project-id/work-items/types/item.types';
import { extractProjectFromResponse } from '@/features/projects/project-id/work-items/domain/work-item.domain';
import {
  projectKeys,
  fetchProject,
  fetchUserProjects,
  type Project,
} from '@/features/projects/shell/services/project.service';

export { AVAILABLE_LABEL_COLORS, DEFAULT_LABEL_COLOR };

export async function fetchWorkItemById(id: string): Promise<Item | null> {
  const res = await workItemApi.items.getById(id);
  return res?.workItem ?? null;
}

export const labelKeys = {
  all: ['labels'] as const,
  project: (projectId?: string) => ['labels', 'project', projectId] as const,
  scoped: (projectId?: string, type?: string) => {
    const normalizedType = !type || type === 'work-item' ? 'work_item' : type;
    return ['labels', projectId ?? 'default', normalizedType] as const;
  },
};

export const useLabelsQuery = (
  projectId?: string,
  type?: string,
  options?: { enabled?: boolean },
) =>
  useQuery({
    queryKey: labelKeys.scoped(projectId, type),
    queryFn: () =>
      workItemApi.labels.list(
        projectId,
        !type || type === 'work-item' ? 'work_item' : type,
      ),
    staleTime: 60_000,
    enabled:
      options?.enabled !== undefined ? options.enabled : Boolean(projectId),
  });

export const historyKeys = {
  activity: (id: string) => ['work-item-activity', id] as const,
};

export const useActivityLogs = (id: string) =>
  useQuery({
    queryKey: historyKeys.activity(id),
    queryFn: async () => {
      const res = await workItemApi.history.getActivityLogs(id);
      if (Array.isArray(res)) return res;
      if (res && 'activities' in res && Array.isArray(res.activities)) return res.activities;
      if (res && 'data' in res && Array.isArray(res.data)) return res.data;
      return [];
    },
    enabled: Boolean(id),
    staleTime: 30_000,
  });

// ── Query Keys ──────────────────────────────────────────────────────────────
export const stateKeys = {
  all: (projectId: string) => ['project-states', projectId] as const,
  counts: (projectId: string) => ['project-state-counts', projectId] as const,
};

export const useProjectStates = (projectId: string) =>
  useQuery({
    queryKey: stateKeys.all(projectId),
    queryFn: () => workItemApi.states.getStates(projectId),
    enabled: Boolean(projectId),
    staleTime: 5 * 60_000,
  });

type NormalizedQueryValue = string | string[] | number | boolean;

function normalizeQueryParams(
  params?: Record<string, string | string[] | number | boolean | undefined>,
): Record<string, NormalizedQueryValue> | undefined {
  if (!params) return undefined;
  const result: Record<string, NormalizedQueryValue> = {};
  const keys = Object.keys(params).sort((a, b) => a.localeCompare(b));
  for (const key of keys) {
    const val = params[key];
    if (val === undefined || val === null || val === '') continue;
    if (Array.isArray(val)) {
      if (val.length === 0) continue;
      result[key] = [...val].sort();
    } else {
      result[key] = val;
    }
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

export const itemKeys = {
  all: ['work-items'] as const,
  project: (
    projectId: string,
    params?: Record<string, string | string[] | number | boolean | undefined>,
  ) => {
    const normalized = normalizeQueryParams(params);
    return normalized
      ? (['work-items', projectId, normalized] as const)
      : (['work-items', projectId] as const);
  },
  detail: (id: string) => ['work-item', id] as const,
  comments: (id: string) => ['comments', id] as const,
  activity: (id: string) => ['work-item-activity', id] as const,
  labels: (scope: string, type?: string, projectId?: string) => ['labels', scope, type, projectId] as const,
};

// ── Queries ─────────────────────────────────────────────────────────────────

export const useProjectItems = (
  projectId: string,
  params?: Record<string, string | string[] | number | boolean | undefined>,
) =>
  useQuery({
    queryKey: itemKeys.project(projectId, params),
    queryFn: () => workItemApi.items.getProjectItems(projectId, params),
    enabled: Boolean(projectId),
    staleTime: 60_000,
    placeholderData: (prev) => prev,
  });

const workItemMergeStrategy = new MapDedupeMergeStrategy<Item>((item) => item.id);

export const useInfiniteProjectItems = (
  projectId: string,
  params?: Record<string, string | string[] | number | boolean | undefined>,
  pageSize: number = DEFAULT_WORK_ITEM_PAGE_SIZE,
) => {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const prevUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    const prevUserId = prevUserIdRef.current;
    prevUserIdRef.current = userId;
    if (prevUserId && prevUserId !== userId) {
      void clearOfflineWorkItemCache();
    }
  }, [userId]);

  const normalizedParams = useMemo(() => normalizeQueryParams(params), [params]);
  const isUnfiltered = !normalizedParams;
  const queryKey = useMemo(
    () => [...itemKeys.project(projectId, normalizedParams), 'infinite', pageSize] as const,
    [projectId, normalizedParams, pageSize],
  );

  useEffect(() => {
    if (!projectId || !userId || !isUnfiltered) return;
    let cancelled = false;
    const existing = queryClient.getQueryData(queryKey);
    if (existing) return;

    void readCachedProjectItems(projectId, undefined, userId).then((cachedItems) => {
      if (cancelled || !cachedItems || cachedItems.length === 0) return;
      if (queryClient.getQueryData(queryKey)) return;
      queryClient.setQueryData(queryKey, {
        pages: [cachedItems],
        pageParams: [1],
      });
    });

    return () => {
      cancelled = true;
    };
  }, [projectId, userId, isUnfiltered, queryClient, queryKey]);

  const query = useInfiniteQuery({
    queryKey,
    initialPageParam: 1,
    maxPages: 4,
    queryFn: async ({ pageParam }): Promise<Item[]> => {
      const res = await workItemApi.items.getProjectItems(projectId, {
        ...normalizedParams,
        page: pageParam,
        limit: pageSize,
      });
      return Array.isArray(res)
        ? (res as Item[])
        : ((res?.items ?? res?.workItems ?? []) as Item[]);
    },
    getNextPageParam: (lastPage, allPages, lastPageParam) =>
      resolveNextPageParam(lastPage, allPages, pageSize, lastPageParam),
    getPreviousPageParam: (_firstPage, _allPages, firstPageParam) =>
      firstPageParam > 1 ? firstPageParam - 1 : undefined,
    placeholderData: (prev) => prev,
    enabled: Boolean(projectId),
    staleTime: 60_000,
  });

  const firstFetchedPage = query.data?.pages?.[0];
  const firstPageParam = query.data?.pageParams?.[0];
  useEffect(() => {
    if (
      !projectId ||
      !userId ||
      !isUnfiltered ||
      !query.isFetchedAfterMount ||
      query.isPlaceholderData ||
      firstPageParam !== 1 ||
      !firstFetchedPage
    ) {
      return;
    }
    void writeCachedProjectItems(projectId, firstFetchedPage, userId);
  }, [
    projectId,
    userId,
    isUnfiltered,
    query.isFetchedAfterMount,
    query.isPlaceholderData,
    firstPageParam,
    firstFetchedPage,
  ]);

  const items = useMemo(
    () => workItemMergeStrategy.merge(query.data?.pages ?? []),
    [query.data?.pages],
  );

  return {
    items,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    hasNextPage: query.hasNextPage,
    isFetchingNextPage: query.isFetchingNextPage,
    fetchNextPage: query.fetchNextPage,
    hasPreviousPage: query.hasPreviousPage,
    isFetchingPreviousPage: query.isFetchingPreviousPage,
    fetchPreviousPage: query.fetchPreviousPage,
    refetch: query.refetch,
  };
};

function findCachedProject(queryClient: ReturnType<typeof useQueryClient>, projectId: string): Project | undefined {
  if (!projectId) return undefined;
  const byIdData = queryClient.getQueryData<Record<string, unknown>>(projectKeys.byId(projectId));
  const cachedProject = extractProjectFromResponse<Project>(byIdData);
  if (cachedProject) return cachedProject;
  const allData = queryClient.getQueryData<unknown>(projectKeys.all());
  if (!allData) return undefined;
  let list: Project[] = [];
  if (Array.isArray(allData)) {
    list = allData as Project[];
  } else if (typeof allData === 'object' && allData !== null) {
    const obj = allData as Record<string, unknown>;
    if (Array.isArray(obj.projects)) list = obj.projects as Project[];
    else if (typeof obj.data === 'object' && obj.data !== null && Array.isArray((obj.data as Record<string, unknown>).projects)) {
      list = (obj.data as Record<string, unknown>).projects as Project[];
    }
  }
  return list.find((p) => p.id === projectId || p.identifier === projectId || p.key === projectId);
}

export const useProjectDetails = (projectId: string) => {
  const queryClient = useQueryClient();
  const isPersonalSpace = isPersonalSpaceId(projectId);
  return useQuery({
    queryKey: projectKeys.byId(projectId),
    queryFn: () => fetchProject(projectId),
    enabled: Boolean(projectId) && !isPersonalSpace,
    staleTime: 2 * 60_000,
    placeholderData: () => {
      if (isPersonalSpace) return undefined;
      const cached = findCachedProject(queryClient, projectId);
      return cached ? { project: cached } : undefined;
    },
  });
};

export const useWorkspaceProjects = () =>
  useQuery({
    queryKey: projectKeys.all(),
    queryFn: async () => {
      const res = await fetchUserProjects('all');
      if (Array.isArray(res)) return res;
      if (res && typeof res === 'object' && 'projects' in res && Array.isArray((res as { projects: unknown[] }).projects)) {
        return (res as { projects: unknown[] }).projects;
      }
      return [];
    },
    enabled: true,
    staleTime: 60_000,
  });

export function prefetchProjectWorkspace(
  queryClient: ReturnType<typeof useQueryClient>,
  projectId?: string,
) {
  if (!projectId) return;
  if (!isPersonalSpaceId(projectId)) {
    void queryClient.prefetchQuery({
      queryKey: projectKeys.byId(projectId),
      queryFn: () => fetchProject(projectId),
      staleTime: 2 * 60_000,
    });
  }
  void queryClient.prefetchInfiniteQuery({
    queryKey: [...itemKeys.project(projectId), 'infinite', DEFAULT_WORK_ITEM_PAGE_SIZE] as const,
    initialPageParam: 1,
    queryFn: async ({ pageParam }): Promise<Item[]> => {
      const res = await workItemApi.items.getProjectItems(projectId, {
        page: pageParam,
        limit: DEFAULT_WORK_ITEM_PAGE_SIZE,
      });
      if (Array.isArray(res)) return res as Item[];
      return (res?.items ?? res?.workItems ?? []) as Item[];
    },
    staleTime: 60_000,
  });
  void queryClient.prefetchQuery({
    queryKey: stateKeys.all(projectId),
    queryFn: () => workItemApi.states.getStates(projectId),
    staleTime: 5 * 60_000,
  });
}

export function prefetchWorkItemDetail(
  queryClient: ReturnType<typeof useQueryClient>,
  workItemId?: string,
) {
  if (!workItemId) return;
  void queryClient.prefetchQuery({
    queryKey: historyKeys.activity(workItemId),
    queryFn: async () => {
      const res = await workItemApi.history.getActivityLogs(workItemId);
      if (Array.isArray(res)) return res;
      if (res && 'activities' in res && Array.isArray(res.activities)) return res.activities;
      if (res && 'data' in res && Array.isArray(res.data)) return res.data;
      return [];
    },
    staleTime: 30_000,
  });
}

export function invalidateItemRelatedQueries(
  queryClient: ReturnType<typeof useQueryClient>,
  projectId?: string,
) {
  if (projectId) {
    queryClient.invalidateQueries({
      queryKey: ['work-items', projectId],
      refetchType: 'active',
    });
    queryClient.invalidateQueries({ queryKey: ['project-state-counts', projectId] });
    queryClient.invalidateQueries({ queryKey: ['project-overview', projectId] });
    queryClient.invalidateQueries({ queryKey: ['project-analytics', projectId] });
    queryClient.invalidateQueries({ queryKey: ['project-analytics-dist', projectId] });
    queryClient.invalidateQueries({ queryKey: ['work-items-analytics', projectId] });
    queryClient.invalidateQueries({ queryKey: ['work-item-cpm', projectId] });
  } else {
    queryClient.invalidateQueries({ queryKey: ['work-items'] });
    queryClient.invalidateQueries({ queryKey: ['project-state-counts'] });
    queryClient.invalidateQueries({ queryKey: ['project-overview'] });
    queryClient.invalidateQueries({ queryKey: ['project-analytics'] });
    queryClient.invalidateQueries({ queryKey: ['project-analytics-dist'] });
    queryClient.invalidateQueries({ queryKey: ['work-items-analytics'] });
    queryClient.invalidateQueries({ queryKey: ['work-item-cpm'] });
  }
}
