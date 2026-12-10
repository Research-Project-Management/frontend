/**
 * Empirical Benchmarks & W3C Browser Quota Survey Constants for Reader Binary Cache.
 */

import { isRecord } from '@/features/library/domain/type-guards';

export const ARXIV_MEAN_PAPER_BYTES = 3 * 1024 * 1024; // 3 MB empirical mean
export const MIN_READER_DISK_FLOOR_BYTES = 64 * 1024 * 1024; // 64 MB (~21 papers)
export const MAX_READER_DISK_CEILING_BYTES = 300 * 1024 * 1024; // 300 MB (~100 papers)
const READER_ORIGIN_QUOTA_SHARE = 0.2; // 20% of origin quota allocated to Reader PDFs

export interface AdaptiveQuotaPolicy {
  maxDiskBytes: number;
  maxCachedDocs: number;
  originQuotaBytes?: number;
}

/**
 * Computes proportional bounded disk quota + cached document count from W3C origin estimate bounds.
 */
export function computeAdaptiveDiskBudget(options: {
  originQuotaBytes?: number;
  originUsageBytes?: number;
  originShare: number;
  minDiskBytes: number;
  maxDiskBytes: number;
  meanDocBytes: number;
  minDocs: number;
  maxDocs: number;
}): { maxDiskBytes: number; maxCachedDocs: number } {
  const {
    originQuotaBytes,
    originUsageBytes,
    originShare,
    minDiskBytes,
    maxDiskBytes,
    meanDocBytes,
    minDocs,
    maxDocs,
  } = options;
  let resolvedDiskBytes = maxDiskBytes;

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
      Math.max(0, originQuotaBytes - usedBytes) * originShare,
    );
    resolvedDiskBytes = Math.max(minDiskBytes, Math.min(maxDiskBytes, proportionalShare));
  }
  const maxCachedDocs = Math.max(
    minDocs,
    Math.min(maxDocs, Math.floor(resolvedDiskBytes / meanDocBytes)),
  );
  return { maxDiskBytes: resolvedDiskBytes, maxCachedDocs };
}

/**
 * Computes the Reader's disk quota dynamically from `navigator.storage.estimate()`
 * rather than relying on a single static magic number.
 */
export function calculateAdaptiveReaderQuota(
  originQuotaBytes?: number,
  originUsageBytes?: number,
): AdaptiveQuotaPolicy {
  const { maxDiskBytes, maxCachedDocs } = computeAdaptiveDiskBudget({
    originQuotaBytes,
    originUsageBytes,
    originShare: READER_ORIGIN_QUOTA_SHARE,
    minDiskBytes: MIN_READER_DISK_FLOOR_BYTES,
    maxDiskBytes: MAX_READER_DISK_CEILING_BYTES,
    meanDocBytes: ARXIV_MEAN_PAPER_BYTES,
    minDocs: 20,
    maxDocs: 100,
  });
  return { maxDiskBytes, maxCachedDocs, originQuotaBytes };
}

/**
 * Extracts a stable user namespace from an authentication token (e.g. JWT `sub` / `userId`).
 */
export function extractStableUserNamespace(token?: string | null): string {
  if (!token || typeof token !== 'string') return 'anon';
  const trimmed = token.trim();
  if (!trimmed) return 'anon';

  const parts = trimmed.split('.');
  if (parts.length === 3 && parts[1]) {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const decodeJwtUserId = (): string | null => {
      const jsonStr =
        typeof atob === 'function'
          ? atob(padded)
          : typeof Buffer !== 'undefined'
            ? Buffer.from(padded, 'base64').toString('utf-8')
            : '';
      if (!jsonStr) return null;
      const parsedPayload: unknown = JSON.parse(jsonStr);
      if (!isRecord(parsedPayload)) return null;
      const rawUserId =
        parsedPayload.sub ??
        parsedPayload.userId ??
        parsedPayload.user_id ??
        parsedPayload.id;
      if (
        (typeof rawUserId === 'string' || typeof rawUserId === 'number') &&
        String(rawUserId).trim().length > 0
      ) {
        return `usr_${String(rawUserId).trim()}`;
      }
      return null;
    };
    let resolvedId: string | null = null;
    try {
      resolvedId = decodeJwtUserId();
    } catch (_err) {
      // Fallback for non-standard JWT payload
    }
    if (resolvedId) return resolvedId;
  }

  return `tok_${trimmed.slice(-16)}`;
}

/**
 * Checks whether an ArrayBuffer contains the ISO 32000-1 `%PDF-` magic header
 * within the first 1024 bytes.
 */
export function hasPdfMagicBytes(buffer: ArrayBuffer): boolean {
  if (!buffer || buffer.byteLength < 5) return false;
  const scanLength = Math.min(buffer.byteLength, 1024);
  const bytes = new Uint8Array(buffer, 0, scanLength);
  for (let i = 0; i <= scanLength - 5; i++) {
    if (
      bytes[i] === 0x25 &&
      bytes[i + 1] === 0x50 &&
      bytes[i + 2] === 0x44 &&
      bytes[i + 3] === 0x46 &&
      bytes[i + 4] === 0x2d
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Pre-write validation gate to prevent poisoning persistent disk storage
 * with 0-byte files, captive portal HTML pages, or JSON error responses.
 */
export function isValidDocumentBinary(
  buffer: ArrayBuffer | null | undefined,
  mimeType = 'application/pdf',
): boolean {
  if (!buffer || buffer.byteLength <= 0) return false;

  if (mimeType.toLowerCase().includes('pdf')) {
    const sampleLength = Math.min(buffer.byteLength, 256);
    const sampleBytes = new Uint8Array(buffer, 0, sampleLength);
    let prefix = '';
    for (let i = 0; i < sampleBytes.length; i++) {
      prefix += String.fromCharCode(sampleBytes[i]);
    }
    const normalizedPrefix = prefix.trimStart().toLowerCase();
    if (
      normalizedPrefix.startsWith('<!doctype') ||
      normalizedPrefix.startsWith('<html') ||
      normalizedPrefix.startsWith('<head') ||
      normalizedPrefix.startsWith('<body') ||
      normalizedPrefix.startsWith('{"error"') ||
      normalizedPrefix.startsWith('{"message"') ||
      normalizedPrefix.startsWith('{"statuscode"')
    ) {
      return false;
    }
  }

  return true;
}

/**
 * Computes a deterministic, OS-safe OPFS filename guaranteed <= 180 characters.
 */
export function toSafeOpfsFileName(key: string): string {
  const encoded = encodeURIComponent(key);
  if (encoded.length <= 180) {
    return encoded;
  }
  let h1 = 0xdeadbeef ^ key.length;
  let h2 = 0x41c6ce57 ^ key.length;
  for (let i = 0; i < key.length; i++) {
    const ch = key.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const hex1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const hex2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `doc_${encoded.slice(0, 64)}_${hex1}${hex2}_${key.length}.bin`;
}
