/**
 * workspace-file-index.ts
 *
 * Workspace Project File Index, Lookup, Tab Eviction Cleanup, Structure Sync & Symbol Indexing Helpers.
 */

import type { StructureNodeDto } from '@/features/editor/sdk/pages/types';
import { pagesService } from '@/features/editor/sdk/pages.service';
import type {
  WorkspaceNotificationPort,
  WorkspaceServicePort,
  WorkspaceStorePort,
} from '@/features/editor/domain/workspace/workspace-service-port';
import type { WorkspaceTab } from '@/features/editor/domain/workspace/editor-tab-pool.domain';
import { syncShallowFileUrlParam } from '@/features/editor/domain/constants/editor.constants';
import { toast } from 'sonner';
import { lruDocumentCache } from '@/features/editor/domain/document/lru-document-cache';
import { normalizeVirtualPath } from '@/features/editor/domain/document/document-naming';
import { extractDocumentContentString } from '@/features/editor/domain/types/core.types';
import { latexDependencyGraph } from '@/features/editor/domain/latex/dependency-graph';
import { latexSymbolsIndex } from '@/features/editor/domain/latex/latex-symbols-index';
import { editorCommandBus } from '../bus/command-bus';
import { usePageStore } from '../store/editor.store';
import { useWorkspaceStore } from '../store/workspace.store';
import { documentFacade } from './document.facade';
import { sessionCoordinator } from './session.coordinator';

function getCurrentUrlFileParam(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return new URLSearchParams(window.location.search).get('file');
  } catch (_err) {
    // Ignore URL parsing errors in non-browser test environments
    return null;
  }
}

/**
 * Opens a workspace tab while deterministically invoking `sessionCoordinator.closeTab`
 * for any overflow tab evicted by `MAX_EDITOR_TABS` or preview-tab replacement.
 */
export function openWorkspaceTabWithSessionCleanup(
  scopeId: string,
  tab: Omit<WorkspaceTab, 'lastAccessedAt'>,
  openTabFn: (pid: string, t: Omit<WorkspaceTab, 'lastAccessedAt'>) => void =
    useWorkspaceStore.getState().openTab,
): void {
  if (!scopeId) return;
  const prevTabIds = (useWorkspaceStore.getState().tabsByProject[scopeId] ?? []).map((t) => t.id);
  openTabFn(scopeId, tab);
  const afterTabIds = new Set(
    (useWorkspaceStore.getState().tabsByProject[scopeId] ?? []).map((t) => t.id),
  );
  for (const prevId of prevTabIds) {
    if (prevId !== tab.id && !afterTabIds.has(prevId)) {
      sessionCoordinator.closeTab(prevId);
    }
  }
}

export const defaultWorkspaceServicePort: WorkspaceServicePort = {
  createNode: (projectId, data) => pagesService.structure.createNode(projectId, data),
  renameNode: (projectId, itemId, data) => pagesService.structure.renameNode(projectId, itemId, data),
  deleteNode: (projectId, fileId) => pagesService.structure.deleteNode(projectId, fileId),
  moveNode: (projectId, itemId, data) => pagesService.structure.moveNode(projectId, itemId, data),
  restoreFile: (fileId) => pagesService.docs.restore(fileId),
  setRootDoc: (projectId, fileId) => pagesService.structure.setRootDoc(projectId, fileId),
};

export const defaultWorkspaceNotificationPort: WorkspaceNotificationPort = {
  notifySuccess: (message, id) => {
    toast.success(message, id ? { id } : undefined);
  },
  notifyError: (message, id) => {
    toast.error(message, id ? { id } : undefined);
  },
};

