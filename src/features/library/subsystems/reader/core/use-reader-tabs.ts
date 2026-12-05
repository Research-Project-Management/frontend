'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import {
  fetchReaderItemState,
  updateReaderItemState,
  markReaderItemAsRead,
  type ItemStateData,
} from '@/features/library/subsystems/reader/sdk/reader.queries';
import { itemKeys, normalizeSpaceId } from '@/features/library/sdk/query-keys';
import { patchItemAcrossScopeCaches } from '@/features/library/sdk/queries/cache-patcher.queries';
import { useReaderStore, type ReaderTab } from '@/features/library/subsystems/reader/core/reader.store';
import {
  MIN_READER_ZOOM,
  MAX_READER_ZOOM,
  normalizeReaderFitMode,
  normalizeReaderTheme,
  normalizeReaderZoom,
} from '@/features/library/core/adapters/local-storage.adapter';
import type {
  AnnotationRect,
  ReaderDocument,
  ReaderNavigationTarget,
} from '@/features/library/subsystems/reader/types/reader.types';

function parseScrollPositionObject(scrollPosition: unknown): Record<string, unknown> {
  if (scrollPosition && typeof scrollPosition === 'object' && !Array.isArray(scrollPosition)) {
    return { ...(scrollPosition as Record<string, unknown>) };
  }
  return {};
}

function syncPaperStateQueryCache(
  queryClient: QueryClient,
  effectiveSpaceId: string,
  paperId: string,
  patch: Partial<ItemStateData>,
): void {
  const stateKey = itemKeys.state(effectiveSpaceId, paperId);
  queryClient.setQueryData<ItemStateData>(stateKey, (prev) => ({
    ...(prev ?? ({ itemId: paperId } as unknown as ItemStateData)),
    ...patch,
  }));
}

interface UseReadingProgressOptions {
  spaceId: string;
  paper: ReaderDocument | null;
  effectivePaperId: string;
  effectiveAttachmentId?: string;
  visiblePage: number;
  setVisiblePage: (page: number) => void;
  setTargetPage: (target: ReaderNavigationTarget | null) => void;
}

