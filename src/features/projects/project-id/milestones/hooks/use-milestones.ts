'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MilestoneService } from '../services/milestone.service';
import type {
  CreateMilestoneInput,
  MilestoneStatus,
  UpdateMilestoneInput,
} from '../types/milestone.types';

export const milestoneKeys = {
  all: (projectId: string) => ['project-milestones', projectId] as const,
  list: (projectId: string, status?: MilestoneStatus) =>
    ['project-milestones', projectId, 'list', status ?? 'all'] as const,
  detail: (projectId: string, milestoneId: string) =>
    ['project-milestones', projectId, 'detail', milestoneId] as const,
};

export function useMilestonesQuery(
  projectId: string,
  status?: MilestoneStatus,
) {
  return useQuery({
    queryKey: milestoneKeys.list(projectId, status),
    queryFn: () => MilestoneService.list(projectId, status),
    enabled: Boolean(projectId),
    staleTime: 30_000,
  });
}

export function useMilestoneDetailQuery(
  projectId: string,
  milestoneId: string | null,
) {
  return useQuery({
    queryKey: milestoneKeys.detail(projectId, milestoneId ?? ''),
    queryFn: () => MilestoneService.getById(projectId, milestoneId!),
    enabled: Boolean(projectId && milestoneId),
    staleTime: 30_000,
  });
}

export function useCreateMilestone(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateMilestoneInput) =>
      MilestoneService.create(projectId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: milestoneKeys.all(projectId) });
      queryClient.invalidateQueries({ queryKey: ['project-overview', projectId] });
      queryClient.invalidateQueries({ queryKey: ['work-items', projectId] });
    },
  });
}

export function useUpdateMilestone(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      milestoneId,
      input,
    }: {
      milestoneId: string;
      input: UpdateMilestoneInput;
    }) => MilestoneService.update(projectId, milestoneId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: milestoneKeys.all(projectId) });
      queryClient.invalidateQueries({ queryKey: ['project-overview', projectId] });
      queryClient.invalidateQueries({ queryKey: ['work-items', projectId] });
    },
  });
}

export function useDeleteMilestone(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (milestoneId: string) =>
      MilestoneService.remove(projectId, milestoneId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: milestoneKeys.all(projectId) });
      queryClient.invalidateQueries({ queryKey: ['project-overview', projectId] });
      queryClient.invalidateQueries({ queryKey: ['work-items', projectId] });
    },
  });
}

export function useLinkMilestoneWorkItems(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      milestoneId,
      workItemIds,
    }: {
      milestoneId: string;
      workItemIds: string[];
    }) => MilestoneService.linkWorkItems(projectId, milestoneId, workItemIds),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: milestoneKeys.all(projectId) });
      queryClient.invalidateQueries({ queryKey: ['project-overview', projectId] });
      queryClient.invalidateQueries({ queryKey: ['work-items', projectId] });
    },
  });
}

export function useUnlinkMilestoneWorkItem(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      milestoneId,
      workItemId,
    }: {
      milestoneId: string;
      workItemId: string;
    }) => MilestoneService.unlinkWorkItem(projectId, milestoneId, workItemId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: milestoneKeys.all(projectId) });
      queryClient.invalidateQueries({ queryKey: ['project-overview', projectId] });
      queryClient.invalidateQueries({ queryKey: ['work-items', projectId] });
    },
  });
}
