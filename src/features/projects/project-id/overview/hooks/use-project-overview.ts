'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { OverviewService, overviewKeys } from '../services/overview.service';
import type { ProjectUpdateStatus } from '../types/overview.types';

export function useProjectOverview(projectId: string) {
  const queryClient = useQueryClient();
  const enabled = Boolean(projectId);

  const overviewQuery = useQuery({
    queryKey: overviewKeys.all(projectId),
    queryFn: ({ signal }) => OverviewService.getOverview(projectId, signal),
    enabled,
    staleTime: 60_000,
  });

  const activitiesQuery = useQuery({
    queryKey: overviewKeys.activities(projectId),
    queryFn: ({ signal }) =>
      OverviewService.getRecentActivities(projectId, 10, signal),
    enabled,
    staleTime: 30_000,
  });

  const updateDescriptionMutation = useMutation({
    mutationFn: (description: string) =>
      OverviewService.updateDescription(projectId, description),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: overviewKeys.all(projectId),
      });
    },
  });

  const createStatusUpdateMutation = useMutation({
    mutationFn: (input: { status: ProjectUpdateStatus; message: string }) =>
      OverviewService.createStatusUpdate(projectId, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: overviewKeys.all(projectId),
      });
    },
  });

  const deleteStatusUpdateMutation = useMutation({
    mutationFn: (updateId: string) =>
      OverviewService.deleteStatusUpdate(projectId, updateId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: overviewKeys.all(projectId),
      });
    },
  });

  return {
    overview: overviewQuery.data,
    activities: activitiesQuery.data?.items ?? [],
    isLoading: overviewQuery.isLoading,
    isLoadingActivities: activitiesQuery.isLoading,
    isError: overviewQuery.isError,
    error: overviewQuery.error as Error | null,
    refetch: () => {
      void overviewQuery.refetch();
      void activitiesQuery.refetch();
    },
    updateDescription: updateDescriptionMutation.mutateAsync,
    isSavingDescription: updateDescriptionMutation.isPending,
    createStatusUpdate: createStatusUpdateMutation.mutateAsync,
    isCreatingStatus: createStatusUpdateMutation.isPending,
    deleteStatusUpdate: deleteStatusUpdateMutation.mutateAsync,
    isDeletingStatus: deleteStatusUpdateMutation.isPending,
  };
}
