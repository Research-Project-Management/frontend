import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { groupClient } from '../clients/group.client';
import { experimentKeys } from '../keys';
import { sdkNotify } from '../ports';
import type { CreateGroupPayload, UpdateGroupPayload } from '../../types/group.types';

export function useGroupsQuery(spaceId: string | null) {
  return useQuery({
    queryKey: experimentKeys.groups(spaceId ?? '', false),
    queryFn: () => groupClient.list(spaceId ?? '', false),
    enabled: Boolean(spaceId),
  });
}

export function useDeletedGroupsQuery(spaceId: string | null, enabled = true) {
  return useQuery({
    queryKey: experimentKeys.groups(spaceId ?? '', true),
    queryFn: async () => {
      const all = await groupClient.list(spaceId ?? '', true);
      return all.filter((g) => Boolean(g.deletedAt));
    },
    enabled: Boolean(spaceId && enabled),
  });
}

export function useGroupImpactQuery(
  spaceId: string | null,
  groupId: string | null,
  enabled = true,
) {
  return useQuery({
    queryKey: experimentKeys.groupImpact(spaceId ?? '', groupId ?? ''),
    queryFn: () => groupClient.getImpact(spaceId ?? '', groupId ?? ''),
    enabled: Boolean(spaceId && groupId && enabled),
  });
}

export function useRestoreGroupMutation(spaceId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return groupClient.restore(spaceId, id);
    },
    onSuccess: () => {
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.all(spaceId) });
      }
      sdkNotify.success('Experiment group restored', { id: 'exp-group-restore' });
    },
    onError: (err) => {
      sdkNotify.error(err instanceof Error ? err.message : 'Failed to restore experiment group', {
        id: 'exp-group-restore-err',
      });
    },
  });
}

export function useHardDeleteGroupMutation(spaceId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return groupClient.hardRemove(spaceId, id);
    },
    onSuccess: () => {
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.all(spaceId) });
      }
      sdkNotify.success('Experiment group permanently deleted', { id: 'exp-group-hard-del' });
    },
    onError: (err) => {
      sdkNotify.error(
        err instanceof Error ? err.message : 'Failed to permanently delete experiment group',
        { id: 'exp-group-hard-del-err' },
      );
    },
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
        void qc.invalidateQueries({ queryKey: experimentKeys.all(spaceId) });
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

export function useExperimentLibraryPapersQuery(spaceId: string | null, enabled = true) {
  return useQuery({
    queryKey: experimentKeys.libraryPapers(spaceId ?? ''),
    queryFn: () => groupClient.listLibraryPapers(spaceId ?? ''),
    enabled: Boolean(spaceId && enabled),
  });
}

export function useExperimentWorkItemsQuery(spaceId: string | null, enabled = true) {
  return useQuery({
    queryKey: experimentKeys.workItems(spaceId ?? ''),
    queryFn: () => groupClient.listWorkItems(spaceId ?? ''),
    enabled: Boolean(spaceId && enabled),
  });
}

export function useExperimentWorkItemLinksQuery(
  spaceId: string | null,
  entityId: string | null,
  enabled = true,
) {
  return useQuery({
    queryKey: experimentKeys.workItemLinks(spaceId ?? '', entityId ?? ''),
    queryFn: () => groupClient.listWorkItemLinks(spaceId ?? '', entityId ?? ''),
    enabled: Boolean(spaceId && entityId && enabled),
  });
}

export function useLinkExperimentWorkItemMutation(spaceId: string | null, entityId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { workItemId: string; entityId: string; title?: string }) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return groupClient.linkWorkItem(spaceId, body);
    },
    onSuccess: () => {
      if (spaceId && entityId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.workItemLinks(spaceId, entityId) });
      }
      sdkNotify.success('Linked work item', { id: 'exp-wi-link' });
    },
    onError: (err) => {
      sdkNotify.error(err instanceof Error ? err.message : 'Failed to link work item', {
        id: 'exp-wi-link-err',
      });
    },
  });
}

export function useUnlinkExperimentWorkItemMutation(
  spaceId: string | null,
  entityId: string | null,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (workItemId: string) => {
      if (!spaceId || !entityId) throw new Error('Workspace space is not ready');
      return groupClient.unlinkWorkItem(spaceId, workItemId, entityId);
    },
    onSuccess: () => {
      if (spaceId && entityId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.workItemLinks(spaceId, entityId) });
      }
      sdkNotify.success('Unlinked work item', { id: 'exp-wi-unlink' });
    },
    onError: (err) => {
      sdkNotify.error(err instanceof Error ? err.message : 'Failed to unlink work item', {
        id: 'exp-wi-unlink-err',
      });
    },
  });
}

export function useExperimentManuscriptPagesQuery(spaceScope: string | null, enabled = true) {
  return useQuery({
    queryKey: experimentKeys.manuscriptPages(spaceScope ?? ''),
    queryFn: () => groupClient.listManuscriptPages(spaceScope ?? ''),
    enabled: Boolean(spaceScope && enabled),
  });
}
