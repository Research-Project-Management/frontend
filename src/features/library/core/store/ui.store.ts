import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { StateCreator } from 'zustand';
import { useSpaceStore, type ActiveSpace } from '@/features/library/core/adapters/space.adapter';
import { MEDIA_QUERY_TABLET } from '@/shared/hooks/use-media-query';
import { isRecord, asRecord } from '@/features/library/domain/type-guards';
import {
  DEFAULT_LIBRARY_DISPLAY_OPTIONS,
  toLibraryOrderBy,
  type LibraryDisplayOptions,
  type LibraryOrderBy,
} from '@/features/library/types/ingestion.types';
import type { LibraryModalPayload } from './modal-payload.types';

export type { LibraryModalPayload } from './modal-payload.types';

/**
 * Hollywood Principle hook: upper layers (e.g. Command Manager via ports.bootstrap)
 * subscribe to scope transitions without `ui.store` importing `core/manager`.
 */
const spaceChangeListeners = new Set<() => void>();

export function registerSpaceChangeListener(listener: () => void): () => void {
  spaceChangeListeners.add(listener);
  return () => {
    spaceChangeListeners.delete(listener);
  };
}

export type QuickSearchMode = 'title_creator_year' | 'fields_tags' | 'everything';

interface LibraryEphemeralFilters {
  q?: string;
  searchMode?: QuickSearchMode;
  fileStatus?: string;
  hasFile?: string;
  hasNotes?: string;
  readStatus?: string | string[];
  type?: string | string[];
  itemType?: string | string[];
  fromYear?: string;
  toYear?: string;
  startDate?: string;
  endDate?: string;
  tag?: string | string[];
  orderBy?: LibraryOrderBy;
  orderDirection?: 'asc' | 'desc';
  page?: number;
}

export type InspectorSectionId =
  | 'info'
  | 'abstract'
  | 'files'
  | 'notes'
  | 'collections'
  | 'tags'
  | 'relations'
  | 'cite';

export type LibraryModalType =
  | 'UPLOAD_PDF'
  | 'ADD_BY_IDENTIFIER'
  | 'CREATE_COLLECTION'
  | 'SAVED_SEARCH'
  | 'DELETE_CONFIRM'
  | 'EMPTY_TRASH'
  | 'MERGE_DUPLICATES'
  | 'EXPORT_LIBRARY'
  | 'IMPORT_FROM_USER'
  | 'TYPE_CONVERSION'
  | 'CSL_STYLE_MANAGER'
  | 'FEEDS_MANAGER'
  | 'ADD_FEED'
  | 'EDIT_FEED'
  | 'MY_PUBLICATION_CONFIRM';

// 1. Navigation & Filter Context Slice (Canonical Space lives in useSpaceStore)
interface LibraryNavigationSlice {
  activeCollectionId: string | null;
  ephemeralFilters: LibraryEphemeralFilters;
  resetForSpaceTransition: () => void;
  setActiveCollectionId: (collectionId: string | null) => void;
  setEphemeralFilters: (
    updater:
      | LibraryEphemeralFilters
      | ((prev: LibraryEphemeralFilters) => LibraryEphemeralFilters),
  ) => void;
}

// 2. Workbench Layout & Display Slice
interface LibraryLayoutSlice {
  isSidebarOpen: boolean;
  sidebarWidth: number;
  inspectorWidth: number;
  isInspectorOpen: boolean;
  activeInspectorTab: InspectorSectionId;
  displayOptions: LibraryDisplayOptions;
  setSidebarOpen: (isOpen: boolean) => void;
  toggleSidebar: () => void;
  setSidebarWidth: (width: number) => void;
  setInspectorWidth: (width: number) => void;
  setIsInspectorOpen: (isOpen: boolean) => void;
  toggleInspector: () => void;
  setActiveInspectorTab: (tab: InspectorSectionId) => void;
  toggleInspectorTab: (tab: InspectorSectionId) => void;
  setDisplayOptions: (
    options:
      | LibraryDisplayOptions
      | ((prev: LibraryDisplayOptions) => LibraryDisplayOptions),
  ) => void;
}

