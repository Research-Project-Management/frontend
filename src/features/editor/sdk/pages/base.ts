/**
 * base.ts
 *
 * Base URL configuration for the Pages subsystem.
 * Handles microservice URL resolution, relative fallback, and filestore route construction.
 */

import { getEffectiveBaseUrl } from '@/shared/lib/api';
import { resolveCanonicalSpaceId } from '@/shared/lib/space-scope';
import { PAGES_SERVICE_BASE_URL } from '@/config/env';

export const PAGES_API_BASE = PAGES_SERVICE_BASE_URL;

export function getPagesBaseUrl(): string {
  if (PAGES_API_BASE.startsWith('http://') || PAGES_API_BASE.startsWith('https://')) {
    return PAGES_API_BASE;
  }
  if (typeof window !== 'undefined' && !process.env.VITEST) {
    return PAGES_API_BASE;
  }
  const base = getEffectiveBaseUrl().replace(/\/$/, '');
  const path = PAGES_API_BASE.startsWith('/') ? PAGES_API_BASE : `/${PAGES_API_BASE}`;
  return `${base}${path}`;
}

export function resolveFilestoreCollectionRoute(
  apiBase: string,
  spaceIdOrPageId: string,
  explicitPageId?: string,
  storeContext?: { spaceId?: string; rootPageId?: string },
): { basePath: string; pageQuery?: string } {
  const trimmedScope = spaceIdOrPageId?.trim() || '';
  const trimmedPage = explicitPageId?.trim() || undefined;
  if (trimmedPage && trimmedScope && trimmedScope !== trimmedPage) {
    return {
      basePath: `${apiBase}/spaces/${encodeURIComponent(trimmedScope)}/files`,
      pageQuery: `pageId=${encodeURIComponent(trimmedPage)}`,
    };
  }
  const storeSpaceId = storeContext?.spaceId?.trim() || '';
  const storePageId = storeContext?.rootPageId?.trim() || '';
  if (trimmedPage && (!trimmedScope || (storeSpaceId && storeSpaceId !== trimmedPage))) {
    const effectiveSpace = resolveCanonicalSpaceId(storeSpaceId || undefined);
    return {
      basePath: `${apiBase}/spaces/${encodeURIComponent(effectiveSpace)}/files`,
      pageQuery: `pageId=${encodeURIComponent(trimmedPage)}`,
    };
  }
  if (!trimmedPage && trimmedScope && storePageId && trimmedScope === storePageId && storeSpaceId !== trimmedScope) {
    const effectiveSpace = resolveCanonicalSpaceId(storeSpaceId || undefined);
    return {
      basePath: `${apiBase}/spaces/${encodeURIComponent(effectiveSpace)}/files`,
      pageQuery: `pageId=${encodeURIComponent(trimmedScope)}`,
    };
  }
  const fallbackSpace = resolveCanonicalSpaceId(trimmedScope || trimmedPage || undefined);
  return {
    basePath: `${apiBase}/spaces/${encodeURIComponent(fallbackSpace)}/files`,
    pageQuery: trimmedPage ? `pageId=${encodeURIComponent(trimmedPage)}` : undefined,
  };
}

export function buildFilestoreStreamUrl(
  projectIdOrPageId: string,
  fileId: string,
  pageId?: string,
  storeContext?: { spaceId?: string; rootPageId?: string },
): string {
  const { basePath, pageQuery } = resolveFilestoreCollectionRoute(
    PAGES_API_BASE,
    projectIdOrPageId,
    pageId,
    storeContext,
  );
  return `${basePath}/${encodeURIComponent(fileId)}${pageQuery ? `?${pageQuery}` : ''}`;
}
