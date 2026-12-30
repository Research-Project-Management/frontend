import * as api from '@/shared/lib/api';
import { API_BASE_URL, LIBRARY_SERVICE_ENV } from '@/config/env';
import { getAuthToken } from '@/shared/lib/token-storage';
import { resolveCanonicalSpaceId } from '@/shared/lib/space-scope';
import type { RequestOptions } from '@/shared/types/api.types';
import { isProjectSpace, getItemFileUrl } from '@/features/library/domain/identifiers';
import { mapBackendItem } from '@/features/library/domain/metadata/mapper';
import { asRecord, isRecord } from '@/features/library/domain/type-guards';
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

export { isProjectSpace, getItemFileUrl, mapBackendItem };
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
  const normalized = trimmed.replace(/\/api\/v1\/library$/i, '').replace(/\/api\/v1$/i, '');
  if (
    typeof window !== 'undefined' &&
    window.location?.protocol === 'https:' &&
    normalized.startsWith('http://') &&
    !normalized.startsWith('http://localhost') &&
    !normalized.startsWith('http://127.0.0.1')
  ) {
    return normalized.replace(/^http:\/\//i, 'https://');
  }
  return normalized;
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
    let origin: string | null = null;
    try {
      origin = (baseOrigin ? new URL(candidate, baseOrigin) : new URL(candidate)).origin;
    } catch (_err) {
      // Ignore malformed candidate URL
    }
    if (origin === targetOrigin) return true;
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
  const effectiveSpace = resolveCanonicalSpaceId(spaceId);
  const basePath = `/api/v1/spaces/${encodeURIComponent(effectiveSpace)}/library${cleanResource}${cleanSuffix}`;
  return host ? `${host}${basePath}` : basePath;
}

export function resolveLibraryRawPath(path: string, domain?: LibrarySubdomain): string {
  if (!path) return path;
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  const host = getLibraryServiceHost(domain);
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return host ? `${host}${cleanPath}` : cleanPath;
}

function extractPlainHeaders(headers?: HeadersInit): Record<string, string> {
  if (!headers) return {};
  if (headers instanceof Headers) {
    const out: Record<string, string> = {};
    headers.forEach((value, key) => {
      out[key] = value;
    });
    return out;
  }
  if (Array.isArray(headers)) {
    const out: Record<string, string> = {};
    for (const pair of headers) {
      if (Array.isArray(pair) && typeof pair[0] === 'string' && typeof pair[1] === 'string') {
        out[pair[0]] = pair[1];
      }
    }
    return out;
  }
  return { ...headers };
}

function isSameOriginOrDefaultApi(resolvedUrl: string): boolean {
  if (!resolvedUrl.startsWith('http://') && !resolvedUrl.startsWith('https://')) {
    return true;
  }
  if (typeof window !== 'undefined' && window.location?.origin && resolvedUrl.startsWith(window.location.origin)) {
    return true;
  }
  const normalizedDefault = normalizeServiceHost(
    typeof API_BASE_URL === 'string' && API_BASE_URL !== 'undefined' && API_BASE_URL !== 'null'
      ? API_BASE_URL
      : '',
  );
  return Boolean(normalizedDefault) && resolvedUrl.startsWith(normalizedDefault);
}

function isMixedContentHttpUrl(resolvedUrl: string): boolean {
  return (
    typeof window !== 'undefined' &&
    window.location?.protocol === 'https:' &&
    resolvedUrl.startsWith('http://')
  );
}

function withLibraryServiceOptions(
  url: string,
  options?: RequestOptions,
  spaceId?: string,
): RequestOptions | undefined {
  const extraHeaders: Record<string, string> = extractPlainHeaders(options?.headers);
  const token = !options?.skipAuth ? getAuthToken() : null;
  if (token && !extraHeaders['Authorization'] && !isMixedContentHttpUrl(url)) {
    let targetOrigin = '';
    try {
      const base = typeof window !== 'undefined' ? window.location?.origin : 'https://localhost';
      targetOrigin = new URL(url, base).origin;
    } catch {
      targetOrigin = '';
    }
    // Only attach Authorization manually for trusted microservice hosts distinct from
    // API_BASE_URL/same-origin; standard hosts let rawFetch read fresh getAuthToken()
    // so 401 refresh retries automatically use the newly refreshed token.
    if (targetOrigin && isTrustedOrigin(targetOrigin) && !isSameOriginOrDefaultApi(url)) {
      extraHeaders['Authorization'] = `Bearer ${token}`;
    }
  }
  const pathSpaceMatch = url.match(/\/api\/v1\/spaces\/([^/]+)/i);
  const pathSpaceId = pathSpaceMatch?.[1]
    ? decodeURIComponent(pathSpaceMatch[1])
    : undefined;
  const effectiveSpaceId = resolveCanonicalSpaceId(
    spaceId || (pathSpaceId && pathSpaceId !== 'user' ? pathSpaceId : undefined),
  );
  if (effectiveSpaceId && !extraHeaders['X-Space-Id']) {
    extraHeaders['X-Space-Id'] = effectiveSpaceId;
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

export function buildLibraryUrl(spaceId: string | undefined, resourcePath: string): string {
  const cleanResource = resourcePath.startsWith('/') ? resourcePath : `/${resourcePath}`;
  if (cleanResource.startsWith('/pdf-proxy')) {
    const effectiveSpaceId = resolveCanonicalSpaceId(spaceId);
    const scopeQuery = effectiveSpaceId
      ? `${cleanResource.includes('?') ? '&' : '?'}spaceId=${encodeURIComponent(effectiveSpaceId)}`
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

export function sanitizeItemPayload(
  data: Partial<Item> | Record<string, unknown> | null | undefined,
): Record<string, unknown> {
  if (!isRecord(data)) return {};
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (value !== undefined && typeof value !== 'function' && !key.startsWith('_')) {
      cleaned[key] = value;
    }
  }
  return cleaned;
}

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
  const p: Record<string, unknown> = isRecord(payload) ? payload : {};
  const source: string = payload.source;
  const base: Record<string, unknown> = {
    source,
    collectionId: p.collectionId,
    allowDuplicates: p.allowDuplicates,
    overrides: p.overrides,
    idempotencyKey: p.idempotencyKey,
    ...(p.silent !== undefined ? { silent: p.silent } : {}),
    ...(p.tagIds !== undefined ? { tagIds: p.tagIds } : {}),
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

/**
 * Canonical boundary parser for Library SDK responses.
 * Unwraps `{ data }` envelope when present.
 */
export function unwrapList<T>(
  res: T[] | { data?: T[]; [key: string]: T[] | undefined } | null | undefined,
  key: string,
): T[] {
  if (Array.isArray(res)) return res;
  if (res && typeof res === 'object') {
    const keyed = res[key];
    if (Array.isArray(keyed)) return keyed;
    if (Array.isArray(res.data)) return res.data;
  }
  return [];
}

export function unwrapItemResponse(res: unknown): Item {
  const obj = asRecord(res);
  const rawCandidate =
    (obj && isRecord(obj.item) ? obj.item : null) ??
    (obj && isRecord(obj.data) ? obj.data : null) ??
    obj;
  return mapBackendItem(rawCandidate);
}

