'use client';

import { useCallback } from 'react';
import { create } from 'zustand';
import { MEDIA_QUERY_TABLET } from '@/shared/hooks/use-media-query';
import type {
  ActiveModalState,
  ArtifactKind,
  ArtifactStage,
  ExperimentsModalId,
  ExperimentsViewId,
  InspectorSectionId,
  ModalPayloadMap,
  RunDisplayOptions,
  RunSearchMode,
  SweepMethod,
} from '../../types/common.types';
import type { RunStatus } from '../../types/run.types';
import { toActiveModalState } from '../../types/modal-state';

export const INITIAL_RUN_DISPLAY_OPTIONS: RunDisplayOptions = {
  columns: {
    group: true,
    status: true,
    metrics: true,
    device: false,
    git: false,
    duration: true,
    startedAt: false,
  },
  orderBy: 'startedAt',
  orderDirection: 'desc',
};

export type MarkerFilter = 'starred' | 'baseline' | 'sota';

const isCatalogView = (v: ExperimentsViewId): boolean =>
  v === 'all-runs' || v === 'starred' || v === 'benchmarks' || v === 'trash';

const isNarrowViewport = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia(MEDIA_QUERY_TABLET).matches;

interface ExperimentsUIState {
  activeView: ExperimentsViewId;
  setActiveView: (view: ExperimentsViewId) => void;
  sdkGuideOpen: boolean;
  setSdkGuideOpen: (open: boolean) => void;
  selectedGroupId: string | null;
  setSelectedGroupId: (id: string | null) => void;
  activeRunId: string | null;
  setActiveRunId: (id: string | null) => void;
  toggleActiveRun: (id: string) => boolean;
  selectedDetailId: string | null;
  setSelectedDetailId: (
    next: string | null | ((prev: string | null) => string | null),
  ) => void;

  selectedRunIds: Set<string>;
  toggleSelectRun: (id: string) => void;
  selectRangeRuns: (ids: string[]) => void;
  selectAllRuns: (ids: string[]) => void;
  clearSelectedRuns: () => void;

  compareRunIds: string[];
  setCompareRunIds: (ids: string[]) => void;
  toggleCompareRun: (id: string) => void;
  removeCompareRun: (id: string) => void;
  clearCompareRuns: () => void;
  compareDiffsOnly: boolean;
  setCompareDiffsOnly: (next: boolean | ((prev: boolean) => boolean)) => void;

  sweepMethod: SweepMethod | null;
  setSweepMethod: (method: SweepMethod | null) => void;
  artifactKind: ArtifactKind | null;
  setArtifactKind: (kind: ArtifactKind | null) => void;
  artifactStage: ArtifactStage | null;
  setArtifactStage: (stage: ArtifactStage | null) => void;

  searchQuery: string;
  catalogSearchQuery: string;
  viewSearchQuery: string;
  setSearchQuery: (query: string) => void;
  searchMode: RunSearchMode;
  setSearchMode: (mode: RunSearchMode) => void;

  statusFilter: RunStatus | null;
  setStatusFilter: (status: RunStatus | null) => void;
  deviceFilter: string | null;
  setDeviceFilter: (device: string | null) => void;
  tagFilter: string | null;
  setTagFilter: (tag: string | null) => void;
  stalledFilter: boolean;
  setStalledFilter: (stalled: boolean) => void;
  filterExpr: string;
  setFilterExpr: (expr: string) => void;
  collapseDdp: boolean;
  setCollapseDdp: (collapse: boolean) => void;
  markerFilters: MarkerFilter[];
  toggleMarkerFilter: (marker: MarkerFilter) => void;
  clearAllFilters: () => void;

  displayOptions: RunDisplayOptions;
  setDisplayOptions: (
    next: RunDisplayOptions | ((prev: RunDisplayOptions) => RunDisplayOptions),
  ) => void;

  runPageIndex: number;
  setRunPageIndex: (idx: number) => void;
  runPageSize: number;
  setRunPageSize: (size: number) => void;

  isSidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
  toggleSidebar: () => void;
  sidebarWidth: number;
  setSidebarWidth: (width: number) => void;

  isInspectorOpen: boolean;
  setInspectorOpen: (open: boolean) => void;
  toggleInspector: () => void;
  inspectorWidth: number;
  setInspectorWidth: (width: number) => void;
  activeInspectorSection: InspectorSectionId;
  setActiveInspectorSection: (section: InspectorSectionId) => void;

  activeModal: ActiveModalState | null;
  openModal: <K extends ExperimentsModalId>(
    id: K,
    ...args: undefined extends ModalPayloadMap[K]
      ? [payload?: ModalPayloadMap[K]]
      : [payload: ModalPayloadMap[K]]
  ) => void;
  closeModal: () => void;

  lastSpaceId: string | null;
  syncActiveSpace: (spaceId: string) => void;
  resetScopeSelection: () => void;
  reset: () => void;
}

