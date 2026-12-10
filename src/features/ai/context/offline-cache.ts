import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { getAuthToken } from '@/shared/lib/api';
import { logger } from '@/shared/lib/logger';
import {
  memoryGovernor,
  type MemoryReclaimContext,
} from '@/shared/lib/memory-governor';
import { isQuotaExceededError } from '@/shared/utils/storage-error.util';
import { extractStableUserNamespace } from '@/features/library/subsystems/reader/core/reader-storage-quota';

export const AI_OFFLINE_DB_NAME = 'flux:ai:doc_context:v1';
export const AI_OFFLINE_STORE = 'doc_contexts';

export const AI_OFFLINE_ORIGIN_SHARE = 0.05; // 5% of available origin quota
export const AI_OFFLINE_MIN_DISK_BYTES = 16 * 1024 * 1024; // 16 MiB
export const AI_OFFLINE_MAX_DISK_BYTES = 80 * 1024 * 1024; // 80 MiB
export const MEAN_TEXT_DOC_BYTES = 100 * 1024; // 100 KiB extracted text + pages
export const AI_L1_RAM_MIN_BYTES = 8 * 1024 * 1024; // 8 MiB
export const AI_L1_RAM_MAX_BYTES = 32 * 1024 * 1024; // 32 MiB

export interface AiOfflineQuotaPolicy {
  maxDiskBytes: number;
  maxCachedDocs: number;
  l1MaxBytes: number;
  originQuotaBytes?: number;
}

export interface OfflineCachedPage {
  page: number;
  section?: string;
  text: string;
}

export interface CachedAiDocContext {
  key: string;
  namespace: string;
  spaceId: string;
  sourceId: string;
  itemId?: string;
  fileId?: string;
  title: string;
  pages: OfflineCachedPage[];
  totalChars: number;
  byteSize: number;
  updatedAt: number;
  lastAccessedAt: number;
}

