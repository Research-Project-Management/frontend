'use client';

/**
 * useActiveDocument.ts
 *
 * Active Document Resolution & Multi-File Tab Synchronization Hook.
 * Resolves current route params (?file=...), active tabs, dirty document models,
 * deleted-doc tombstone / 404 URL fallback, and background symbol extraction.
 */

import { useEffect, useMemo, useCallback, useRef } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { pagesService } from '@/features/editor/sdk/pages.service';
import {
  sessionCoordinator,
  workspaceCoordinator,
  usePageStore,
  useWorkspaceStore,
  DEFAULT_MAIN_FILE,
  syncShallowFileUrlParam,
} from '@/features/editor/core';
import { openWorkspaceTabWithSessionCleanup } from '@/features/editor/core/coordinator/workspace-file-index';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { getCanonicalSpaceId } from '@/shared/lib/space-scope';
import { editorBootstrapQuery, pageQuery, filesQuery } from './document.queries';
import { resolveAnchoredBootstrapFileId } from './bootstrap.queries';
import { extractProjectId, type Page, type PageFile } from '@/features/editor/domain/types/core.types';
import { getErrorCode, getErrorMessage, getErrorStatus } from '@/features/editor/domain/utils/type-guards';
import { lruDocumentCache } from '@/features/editor/domain/document/lru-document-cache';
import { latexSymbolsIndex } from '@/features/editor/domain/latex/latex-symbols-index';
import { latexDependencyGraph } from '@/features/editor/domain/latex/dependency-graph';
import { normalizeVirtualPath } from '@/features/editor/domain/document/document-naming';
import type { WorkspaceTab } from '@/features/editor/domain/workspace/editor-tab-pool.domain';

const EMPTY_PAGE_ARRAY: Page[] = [];
const EMPTY_FILE_ARRAY: PageFile[] = [];

function isDocumentNotFoundError(err: unknown): boolean {
  const status = getErrorStatus(err);
  if (status !== undefined && status !== 0) return status === 404;
  const code = getErrorCode(err);
  if (code === 'NOT_FOUND' || code === 'DOC_NOT_FOUND' || code === 'RESOURCE_NOT_FOUND') {
    return true;
  }
  return /^Document\s+\S+\s+not found$/i.test(getErrorMessage(err));
}

function syncWorkspaceTabs(
  scopes: Array<string | null | undefined>,
  tab: { id: string; title: string; path?: string; isDirty?: boolean; isPinned?: boolean },
  options: {
    onlyIfUninitialized?: boolean;
    openTab: (pid: string, t: Omit<WorkspaceTab, 'lastAccessedAt'>) => void;
    setActive: (pid: string, id: string) => void;
  },
): void {
  const seen = new Set<string>();
  const wsState = useWorkspaceStore.getState();

  for (const rawScope of scopes) {
    if (!rawScope || seen.has(rawScope)) continue;
    seen.add(rawScope);

    if (options.onlyIfUninitialized && wsState.tabsByProject[rawScope] !== undefined) {
      continue;
    }

    openWorkspaceTabWithSessionCleanup(
      rawScope,
      {
        id: tab.id,
        title: tab.title,
        path: tab.path ?? tab.title,
        isDirty: tab.isDirty ?? false,
        isPinned: tab.isPinned ?? true,
      },
      options.openTab,
    );

    if (useWorkspaceStore.getState().activeByProject[rawScope] !== tab.id) {
      options.setActive(rawScope, tab.id);
    }
  }
}

