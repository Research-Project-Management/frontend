'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import {
  fetchReaderItemState,
  updateReaderItemState,
  type ItemStateData,
} from '@/features/library/subsystems/reader/sdk/reader.queries';
import { itemKeys, normalizeSpaceId } from '@/features/library/sdk/query-keys';
import { patchItemAcrossScopeCaches } from '@/features/library/sdk/queries/cache-patcher.queries';
import { useReaderStore } from '@/features/library/subsystems/reader/core/reader.store';
import { getNumberField, isRecord } from '@/features/library/domain/type-guards';
import type {
  AnnotationRect,
  ReaderDocument,
  ReaderNavigationTarget,
} from '@/features/library/subsystems/reader/types/reader.types';
import {
  useReaderKeyboardShortcuts,
  useReaderTabPresentation,
} from './use-reader-shortcuts';

export { useReaderKeyboardShortcuts, useReaderTabPresentation };

function parseScrollPositionObject(scrollPosition: unknown): Record<string, unknown> {
  if (isRecord(scrollPosition)) {
    return { ...scrollPosition };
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
    isStarred: false,
    readStatus: 'unread',
    rating: 0,
    ...(prev ?? {}),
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
  const pendingPageUpdateRef = useRef<{ spaceId: string; paperId: string; page: number } | null>(null);
  const latestScrollPositionRef = useRef<Record<string, unknown>>({});

  useEffect(() => {
    const restorationKey = paper?.id ? `${paper.id}:${effectiveAttachmentId || ''}` : null;
    if (!paper?.id || !restorationKey || restoredPaperIdRef.current === restorationKey) {
      return undefined;
    }
    const paperId = paper.id;
    const isSwitchingSecondaryAttachment =
      restoredPaperIdRef.current !== null &&
      restoredPaperIdRef.current.startsWith(`${paperId}:`) &&
      restoredPaperIdRef.current !== restorationKey;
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
      restoredPaperIdRef.current = restorationKey;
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
      restoredPaperIdRef.current = restorationKey;
      isInitialStateLoadedRef.current = true;
    };

    const embeddedState = paper.readingState;
    const embeddedCurrentPage =
      embeddedState?.currentPage ?? getNumberField(paper, 'currentPage');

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
        if (!isCancelled) {
          restoredPaperIdRef.current = restorationKey;
          isInitialStateLoadedRef.current = true;
        }
      });

    return () => { isCancelled = true; };
  }, [paper, effectiveAttachmentId, effectiveSpaceId, queryClient, setTargetPage, setVisiblePage, hasExplicitDeepLink]);

  useEffect(() => {
    if (!paper?.id || visiblePage < 1 || !isInitialStateLoadedRef.current) return undefined;
    if (lastSavedPageRef.current === visiblePage) {
      pendingPageUpdateRef.current = null;
      return undefined;
    }

    const paperId = paper.id;
    pendingPageUpdateRef.current = { spaceId: effectiveSpaceId, paperId, page: visiblePage };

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
        attachmentId: effectiveAttachmentId,
        currentPage: targetPage,
        scrollPosition: {
          ...currentScrollPos,
          ...(effectiveAttachmentId ? { attachmentId: effectiveAttachmentId } : {}),
        },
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
  }, [visiblePage, paper?.id, effectiveAttachmentId, effectiveSpaceId, queryClient]);

  useEffect(() => {
    const flushPendingReadingProgress = () => {
      const pending = pendingPageUpdateRef.current;
      if (pending && pending.page !== lastSavedPageRef.current) {
        pendingPageUpdateRef.current = null;
        lastSavedPageRef.current = pending.page;
        syncPaperStateQueryCache(queryClient, pending.spaceId, pending.paperId, { currentPage: pending.page });
        void updateReaderItemState(pending.spaceId, pending.paperId, {
          attachmentId: effectiveAttachmentId,
          currentPage: pending.page,
          scrollPosition: {
            ...latestScrollPositionRef.current,
            ...(effectiveAttachmentId ? { attachmentId: effectiveAttachmentId } : {}),
          },
        })
          .then((updatedState) => {
            syncPaperStateQueryCache(queryClient, pending.spaceId, pending.paperId, {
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
  }, [effectiveAttachmentId, queryClient]);

  const openedPaperIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (paper?.id && openedPaperIdRef.current !== paper.id) {
      const paperId = paper.id;
      openedPaperIdRef.current = paperId;
      const cachedState = queryClient.getQueryData<ItemStateData | null>(
        itemKeys.state(effectiveSpaceId, paperId),
      );
      const currentStatus = cachedState?.readStatus ?? paper.readingState?.readStatus;
      const openPatch: Partial<ItemStateData> =
        currentStatus === 'unread' ? { readStatus: 'reading' } : {};
      updateReaderItemState(effectiveSpaceId, paperId, openPatch)
        .then((updatedState) => {
          const nextReadStatus =
            updatedState?.readStatus ||
            (currentStatus === 'unread' ? 'reading' : currentStatus) ||
            'unread';
          const lastReadAt = updatedState?.lastReadAt ?? cachedState?.lastReadAt ?? null;
          syncPaperStateQueryCache(queryClient, effectiveSpaceId, paperId, {
            ...(updatedState ?? {}),
            readStatus: nextReadStatus,
            lastReadAt,
          });
          patchItemAcrossScopeCaches(
            queryClient,
            effectiveSpaceId,
            paperId,
            {
              isRead: nextReadStatus === 'completed',
              readStatus: nextReadStatus,
              ...(lastReadAt ? { lastReadAt } : {}),
            },
            { forceSkipMembershipInvalidation: true },
          );
        })
        .catch(() => {
          if (openedPaperIdRef.current === paperId) openedPaperIdRef.current = null;
        });
    }
  }, [effectiveSpaceId, paper?.id, paper?.readingState?.readStatus, queryClient]);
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
    const prevPage = pageHistory[pageHistory.length - 1];
    if (prevPage === undefined) return;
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
    const nextPage = forwardHistory[forwardHistory.length - 1];
    if (nextPage === undefined) return;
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