interface AiDocContextSchema extends DBSchema {
  [AI_OFFLINE_STORE]: {
    key: string;
    value: CachedAiDocContext;
    indexes: {
      'by-lastAccessedAt': number;
      'by-namespace': string;
    };
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function calculateAdaptiveAiOfflineQuota(
  originQuotaBytes?: number,
  originUsageBytes?: number,
  overrideDeviceMemoryGb?: number,
): AiOfflineQuotaPolicy {
  let maxDiskBytes = AI_OFFLINE_MAX_DISK_BYTES;

  if (
    typeof originQuotaBytes === 'number' &&
    Number.isFinite(originQuotaBytes) &&
    originQuotaBytes > 0
  ) {
    const usedBytes =
      typeof originUsageBytes === 'number' &&
      Number.isFinite(originUsageBytes) &&
      originUsageBytes > 0
        ? originUsageBytes
        : 0;
    const proportionalShare = Math.floor(
      Math.max(0, originQuotaBytes - usedBytes) * AI_OFFLINE_ORIGIN_SHARE,
    );
    maxDiskBytes = clamp(
      proportionalShare,
      AI_OFFLINE_MIN_DISK_BYTES,
      AI_OFFLINE_MAX_DISK_BYTES,
    );
  }

  const maxCachedDocs = clamp(
    Math.floor(maxDiskBytes / MEAN_TEXT_DOC_BYTES),
    64,
    800,
  );
  const ramGb = memoryGovernor.getBudget(overrideDeviceMemoryGb).deviceMemoryGb;
  const l1MaxBytes = clamp(
    Math.floor(ramGb * 3 * 1024 * 1024),
    AI_L1_RAM_MIN_BYTES,
    AI_L1_RAM_MAX_BYTES,
  );

  return {
    maxDiskBytes,
    maxCachedDocs,
    l1MaxBytes,
    originQuotaBytes,
  };
}

function buildCompositeKey(
  namespace: string,
  spaceId: string,
  sourceId: string,
): string {
  return `${namespace}:${spaceId.trim()}:${sourceId.trim()}`;
}

function estimatePagesBytes(pages: readonly OfflineCachedPage[], title: string): {
  totalChars: number;
  byteSize: number;
} {
  let chars = title.length;
  for (const p of pages) {
    chars += (p.section?.length ?? 0) + p.text.length + 16;
  }
  return { totalChars: chars, byteSize: Math.max(256, chars * 2) };
}

export class AiOfflineDocCache {
  private readonly l1 = new Map<string, CachedAiDocContext>();
  private l1TotalBytes = 0;
  private l1MaxBytes: number;
  private maxDiskBytes = AI_OFFLINE_MAX_DISK_BYTES;
  private maxCachedDocs = 800;
  private dbPromise: Promise<IDBPDatabase<AiDocContextSchema>> | null = null;
  private quotaInitialized = false;
  private unregisterGovernor: (() => void) | null = null;

  constructor(options?: { l1MaxBytes?: number; registerWithGovernor?: boolean }) {
    const policy = calculateAdaptiveAiOfflineQuota();
    this.l1MaxBytes = options?.l1MaxBytes ?? policy.l1MaxBytes;
    this.maxDiskBytes = policy.maxDiskBytes;
    this.maxCachedDocs = policy.maxCachedDocs;

    if (options?.registerWithGovernor !== false) {
      this.unregisterGovernor = memoryGovernor.register({
        id: 'ai-offline-doc-cache',
        domain: 'global',
        priority: 45,
        reclaim: (ctx) => this.handleReclaim(ctx),
        getStats: () => ({
          id: 'ai-offline-doc-cache',
          domain: 'global',
          entryCount: this.l1.size,
          estimatedBytes: this.l1TotalBytes,
          details: {
            l1MaxBytes: this.l1MaxBytes,
            maxDiskBytes: this.maxDiskBytes,
            maxCachedDocs: this.maxCachedDocs,
          },
        }),
      });
    }
  }

  public dispose(): void {
    this.unregisterGovernor?.();
    this.unregisterGovernor = null;
    this.l1.clear();
    this.l1TotalBytes = 0;
  }

  private resolveNamespace(): string {
    return extractStableUserNamespace(getAuthToken());
  }

  private async ensureQuota(): Promise<void> {
    if (this.quotaInitialized) return;
    this.quotaInitialized = true;
    if (typeof navigator === 'undefined' || !navigator.storage?.estimate) return;
    try {
      const est = await navigator.storage.estimate();
      const policy = calculateAdaptiveAiOfflineQuota(est.quota, est.usage);
      this.maxDiskBytes = policy.maxDiskBytes;
      this.maxCachedDocs = policy.maxCachedDocs;
      this.l1MaxBytes = policy.l1MaxBytes;
    } catch (err) {
      logger.debug('[AiOfflineDocCache] storage.estimate unavailable', {
        reason: err instanceof Error ? err.message : String(err),
      });
    }
  }

  private async getDb(): Promise<IDBPDatabase<AiDocContextSchema> | null> {
    if (typeof indexedDB === 'undefined') return null;
    if (!this.dbPromise) {
      this.dbPromise = openDB<AiDocContextSchema>(AI_OFFLINE_DB_NAME, 1, {
        upgrade(db) {
          if (!db.objectStoreNames.contains(AI_OFFLINE_STORE)) {
            const store = db.createObjectStore(AI_OFFLINE_STORE, {
              keyPath: 'key',
            });
            store.createIndex('by-lastAccessedAt', 'lastAccessedAt');
            store.createIndex('by-namespace', 'namespace');
          }
        },
      }).catch(() => {
        this.dbPromise = null;
        throw new Error('AI OfflineDB unavailable');
      });
    }
    try {
      return await this.dbPromise;
    } catch {
      return null;
    }
  }

  private l1Get(key: string): CachedAiDocContext | undefined {
    const entry = this.l1.get(key);
    if (!entry) return undefined;
    this.l1.delete(key);
    entry.lastAccessedAt = Date.now();
    this.l1.set(key, entry);
    return entry;
  }

  private l1Put(entry: CachedAiDocContext): void {
    const existing = this.l1.get(entry.key);
    if (existing) {
      this.l1.delete(entry.key);
      this.l1TotalBytes = Math.max(0, this.l1TotalBytes - existing.byteSize);
    }
    if (entry.byteSize > this.l1MaxBytes) return;

    while (this.l1.size > 0 && this.l1TotalBytes + entry.byteSize > this.l1MaxBytes) {
      const oldestKey = this.l1.keys().next().value;
      if (oldestKey === undefined) break;
      const evicted = this.l1.get(oldestKey);
      this.l1.delete(oldestKey);
      if (evicted) {
        this.l1TotalBytes = Math.max(0, this.l1TotalBytes - evicted.byteSize);
      }
    }

    this.l1.set(entry.key, entry);
    this.l1TotalBytes += entry.byteSize;
  }

  private trimL1ToRatio(targetRatio: number): number {
    const targetBytes = Math.floor(this.l1MaxBytes * targetRatio);
    let evicted = 0;
    while (this.l1.size > 0 && this.l1TotalBytes > targetBytes) {
      const oldestKey = this.l1.keys().next().value;
      if (oldestKey === undefined) break;
      const entry = this.l1.get(oldestKey);
      this.l1.delete(oldestKey);
      if (entry) {
        this.l1TotalBytes = Math.max(0, this.l1TotalBytes - entry.byteSize);
        evicted += 1;
      }
    }
    return evicted;
  }

  private handleReclaim(ctx: MemoryReclaimContext): number {
    if (ctx.level === 'logout') {
      const count = this.l1.size;
      const ns = this.resolveNamespace();
      this.l1.clear();
      this.l1TotalBytes = 0;
      void this.clearNamespaceFromDisk(ns);
      return count;
    }
    if (ctx.level === 'pressure') {
      const count = this.l1.size;
      this.l1.clear();
      this.l1TotalBytes = 0;
      return count;
    }
    if (ctx.level === 'tab-hidden') {
      return this.trimL1ToRatio(0.5);
    }
    // route-handover when leaving reader: trim warm standby docs
    if (ctx.activeDomain !== 'reader') {
      return this.trimL1ToRatio(0.6);
    }
    return 0;
  }

  public async clearNamespaceFromDisk(namespace?: string): Promise<void> {
    const ns = namespace ?? this.resolveNamespace();
    const db = await this.getDb();
    if (!db) return;
    try {
      const tx = db.transaction(AI_OFFLINE_STORE, 'readwrite');
      const idx = tx.store.index('by-namespace');
      let cursor = await idx.openCursor(IDBKeyRange.only(ns));
      while (cursor) {
        await cursor.delete();
        cursor = await cursor.continue();
      }
      await tx.done;
    } catch (err) {
      logger.debug('[AiOfflineDocCache] namespace disk clear skipped', {
        reason: err instanceof Error ? err.message : String(err),
      });
    }
  }

  public getSynchronouslyFromL1(
    spaceId: string,
    sourceId: string,
  ): CachedAiDocContext | undefined {
    if (!spaceId.trim() || !sourceId.trim()) return undefined;
    const key = buildCompositeKey(this.resolveNamespace(), spaceId, sourceId);
    return this.l1Get(key);
  }

  public async get(
    spaceId: string,
    sourceId: string,
  ): Promise<CachedAiDocContext | undefined> {
    if (!spaceId.trim() || !sourceId.trim()) return undefined;
    const key = buildCompositeKey(this.resolveNamespace(), spaceId, sourceId);
    const l1Hit = this.l1Get(key);
    if (l1Hit) return l1Hit;

    const db = await this.getDb();
    if (!db) return undefined;
    try {
      const stored = await db.get(AI_OFFLINE_STORE, key);
      if (!stored) return undefined;
      stored.lastAccessedAt = Date.now();
      this.l1Put(stored);
      void db.put(AI_OFFLINE_STORE, stored).catch(() => undefined);
      return stored;
    } catch {
      return undefined;
    }
  }

  public async put(input: {
    spaceId: string;
    sourceId: string;
    itemId?: string;
    fileId?: string;
    title: string;
    pages: OfflineCachedPage[];
  }): Promise<CachedAiDocContext | null> {
    const spaceId = input.spaceId.trim();
    const sourceId = input.sourceId.trim();
    if (!spaceId || !sourceId || input.pages.length === 0) return null;

    await this.ensureQuota();
    const namespace = this.resolveNamespace();
    const now = Date.now();
    const { totalChars, byteSize } = estimatePagesBytes(input.pages, input.title);
    const record: CachedAiDocContext = {
      key: buildCompositeKey(namespace, spaceId, sourceId),
      namespace,
      spaceId,
      sourceId,
      ...(input.itemId ? { itemId: input.itemId } : {}),
      ...(input.fileId ? { fileId: input.fileId } : {}),
      title: input.title,
      pages: input.pages,
      totalChars,
      byteSize,
      updatedAt: now,
      lastAccessedAt: now,
    };

    this.l1Put(record);
    await this.writeDiskWithEviction(record);
    return record;
  }

  private async writeDiskWithEviction(record: CachedAiDocContext): Promise<void> {
    const db = await this.getDb();
    if (!db) return;

    await this.enforceDiskBudget(db, record.byteSize);
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        await db.put(AI_OFFLINE_STORE, record);
        return;
      } catch (err) {
        if (!isQuotaExceededError(err) || attempt > 0) return;
        await this.evictOldestFromDisk(db, Math.max(record.byteSize * 2, 1024 * 1024));
      }
    }
  }

