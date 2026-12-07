/**
 * Tier 4 Client-Side Document Binary Storage (OPFS with IndexedDB Fallback).
 * Provides zero-network instant loading across tab switching, page reloads (F5),
 * and offline sessions for academic papers (PDFs).
 */

import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { withWebLock } from '@/shared/lib/multi-tab';
import { isQuotaExceededError } from '@/shared/utils/storage-error.util';
import {
  ARXIV_MEAN_PAPER_BYTES,
  MAX_READER_DISK_CEILING_BYTES,
  MIN_READER_DISK_FLOOR_BYTES,
  calculateAdaptiveReaderQuota,
  extractStableUserNamespace,
  hasPdfMagicBytes,
  isValidDocumentBinary,
  toSafeOpfsFileName,
} from './reader-storage-quota';

export {
  MIN_READER_DISK_FLOOR_BYTES,
  MAX_READER_DISK_CEILING_BYTES,
  calculateAdaptiveReaderQuota,
  extractStableUserNamespace,
  hasPdfMagicBytes,
  isValidDocumentBinary,
};

const STORAGE_DB_NAME = 'flux:library:doc_storage:v1';
const STORAGE_STORE_NAME = 'pdf_binaries';
const DOC_STORAGE_LOCK_PREFIX = 'flux:doc-storage:';

interface StoredDocumentMeta {
  key: string;
  sizeBytes: number;
  lastAccessedAt: number;
  createdAt: number;
  mimeType: string;
}

interface StorageStats {
  count: number;
  totalBytes: number;
  maxBytes: number;
  maxCachedDocs: number;
  quotaBytes?: number;
  usageBytes?: number;
}

interface StoredDocumentRecord extends StoredDocumentMeta {
  buffer?: ArrayBuffer;
}

interface ReaderStorageDbSchema extends DBSchema {
  [STORAGE_STORE_NAME]: {
    key: string;
    value: StoredDocumentRecord;
    indexes: {
      lastAccessedAt: number;
    };
  };
}

