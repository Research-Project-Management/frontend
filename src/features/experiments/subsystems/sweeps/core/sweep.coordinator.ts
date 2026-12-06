'use client';

import { useMemo } from 'react';
import { ensureExperimentsPortsRegistered } from '../../../core/coordinator/ports.bootstrap';
import { useExperimentsUIStore } from '../../../core/store/ui.store';
import { filterSweeps } from '../domain/sweep.domain';
import {
  useCreateSweepMutation,
  useDeleteSweepMutation,
  useSweepAnalysisQuery,
  useSweepsQuery,
} from '../sdk/sweep.queries';
import type { SweepMethod } from '../types/sweep.types';

ensureExperimentsPortsRegistered();

export function useSweepsCoordinator(
  spaceId: string | null,
  methodFilter: SweepMethod | null,
) {
  const query = useSweepsQuery(spaceId);
  const deleteMutation = useDeleteSweepMutation(spaceId);
  const searchQuery = useExperimentsUIStore((s) => s.searchQuery);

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
    deleteSweep: deleteMutation.mutate,
    isDeleting: deleteMutation.isPending,
  };
}

export function useSweepDetailCoordinator(spaceId: string | null, sweepId: string | null) {
  const query = useSweepAnalysisQuery(spaceId, sweepId);
  return {
    analysis: query.data ?? null,
    isLoading: query.isLoading,
  };
}

export function useSweepMutationsCoordinator(spaceId: string | null) {
  const createMutation = useCreateSweepMutation(spaceId);
  return {
    createSweep: createMutation.mutateAsync,
    isCreating: createMutation.isPending,
  };
}
