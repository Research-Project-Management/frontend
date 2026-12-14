'use client';

import { useCallback } from 'react';
import { create } from 'zustand';
import { MEDIA_QUERY_TABLET } from '@/shared/hooks/use-media-query';
import type {
  ActiveModalState,
  ExperimentsModalId,
  ExperimentsViewId,
  InspectorSectionId,
  ModalPayloadMap,
  RunDisplayOptions,
  RunSearchMode,
} from '../../types/common.types';
import type { RunStatus } from '../../types/run.types';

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

interface ExperimentsUIState {
  activeView: ExperimentsViewId;
  setActiveView: (view: ExperimentsViewId) => void;

  selectedGroupId: string | null;
  setSelectedGroupId: (id: string | null) => void;

  activeRunId: string | null;
  setActiveRunId: (id: string | null) => void;
  toggleActiveRun: (id: string) => boolean;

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

  searchQuery: string;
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
}

const isNarrowViewport = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia(MEDIA_QUERY_TABLET).matches;

export const useExperimentsUIStore = create<ExperimentsUIState>((set, get) => ({
  activeView: 'all-runs',
  setActiveView: (activeView) =>
    set((state) => {
      if (activeView === state.activeView) return state;
      const shouldSeedCompare =
        activeView === 'compare-runs' &&
        state.compareRunIds.length === 0 &&
        state.selectedRunIds.size > 0;
      return {
        activeView,
        runPageIndex: 0,
        searchQuery: '',
        selectedRunIds: new Set<string>(),
        ...(shouldSeedCompare
          ? { compareRunIds: Array.from(state.selectedRunIds) }
          : {}),
      };
    }),

  selectedGroupId: null,
  setSelectedGroupId: (selectedGroupId) =>
    set((state) =>
      state.selectedGroupId === selectedGroupId
        ? state
        : { selectedGroupId, runPageIndex: 0, selectedRunIds: new Set<string>() },
    ),

  activeRunId: null,
  setActiveRunId: (activeRunId) =>
    set((state) => ({
      activeRunId,
      isInspectorOpen: activeRunId ? true : state.isInspectorOpen,
    })),
  toggleActiveRun: (id) => {
    const prev = get().activeRunId;
    if (prev === id) {
      set({ activeRunId: null });
      return false;
    }
    set({ activeRunId: id, isInspectorOpen: true });
    return true;
  },

  selectedRunIds: new Set<string>(),
  toggleSelectRun: (id) =>
    set((state) => {
      const next = new Set(state.selectedRunIds);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return { selectedRunIds: next };
    }),
  selectRangeRuns: (ids) =>
    set((state) => {
      const next = new Set(state.selectedRunIds);
      for (const id of ids) next.add(id);
      return { selectedRunIds: next };
    }),
  selectAllRuns: (ids) => set({ selectedRunIds: new Set(ids) }),
  clearSelectedRuns: () => set({ selectedRunIds: new Set<string>() }),

  compareRunIds: [],
  setCompareRunIds: (ids) => set({ compareRunIds: Array.from(new Set(ids)) }),
  toggleCompareRun: (id) =>
    set((state) => ({
      compareRunIds: state.compareRunIds.includes(id)
        ? state.compareRunIds.filter((item) => item !== id)
        : [...state.compareRunIds, id],
    })),
  removeCompareRun: (id) =>
    set((state) => ({
      compareRunIds: state.compareRunIds.filter((item) => item !== id),
    })),
  clearCompareRuns: () => set({ compareRunIds: [] }),

  searchQuery: '',
  setSearchQuery: (searchQuery) => set({ searchQuery, runPageIndex: 0 }),
  searchMode: 'all',
  setSearchMode: (searchMode) => set({ searchMode }),

  statusFilter: null,
  setStatusFilter: (statusFilter) => set({ statusFilter, runPageIndex: 0 }),
  deviceFilter: null,
  setDeviceFilter: (deviceFilter) => set({ deviceFilter, runPageIndex: 0 }),
  tagFilter: null,
  setTagFilter: (tagFilter) => set({ tagFilter, runPageIndex: 0 }),
  stalledFilter: false,
  setStalledFilter: (stalledFilter) => set({ stalledFilter, runPageIndex: 0 }),
  filterExpr: '',
  setFilterExpr: (filterExpr) => set({ filterExpr, runPageIndex: 0 }),
  collapseDdp: false,
  setCollapseDdp: (collapseDdp) => set({ collapseDdp, runPageIndex: 0 }),
  markerFilters: [],
  toggleMarkerFilter: (marker) =>
    set((state) => ({
      runPageIndex: 0,
      markerFilters: state.markerFilters.includes(marker)
        ? state.markerFilters.filter((m) => m !== marker)
        : [...state.markerFilters, marker],
    })),
  clearAllFilters: () =>
    set({
      searchQuery: '',
      statusFilter: null,
      deviceFilter: null,
      tagFilter: null,
      stalledFilter: false,
      filterExpr: '',
      markerFilters: [],
      runPageIndex: 0,
    }),

  displayOptions: INITIAL_RUN_DISPLAY_OPTIONS,
  setDisplayOptions: (updater) =>
    set((state) => ({
      runPageIndex: 0,
      displayOptions: typeof updater === 'function' ? updater(state.displayOptions) : updater,
    })),

  runPageIndex: 0,
  setRunPageIndex: (runPageIndex) => set({ runPageIndex: Math.max(0, runPageIndex) }),
  runPageSize: 100,
  setRunPageSize: (runPageSize) =>
    set({ runPageSize: Math.min(200, Math.max(20, runPageSize)), runPageIndex: 0 }),

  isSidebarOpen: true,
  setSidebarOpen: (isSidebarOpen) =>
    set((s) => {
      if (s.isSidebarOpen === isSidebarOpen) return s;
      if (isSidebarOpen && isNarrowViewport()) {
        return { isSidebarOpen: true, isInspectorOpen: false };
      }
      return { isSidebarOpen };
    }),
  toggleSidebar: () =>
    set((s) => {
      const nextOpen = !s.isSidebarOpen;
      if (nextOpen && isNarrowViewport()) {
        return { isSidebarOpen: true, isInspectorOpen: false };
      }
      return { isSidebarOpen: nextOpen };
    }),
  sidebarWidth: 260,
  setSidebarWidth: (w) => set({ sidebarWidth: Math.min(400, Math.max(200, w)) }),

  isInspectorOpen: false,
  setInspectorOpen: (isInspectorOpen) =>
    set((s) => {
      if (s.isInspectorOpen === isInspectorOpen) return s;
      if (isInspectorOpen && isNarrowViewport()) {
        return { isInspectorOpen: true, isSidebarOpen: false };
      }
      return { isInspectorOpen };
    }),
  toggleInspector: () =>
    set((s) => {
      const nextOpen = !s.isInspectorOpen;
      if (nextOpen && isNarrowViewport()) {
        return { isInspectorOpen: true, isSidebarOpen: false };
      }
      return { isInspectorOpen: nextOpen };
    }),
  inspectorWidth: 320,
  setInspectorWidth: (w) => set({ inspectorWidth: Math.min(640, Math.max(260, w)) }),
  activeInspectorSection: 'overview',
  setActiveInspectorSection: (activeInspectorSection) => set({ activeInspectorSection }),

  activeModal: null,
  openModal: (id, ...args) =>
    set({
      activeModal: { id, payload: args[0] } as ActiveModalState,
    }),
  closeModal: () => set({ activeModal: null }),

  lastSpaceId: null,
  syncActiveSpace: (spaceId) =>
    set((state) => {
      if (state.lastSpaceId && state.lastSpaceId !== spaceId) {
        return {
          lastSpaceId: spaceId,
          activeView: 'all-runs',
          selectedGroupId: null,
          activeRunId: null,
          selectedRunIds: new Set<string>(),
          compareRunIds: [],
          activeModal: null,
          runPageIndex: 0,
          searchQuery: '',
          statusFilter: null,
          deviceFilter: null,
          tagFilter: null,
          stalledFilter: false,
          filterExpr: '',
          markerFilters: [],
          collapseDdp: false,
          isInspectorOpen: false,
        };
      }
      return state.lastSpaceId === spaceId ? state : { lastSpaceId: spaceId };
    }),

  resetScopeSelection: () =>
    set({
      activeView: 'all-runs',
      selectedGroupId: null,
      activeRunId: null,
      selectedRunIds: new Set<string>(),
      compareRunIds: [],
      activeModal: null,
      runPageIndex: 0,
      searchQuery: '',
      statusFilter: null,
      deviceFilter: null,
      tagFilter: null,
      stalledFilter: false,
      filterExpr: '',
      markerFilters: [],
      collapseDdp: false,
      isInspectorOpen: false,
    }),
}));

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