export const defaultWorkspaceStorePort: WorkspaceStorePort = {
  getActiveProjectId: () => {
    const state = usePageStore.getState();
    return (
      state.rootPageId ||
      state.spaceId ||
      state.projectId ||
      state.currentPage?.id ||
      null
    );
  },
  closeTab: (fileId: string) => {
    const pageStore = usePageStore.getState();
    const wsBefore = useWorkspaceStore.getState();
    const activeScope =
      pageStore.rootPageId ||
      pageStore.spaceId ||
      pageStore.projectId ||
      pageStore.currentPage?.id ||
      Object.keys(wsBefore.tabsByProject)[0] ||
      null;

    const urlFileParam = getCurrentUrlFileParam();
    const wasActiveInScope =
      Boolean(activeScope && wsBefore.activeByProject[activeScope] === fileId) ||
      pageStore.activeFilePage?.id === fileId ||
      urlFileParam === fileId;

    if (wsBefore.secondaryFileId === fileId) {
      wsBefore.setSecondaryFileId(null);
    }
    for (const [projId, tabs] of Object.entries(wsBefore.tabsByProject)) {
      if (tabs.some((t) => t.id === fileId)) {
        wsBefore.closeTab(projId, fileId);
      }
    }

    if (wasActiveInScope) {
      const wsAfter = useWorkspaceStore.getState();
      const parentPage = pageStore.currentPage;
      const nextActiveTabId =
        (activeScope ? wsAfter.activeByProject[activeScope] : null) ??
        (parentPage && parentPage.id !== fileId ? parentPage.id : null);

      const isFallbackRoot =
        !nextActiveTabId ||
        nextActiveTabId === parentPage?.id ||
        nextActiveTabId === activeScope ||
        (activeScope ? nextActiveTabId === `${activeScope}-main` : false) ||
        nextActiveTabId === pageStore.rootDocId;

      if (isFallbackRoot) {
        pageStore.setActiveFilePage(parentPage && parentPage.id !== fileId ? parentPage : null);
        if (parentPage && parentPage.id !== fileId) {
          pageStore.setActiveDocId(parentPage.id);
        }
        syncShallowFileUrlParam(null);
      } else {
        const nextTab = activeScope
          ? wsAfter.tabsByProject[activeScope]?.find((t) => t.id === nextActiveTabId)
          : undefined;
        const cachedNext = lruDocumentCache.getModel(nextActiveTabId);
        pageStore.setActiveFilePage({
          id: nextActiveTabId,
          title: nextTab?.title || cachedNext?.filePath || nextActiveTabId,
          path: nextTab?.path || cachedNext?.filePath || nextTab?.title || nextActiveTabId,
          content: cachedNext?.content ?? '',
        });
        pageStore.setActiveDocId(nextActiveTabId);
        syncShallowFileUrlParam(nextActiveTabId);
      }
    }
  },
  updateTabTitle: (projectId: string, itemId: string, newTitle: string) => {
    const wsStore = useWorkspaceStore.getState();
    for (const projId of Object.keys(wsStore.tabsByProject)) {
      wsStore.updateTabTitle(projId, itemId, newTitle);
    }
    if (projectId && !wsStore.tabsByProject[projectId]) {
      wsStore.updateTabTitle(projectId, itemId, newTitle);
    }
  },
  setMainFile: (filePath: string, rootDocId?: string | null) => {
    const cleanPath = normalizeVirtualPath(filePath) || filePath;
    const pageStore = usePageStore.getState();
    pageStore.setMainDocument({
      mainFilePath: cleanPath || null,
      ...(rootDocId !== undefined ? { rootDocId } : {}),
    });
    const effectiveRootDocId =
      rootDocId !== undefined ? rootDocId : usePageStore.getState().rootDocId;
    latexDependencyGraph.setServerRootDoc(cleanPath || null, effectiveRootDocId);
  },
};

export type CreatedFileNode = Partial<StructureNodeDto> & {
  id: string;
  name?: string;
  docId?: string | null;
  fileId?: string | null;
  title?: string;
  content?: string;
  path?: string;
};

export type WorkspaceProjectItem = {
  id: string;
  nodeId?: string;
  docId?: string | null;
  fileId?: string | null;
  pageId?: string | null;
  projectId?: string | null;
  isFolder?: boolean;
  isRootDoc?: boolean;
  nodeType?: 'FOLDER' | 'DOC' | 'FILE';
  title?: string;
  name?: string;
  path?: string;
  content?: unknown;
};

export interface WorkspaceStructureSyncItem {
  id: string;
  nodeId?: string;
  pageId?: string | null;
  projectId?: string | null;
  docId?: string | null;
  fileId?: string | null;
  filename?: string;
  path?: string;
  isFolder?: boolean;
  isRootDoc?: boolean;
  nodeType?: 'FOLDER' | 'DOC' | 'FILE';
}

function matchesProjectItem(f: WorkspaceProjectItem, itemId: string): boolean {
  return f.id === itemId || f.nodeId === itemId || f.docId === itemId || f.fileId === itemId;
}

