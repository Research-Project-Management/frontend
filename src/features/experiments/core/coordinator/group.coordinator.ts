'use client';

import { useMemo } from 'react';
import {
  useCreateGroupMutation,
  useDeleteGroupMutation,
  useGroupsQuery,
  useUpdateGroupMutation,
} from '../../sdk/queries/group.queries';
import { useExperimentsUIStore } from '../store/ui.store';
import { ensureExperimentsPortsRegistered } from './ports.bootstrap';

ensureExperimentsPortsRegistered();

export function useExperimentGroupsCoordinator(spaceId: string | null) {
  const query = useGroupsQuery(spaceId);
  const selectedGroupId = useExperimentsUIStore((s) => s.selectedGroupId);

  const groups = useMemo(() => query.data ?? [], [query.data]);
  const activeGroup = useMemo(
    () => (selectedGroupId ? groups.find((g) => g.id === selectedGroupId) ?? null : null),
    [groups, selectedGroupId],
  );

  return {
    groups,
    activeGroup,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  };
}

export function useGroupMutationsCoordinator(spaceId: string | null) {
  const createMutation = useCreateGroupMutation(spaceId);
  const updateMutation = useUpdateGroupMutation(spaceId);
  const deleteMutation = useDeleteGroupMutation(spaceId);
  const selectedGroupId = useExperimentsUIStore((s) => s.selectedGroupId);
  const setSelectedGroupId = useExperimentsUIStore((s) => s.setSelectedGroupId);

  return {
    createGroup: createMutation.mutateAsync,
    isCreating: createMutation.isPending,
    updateGroup: updateMutation.mutateAsync,
    isUpdating: updateMutation.isPending,
    deleteGroup: async (id: string) => {
      await deleteMutation.mutateAsync(id);
      if (selectedGroupId === id) {
        setSelectedGroupId(null);
      }
    },
    isDeleting: deleteMutation.isPending,
  };
}