// 3. Multi-Selection Engine Slice
interface LibrarySelectionSlice {
  selectedIds: Set<string>;
  activeItemId: string | null;
  toggleSelect: (id: string) => void;
  selectRange: (ids: string[]) => void;
  resolveDragItemIds: (itemId: string) => string[];
  selectOnly: (id: string) => void;
  selectAll: (ids: string[]) => void;
  clearSelection: () => void;
  setActiveItem: (id: string | null) => void;
  toggleActiveItem: (id: string) => boolean;
  evictItems: (ids: Iterable<string>) => void;
}

// 4. Centralized Modal Dialog Bus Slice
interface LibraryModalSlice {
  activeModal: LibraryModalType | null;
  modalProps: LibraryModalPayload;
  openModal: (modal: LibraryModalType, props?: LibraryModalPayload) => void;
  closeModal: () => void;
}

type LibraryUIState = LibraryNavigationSlice &
  LibraryLayoutSlice &
  LibrarySelectionSlice &
  LibraryModalSlice;

const EMPTY_SELECTED_IDS = new Set<string>();
const EMPTY_MODAL_PROPS: LibraryModalPayload = {};
const EMPTY_EPHEMERAL_FILTERS: LibraryEphemeralFilters = {};
const MIN_SIDEBAR_WIDTH = 200;
const MAX_SIDEBAR_WIDTH = 400;
export const MIN_INSPECTOR_WIDTH = 260;
export const MAX_INSPECTOR_WIDTH = 640;

const createNavigationSlice: StateCreator<
  LibraryUIState,
  [],
  [],
  LibraryNavigationSlice
> = (set) => ({
  activeCollectionId: null,
  ephemeralFilters: EMPTY_EPHEMERAL_FILTERS,

  resetForSpaceTransition: () =>
    set((state) => {
      spaceChangeListeners.forEach((listener) => listener());
      return {
        selectedIds: state.selectedIds.size === 0 ? state.selectedIds : new Set<string>(),
        activeItemId: null,
        isInspectorOpen: false,
        activeCollectionId: null,
        ephemeralFilters: EMPTY_EPHEMERAL_FILTERS,
        activeModal: null,
        modalProps: EMPTY_MODAL_PROPS,
      };
    }),

  setActiveCollectionId: (activeCollectionId) =>
    set((state) => {
      if (state.activeCollectionId === activeCollectionId) {
        return state;
      }
      return {
        activeCollectionId,
        selectedIds: state.selectedIds.size === 0 ? state.selectedIds : new Set<string>(),
        activeItemId: null,
      };
    }),

  setEphemeralFilters: (updater) =>
    set((state) => {
      const next =
        typeof updater === 'function'
          ? updater(state.ephemeralFilters)
          : updater;
      return next === state.ephemeralFilters
        ? state
        : { ephemeralFilters: next };
    }),
});

const isNarrowViewport = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia(MEDIA_QUERY_TABLET).matches;

const createLayoutSlice: StateCreator<
  LibraryUIState,
  [],
  [],
  LibraryLayoutSlice
> = (set) => ({
  isSidebarOpen: true,
  sidebarWidth: 260,
  inspectorWidth: 320,
  isInspectorOpen: false,
  activeInspectorTab: 'info',
  displayOptions: DEFAULT_LIBRARY_DISPLAY_OPTIONS,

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

  setSidebarWidth: (width) => {
    const clamped = Math.min(Math.max(width, MIN_SIDEBAR_WIDTH), MAX_SIDEBAR_WIDTH);
    set((s) => (s.sidebarWidth === clamped ? s : { sidebarWidth: clamped }));
  },

  setInspectorWidth: (inspectorWidth) => {
    const clamped = Math.min(Math.max(inspectorWidth, MIN_INSPECTOR_WIDTH), MAX_INSPECTOR_WIDTH);
    set((s) => (s.inspectorWidth === clamped ? s : { inspectorWidth: clamped }));
  },

  setIsInspectorOpen: (isInspectorOpen) =>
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

  setActiveInspectorTab: (activeInspectorTab) =>
    set((s) => {
      if (s.activeInspectorTab === activeInspectorTab && s.isInspectorOpen) {
        return s;
      }
      if (isNarrowViewport()) {
        return { activeInspectorTab, isInspectorOpen: true, isSidebarOpen: false };
      }
      return { activeInspectorTab, isInspectorOpen: true };
    }),

  toggleInspectorTab: (tab) =>
    set((state) => {
      if (state.isInspectorOpen && state.activeInspectorTab === tab) {
        return { isInspectorOpen: false };
      }
      if (isNarrowViewport()) {
        return { activeInspectorTab: tab, isInspectorOpen: true, isSidebarOpen: false };
      }
      return { activeInspectorTab: tab, isInspectorOpen: true };
    }),

  setDisplayOptions: (options) =>
    set((state) => {
      const next =
        typeof options === 'function' ? options(state.displayOptions) : options;
      return next === state.displayOptions ? state : { displayOptions: next };
    }),
});

