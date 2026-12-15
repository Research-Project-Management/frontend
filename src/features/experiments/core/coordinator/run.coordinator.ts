'use client';

import { useEffect, useMemo } from 'react';
import {
  collectDevices,
  collectMetricKeys,
  collectParamKeys,
  exportRunsToCsv,
} from '../../domain/run.domain';
import { parseVisualConditionRules } from '../view-models/run.vm';
import { sdkNotify } from '../../sdk/ports';
import {
  useAppendRunLogsMutation,
  useAppendRunMetricsMutation,
  useCloneRunMutation,
  useCreateRunMutation,
  useDeleteRunsMutation,
  useEmptyTrashMutation,
  useHardDeleteRunsMutation,
  useRestoreRunsMutation,
  useRunByIdQuery,
  useRunFacetsQuery,
  useRunLogsQuery,
  useRunMetricsQuery,
  useRunsImpactQuery,
  useRunsQuery,
  useUpdateRunMutation,
} from '../../sdk/queries/run.queries';
import type {
  ExperimentRunItem,
  ListLogsParams,
  ListRunsParams,
} from '../../types/run.types';
import { triggerTextFileDownload } from '../adapters/download.adapter';
import { useExperimentsUIStore } from '../store/ui.store';
import { ensureExperimentsPortsRegistered } from './ports.bootstrap';
import { useExperimentRunStreamsRealtimeCoordinator } from './realtime.coordinator';

ensureExperimentsPortsRegistered();

export function downloadRunsAsCsv(
  runs: readonly ExperimentRunItem[],
  filename = 'experiment-runs.csv',
): void {
  if (runs.length === 0) return;
  const csv = exportRunsToCsv(runs);
  triggerTextFileDownload(filename, csv, 'text/csv;charset=utf-8');
  sdkNotify.success(
    runs.length === 1 ? 'Exported 1 run to CSV' : `Exported ${runs.length} runs to CSV`,
    { id: 'exp-export-csv' },
  );
}

