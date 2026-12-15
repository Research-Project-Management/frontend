'use client';

import { useMemo } from 'react';
import { ensureExperimentsPortsRegistered } from '../../../core/coordinator/ports.bootstrap';
import { useExperimentsUIStore } from '../../../core/store/ui.store';
import { filterSweeps } from '../domain/sweep.domain';
import {
  useAskSweepTrialMutation,
  useCreateSweepMutation,
  useDeleteSweepMutation,
  useSweepAnalysisQuery,
  useSweepsQuery,
  useUpdateSweepMutation,
} from '../sdk/sweep.queries';
import type { SweepMethod, UpdateSweepPayload } from '../types/sweep.types';

ensureExperimentsPortsRegistered();

export function useSweepsCoordinator(
  spaceId: string | null,
  methodFilter: SweepMethod | null,
  options?: { enabled?: boolean },
) {
  const query = useSweepsQuery(spaceId, methodFilter ?? undefined, options?.enabled ?? true);
  const deleteMutation = useDeleteSweepMutation(spaceId);
  const searchQuery = useExperimentsUIStore((s) => s.viewSearchQuery);

  const allSweeps = useMemo(() => query.data ?? [], [query.data]);
  const visibleSweeps = useMemo(
    () => filterSweeps(allSweeps, { method: methodFilter, query: searchQuery }),
    [allSweeps, methodFilter, searchQuery],
  );

  return {
    allSweeps,
    visibleSweeps,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    deleteSweep: deleteMutation.mutateAsync,
    isDeleting: deleteMutation.isPending,
  };
}

export function useSweepDetailCoordinator(spaceId: string | null, sweepId: string | null) {
  const query = useSweepAnalysisQuery(spaceId, sweepId);
  const askMutation = useAskSweepTrialMutation(spaceId);
  const updateMutation = useUpdateSweepMutation(spaceId);
  return {
    analysis: query.data ?? null,
    isLoading: query.isLoading,
    askNextTrial: () => (sweepId ? askMutation.mutateAsync(sweepId) : Promise.resolve(null)),
    isAskingTrial: askMutation.isPending,
    updateSweep: (body: UpdateSweepPayload) =>
      sweepId ? updateMutation.mutateAsync({ sweepId, body }) : Promise.resolve(null),
    isUpdatingSweep: updateMutation.isPending,
  };
}

export function useSweepMutationsCoordinator(spaceId: string | null) {
  const createMutation = useCreateSweepMutation(spaceId);
  return {
    createSweep: createMutation.mutateAsync,
    isCreating: createMutation.isPending,
  };
}