export function useReadingProgress({
  spaceId,
  paper,
  effectiveAttachmentId,
  visiblePage,
  setVisiblePage,
  setTargetPage,
}: UseReadingProgressOptions): void {
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const effectiveSpaceId = normalizeSpaceId(spaceId);
  const hasExplicitDeepLink = Boolean(
    searchParams?.get('page') || searchParams?.get('annotation'),
  );

  const restoredPaperIdRef = useRef<string | null>(null);
  const isInitialStateLoadedRef = useRef<boolean>(false);
  const lastSavedPageRef = useRef<number | null>(null);
  const pageSyncSeqRef = useRef<number>(0);
  const pendingPageUpdateRef = useRef<{ scope: string; paperId: string; page: number } | null>(null);
  const latestScrollPositionRef = useRef<Record<string, unknown>>({});

  useEffect(() => {
    const restorationKey = paper?.id ? `${paper.id}:${effectiveAttachmentId || ''}` : null;
    if (!paper?.id || !restorationKey || restoredPaperIdRef.current === restorationKey) return;
    const paperId = paper.id;
    const isSwitchingSecondaryAttachment =
      restoredPaperIdRef.current !== null &&
      restoredPaperIdRef.current.startsWith(`${paperId}:`) &&
      restoredPaperIdRef.current !== restorationKey;
    restoredPaperIdRef.current = restorationKey;
    isInitialStateLoadedRef.current = false;
    let isCancelled = false;

    if (isSwitchingSecondaryAttachment) {
      const tabState = useReaderStore.getState().tabs.find((t) => t.id === paperId);
      const tabPage = tabState?.currentPage ?? 1;
      lastSavedPageRef.current = tabPage;
      setVisiblePage(tabPage);
      if (!hasExplicitDeepLink) {
        setTargetPage({ pageNumber: tabPage, timestamp: Date.now() });
      }
      isInitialStateLoadedRef.current = true;
      return () => { isCancelled = true; };
    }

    const applyHydratedState = (currentPage?: number | null, scrollPosition?: unknown) => {
      if (isCancelled) return;
      const parsedScroll = parseScrollPositionObject(scrollPosition);
      latestScrollPositionRef.current = parsedScroll;

      if (typeof parsedScroll.scrollTop === 'number' && Number.isFinite(parsedScroll.scrollTop) && parsedScroll.scrollTop >= 0) {
        useReaderStore.getState().updateTabState(paperId, { scrollTop: Math.round(parsedScroll.scrollTop) });
      }

      syncPaperStateQueryCache(queryClient, effectiveSpaceId, paperId, {
        ...(typeof currentPage === 'number' ? { currentPage } : {}),
        ...(scrollPosition !== undefined ? { scrollPosition: parsedScroll } : {}),
      });

      if (!hasExplicitDeepLink && currentPage && currentPage > 1) {
        lastSavedPageRef.current = currentPage;
        setTargetPage({ pageNumber: currentPage, timestamp: Date.now() });
        setVisiblePage(currentPage);
      } else {
        lastSavedPageRef.current = currentPage ?? 1;
      }
      isInitialStateLoadedRef.current = true;
    };

    const embeddedState = paper.readingState;
    const embeddedCurrentPage =
      embeddedState?.currentPage ?? (paper as { currentPage?: number }).currentPage;

    if (embeddedState !== undefined || embeddedCurrentPage !== undefined) {
      applyHydratedState(embeddedCurrentPage, embeddedState?.scrollPosition);
      return () => { isCancelled = true; };
    }

    const stateKey = itemKeys.state(effectiveSpaceId, paperId);
    const cachedState = queryClient.getQueryData<ItemStateData | null>(stateKey);
    if (cachedState && (cachedState.currentPage !== undefined || cachedState.scrollPosition !== undefined)) {
      applyHydratedState(cachedState.currentPage, cachedState.scrollPosition);
      return () => { isCancelled = true; };
    }

    queryClient
      .fetchQuery({
        queryKey: stateKey,
        queryFn: () => fetchReaderItemState(effectiveSpaceId, paperId),
        staleTime: 30_000,
      })
      .then((stateData) => {
        applyHydratedState(stateData?.currentPage, stateData?.scrollPosition);
      })
      .catch(() => {
        if (!isCancelled) isInitialStateLoadedRef.current = true;
      });

    return () => { isCancelled = true; };
  }, [paper, effectiveAttachmentId, effectiveSpaceId, queryClient, setTargetPage, setVisiblePage, hasExplicitDeepLink]);

  useEffect(() => {
    if (!paper?.id || visiblePage < 1 || !isInitialStateLoadedRef.current) return;
    if (lastSavedPageRef.current === visiblePage) {
      pendingPageUpdateRef.current = null;
      return;
    }

    const paperId = paper.id;
    pendingPageUpdateRef.current = { scope: effectiveSpaceId, paperId, page: visiblePage };

    const timeout = setTimeout(() => {
      const pending = pendingPageUpdateRef.current;
      const targetPage = pending ? pending.page : visiblePage;
      const previousSavedPage = lastSavedPageRef.current;
      pendingPageUpdateRef.current = null;
      lastSavedPageRef.current = targetPage;

      const currentTab = useReaderStore.getState().tabs.find((t) => t.id === paperId);
      const resolvedScrollTop = currentTab?.scrollTop;
      const currentScrollPos = {
        ...latestScrollPositionRef.current,
        ...(typeof resolvedScrollTop === 'number' && Number.isFinite(resolvedScrollTop) && resolvedScrollTop >= 0
          ? { scrollTop: Math.round(resolvedScrollTop) }
          : {}),
      };
      latestScrollPositionRef.current = currentScrollPos;

      syncPaperStateQueryCache(queryClient, effectiveSpaceId, paperId, {
        currentPage: targetPage,
        ...(Object.keys(currentScrollPos).length > 0 ? { scrollPosition: currentScrollPos } : {}),
      });
      patchItemAcrossScopeCaches(
        queryClient,
        effectiveSpaceId,
        paperId,
        { currentPage: targetPage },
        { forceSkipMembershipInvalidation: true },
      );

      const seq = ++pageSyncSeqRef.current;
      updateReaderItemState(effectiveSpaceId, paperId, {
        currentPage: targetPage,
        scrollPosition: currentScrollPos,
      })
        .then((updatedState) => {
          if (seq !== pageSyncSeqRef.current) return;
          const mergedScrollPos =
            updatedState?.scrollPosition !== undefined
              ? { ...parseScrollPositionObject(updatedState.scrollPosition), ...latestScrollPositionRef.current }
              : latestScrollPositionRef.current;
          syncPaperStateQueryCache(queryClient, effectiveSpaceId, paperId, {
            ...(updatedState ?? {}),
            currentPage: updatedState?.currentPage ?? targetPage,
            ...(Object.keys(mergedScrollPos).length > 0 ? { scrollPosition: mergedScrollPos } : {}),
          });
        })
        .catch(() => {
          if (seq !== pageSyncSeqRef.current) return;
          if (lastSavedPageRef.current === targetPage) {
            lastSavedPageRef.current = previousSavedPage;
          }
          if (previousSavedPage !== null) {
            syncPaperStateQueryCache(queryClient, effectiveSpaceId, paperId, { currentPage: previousSavedPage });
          }
        });
    }, 800);

    return () => clearTimeout(timeout);
  }, [visiblePage, paper?.id, effectiveSpaceId, queryClient]);

  useEffect(() => {
    const flushPendingReadingProgress = () => {
      const pending = pendingPageUpdateRef.current;
      if (pending && pending.page !== lastSavedPageRef.current) {
        pendingPageUpdateRef.current = null;
        lastSavedPageRef.current = pending.page;
        syncPaperStateQueryCache(queryClient, pending.scope, pending.paperId, { currentPage: pending.page });
        void updateReaderItemState(pending.scope, pending.paperId, {
          currentPage: pending.page,
          scrollPosition: latestScrollPositionRef.current,
        })
          .then((updatedState) => {
            syncPaperStateQueryCache(queryClient, pending.scope, pending.paperId, {
              ...(updatedState ?? {}),
              currentPage: updatedState?.currentPage ?? pending.page,
            });
          })
          .catch(() => undefined);
      }
    };

    const handleVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        flushPendingReadingProgress();
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', flushPendingReadingProgress);
    }

    return () => {
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('pagehide', flushPendingReadingProgress);
      }
      flushPendingReadingProgress();
    };
  }, [queryClient]);

  const markedPaperIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (paper?.id && markedPaperIdRef.current !== paper.id) {
      const paperId = paper.id;
      markedPaperIdRef.current = paperId;
      markReaderItemAsRead(effectiveSpaceId, paperId)
        .then((updatedState) => {
          const nextReadStatus = updatedState?.readStatus || 'reading';
          const lastReadAt = updatedState?.lastReadAt || new Date().toISOString();
          syncPaperStateQueryCache(queryClient, effectiveSpaceId, paperId, {
            ...(updatedState ?? {}),
            readStatus: nextReadStatus,
            lastReadAt,
          });
          patchItemAcrossScopeCaches(queryClient, effectiveSpaceId, paperId, {
            isRead: nextReadStatus === 'completed',
            readStatus: nextReadStatus,
            lastReadAt,
          });
        })
        .catch(() => {
          if (markedPaperIdRef.current === paperId) markedPaperIdRef.current = null;
        });
    }
  }, [effectiveSpaceId, paper?.id, queryClient]);
}

