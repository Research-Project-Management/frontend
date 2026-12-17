/**
 * provider-pool.ts
 *
 * Multi-tab resilient singleton pool management for YjsSocketIOProvider instances.
 * Implements Object Pool / Ref-Counted Registry pattern with:
 * - O(1) secondary indices by `projectId:pageId` and `pageId`
 * - Bounded Warm Grace Queue (`MAX_IDLE_PROVIDERS = 4`, `IDLE_GRACE_MS = 15_000`)
 *   eliminating socket/IndexedDB/WebLock churn during rapid multi-chapter tab flipping.
 */

import { applyTextDiff, type YjsSocketIOProviderOptions } from './awareness-sync';
import { YjsSocketIOProvider } from './provider';
import { registerActiveYjsDbChecker } from './server-rebuild';
import { YJS_IDB_PREFIX } from './yjs-idb-janitor';

export const MAX_IDLE_PROVIDERS = 4;
export const IDLE_GRACE_MS = 15_000;

export interface ReleaseYjsProviderOptions {
  /** Hold `refCount === 0` provider in the warm grace queue even before initial sync completes. */
  useGraceQueue?: boolean;
  /** Custom grace duration in ms (defaults to `IDLE_GRACE_MS = 15_000`). */
  graceMs?: number;
  /** Skip the warm grace queue and destroy immediately when `refCount` reaches `0`. */
  immediate?: boolean;
}

interface PooledYjsEntry {
  key: string;
  projectKey: string;
  pageId: string;
  projectId: string;
  userId?: string;
  provider: YjsSocketIOProvider;
  refCount: number;
  idleTimer: ReturnType<typeof setTimeout> | null;
}

class YjsProviderPool {
  private readonly byKey = new Map<string, PooledYjsEntry>();
  private readonly byProjectPage = new Map<string, Set<PooledYjsEntry>>();
  private readonly byPage = new Map<string, Set<PooledYjsEntry>>();
  private readonly idleSet = new Set<PooledYjsEntry>();
  private readonly clearedListeners = new Set<() => void>();
  private poolEpoch = 0;

  public static buildKey(projectId: string, pageId: string, userId?: string): string {
    const userPrefix = userId ? `${userId}:` : '';
    return `${userPrefix}${projectId}:${pageId}`;
  }

  public static buildProjectPageKey(projectId: string, pageId: string): string {
    return `${projectId}:${pageId}`;
  }

  public subscribeCleared = (listener: () => void): (() => void) => {
    this.clearedListeners.add(listener);
    return () => {
      this.clearedListeners.delete(listener);
    };
  };

  public getEpoch = (): number => {
    return this.poolEpoch;
  };

  public getIdleCount(): number {
    return this.idleSet.size;
  }

  public hasDatabaseName(dbName: string): boolean {
    if (!dbName.startsWith(YJS_IDB_PREFIX)) return false;
    const projectKey = dbName.slice(YJS_IDB_PREFIX.length);
    const projSet = this.byProjectPage.get(projectKey);
    if (!projSet) return false;
    for (const entry of projSet) {
      if (!entry.provider.isDestroyed) {
        return true;
      }
    }
    return false;
  }

  private cancelIdleGrace(entry: PooledYjsEntry): void {
    if (entry.idleTimer !== null) {
      clearTimeout(entry.idleTimer);
      entry.idleTimer = null;
    }
    this.idleSet.delete(entry);
  }

  private evictIdleEntry(
    entry: PooledYjsEntry,
    options?: { skipFlush?: boolean; wipeData?: boolean },
  ): void {
    this.cancelIdleGrace(entry);
    this.unindexEntry(entry);
    if (!entry.provider.isDestroyed) {
      entry.provider.destroy(options);
    }
  }

  private indexEntry(entry: PooledYjsEntry): void {
    this.byKey.set(entry.key, entry);

    let projSet = this.byProjectPage.get(entry.projectKey);
    if (!projSet) {
      projSet = new Set();
      this.byProjectPage.set(entry.projectKey, projSet);
    }
    projSet.add(entry);

    let pageSet = this.byPage.get(entry.pageId);
    if (!pageSet) {
      pageSet = new Set();
      this.byPage.set(entry.pageId, pageSet);
    }
    pageSet.add(entry);
  }

  private unindexEntry(entry: PooledYjsEntry): void {
    this.cancelIdleGrace(entry);
    this.byKey.delete(entry.key);

    const projSet = this.byProjectPage.get(entry.projectKey);
    if (projSet) {
      projSet.delete(entry);
      if (projSet.size === 0) {
        this.byProjectPage.delete(entry.projectKey);
      }
    }

    const pageSet = this.byPage.get(entry.pageId);
    if (pageSet) {
      pageSet.delete(entry);
      if (pageSet.size === 0) {
        this.byPage.delete(entry.pageId);
      }
    }
  }