export function findWorkspaceProjectItem(
  projectFiles: WorkspaceProjectItem[],
  projectFilesByScope: Map<string, WorkspaceProjectItem[]>,
  itemId: string,
  scopeKey?: string,
): WorkspaceProjectItem | undefined {
  if (scopeKey) {
    const scoped = projectFilesByScope.get(scopeKey)?.find((f) => matchesProjectItem(f, itemId));
    if (scoped) return scoped;
  }
  const direct = projectFiles.find((f) => matchesProjectItem(f, itemId));
  if (direct) return direct;
  for (const list of projectFilesByScope.values()) {
    const found = list.find((f) => matchesProjectItem(f, itemId));
    if (found) return found;
  }
  return undefined;
}

export function resolveWorkspaceDocId(
  projectFiles: WorkspaceProjectItem[],
  projectFilesByScope: Map<string, WorkspaceProjectItem[]>,
  itemIdOrPath: string,
  scopeKey?: string,
): string {
  const cleanTarget = normalizeVirtualPath(itemIdOrPath);
  const searchPool = [
    ...(scopeKey ? (projectFilesByScope.get(scopeKey) ?? []) : []),
    ...projectFiles,
  ];
  const matched = searchPool.find(
    (f) =>
      matchesProjectItem(f, itemIdOrPath) ||
      (cleanTarget &&
        normalizeVirtualPath(f.path || f.title || f.name || '') === cleanTarget),
  );
  return matched?.docId || matched?.id || itemIdOrPath;
}

export function indexDocumentInWorkspace(
  projectId: string,
  fileId: string,
  filePath: string,
  content: string,
): void {
  lruDocumentCache.warm(fileId, {
    filePath,
    content,
    projectId,
  });
  if (content) {
    latexDependencyGraph.parseAndRegister(filePath, content, fileId);
    latexSymbolsIndex.indexFile(fileId, filePath, content);
  }
}