const createSelectionSlice: StateCreator<
  LibraryUIState,
  [],
  [],
  LibrarySelectionSlice
> = (set, get) => ({
  selectedIds: EMPTY_SELECTED_IDS,
  activeItemId: null,

  toggleSelect: (id) =>
    set((state) => {
      const next = new Set(state.selectedIds);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return { selectedIds: next };
    }),

  selectRange: (ids) =>
    set((state) => {
      if (ids.length === 0) return state;
      const next = new Set(state.selectedIds);
      for (const id of ids) {
        next.add(id);
      }
      return { selectedIds: next };
    }),

  resolveDragItemIds: (itemId) => {
    const current = get().selectedIds;
    return current.has(itemId) ? Array.from(current) : [itemId];
  },

  selectOnly: (id) =>
    set((state) => {
      if (
        state.activeItemId === id &&
        state.selectedIds.size === 1 &&
        state.selectedIds.has(id)
      ) {
        return state;
      }
      return {
        selectedIds: new Set([id]),
        activeItemId: id,
      };
    }),

  selectAll: (ids) =>
    set((state) => {
      if (
        ids.length === state.selectedIds.size &&
        ids.every((id) => state.selectedIds.has(id))
      ) {
        return state;
      }
      return {
        selectedIds: new Set(ids),
      };
    }),

  clearSelection: () =>
    set((state) => {
      if (state.selectedIds.size === 0) {
        return state;
      }
      return {
        selectedIds: new Set(),
      };
    }),

  setActiveItem: (id) =>
    set((state) => (state.activeItemId === id ? state : { activeItemId: id })),

  toggleActiveItem: (id) => {
    const isCurrentlyActive = get().activeItemId === id;
    if (isCurrentlyActive) {
      set({ activeItemId: null });
      return false;
    }
    set(
      isNarrowViewport()
        ? { activeItemId: id, isInspectorOpen: true, isSidebarOpen: false }
        : { activeItemId: id, isInspectorOpen: true },
    );
    return true;
  },

  evictItems: (ids) =>
    set((state) => {
      const idSet = ids instanceof Set ? ids : new Set(ids);
      if (idSet.size === 0) return state;

      let selectedChanged = false;
      const nextSelected = new Set(state.selectedIds);
      for (const id of idSet) {
        if (nextSelected.delete(id)) {
          selectedChanged = true;
        }
      }

      const activeCleared =
        state.activeItemId !== null && idSet.has(state.activeItemId);

      if (!selectedChanged && !activeCleared) {
        return state;
      }

      return {
        ...(selectedChanged ? { selectedIds: nextSelected } : {}),
        ...(activeCleared ? { activeItemId: null } : {}),
      };
    }),
});

const createModalSlice: StateCreator<
  LibraryUIState,
  [],
  [],
  LibraryModalSlice
> = (set) => ({
  activeModal: null,
  modalProps: EMPTY_MODAL_PROPS,

  openModal: (activeModal, props = EMPTY_MODAL_PROPS) =>
    set({
      activeModal,
      modalProps:
        typeof props === 'object' && props !== null ? props : EMPTY_MODAL_PROPS,
    }),

  closeModal: () =>
    set((state) =>
      state.activeModal === null && state.modalProps === EMPTY_MODAL_PROPS
        ? state
        : { activeModal: null, modalProps: EMPTY_MODAL_PROPS },
    ),
});

