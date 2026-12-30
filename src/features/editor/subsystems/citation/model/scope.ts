/**
 * citation-scope.ts
 * Single source of truth for resolving Editor -> Library & Citations scope.
 */

import { resolvePageScope } from '@/features/editor/core/coordinator/editor-scope';

export interface CitationScopeInput {
  spaceType?: 'personal' | 'project' | null;
  propProjectId?: string;
  routeProjectId?: string;
  storeProjectId?: string;
  pageProjectId?: string;
  storeSpaceId?: string;
  pageId?: string;
}

export interface CitationScope {
  /** Space ID for `/api/v1/spaces/:spaceId/pages/citations` (never falls back to pageId). */
  spaceId: string;
  /** Scope for Library SDK, always the canonical Space.id. */
  libraryScope: string;
  /** Active page ID (for page-scoped files/documents). */
  pageId: string;
}

export function resolveCitationScope(input: CitationScopeInput): CitationScope {
  const isExplicitPersonal = input.spaceType === 'personal';
  const rawSpaceId = isExplicitPersonal
    ? input.storeSpaceId || input.routeProjectId || input.propProjectId || ''
    : input.storeSpaceId || input.routeProjectId || input.propProjectId || '';
  const rawProjectId = isExplicitPersonal
    ? ''
    : input.storeProjectId || input.pageProjectId || '';

  const pageScope = resolvePageScope({
    spaceType: input.spaceType,
    spaceId: rawSpaceId,
    projectId: rawProjectId,
    pageId: input.pageId,
  });

  const spaceId = pageScope.spaceId || '';
  const libraryScope = pageScope.libraryScope || '';
  const pageId = pageScope.pageId;

  return { spaceId, libraryScope, pageId };
}
