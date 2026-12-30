'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { toast } from 'sonner';
import { memoryGovernor } from '@/shared/lib/memory-governor';
import { documentStorage } from './reader-storage.adapter';
import { getErrorMessage } from '@/shared/lib/utils';
import { logger } from '@/shared/lib/logger';
import {
  copyToClipboard,
  triggerBrowserTextDownload,
} from '@/features/library/core/coordinator/citation.coordinator';
import {
  fetchReaderDocumentBlob,
  invalidateReaderDocumentBlob,
} from '@/features/library/subsystems/reader/sdk/reader.queries';
import { READER_TOAST_IDS } from '@/features/library/subsystems/reader/domain/reader';
import { registerReaderResourceCleanupHandler } from '@/features/library/sdk/queries/cache-patcher.queries';
import {
  LruTabPool,
  calculateAdaptiveTabPoolCapacity,
  warmViewerPool,
} from '@/features/library/subsystems/reader/domain/tab-pool';
import { useReaderStore } from '@/features/library/subsystems/reader/core/reader.store';
import { getCanonicalSpaceId, isProjectSpaceId } from '@/shared/lib/space-scope';

export function useReaderClipboard(resetDelay = 2000) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  const copy = useCallback(
    async (text: string | null | undefined, label?: string): Promise<boolean> => {
      const clean = text?.trim();
      if (!clean) {
        toast.error('Nothing to copy', { id: READER_TOAST_IDS.clipboard });
        return false;
      }

      try {
        const ok = await copyToClipboard(clean);
        if (!ok) throw new Error('Copy failed');

        const successMessage = label ? `Copied ${label}` : 'Copied';
        toast.success(successMessage, { id: READER_TOAST_IDS.clipboard });

        const activeKey = label || 'copied';
        setCopiedKey(activeKey);

        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => {
          setCopiedKey(null);
        }, resetDelay);

        return true;
      } catch (err: unknown) {
        const errorMsg = err instanceof Error ? err.message : 'Copy failed';
        toast.error(errorMsg, { id: READER_TOAST_IDS.clipboard });
        return false;
      }
    },
    [resetDelay],
  );

  return {
    copy,
    copiedKey,
    isCopied: (key?: string) => (key ? copiedKey === key : Boolean(copiedKey)),
  };
}

export function useReaderFileDownload() {
  const download = useCallback(
    (
      filename: string,
      content: string | null | undefined,
      mimeType = 'text/plain;charset=utf-8',
    ) => {
      if (!content || !content.trim()) {
        toast.error('Nothing to download', { id: READER_TOAST_IDS.download });
        return false;
      }

      try {
        triggerBrowserTextDownload(content, filename, mimeType);
        return true;
      } catch (err: unknown) {
        const errorMsg = err instanceof Error ? err.message : 'Download failed';
        toast.error(errorMsg, { id: READER_TOAST_IDS.download });
        return false;
      }
    },
    [],
  );

  return { download };
}

export interface UsePdfReturn {
  blobUrl: string | null;
  isLoading: boolean;
  error: string | null;
  retry: () => void;
}

export function useReaderDocumentBlobLoader() {
  return useCallback(
    (
      url: string,
      signal?: AbortSignal,
      options?: { spaceId?: string; allowHtml?: boolean },
    ) => fetchReaderDocumentBlob(url, signal, options),
    [],
  );
}

const warmObjectUrlPool = new LruTabPool<{ url: string; objectUrl: string }>(
  calculateAdaptiveTabPoolCapacity(),
);

function buildWarmObjectUrlKey(url: string, spaceId?: string): string {
  return `${spaceId || 'global'}::${url}`;
}

export function evictWarmObjectUrl(url?: string | null, spaceId?: string): void {
  if (!url) return;
  const key = buildWarmObjectUrlKey(url, spaceId);
  const existing = warmObjectUrlPool.peek(key);
  if (existing) {
    URL.revokeObjectURL(existing.objectUrl);
    warmObjectUrlPool.delete(key);
    for (const item of warmViewerPool.getValuesMruOrder()) {
      if (item.blobUrl === existing.objectUrl || item.fileUrl === url) {
        warmViewerPool.delete(item.paperId);
      }
    }
  }
}

