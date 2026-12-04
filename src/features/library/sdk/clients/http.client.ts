import * as api from '@/shared/lib/api';
import { API_BASE_URL, LIBRARY_SERVICE_ENV } from '@/config/env';
import { getAuthToken } from '@/shared/lib/token-storage';
import type { RequestOptions } from '@/shared/types/api.types';
import { isProjectScope, getItemFileUrl } from '@/features/library/domain/identifiers';
import { mapBackendItem } from '@/features/library/domain/metadata/mapper';
import { getBinaryCachePort } from '@/features/library/sdk/ports';
import type {
  Item,
  TagWithCount,
  ItemStateData,
  CreateSavedSearchInput,
  UpdateSavedSearchInput,
  SavedSearchConditionGroup,
  ReferenceData,
  CslStyleMetadata,
  UnifiedIngestionPayload,
} from '@/features/library/types/core.types';

export { isProjectScope, getItemFileUrl, mapBackendItem };
export type {
  TagWithCount,
  ItemStateData,
  CreateSavedSearchInput,
  UpdateSavedSearchInput,
  SavedSearchConditionGroup,
  ReferenceData,
  CslStyleMetadata,
};

type LibrarySubdomain =
  | 'catalog'
  | 'extraction'
  | 'ingestion'
  | 'citation'
  | 'search'
  | 'sync'
  | 'reader';

const ALL_LIBRARY_SUBDOMAINS: readonly LibrarySubdomain[] = [
  'catalog', 'extraction', 'ingestion', 'citation', 'search', 'sync', 'reader',
] as const;

const SUBDOMAIN_ENV_HOSTS: Record<LibrarySubdomain, string | undefined> = {
  get catalog() { return LIBRARY_SERVICE_ENV.catalog; },
  get extraction() { return LIBRARY_SERVICE_ENV.extraction; },
  get ingestion() { return LIBRARY_SERVICE_ENV.ingestion; },
  get citation() { return LIBRARY_SERVICE_ENV.citation; },
  get search() { return LIBRARY_SERVICE_ENV.search; },
  get sync() { return LIBRARY_SERVICE_ENV.sync; },
  get reader() { return LIBRARY_SERVICE_ENV.reader; },
};

function normalizeServiceHost(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed || trimmed === '/api/v1/library' || trimmed === '/api/v1' || trimmed === '/') {
    return '';
  }
  return trimmed.replace(/\/api\/v1\/library$/i, '').replace(/\/api\/v1$/i, '');
}

export function getLibraryServiceHost(domain?: LibrarySubdomain): string {
  const domainSpecific = domain ? SUBDOMAIN_ENV_HOSTS[domain]?.trim() : undefined;
  if (domainSpecific) return normalizeServiceHost(domainSpecific);
  const rawConfigured =
    LIBRARY_SERVICE_ENV.defaultHost ||
    LIBRARY_SERVICE_ENV.apiFallback ||
    (typeof API_BASE_URL === 'string' && API_BASE_URL !== 'undefined' && API_BASE_URL !== 'null'
      ? API_BASE_URL
      : '');
  return normalizeServiceHost(rawConfigured);
}

export function isTrustedOrigin(targetOrigin: string, fallbackBaseUrl?: string): boolean {
  if (!targetOrigin) return false;
  const baseOrigin =
    (typeof window !== 'undefined' && window.location?.origin) || fallbackBaseUrl || '';
  const candidateHosts = [
    baseOrigin,
    getLibraryServiceHost(),
    ...ALL_LIBRARY_SUBDOMAINS.map((d) => getLibraryServiceHost(d)),
  ].filter(Boolean);

  for (const candidate of candidateHosts) {
    try {
      const origin = baseOrigin ? new URL(candidate, baseOrigin).origin : new URL(candidate).origin;
      if (origin === targetOrigin) return true;
    } catch {
      // Ignore malformed candidate URL
    }
  }
  return false;
}