export function useActiveDocument() {
  const {
    id: rawId,
    spaceId: rawProjectId,
    pageId: rawPageId,
    draftId,
  } = useParams<{
    id?: string;
    projectId?: string;
    spaceId?: string;
    pageId?: string;
    draftId?: string;
  }>();

  const directPageId = rawPageId || rawId || draftId || '';
  const projectId = rawProjectId || undefined;
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const fileId = searchParams.get('file');

  const bootstrapTargetId = directPageId || projectId || '';
  const isProjectOnlyRoute = Boolean(!directPageId && projectId);
  const hasBootstrapClient =
    typeof pagesService.bootstrap?.getEditorBootstrap === 'function';

  const { user } = useAuth();
  const resolvedSpaceId = projectId || user?.id || getCanonicalSpaceId() || undefined;
  const bootstrapFileId = resolveAnchoredBootstrapFileId(bootstrapTargetId, fileId);

  const bootstrapQuery = useQuery({
    ...editorBootstrapQuery(queryClient, bootstrapTargetId, {
      fileId: bootstrapFileId,
      isProjectRoute: isProjectOnlyRoute,
      spaceId: resolvedSpaceId,
    }),
    enabled: Boolean(bootstrapTargetId) && hasBootstrapClient && Boolean(resolvedSpaceId),
  });
  const bootstrapData = bootstrapQuery.data ?? null;
  const bootstrapPending = Boolean(
    bootstrapTargetId &&
      hasBootstrapClient &&
      bootstrapQuery.isLoading &&
      !bootstrapData,
  );

  const { data: projectDocsData, isLoading: projectDocsLoading } = useQuery({
    queryKey: ['projects', projectId, 'docs'],
    queryFn: () => pagesService.docs.getProjectDocs(projectId!),
    enabled:
      Boolean(projectId && !directPageId) &&
      !bootstrapPending &&
      !bootstrapData?.workspace.rootDocId,
    staleTime: 30_000,
    gcTime: 5 * 60_000,
  });

  const projectDocs = projectDocsData ?? EMPTY_PAGE_ARRAY;
  const pageId =
    directPageId ||
    bootstrapData?.workspace.pageId ||
    bootstrapData?.workspace.rootDocId ||
    projectDocs[0]?.id ||
    '';

  const storeRootPageId = usePageStore((s) => s.rootPageId);
  const isStoreScopedToCurrentPage = Boolean(pageId && storeRootPageId === pageId);
  const storeActiveFilePage = usePageStore((s) => s.activeFilePage);
  const storeActiveFileId = storeActiveFilePage?.id ?? null;
  const scopedStoreActiveFileId = isStoreScopedToCurrentPage ? storeActiveFileId : null;
  const activeTabId = useWorkspaceStore((s) => {
    if (pageId) return s.activeByProject[pageId] ?? null;
    if (projectId) return s.activeByProject[projectId] ?? null;
    return null;
  });

  const rawResolvedFileId =
    fileId ||
    activeTabId ||
    (scopedStoreActiveFileId && scopedStoreActiveFileId !== pageId
      ? scopedStoreActiveFileId
      : null);
  const isRawFileTombstoned = Boolean(
    rawResolvedFileId && sessionCoordinator.isDocDeleted(rawResolvedFileId),
  );
  const resolvedFileId =
    (bootstrapData?.activeDoc.fallbackToRoot && rawResolvedFileId === fileId) ||
    isRawFileTombstoned
      ? null
      : rawResolvedFileId;

  const isMainFile =
    !resolvedFileId ||
    resolvedFileId === pageId ||
    resolvedFileId === `${pageId}-main` ||
    resolvedFileId === bootstrapData?.workspace.rootDocId;

  const { data: serverPage, isLoading: parentLoading } = useQuery({
    ...pageQuery(pageId || ''),
    enabled: Boolean(pageId) && !bootstrapPending && (isMainFile || !bootstrapData),
  });

  const { data: serverFilesData } = useQuery({
    ...filesQuery(pageId || ''),
    enabled: Boolean(pageId) && !bootstrapPending,
  });

  const bootstrapRootMetaPage = useMemo<Page | null>(() => {
    if (!bootstrapData) return null;
    const ws = bootstrapData.workspace;
    const resolvedRootProjectId = ws.spaceType === 'project' ? ws.spaceId : '';
    const rawStatus = bootstrapData.activeDoc.page.status;
    const safeStatus: Page['status'] =
      rawStatus === 'draft' || rawStatus === 'ready' || rawStatus === 'archived'
        ? rawStatus
        : 'ready';
    if (bootstrapData.activeDoc.id === ws.rootDocId) {
      return {
        ...bootstrapData.activeDoc.page,
        id: ws.rootDocId,
        title: ws.mainFilePath || bootstrapData.activeDoc.page.title,
        status: safeStatus,
        projectId: resolvedRootProjectId,
        mainFile: { id: ws.rootDocId, title: ws.mainFilePath || 'main.tex' },
        mainFileId: ws.rootDocId,
        rootPageId: ws.pageId || ws.rootDocId,
      } satisfies Page;
    }
    return {
      id: ws.rootDocId,
      title: ws.mainFilePath || 'main.tex',
      path: ws.mainFilePath,
        status: 'ready',
      projectId: resolvedRootProjectId,
      mainFile: { id: ws.rootDocId, title: ws.mainFilePath || 'main.tex' },
      mainFileId: ws.rootDocId,
      rootPageId: ws.pageId || ws.rootDocId,
    } satisfies Page;
  }, [bootstrapData]);

  const serverFiles = serverFilesData ?? EMPTY_FILE_ARRAY;
  const parentPage =
    serverPage || bootstrapRootMetaPage || (projectDocs.length > 0 ? projectDocs[0] : null);
  const childFiles = serverFiles;

  const parentProjectId =
    bootstrapData && bootstrapData.workspace.spaceType !== 'project'
      ? null
      : extractProjectId(parentPage?.projectId) ||
        (bootstrapData?.workspace.spaceType === 'project'
          ? bootstrapData.workspace.spaceId
          : null) ||
        null;
  const effectiveProjectId = projectId || parentProjectId || null;

  const mainId =
    typeof parentPage?.mainFile === 'string'
      ? parentPage.mainFile
      : (typeof parentPage?.mainFile === 'object' && parentPage.mainFile !== null
          ? parentPage.mainFile.id
          : undefined) || parentPage?.mainFileId;

  const isResolvedMain =
    isMainFile ||
    resolvedFileId === parentPage?.id ||
    Boolean(mainId && resolvedFileId === mainId);

  const activeFileId = !isResolvedMain && resolvedFileId ? resolvedFileId : null;
  const activeFileQuery = useQuery({
    ...pageQuery(activeFileId || ''),
    enabled:
      Boolean(activeFileId) &&
      !bootstrapPending &&
      !sessionCoordinator.isDocDeleted(activeFileId || ''),
  });
  const activeFileDoc = activeFileQuery.data;
  const fileLoading = activeFileQuery.isLoading;
  const isChildNotFound = Boolean(
    activeFileId &&
      parentPage &&
      activeFileQuery.isError &&
      isDocumentNotFoundError(activeFileQuery.error),
  );

  // Clear stale ?file=<deletedId> URL when bootstrap fell back, tombstone hit, or child 404'd
  useEffect(() => {
    if (
      (bootstrapData?.activeDoc.fallbackToRoot && fileId) ||
      (fileId && sessionCoordinator.isDocDeleted(fileId)) ||
      isChildNotFound
    ) {
      const staleId = activeFileId || fileId;
      if (staleId && isChildNotFound) {
        if (isDocumentNotFoundError(activeFileQuery.error)) {
          sessionCoordinator.markDocDeleted(staleId);
        }
        const ws = useWorkspaceStore.getState();
        for (const pId of Object.keys(ws.tabsByProject)) {
          ws.closeTab(pId, staleId);
        }
      }
      syncShallowFileUrlParam(null);
    }
  }, [
    bootstrapData?.activeDoc.fallbackToRoot,
    fileId,
    isChildNotFound,
    activeFileId,
    activeFileQuery.error,
  ]);

  const activeFile = useMemo(() => {
    if (!resolvedFileId || isResolvedMain || isChildNotFound) return undefined;
    if (sessionCoordinator.isDocDeleted(resolvedFileId)) return undefined;
    if (activeFileDoc) return activeFileDoc;
    const cached = lruDocumentCache.getModel(resolvedFileId);
    if (cached && typeof cached.content === 'string') {
      const meta = childFiles.find((f) => f.id === resolvedFileId || f.title === resolvedFileId);
      const nextTitle = meta?.title || cached.filePath || 'untitled.tex';
      const nextPath = cached.filePath || meta?.path || 'untitled.tex';
      if (
        isStoreScopedToCurrentPage &&
        storeActiveFilePage &&
        storeActiveFilePage.id === resolvedFileId &&
        storeActiveFilePage.title === nextTitle &&
        storeActiveFilePage.path === nextPath &&
        storeActiveFilePage.content === cached.content
      ) {
        return storeActiveFilePage;
      }
      return {
        id: resolvedFileId,
        title: nextTitle,
        path: nextPath,
        content: cached.content,
      };
    }
    const meta = childFiles.find((f) => f.id === resolvedFileId || f.title === resolvedFileId);
    if (meta && typeof meta.content === 'string' && meta.content.length > 0) return meta;
    if (
      isStoreScopedToCurrentPage &&
      storeActiveFilePage &&
      storeActiveFilePage.id === resolvedFileId
    ) {
      return storeActiveFilePage;
    }
    return undefined;
  }, [
    resolvedFileId,
    isResolvedMain,
    isChildNotFound,
    activeFileDoc,
    childFiles,
    isStoreScopedToCurrentPage,
    storeActiveFilePage,
  ]);

  useEffect(() => {
    if (
      activeFileDoc?.id &&
      typeof activeFileDoc.content === 'string' &&
      !sessionCoordinator.isDocDeleted(activeFileDoc.id) &&
      !lruDocumentCache.isDirty(activeFileDoc.id)
    ) {
      lruDocumentCache.registerModel(activeFileDoc.id, {
        content: activeFileDoc.content,
        filePath: activeFileDoc.path || activeFileDoc.title || 'untitled.tex',
        projectId: effectiveProjectId || pageId || undefined,
        ...(activeFileDoc.spaceId ? { spaceId: activeFileDoc.spaceId } : {}),
        ...(pageId ? { pageId } : {}),
        ...(typeof activeFileDoc.rev === 'number' ? { serverRev: activeFileDoc.rev } : {}),
        ...(activeFileDoc.hash !== undefined ? { hash: activeFileDoc.hash } : {}),
        ...(activeFileDoc.updatedAt ? { serverUpdatedAt: activeFileDoc.updatedAt } : {}),
        isAuthoritative: true,
      });
    }
  }, [activeFileDoc, effectiveProjectId, pageId]);

  useEffect(() => {
    if (
      parentPage?.id &&
      typeof parentPage.content === 'string' &&
      !sessionCoordinator.isDocDeleted(parentPage.id) &&
      !lruDocumentCache.isDirty(parentPage.id)
    ) {
      lruDocumentCache.registerModel(parentPage.id, {
        content: parentPage.content,
        filePath: parentPage.path || parentPage.title || 'main.tex',
        projectId: effectiveProjectId || pageId || undefined,
        ...(parentPage.spaceId ? { spaceId: parentPage.spaceId } : {}),
        ...(pageId ? { pageId } : {}),
        ...(typeof parentPage.rev === 'number' ? { serverRev: parentPage.rev } : {}),
        ...(parentPage.hash !== undefined ? { hash: parentPage.hash } : {}),
        ...(parentPage.updatedAt ? { serverUpdatedAt: parentPage.updatedAt } : {}),
        isAuthoritative: true,
      });
    }
  }, [parentPage, effectiveProjectId, pageId]);

  const setCurrentPage = usePageStore((s) => s.setCurrentPage);
  const setActiveFilePage = usePageStore((s) => s.setActiveFilePage);
  const setActiveDocId = usePageStore((s) => s.setActiveDocId);
  const setRootPageId = usePageStore((s) => s.setRootPageId);
  const setMainDocument = usePageStore((s) => s.setMainDocument);
  const setHierarchy = usePageStore((s) => s.setHierarchy);
  const activePageId = usePageStore((s) => s.activeDocId);

  const openTab = useWorkspaceStore((s) => s.openTab);
  const setActive = useWorkspaceStore((s) => s.setActiveTab);
  const hydratePageTabs = useWorkspaceStore((s) => s.hydratePageTabs);
  const hydratedPageScopeRef = useRef<string | null>(null);

  useEffect(() => {
    const hierarchySpaceId = bootstrapData?.workspace?.spaceId || '';
    const canonicalPageId = bootstrapData?.workspace?.pageId || pageId;
    if (hierarchySpaceId || effectiveProjectId || canonicalPageId) {
      setHierarchy({
        ...(hierarchySpaceId ? { spaceId: hierarchySpaceId } : {}),
        ...(effectiveProjectId ? { projectId: effectiveProjectId } : {}),
        ...(canonicalPageId ? { rootPageId: canonicalPageId } : {}),
      });
    }
    if (bootstrapData?.workspace) {
      const ws = bootstrapData.workspace;
      const normalizedWsMain = normalizeVirtualPath(ws.mainFilePath || '') || null;
      setMainDocument({ rootDocId: ws.rootDocId ?? null, mainFilePath: normalizedWsMain });
      latexDependencyGraph.setServerRootDoc(normalizedWsMain, ws.rootDocId ?? null);
    } else if (parentPage && !usePageStore.getState().mainFilePath) {
      const rawMainTitle =
        typeof parentPage.mainFile === 'object' && parentPage.mainFile
          ? (parentPage.mainFile as { title?: string }).title
          : parentPage.path || parentPage.title;
      const normalizedFallback = normalizeVirtualPath(rawMainTitle || '') || null;
      const resolvedFallbackId = mainId || parentPage.id || null;
      if (normalizedFallback) {
        setMainDocument({ rootDocId: resolvedFallbackId, mainFilePath: normalizedFallback });
        latexDependencyGraph.setServerRootDoc(normalizedFallback, resolvedFallbackId);
      }
    }
  }, [
    effectiveProjectId,
    pageId,
    bootstrapData?.workspace,
    parentPage,
    mainId,
    setHierarchy,
    setMainDocument,
  ]);

  useEffect(() => {
    if (!serverFiles && !parentPage) return;
    const allFiles: Array<{ id: string; title?: string; name?: string; path?: string; content?: unknown }> = [
      ...(serverFiles || []),
    ];
    if (parentPage && !allFiles.some((f) => f.id === parentPage.id)) {
      allFiles.unshift(parentPage);
    }
    if (allFiles.length > 0) {
      workspaceCoordinator.initProjectSymbols(allFiles, effectiveProjectId || pageId || undefined);
    }
    const targetSymbolScope = bootstrapData?.workspace.pageId || pageId || effectiveProjectId;
    if (targetSymbolScope) {
      if (bootstrapData?.symbols && !bootstrapData.degradedBranches.includes('symbols')) {
        latexSymbolsIndex.hydrateFromDto(bootstrapData.symbols, targetSymbolScope);
      } else if (!latexSymbolsIndex.hasHydratedProject(targetSymbolScope)) {
        latexSymbolsIndex.refreshFromServer(targetSymbolScope, 50);
      }
    }
  }, [serverFiles, parentPage, effectiveProjectId, pageId, bootstrapData]);

  useEffect(() => {
    if (!pageId || !parentPage) return;
    const scopeKey = `${pageId}:${parentPage.id}:${fileId || ''}`;
    if (hydratedPageScopeRef.current === scopeKey) return;
    hydratedPageScopeRef.current = scopeKey;

    const configuredMain = usePageStore.getState().mainFilePath || DEFAULT_MAIN_FILE;
    const resolvedTitle = (parentPage.title || '').trim() || configuredMain;
    const safeUrlFile =
      fileId && !sessionCoordinator.isDocDeleted(fileId) ? fileId : null;
    hydratePageTabs(pageId, {
      rootDocId: parentPage.id,
      rootTitle: resolvedTitle,
      urlFileId: safeUrlFile,
    });
  }, [pageId, parentPage, fileId, hydratePageTabs]);

  const effectiveIsMain = isResolvedMain || isChildNotFound;

  useEffect(() => {
    if (!parentPage) return;

    const pageStore = usePageStore.getState();
    if (pageStore.currentPage !== parentPage) setCurrentPage?.(parentPage);
    if (pageId && pageStore.rootPageId !== pageId) setRootPageId?.(pageId);

    if (effectiveIsMain) {
      if (pageStore.activeFilePage !== parentPage) setActiveFilePage?.(parentPage);
      if (pageStore.activeDocId !== parentPage.id) setActiveDocId?.(parentPage.id);

      const configuredMain = usePageStore.getState().mainFilePath || DEFAULT_MAIN_FILE;
      const resolvedTitle = (parentPage.title || '').trim() || configuredMain;
      syncWorkspaceTabs(
        [pageId || projectId],
        { id: parentPage.id, title: resolvedTitle },
        { onlyIfUninitialized: !isChildNotFound, openTab, setActive },
      );
    } else if (activeFile) {
      if (pageStore.activeFilePage !== activeFile) setActiveFilePage?.(activeFile);
      if (pageStore.activeDocId !== activeFile.id) setActiveDocId?.(activeFile.id);
      syncWorkspaceTabs(
        [pageId || projectId],
        { id: activeFile.id, title: activeFile.title, path: activeFile.path },
        { openTab, setActive },
      );
    }
  }, [
    effectiveIsMain,
    isChildNotFound,
    pageId,
    projectId,
    parentPage,
    activeFile,
    setCurrentPage,
    setActiveFilePage,
    setActiveDocId,
    setRootPageId,
    openTab,
    setActive,
  ]);

  const selectFile = useCallback(
    (targetFileId: string) => {
      const isTargetMain =
        targetFileId === pageId ||
        targetFileId === parentPage?.id ||
        (mainId && targetFileId === mainId);
      const targetTabId = isTargetMain ? pageId : targetFileId;
      const targetFile = isTargetMain
        ? parentPage
        : childFiles.find((f) => f.id === targetFileId || f.title === targetFileId);
      const configuredMain = usePageStore.getState().mainFilePath || DEFAULT_MAIN_FILE;
      const targetTitle = targetFile?.title || (isTargetMain ? configuredMain : targetFileId);

      syncWorkspaceTabs(
        [pageId || projectId],
        { id: targetTabId, title: targetTitle },
        { openTab, setActive },
      );
      syncShallowFileUrlParam(isTargetMain ? null : targetFileId);
    },
    [pageId, parentPage, mainId, childFiles, openTab, setActive, projectId],
  );

  const selectedAsset = usePageStore((s) => s.selectedAsset);
  const isAssetTab = activeTabId?.startsWith('asset:') || false;
  const activePage = effectiveIsMain ? parentPage : (activeFile || parentPage || null);
  const displayPage = isAssetTab ? null : activePage;

  const isDocumentLoading =
    bootstrapPending ||
    (Boolean(projectId && !directPageId) && projectDocsLoading) ||
    (parentLoading && !parentPage) ||
    (Boolean(activeFileId) && !activeFile && !isChildNotFound && fileLoading);

  return {
    parentPage,
    activePage,
    displayPage,
    childFiles,
    isLoading: isDocumentLoading,
    isChildLoading: fileLoading,
    selectFile,
    activePageId,
    pageId,
    fileId: effectiveIsMain ? null : resolvedFileId,
    isAssetTab,
    selectedAsset,
    projectId: effectiveProjectId,
    fallbackToRoot: Boolean(bootstrapData?.activeDoc.fallbackToRoot),
    degradedBranches: bootstrapData?.degradedBranches ?? [],
  };
}
