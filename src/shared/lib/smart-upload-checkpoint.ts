/**
 * Checkpoint persistence and shared contracts for Unified Smart Upload Engine.
 */

import { UPLOAD_LIMITS } from '@/config/limits';

export const DEFAULT_MULTIPART_THRESHOLD_BYTES = UPLOAD_LIMITS.MULTIPART_THRESHOLD_BYTES;
export const MAX_CLIENT_HASH_BYTES = UPLOAD_LIMITS.MAX_CLIENT_HASH_BYTES;
export const SMALL_HASH_FASTPATH_BYTES = UPLOAD_LIMITS.SMALL_HASH_FASTPATH_BYTES;
export const DEFAULT_PART_CONCURRENCY = 3;
export const DEFAULT_PART_MAX_RETRIES = 3;
export const CHECKPOINT_TTL_MS = 20 * 60 * 60 * 1000;
export const USER_ABORT_ERROR_MESSAGE = 'Upload aborted by user';

const CHECKPOINT_KEY_PREFIX = 'flux:upload-ckpt:v1:';
const MAX_CHECKPOINTS = 30;
export const DEFINITIVE_CLIENT_ERROR_STATUSES = new Set([400, 401, 403, 413, 422]);

export class UploadHttpError extends Error {
  public readonly status: number;
  public readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'UploadHttpError';
    this.status = status;
    this.code = code;
  }
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  readonly length: number;
  key(index: number): string | null;
}

export interface MultipartCheckpoint {
  sessionId: string;
  uploadId?: string;
  partSize: number;
  totalParts: number;
  totalSize: number;
  createdAt: number;
  expiresAt: number;
  completedParts: Record<string, string>;
}

export interface UploadFingerprintInput {
  baseEndpoint: string;
  filename: string;
  size: number;
  lastModified?: number;
  spaceId?: string;
  parentId?: string | null;
}

export interface SmartUploadOptions {
  baseEndpoint?: string;
  directUploadEndpoint?: string;
  filename?: string;
  mimeType?: string;
  spaceId?: string;
  parentId?: string | null;
  metaData?: Record<string, unknown> | null;
  contentHash?: string;
  headers?: Record<string, string>;
  multipartThresholdBytes?: number;
  concurrency?: number;
  maxPartRetries?: number;
  allowDirectFallback?: boolean;
  extraFormFields?: Record<string, string>;
  signal?: AbortSignal;
  onProgress?: (percent: number) => void;
  resolveUrl?: (path: string | null | undefined) => string | null;
  checkpointStore?: MultipartCheckpointStore;
}

export interface SmartUploadResult {
  fileId: string;
  blobId?: string;
  url: string;
  path: string;
  filename: string;
  size: number;
  mimeType: string;
  deduplicated?: boolean;
}

export interface PresignResponsePayload {
  uploadUrl?: string;
  storageKey?: string;
  fileUuid?: string;
  expiresIn?: number;
  deduplicated?: boolean;
  fileId?: string;
  blobId?: string;
  url?: string;
  path?: string;
}

export interface UploadCompletePayload {
  id?: string;
  fileId?: string;
  blobId?: string;
  url?: string;
  path?: string;
  filename?: string;
  size?: number;
  mimeType?: string;
  file?: { id?: string; url?: string; filename?: string; size?: number };
}

export interface InitiateMultipartPayload {
  sessionId: string;
  uploadId?: string;
  partSize: number;
  totalParts: number;
  deduplicated?: boolean;
  fileId?: string;
  blobId?: string;
  url?: string;
  path?: string;
}

export interface PartUrlPayload {
  partNumber: number;
  uploadUrl?: string;
  partUrl?: string;
}

export function buildUploadFingerprint(input: UploadFingerprintInput): string {
  return [
    input.baseEndpoint.replace(/\/+$/, ''),
    input.filename,
    String(input.size),
    String(input.lastModified ?? 0),
    input.spaceId ?? '',
    input.parentId ?? '',
  ].join('|');
}

function collectCheckpointStorageKeys(storage: StorageLike, keys: Set<string>): void {
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (k && k.startsWith(CHECKPOINT_KEY_PREFIX)) {
      keys.add(k);
    }
  }
}

export class MultipartCheckpointStore {
  private readonly memoryFallback = new Map<string, string>();
  private readonly backingStorage?: StorageLike;

  constructor(backingStorage?: StorageLike) {
    if (backingStorage) {
      this.backingStorage = backingStorage;
    } else if (typeof window !== 'undefined') {
      try {
        const probeKey = `${CHECKPOINT_KEY_PREFIX}__probe__`;
        window.localStorage.setItem(probeKey, '1');
        window.localStorage.removeItem(probeKey);
        this.backingStorage = window.localStorage;
      } catch {
        this.backingStorage = undefined;
      }
    }
  }