export const useLibraryUIStore = create<LibraryUIState>()(
  persist(
    (...a) => ({
      ...createNavigationSlice(...a),
      ...createLayoutSlice(...a),
      ...createSelectionSlice(...a),
      ...createModalSlice(...a),
    }),
    {
      name: 'flux_library_sidebar_v1',
      partialize: (state) => ({
        sidebarWidth: state.sidebarWidth,
        inspectorWidth: state.inspectorWidth,
        displayOptions: state.displayOptions,
      }),
      merge: (persistedState, currentState) => {
        const persisted = asRecord(persistedState) ?? {};
        const clamp = (val: unknown, min: number, max: number, fallback: number): number => {
          if (typeof val !== 'number' || Number.isNaN(val)) return fallback;
          return Math.min(Math.max(val, min), max);
        };

        const sidebarWidth = clamp(persisted.sidebarWidth, MIN_SIDEBAR_WIDTH, MAX_SIDEBAR_WIDTH, currentState.sidebarWidth);
        const inspectorWidth = clamp(persisted.inspectorWidth, MIN_INSPECTOR_WIDTH, MAX_INSPECTOR_WIDTH, currentState.inspectorWidth);

        const rawDisplay = asRecord(persisted.displayOptions);
        const rawColumns = asRecord(rawDisplay?.columns);
        const persistedOrderBy = toLibraryOrderBy(
          typeof rawDisplay?.orderBy === 'string' ? rawDisplay.orderBy : undefined,
        );
        const displayOptions: LibraryDisplayOptions = {
          ...DEFAULT_LIBRARY_DISPLAY_OPTIONS,
          ...(persistedOrderBy ? { orderBy: persistedOrderBy } : {}),
          ...(rawDisplay?.orderDirection === 'asc' || rawDisplay?.orderDirection === 'desc'
            ? { orderDirection: rawDisplay.orderDirection }
            : {}),
          ...(typeof rawDisplay?.includeSubcollections === 'boolean'
            ? { includeSubcollections: rawDisplay.includeSubcollections }
            : {}),
          ...(typeof rawDisplay?.density === 'string' &&
          (rawDisplay.density === 'compact' || rawDisplay.density === 'comfortable')
            ? { density: rawDisplay.density }
            : {}),
          ...(typeof rawDisplay?.showIcons === 'boolean' ? { showIcons: rawDisplay.showIcons } : {}),
          ...(typeof rawDisplay?.showTags === 'boolean' ? { showTags: rawDisplay.showTags } : {}),
          ...(typeof rawDisplay?.showCollections === 'boolean' ? { showCollections: rawDisplay.showCollections } : {}),
          ...(typeof rawDisplay?.showAbstract === 'boolean' ? { showAbstract: rawDisplay.showAbstract } : {}),
          columns: {
            ...DEFAULT_LIBRARY_DISPLAY_OPTIONS.columns,
            ...(rawColumns
              ? Object.fromEntries(
                  Object.entries(rawColumns).filter(([, v]) => typeof v === 'boolean'),
                )
              : {}),
          },
        };

        return {
          ...currentState,
          sidebarWidth,
          inspectorWidth,
          displayOptions,
        };
      },
    },
  ),
);

// Granular Row & Performance Selectors
export const useIsItemSelected = (id: string): boolean =>
  useLibraryUIStore((state) => state.selectedIds.has(id));

export const useIsActiveItem = (id: string): boolean =>
  useLibraryUIStore((state) => state.activeItemId === id);

// Reset transient Library UI state whenever canonical Workspace Space changes
if (typeof window !== 'undefined') {
  const resolveSpaceKey = (s: ActiveSpace) =>
    s.type === 'project' && s.spaceId ? `project:${s.spaceId}` : 'user:user';

  let lastSpaceKey = resolveSpaceKey(useSpaceStore.getState().activeSpace);
  useSpaceStore.subscribe((state) => {
    const nextKey = resolveSpaceKey(state.activeSpace);
    if (nextKey !== lastSpaceKey) {
      lastSpaceKey = nextKey;
      useLibraryUIStore.getState().resetForSpaceTransition();
    }
  });
}

if (typeof window !== 'undefined' && process.env.NODE_ENV !== 'production' && isRecord(window)) {
  Reflect.set(window, '__LIBRARY_UI_STORE__', useLibraryUIStore);
}
