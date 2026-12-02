'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  ProjectArchiveService,
  projectArchiveKeys,
} from '@/features/projects/project-id/archives/services/archive.service';
import { invalidateItemRelatedQueries, itemKeys } from './use-query';

export interface ArchiveItemVariables {
  id: string;
  projectId?: string;
}

export const useArchiveItem = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, projectId }: ArchiveItemVariables) => {
      if (!projectId) {
        throw new Error('Missing projectId to archive work item');
      }
      return ProjectArchiveService.archiveItems(projectId, { workItemIds: [id] });
    },
    onSuccess: (_data, variables) => {
      invalidateItemRelatedQueries(queryClient, variables.projectId);
      if (variables.projectId) {
        void queryClient.invalidateQueries({
          queryKey: itemKeys.project(variables.projectId),
        });
        void queryClient.invalidateQueries({
          queryKey: projectArchiveKeys.all(variables.projectId),
        });
      }
      void queryClient.invalidateQueries({ queryKey: itemKeys.detail(variables.id) });
      void queryClient.invalidateQueries({ queryKey: ['your-work'] });
      toast.success('Work item archived');
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Failed to archive work item');
    },
  });
};

export const useRestoreItem = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, projectId }: ArchiveItemVariables) => {
      if (!projectId) {
        throw new Error('Missing projectId to restore work item');
      }
      return ProjectArchiveService.restoreItems(projectId, { workItemIds: [id] });
    },
    onSuccess: (_data, variables) => {
      invalidateItemRelatedQueries(queryClient, variables.projectId);
      if (variables.projectId) {
        void queryClient.invalidateQueries({
          queryKey: itemKeys.project(variables.projectId),
        });
        void queryClient.invalidateQueries({
          queryKey: projectArchiveKeys.all(variables.projectId),
        });
      }
      void queryClient.invalidateQueries({ queryKey: itemKeys.detail(variables.id) });
      void queryClient.invalidateQueries({ queryKey: ['your-work'] });
      toast.success('Work item restored');
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Failed to restore work item');
    },
  });
};
