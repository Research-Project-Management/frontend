import * as api from '@/shared/lib/api';
import { API_BASE_URL } from '@/config/env';
import { getAuthToken } from '@/shared/lib/token-storage';
import { isProjectSpace } from '@/features/library/domain/identifiers';
import { getStringField, isRecord } from '@/features/library/domain/type-guards';
import { getBinaryCachePort } from '@/features/library/sdk/ports';
import {
  isTrustedOrigin,
  getLibraryServiceHost,
  buildLibraryUrl,
} from '@/features/library/sdk/clients/http.client';

interface InFlightPdfBlobEntry {
  promise: Promise<Blob>;
  controller: AbortController;
  subscribers: number;
}

const inFlightPdfBlobRequests = new Map<string, InFlightPdfBlobEntry>();
const MAX_CACHED_PDF_BLOBS = 15;
const MAX_CACHED_PDF_BLOB_BYTES = 60 * 1024 * 1024;
const PDF_BLOB_CACHE_TTL_MS = 15 * 60 * 1000;

interface CachedPdfBlobEntry {
  blob: Blob;
  cachedAt: number;
}

const pdfBlobLruCache = new Map<string, CachedPdfBlobEntry>();

export function buildPdfBlobCacheKey(url: string, spaceId?: string): string {
  const token = typeof api.getAuthToken === 'function' ? api.getAuthToken() : getAuthToken();
  const userNamespace = getBinaryCachePort().extractUserNamespace(token);
  const normalizedScope = isProjectSpace(spaceId) && spaceId ? spaceId.trim() : 'user';
  return `${userNamespace}:${normalizedScope}:${url.trim()}`;
}

export async function invalidatePdfBlobCache(url?: string, options?: { spaceId?: string }): Promise<void> {
  const binaryCache = getBinaryCachePort();
  if (!url) {
    pdfBlobLruCache.clear();
    await binaryCache.clearAll();
    return;
  }
  const cacheKey = buildPdfBlobCacheKey(url.trim(), options?.spaceId);
  pdfBlobLruCache.delete(cacheKey);
  await binaryCache.deleteDocumentBinary(cacheKey);
}

function getCachedPdfBlob(cacheKey: string): Blob | null {
  const entry = pdfBlobLruCache.get(cacheKey);
  if (!entry) return null;
  if (Date.now() - entry.cachedAt > PDF_BLOB_CACHE_TTL_MS) {
    pdfBlobLruCache.delete(cacheKey);
    return null;
  }
  pdfBlobLruCache.delete(cacheKey);
  pdfBlobLruCache.set(cacheKey, entry);
  return entry.blob;
}

function setCachedPdfBlob(cacheKey: string, blob: Blob): void {
  if (blob.size <= 0 || blob.size > MAX_CACHED_PDF_BLOB_BYTES) return;
  if (pdfBlobLruCache.has(cacheKey)) {
    pdfBlobLruCache.delete(cacheKey);
  } else if (pdfBlobLruCache.size >= MAX_CACHED_PDF_BLOBS) {
    const oldestKey = pdfBlobLruCache.keys().next().value;
    if (oldestKey !== undefined) pdfBlobLruCache.delete(oldestKey);
  }
  pdfBlobLruCache.set(cacheKey, { blob, cachedAt: Date.now() });
}

function awaitWithSignal<T>(
  promise: Promise<T>,
  signal?: AbortSignal,
  onCallerAbort?: () => void,
): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) {
    onCallerAbort?.();
    return Promise.reject(new DOMException('The operation was aborted.', 'AbortError'));
  }
  return new Promise<T>((resolve, reject) => {
    let aborted = false;
    const onAbort = () => {
      if (aborted) return;
      aborted = true;
      onCallerAbort?.();
      reject(new DOMException('The operation was aborted.', 'AbortError'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (val) => {
        signal.removeEventListener('abort', onAbort);
        if (!aborted) resolve(val);
      },
      (err) => {
        signal.removeEventListener('abort', onAbort);
        if (!aborted) reject(err);
      },
    );
  });
}

async function safeDeleteDiskCache(cacheKey: string): Promise<void> {
  try {
    await getBinaryCachePort().deleteDocumentBinary(cacheKey);
  } catch (_err) {
    // Ignore disk cache deletion failure during forceRefresh
  }
}

async function safeReadDiskCache(cacheKey: string): Promise<Blob | null> {
  try {
    return await getBinaryCachePort().getDocumentBinary(cacheKey);
  } catch (_err) {
    // Disk cache miss or storage error; fall back to network fetch
    return null;
  }
}

async function extractResponseErrorDetail(response: Response, includeJsonRaw = false): Promise<string> {
  const text = typeof response.text === 'function' ? await response.text().catch(() => '') : '';
  const trimmed = text.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('{')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      const msg = isRecord(parsed)
        ? getStringField(parsed, 'message') ||
          getStringField(parsed, 'error') ||
          (includeJsonRaw ? trimmed : '')
        : includeJsonRaw
          ? trimmed
          : '';
      return msg;
    } catch (_err) {
      // Ignore malformed JSON error payload
      return includeJsonRaw ? trimmed.slice(0, 140) : '';
    }
  }
  if (!includeJsonRaw && (trimmed.includes('<!DOCTYPE') || trimmed.includes('<html'))) {
    return '';
  }
  return trimmed.slice(0, 140);
}