const INITIAL_TRANSIENT_UI_STATE = {
  activeView: 'all-runs' as ExperimentsViewId,
  sdkGuideOpen: false,
  selectedGroupId: null as string | null,
  activeRunId: null as string | null,
  selectedDetailId: null as string | null,
  compareRunIds: [] as string[],
  compareDiffsOnly: false,
  sweepMethod: null as SweepMethod | null,
  artifactKind: null as ArtifactKind | null,
  artifactStage: null as ArtifactStage | null,
  activeModal: null as ActiveModalState | null,
  runPageIndex: 0,
  searchQuery: '',
  catalogSearchQuery: '',
  viewSearchQuery: '',
  statusFilter: null as RunStatus | null,
  deviceFilter: null as string | null,
  tagFilter: null as string | null,
  stalledFilter: false,
  filterExpr: '',
  markerFilters: [] as MarkerFilter[],
  collapseDdp: false,
  isInspectorOpen: false,
};

export const useExperimentsUIStore = create<ExperimentsUIState>((set) => ({
  ...INITIAL_TRANSIENT_UI_STATE,
  selectedRunIds: new Set<string>(),
  searchMode: 'all',
  displayOptions: INITIAL_RUN_DISPLAY_OPTIONS,
  runPageSize: 100,
  isSidebarOpen: true,
  sidebarWidth: 260,
  inspectorWidth: 320,
  activeInspectorSection: 'overview',
  lastSpaceId: null,

  setActiveView: (activeView) =>
    set((s) => {
      if (activeView === s.activeView) return s;
      const shouldSeedCompare =
        activeView === 'compare-runs' &&
        s.compareRunIds.length === 0 &&
        s.selectedRunIds.size > 0;
      const toCatalog = isCatalogView(activeView);
      return {
        activeView,
        selectedDetailId: null,
        activeRunId: null,
        isInspectorOpen: false,
        viewSearchQuery: '',
        searchQuery: toCatalog ? s.catalogSearchQuery : '',
        runPageIndex: toCatalog ? 0 : s.runPageIndex,
        selectedRunIds: new Set<string>(),
        ...(shouldSeedCompare ? { compareRunIds: Array.from(s.selectedRunIds) } : {}),
      };
    }),

  setSdkGuideOpen: (sdkGuideOpen) => set({ sdkGuideOpen }),

  setSelectedGroupId: (selectedGroupId) =>
    set((s) =>
      s.selectedGroupId === selectedGroupId
        ? s
        : {
            selectedGroupId,
            activeRunId: null,
            isInspectorOpen: false,
            runPageIndex: 0,
            selectedRunIds: new Set<string>(),
          },
    ),

  setActiveRunId: (activeRunId) =>
    set(() =>
      activeRunId && isNarrowViewport()
        ? { activeRunId, isInspectorOpen: true, isSidebarOpen: false }
        : { activeRunId, isInspectorOpen: Boolean(activeRunId) },
    ),

  toggleActiveRun: (id) => {
    set(
      isNarrowViewport()
        ? { activeRunId: id, isInspectorOpen: true, isSidebarOpen: false }
        : { activeRunId: id, isInspectorOpen: true },
    );
    return true;
  },

  setSelectedDetailId: (updater) =>
    set((s) => ({
      selectedDetailId:
        typeof updater === 'function' ? updater(s.selectedDetailId) : updater,
    })),

  toggleSelectRun: (id) =>
    set((s) => {
      const next = new Set(s.selectedRunIds);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return { selectedRunIds: next };
    }),
  selectRangeRuns: (ids) =>
    set((s) => {
      const next = new Set(s.selectedRunIds);
      for (const id of ids) next.add(id);
      return { selectedRunIds: next };
    }),
  selectAllRuns: (ids) => set({ selectedRunIds: new Set(ids) }),
  clearSelectedRuns: () => set({ selectedRunIds: new Set<string>() }),

  setCompareRunIds: (ids) => set({ compareRunIds: Array.from(new Set(ids)) }),
  toggleCompareRun: (id) =>
    set((s) => ({
      compareRunIds: s.compareRunIds.includes(id)
        ? s.compareRunIds.filter((item) => item !== id)
        : [...s.compareRunIds, id],
    })),
  removeCompareRun: (id) =>
    set((s) => ({ compareRunIds: s.compareRunIds.filter((item) => item !== id) })),
  clearCompareRuns: () => set({ compareRunIds: [] }),
  setCompareDiffsOnly: (updater) =>
    set((s) => ({
      compareDiffsOnly: typeof updater === 'function' ? updater(s.compareDiffsOnly) : updater,
    })),

  setSweepMethod: (sweepMethod) => set({ sweepMethod }),
  setArtifactKind: (artifactKind) => set({ artifactKind }),
  setArtifactStage: (artifactStage) => set({ artifactStage }),

  setSearchQuery: (searchQuery) =>
    set((s) =>
      isCatalogView(s.activeView)
        ? { searchQuery, catalogSearchQuery: searchQuery, runPageIndex: 0 }
        : { searchQuery, viewSearchQuery: searchQuery },
    ),
  setSearchMode: (searchMode) => set({ searchMode }),

  setStatusFilter: (statusFilter) => set({ statusFilter, runPageIndex: 0 }),
  setDeviceFilter: (deviceFilter) => set({ deviceFilter, runPageIndex: 0 }),
  setTagFilter: (tagFilter) => set({ tagFilter, runPageIndex: 0 }),
  setStalledFilter: (stalledFilter) => set({ stalledFilter, runPageIndex: 0 }),
  setFilterExpr: (filterExpr) => set({ filterExpr, runPageIndex: 0 }),
  setCollapseDdp: (collapseDdp) => set({ collapseDdp, runPageIndex: 0 }),
  toggleMarkerFilter: (marker) =>
    set((s) => ({
      runPageIndex: 0,
      markerFilters: s.markerFilters.includes(marker)
        ? s.markerFilters.filter((m) => m !== marker)
        : [...s.markerFilters, marker],
    })),
  clearAllFilters: () =>
    set((s) => ({
      searchQuery: isCatalogView(s.activeView) ? '' : s.searchQuery,
      catalogSearchQuery: '',
      statusFilter: null,
      deviceFilter: null,
      tagFilter: null,
      stalledFilter: false,
      filterExpr: '',
      markerFilters: [],
      runPageIndex: 0,
    })),

  setDisplayOptions: (updater) =>
    set((s) => ({
      runPageIndex: 0,
      displayOptions: typeof updater === 'function' ? updater(s.displayOptions) : updater,
    })),

  setRunPageIndex: (runPageIndex) => set({ runPageIndex: Math.max(0, runPageIndex) }),
  setRunPageSize: (runPageSize) =>
    set({ runPageSize: Math.min(200, Math.max(20, runPageSize)), runPageIndex: 0 }),

  setSidebarOpen: (isSidebarOpen) =>
    set((s) => {
      if (s.isSidebarOpen === isSidebarOpen) return s;
      return isSidebarOpen && isNarrowViewport()
        ? { isSidebarOpen: true, isInspectorOpen: false }
        : { isSidebarOpen };
    }),
  toggleSidebar: () =>
    set((s) => {
      const next = !s.isSidebarOpen;
      return next && isNarrowViewport()
        ? { isSidebarOpen: true, isInspectorOpen: false }
        : { isSidebarOpen: next };
    }),
  setSidebarWidth: (w) => set({ sidebarWidth: Math.min(400, Math.max(200, w)) }),

  setInspectorOpen: (isInspectorOpen) =>
    set((s) => {
      if (s.isInspectorOpen === isInspectorOpen) return s;
      return isInspectorOpen && isNarrowViewport()
        ? { isInspectorOpen: true, isSidebarOpen: false }
        : { isInspectorOpen };
    }),
  toggleInspector: () =>
    set((s) => {
      const next = !s.isInspectorOpen;
      return next && isNarrowViewport()
        ? { isInspectorOpen: true, isSidebarOpen: false }
        : { isInspectorOpen: next };
    }),
  setInspectorWidth: (w) => set({ inspectorWidth: Math.min(640, Math.max(260, w)) }),
  setActiveInspectorSection: (activeInspectorSection) => set({ activeInspectorSection }),

  openModal: (id, ...args) => set({ activeModal: toActiveModalState(id, args[0]) }),
  closeModal: () => set({ activeModal: null }),

  syncActiveSpace: (spaceId) =>
    set((s) => {
      if (s.lastSpaceId && s.lastSpaceId !== spaceId) {
        return {
          lastSpaceId: spaceId,
          ...INITIAL_TRANSIENT_UI_STATE,
          selectedRunIds: new Set<string>(),
        };
      }
      return s.lastSpaceId === spaceId ? s : { lastSpaceId: spaceId };
    }),

  resetScopeSelection: () =>
    set({ ...INITIAL_TRANSIENT_UI_STATE, selectedRunIds: new Set<string>() }),

  reset: () =>
    set({
      lastSpaceId: null,
      ...INITIAL_TRANSIENT_UI_STATE,
      selectedRunIds: new Set<string>(),
      displayOptions: INITIAL_RUN_DISPLAY_OPTIONS,
    }),
}));

export function resetExperimentsWorkspace(): void {
  useExperimentsUIStore.getState().reset();
}

/** Granular O(1) boolean selector — isolates row re-renders when other rows are checked. */
export function useIsRunSelected(runId: string): boolean {
  return useExperimentsUIStore(
    useCallback((s) => s.selectedRunIds.has(runId), [runId]),
  );
}

/** Granular O(1) boolean selector — isolates row re-renders when active inspector target changes. */
export function useIsActiveRun(runId: string): boolean {
  return useExperimentsUIStore(
    useCallback((s) => s.activeRunId === runId, [runId]),
  );
}
