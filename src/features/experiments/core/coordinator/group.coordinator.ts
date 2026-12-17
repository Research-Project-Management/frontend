'use client';

import { useMemo } from 'react';
import {
  useCreateGroupMutation,
  useDeletedGroupsQuery,
  useDeleteGroupMutation,
  useDomainSpecsQuery,
  useExperimentLibraryPapersQuery,
  useExperimentWorkItemLinksQuery,
  useExperimentWorkItemsQuery,
  useGroupImpactQuery,
  useGroupsQuery,
  useHardDeleteGroupMutation,
  useLinkExperimentWorkItemMutation,
  useRestoreGroupMutation,
  useUnlinkExperimentWorkItemMutation,
  useUpdateGroupMutation,
} from '../../sdk/queries/group.queries';
import {
  buildLibraryPaperHref,
  buildWorkItemHref,
  openCompanionWithExperimentPrompt,
} from '../adapters/ai.adapter';
import { useExperimentsUIStore } from '../store/ui.store';
import { ensureExperimentsPortsRegistered } from './ports.bootstrap';

ensureExperimentsPortsRegistered();

export function useExperimentDomainSpecsCoordinator(
  spaceId: string | null,
  enabled = true,
) {
  return useDomainSpecsQuery(spaceId, enabled);
}

export function useExperimentGroupsCoordinator(
  spaceId: string | null,
  options?: { waitForBootstrap?: boolean },
) {
  const bootstrapReady = !options?.waitForBootstrap;
  const query = useGroupsQuery(spaceId, bootstrapReady);
  const activeView = useExperimentsUIStore((s) => s.activeView);
  const isTrashView = activeView === 'trash';
  const deletedQuery = useDeletedGroupsQuery(spaceId, isTrashView && bootstrapReady);
  const selectedGroupId = useExperimentsUIStore((s) => s.selectedGroupId);

  const groups = useMemo(() => query.data ?? [], [query.data]);
  const deletedGroups = useMemo(() => deletedQuery.data ?? [], [deletedQuery.data]);
  const activeGroup = useMemo(
    () => (selectedGroupId ? groups.find((g) => g.id === selectedGroupId) ?? null : null),
    [groups, selectedGroupId],
  );

  return {
    groups,
    deletedGroups,
    activeGroup,
    isLoading: isTrashView ? deletedQuery.isLoading : query.isLoading,
    isError: isTrashView ? deletedQuery.isError : query.isError,
    error: isTrashView ? deletedQuery.error : query.error,
  };
}

export function useGroupMutationsCoordinator(spaceId: string | null) {
  const createMutation = useCreateGroupMutation(spaceId);
  const updateMutation = useUpdateGroupMutation(spaceId);
  const deleteMutation = useDeleteGroupMutation(spaceId);
  const restoreMutation = useRestoreGroupMutation(spaceId);
  const hardDeleteMutation = useHardDeleteGroupMutation(spaceId);
  const selectedGroupId = useExperimentsUIStore((s) => s.selectedGroupId);
  const setSelectedGroupId = useExperimentsUIStore((s) => s.setSelectedGroupId);

  return {
    createGroup: createMutation.mutateAsync,
    isCreating: createMutation.isPending,
    updateGroup: updateMutation.mutateAsync,
    isUpdating: updateMutation.isPending,
    restoreGroup: restoreMutation.mutateAsync,
    isRestoring: restoreMutation.isPending,
    hardDeleteGroup: hardDeleteMutation.mutateAsync,
    isHardDeleting: hardDeleteMutation.isPending,
    deleteGroup: async (id: string) => {
      await deleteMutation.mutateAsync(id);
      if (selectedGroupId === id) {
        setSelectedGroupId(null);
      }
    },
    isDeleting: deleteMutation.isPending,
  };
}

export function useGroupDeletionImpactCoordinator(
  spaceId: string | null,
  groupId: string | null,
  enabled = true,
) {
  const query = useGroupImpactQuery(spaceId, groupId, enabled);
  return {
    impact: query.data ?? null,
    isLoading: query.isLoading,
  };
}

export function useExperimentLibraryPapersCoordinator(
  spaceId: string | null,
  enabled = true,
  search?: string,
) {
  const query = useExperimentLibraryPapersQuery(spaceId, enabled, search);
  return {
    papers: query.data ?? [],
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    getPaperHref: (paperId: string, isProject: boolean) =>
      buildLibraryPaperHref(paperId, spaceId, isProject),
  };
}

export function useRunCrossLinksCoordinator(
  spaceId: string | null,
  isProject: boolean,
  runId: string | null,
  workItemSearch?: string,
) {
  const workItemsQuery = useExperimentWorkItemsQuery(
    spaceId,
    Boolean(isProject && runId),
    workItemSearch,
  );
  const linksQuery = useExperimentWorkItemLinksQuery(spaceId, runId, Boolean(isProject && runId));
  const linkMutation = useLinkExperimentWorkItemMutation(spaceId, runId);
  const unlinkMutation = useUnlinkExperimentWorkItemMutation(spaceId, runId);

  return {
    workItems: workItemsQuery.data ?? [],
    isSearchingWorkItems: workItemsQuery.isFetching,
    links: linksQuery.data ?? [],
    isLoadingLinks: linksQuery.isLoading,
    linkWorkItem: linkMutation.mutateAsync,
    unlinkWorkItem: unlinkMutation.mutateAsync,
    isMutatingLink: linkMutation.isPending || unlinkMutation.isPending,
    getWorkItemHref: (itemKey: string) =>
      spaceId ? buildWorkItemHref(spaceId, itemKey) : '#',
    askAiAboutRun: (promptText: string) =>
      openCompanionWithExperimentPrompt(promptText, spaceId, isProject),
  };
}