export function resolveLibraryUrl(
  domain: LibrarySubdomain,
  resourcePath: string,
  spaceId?: string,
  suffix = '',
): string {
  const host = getLibraryServiceHost(domain);
  const cleanResource = resourcePath.startsWith('/') ? resourcePath : `/${resourcePath}`;
  const cleanSuffix = suffix ? (suffix.startsWith('/') ? suffix : `/${suffix}`) : '';
  const basePath = isProjectScope(spaceId)
    ? `/api/v1/spaces/${encodeURIComponent(spaceId!)}/library${cleanResource}${cleanSuffix}`
    : `/api/v1/library${cleanResource}${cleanSuffix}`;
  return host ? `${host}${basePath}` : basePath;
}

export function resolveLibraryRawPath(path: string, domain?: LibrarySubdomain): string {
  if (!path) return path;
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  const host = getLibraryServiceHost(domain);
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return host ? `${host}${cleanPath}` : cleanPath;
}

function withLibraryServiceOptions(
  _url: string,
  options?: RequestOptions,
  spaceId?: string,
): RequestOptions | undefined {
  const token = !options?.skipAuth ? getAuthToken() : null;
  const extraHeaders: Record<string, string> = {
    ...((options?.headers as Record<string, string>) || {}),
  };
  if (token && !extraHeaders['Authorization']) {
    extraHeaders['Authorization'] = `Bearer ${token}`;
  }
  if (isProjectScope(spaceId) && !extraHeaders['X-Space-Id']) {
    extraHeaders['X-Space-Id'] = spaceId!;
  }
  const hasExtraHeaders = Object.keys(extraHeaders).length > 0;
  if (!options && !hasExtraHeaders) return undefined;
  return {
    ...options,
    ...(hasExtraHeaders ? { headers: extraHeaders } : {}),
  };
}

export const libraryClient = {
  resolveUrl: resolveLibraryUrl,
  resolveRawPath: resolveLibraryRawPath,

  get<T>(url: string, options?: RequestOptions, spaceId?: string): Promise<T> {
    const resolvedUrl = resolveLibraryRawPath(url);
    const effectiveOptions = withLibraryServiceOptions(resolvedUrl, options, spaceId);
    return effectiveOptions !== undefined
      ? api.apiGet<T>(resolvedUrl, effectiveOptions)
      : api.apiGet<T>(resolvedUrl);
  },

  post<T>(url: string, body?: unknown, options?: RequestOptions, spaceId?: string): Promise<T> {
    const resolvedUrl = resolveLibraryRawPath(url);
    const effectiveOptions = withLibraryServiceOptions(resolvedUrl, options, spaceId);
    if (effectiveOptions !== undefined) return api.apiPost<T>(resolvedUrl, body, effectiveOptions);
    return body !== undefined ? api.apiPost<T>(resolvedUrl, body) : api.apiPost<T>(resolvedUrl);
  },

  put<T>(url: string, body?: unknown, options?: RequestOptions, spaceId?: string): Promise<T> {
    const resolvedUrl = resolveLibraryRawPath(url);
    const effectiveOptions = withLibraryServiceOptions(resolvedUrl, options, spaceId);
    if (effectiveOptions !== undefined) return api.apiPut<T>(resolvedUrl, body, effectiveOptions);
    return body !== undefined ? api.apiPut<T>(resolvedUrl, body) : api.apiPut<T>(resolvedUrl);
  },

  patch<T>(url: string, body?: unknown, options?: RequestOptions, spaceId?: string): Promise<T> {
    const resolvedUrl = resolveLibraryRawPath(url);
    const effectiveOptions = withLibraryServiceOptions(resolvedUrl, options, spaceId);
    if (effectiveOptions !== undefined) return api.apiPatch<T>(resolvedUrl, body, effectiveOptions);
    return body !== undefined ? api.apiPatch<T>(resolvedUrl, body) : api.apiPatch<T>(resolvedUrl);
  },

  delete<T>(url: string, options?: RequestOptions, spaceId?: string): Promise<T> {
    const resolvedUrl = resolveLibraryRawPath(url);
    const effectiveOptions = withLibraryServiceOptions(resolvedUrl, options, spaceId);
    return effectiveOptions !== undefined
      ? api.apiDelete<T>(resolvedUrl, effectiveOptions)
      : api.apiDelete<T>(resolvedUrl);
  },
};