export function cleanupReaderResourcesForItems(
  itemIds: Iterable<string>,
  options?: { spaceId?: string; candidateUrls?: Iterable<string | null | undefined> },
): void {
  const spaceId = options?.spaceId;
  const readerStore = useReaderStore.getState();
  const urlsToInvalidate = new Set<string>();

  if (options?.candidateUrls) {
    for (const u of options.candidateUrls) {
      if (u && typeof u === 'string') urlsToInvalidate.add(u);
    }
  }

  for (const id of itemIds) {
    if (!id || id === 'library') continue;
    const openTab = readerStore.tabs.find((t) => t.id === id);
    if (openTab?.fileUrl) urlsToInvalidate.add(openTab.fileUrl);
    const warmEntry = warmViewerPool.peek(id);
    if (warmEntry?.fileUrl) urlsToInvalidate.add(warmEntry.fileUrl);
    warmViewerPool.delete(id);
    if (openTab) readerStore.closeTab(id);
  }

  for (const url of urlsToInvalidate) {
    evictWarmObjectUrl(url, spaceId);
    evictWarmObjectUrl(url, undefined);
    void invalidateReaderDocumentBlob(url, { spaceId });
  }
}

const READER_IDLE_RAM_EVICT_MS = 5 * 60 * 1000;

let activeReaderMountCount = 0;
let idleRamEvictTimer: ReturnType<typeof setTimeout> | null = null;

function cancelIdleRamEvictTimer(): void {
  if (idleRamEvictTimer !== null) {
    clearTimeout(idleRamEvictTimer);
    idleRamEvictTimer = null;
  }
}

export function markReaderMounted(): void {
  activeReaderMountCount += 1;
  cancelIdleRamEvictTimer();
  memoryGovernor.setActiveDomain('reader');
}

export function markReaderUnmounted(): void {
  activeReaderMountCount = Math.max(0, activeReaderMountCount - 1);
  if (activeReaderMountCount === 0 && typeof window !== 'undefined') {
    if (memoryGovernor.getActiveDomain() === 'reader') {
      memoryGovernor.setActiveDomain('workspace');
    }
    cancelIdleRamEvictTimer();
    idleRamEvictTimer = setTimeout(() => {
      idleRamEvictTimer = null;
      if (activeReaderMountCount === 0) {
        clearAllWarmReaderPools();
      }
    }, READER_IDLE_RAM_EVICT_MS);
  }
}

function clearAllWarmReaderPools(): void {
  cancelIdleRamEvictTimer();
  for (const entry of warmObjectUrlPool.getValuesMruOrder()) {
    try {
      URL.revokeObjectURL(entry.objectUrl);
    } catch (_err) {
      // Ignore revokeObjectURL failure on already-revoked URLs
    }
  }
  warmObjectUrlPool.clear();
  warmViewerPool.clear();
}

function hibernateInactiveWarmReaderPools(): number {
  const activeTabId = useReaderStore.getState().activeTabId;
  const activeTab = useReaderStore.getState().tabs.find((t) => t.id === activeTabId);
  const activeUrl = activeTab?.fileUrl;
  let evictedCount = 0;

  for (const item of warmViewerPool.getValuesMruOrder()) {
    if (item.paperId !== activeTabId) {
      warmViewerPool.delete(item.paperId);
      evictedCount += 1;
    }
  }

  for (const key of warmObjectUrlPool.getKeysMruOrder()) {
    const entry = warmObjectUrlPool.peek(key);
    if (entry && (!activeUrl || entry.url !== activeUrl)) {
      try {
        URL.revokeObjectURL(entry.objectUrl);
      } catch (_err) {
        // Ignore revokeObjectURL failure on already-revoked URLs
      }
      warmObjectUrlPool.delete(key);
      evictedCount += 1;
    }
  }

  return evictedCount;
}

if (typeof window !== 'undefined') {
  memoryGovernor.register({
    id: 'library-reader-warm-pools',
    domain: 'reader',
    priority: 30,
    reclaim: ({ level }) => {
      if (level === 'logout') {
        const count = warmObjectUrlPool.size + warmViewerPool.size;
        clearAllWarmReaderPools();
        void documentStorage.clearAll();
        return count;
      }
      if (level === 'route-handover' && activeReaderMountCount === 0) {
        const count = warmObjectUrlPool.size + warmViewerPool.size;
        clearAllWarmReaderPools();
        return count;
      }
      if (level === 'tab-hidden' || level === 'pressure' || level === 'route-handover') {
        return hibernateInactiveWarmReaderPools();
      }
      return 0;
    },
    getStats: () => ({
      id: 'library-reader-warm-pools',
      domain: 'reader',
      entryCount: warmObjectUrlPool.size + warmViewerPool.size,
      details: {
        warmObjectUrls: warmObjectUrlPool.size,
        warmViewerTabs: warmViewerPool.size,
        activeMountCount: activeReaderMountCount,
      },
    }),
  });
}

registerReaderResourceCleanupHandler(cleanupReaderResourcesForItems);

