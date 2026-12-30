/**
 * query-keys.ts
 *
 * Canonical TanStack Query Keys and File-Tree Invalidation Utilities for Editor Document Management.
 */

import type { QueryClient } from '@tanstack/react-query';
import { usePageStore } from '@/features/editor/core/store/editor.store';

function resolveQueryScope(spaceId?: string | null): string {
  const explicit = spaceId?.trim();
  if (explicit) return explicit;
  return usePageStore.getState().spaceId.trim() || 'unscoped';
}

export const pageKeys = {
  all: ['pages'] as const,
  bootstrap: (
    targetId: string,
    fileId?: string | null,
    isProjectRoute?: boolean,
    spaceId?: string | null,
  ) =>
    isProjectRoute
      ? (['pages', 'bootstrap', 'project', resolveQueryScope(spaceId), targetId, fileId || 'root'] as const)
      : (['pages', 'bootstrap', resolveQueryScope(spaceId), targetId, fileId || 'root'] as const),
  detail: (pageId: string, spaceId?: string | null) =>
    ['pages', 'detail', resolveQueryScope(spaceId), pageId] as const,
  files: (pageId: string, spaceId?: string | null) =>
    ['pages', 'detail', resolveQueryScope(spaceId), pageId, 'files'] as const,
};

export const fileTreeKeys = {
  allFiles: ['editor-tree-files'] as const,
  bySpace: (projectId?: string | null) =>
    projectId
      ? (['editor-tree-files', projectId] as const)
      : (['editor-tree-files'] as const),
  files: (projectId?: string | null, pageIdOrProjectId?: string | null, parentId?: string | null) =>
    parentId !== undefined
      ? (['editor-tree-files', projectId, pageIdOrProjectId, parentId] as const)
      : (['editor-tree-files', projectId, pageIdOrProjectId] as const),
  rootDoc: (projectId?: string | null) =>
    projectId ? (['editor-root-doc', projectId] as const) : (['editor-root-doc'] as const),
  projects: ['projects'] as const,
};

export interface InvalidateFileTreeOptions {
  parentPageId?: string | null;
  pageId?: string | null;
  includeRootDoc?: boolean;
  includeProjects?: boolean;
}

export const DOCUMENT_QUERY_STALE_TIME = 30_000;
export const DOCUMENT_PAGE_LOCAL_FIRST_STALE_TIME = Infinity;
export const DOCUMENT_QUERY_GC_TIME = 5 * 60_000;

const INVALIDATION_DEDUP_WINDOW_MS = 50;
const recentInvalidationTimestamps = new WeakMap<QueryClient, Map<string, number>>();

/**
 * Single authority for invalidating all TanStack Query keys related to the
 * Editor & Pages Virtual File Tree (DRY + Hollywood Principle).
 */
export function invalidateFileTreeQueries(
  queryClient: QueryClient,
  options?: InvalidateFileTreeOptions,
): void {
  const {
    parentPageId,
    pageId,
    includeRootDoc = false,
    includeProjects = true,
  } = options ?? {};

  const dedupKey = `${parentPageId ?? '*'}|${pageId ?? '*'}|${includeRootDoc ? 1 : 0}|${includeProjects ? 1 : 0}`;
  const now = Date.now();
  let clientMap = recentInvalidationTimestamps.get(queryClient);
  if (!clientMap) {
    clientMap = new Map<string, number>();
    recentInvalidationTimestamps.set(queryClient, clientMap);
  }
  const lastInvalidatedAt = clientMap.get(dedupKey);
  if (lastInvalidatedAt !== undefined && now - lastInvalidatedAt < INVALIDATION_DEDUP_WINDOW_MS) {
    return;
  }
  clientMap.set(dedupKey, now);

  void queryClient.invalidateQueries({ queryKey: fileTreeKeys.allFiles });

  if (includeProjects) {
    void queryClient.invalidateQueries({ queryKey: fileTreeKeys.projects });
  }
  if (includeRootDoc) {
    void queryClient.invalidateQueries({ queryKey: fileTreeKeys.rootDoc() });
    void queryClient.invalidateQueries({ queryKey: ['pages', 'bootstrap'] });
  }
  if (pageId) {
    // The detail key is scoped by Space ID. Invalidation without a scope must
    // use the stable prefix; passing pageId as the scope silently misses every
    // real cache entry.
    void queryClient.invalidateQueries({ queryKey: ['pages', 'detail'] });
  }
  if (parentPageId) {
    void queryClient.invalidateQueries({ queryKey: ['pages', 'detail'] });
  }
  if (!pageId && !parentPageId) {
    void queryClient.invalidateQueries({ queryKey: pageKeys.all });
  }
}
