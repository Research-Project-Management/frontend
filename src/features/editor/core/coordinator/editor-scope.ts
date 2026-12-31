/**
 * editor-scope.ts
 *
 * Single authoritative deep module for resolving the active editor workspace scope
 * (spaceId, rootPageId, activeFileId) from store state and optional route/override inputs.
 */

import { extractProjectId, type Page } from '@/features/editor/domain/types/core.types';
import { getCanonicalSpaceId, isPersonalSpaceId } from '@/shared/lib/space-scope';
import { usePageStore } from '../store/editor.store';

export type PageSpaceKind = 'personal' | 'project';
export type PageEditorSubpath = 'history' | 'preview';

export const PERSONAL_SPACE_PARAM = 'personal' as const;

const PERSONAL_ALIASES = new Set(['personal', 'user']);

function isPersonalAlias(value?: string | null): boolean {
  if (!value) return true;
  return PERSONAL_ALIASES.has(value.trim().toLowerCase());
}

export interface PageScopeInput {
  spaceKind?: PageSpaceKind | null;
  spaceType?: PageSpaceKind | null;
  isPersonal?: boolean;
  spaceId?: string | null;
  projectId?: string | null;
  pageId?: string | null;
}

export interface PageScope {
  /** Whether the space is Personal Space ('personal') or a Project Space ('project'). */
  spaceKind: PageSpaceKind;
  /** Authoritative backend Space.id (userId or 'personal' for personal). */
  spaceId: string;
  /** Separate Project.id when spaceKind === 'project', else empty string. */
  projectId: string;
  /** URL/API route space parameter ('personal' vs canonical Space.id). */
  routeSpaceParam: string;
  /** Library SDK scope ('user' iff personal, else projectId). */
  libraryScope: string;
  /** Active Page ID if present, else empty string. */
  pageId: string;
}

export interface BuildPageEditorHrefOptions {
  spaceKind?: PageSpaceKind | null;
  isPersonal?: boolean;
  spaceId?: string | null;
  subpath?: PageEditorSubpath;
  fileId?: string | null;
}

/**
 * Resolves a canonical `PageScope` guaranteeing Personal Space never leaks a user UUID
 * into `/spaces/:projectId` URLs or Library scope queries.
 */
export function resolvePageScope(input: PageScopeInput = {}): PageScope {
  const pageId = input.pageId?.trim() || '';
  const rawProjectId = input.projectId?.trim() || '';
  const rawSpaceId = input.spaceId?.trim() || '';

  const explicitKind = input.spaceKind ?? input.spaceType ?? null;
  const candidateProjectId =
    !isPersonalAlias(rawProjectId) && rawProjectId !== pageId ? rawProjectId : '';

  const isPersonal =
    input.isPersonal === true ||
    explicitKind === 'personal' ||
    !candidateProjectId && explicitKind !== 'project' && isPersonalAlias(rawSpaceId);

  if (isPersonal) {
    const canonicalSpaceId = getCanonicalSpaceId()?.trim() || '';
    const resolvedSpaceId =
      canonicalSpaceId || (!isPersonalAlias(rawSpaceId) ? rawSpaceId : '');
    return {
      spaceKind: 'personal',
      spaceId: resolvedSpaceId,
      projectId: '',
      routeSpaceParam: PERSONAL_SPACE_PARAM,
      libraryScope: resolvedSpaceId,
      pageId,
    };
  }

  return {
    spaceKind: 'project',
    spaceId: !isPersonalAlias(rawSpaceId) ? rawSpaceId : '',
    projectId: candidateProjectId,
    routeSpaceParam: !isPersonalAlias(rawSpaceId) ? rawSpaceId : '',
    libraryScope: candidateProjectId,
    pageId,
  };
}

/**
 * Builds the canonical URL for a Page in Personal Space (`/writing/:pageId`) or
 * Project Space (`/spaces/:spaceId/writing/:pageId`), supporting `history` & `preview` subpaths.
 */
export function buildPageScopeHref(
  pageId: string,
  options: BuildPageEditorHrefOptions = {},
): string {
  const cleanPageId = pageId.trim();
  const scope = resolvePageScope({
    spaceKind: options.spaceKind,
    isPersonal: options.isPersonal,
    spaceId: options.spaceId,
    pageId: cleanPageId,
  });

  if (options.subpath === 'preview') {
    if (scope.spaceKind === 'personal') {
      return `/writing/${encodeURIComponent(cleanPageId)}/preview`;
    }
    const targetPageId = cleanPageId || scope.spaceId;
    return `/spaces/${encodeURIComponent(scope.spaceId)}/writing/${encodeURIComponent(targetPageId)}/preview`;
  }

  const basePath =
    scope.spaceKind === 'personal'
      ? `/writing/${encodeURIComponent(cleanPageId)}`
      : `/spaces/${encodeURIComponent(scope.spaceId)}/writing/${encodeURIComponent(cleanPageId)}`;

  if (options.subpath === 'history') {
    return `${basePath}/history`;
  }

  const cleanFileId = options.fileId?.trim();
  return cleanFileId ? `${basePath}?file=${encodeURIComponent(cleanFileId)}` : basePath;
}