export function usePdf(url: string | null, spaceId?: string): UsePdfReturn {
  const currentSourceKey = `${url ?? ''}::${spaceId ?? ''}`;
  const [retryState, setRetryState] = useState<{ key: string; count: number }>({
    key: currentSourceKey,
    count: 0,
  });
  const retryCount = retryState.key === currentSourceKey ? retryState.count : 0;
  const loadKey = `${currentSourceKey}::${retryCount}`;

  const [pdfState, setPdfState] = useState<{
    key: string;
    blobUrl: string | null;
    isLoading: boolean;
    error: string | null;
  }>(() => {
    if (!url) {
      return { key: loadKey, blobUrl: null, isLoading: false, error: null };
    }
    const direct = warmObjectUrlPool.peek(buildWarmObjectUrlKey(url, spaceId));
    if (direct) {
      return { key: loadKey, blobUrl: direct.objectUrl, isLoading: false, error: null };
    }
    if (spaceId && isProjectSpaceId(spaceId)) {
      const userHit = warmObjectUrlPool.peek(buildWarmObjectUrlKey(url, getCanonicalSpaceId() || ''))?.objectUrl ?? null;
      if (userHit) {
        return { key: loadKey, blobUrl: userHit, isLoading: false, error: null };
      }
    }
    return { key: loadKey, blobUrl: null, isLoading: true, error: null };
  });

  const abortControllerRef = useRef<AbortController | null>(null);

  const retry = useCallback(() => {
    setRetryState((prev) => ({
      key: currentSourceKey,
      count: prev.key === currentSourceKey ? prev.count + 1 : 1,
    }));
  }, [currentSourceKey]);

  useEffect(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }

    if (!url) {
      return undefined;
    }

    const activeUrl = url;
    const poolKey = buildWarmObjectUrlKey(activeUrl, spaceId);

    if (retryCount === 0) {
      const warmHit =
        warmObjectUrlPool.get(poolKey) ||
        (spaceId && isProjectSpaceId(spaceId)
          ? warmObjectUrlPool.get(buildWarmObjectUrlKey(activeUrl, getCanonicalSpaceId() || ''))
          : undefined);
      if (warmHit) {
        warmObjectUrlPool.put(poolKey, warmHit);
        return undefined;
      }
    } else {
      evictWarmObjectUrl(activeUrl, spaceId);
      void invalidateReaderDocumentBlob(activeUrl, { spaceId });
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    let active = true;

    async function loadPdf() {
      try {
        const blob = await fetchReaderDocumentBlob(activeUrl, controller.signal, {
          spaceId,
          forceRefresh: retryCount > 0,
        });

        if (active) {
          const newObjectUrl = URL.createObjectURL(blob);
          const keysBefore = warmObjectUrlPool.getKeysMruOrder();
          const objectUrlsBefore = new Map<string, string>();
          for (const k of keysBefore) {
            const v = warmObjectUrlPool.peek(k);
            if (v) objectUrlsBefore.set(k, v.objectUrl);
          }

          const evictedKey = warmObjectUrlPool.put(
            poolKey,
            { url: activeUrl, objectUrl: newObjectUrl },
            new Set([poolKey]),
          );
          if (evictedKey) {
            const evictedObjectUrl = objectUrlsBefore.get(evictedKey);
            if (evictedObjectUrl && evictedObjectUrl !== newObjectUrl) {
              URL.revokeObjectURL(evictedObjectUrl);
              for (const item of warmViewerPool.getValuesMruOrder()) {
                if (item.blobUrl === evictedObjectUrl) {
                  warmViewerPool.delete(item.paperId);
                }
              }
            }
          }
          setPdfState({
            key: loadKey,
            blobUrl: newObjectUrl,
            isLoading: false,
            error: null,
          });
        }
      } catch (err: unknown) {
        if (controller.signal.aborted) return;
        if (active) {
          logger.error('[usePdf] PDF load error', err);
          setPdfState({
            key: loadKey,
            blobUrl: null,
            isLoading: false,
            error: getErrorMessage(err) || 'Unable to load PDF document.',
          });
        }
      }
    }

    void loadPdf();

    return () => {
      active = false;
      controller.abort();
    };
  }, [url, retryCount, spaceId, loadKey]);

  if (!url) {
    return { blobUrl: null, isLoading: false, error: null, retry };
  }

  if (retryCount === 0) {
    const warmUrl =
      warmObjectUrlPool.peek(buildWarmObjectUrlKey(url, spaceId))?.objectUrl ??
      (spaceId && isProjectSpaceId(spaceId)
        ? warmObjectUrlPool.peek(buildWarmObjectUrlKey(url, getCanonicalSpaceId() || ''))?.objectUrl
        : undefined);
    if (warmUrl) {
      return { blobUrl: warmUrl, isLoading: false, error: null, retry };
    }
  }

  if (pdfState.key !== loadKey) {
    return { blobUrl: null, isLoading: true, error: null, retry };
  }

  return {
    blobUrl: pdfState.blobUrl,
    isLoading: pdfState.isLoading,
    error: pdfState.error,
    retry,
  };
}