export function useRunsCatalogCoordinator(
  spaceId: string | null,
  options?: { waitForBootstrap?: boolean },
) {
  const bootstrapReady = !options?.waitForBootstrap;
  const activeView = useExperimentsUIStore((s) => s.activeView);
  const activeModal = useExperimentsUIStore((s) => s.activeModal);
  const selectedGroupId = useExperimentsUIStore((s) => s.selectedGroupId);
  const activeRunId = useExperimentsUIStore((s) => s.activeRunId);
  const searchQuery = useExperimentsUIStore((s) => s.catalogSearchQuery);
  const statusFilter = useExperimentsUIStore((s) => s.statusFilter);
  const deviceFilter = useExperimentsUIStore((s) => s.deviceFilter);
  const tagFilter = useExperimentsUIStore((s) => s.tagFilter);
  const stalledFilter = useExperimentsUIStore((s) => s.stalledFilter);
  const filterExpr = useExperimentsUIStore((s) => s.filterExpr);
  const collapseDdp = useExperimentsUIStore((s) => s.collapseDdp);
  const markerFilters = useExperimentsUIStore((s) => s.markerFilters);
  const displayOptions = useExperimentsUIStore((s) => s.displayOptions);
  const runPageIndex = useExperimentsUIStore((s) => s.runPageIndex);
  const setRunPageIndex = useExperimentsUIStore((s) => s.setRunPageIndex);
  const runPageSize = useExperimentsUIStore((s) => s.runPageSize);
  const setRunPageSize = useExperimentsUIStore((s) => s.setRunPageSize);

  const isTrashView = activeView === 'trash';
  const orderBy = displayOptions.orderBy;
  const serverSortBy: ListRunsParams['sortBy'] =
    orderBy === 'durationMs' || orderBy === 'name' || orderBy === 'status'
      ? orderBy
      : orderBy.startsWith('metric:')
        ? (`metric:${orderBy.slice('metric:'.length)}` as const)
        : orderBy.startsWith('param:')
          ? (`param:${orderBy.slice('param:'.length)}` as const)
          : 'createdAt';

  const queryParams = useMemo<ListRunsParams>(() => {
    const cleanSearch = searchQuery.trim() || undefined;
    const cleanExpr = filterExpr.trim() || undefined;
    return {
      experimentId: !isTrashView && selectedGroupId ? selectedGroupId : undefined,
      status: !isTrashView && statusFilter ? statusFilter : undefined,
      device: !isTrashView && deviceFilter ? deviceFilter : undefined,
      tag: !isTrashView && tagFilter ? tagFilter : undefined,
      filterExpr: !isTrashView ? cleanExpr : undefined,
      collapseDdp: !isTrashView && collapseDdp ? true : undefined,
      stalled: !isTrashView && stalledFilter ? true : undefined,
      starred:
        !isTrashView && (activeView === 'starred' || markerFilters.includes('starred'))
          ? true
          : undefined,
      baseline: !isTrashView && markerFilters.includes('baseline') ? true : undefined,
      sota: !isTrashView && markerFilters.includes('sota') ? true : undefined,
      benchmarks: !isTrashView && activeView === 'benchmarks' ? true : undefined,
      trashed: isTrashView ? true : undefined,
      search: cleanSearch,
      sortBy: serverSortBy,
      sortDir: displayOptions.orderDirection,
      limit: runPageSize,
      offset: runPageIndex * runPageSize,
    };
  }, [
    isTrashView,
    selectedGroupId,
    statusFilter,
    deviceFilter,
    tagFilter,
    filterExpr,
    collapseDdp,
    stalledFilter,
    activeView,
    markerFilters,
    searchQuery,
    serverSortBy,
    displayOptions.orderDirection,
    runPageSize,
    runPageIndex,
  ]);

  const pageRunsQuery = useRunsQuery(spaceId, queryParams, bootstrapReady);
  const facetsQuery = useRunFacetsQuery(
    spaceId,
    !isTrashView ? selectedGroupId : null,
    bootstrapReady,
  );
  const needsFullActiveCatalog =
    bootstrapReady &&
    !isTrashView &&
    (activeView === 'compare-runs' ||
      activeView === 'capsules' ||
      activeModal !== null ||
      (!facetsQuery.isLoading &&
        facetsQuery.data !== undefined &&
        !facetsQuery.data.metricKeys));
  const allActiveCatalogQuery = useRunsQuery(
    spaceId,
    { trashed: false, limit: 200, sortBy: 'createdAt', sortDir: 'desc' },
    needsFullActiveCatalog,
  );

  const pageItems = useMemo(() => pageRunsQuery.data?.items ?? [], [pageRunsQuery.data]);
  const allActiveRuns = useMemo(
    () => allActiveCatalogQuery.data?.items ?? pageItems,
    [allActiveCatalogQuery.data, pageItems],
  );
  const totalInSource = pageRunsQuery.data?.total ?? pageItems.length;

  useEffect(() => {
    if (
      !pageRunsQuery.isLoading &&
      !pageRunsQuery.isPlaceholderData &&
      pageItems.length === 0 &&
      totalInSource > 0
    ) {
      const maxPage = Math.max(0, Math.ceil(totalInSource / Math.max(1, runPageSize)) - 1);
      if (runPageIndex > maxPage) {
        setRunPageIndex(maxPage);
      }
    }
  }, [
    pageRunsQuery.isLoading,
    pageRunsQuery.isPlaceholderData,
    pageItems.length,
    totalInSource,
    runPageSize,
    runPageIndex,
    setRunPageIndex,
  ]);

  const visibleRuns = pageItems;

  const metricColumns = useMemo(
    () => collectMetricKeys(visibleRuns).slice(0, 4),
    [visibleRuns],
  );
  const availableMetricKeys = useMemo(
    () => facetsQuery.data?.metricKeys ?? collectMetricKeys(allActiveRuns),
    [facetsQuery.data, allActiveRuns],
  );
  const availableParamKeys = useMemo(
    () => facetsQuery.data?.paramKeys ?? collectParamKeys(allActiveRuns),
    [facetsQuery.data, allActiveRuns],
  );

  const availableDevices = useMemo(
    () => facetsQuery.data?.devices ?? collectDevices(allActiveRuns),
    [facetsQuery.data, allActiveRuns],
  );
  const availableTags = useMemo(() => facetsQuery.data?.tags ?? [], [facetsQuery.data]);

  const runsById = useMemo(() => {
    const byId = new Map<string, ExperimentRunItem>();
    for (const r of allActiveRuns) byId.set(r.id, r);
    for (const r of pageItems) byId.set(r.id, r);
    return byId;
  }, [allActiveRuns, pageItems]);

  const cachedRun = useMemo(
    () => (activeRunId ? (runsById.get(activeRunId) ?? null) : null),
    [activeRunId, runsById],
  );

  const fallbackRunQuery = useRunByIdQuery(
    spaceId,
    activeRunId,
    Boolean(activeRunId && !cachedRun && !pageRunsQuery.isLoading),
  );
  const activeRun = cachedRun ?? fallbackRunQuery.data ?? null;

  const knownRuns = useMemo(() => {
    if (!activeRun || runsById.has(activeRun.id)) {
      return Array.from(runsById.values());
    }
    return [...runsById.values(), activeRun];
  }, [runsById, activeRun]);

  const counts = useMemo(() => {
    if (facetsQuery.data?.counts) return facetsQuery.data.counts;
    let starred = 0;
    let benchmarks = 0;
    let stalled = 0;
    for (const r of allActiveRuns) {
      if (r.isStarred) starred += 1;
      if (r.isBaseline || r.isSota) benchmarks += 1;
      if (r.isStalled) stalled += 1;
    }
    return {
      all: allActiveRuns.length,
      starred,
      benchmarks,
      trash: isTrashView ? totalInSource : 0,
      stalled,
    };
  }, [facetsQuery.data, allActiveRuns, isTrashView, totalInSource]);

  const conditionCount = parseVisualConditionRules(filterExpr).length;
  const activeFilterCount =
    (statusFilter ? 1 : 0) +
    (deviceFilter ? 1 : 0) +
    (tagFilter ? 1 : 0) +
    (stalledFilter ? 1 : 0) +
    (conditionCount > 0 ? conditionCount : filterExpr.trim() ? 1 : 0) +
    markerFilters.length;

  return {
    allActiveRuns,
    knownRuns,
    visibleRuns,
    totalRuns: totalInSource,
    pageIndex: runPageIndex,
    pageSize: runPageSize,
    setPageIndex: setRunPageIndex,
    setPageSize: setRunPageSize,
    metricColumns,
    availableMetricKeys,
    availableParamKeys,
    availableDevices,
    availableTags,
    activeRun,
    counts,
    activeFilterCount,
    isTrashView,
    isLoading: pageRunsQuery.isLoading,
    isError: pageRunsQuery.isError,
    error: pageRunsQuery.error,
  };
}

