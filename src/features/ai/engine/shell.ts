'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { STORAGE_KEYS } from '@/config/storage-keys';
import { memoryGovernor } from '@/shared/lib/memory-governor';
import type { SpaceType } from '@/shared/types/space.types';

export interface PendingPromptData {
  text: string;
  spaceId?: string | null;
  spaceType: SpaceType;
  documentIds?: string[] | null;
  attachedFiles?: Array<{
    id: string;
    name: string;
    size?: number;
    type?: string;
    sourceType?: 'library' | 'upload' | 'paper' | 'image';
    hasPdf?: boolean;
    itemId?: string;
    fileId?: string;
  }>;
  webSearch?: boolean;
  webSearchSites?: string[] | null;
}

export interface QuotedPassageData {
  text: string;
  label?: string;
  pageNumber?: number;
  paperId?: string;
  paperTitle?: string;
}

export const PERSONAL_SPACE_KEY = '__personal__';

export function toCompanionSpaceKey(spaceId?: string | null): string {
  const trimmed = spaceId?.trim();
  return trimmed ? trimmed : PERSONAL_SPACE_KEY;
}

export interface AiCompanionState {
  isOpen: boolean;
  width: number;
  activeChatId: string | null;
  activeChatBySpace: Record<string, string | null>;
  isHistoryView: boolean;
  pendingPrompt: PendingPromptData | null;
  pendingWorkspacePrompt: PendingPromptData | null;
  quotedPassage: QuotedPassageData | null;

  toggleOpen: () => void;
  setOpen: (open: boolean) => void;
  setWidth: (width: number) => void;
  setActiveChatId: (id: string | null) => void;
  setActiveChatIdForSpace: (
    spaceId: string | null | undefined,
    id: string | null,
  ) => void;
  toggleHistoryView: () => void;
  setHistoryView: (open: boolean) => void;
  setPendingPrompt: (prompt: PendingPromptData | null) => void;
  setPendingWorkspacePrompt: (prompt: PendingPromptData | null) => void;
  setQuotedPassage: (passage: QuotedPassageData | null) => void;
  resetForLogout: () => void;
}

export const useAiCompanionStore = create<AiCompanionState>()(
  persist(
    (set) => ({
      isOpen: false,
      width: 380,
      activeChatId: null,
      activeChatBySpace: {},
      isHistoryView: false,
      pendingPrompt: null,
      pendingWorkspacePrompt: null,
      quotedPassage: null,

      toggleOpen: () => set((state) => ({ isOpen: !state.isOpen })),
      setOpen: (open: boolean) => set({ isOpen: open }),
      setWidth: (width: number) =>
        set({ width: Math.min(Math.max(width, 280), 840) }),
      setActiveChatId: (id: string | null) =>
        set({ activeChatId: id, isHistoryView: false }),
      setActiveChatIdForSpace: (
        spaceId: string | null | undefined,
        id: string | null,
      ) =>
        set((state) => ({
          activeChatId: id,
          activeChatBySpace: {
            ...state.activeChatBySpace,
            [toCompanionSpaceKey(spaceId)]: id,
          },
          isHistoryView: false,
        })),
      toggleHistoryView: () =>
        set((state) => ({ isHistoryView: !state.isHistoryView })),
      setHistoryView: (open: boolean) => set({ isHistoryView: open }),
      setPendingPrompt: (prompt: PendingPromptData | null) =>
        set((state) => ({
          pendingPrompt: prompt,
          isOpen: prompt ? true : state.isOpen,
          isHistoryView: prompt ? false : state.isHistoryView,
        })),
      setPendingWorkspacePrompt: (prompt: PendingPromptData | null) =>
        set((state) => ({
          pendingWorkspacePrompt: prompt,
          isOpen: prompt ? false : state.isOpen,
        })),
      setQuotedPassage: (passage: QuotedPassageData | null) =>
        set((state) => ({
          quotedPassage: passage,
          isOpen: passage ? true : state.isOpen,
          isHistoryView: passage ? false : state.isHistoryView,
        })),
      resetForLogout: () =>
        set({
          isOpen: false,
          activeChatId: null,
          activeChatBySpace: {},
          isHistoryView: false,
          pendingPrompt: null,
          pendingWorkspacePrompt: null,
          quotedPassage: null,
        }),
    }),
    {
      name: STORAGE_KEYS.AI_COMPANION,
      version: 4,
      migrate: (persistedState: unknown, version: number) => {
        const raw =
          persistedState && typeof persistedState === 'object'
            ? { ...(persistedState as Record<string, unknown>) }
            : {};
        const isOpen = typeof raw.isOpen === 'boolean' ? raw.isOpen : false;
        const width =
          typeof raw.width === 'number'
            ? version < 2 && raw.width === 420
              ? 380
              : raw.width
            : 380;
        const rawBySpace =
          version >= 4 &&
          raw.activeChatBySpace &&
          typeof raw.activeChatBySpace === 'object'
            ? (raw.activeChatBySpace as Record<string, string | null>)
            : {};
        return {
          isOpen,
          width,
          activeChatId: null,
          activeChatBySpace: rawBySpace,
        };
      },
      partialize: (state) => ({
        isOpen: state.isOpen,
        width: state.width,
        activeChatBySpace: state.activeChatBySpace,
      }),
    },
  ),
);

export interface AiUIState {
  isSidebarOpen: boolean;

  toggleSidebar: () => void;
  setSidebarOpen: (open: boolean) => void;
}

export const useAiUIStore = create<AiUIState>()(
  persist(
    (set) => ({
      isSidebarOpen: true,

      toggleSidebar: () =>
        set((state) => ({ isSidebarOpen: !state.isSidebarOpen })),
      setSidebarOpen: (open: boolean) => set({ isSidebarOpen: open }),
    }),
    {
      name: STORAGE_KEYS.AI_UI,
      version: 2,
      migrate: (persistedState: unknown) => {
        const raw =
          persistedState && typeof persistedState === 'object'
            ? { ...(persistedState as Record<string, unknown>) }
            : {};
        const isSidebarOpen =
          typeof raw.isSidebarOpen === 'boolean' ? raw.isSidebarOpen : true;
        return { isSidebarOpen };
      },
      partialize: (state) => ({
        isSidebarOpen: state.isSidebarOpen,
      }),
    },
  ),
);

if (typeof window !== 'undefined') {
  memoryGovernor.register({
    id: 'ai-companion-store',
    domain: 'workspace',
    priority: 25,
    reclaim: ({ level }) => {
      if (level !== 'logout') return 0;
      const prevCount = Object.keys(useAiCompanionStore.getState().activeChatBySpace).length;
      useAiCompanionStore.getState().resetForLogout();
      return prevCount + 1;
    },
    getStats: () => ({
      id: 'ai-companion-store',
      domain: 'workspace',
      entryCount: Object.keys(useAiCompanionStore.getState().activeChatBySpace).length,
    }),
  });
}