interface UseReaderTabHistoryOptions {
  effectiveTabId: string | null | undefined;
  visiblePage: number;
  onNavigateToPage: (pageNumber: number) => void;
  onNavigateToAnnotation: (pageNumber: number, annotationId?: string, coords?: AnnotationRect, yRatio?: number) => void;
}

const EMPTY_PAGE_HISTORY: number[] = [];

export function useReaderTabHistory({
  effectiveTabId,
  visiblePage,
  onNavigateToPage,
  onNavigateToAnnotation,
}: UseReaderTabHistoryOptions) {
  const [tabHistoryByTabId, setTabHistoryByTabId] = useState<
    Record<string, { pageHistory: number[]; forwardHistory: number[] }>
  >({});

  const tabKey = effectiveTabId || 'default';
  const pageHistory = tabHistoryByTabId[tabKey]?.pageHistory ?? EMPTY_PAGE_HISTORY;
  const forwardHistory = tabHistoryByTabId[tabKey]?.forwardHistory ?? EMPTY_PAGE_HISTORY;

  const handleNavigateToPageWithHistory = useCallback(
    (newPage: number, annotationId?: string, yRatio?: number) => {
      if (visiblePage && visiblePage !== newPage) {
        setTabHistoryByTabId((prev) => {
          const current = prev[tabKey] ?? { pageHistory: [], forwardHistory: [] };
          return {
            ...prev,
            [tabKey]: {
              pageHistory: [...current.pageHistory.slice(-30), visiblePage],
              forwardHistory: [],
            },
          };
        });
      }
      onNavigateToAnnotation(newPage, annotationId, undefined, yRatio);
    },
    [visiblePage, onNavigateToAnnotation, tabKey],
  );

  const handleNavigateBack = useCallback(() => {
    if (pageHistory.length === 0) return;
    const prevPage = pageHistory[pageHistory.length - 1]!;
    setTabHistoryByTabId((prev) => {
      const current = prev[tabKey] ?? { pageHistory: [], forwardHistory: [] };
      return {
        ...prev,
        [tabKey]: {
          pageHistory: current.pageHistory.slice(0, current.pageHistory.length - 1),
          forwardHistory:
            visiblePage && visiblePage !== prevPage
              ? [...current.forwardHistory.slice(-30), visiblePage]
              : current.forwardHistory,
        },
      };
    });
    onNavigateToPage(prevPage);
  }, [pageHistory, visiblePage, onNavigateToPage, tabKey]);

  const handleNavigateForward = useCallback(() => {
    if (forwardHistory.length === 0) return;
    const nextPage = forwardHistory[forwardHistory.length - 1]!;
    setTabHistoryByTabId((prev) => {
      const current = prev[tabKey] ?? { pageHistory: [], forwardHistory: [] };
      return {
        ...prev,
        [tabKey]: {
          pageHistory:
            visiblePage && visiblePage !== nextPage
              ? [...current.pageHistory.slice(-30), visiblePage]
              : current.pageHistory,
          forwardHistory: current.forwardHistory.slice(0, current.forwardHistory.length - 1),
        },
      };
    });
    onNavigateToPage(nextPage);
  }, [forwardHistory, visiblePage, onNavigateToPage, tabKey]);

  return {
    pageHistory,
    forwardHistory,
    handleNavigateToPageWithHistory,
    handleNavigateBack,
    handleNavigateForward,
  };
}

