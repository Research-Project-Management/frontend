import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { groupClient } from '../clients/group.client';
import { experimentKeys } from '../keys';
import { sdkNotify, sdkNotifyError } from '../ports';
import type { CreateGroupPayload, UpdateGroupPayload } from '../../types/group.types';

export function useGroupsQuery(spaceId: string | null, enabled = true) {
  return useQuery({
    queryKey: experimentKeys.groups(spaceId ?? '', false),
    queryFn: () => groupClient.list(spaceId ?? '', false),
    enabled: Boolean(spaceId && enabled),
    staleTime: 15_000,
  });
}

export function useDomainSpecsQuery(spaceId: string | null, enabled = true) {
  return useQuery({
    queryKey: experimentKeys.domainSpecs(spaceId ?? ''),
    queryFn: () => groupClient.listDomainSpecs(spaceId ?? ''),
    enabled: Boolean(spaceId && enabled),
    staleTime: Infinity,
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
    onSuccess: (res) => {
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.groupsPrefix(spaceId) });
        void qc.invalidateQueries({ queryKey: experimentKeys.runsPrefix(spaceId) });
        void qc.invalidateQueries({ queryKey: experimentKeys.runFacetsPrefix(spaceId) });
      }
      sdkNotify.success(
        res?.name ? `Group "${res.name}" restored` : 'Group restored',
        { id: 'exp-group-mutation' },
      );
    },
    onError: (err) => {
      sdkNotifyError('Failed to restore group', err, 'exp-group-mutation-err');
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
        void qc.invalidateQueries({ queryKey: experimentKeys.groupsPrefix(spaceId) });
        void qc.invalidateQueries({ queryKey: experimentKeys.runsPrefix(spaceId) });
        void qc.invalidateQueries({ queryKey: experimentKeys.runFacetsPrefix(spaceId) });
      }
      sdkNotify.success('Group permanently deleted', { id: 'exp-group-mutation' });
    },
    onError: (err) => {
      sdkNotifyError('Failed to delete group permanently', err, 'exp-group-mutation-err');
    },
  });
}

export type CreateGroupInput = CreateGroupPayload & { silent?: boolean };

export function useCreateGroupMutation(spaceId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ silent: _silent, ...body }: CreateGroupInput) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return groupClient.create(spaceId, body);
    },
    onSuccess: (res, variables) => {
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.groupsPrefix(spaceId) });
      }
      if (!variables.silent) {
        sdkNotify.success(`Group "${res.name}" created`, { id: 'exp-group-mutation' });
      }
    },
    onError: (err) => {
      sdkNotifyError('Failed to create group', err, 'exp-group-create-err');
    },
  });
}

export function useUpdateGroupMutation(spaceId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      body,
    }: {
      id: string;
      body: UpdateGroupPayload;
      silentError?: boolean;
    }) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return groupClient.update(spaceId, id, body);
    },
    onSuccess: (_res, variables) => {
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.groupsPrefix(spaceId) });
        if (variables.body.name !== undefined) {
          void qc.invalidateQueries({ queryKey: experimentKeys.runsPrefix(spaceId) });
        }
      }
    },
    onError: (err, variables) => {
      if (!variables.silentError) {
        sdkNotifyError('Failed to update group', err, 'exp-group-update-err');
      }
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
        void qc.invalidateQueries({ queryKey: experimentKeys.groupsPrefix(spaceId) });
        void qc.invalidateQueries({ queryKey: experimentKeys.runsPrefix(spaceId) });
        void qc.invalidateQueries({ queryKey: experimentKeys.runFacetsPrefix(spaceId) });
      }
      sdkNotify.success('Group moved to trash', { id: 'exp-group-mutation' });
    },
    onError: (err) => {
      sdkNotifyError('Failed to delete group', err, 'exp-group-mutation-err');
    },
  });
}

export function useExperimentLibraryPapersQuery(
  spaceId: string | null,
  enabled = true,
  search?: string,
) {
  const cleanSearch = search?.trim() ?? '';
  const scopeSpaceId = spaceId ?? '';
  return useQuery({
    queryKey: experimentKeys.libraryPapers(scopeSpaceId, cleanSearch),
    queryFn: () =>
      groupClient.listLibraryPapers(scopeSpaceId, cleanSearch || undefined),
    enabled: Boolean(spaceId && enabled),
    placeholderData: (previousData, previousQuery) =>
      previousQuery?.queryKey[1] === scopeSpaceId ? previousData : undefined,
  });
}

export function useExperimentWorkItemsQuery(
  spaceId: string | null,
  enabled = true,
  search?: string,
) {
  const cleanSearch = search?.trim() ?? '';
  const scopeSpaceId = spaceId ?? '';
  return useQuery({
    queryKey: experimentKeys.workItems(scopeSpaceId, cleanSearch),
    queryFn: () =>
      groupClient.listWorkItems(scopeSpaceId, cleanSearch || undefined),
    enabled: Boolean(spaceId && enabled),
    placeholderData: (previousData, previousQuery) =>
      previousQuery?.queryKey[1] === scopeSpaceId ? previousData : undefined,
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
    mutationFn: (body: {
      workItemId: string;
      entityId: string;
      experimentId?: string;
      runId?: string;
      title: string;
    }) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return groupClient.linkWorkItem(spaceId, body);
    },
    onSuccess: (_res, variables) => {
      if (spaceId) {
        const targetEntityId = variables.entityId || entityId;
        if (targetEntityId) {
          void qc.invalidateQueries({
            queryKey: experimentKeys.workItemLinks(spaceId, targetEntityId),
          });
        }
        if (entityId && entityId !== variables.entityId) {
          void qc.invalidateQueries({
            queryKey: experimentKeys.workItemLinks(spaceId, entityId),
          });
        }
      }
      sdkNotify.success('Work item linked', { id: 'exp-wi-link' });
    },
    onError: (err) => {
      sdkNotifyError('Failed to link work item', err, 'exp-wi-link-err');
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
      sdkNotify.success('Work item unlinked', { id: 'exp-wi-unlink' });
    },
    onError: (err) => {
      sdkNotifyError('Failed to unlink work item', err, 'exp-wi-unlink-err');
    },
  });
}

export function useExperimentPagesQuery(spaceScope: string | null, enabled = true) {
  return useQuery({
    queryKey: experimentKeys.experimentPages(spaceScope ?? ''),
    queryFn: () => groupClient.listExperimentPages(spaceScope ?? ''),
    enabled: Boolean(spaceScope && enabled),
  });
}