export function getBasePath(spaceId?: string, suffix = ''): string {
  return resolveLibraryUrl('catalog', '', spaceId, suffix).replace(/\/+$/, '');
}

function buildLibraryUrl(spaceId: string | undefined, resourcePath: string): string {
  const cleanResource = resourcePath.startsWith('/') ? resourcePath : `/${resourcePath}`;
  if (cleanResource.startsWith('/pdf-proxy')) {
    const scopeQuery = isProjectScope(spaceId)
      ? `${cleanResource.includes('?') ? '&' : '?'}spaceId=${encodeURIComponent(spaceId!)}`
      : '';
    return `/api/library${cleanResource}${scopeQuery}`;
  }
  return resolveLibraryUrl('reader', cleanResource, spaceId);
}

export function getCatalogUrl(spaceId?: string, suffix = ''): string {
  if (!suffix) return resolveLibraryUrl('catalog', '/items', spaceId);
  const cleanSuffix = suffix.startsWith('/') ? suffix : `/${suffix}`;
  const resourcePath = cleanSuffix.startsWith('/items') ? cleanSuffix : `/items${cleanSuffix}`;
  return resolveLibraryUrl('catalog', resourcePath, spaceId);
}

export function getCitationUrl(spaceId?: string, suffix = ''): string {
  return resolveLibraryUrl('citation', '/citation', spaceId, suffix);
}

export function getExportsUrl(spaceId?: string, suffix = ''): string {
  return resolveLibraryUrl('citation', '/exports', spaceId, suffix);
}

export function getIngestionUrl(spaceId?: string, suffix = ''): string {
  return resolveLibraryUrl('ingestion', '/ingestion', spaceId, suffix);
}

export function getCurationUrl(spaceId?: string, suffix = ''): string {
  return resolveLibraryUrl('ingestion', '/curation', spaceId, suffix);
}

export function getRetractionUrl(spaceId?: string, suffix = ''): string {
  return resolveLibraryUrl('ingestion', '/retraction', spaceId, suffix);
}

export function getSyncUrl(spaceId?: string, suffix = ''): string {
  return resolveLibraryUrl('sync', '/sync', spaceId, suffix);
}

export function getItemAttachmentUrl(spaceId: string | undefined, itemId: string, suffix = ''): string {
  return resolveLibraryUrl('extraction', `/items/${encodeURIComponent(itemId)}/attachments`, spaceId, suffix);
}

export function getAttachmentUrl(spaceId: string | undefined, attachmentId: string, suffix = ''): string {
  return resolveLibraryUrl('extraction', `/attachments/${encodeURIComponent(attachmentId)}`, spaceId, suffix);
}

