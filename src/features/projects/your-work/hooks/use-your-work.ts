'use client';

import { useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { getCanonicalSpaceId } from '@/shared/lib/space-scope';
import { useProjectsQuery } from '@/features/projects/shell/hooks/use-project';
import { getYourWork } from '../services/your-work.service';
import {
  yourWorkSummaryResponseSchema,
  type YourWorkItem,
  type YourWorkActivityEvent,
  type YourWorkSummaryResponse,
  type YourWorkRecentItem,
} from '../schemas/your-work.schema';
import {
  createProjectMap,
  calculateStatusBreakdown,
  calculatePriorityBreakdown,
  type ProjectMap,
} from '../utils/your-work.utils';

export function useYourWork(spaceId?: string) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const {
    projects = [],
    isLoading: isLoadingProjects,
    isError: isProjectsError,
  } = useProjectsQuery();

  const currentUserId = user?.id;

  const {
    data: rawData,
    isLoading: isLoadingYourWork,
    isRefetching,
    refetch,
    isError: isYourWorkError,
    error: yourWorkError,
  } = useQuery({
    queryKey: ['your-work', spaceId || getCanonicalSpaceId() || ''],
    queryFn: async ({ signal }): Promise<YourWorkSummaryResponse> => {
      const res = await getYourWork(spaceId, signal);
      const resObj = res as Record<string, unknown>;
      const unwrapped = (typeof res === 'object' && res !== null && 'data' in resObj ? resObj.data : res);
      const parsed = yourWorkSummaryResponseSchema.safeParse(unwrapped);
      return (parsed.success ? parsed.data : (unwrapped as YourWorkSummaryResponse)) || {};
    },
    enabled: Boolean(user),
    staleTime: 30_000,
  });

  const isError = isYourWorkError || isProjectsError;
  const error =
    yourWorkError ||
    (isProjectsError ? new Error('Failed to load projects') : null);

  // Transparently normalize rawData whether directly returned or enveloped
  const payload = useMemo<YourWorkSummaryResponse | null>(() => {
    if (!rawData) return null;
    const rawObj = rawData as Record<string, unknown>;
    return (typeof rawData === 'object' && rawData !== null && 'data' in rawObj && rawObj.data ? rawObj.data : rawData) as YourWorkSummaryResponse;
  }, [rawData]);

  const assigned: YourWorkItem[] = useMemo(
    () => payload?.assigned || [],
    [payload],
  );

  const created: YourWorkItem[] = useMemo(
    () => payload?.created || [],
    [payload],
  );

  const dueSoon: YourWorkItem[] = useMemo(
    () => payload?.dueSoon || [],
    [payload],
  );

  const overdue: YourWorkItem[] = useMemo(
    () => payload?.overdue || [],
    [payload],
  );

  const activities: YourWorkActivityEvent[] = useMemo(
    () => payload?.activity || [],
    [payload],
  );

  const recent: YourWorkRecentItem[] = useMemo(
    () => payload?.recent || [],
    [payload],
  );

  const allWorkItems: YourWorkItem[] = useMemo(() => {
    const map = new Map<string, YourWorkItem>();
    [...assigned, ...created].forEach((item) => {
      if (item.id && !map.has(item.id)) {
        map.set(item.id, item);
      }
    });
    return Array.from(map.values());
  }, [assigned, created]);

  const statusBreakdown = useMemo(
    () => payload?.stateGroupBreakdown || calculateStatusBreakdown(assigned),
    [payload, assigned],
  );

  const priorityBreakdown = useMemo(
    () => payload?.priorityBreakdown || calculatePriorityBreakdown(assigned),
    [payload, assigned],
  );

  const spaceBreakdown = useMemo(() => {
    return Array.isArray(payload?.spaceBreakdown) ? payload.spaceBreakdown : [];
  }, [payload]);

  const workItemProjectMap: ProjectMap = useMemo(() => {
    const map = createProjectMap(projects);
    spaceBreakdown.forEach((space) => {
      map[space.spaceId] = {
        id: space.spaceId,
        name: space.spaceName,
        avatar: space.spaceAvatar || null,
      };
    });
    return map;
  }, [projects, spaceBreakdown]);

  const userData = useMemo(
    () =>
      payload?.userData ||
      (user
        ? {
            id: user.id,
            name: user.name,
            email: user.email,
            avatar: user.avatar,
            createdAt: (user as typeof user & { createdAt?: string }).createdAt,
          }
        : undefined),
    [payload, user],
  );

  const isEmpty = useMemo(() => {
    if (isLoadingYourWork || isLoadingProjects) return false;
    if (payload?.isEmpty !== undefined) return Boolean(payload.isEmpty);
    return allWorkItems.length === 0 && activities.length === 0;
  }, [
    isLoadingYourWork,
    isLoadingProjects,
    payload?.isEmpty,
    allWorkItems.length,
    activities.length,
  ]);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['your-work'] });
  };

  return {
    currentUserId,
    assigned,
    created,
    dueSoon,
    overdue,
    activities,
    recent,
    allWorkItems,
    statusBreakdown,
    priorityBreakdown,
    spaceBreakdown,
    workItemProjectMap,
    userData,
    isLoading: isLoadingYourWork || isLoadingProjects,
    isLoadingYourWork,
    isLoadingProjects,
    isRefetching,
    isError,
    error,
    isEmpty,
    refetch,
    invalidate,
  };
}

export default useYourWork;
