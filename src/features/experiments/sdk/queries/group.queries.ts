import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { groupClient } from '../clients/group.client';
import { experimentKeys } from '../keys';
import { sdkNotify } from '../ports';
import type { CreateGroupPayload, UpdateGroupPayload } from '../../types/group.types';

export function useGroupsQuery(spaceId: string | null) {
  return useQuery({
    queryKey: experimentKeys.groups(spaceId ?? ''),
    queryFn: () => groupClient.list(spaceId ?? ''),
    enabled: Boolean(spaceId),
  });
}

export function useCreateGroupMutation(spaceId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateGroupPayload) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return groupClient.create(spaceId, body);
    },
    onSuccess: () => {
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.groups(spaceId) });
      }
      sdkNotify.success('Experiment group created', { id: 'exp-group-create' });
    },
    onError: (err) => {
      sdkNotify.error(err instanceof Error ? err.message : 'Failed to create experiment group', {
        id: 'exp-group-create-err',
      });
    },
  });
}

export function useUpdateGroupMutation(spaceId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdateGroupPayload }) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return groupClient.update(spaceId, id, body);
    },
    onSuccess: () => {
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.all(spaceId) });
      }
    },
    onError: (err) => {
      sdkNotify.error(err instanceof Error ? err.message : 'Failed to update experiment group', {
        id: 'exp-group-update-err',
      });
    },
  });
}

export function useDeleteGroupMutation(spaceId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return groupClient.remove(spaceId, id);
    },
    onSuccess: () => {
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.all(spaceId) });
      }
      sdkNotify.success('Experiment group moved to trash', { id: 'exp-group-delete' });
    },
    onError: (err) => {
      sdkNotify.error(err instanceof Error ? err.message : 'Failed to delete experiment group', {
        id: 'exp-group-delete-err',
      });
    },
  });
}