  public getOrCreate(
    projectId: string,
    pageId: string,
    options?: YjsSocketIOProviderOptions,
  ): YjsSocketIOProvider {
    const userId = options?.user?.id;
    const key = YjsProviderPool.buildKey(projectId, pageId, userId);
    const existing = this.byKey.get(key);
    if (existing && !existing.provider.isDestroyed) {
      this.cancelIdleGrace(existing);
      if (options?.commandBus) {
        existing.provider.setCommandBus(options.commandBus);
      }
      if (options?.initialContent) {
        existing.provider.setInitialContent(options.initialContent);
      }
      existing.refCount++;
      return existing.provider;
    }
    if (existing) {
      this.unindexEntry(existing);
    }
    const provider = new YjsSocketIOProvider(projectId, pageId, undefined, options);
    const entry: PooledYjsEntry = {
      key,
      projectKey: YjsProviderPool.buildProjectPageKey(projectId, pageId),
      pageId,
      projectId,
      userId,
      provider,
      refCount: 1,
      idleTimer: null,
    };
    this.indexEntry(entry);
    return provider;
  }

  public release(
    projectId: string,
    pageId: string,
    targetProvider?: YjsSocketIOProvider,
    userId?: string,
    releaseOptions?: ReleaseYjsProviderOptions,
  ): void {
    const key = YjsProviderPool.buildKey(projectId, pageId, userId);
    let item = this.byKey.get(key);

    if (!item && userId) {
      item = this.byKey.get(YjsProviderPool.buildKey(projectId, pageId));
    }
    if (!item) {
      const projEntries = this.byProjectPage.get(
        YjsProviderPool.buildProjectPageKey(projectId, pageId),
      );
      if (projEntries) {
        for (const candidate of projEntries) {
          if (!targetProvider || candidate.provider === targetProvider) {
            item = candidate;
            break;
          }
        }
      }
    }

    if (!item) {
      if (targetProvider && !targetProvider.isDestroyed) {
        targetProvider.destroy();
      }
      return;
    }

    if (targetProvider && item.provider !== targetProvider) {
      if (!targetProvider.isDestroyed) {
        targetProvider.destroy();
      }
      return;
    }

    item.refCount = Math.max(0, item.refCount - 1);
    if (item.refCount > 0) {
      return;
    }

    const shouldHoldInGraceQueue =
      !releaseOptions?.immediate &&
      !item.provider.isDestroyed &&
      (Boolean(releaseOptions?.useGraceQueue) ||
        item.provider.isSynced ||
        item.provider.status === 'connected' ||
        item.provider.yText.length > 0 ||
        item.provider.pendingUpdateCount > 0);

    if (!shouldHoldInGraceQueue) {
      this.evictIdleEntry(item);
      return;
    }

    this.cancelIdleGrace(item);
    this.idleSet.add(item);

    const graceMs = Math.max(0, releaseOptions?.graceMs ?? IDLE_GRACE_MS);
    const timer = setTimeout(() => {
      item.idleTimer = null;
      if (item.refCount === 0) {
        this.evictIdleEntry(item);
      }
    }, graceMs);
    if (typeof (timer as { unref?: () => void }).unref === 'function') {
      (timer as { unref: () => void }).unref();
    }
    item.idleTimer = timer;

    while (this.idleSet.size > MAX_IDLE_PROVIDERS) {
      const oldest = this.idleSet.values().next().value;
      if (!oldest) break;
      this.evictIdleEntry(oldest);
    }
  }

  public reclaimIdle(options?: { skipFlush?: boolean; wipeData?: boolean }): number {
    if (this.idleSet.size === 0) return 0;
    const snapshots = Array.from(this.idleSet);
    this.idleSet.clear();
    for (const entry of snapshots) {
      if (entry.idleTimer !== null) {
        clearTimeout(entry.idleTimer);
        entry.idleTimer = null;
      }
      if (entry.refCount === 0) {
        this.unindexEntry(entry);
        if (!entry.provider.isDestroyed) {
          entry.provider.destroy(options);
        }
      }
    }
    return snapshots.length;
  }

  public findActive(pageId: string, projectId?: string): YjsSocketIOProvider | null {
    if (projectId) {
      const projKey = YjsProviderPool.buildProjectPageKey(projectId, pageId);
      const direct = this.byKey.get(projKey);
      if (direct && !direct.provider.isDestroyed) {
        return direct.provider;
      }
      const projSet = this.byProjectPage.get(projKey);
      if (projSet) {
        for (const entry of projSet) {
          if (!entry.provider.isDestroyed) {
            return entry.provider;
          }
        }
      }
    }

    const pageSet = this.byPage.get(pageId);
    if (pageSet) {
      for (const entry of pageSet) {
        if (!entry.provider.isDestroyed) {
          return entry.provider;
        }
      }
    }
    return null;
  }

  public markHttpSaved(pageId: string): void {
    const pageSet = this.byPage.get(pageId);
    if (!pageSet) return;
    for (const { provider } of pageSet) {
      if (!provider.isDestroyed) {
        provider.markHttpSaved();
      }
    }
  }

  public flushOne(projectId: string | undefined, pageId: string): boolean {
    const provider = this.findActive(pageId, projectId);
    return provider ? provider.flushPendingUpdates() : false;
  }