/**
 * Builds the canonical "Back to Writing" URL for Personal Space (`/writing`) or
 * Project Space (`/spaces/:projectId/writing`).
 */
export function buildBackToPagesHref(projectId?: string | null): string {
  const cleanProjectId = projectId?.trim();
  if (!cleanProjectId || cleanProjectId.toLowerCase() === 'personal' || isPersonalSpaceId(cleanProjectId)) {
    return '/writing';
  }
  return `/spaces/${encodeURIComponent(cleanProjectId)}/writing`;
}

export interface EditorScopeOverrides {
  spaceKind?: PageSpaceKind | null;
  spaceId?: string | null;
  projectId?: string | null;
  pageId?: string | null;
  fileId?: string | null;
}

export interface ResolvedEditorScope {
  /** Whether the active workspace is Personal Space or Project Space. */
  spaceKind: PageSpaceKind;
  /** Authoritative Space.id. Personal Space is the authenticated user's canonical Space.id. */
  spaceId: string;
  /** Canonical Project ID (empty string when in Personal Space). */
  projectId: string;
  /** URL/API route space parameter ('personal' vs canonical Space.id). */
  routeSpaceParam: string;
  /** Library scope, always the canonical Space.id. */
  libraryScope: string;
  /** Root Page Aggregate ID. */
  rootPageId: string;
  /** Currently active file ID (URL ?file= > activeFilePage > activeDocId > currentPage). */
  activeFileId: string | null;
  /** Guaranteed non-empty scope key (spaceId || rootPageId) for cache/API keys. */
  effectiveScopeId: string;
}

export interface EditorScopeStoreSlice {
  spaceType?: PageSpaceKind | null;
  spaceId?: string | null;
  projectId?: string | null;
  rootPageId?: string | null;
  parentPageId?: string | null;
  activeDocId?: string | null;
  currentPage?: Page | null;
  activeFilePage?: Page | null;
}

export function resolveEditorScopeFromState(
  state: EditorScopeStoreSlice,
  overrides?: EditorScopeOverrides,
): ResolvedEditorScope {
  const explicitPageId =
    overrides?.pageId?.trim() ||
    state.rootPageId?.trim() ||
    state.parentPageId?.trim() ||
    '';

  const rootPageId =
    explicitPageId ||
    overrides?.projectId?.trim() ||
    state.currentPage?.id ||
    '';

  const rawSpaceId =
    overrides?.spaceId?.trim() ||
    state.spaceId?.trim() ||
    state.currentPage?.spaceId?.trim() ||
    '';

  const pageProjectId = extractProjectId(state.currentPage);
  const candidateProjectId =
    overrides?.projectId?.trim() ||
    (state.spaceType === 'personal' ? '' : state.projectId?.trim() || pageProjectId || '');

  const pageScope = resolvePageScope({
    spaceKind: overrides?.spaceKind ?? state.spaceType ?? null,
    spaceId: rawSpaceId,
    projectId: candidateProjectId,
    pageId: rootPageId,
  });

  const activeFileId =
    overrides?.fileId?.trim() ||
    state.activeFilePage?.id ||
    state.activeDocId ||
    state.currentPage?.id ||
    null;

  return {
    spaceKind: pageScope.spaceKind,
    spaceId: pageScope.spaceId,
    projectId: pageScope.projectId,
    routeSpaceParam: pageScope.routeSpaceParam,
    libraryScope: pageScope.libraryScope,
    rootPageId,
    activeFileId,
    effectiveScopeId: rawSpaceId || rootPageId,
  };
}

export type WorkspaceScope =
  | { readonly kind: 'unloaded' }
  | { readonly kind: 'personal'; readonly spaceId: string; readonly rootPageId: string }
  | { readonly kind: 'project'; readonly projectId: string; readonly rootPageId: string };

export function toWorkspaceScope(scope: ResolvedEditorScope): WorkspaceScope {
  if (!scope.rootPageId && !scope.projectId && !scope.spaceId) {
    return { kind: 'unloaded' };
  }
  if (scope.spaceKind === 'project' && scope.projectId) {
    return {
      kind: 'project',
      projectId: scope.projectId,
      rootPageId: scope.rootPageId,
    };
  }
  return {
    kind: 'personal',
    spaceId: scope.spaceId || scope.routeSpaceParam,
    rootPageId: scope.rootPageId,
  };
}

export function resolveEditorScope(overrides?: EditorScopeOverrides): ResolvedEditorScope {
  const state = usePageStore.getState();
  return resolveEditorScopeFromState(state, overrides);
}

export function resolveWorkspaceScope(overrides?: EditorScopeOverrides): WorkspaceScope {
  return toWorkspaceScope(resolveEditorScope(overrides));
}
