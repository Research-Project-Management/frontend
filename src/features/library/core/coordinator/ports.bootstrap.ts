'use client';

import { QueryClient } from '@tanstack/react-query';
import {
  registerBinaryCachePort,
  registerIngestionProgressPort,
  registerFeedHydrationObserver,
  registerNavigationPrefetchPort,
  registerExternalIntegrationPort,
  registerNotificationPort,
  registerClientStoragePort,
  notifyDraftCacheCleared,
} from '@/features/library/sdk/ports';
import { libraryNotify } from '@/features/library/core/adapters/notification.adapter';
import { FeedsService } from '@/features/library/subsystems/feeds/sdk/feeds.client';
import { invalidatePdfBlobCache } from '@/features/library/subsystems/reader/sdk/pdf-blob.client';
import {
  documentStorage,
  extractStableUserNamespace,
} from '@/features/library/subsystems/reader/core/reader-storage.adapter';
import {
  prefetchLibraryCollection,
  prefetchLibrarySpaceScope,
  integrationService,
} from '@/features/library/core/adapters/external-features.adapter';
import { useProcessModalStore } from '@/features/library/subsystems/ingestion/core/process-modal.store';
import {
  useFeedsStore,
  registerFeedsGateway,
} from '@/features/library/subsystems/feeds/core/feeds.store';
import { registerSpaceChangeListener } from '@/features/library/core/store/ui.store';
import {
  useLibraryCommandStore,
  registerDraftCacheClearHandler,
} from '@/features/library/core/manager/command.manager';

let initialized = false;

/**
 * Library Composition Root (Dependency Inversion / Hollywood Principle Wiring).
 *
 * Connects all lower-layer Ports (`sdk/ports.ts`, `core/store/*`, `core/manager/*`)
 * to their concrete adapters/implementations without creating upward imports.
 * Idempotent: safe to import from any coordinator entrypoint.
 */
export function ensureLibraryPortsRegistered(): void {
  if (initialized) return;
  initialized = true;

  // 1. SDK HTTP Client -> Core IndexedDB Binary Cache Adapter
  registerBinaryCachePort({
    extractUserNamespace: (token) => extractStableUserNamespace(token),
    getDocumentBinary: (key) => documentStorage.getDocumentBinary(key),
    saveDocumentBinary: async (key, blob) => {
      await documentStorage.saveDocumentBinary(key, blob);
    },
    deleteDocumentBinary: async (key) => {
      await documentStorage.deleteDocumentBinary(key);
    },
    clearAll: () => documentStorage.clearAll(),
    invalidateBlobCache: (url, options) => invalidatePdfBlobCache(url, options),
  });

  // 2. SDK Ingestion Polling -> Core Process Modal Store & Toast Notifications
  registerIngestionProgressPort({
    startBackgroundRun: ({ runId, itemId, title, spaceId, autoMinimize = false }) => {
      useProcessModalStore.getState().initializeBatchRun(
        runId,
        title,
        [{ id: itemId, title, status: 'PROCESSING' }],
        { spaceId, currentTitle: title, autoMinimize },
      );
    },
    updateBackgroundItem: (itemId, patch) => {
      useProcessModalStore.getState().patchBatchItemAndRecalculate(itemId, patch);
    },
    completeBackgroundRun: (errorMessage) => {
      useProcessModalStore.getState().completeBatchRun(errorMessage);
    },
    hasBackgroundItem: (itemId) =>
      Boolean(
        useProcessModalStore.getState().state.data?.items.some((item) => item.id === itemId),
      ),
    notifyLoading: (message, id) => {
      libraryNotify.loading(message, id ? { id } : undefined);
    },
    notifySuccess: (title, description, id) => {
      libraryNotify.success(title, { description, ...(id ? { id } : {}) });
    },
    notifyError: (title, description, id) => {
      libraryNotify.error(title, { description, ...(id ? { id } : {}) });
    },
    dismissNotification: (id) => {
      libraryNotify.dismiss(id);
    },
  });

  // 3. SDK Queries -> Core Feeds Store Hydration Port
  registerFeedHydrationObserver({
    onServerFeedsHydrated: (feeds, spaceId) =>
      useFeedsStore.getState().hydrateFeeds(feeds, spaceId),
    onReadEntriesHydrated: (entryIds) => useFeedsStore.getState().hydrateReadEntries(entryIds),
    onLoadFeedsFallback: async (options) => {
      await useFeedsStore.getState().loadFeeds(options);
      return useFeedsStore.getState().feeds;
    },
    onAddFeed: async (name, url, retentionDays, options) =>
      useFeedsStore.getState().subscribeFeedAsync(name, url, retentionDays, options),
    onUpdateFeed: (id, updates, spaceId) =>
      useFeedsStore.getState().updateFeed(id, updates, spaceId),
    onRemoveFeed: (id, spaceId) => useFeedsStore.getState().removeFeed(id, spaceId),
    getFeeds: (spaceId) => {
      const state = useFeedsStore.getState();
      if (spaceId) {
        return state.feedsBySpace[spaceId] ?? (state.activeSpaceId === spaceId ? state.feeds : []);
      }
      return state.feeds;
    },
  });

  // 4. Core Feeds Store -> SDK Feeds HTTP Client Gateway
  registerFeedsGateway(FeedsService);

  // 5. Core UI Store -> Core Command Manager History Clear
  registerSpaceChangeListener(() => {
    useLibraryCommandStore.getState().clearHistory();
  });

  // 6. Core Command Manager -> SDK Draft Cache Clear Event Port
  registerDraftCacheClearHandler((groupKey) => {
    notifyDraftCacheCleared(groupKey);
  });

  // 7. SDK Cache Patcher -> External Shell Navigation Prefetch Port
  registerNavigationPrefetchPort({
    prefetchLibraryCollection: (queryClient, projectId, collectionId) => {
      if (queryClient instanceof QueryClient) {
        prefetchLibraryCollection(queryClient, projectId, collectionId);
      }
    },
    prefetchLibrarySpaceScope: (queryClient, spaceId) => {
      if (queryClient instanceof QueryClient) {
        prefetchLibrarySpaceScope(queryClient, spaceId);
      }
    },
  });

  // 8. SDK Ingestion Queries -> External Settings Integration Port
  registerExternalIntegrationPort({
    getCollectionBibtex: (provider, remoteCollectionId) =>
      integrationService.getCollectionBibtex(provider, remoteCollectionId),
  });

  // 9. Headless SDK Queries -> Centralized Notification Adapter
  registerNotificationPort(libraryNotify);

  // 10. Headless SDK -> Browser Key-Value Storage Port
  registerClientStoragePort({
    getItem: (key) => (typeof window !== 'undefined' && window.localStorage ? window.localStorage.getItem(key) : null),
    setItem: (key, value) => {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(key, value);
      }
    },
  });
}

ensureLibraryPortsRegistered();
