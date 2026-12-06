'use client';

import { useMemo } from 'react';
import {
  collectDevices,
  collectMetricKeys,
  exportRunsToCsv,
  filterRuns,
  sortRuns,
} from '../../domain/run.domain';
import { sdkNotify } from '../../sdk/ports';
import {
  useCreateRunMutation,
  useDeleteRunsMutation,
  useHardDeleteRunsMutation,
  useRestoreRunsMutation,
  useRunLogsQuery,
  useRunMetricsQuery,
  useRunsQuery,
  useUpdateRunMutation,
} from '../../sdk/queries/run.queries';
import type { ExperimentRunItem } from '../../types/run.types';
import { triggerTextFileDownload } from '../adapters/download.adapter';
import { useExperimentsUIStore } from '../store/ui.store';
import { ensureExperimentsPortsRegistered } from './ports.bootstrap';

ensureExperimentsPortsRegistered();

export function downloadRunsAsCsv(
  runs: readonly ExperimentRunItem[],
  filename = 'experiment-runs.csv',
): void {
  if (runs.length === 0) return;
  const csv = exportRunsToCsv(runs);
  triggerTextFileDownload(filename, csv, 'text/csv;charset=utf-8');
  sdkNotify.success(`Exported ${runs.length} runs to CSV`, { id: 'exp-runs-csv' });
}

export function useRunsCatalogCoordinator(spaceId: string | null) {
  const activeView = useExperimentsUIStore((s) => s.activeView);
  const selectedGroupId = useExperimentsUIStore((s) => s.selectedGroupId);
  const activeRunId = useExperimentsUIStore((s) => s.activeRunId);
  const searchQuery = useExperimentsUIStore((s) => s.searchQuery);
  const searchMode = useExperimentsUIStore((s) => s.searchMode);
  const statusFilter = useExperimentsUIStore((s) => s.statusFilter);
  const deviceFilter = useExperimentsUIStore((s) => s.deviceFilter);
  const markerFilters = useExperimentsUIStore((s) => s.markerFilters);
  const displayOptions = useExperimentsUIStore((s) => s.displayOptions);
  const runPageLimit = useExperimentsUIStore((s) => s.runPageLimit);
  const loadMoreRuns = useExperimentsUIStore((s) => s.loadMoreRuns);

  const isTrashView = activeView === 'trash';
  const activeRunsQuery = useRunsQuery(spaceId, false, runPageLimit);
  const trashRunsQuery = useRunsQuery(spaceId, true, runPageLimit);

  const sourceQuery = isTrashView ? trashRunsQuery : activeRunsQuery;
  const allActiveRuns = useMemo(() => activeRunsQuery.data?.items ?? [], [activeRunsQuery.data]);
  const allTrashRuns = useMemo(() => trashRunsQuery.data?.items ?? [], [trashRunsQuery.data]);
  const baseRuns = isTrashView ? allTrashRuns : allActiveRuns;
  const totalInSource = sourceQuery.data?.total ?? baseRuns.length;
  const hasMoreRuns = baseRuns.length < totalInSource && runPageLimit < 500;

  const availableDevices = useMemo(() => collectDevices(allActiveRuns), [allActiveRuns]);

  const filteredRuns = useMemo(() => {
    const preFiltered = filterRuns(baseRuns, {
      search: searchQuery,
      searchMode,
      status: statusFilter,
      device: deviceFilter,
      experimentId: !isTrashView ? selectedGroupId : null,
      onlyStarred: activeView === 'starred' || markerFilters.includes('starred'),
      onlyBaselinesOrSota: activeView === 'benchmarks',
    });

    const afterMarkers = preFiltered.filter((run) => {
      if (markerFilters.includes('baseline') && !run.isBaseline) return false;
      if (markerFilters.includes('sota') && !run.isSota) return false;
      return true;
    });

    return sortRuns(afterMarkers, {
      orderBy: displayOptions.orderBy,
      orderDirection: displayOptions.orderDirection,
    });
  }, [
    baseRuns,
    searchQuery,
    searchMode,
    statusFilter,
    deviceFilter,
    isTrashView,
    selectedGroupId,
    activeView,
    markerFilters,
    displayOptions.orderBy,
    displayOptions.orderDirection,
  ]);

  const metricColumns = useMemo(
    () => collectMetricKeys(filteredRuns).slice(0, 4),
    [filteredRuns],
  );

  const activeRun = useMemo(() => {
    if (!activeRunId) return null;
    return (
      allActiveRuns.find((r) => r.id === activeRunId) ??
      allTrashRuns.find((r) => r.id === activeRunId) ??
      null
    );
  }, [activeRunId, allActiveRuns, allTrashRuns]);

  const counts = useMemo(
    () => ({
      all: allActiveRuns.length,
      starred: allActiveRuns.filter((r) => r.isStarred).length,
      benchmarks: allActiveRuns.filter((r) => r.isBaseline || r.isSota).length,
      trash: allTrashRuns.length,
    }),
    [allActiveRuns, allTrashRuns],
  );

  const activeFilterCount =
    (statusFilter ? 1 : 0) +
    (deviceFilter ? 1 : 0) +
    markerFilters.length;

  return {
    allActiveRuns,
    visibleRuns: filteredRuns,
    totalRuns: totalInSource,
    hasMoreRuns,
    loadMoreRuns,
    metricColumns,
    availableDevices,
    activeRun,
    counts,
    activeFilterCount,
    isTrashView,
    isLoading: sourceQuery.isLoading,
    isError: sourceQuery.isError,
    error: sourceQuery.error,
  };
}