class DocumentStorageService {
  private memoryFallback = new Map<string, { buffer: ArrayBuffer; meta: StoredDocumentMeta }>();
  private idbPromise: Promise<IDBPDatabase<ReaderStorageDbSchema> | null> | null = null;
  private maxDiskBytes = MAX_READER_DISK_CEILING_BYTES;
  private maxCachedDocs = Math.floor(MAX_READER_DISK_CEILING_BYTES / ARXIV_MEAN_PAPER_BYTES);
  private isOpfsSupported = false;
  private opfsRootDir: FileSystemDirectoryHandle | null = null;
  private initPromise: Promise<void> | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      this.initPromise = this.initStorageEngine();
    }
  }

  private async ensureInitialized(): Promise<void> {
    if (this.initPromise) {
      await this.initPromise;
    }
  }

  private async initStorageEngine(): Promise<void> {
    try {
      if (typeof navigator !== 'undefined' && navigator.storage) {
        if (typeof navigator.storage.persist === 'function') {
          void navigator.storage.persist().catch(() => false);
        }
        if (typeof navigator.storage.estimate === 'function') {
          const est = await navigator.storage.estimate();
          const policy = calculateAdaptiveReaderQuota(est.quota, est.usage);
          this.maxDiskBytes = policy.maxDiskBytes;
          this.maxCachedDocs = policy.maxCachedDocs;
        }
        if (typeof navigator.storage.getDirectory === 'function') {
          this.opfsRootDir = await navigator.storage.getDirectory();
          this.isOpfsSupported = Boolean(this.opfsRootDir);
        }
      }
    } catch {
      this.isOpfsSupported = false;
      this.opfsRootDir = null;
    }
  }

  private openIndexedDb(): Promise<IDBPDatabase<ReaderStorageDbSchema> | null> {
    if (typeof window === 'undefined' || typeof window.indexedDB === 'undefined') {
      return Promise.resolve(null);
    }
    if (this.idbPromise) return this.idbPromise;

    this.idbPromise = openDB<ReaderStorageDbSchema>(STORAGE_DB_NAME, 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORAGE_STORE_NAME)) {
          const store = db.createObjectStore(STORAGE_STORE_NAME, { keyPath: 'key' });
          store.createIndex('lastAccessedAt', 'lastAccessedAt', { unique: false });
        }
      },
      blocked: () => {
        this.idbPromise = null;
      },
      blocking: () => {
        this.idbPromise?.then((db) => db?.close()).catch(() => {});
        this.idbPromise = null;
      },
      terminated: () => {
        this.idbPromise = null;
      },
    }).catch(() => {
      this.idbPromise = null;
      return null;
    });

    return this.idbPromise;
  }

  /**
   * Stores binary payload into persistent client storage (OPFS / IndexedDB / Memory).
   * Enforces pre-write integrity gate, QuotaExceededError emergency eviction,
   * and LRU quota bounds on total size and document count.
   */
  async saveDocumentBinary(
    key: string,
    data: Blob | ArrayBuffer,
    mimeType = 'application/pdf',
  ): Promise<void> {
    if (!key || typeof key !== 'string') return;
    const buffer = data instanceof Blob ? await data.arrayBuffer() : data;
    if (!isValidDocumentBinary(buffer, mimeType)) {
      return;
    }

    const sizeBytes = buffer.byteLength;
    const now = Date.now();
    const meta: StoredDocumentMeta = {
      key,
      sizeBytes,
      lastAccessedAt: now,
      createdAt: now,
      mimeType,
    };

    // 1. Try OPFS (Tier 4A: Fast NVMe/SSD direct access) guarded by per-file Web Lock
    // to prevent cross-tab NoModificationAllowedError when 2 tabs cache the same PDF simultaneously.
    if (this.isOpfsSupported && this.opfsRootDir) {
      try {
        const safeName = this.toSafeOpfsFileName(key);
        const opfsDir = this.opfsRootDir;
        await withWebLock(`${DOC_STORAGE_LOCK_PREFIX}write:${safeName}`, async () => {
          const fileHandle = await opfsDir.getFileHandle(safeName, { create: true });
          const writable = await fileHandle.createWritable();
          await writable.write(buffer);
          await writable.close();
        });
        // Record metadata in IDB for fast index & quota management
        await this.saveMetaToIndexedDb(meta);
        await this.enforceQuota();
        return;
      } catch (opfsErr) {
        if (isQuotaExceededError(opfsErr)) {
          await this.evictOldestFraction(0.5);
        }
        // Fallback to IndexedDB
      }
    }

    // 2. Try IndexedDB (Tier 4B)
    const db = await this.openIndexedDb();
    if (db) {
      const writeToIdb = async () => {
        await db.put(STORAGE_STORE_NAME, { ...meta, buffer });
      };

      try {
        await writeToIdb();
        await this.enforceQuota();
        return;
      } catch (idbErr) {
        if (isQuotaExceededError(idbErr)) {
          const retryAfterEviction = async (): Promise<boolean> => {
            await this.evictOldestFraction(0.5);
            await writeToIdb();
            await this.enforceQuota();
            return true;
          };
          try {
            if (await retryAfterEviction()) return;
          } catch (_err) {
            // Fall through to memory fallback
          }
        }
      }
    }

    // 3. Volatile In-Memory fallback (Node/JSDOM/SSR/Incognito Quota Full)
    this.memoryFallback.set(key, { buffer, meta });
    await this.enforceMemoryQuota();
  }

  private toSafeOpfsFileName(key: string): string {
    return toSafeOpfsFileName(key);
  }

  /**
   * Retrieves binary document from storage. Returns null on Cache Miss.
   * Touches `lastAccessedAt` for LRU ordering on Hit.
   */
  async getDocumentBinary(key: string): Promise<Blob | null> {
    await this.ensureInitialized();
    // 1. Try OPFS
    if (this.isOpfsSupported && this.opfsRootDir) {
      const opfsDir = this.opfsRootDir;
      const readFromOpfs = async (): Promise<Blob> => {
        const safeName = this.toSafeOpfsFileName(key);
        const fileHandle = await opfsDir.getFileHandle(safeName);
        const file = await fileHandle.getFile();
        const meta = await this.getMetaFromIndexedDb(key);
        void this.touchAccess(key);
        return new Blob([await file.arrayBuffer()], { type: meta?.mimeType || 'application/pdf' });
      };
      try {
        return await readFromOpfs();
      } catch (_err) {
        // Continue to IDB when OPFS entry does not exist
      }
    }

    // 2. Try IndexedDB
    const db = await this.openIndexedDb();
    if (db) {
      const readFromIdb = async (): Promise<Blob | null> => {
        const record = await db.get(STORAGE_STORE_NAME, key);
        if (record && record.buffer) {
          void this.touchAccess(key);
          return new Blob([record.buffer], { type: record.mimeType || 'application/pdf' });
        }
        return null;
      };
      let idbBlob: Blob | null = null;
      try {
        idbBlob = await readFromIdb();
      } catch (_err) {
        // Fallback to memory when IDB read fails
      }
      if (idbBlob) return idbBlob;
    }

    // 3. Try In-Memory Fallback
    const mem = this.memoryFallback.get(key);
    if (mem) {
      mem.meta.lastAccessedAt = Date.now();
      return new Blob([mem.buffer], { type: mem.meta.mimeType });
    }

    return null;
  }

  async has(key: string): Promise<boolean> {
    return this.hasDocumentBinary(key);
  }

  async hasDocumentBinary(key: string): Promise<boolean> {
    if (this.memoryFallback.has(key)) return true;
    if (this.isOpfsSupported && this.opfsRootDir) {
      const safeName = this.toSafeOpfsFileName(key);
      const opfsDir = this.opfsRootDir;
      let foundHandle: FileSystemFileHandle | null = null;
      try {
        foundHandle = await opfsDir.getFileHandle(safeName);
      } catch (_err) {
        // Entry not present in OPFS
      }
      if (foundHandle) return true;
    }
    const db = await this.openIndexedDb();
    if (db) {
      try {
        return (await db.count(STORAGE_STORE_NAME, key)) > 0;
      } catch {
        return false;
      }
    }
    return false;
  }

  async deleteDocumentBinary(key: string): Promise<boolean> {
    await this.ensureInitialized();
    const memoryDeleted = this.memoryFallback.delete(key);
    let deleted = memoryDeleted;

    if (this.isOpfsSupported && this.opfsRootDir) {
      const safeName = this.toSafeOpfsFileName(key);
      const opfsDir = this.opfsRootDir;
      const removedFromOpfs = await withWebLock(`${DOC_STORAGE_LOCK_PREFIX}write:${safeName}`, async () => {
        await opfsDir.removeEntry(safeName);
        return true;
      }).catch(() => false);
      if (removedFromOpfs) deleted = true;
    }

    const db = await this.openIndexedDb();
    if (db) {
      const removedFromIdb = await db
        .delete(STORAGE_STORE_NAME, key)
        .then(() => true)
        .catch(() => false);
      if (removedFromIdb) deleted = true;
    }

    return deleted;
  }

  /**
   * Purges all cached binaries belonging to a specific user namespace prefix
   * (e.g. `usr_12345`) on logout or account switch, leaving other users' cache intact.
   */
  async clearUserScope(userNamespace: string): Promise<number> {
    if (!userNamespace || typeof userNamespace !== 'string') return 0;
    const prefix = userNamespace.endsWith(':') ? userNamespace : `${userNamespace}:`;
    let purgedCount = 0;

    for (const key of Array.from(this.memoryFallback.keys())) {
      if (key.startsWith(prefix)) {
        this.memoryFallback.delete(key);
        purgedCount += 1;
      }
    }

    const metas = await this.getAllMetas();
    for (const item of metas) {
      if (item.key.startsWith(prefix)) {
        const wasDeleted = await this.deleteDocumentBinary(item.key);
        if (wasDeleted) purgedCount += 1;
      }
    }

    return purgedCount;
  }

  /**
   * Completely clears all cached document binaries across OPFS, IndexedDB, and Memory.
   * Used for explicit "Clear Local Document Cache" user actions or shared-device security reset.
   */
  async clearAll(): Promise<void> {
    this.memoryFallback.clear();

    const metas = await this.getAllMetas();
    for (const item of metas) {
      await this.deleteDocumentBinary(item.key);
    }

    const db = await this.openIndexedDb();
    if (db) {
      try {
        await db.clear(STORAGE_STORE_NAME);
      } catch (_err) {
        // Ignore IDB clear failure during reset
      }
    }
  }

  /**
   * Emergency self-healing eviction when disk throws `QuotaExceededError`.
   * Evicts the oldest `fraction` (default 50%) of stored documents by LRU `lastAccessedAt`.
   */
  async evictOldestFraction(fraction = 0.5): Promise<number> {
    const clampedFraction = Math.min(1, Math.max(0.1, fraction));
    let evicted = 0;

    const metas = await this.getAllMetas();
    if (metas.length > 0) {
      metas.sort((a, b) => a.lastAccessedAt - b.lastAccessedAt);
      const targetEvictCount = Math.max(1, Math.ceil(metas.length * clampedFraction));
      for (let i = 0; i < targetEvictCount && i < metas.length; i++) {
        await this.deleteDocumentBinary(metas[i].key);
        evicted += 1;
      }
      return evicted;
    }

    if (this.memoryFallback.size > 0) {
      const entries = Array.from(this.memoryFallback.entries());
      entries.sort((a, b) => a[1].meta.lastAccessedAt - b[1].meta.lastAccessedAt);
      const targetEvictCount = Math.max(1, Math.ceil(entries.length * clampedFraction));
      for (let i = 0; i < targetEvictCount && i < entries.length; i++) {
        this.memoryFallback.delete(entries[i][0]);
        evicted += 1;
      }
    }

    return evicted;
  }

  async getStorageStats(): Promise<StorageStats> {
    let count = this.memoryFallback.size;
    let totalBytes = Array.from(this.memoryFallback.values()).reduce((s, m) => s + m.meta.sizeBytes, 0);

    const db = await this.openIndexedDb();
    if (db) {
      const metas = await this.getAllMetas().catch(() => null);
      if (metas) {
        count = metas.length;
        totalBytes = metas.reduce((s, m) => s + (m.sizeBytes || 0), 0);
      }
    }

    let quotaBytes: number | undefined;
    let usageBytes: number | undefined;
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      const est = await navigator.storage.estimate().catch(() => null);
      if (est) {
        quotaBytes = est.quota;
        usageBytes = est.usage;
        if (typeof quotaBytes === 'number' && quotaBytes > 0) {
          const policy = calculateAdaptiveReaderQuota(quotaBytes, usageBytes);
          this.maxDiskBytes = policy.maxDiskBytes;
          this.maxCachedDocs = policy.maxCachedDocs;
        }
      }
    }

    return {
      count,
      totalBytes,
      maxBytes: this.maxDiskBytes,
      maxCachedDocs: this.maxCachedDocs,
      quotaBytes,
      usageBytes,
    };
  }

  private async saveMetaToIndexedDb(meta: StoredDocumentMeta): Promise<void> {
    const db = await this.openIndexedDb();
    if (!db) return;
    await db.put(STORAGE_STORE_NAME, meta);
  }

  private async getMetaFromIndexedDb(key: string): Promise<StoredDocumentMeta | null> {
    const db = await this.openIndexedDb();
    if (!db) return null;
    try {
      return (await db.get(STORAGE_STORE_NAME, key)) ?? null;
    } catch {
      return null;
    }
  }

  private async getAllMetas(): Promise<StoredDocumentMeta[]> {
    const db = await this.openIndexedDb();
    if (!db) return [];
    try {
      // Iterate via cursor so only one binary record is materialized at a time instead of all PDFs in RAM.
      const metas: StoredDocumentMeta[] = [];
      const tx = db.transaction(STORAGE_STORE_NAME, 'readonly');
      let cursor = await tx.store.openCursor();
      while (cursor) {
        const val = cursor.value;
        if (val && typeof val.key === 'string') {
          metas.push({
            key: val.key,
            sizeBytes: val.sizeBytes ?? 0,
            lastAccessedAt: val.lastAccessedAt ?? 0,
            createdAt: val.createdAt ?? 0,
            mimeType: val.mimeType || 'application/pdf',
          });
        }
        cursor = await cursor.continue();
      }
      await tx.done;
      return metas;
    } catch {
      return [];
    }
  }

  private async touchAccess(key: string): Promise<void> {
    const now = Date.now();
    const mem = this.memoryFallback.get(key);
    if (mem) mem.meta.lastAccessedAt = now;

    const db = await this.openIndexedDb();
    if (!db) return;
    const updateTimestampInIdb = async (): Promise<void> => {
      const tx = db.transaction(STORAGE_STORE_NAME, 'readwrite');
      const existing = await tx.store.get(key);
      if (existing) {
        existing.lastAccessedAt = now;
        await tx.store.put(existing);
      }
      await tx.done;
    };
    try {
      await updateTimestampInIdb();
    } catch (_err) {
      // Ignore best-effort LRU timestamp touch failure
    }
  }

  private async enforceQuota(): Promise<void> {
    await withWebLock(
      `${DOC_STORAGE_LOCK_PREFIX}quota`,
      async () => {
        const metas = await this.getAllMetas();
        if (metas.length <= this.maxCachedDocs) {
          const total = metas.reduce((s, m) => s + (m.sizeBytes || 0), 0);
          if (total <= this.maxDiskBytes) return;
        }

        // Sort by LRU (oldest lastAccessedAt first)
        metas.sort((a, b) => a.lastAccessedAt - b.lastAccessedAt);

        let currentTotal = metas.reduce((s, m) => s + (m.sizeBytes || 0), 0);
        let currentCount = metas.length;

        for (const item of metas) {
          if (currentCount <= this.maxCachedDocs && currentTotal <= this.maxDiskBytes) {
            break;
          }
          await this.deleteDocumentBinary(item.key);
          currentTotal -= item.sizeBytes || 0;
          currentCount -= 1;
        }
      },
      { ifAvailable: true },
    );
  }

  private static readonly MAX_MEMORY_FALLBACK_BYTES = 64 * 1024 * 1024;

  private async enforceMemoryQuota(): Promise<void> {
    let totalBytes = 0;
    for (const entry of this.memoryFallback.values()) {
      totalBytes += entry.meta.sizeBytes || entry.buffer.byteLength || 0;
    }
    if (
      this.memoryFallback.size <= this.maxCachedDocs &&
      totalBytes <= DocumentStorageService.MAX_MEMORY_FALLBACK_BYTES
    ) {
      return;
    }
    const entries = Array.from(this.memoryFallback.entries());
    entries.sort((a, b) => a[1].meta.lastAccessedAt - b[1].meta.lastAccessedAt);
    while (
      (this.memoryFallback.size > this.maxCachedDocs ||
        totalBytes > DocumentStorageService.MAX_MEMORY_FALLBACK_BYTES) &&
      entries.length > 0
    ) {
      const oldest = entries.shift();
      if (oldest) {
        totalBytes -= oldest[1].meta.sizeBytes || oldest[1].buffer.byteLength || 0;
        this.memoryFallback.delete(oldest[0]);
      }
    }
  }
}

export const documentStorage = new DocumentStorageService();