export function useRunDeletionImpactCoordinator(
  spaceId: string | null,
  runIds: readonly string[],
  enabled = true,
) {
  const query = useRunsImpactQuery(spaceId, runIds, enabled);
  return {
    impact: query.data ?? null,
    isLoading: query.isLoading,
  };
}

export function useRunMutationsCoordinator(spaceId: string | null) {
  const createRun = useCreateRunMutation(spaceId);
  const cloneRun = useCloneRunMutation(spaceId);
  const updateRun = useUpdateRunMutation(spaceId);
  const deleteRuns = useDeleteRunsMutation(spaceId);
  const hardDeleteRuns = useHardDeleteRunsMutation(spaceId);
  const restoreRuns = useRestoreRunsMutation(spaceId);
  const emptyTrashMutation = useEmptyTrashMutation(spaceId);
  const clearSelectedRuns = useExperimentsUIStore((s) => s.clearSelectedRuns);
  const activeRunId = useExperimentsUIStore((s) => s.activeRunId);
  const setActiveRunId = useExperimentsUIStore((s) => s.setActiveRunId);

  return {
    createRun: createRun.mutateAsync,
    isCreating: createRun.isPending,
    cloneRun: async (runId: string) => {
      const cloned = await cloneRun.mutateAsync(runId);
      setActiveRunId(cloned.id);
      return cloned;
    },
    isCloning: cloneRun.isPending,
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
    emptyTrash: async () => {
      const res = await emptyTrashMutation.mutateAsync();
      clearSelectedRuns();
      setActiveRunId(null);
      return res;
    },
    isEmptyingTrash: emptyTrashMutation.isPending,
  };
}

export function useRunInspectorCoordinator(
  spaceId: string | null,
  runId: string | null,
  options: {
    fetchMetrics: boolean;
    fetchLogs: boolean;
    fetchEvaluations?: boolean;
    isLive?: boolean;
    logParams?: ListLogsParams;
  },
) {
  useExperimentRunStreamsRealtimeCoordinator(
    spaceId,
    runId ? [runId] : [],
    Boolean(
      runId &&
        (options.isLive ||
          options.fetchMetrics ||
          options.fetchLogs ||
          options.fetchEvaluations),
    ),
  );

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
    options.logParams,
  );
  const appendMetricsMutation = useAppendRunMetricsMutation(spaceId, runId);
  const appendLogsMutation = useAppendRunLogsMutation(spaceId, runId);

  return {
    metricPoints: metricsQuery.data ?? [],
    isLoadingMetrics: metricsQuery.isLoading,
    appendMetricPoint: appendMetricsMutation.mutateAsync,
    isAppendingMetric: appendMetricsMutation.isPending,
    logs: logsQuery.data ?? [],
    isLoadingLogs: logsQuery.isLoading,
    appendLogEntry: appendLogsMutation.mutateAsync,
    isAppendingLog: appendLogsMutation.isPending,
  };
}