  private async enforceDiskBudget(
    db: IDBPDatabase<AiDocContextSchema>,
    incomingBytes: number,
  ): Promise<void> {
    try {
      const tx = db.transaction(AI_OFFLINE_STORE, 'readwrite');
      const idx = tx.store.index('by-lastAccessedAt');
      const entries: Array<{ key: string; byteSize: number }> = [];
      let totalBytes = incomingBytes;
      let cursor = await idx.openCursor();
      while (cursor) {
        entries.push({ key: cursor.value.key, byteSize: cursor.value.byteSize });
        totalBytes += cursor.value.byteSize;
        cursor = await cursor.continue();
      }
      let docCount = entries.length;
      for (const item of entries) {
        if (totalBytes <= this.maxDiskBytes && docCount < this.maxCachedDocs) break;
        await tx.store.delete(item.key);
        totalBytes = Math.max(incomingBytes, totalBytes - item.byteSize);
        docCount -= 1;
      }
      await tx.done;
    } catch (err) {
      logger.debug('[AiOfflineDocCache] disk budget check skipped', {
        reason: err instanceof Error ? err.message : String(err),
      });
    }
  }

  private async evictOldestFromDisk(
    db: IDBPDatabase<AiDocContextSchema>,
    bytesToFree: number,
  ): Promise<void> {
    try {
      const tx = db.transaction(AI_OFFLINE_STORE, 'readwrite');
      const idx = tx.store.index('by-lastAccessedAt');
      let freed = 0;
      let cursor = await idx.openCursor();
      while (cursor && freed < bytesToFree) {
        freed += cursor.value.byteSize;
        await cursor.delete();
        cursor = await cursor.continue();
      }
      await tx.done;
    } catch (err) {
      logger.debug('[AiOfflineDocCache] disk LRU eviction skipped', {
        reason: err instanceof Error ? err.message : String(err),
      });
    }
  }
}

export const aiOfflineDocCache = new AiOfflineDocCache();