export function useRunMutationsCoordinator(spaceId: string | null) {
  const createRun = useCreateRunMutation(spaceId);
  const updateRun = useUpdateRunMutation(spaceId);
  const deleteRuns = useDeleteRunsMutation(spaceId);
  const hardDeleteRuns = useHardDeleteRunsMutation(spaceId);
  const restoreRuns = useRestoreRunsMutation(spaceId);
  const clearSelectedRuns = useExperimentsUIStore((s) => s.clearSelectedRuns);
  const activeRunId = useExperimentsUIStore((s) => s.activeRunId);
  const setActiveRunId = useExperimentsUIStore((s) => s.setActiveRunId);

  return {
    createRun: createRun.mutateAsync,
    isCreating: createRun.isPending,
    updateRun: updateRun.mutate,
    updateRunAsync: updateRun.mutateAsync,
    isUpdating: updateRun.isPending,
    deleteRuns: async (ids: string[]) => {
      await deleteRuns.mutateAsync(ids);
      clearSelectedRuns();
      if (activeRunId && ids.includes(activeRunId)) {
        setActiveRunId(null);
      }
    },
    isDeleting: deleteRuns.isPending,
    hardDeleteRuns: async (ids: string[]) => {
      await hardDeleteRuns.mutateAsync(ids);
      clearSelectedRuns();
      if (activeRunId && ids.includes(activeRunId)) {
        setActiveRunId(null);
      }
    },
    isHardDeleting: hardDeleteRuns.isPending,
    restoreRuns: async (ids: string[]) => {
      await restoreRuns.mutateAsync(ids);
      clearSelectedRuns();
    },
    isRestoring: restoreRuns.isPending,
  };
}

export function useRunInspectorCoordinator(
  spaceId: string | null,
  runId: string | null,
  options: { fetchMetrics: boolean; fetchLogs: boolean; isLive?: boolean },
) {
  const metricsQuery = useRunMetricsQuery(
    spaceId,
    runId,
    options.fetchMetrics,
    Boolean(options.isLive),
  );
  const logsQuery = useRunLogsQuery(
    spaceId,
    runId,
    options.fetchLogs,
    Boolean(options.isLive),
  );

  return {
    metricPoints: metricsQuery.data ?? [],
    isLoadingMetrics: metricsQuery.isLoading,
    logs: logsQuery.data ?? [],
    isLoadingLogs: logsQuery.isLoading,
  };
}