  private getStorageKey(fingerprint: string): string {
    return `${CHECKPOINT_KEY_PREFIX}${fingerprint}`;
  }

  private readRaw(storageKey: string): string | null {
    if (this.backingStorage) {
      let val: string | null = null;
      try {
        val = this.backingStorage.getItem(storageKey);
      } catch (_err) {
        // Fall back to memory map
      }
      if (val !== null) return val;
    }
    return this.memoryFallback.get(storageKey) ?? null;
  }

  private writeRaw(storageKey: string, value: string): void {
    this.memoryFallback.set(storageKey, value);
    if (this.backingStorage) {
      try {
        this.backingStorage.setItem(storageKey, value);
      } catch (_err) {
        // Non-fatal if storage quota is full
      }
    }
  }

  private deleteRaw(storageKey: string): void {
    this.memoryFallback.delete(storageKey);
    if (this.backingStorage) {
      try {
        this.backingStorage.removeItem(storageKey);
      } catch (_err) {
        // Non-fatal storage removal failure
      }
    }
  }

  private listAllKeys(): string[] {
    const keys = new Set<string>(this.memoryFallback.keys());
    if (this.backingStorage) {
      try {
        collectCheckpointStorageKeys(this.backingStorage, keys);
      } catch (_err) {
        // Ignore enumeration failures
      }
    }
    return Array.from(keys).filter(
      (k) => k.startsWith(CHECKPOINT_KEY_PREFIX) && k !== `${CHECKPOINT_KEY_PREFIX}__probe__`,
    );
  }

  load(fingerprint: string, now = Date.now()): MultipartCheckpoint | null {
    const storageKey = this.getStorageKey(fingerprint);
    const raw = this.readRaw(storageKey);
    if (!raw) return null;

    try {
      const parsed = JSON.parse(raw) as MultipartCheckpoint;
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        typeof parsed.sessionId !== 'string' ||
        !parsed.sessionId ||
        typeof parsed.partSize !== 'number' ||
        parsed.partSize <= 0 ||
        typeof parsed.totalParts !== 'number' ||
        parsed.totalParts < 1 ||
        typeof parsed.expiresAt !== 'number' ||
        parsed.expiresAt <= now
      ) {
        this.deleteRaw(storageKey);
        return null;
      }
      return {
        ...parsed,
        completedParts:
          parsed.completedParts && typeof parsed.completedParts === 'object'
            ? parsed.completedParts
            : {},
      };
    } catch {
      this.deleteRaw(storageKey);
      return null;
    }
  }

  save(fingerprint: string, checkpoint: MultipartCheckpoint): void {
    const now = Date.now();
    this.pruneExpired(now);

    const normalized: MultipartCheckpoint = {
      ...checkpoint,
      createdAt: checkpoint.createdAt || now,
      expiresAt: checkpoint.expiresAt || now + CHECKPOINT_TTL_MS,
      completedParts: checkpoint.completedParts || {},
    };
    this.writeRaw(this.getStorageKey(fingerprint), JSON.stringify(normalized));
    this.enforceMaxEntries(now);
  }

  recordPart(fingerprint: string, partNumber: number, eTag: string): void {
    const existing = this.load(fingerprint);
    if (!existing) return;

    existing.completedParts[String(partNumber)] = eTag;
    this.writeRaw(this.getStorageKey(fingerprint), JSON.stringify(existing));
  }

  remove(fingerprint: string): void {
    this.deleteRaw(this.getStorageKey(fingerprint));
  }

  pruneExpired(now = Date.now()): void {
    for (const storageKey of this.listAllKeys()) {
      const raw = this.readRaw(storageKey);
      if (!raw) {
        this.deleteRaw(storageKey);
        continue;
      }
      try {
        const parsed = JSON.parse(raw) as Partial<MultipartCheckpoint>;
        if (!parsed.expiresAt || parsed.expiresAt <= now) {
          this.deleteRaw(storageKey);
        }
      } catch {
        this.deleteRaw(storageKey);
      }
    }
  }

  private enforceMaxEntries(now: number): void {
    const entries: Array<{ key: string; createdAt: number }> = [];
    for (const storageKey of this.listAllKeys()) {
      const raw = this.readRaw(storageKey);
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw) as Partial<MultipartCheckpoint>;
        if (!parsed.expiresAt || parsed.expiresAt <= now) {
          this.deleteRaw(storageKey);
          continue;
        }
        entries.push({ key: storageKey, createdAt: parsed.createdAt ?? 0 });
      } catch {
        this.deleteRaw(storageKey);
      }
    }

    if (entries.length <= MAX_CHECKPOINTS) return;
    entries.sort((a, b) => a.createdAt - b.createdAt);
    const excessCount = entries.length - MAX_CHECKPOINTS;
    for (let i = 0; i < excessCount; i++) {
      this.deleteRaw(entries[i].key);
    }
  }
}

export const defaultCheckpointStore = new MultipartCheckpointStore();
