/**
 * Lightweight IndexedDB cache for Work Items (instant cold-start hydration + TTL janitor).
 * Zero external dependencies; gracefully degrades to no-op in SSR or restricted environments.
 */

import { memoryGovernor } from '@/shared/lib/memory-governor';
import type { Item } from '@/features/projects/project-id/work-items/types/item.types';

const DB_NAME = 'flux_work_items_cache_v1';
const STORE_NAME = 'project_items';
const MUTATION_STORE_NAME = 'offline_mutations';
const DB_VERSION = 2;
const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const MAX_CACHED_PROJECTS = 12;

export interface OfflineWorkItemMutation {
  id: string;
  projectId: string;
  type: 'update' | 'create' | 'delete';
  workItemId?: string;
  payload: Record<string, unknown>;
  createdAt: number;
}

interface CachedProjectItemsRecord {
  key: string;
  userId?: string;
  projectId: string;
  items: Item[];
  updatedAt: number;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'key' });
          store.createIndex('updatedAt', 'updatedAt', { unique: false });
        }
        if (!db.objectStoreNames.contains(MUTATION_STORE_NAME)) {
          const mutStore = db.createObjectStore(MUTATION_STORE_NAME, { keyPath: 'id' });
          mutStore.createIndex('createdAt', 'createdAt', { unique: false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        dbPromise = null;
        resolve(null);
      };
    } catch (_err) {
      // IndexedDB blocked (e.g. private mode quota)
      dbPromise = null;
      resolve(null);
    }
  });

  return dbPromise;
}

export async function readCachedProjectItems(
  projectId: string,
  ttlMs: number = DEFAULT_TTL_MS,
  userId?: string | null,
): Promise<Item[] | null> {
  if (!projectId || !userId) return null;
  const db = await openCacheDb();
  if (!db) return null;

  return new Promise<Item[] | null>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(`project:${userId}:${projectId}`);
      req.onsuccess = () => {
        const record = req.result as CachedProjectItemsRecord | undefined;
        if (!record || record.userId !== userId || !Array.isArray(record.items)) {
          resolve(null);
          return;
        }
        if (Date.now() - record.updatedAt > ttlMs) {
          resolve(null);
          return;
        }
        resolve(record.items);
      };
      req.onerror = () => resolve(null);
    } catch (_err) {
      // Fallback safely on IDB transaction error
      resolve(null);
    }
  });
}

export async function writeCachedProjectItems(
  projectId: string,
  items: Item[],
  userId?: string | null,
): Promise<void> {
  if (!projectId || !userId || !Array.isArray(items)) return;
  const db = await openCacheDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const record: CachedProjectItemsRecord = {
        key: `project:${userId}:${projectId}`,
        userId,
        projectId,
        items: items.slice(0, 200),
        updatedAt: Date.now(),
      };
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch (_err) {
      // Non-fatal cache write failure
      resolve();
    }
  });

  void pruneOldProjectCaches(db);
}

function runProjectCachePruneTransaction(db: IDBDatabase): void {
  const tx = db.transaction(STORE_NAME, 'readwrite');
  const store = tx.objectStore(STORE_NAME);
  const index = store.index('updatedAt');
  const req = index.getAll();
  const cutoff = Date.now() - DEFAULT_TTL_MS;
  req.onsuccess = () => {
    const records = (req.result as CachedProjectItemsRecord[]) || [];
    const active: CachedProjectItemsRecord[] = [];
    for (const rec of records) {
      if (!rec.updatedAt || rec.updatedAt < cutoff) {
        store.delete(rec.key);
      } else {
        active.push(rec);
      }
    }
    if (active.length <= MAX_CACHED_PROJECTS) return;
    const toDelete = active.slice(0, active.length - MAX_CACHED_PROJECTS);
    for (const rec of toDelete) {
      store.delete(rec.key);
    }
  };
}

export async function clearOfflineWorkItemCache(): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction([STORE_NAME, MUTATION_STORE_NAME], 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.objectStore(MUTATION_STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch (_err) {
      // Non-fatal IndexedDB clear error on session reset
      resolve();
    }
  });
}

if (typeof window !== 'undefined') {
  memoryGovernor.register({
    id: 'work-items-offline-idb',
    domain: 'workspace',
    priority: 35,
    reclaim: ({ level }) => {
      if (level === 'logout') {
        void clearOfflineWorkItemCache();
        return 1;
      }
      return 0;
    },
    getStats: () => ({
      id: 'work-items-offline-idb',
      domain: 'workspace',
      entryCount: dbPromise ? 1 : 0,
    }),
  });
}

async function pruneOldProjectCaches(db: IDBDatabase): Promise<void> {
  try {
    runProjectCachePruneTransaction(db);
  } catch (_err) {
    // Janitor failure is non-critical
  }
}

export async function enqueueOfflineMutation(
  mutation: Omit<OfflineWorkItemMutation, 'id' | 'createdAt'>,
): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;

  const entry: OfflineWorkItemMutation = {
    ...mutation,
    id: `mut_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    createdAt: Date.now(),
  };

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(MUTATION_STORE_NAME, 'readwrite');
      tx.objectStore(MUTATION_STORE_NAME).put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch (_err) {
      // Non-fatal offline queue write error
      resolve();
    }
  });
}

export async function flushOfflineMutations(
  executor: (mutation: OfflineWorkItemMutation) => Promise<void>,
): Promise<number> {
  const db = await openCacheDb();
  if (!db) return 0;

  const pending = await new Promise<OfflineWorkItemMutation[]>((resolve) => {
    try {
      const tx = db.transaction(MUTATION_STORE_NAME, 'readonly');
      const req = tx.objectStore(MUTATION_STORE_NAME).index('createdAt').getAll();
      req.onsuccess = () => resolve((req.result as OfflineWorkItemMutation[]) || []);
      req.onerror = () => resolve([]);
    } catch (_err) {
      // Non-fatal offline queue read error
      resolve([]);
    }
  });

  let flushed = 0;
  for (const item of pending) {
    try {
      await executor(item);
      await new Promise<void>((resolve) => {
        try {
          const tx = db.transaction(MUTATION_STORE_NAME, 'readwrite');
          tx.objectStore(MUTATION_STORE_NAME).delete(item.id);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch (_err) {
          // Non-fatal delete error
          resolve();
        }
      });
      flushed += 1;
    } catch (err: unknown) {
      const status =
        err && typeof err === 'object'
          ? ((err as { status?: number; response?: { status?: number } }).status ??
            (err as { response?: { status?: number } }).response?.status)
          : undefined;
      const isPermanentClientError =
        typeof status === 'number' &&
        status >= 400 &&
        status < 500 &&
        status !== 408 &&
        status !== 429;
      if (isPermanentClientError) {
        // Drop permanent 4xx poison-pill mutation so it does not block subsequent queued writes
        await new Promise<void>((resolve) => {
          try {
            const tx = db.transaction(MUTATION_STORE_NAME, 'readwrite');
            tx.objectStore(MUTATION_STORE_NAME).delete(item.id);
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
          } catch (_delErr) {
            // Non-fatal delete error
            resolve();
          }
        });
        continue;
      }
      // Stop replay on transient network/5xx failure; will retry on next online event
      break;
    }
  }
  return flushed;
}