interface UseReaderTabPresentationOptions {
  effectiveTabId: string | null | undefined;
  activeTab: ReaderTab | undefined;
  zoom: number;
  visiblePage: number;
  setZoom: (updater: number | ((prev: number) => number)) => void;
  updateTabState: (
    tabId: string,
    updates: Partial<
      Pick<ReaderTab, 'currentPage' | 'zoom' | 'rotation' | 'fitMode' | 'theme'>
    >,
  ) => void;
}

type ViewerFitMode = 'fit-width' | 'fit-page' | 'auto' | 'custom';
type ViewerThemeMode = 'normal' | 'sepia' | 'dark' | 'invert';

export function useReaderTabPresentation({
  effectiveTabId,
  activeTab,
  zoom,
  visiblePage,
  setZoom,
  updateTabState,
}: UseReaderTabPresentationOptions) {
  const [fallbackFitMode, setFitModeState] = useState<ViewerFitMode>(
    () => normalizeReaderFitMode(activeTab?.fitMode),
  );
  const [fallbackRotation, setRotationState] = useState<number>(
    () => activeTab?.rotation ?? 0,
  );
  const [fallbackThemeMode, setThemeModeState] = useState<ViewerThemeMode>(
    () => normalizeReaderTheme(activeTab?.theme),
  );

  const fitMode: ViewerFitMode = activeTab ? normalizeReaderFitMode(activeTab.fitMode) : fallbackFitMode;
  const rotation: number = activeTab ? (activeTab.rotation ?? 0) : fallbackRotation;
  const themeMode: ViewerThemeMode = activeTab ? normalizeReaderTheme(activeTab.theme) : fallbackThemeMode;

  const activeTabId = activeTab?.id;
  const activeTabZoom = activeTab?.zoom;

  useEffect(() => {
    if (activeTabId && typeof activeTabZoom === 'number') setZoom(activeTabZoom);
  }, [effectiveTabId, activeTabId, activeTabZoom, setZoom]);

  const prevTabIdRef = useRef(effectiveTabId);

  useEffect(() => {
    if (!effectiveTabId || effectiveTabId === 'library' || visiblePage < 1) return;
    if (prevTabIdRef.current !== effectiveTabId) {
      prevTabIdRef.current = effectiveTabId;
      return;
    }
    const timeout = setTimeout(() => {
      updateTabState(effectiveTabId, { currentPage: visiblePage });
    }, 400);
    return () => clearTimeout(timeout);
  }, [effectiveTabId, visiblePage, updateTabState]);

  const setTabZoom = useCallback(
    (
      nextOrUpdater: number | ((prev: number) => number),
      nextFitMode: ViewerFitMode = 'custom',
    ) => {
      const currentZoom = activeTab?.zoom ?? zoom;
      const rawResolved =
        typeof nextOrUpdater === 'function' ? nextOrUpdater(currentZoom) : nextOrUpdater;
      const resolved = normalizeReaderZoom(rawResolved);
      const mappedFitMode = normalizeReaderFitMode(nextFitMode);
      setZoom(resolved);
      setFitModeState(mappedFitMode);
      if (effectiveTabId && effectiveTabId !== 'library') {
        updateTabState(effectiveTabId, { zoom: resolved, fitMode: mappedFitMode });
      }
    },
    [effectiveTabId, activeTab?.zoom, zoom, setZoom, updateTabState],
  );

  const setFitMode = useCallback(
    (next: ViewerFitMode) => {
      const mappedFitMode = normalizeReaderFitMode(next);
      setFitModeState(mappedFitMode);
      if (effectiveTabId && effectiveTabId !== 'library') {
        updateTabState(effectiveTabId, { fitMode: mappedFitMode });
      }
    },
    [effectiveTabId, updateTabState],
  );

  const setRotation = useCallback(
    (nextOrUpdater: number | ((prev: number) => number)) => {
      const resolved = typeof nextOrUpdater === 'function' ? nextOrUpdater(rotation) : nextOrUpdater;
      setRotationState(resolved);
      if (effectiveTabId && effectiveTabId !== 'library') {
        updateTabState(effectiveTabId, { rotation: resolved });
      }
    },
    [effectiveTabId, rotation, updateTabState],
  );

  const setThemeMode = useCallback(
    (
      nextOrUpdater:
        | ('normal' | 'sepia' | 'dark' | 'invert')
        | ((prev: 'normal' | 'sepia' | 'dark' | 'invert') => 'normal' | 'sepia' | 'dark' | 'invert'),
    ) => {
      const resolved = typeof nextOrUpdater === 'function' ? nextOrUpdater(themeMode) : nextOrUpdater;
      setThemeModeState(resolved);
      if (effectiveTabId && effectiveTabId !== 'library') {
        updateTabState(effectiveTabId, { theme: resolved });
      }
    },
    [effectiveTabId, themeMode, updateTabState],
  );

  return {
    fitMode,
    setFitMode,
    rotation,
    setRotation,
    themeMode,
    setThemeMode,
    setTabZoom,
  };
}

