/**
 * project-file.resolver.ts
 *
 * Canonical, scope-bounded file-path resolver for the Flux Editor workspace.
 * Eliminates duplicated 4–6 tier fallback cascades and cross-project tab leaks
 * across SyncTeX, Diagnostics Stepper, Compiler Log Actions, and Citation Hover.
 */

import { lruDocumentCache } from '@/features/editor/domain/document/lru-document-cache';
import { usePageStore } from '../store/editor.store';
import { useWorkspaceStore, type WorkspaceTab } from '../store/workspace.store';
import { workspaceCoordinator } from './workspace.coordinator';
import { documentFacade } from './document.facade';

export interface ProjectFileLookupCandidate {
  readonly id: string;
  readonly docId?: string;
  readonly title?: string;
  readonly name?: string;
  readonly path?: string;
}

export interface ResolvedWorkspaceFileTarget {
  readonly fileId: string;
  readonly filePath: string;
}

export function normalizeLookupPath(raw: string): string {
  return raw.replace(/\\/g, '/').replace(/^(?:\.\/)+/, '').replace(/^\/+/, '').trim();
}

function getCandidatePaths(candidate: ProjectFileLookupCandidate): string[] {
  const out: string[] = [];
  for (const raw of [candidate.path, candidate.title, candidate.name]) {
    if (typeof raw === 'string' && raw.trim().length > 0) {
      out.push(normalizeLookupPath(raw));
    }
  }
  return out;
}

/**
 * Resolves `targetPath` against a list of candidates in a single pass with strict
 * precedence:
 * 1. Exact case-sensitive path match
 * 2. Case-insensitive path match
 * 3. Path suffix match on a `/` segment boundary
 * 4. Basename match
 */
export function resolveProjectFileFromList<T extends ProjectFileLookupCandidate>(
  targetPath: string,
  candidates: readonly T[],
): T | undefined {
  const normalizedTarget = normalizeLookupPath(targetPath);
  if (!normalizedTarget || candidates.length === 0) return undefined;
  const targetLower = normalizedTarget.toLowerCase();
  const targetSlashSuffix = `/${targetLower}`;
  const targetBase = targetLower.split('/').pop() || targetLower;

  let caseInsensitiveHit: T | undefined;
  let suffixHit: T | undefined;
  let baseHit: T | undefined;

  for (const candidate of candidates) {
    if (candidate.id === normalizedTarget) {
      return candidate;
    }
    const paths = getCandidatePaths(candidate);
    for (const p of paths) {
      if (p === normalizedTarget) return candidate;
      const lower = p.toLowerCase();
      if (!caseInsensitiveHit && lower === targetLower) {
        caseInsensitiveHit = candidate;
      } else if (
        !suffixHit &&
        (lower.endsWith(targetSlashSuffix) || targetLower.endsWith(`/${lower}`))
      ) {
        suffixHit = candidate;
      } else if (!baseHit) {
        const pBase = lower.split('/').pop() || lower;
        if (pBase === targetBase) {
          baseHit = candidate;
        }
      }
    }
  }

  return caseInsensitiveHit ?? suffixHit ?? baseHit;
}

function getActiveScopeTabs(): WorkspaceTab[] {
  const wsState = useWorkspaceStore.getState();
  const pageState = usePageStore.getState();
  const scopeKeys = [
    pageState.rootPageId,
    pageState.parentPageId,
    pageState.projectId,
    pageState.spaceId,
  ].filter((k): k is string => Boolean(k));

  if (scopeKeys.length === 0) {
    return Object.values(wsState.tabsByProject).flat();
  }
  const seen = new Set<string>();
  const scoped: WorkspaceTab[] = [];
  for (const key of scopeKeys) {
    for (const tab of wsState.tabsByProject[key] ?? []) {
      if (!seen.has(tab.id)) {
        seen.add(tab.id);
        scoped.push(tab);
      }
    }
  }
  return scoped;
}

/**
 * Resolves a relative/virtual file path to a canonical `{ fileId, filePath }`
 * strictly within the active workspace scope. Returns `null` if no matching
 * document exists (never fabricates a filename as `fileId`).
 */
export function resolveWorkspaceFileTarget(
  targetPath: string,
): ResolvedWorkspaceFileTarget | null {
  const cleanPath = normalizeLookupPath(targetPath);
  if (!cleanPath) return null;

  const cached = lruDocumentCache.findByPath(cleanPath) || lruDocumentCache.findByPath(targetPath);
  if (cached?.fileId) {
    return {
      fileId: cached.fileId,
      filePath: normalizeLookupPath(cached.filePath) || cleanPath,
    };
  }

  const scopedTabs = getActiveScopeTabs();
  const matchingTab = resolveProjectFileFromList(cleanPath, scopedTabs);
  if (matchingTab) {
    return {
      fileId: matchingTab.id,
      filePath: normalizeLookupPath(matchingTab.path || matchingTab.title) || cleanPath,
    };
  }

  const wsFiles = workspaceCoordinator.getProjectFiles() ?? [];
  const matchingWsFile = resolveProjectFileFromList(cleanPath, wsFiles);
  if (matchingWsFile) {
    return {
      fileId: matchingWsFile.id,
      filePath:
        normalizeLookupPath(matchingWsFile.path || matchingWsFile.title || matchingWsFile.name || '') ||
        cleanPath,
    };
  }

  const overlayFiles = documentFacade.getOverlayFiles() ?? [];
  const matchingOverlay = resolveProjectFileFromList(cleanPath, overlayFiles);
  if (matchingOverlay) {
    return {
      fileId: matchingOverlay.id,
      filePath: normalizeLookupPath(matchingOverlay.path || matchingOverlay.title || '') || cleanPath,
    };
  }

  const pageState = usePageStore.getState();
  const activePages: ProjectFileLookupCandidate[] = [];
  if (pageState.activeFilePage) activePages.push(pageState.activeFilePage);
  if (pageState.currentPage) activePages.push(pageState.currentPage);
  const matchingPage = resolveProjectFileFromList(cleanPath, activePages);
  if (matchingPage) {
    return {
      fileId: matchingPage.id,
      filePath: normalizeLookupPath(matchingPage.path || matchingPage.title || '') || cleanPath,
    };
  }

  return null;
}
