'use client';

import { useMemo } from 'react';
import { ensureExperimentsPortsRegistered } from '../../../core/coordinator/ports.bootstrap';
import { useExperimentsUIStore } from '../../../core/store/ui.store';
import { useRunsQuery } from '../../../sdk/queries/run.queries';
import { filterArtifacts } from '../domain/artifact.domain';
import {
  useArtifactsQuery,
  useCreateArtifactMutation,
  useDeleteArtifactMutation,
  useDownloadArtifactMutation,
  useLinkArtifactMutation,
  useUnlinkArtifactMutation,
  useUpdateArtifactStageMutation,
} from '../sdk/artifact.queries';
import type {
  ArtifactKind,
  ArtifactStage,
  CreateArtifactPayload,
} from '../types/artifact.types';

ensureExperimentsPortsRegistered();

export function useArtifactsCoordinator(
  spaceId: string | null,
  filters: { kind: ArtifactKind | null; stage: ArtifactStage | null },
  options?: { enabled?: boolean; fetchRuns?: boolean },
) {
  const enabled = options?.enabled ?? true;
  const query = useArtifactsQuery(
    spaceId,
    filters.kind ?? undefined,
    filters.stage ?? undefined,
    enabled,
  );
  const runsQuery = useRunsQuery(
    spaceId,
    { trashed: false, limit: 200, sortBy: 'createdAt', sortDir: 'desc' },
    enabled && (options?.fetchRuns ?? true),
  );
  const searchQuery = useExperimentsUIStore((s) => s.viewSearchQuery);

  const allArtifacts = useMemo(() => query.data ?? [], [query.data]);
  const availableRuns = useMemo(() => runsQuery.data?.items ?? [], [runsQuery.data]);
  const visibleArtifacts = useMemo(
    () =>
      filterArtifacts(allArtifacts, {
        kind: filters.kind,
        stage: filters.stage,
        query: searchQuery,
      }),
    [allArtifacts, filters.kind, filters.stage, searchQuery],
  );

  return {
    allArtifacts,
    visibleArtifacts,
    availableRuns,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  };
}

export function useArtifactMutationsCoordinator(spaceId: string | null) {
  const createMutation = useCreateArtifactMutation(spaceId);
  const downloadMutation = useDownloadArtifactMutation(spaceId);
  const linkMutation = useLinkArtifactMutation(spaceId);
  const unlinkMutation = useUnlinkArtifactMutation(spaceId);
  const stageMutation = useUpdateArtifactStageMutation(spaceId);
  const deleteMutation = useDeleteArtifactMutation(spaceId);

  return {
    createArtifact: (
      body: CreateArtifactPayload,
      options?: { file?: File | null; onProgress?: (pct: number) => void },
    ) =>
      createMutation.mutateAsync({
        body,
        file: options?.file,
        onProgress: options?.onProgress,
      }),
    isCreating: createMutation.isPending,
    downloadArtifact: downloadMutation.mutate,
    isDownloading: downloadMutation.isPending,
    linkToRun: linkMutation.mutateAsync,
    isLinking: linkMutation.isPending,
    unlinkFromRun: unlinkMutation.mutateAsync,
    isUnlinking: unlinkMutation.isPending,
    updateStage: stageMutation.mutate,
    deleteArtifact: deleteMutation.mutateAsync,
    isDeleting: deleteMutation.isPending,
  };
}