interface UseReaderKeyboardShortcutsOptions {
  activeTool: string;
  setActiveTool: (tool: 'select' | 'highlight' | 'underline' | 'note' | 'text' | 'area' | 'ink' | 'eraser') => void;
  setInteractionMode: (mode: 'select' | 'hand') => void;
  onNavigateBack: () => void;
  onNavigateForward: () => void;
  onNavigatePage: (pageNumber: number) => void;
  visiblePage: number;
  totalPages: number;
  setTabZoom: (updater: number | ((prev: number) => number), fitMode?: ViewerFitMode) => void;
  setFitMode: (mode: ViewerFitMode) => void;
  setRotation: (updater: number | ((prev: number) => number)) => void;
  onSelectNextTab?: () => void;
  onSelectPrevTab?: () => void;
  onCloseActiveTab?: () => void;
  onSelectTabByIndex?: (index: number) => void;
}

export function useReaderKeyboardShortcuts({
  activeTool,
  setActiveTool,
  setInteractionMode,
  onNavigateBack,
  onNavigateForward,
  onNavigatePage,
  visiblePage,
  totalPages,
  setTabZoom,
  setFitMode,
  setRotation,
  onSelectNextTab,
  onSelectPrevTab,
  onCloseActiveTab,
  onSelectTabByIndex,
}: UseReaderKeyboardShortcutsOptions): void {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isEditable) return;

      if (
        (e.ctrlKey && e.key === 'PageDown') ||
        (e.altKey && e.key === ']') ||
        (e.ctrlKey && !e.shiftKey && e.key === 'Tab')
      ) {
        e.preventDefault();
        onSelectNextTab?.();
        return;
      }

      if (
        (e.ctrlKey && e.key === 'PageUp') ||
        (e.altKey && e.key === '[') ||
        (e.ctrlKey && e.shiftKey && e.key === 'Tab')
      ) {
        e.preventDefault();
        onSelectPrevTab?.();
        return;
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'w' || e.key === 'W')) {
        e.preventDefault();
        onCloseActiveTab?.();
        return;
      }

      const digitMatch = /^Digit([1-9])$/.exec(e.code);
      if ((e.altKey || (e.ctrlKey && e.shiftKey)) && e.shiftKey && digitMatch) {
        const targetIdx = parseInt(digitMatch[1], 10) - 1;
        e.preventDefault();
        onSelectTabByIndex?.(targetIdx);
        return;
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          onNavigateBack();
          return;
        }
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          onNavigateForward();
          return;
        }
        const toolMap: Record<string, 'highlight' | 'underline' | 'note' | 'text' | 'area' | 'ink' | 'eraser'> = {
          '1': 'highlight', '2': 'underline', '3': 'note', '4': 'text', '5': 'area', '6': 'ink', '7': 'eraser',
        };
        const mapped = toolMap[e.key];
        if (mapped) {
          e.preventDefault();
          setInteractionMode('select');
          setActiveTool(activeTool === mapped ? 'select' : mapped);
          return;
        }
      }

      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        if (e.key === '=' || e.key === '+') {
          e.preventDefault();
          setTabZoom((z) => Math.min(MAX_READER_ZOOM, Number((z + 0.1).toFixed(2))), 'custom');
          return;
        }
        if (e.key === '-') {
          e.preventDefault();
          setTabZoom((z) => Math.max(MIN_READER_ZOOM, Number((z - 0.1).toFixed(2))), 'custom');
          return;
        }
        if (e.key === '0') {
          e.preventDefault();
          setTabZoom(1.0, 'fit-width');
          setFitMode('fit-width');
          return;
        }
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        setInteractionMode('select');
        setActiveTool('select');
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        setInteractionMode('hand');
        setActiveTool('select');
        return;
      }
      if (e.key === 'r') {
        e.preventDefault();
        setRotation((r) => (r + 90) % 360);
        return;
      }
      if (e.key === 'R' && e.shiftKey) {
        e.preventDefault();
        setRotation((r) => (r + 270) % 360);
        return;
      }
      if (e.key === 'PageUp') {
        if (visiblePage > 1) {
          e.preventDefault();
          onNavigatePage(visiblePage - 1);
        }
        return;
      }
      if (e.key === 'PageDown') {
        if (totalPages > 0 && visiblePage < totalPages) {
          e.preventDefault();
          onNavigatePage(visiblePage + 1);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    activeTool, setActiveTool, setInteractionMode, onNavigateBack, onNavigateForward,
    onNavigatePage, visiblePage, totalPages, setTabZoom, setFitMode, setRotation,
    onSelectNextTab, onSelectPrevTab, onCloseActiveTab, onSelectTabByIndex,
  ]);
}