export function runInitProjectSymbols(state: {
  files: WorkspaceProjectItem[];
  projectFiles: WorkspaceProjectItem[];
  projectFilesByScope: Map<string, WorkspaceProjectItem[]>;
  lastIndexedProjectKey: string;
  lastIndexedFingerprint: string;
  projectKey: string;
}): {
  skipped: boolean;
  projectFiles: WorkspaceProjectItem[];
  lastIndexedProjectKey: string;
  lastIndexedFingerprint: string;
} {
  const { files, projectFiles, projectFilesByScope, lastIndexedProjectKey, lastIndexedFingerprint, projectKey } =
    state;
  const fnv1a = (input: string): string => {
    let hash = 0x811c9dc5;
    for (let i = 0; i < input.length; i++) {
      hash ^= input.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
    return (hash >>> 0).toString(36);
  };

  const fingerprint = `${projectKey}::${files
    .map((f) => {
      const path = f.path || f.title || f.name || f.id;
      const content = extractDocumentContentString(f.content);
      return `${f.id}:${path}:${content.length}:${fnv1a(content)}`;
    })
    .join('|')}`;

  if (fingerprint === lastIndexedFingerprint && projectFiles.length >= files.length) {
    return {
      skipped: true,
      projectFiles,
      lastIndexedProjectKey,
      lastIndexedFingerprint,
    };
  }

  const projectChanged = lastIndexedProjectKey !== '' && lastIndexedProjectKey !== projectKey;
  const activePageTargetId =
    (typeof usePageStore?.getState === 'function' ? usePageStore.getState().rootPageId : null) || '';
  const candidatePools = [
    ...(projectFilesByScope.get(projectKey) ?? []),
    ...(activePageTargetId && activePageTargetId !== projectKey
      ? (projectFilesByScope.get(activePageTargetId) ?? [])
      : []),
    ...(projectChanged ? [] : projectFiles),
  ];
  const preservedMap = new Map<string, WorkspaceProjectItem>();
  for (const pf of candidatePools) {
    if (!(pf.isFolder || pf.fileId || pf.nodeType === 'FOLDER' || pf.nodeType === 'FILE')) continue;
    if (
      !pf.pageId ||
      pf.pageId === projectKey ||
      (activePageTargetId && pf.pageId === activePageTargetId)
    ) {
      preservedMap.set(pf.id, pf);
    }
  }
  const preservedStructureRecords = Array.from(preservedMap.values());
  const scopedExisting =
    projectFilesByScope.get(projectKey) ?? (projectChanged ? [] : projectFiles);
  const existingById = new Map(scopedExisting.map((pf) => [pf.id, pf]));
  const mergedDocs = files.map((f) => {
    const prior = existingById.get(f.id);
    return prior
      ? {
          ...prior,
          ...f,
          pageId: f.pageId ?? prior.pageId ?? projectKey,
          nodeId: f.nodeId ?? prior.nodeId,
          docId: f.docId ?? prior.docId ?? f.id,
        }
      : {
          ...f,
          pageId: f.pageId ?? projectKey,
        };
  });
  const mergedDocIds = new Set(mergedDocs.map((d) => d.id));
  const nextProjectFiles = [
    ...mergedDocs,
    ...preservedStructureRecords.filter((r) => !mergedDocIds.has(r.id)),
  ];
  projectFilesByScope.set(projectKey, nextProjectFiles);

  latexSymbolsIndex.clear();
  latexDependencyGraph.clear();
  const pageState = typeof usePageStore?.getState === 'function' ? usePageStore.getState() : null;
  const fallbackRootItem = nextProjectFiles.find((f) => f.isRootDoc);
  const serverRootPath =
    pageState?.mainFilePath ||
    normalizeVirtualPath(
      fallbackRootItem?.path || fallbackRootItem?.title || fallbackRootItem?.name || '',
    ) ||
    null;
  const serverRootId =
    pageState?.rootDocId || fallbackRootItem?.docId || fallbackRootItem?.id || null;
  if (serverRootPath || serverRootId) {
    latexDependencyGraph.setServerRootDoc(serverRootPath, serverRootId);
  }
  if (projectChanged) {
    editorCommandBus.dispatch({ type: 'diagnostics:clear' });
  }
  documentFacade.hydrateServerProjectFiles(projectKey, nextProjectFiles);

  return {
    skipped: false,
    projectFiles: nextProjectFiles,
    lastIndexedProjectKey: projectKey,
    lastIndexedFingerprint: fingerprint,
  };
}

export function mergeWorkspaceStructureItems(state: {
  items: WorkspaceStructureSyncItem[];
  projectFiles: WorkspaceProjectItem[];
  projectFilesByScope: Map<string, WorkspaceProjectItem[]>;
  lastIndexedProjectKey: string;
  lastIndexedFingerprint: string;
  activeScope: string;
}): {
  projectFiles: WorkspaceProjectItem[];
  lastIndexedProjectKey: string;
  lastIndexedFingerprint: string;
} {
  const { items, projectFiles, projectFilesByScope, lastIndexedProjectKey, lastIndexedFingerprint, activeScope } =
    state;
  const scopeSwitched =
    lastIndexedProjectKey !== '' &&
    activeScope !== 'default' &&
    lastIndexedProjectKey !== activeScope;

  const nextLastIndexedProjectKey = scopeSwitched ? activeScope : lastIndexedProjectKey;
  const nextLastIndexedFingerprint = scopeSwitched ? '' : lastIndexedFingerprint;

  const baseList = scopeSwitched
    ? (projectFilesByScope.get(activeScope) ?? [])
    : projectFiles.filter((pf) => !pf.pageId || pf.pageId === activeScope);

  const byId = new Map<string, WorkspaceProjectItem>();
  for (const existing of baseList) {
    byId.set(existing.id, existing);
  }
  for (const item of items) {
    const cleanPath = normalizeVirtualPath(item.path || item.filename || '');
    const primaryId = item.docId || item.id;
    const existing = byId.get(primaryId) || byId.get(item.id);
    byId.set(primaryId, {
      ...existing,
      id: primaryId,
      nodeId: item.nodeId || item.id,
      pageId: item.pageId ?? existing?.pageId ?? activeScope,
      projectId: item.projectId ?? existing?.projectId ?? null,
      docId: item.docId ?? existing?.docId ?? null,
      fileId: item.fileId ?? existing?.fileId ?? null,
      isFolder: Boolean(item.isFolder),
      isRootDoc: item.isRootDoc ?? existing?.isRootDoc,
      nodeType: item.nodeType ?? existing?.nodeType,
      name: item.filename || existing?.name || cleanPath,
      title: cleanPath || existing?.title || item.filename,
      path: cleanPath || existing?.path || item.filename,
    });
  }
  const nextProjectFiles = Array.from(byId.values());
  if (activeScope) {
    projectFilesByScope.set(activeScope, nextProjectFiles);
  }
  return {
    projectFiles: nextProjectFiles,
    lastIndexedProjectKey: nextLastIndexedProjectKey,
    lastIndexedFingerprint: nextLastIndexedFingerprint,
  };
}