export const fetchPdfBlob = async (
  url: string,
  signal?: AbortSignal,
  options?: { allowHtml?: boolean; spaceId?: string; forceRefresh?: boolean },
): Promise<Blob> => {
  if (!url || typeof url !== 'string') throw new Error('Invalid document URL provided.');
  if (signal?.aborted) throw new DOMException('The operation was aborted.', 'AbortError');

  const targetUrl = url.trim();
  const cacheKey = buildPdfBlobCacheKey(targetUrl, options?.spaceId);

  if (options?.forceRefresh) {
    pdfBlobLruCache.delete(cacheKey);
  } else {
    const cachedBlob = getCachedPdfBlob(cacheKey);
    if (cachedBlob) return cachedBlob;
  }

  const existingInFlight = !options?.forceRefresh
    ? inFlightPdfBlobRequests.get(cacheKey)
    : undefined;
  if (existingInFlight) {
    existingInFlight.subscribers += 1;
    return awaitWithSignal(existingInFlight.promise, signal, () => {
      existingInFlight.subscribers = Math.max(0, existingInFlight.subscribers - 1);
      if (existingInFlight.subscribers === 0) existingInFlight.controller.abort();
    });
  }

  const upstreamController = new AbortController();
  const executeFetch = async (): Promise<Blob> => {
    if (options?.forceRefresh) {
      await safeDeleteDiskCache(cacheKey);
    } else {
      const diskBlob = await safeReadDiskCache(cacheKey);
      if (diskBlob) {
        setCachedPdfBlob(cacheKey, diskBlob);
        return diskBlob;
      }
    }
    let normalizedTarget = targetUrl.trim();
    if (normalizedTarget.includes('arxiv.org/pdf/') && normalizedTarget.endsWith('.pdf')) {
      normalizedTarget = normalizedTarget.replace(/\.pdf$/i, '');
    } else if (normalizedTarget.includes('arxiv.org/abs/')) {
      normalizedTarget = normalizedTarget.replace('arxiv.org/abs/', 'arxiv.org/pdf/');
    }

    const isLocalStatic = normalizedTarget.startsWith('/papers/') || normalizedTarget.startsWith('/public/');
    const libraryHost = getLibraryServiceHost('reader') || getLibraryServiceHost('extraction');
    const rawApiBase =
      libraryHost ||
      (typeof API_BASE_URL === 'string' && API_BASE_URL !== 'undefined' && API_BASE_URL !== 'null'
        ? API_BASE_URL.trim()
        : '');

    const baseUrl =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : rawApiBase;

    let resolvedUrl = normalizedTarget;
    if (normalizedTarget.startsWith('http://') || normalizedTarget.startsWith('https://') || isLocalStatic) {
      resolvedUrl = normalizedTarget;
    } else if (rawApiBase) {
      const cleanBase = rawApiBase.replace(/\/+$/, '');
      const cleanPath = normalizedTarget.replace(/^\/+/, '');
      resolvedUrl = `${cleanBase}/${cleanPath}`;
    }

    const computeTrustedTargetOrigin = (): boolean => {
      if (!baseUrl) return normalizedTarget.startsWith('/api/');
      const resolvedOrigin = new URL(resolvedUrl, baseUrl).origin;
      const apiOrigin = rawApiBase ? new URL(rawApiBase, baseUrl).origin : new URL(baseUrl).origin;
      return (
        isTrustedOrigin(resolvedOrigin, baseUrl) ||
        resolvedOrigin === apiOrigin ||
        normalizedTarget.startsWith('/api/')
      );
    };

    let trustedTargetOrigin = normalizedTarget.startsWith('/api/');
    try {
      trustedTargetOrigin = computeTrustedTargetOrigin();
    } catch (_err) {
      // Fallback to relative /api/ prefix trust when URL parsing fails
    }

    const headers: Record<string, string> = {};
    const token = typeof api.getAuthToken === 'function' ? api.getAuthToken() : getAuthToken();
    if (token && trustedTargetOrigin && !isLocalStatic) headers.Authorization = `Bearer ${token}`;

    const effectiveSpaceId = isProjectSpace(options?.spaceId)
      ? options?.spaceId
      : (() => {
          const match = normalizedTarget.match(/\/(?:spaces|projects)\/([^/?#]+)\//);
          return match?.[1] && isProjectSpace(match[1]) ? match[1] : undefined;
        })();
    if (effectiveSpaceId && trustedTargetOrigin && !isLocalStatic) {
      headers['X-Space-Id'] = effectiveSpaceId;
    }

    let timedOut = false;
    const fetchTimeoutId = setTimeout(() => {
      timedOut = true;
      upstreamController.abort();
    }, 60_000);
    let response: Response;
    try {
      response = await fetch(resolvedUrl, {
        credentials: trustedTargetOrigin && !isLocalStatic && !token ? 'include' : 'omit',
        headers,
        signal: upstreamController.signal,
      });
    } catch (networkErr: unknown) {
      if (
        (networkErr instanceof DOMException && networkErr.name === 'AbortError' && !timedOut) ||
        (upstreamController.signal.aborted && !timedOut)
      ) {
        clearTimeout(fetchTimeoutId);
        throw networkErr;
      }

      if ((resolvedUrl.startsWith('http://') || resolvedUrl.startsWith('https://')) && !trustedTargetOrigin) {
        const proxyController = new AbortController();
        const onUpstreamAbort = () => proxyController.abort();
        upstreamController.signal.addEventListener('abort', onUpstreamAbort, { once: true });
        const proxyTimeoutId = setTimeout(() => proxyController.abort(), 60_000);
        try {
          const proxyBase = buildLibraryUrl(effectiveSpaceId, '/pdf-proxy');
          const sep = proxyBase.includes('?') ? '&' : '?';
          const proxyUrl = `${proxyBase}${sep}url=${encodeURIComponent(resolvedUrl)}`;
          const proxyHeaders: Record<string, string> = {};
          if (token) proxyHeaders.Authorization = `Bearer ${token}`;
          if (effectiveSpaceId) proxyHeaders['X-Space-Id'] = effectiveSpaceId;
          response = await fetch(proxyUrl, {
            credentials: 'same-origin',
            headers: proxyHeaders,
            signal: proxyController.signal,
          });
        } catch (proxyErr: unknown) {
          clearTimeout(fetchTimeoutId);
          clearTimeout(proxyTimeoutId);
          upstreamController.signal.removeEventListener('abort', onUpstreamAbort);
          if (upstreamController.signal.aborted && !timedOut) {
            throw proxyErr;
          }
          const msg = networkErr instanceof Error ? networkErr.message : String(networkErr);
          throw new Error(
            `Unable to load PDF from external source due to browser security (CORS) or network error: ${msg}. You can open the original document directly in a new tab.`,
            { cause: proxyErr },
          );
        }
        clearTimeout(proxyTimeoutId);
        upstreamController.signal.removeEventListener('abort', onUpstreamAbort);
      } else {
        clearTimeout(fetchTimeoutId);
        const msg = networkErr instanceof Error ? networkErr.message : String(networkErr);
        throw new Error(`Network error while downloading PDF: ${msg}`, { cause: networkErr });
      }
    }
    clearTimeout(fetchTimeoutId);

    if (!response.ok) {
      const errorDetail = await extractResponseErrorDetail(response, false);
      if (errorDetail) throw new Error(errorDetail);
      if (response.status === 401) throw new Error('Unauthorized: Session expired or invalid authentication.');
      if (response.status === 403) throw new Error('Forbidden: Access to this document was blocked or not permitted.');
      if (response.status === 404) throw new Error('Not Found: The requested document could not be found.');
      throw new Error(`Failed to fetch PDF (${response.status}): ${response.statusText}`);
    }

    const contentType = response.headers.get('content-type') || '';
    const isRejectedHtml = contentType.includes('text/html') && !options?.allowHtml;
    if (contentType.includes('application/json') || isRejectedHtml) {
      const errorDetail = await extractResponseErrorDetail(response, true);
      throw new Error(
        errorDetail
          ? `Server returned an error instead of PDF: ${errorDetail}`
          : 'Server returned HTML or JSON instead of a binary PDF file.',
      );
    }

    const blob = await response.blob();
    if (blob.size === 0) throw new Error('Received an empty file from server.');
    setCachedPdfBlob(cacheKey, blob);
    void getBinaryCachePort().saveDocumentBinary(cacheKey, blob);
    return blob;
  };

  const promise = executeFetch().finally(() => {
    inFlightPdfBlobRequests.delete(cacheKey);
  });
  // Prevent unhandled rejection when all subscribers abort and detach before settlement
  promise.catch(() => undefined);
  const entry: InFlightPdfBlobEntry = {
    promise,
    controller: upstreamController,
    subscribers: 1,
  };
  inFlightPdfBlobRequests.set(cacheKey, entry);
  return awaitWithSignal(promise, signal, () => {
    entry.subscribers = Math.max(0, entry.subscribers - 1);
    if (entry.subscribers === 0) entry.controller.abort();
  });
};

export const prefetchPdfBlob = async (url: string, options?: { spaceId?: string }): Promise<void> => {
  if (!url || typeof url !== 'string') return;
  try {
    await fetchPdfBlob(url, undefined, options);
  } catch (_err) {
    // Silent prefetch failure is non-fatal
  }
};