  public flushAll(projectId?: string): number {
    let count = 0;
    for (const { provider } of this.byKey.values()) {
      if (!provider.isDestroyed && (!projectId || provider.spaceId === projectId)) {
        provider.flushPendingUpdates();
        count++;
      }
    }
    return count;
  }

  public evictByPage(
    pageId: string,
    options: { skipFlush?: boolean; wipeData?: boolean } = { skipFlush: true },
  ): number {
    const pageSet = this.byPage.get(pageId);
    if (!pageSet || pageSet.size === 0) return 0;
    const entries = Array.from(pageSet);
    const skipFlush = options.skipFlush ?? true;
    for (const entry of entries) {
      this.unindexEntry(entry);
      if (!entry.provider.isDestroyed) {
        entry.provider.destroy({ skipFlush, wipeData: options.wipeData });
      }
    }
    if (entries.length > 0) {
      this.poolEpoch++;
      for (const listener of this.clearedListeners) {
        try {
          listener();
        } catch (_err) {
          // Ignore listener error
        }
      }
    }
    return entries.length;
  }

  public clear(options?: { skipFlush?: boolean; wipeData?: boolean }): void {
    for (const entry of this.idleSet) {
      if (entry.idleTimer !== null) {
        clearTimeout(entry.idleTimer);
        entry.idleTimer = null;
      }
    }
    this.idleSet.clear();
    for (const item of this.byKey.values()) {
      if (item.idleTimer !== null) {
        clearTimeout(item.idleTimer);
        item.idleTimer = null;
      }
      item.provider.destroy(options);
    }
    this.byKey.clear();
    this.byProjectPage.clear();
    this.byPage.clear();
    this.poolEpoch++;
    for (const listener of this.clearedListeners) {
      try {
        listener();
      } catch (_err) {
        // Ignore listener error
      }
    }
  }
}

const yjsProviderPool = new YjsProviderPool();
registerActiveYjsDbChecker((dbName) => yjsProviderPool.hasDatabaseName(dbName));

export function subscribeYjsPoolCleared(listener: () => void): () => void {
  return yjsProviderPool.subscribeCleared(listener);
}

export function getYjsPoolEpoch(): number {
  return yjsProviderPool.getEpoch();
}

export function getIdleYjsProviderCount(): number {
  return yjsProviderPool.getIdleCount();
}

export function reclaimIdleYjsProviders(
  options?: { skipFlush?: boolean; wipeData?: boolean },
): number {
  return yjsProviderPool.reclaimIdle(options);
}

export function isYjsDbActiveInPool(dbName: string): boolean {
  return yjsProviderPool.hasDatabaseName(dbName);
}

export function getOrCreateYjsProvider(
  projectId: string,
  pageId: string,
  options?: YjsSocketIOProviderOptions,
): YjsSocketIOProvider {
  return yjsProviderPool.getOrCreate(projectId, pageId, options);
}

export function releaseYjsProvider(
  projectId: string,
  pageId: string,
  targetProvider?: YjsSocketIOProvider,
  userId?: string,
  releaseOptions?: ReleaseYjsProviderOptions,
): void {
  yjsProviderPool.release(projectId, pageId, targetProvider, userId, releaseOptions);
}

/**
 * Safe handle-based acquisition preventing double-release or race conditions in React effects.
 * Holds released providers in the bounded 15s warm grace queue (`MAX_IDLE_PROVIDERS = 4`).
 */
export function acquireYjsProvider(
  projectId: string,
  pageId: string,
  options?: YjsSocketIOProviderOptions,
): { provider: YjsSocketIOProvider; release: () => void } {
  const provider = getOrCreateYjsProvider(projectId, pageId, options);
  let released = false;
  return {
    provider,
    release: () => {
      if (released) return;
      released = true;
      releaseYjsProvider(projectId, pageId, provider, options?.user?.id, {
        useGraceQueue: true,
      });
    },
  };
}

export function markHttpSavedWhileDisconnected(pageId: string): void {
  yjsProviderPool.markHttpSaved(pageId);
}

export function flushYjsProvider(projectId: string | undefined, pageId: string): boolean {
  return yjsProviderPool.flushOne(projectId, pageId);
}

export function flushYjsProviders(projectId?: string): number {
  return yjsProviderPool.flushAll(projectId);
}

export function getActiveYjsProvider(pageId: string, projectId?: string): YjsSocketIOProvider | null {
  return yjsProviderPool.findActive(pageId, projectId);
}

export function updateActiveYjsDocContent(
  pageId: string,
  nextContent: string,
  projectId?: string,
  origin: unknown = 'local-set-content',
): boolean {
  const provider = getActiveYjsProvider(pageId, projectId);
  if (!provider) return false;
  applyTextDiff(provider.yText, nextContent, origin);
  provider.flushPendingUpdates();
  return true;
}

export function evictYjsProviderByDocId(
  docId: string,
  options: { skipFlush?: boolean; wipeData?: boolean } = { skipFlush: true },
): number {
  return yjsProviderPool.evictByPage(docId, options);
}

export function clearYjsProviderPool(
  options?: { skipFlush?: boolean; wipeData?: boolean },
): void {
  yjsProviderPool.clear(options);
}