export function sanitizeItemPayload(data: Record<string, unknown>): Record<string, unknown> {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (value !== undefined && typeof value !== 'function' && !key.startsWith('_')) {
      cleaned[key] = value;
    }
  }
  return cleaned;
}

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
  const normalizedScope = isProjectScope(spaceId) ? spaceId!.trim() : 'user';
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
    const onAbort = () => {
      onCallerAbort?.();
      reject(new DOMException('The operation was aborted.', 'AbortError'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (val) => {
        signal.removeEventListener('abort', onAbort);
        resolve(val);
      },
      (err) => {
        signal.removeEventListener('abort', onAbort);
        reject(err);
      },
    );
  });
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

  const binaryCache = getBinaryCachePort();
  if (options?.forceRefresh) {
    pdfBlobLruCache.delete(cacheKey);
    try {
      await binaryCache.deleteDocumentBinary(cacheKey);
    } catch {
      // Ignore deletion failure during forceRefresh
    }
  } else {
    const cachedBlob = getCachedPdfBlob(cacheKey);
    if (cachedBlob) return cachedBlob;
    try {
      const diskBlob = await binaryCache.getDocumentBinary(cacheKey);
      if (diskBlob) {
        setCachedPdfBlob(cacheKey, diskBlob);
        return diskBlob;
      }
    } catch {
      // Disk cache miss/error, proceed to network fetch
    }
  }

  const existingInFlight = inFlightPdfBlobRequests.get(cacheKey);
  if (existingInFlight) {
    existingInFlight.subscribers += 1;
    return awaitWithSignal(existingInFlight.promise, signal, () => {
      existingInFlight.subscribers = Math.max(0, existingInFlight.subscribers - 1);
      if (existingInFlight.subscribers === 0) existingInFlight.controller.abort();
    });
  }

  const fetchTimeoutController = new AbortController();
  const executeFetch = async (): Promise<Blob> => {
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
    let trustedTargetOrigin = false;
    try {
      if (normalizedTarget.startsWith('http://') || normalizedTarget.startsWith('https://') || isLocalStatic) {
        resolvedUrl = normalizedTarget;
      } else if (rawApiBase) {
        const cleanBase = rawApiBase.replace(/\/+$/, '');
        const cleanPath = normalizedTarget.replace(/^\/+/, '');
        resolvedUrl = `${cleanBase}/${cleanPath}`;
      }

      if (baseUrl) {
        const resolvedOrigin = new URL(resolvedUrl, baseUrl).origin;
        const apiOrigin = rawApiBase ? new URL(rawApiBase, baseUrl).origin : new URL(baseUrl).origin;
        trustedTargetOrigin =
          isTrustedOrigin(resolvedOrigin, baseUrl) ||
          resolvedOrigin === apiOrigin ||
          normalizedTarget.startsWith('/api/');
      } else {
        trustedTargetOrigin = normalizedTarget.startsWith('/api/');
      }
    } catch {
      trustedTargetOrigin = normalizedTarget.startsWith('/api/');
    }

    const headers: Record<string, string> = {};
    const token = typeof api.getAuthToken === 'function' ? api.getAuthToken() : getAuthToken();
    if (token && trustedTargetOrigin && !isLocalStatic) headers.Authorization = `Bearer ${token}`;

    const effectiveScope = isProjectScope(options?.spaceId)
      ? options?.spaceId
      : (() => {
          const match = normalizedTarget.match(/\/(?:spaces|projects)\/([^/?#]+)\//);
          return match?.[1] && isProjectScope(match[1]) ? match[1] : undefined;
        })();
    if (effectiveScope && trustedTargetOrigin && !isLocalStatic) {
      headers['X-Space-Id'] = effectiveScope;
    }

    let timedOut = false;
    const fetchTimeoutId = setTimeout(() => {
      timedOut = true;
      fetchTimeoutController.abort();
    }, 60_000);
    let response: Response;
    try {
      response = await fetch(resolvedUrl, {
        credentials: trustedTargetOrigin && !isLocalStatic && !token ? 'include' : 'omit',
        headers,
        signal: fetchTimeoutController.signal,
      });
    } catch (networkErr: unknown) {
      if (networkErr instanceof DOMException && networkErr.name === 'AbortError' && !timedOut) {
        clearTimeout(fetchTimeoutId);
        throw networkErr;
      }

      if ((resolvedUrl.startsWith('http://') || resolvedUrl.startsWith('https://')) && !trustedTargetOrigin) {
        const proxyController = new AbortController();
        const onCallerAbort = () => proxyController.abort();
        signal?.addEventListener('abort', onCallerAbort, { once: true });
        const proxyTimeoutId = setTimeout(() => proxyController.abort(), 60_000);
        try {
          const proxyBase = buildLibraryUrl(effectiveScope, '/pdf-proxy');
          const sep = proxyBase.includes('?') ? '&' : '?';
          const proxyUrl = `${proxyBase}${sep}url=${encodeURIComponent(resolvedUrl)}`;
          const proxyHeaders: Record<string, string> = {};
          if (token) proxyHeaders.Authorization = `Bearer ${token}`;
          if (effectiveScope) proxyHeaders['X-Space-Id'] = effectiveScope;
          response = await fetch(proxyUrl, {
            credentials: 'same-origin',
            headers: proxyHeaders,
            signal: proxyController.signal,
          });
        } catch {
          clearTimeout(fetchTimeoutId);
          clearTimeout(proxyTimeoutId);
          signal?.removeEventListener('abort', onCallerAbort);
          const msg = networkErr instanceof Error ? networkErr.message : String(networkErr);
          throw new Error(
            `Unable to load PDF from external source due to browser security (CORS) or network error: ${msg}. You can open the original document directly in a new tab.`,
          );
        }
        clearTimeout(proxyTimeoutId);
        signal?.removeEventListener('abort', onCallerAbort);
      } else {
        clearTimeout(fetchTimeoutId);
        const msg = networkErr instanceof Error ? networkErr.message : String(networkErr);
        throw new Error(`Network error while downloading PDF: ${msg}`);
      }
    }
    clearTimeout(fetchTimeoutId);

    if (!response.ok) {
      let errorDetail = '';
      try {
        const text = typeof response.text === 'function' ? await response.text() : '';
        if (text.trim().startsWith('{')) {
          const parsed = JSON.parse(text) as Record<string, unknown>;
          errorDetail = (parsed?.message || parsed?.error || '') as string;
        } else if (text.trim().length > 0 && !text.includes('<!DOCTYPE') && !text.includes('<html')) {
          errorDetail = text.slice(0, 140);
        }
      } catch {
        // Ignore parse failure
      }
      if (errorDetail) throw new Error(errorDetail);
      if (response.status === 401) throw new Error('Unauthorized: Session expired or invalid authentication.');
      if (response.status === 403) throw new Error('Forbidden: Access to this document was blocked or not permitted.');
      if (response.status === 404) throw new Error('Not Found: The requested document could not be found.');
      throw new Error(`Failed to fetch PDF (${response.status}): ${response.statusText}`);
    }

    const contentType = response.headers.get('content-type') || '';
    const isRejectedHtml = contentType.includes('text/html') && !options?.allowHtml;
    if (contentType.includes('application/json') || isRejectedHtml) {
      let errorDetail = '';
      try {
        const text = typeof response.text === 'function' ? await response.text() : '';
        if (text.trim().startsWith('{')) {
          const parsed = JSON.parse(text) as Record<string, unknown>;
          errorDetail = (parsed?.message || parsed?.error || text) as string;
        } else {
          errorDetail = text.slice(0, 140);
        }
      } catch {
        // Ignore parse failure
      }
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

  const entry: InFlightPdfBlobEntry = {
    promise: Promise.resolve(null as unknown as Blob),
    controller: fetchTimeoutController,
    subscribers: 1,
  };
  const promise = executeFetch().finally(() => {
    inFlightPdfBlobRequests.delete(cacheKey);
  });
  entry.promise = promise;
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
  } catch {
    // Silent prefetch failure
  }
};

const IDENTIFIER_SUBMISSION_CONFIG: Readonly<
  Record<string, { identifierType: string; valueKey: string }>
> = {
  doi: { identifierType: 'DOI', valueKey: 'doi' },
  arxiv: { identifierType: 'ARXIV', valueKey: 'arxivId' },
  isbn: { identifierType: 'ISBN', valueKey: 'isbn' },
  pmid: { identifierType: 'PMID', valueKey: 'pmid' },
};

const RECORD_SUBMISSION_CONFIG: Readonly<
  Record<string, { format: string; fallbackKey?: string }>
> = {
  bibtex: { format: 'BIBTEX', fallbackKey: 'bibtex' },
  ris: { format: 'RIS', fallbackKey: 'ris' },
  csl_json: { format: 'CSL_JSON', fallbackKey: 'cslJson' },
  endnote_xml: { format: 'ENDNOTE_XML' },
  mods: { format: 'MODS' },
  zotero_rdf: { format: 'ZOTERO_RDF' },
  medline: { format: 'MEDLINE' },
  csv: { format: 'CSV' },
};

export function toIngestionSubmission(payload: UnifiedIngestionPayload): Record<string, unknown> {
  const p = payload as Record<string, unknown>;
  const source = p.source as string;
  const base = {
    source,
    collectionId: p.collectionId,
    allowDuplicates: p.allowDuplicates,
    overrides: p.overrides,
    idempotencyKey: p.idempotencyKey,
  };

  const identCfg = IDENTIFIER_SUBMISSION_CONFIG[source];
  if (identCfg) {
    const val = p[identCfg.valueKey];
    return {
      ...base,
      kind: 'IDENTIFIER',
      identifierType: identCfg.identifierType,
      value: val,
      identifierValue: val,
      [identCfg.valueKey]: val,
    };
  }

  const recordCfg = RECORD_SUBMISSION_CONFIG[source];
  if (recordCfg) {
    return {
      ...base,
      kind: 'RECORD',
      format: recordCfg.format,
      recordFormat: recordCfg.format,
      content: p.content || (recordCfg.fallbackKey ? p[recordCfg.fallbackKey] : undefined),
    };
  }

  if (source === 'url') {
    return { ...base, kind: 'URL', url: p.url, previewToken: p.previewToken };
  }
  if (source === 'pdf') {
    return {
      ...base,
      kind: 'FILE',
      fileId: p.fileId,
      filename: p.filename,
      autoExtract: p.autoExtract,
      enableOcr: p.enableOcr,
    };
  }
  if (source === 'zotero' || source === 'connector') {
    return {
      ...base,
      kind: 'CONNECTOR',
      connectionId: p.connectionId,
      externalObjectId: p.externalItemKey || p.externalObjectId,
      externalVersion: p.externalVersion,
    };
  }
  if (source === 'manual') {
    return {
      ...base,
      kind: 'RECORD',
      format: 'CSL_JSON',
      recordFormat: 'CSL_JSON',
      content: JSON.stringify([p.item]),
    };
  }
  return { ...base, kind: p.kind || (p.fileId ? 'FILE' : 'URL') };
}

export interface ZodLikeSchema<T> {
  safeParse: (
    data: unknown,
  ) =>
    | { success: true; data: T }
    | { success: false; error: { message?: string } };
}

/**
 * Canonical boundary parser for Library SDK responses.
 * Unwraps `{ data }` envelope when present and validates against a Zod schema,
 * failing loudly on contract drift rather than silently coercing invalid payloads.
 */
export function parseApiResponse<T>(
  raw: unknown,
  schema: ZodLikeSchema<T>,
  context: string,
): T {
  const candidate =
    raw && typeof raw === 'object' && 'data' in raw && (raw as { data?: unknown }).data !== undefined
      ? (raw as { data: unknown }).data
      : raw;
  const parsed = schema.safeParse(candidate);
  if (!parsed.success) {
    throw new Error(
      `Library API contract mismatch in ${context}: ${parsed.error?.message || 'invalid payload'}`,
    );
  }
  return parsed.data;
}

export function unwrapList<T>(res: unknown, key: string): T[] {
  if (Array.isArray(res)) return res as T[];
  if (res && typeof res === 'object') {
    const obj = res as Record<string, unknown>;
    if (Array.isArray(obj[key])) return obj[key] as T[];
    if (Array.isArray(obj.data)) return obj.data as T[];
  }
  return [];
}

export function unwrapItemResponse(res: unknown): Item {
  const obj = res && typeof res === 'object' ? (res as Record<string, unknown>) : {};
  const rawItem = ((obj.item || obj.data || res) ?? {}) as Item;
  return mapBackendItem(rawItem);
}

export function unwrapResolvedReference(raw: unknown): ReferenceData | null {
  if (!raw || typeof raw !== 'object') return null;
  const res = raw as Record<string, unknown>;
  if (res.found === false) return null;
  const candidate = (res.metadata || res.work || res.data || res) as Partial<ReferenceData> | undefined;
  if (candidate && typeof candidate === 'object') {
    return { ...candidate, title: candidate.title || '' } as ReferenceData;
  }
  return null;
}
