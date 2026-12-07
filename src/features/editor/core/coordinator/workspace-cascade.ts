/**
 * workspace-cascade.ts
 *
 * Workspace Path-Change Cascade & Root Delete Protection.
 * Delegates remote topology reconciliation and deleted-resource eviction to
 * `workspace-topology.reconciler.ts`.
 */

import { lruDocumentCache } from '@/features/editor/domain/document/lru-document-cache';
import {
  normalizeVirtualPath,
  isUnderVirtualFolder,
  parseVirtualFolderId,
  rewritePathPrefix,
} from '@/features/editor/domain/document/document-naming';
import { extractDocumentContentString } from '@/features/editor/domain/types/core.types';
import { asRecord, isRecord } from '@/features/editor/domain/utils/type-guards';
import { latexDependencyGraph } from '@/features/editor/domain/latex/dependency-graph';
import { latexSymbolsIndex } from '@/features/editor/domain/latex/latex-symbols-index';
import { editorCommandBus } from '../bus/command-bus';
import { useWorkspaceStore } from '../store/workspace.store';
import { usePageStore } from '../store/editor.store';
import { documentFacade } from './document.facade';
import { sessionCoordinator } from './session.coordinator';
import {
  findWorkspaceProjectItem,
  indexDocumentInWorkspace,
  type WorkspaceProjectItem,
} from './workspace-file-index';
import {
  executeEvictDeletedFileResources,
  executeReconcileRemoteFileTreeEvent,
  findPathAcrossOpenTabs,
  runWithLatexIndexBatch,
  type EvictDeletedTopologyOptions,
} from './workspace-topology.reconciler';

export {
  executeEvictDeletedFileResources,
  executeReconcileRemoteFileTreeEvent,
  type EvictDeletedTopologyOptions,
};

export function executeCascadePathChange(params: {
  effectiveProjectId: string;
  itemId: string;
  oldPath: string;
  newPath: string;
  projectFiles: WorkspaceProjectItem[];
  projectFilesByScope: Map<string, WorkspaceProjectItem[]>;
  updateTabTitleInStore: (projectId: string, itemId: string, newTitle: string) => void;
}): WorkspaceProjectItem[] {
  const {
    effectiveProjectId,
    itemId,
    oldPath,
    newPath,
    projectFiles,
    projectFilesByScope,
    updateTabTitleInStore,
  } = params;

  updateTabTitleInStore(effectiveProjectId, itemId, newPath);
  updateTabTitleInStore(effectiveProjectId, `asset:${itemId}`, newPath);

  const wsStore = useWorkspaceStore.getState();
  const resolvedOld =
    normalizeVirtualPath(oldPath) || findPathAcrossOpenTabs([itemId]);
  const oldPrefix = resolvedOld;
  const newPrefix = normalizeVirtualPath(newPath);

  if (oldPrefix && oldPrefix !== newPrefix) {
    const updatedScopes: Record<string, typeof wsStore.tabsByProject[string]> = {};
    let anyScopeChanged = false;
    for (const [pId, tabs] of Object.entries(wsStore.tabsByProject)) {
      let changed = false;
      const nextTabs = tabs.map((t) => {
        let nextTab = t;
        if (t.id === itemId || t.id === `asset:${itemId}`) {
          changed = true;
          nextTab = { ...nextTab, title: newPath, path: newPath };
        } else {
          if (t.path) {
            const rewrittenPath = rewritePathPrefix(t.path, oldPrefix, newPrefix);
            if (rewrittenPath !== null) {
              changed = true;
              nextTab = { ...nextTab, path: rewrittenPath };
            }
          }
          if (t.title) {
            const rewrittenTitle = rewritePathPrefix(t.title, oldPrefix, newPrefix);
            if (rewrittenTitle !== null) {
              changed = true;
              nextTab = { ...nextTab, title: rewrittenTitle };
            }
          }
        }
        if (nextTab !== t) {
          Object.defineProperty(nextTab, 'isDirty', {
            get: () => lruDocumentCache.isDirty(t.id),
            enumerable: true,
            configurable: true,
          });
        }
        return nextTab;
      });
      if (changed) {
        updatedScopes[pId] = nextTabs;
        anyScopeChanged = true;
      }
    }
    if (anyScopeChanged) {
      useWorkspaceStore.setState((s) => ({
        tabsByProject: { ...s.tabsByProject, ...updatedScopes },
      }));
    }
  }

  const pageStore = usePageStore.getState();
  if (pageStore.activeFilePage?.id === itemId) {
    pageStore.setActiveFilePage({
      ...pageStore.activeFilePage,
      title: newPath,
      path: newPath,
    });
  } else if (oldPrefix && (pageStore.activeFilePage?.path || pageStore.activeFilePage?.title)) {
    const activePath = pageStore.activeFilePage.path || pageStore.activeFilePage.title || '';
    const rewrittenActiveTitle = rewritePathPrefix(activePath, oldPrefix, newPrefix);
    if (rewrittenActiveTitle !== null) {
      pageStore.setActiveFilePage({
        ...pageStore.activeFilePage,
        title: rewrittenActiveTitle,
        path: rewrittenActiveTitle,
      });
    }
  }
  if (pageStore.currentPage?.id === itemId) {
    pageStore.setCurrentPage((prev) => (prev ? { ...prev, title: newPath, path: newPath } : prev));
  }

  const matchedRootItem = findWorkspaceProjectItem(
    projectFiles,
    projectFilesByScope,
    itemId,
    effectiveProjectId || undefined,
  );
  const currentMainPath = pageStore.mainFilePath ? normalizeVirtualPath(pageStore.mainFilePath) : '';
  const isRootItem =
    Boolean(
      pageStore.rootDocId &&
        (pageStore.rootDocId === itemId || matchedRootItem?.docId === pageStore.rootDocId),
    ) || Boolean(oldPrefix && currentMainPath && currentMainPath === oldPrefix);

  if (isRootItem) {
    const nextMainPath = newPrefix || normalizeVirtualPath(newPath) || newPath;
    if (nextMainPath) {
      pageStore.setMainFilePath(nextMainPath);
      latexDependencyGraph.setServerRootDoc(nextMainPath, pageStore.rootDocId);
    }
  } else if (oldPrefix && currentMainPath) {
    const rewrittenMain = rewritePathPrefix(currentMainPath, oldPrefix, newPrefix);
    if (rewrittenMain !== null) {
      pageStore.setMainFilePath(rewrittenMain);
      latexDependencyGraph.setServerRootDoc(rewrittenMain, pageStore.rootDocId);
    }
  }

  if (pageStore.selectedAsset) {
    const asset = pageStore.selectedAsset;
    const rewrittenAssetPath = oldPrefix
      ? rewritePathPrefix(asset.filename || '', oldPrefix, newPrefix)
      : null;
    if (asset.id === itemId || rewrittenAssetPath !== null) {
      pageStore.setSelectedAsset({
        ...asset,
        filename: asset.id === itemId ? newPath : (rewrittenAssetPath ?? asset.filename),
      });
    }
  }

  const cachedModel = lruDocumentCache.getModel(itemId);
  lruDocumentCache.renameFile(itemId, newPath);
  const cascadedDescendants = oldPrefix
    ? lruDocumentCache.renameFolderPrefix(oldPrefix, newPrefix)
    : [];
  const cascadedIds = new Set(cascadedDescendants.map((d) => d.fileId));
  const unopenedDescendants: Array<{
    ids: string[];
    oldPath: string;
    newPath: string;
    content: string;
  }> = [];

  const rewriteFileEntry = (
    f: WorkspaceProjectItem,
    collectUnopened: boolean,
  ): WorkspaceProjectItem => {
    if (f.id === itemId || f.nodeId === itemId || f.docId === itemId) {
      return { ...f, title: newPath, path: newPath };
    }
    if (oldPrefix) {
      const oldFPath = f.path || f.title || f.name || '';
      const rewrittenFPath = rewritePathPrefix(oldFPath, oldPrefix, newPrefix);
      if (rewrittenFPath !== null) {
        const candidateIds = [f.id, f.nodeId, f.docId].filter(
          (x): x is string => typeof x === 'string' && x.length > 0,
        );
        if (collectUnopened && !f.isFolder && !candidateIds.some((id) => cascadedIds.has(id))) {
          unopenedDescendants.push({
            ids: candidateIds,
            oldPath: oldFPath,
            newPath: rewrittenFPath,
            content: extractDocumentContentString(f.content),
          });
        }
        return { ...f, title: rewrittenFPath, path: rewrittenFPath };
      }
    }
    return f;
  };

  let updatedProjectFiles = projectFiles;
  if (projectFiles.length > 0) {
    updatedProjectFiles = projectFiles.map((f) => rewriteFileEntry(f, true));
    if (effectiveProjectId) {
      projectFilesByScope.set(effectiveProjectId, updatedProjectFiles);
    }
    documentFacade.hydrateServerProjectFiles(effectiveProjectId, updatedProjectFiles);
  }
  for (const [scopeKey, scopedList] of projectFilesByScope.entries()) {
    if (scopeKey === effectiveProjectId) continue;
    const rewrittenScoped = scopedList.map((f) => rewriteFileEntry(f, updatedProjectFiles.length === 0));
    projectFilesByScope.set(scopeKey, rewrittenScoped);
    documentFacade.hydrateServerProjectFiles(scopeKey, rewrittenScoped);
  }

  editorCommandBus.dispatch({ type: 'diagnostics:rename-path', oldPath: oldPrefix || oldPath, newPath });
  for (const desc of cascadedDescendants) {
    editorCommandBus.dispatch({
      type: 'diagnostics:rename-path',
      oldPath: desc.oldPath,
      newPath: desc.newPath,
    });
  }
  for (const desc of unopenedDescendants) {
    editorCommandBus.dispatch({
      type: 'diagnostics:rename-path',
      oldPath: desc.oldPath,
      newPath: desc.newPath,
    });
  }

  runWithLatexIndexBatch(() => {
    const batchToIndex: Array<{ fileId: string; filePath: string; content: string }> = [];

    latexDependencyGraph.removeFileNode(oldPrefix || oldPath);
    latexSymbolsIndex.removeFile(itemId, oldPrefix || oldPath);
    const contentToIndex = cachedModel?.content || documentFacade.getDocumentContent(itemId);
    if (contentToIndex) {
      latexDependencyGraph.parseAndRegister(newPath, contentToIndex, itemId);
      batchToIndex.push({ fileId: itemId, filePath: newPath, content: contentToIndex });
    }
    for (const desc of cascadedDescendants) {
      latexDependencyGraph.removeFileNode(desc.oldPath);
      latexSymbolsIndex.removeFile(desc.fileId, desc.oldPath);
      if (desc.content) {
        latexDependencyGraph.parseAndRegister(desc.newPath, desc.content, desc.fileId);
        batchToIndex.push({ fileId: desc.fileId, filePath: desc.newPath, content: desc.content });
      }
    }
    for (const desc of unopenedDescendants) {
      latexDependencyGraph.removeFileNode(desc.oldPath);
      for (const fid of desc.ids) {
        latexSymbolsIndex.removeFile(fid, desc.oldPath);
      }
      if (desc.content && desc.ids[0]) {
        latexDependencyGraph.parseAndRegister(desc.newPath, desc.content, desc.ids[0]);
        batchToIndex.push({ fileId: desc.ids[0], filePath: desc.newPath, content: desc.content });
      }
    }

    if (batchToIndex.length > 0) {
      latexSymbolsIndex.indexFilesBatch(batchToIndex);
    }
  });

  return updatedProjectFiles;
}

export function isRootFileProtectedFromDelete(
  fileId: string,
  fileObj: WorkspaceProjectItem | undefined,
  projectFiles: WorkspaceProjectItem[],
): { isRootProtected: boolean; folderPrefix: string } {
  const storeRootDocId =
    typeof usePageStore?.getState === 'function' ? usePageStore.getState().rootDocId : null;
  const folderPrefix = fileObj?.isFolder
    ? normalizeVirtualPath(fileObj.path || fileObj.title || fileObj.name || '')
    : '';
  const isRootProtected =
    Boolean(fileObj?.isRootDoc) ||
    Boolean(
      storeRootDocId &&
        (fileId === storeRootDocId || fileObj?.docId === storeRootDocId),
    ) ||
    Boolean(
      fileObj?.isFolder &&
        folderPrefix &&
        projectFiles.some((pf) => {
          const p = pf.path || pf.title || pf.name || '';
          const matchesRoot =
            Boolean(pf.isRootDoc) ||
            Boolean(storeRootDocId && (pf.id === storeRootDocId || pf.docId === storeRootDocId));
          return matchesRoot && isUnderVirtualFolder(p, folderPrefix);
        }),
    );

  return { isRootProtected, folderPrefix };
}

export function pauseAutoSaveTimersBeforeDelete(
  fileId: string,
  fileObj: WorkspaceProjectItem | undefined,
  folderPrefix: string,
): string[] {
  const pausedTimerIds: string[] = [];
  const timerCandidates = new Set<string>([fileId]);
  if (fileObj?.docId) timerCandidates.add(fileObj.docId);
  if (folderPrefix) {
    for (const m of lruDocumentCache.getAllModels()) {
      if (isUnderVirtualFolder(m.filePath, folderPrefix)) timerCandidates.add(m.fileId);
    }
  }
  for (const cid of timerCandidates) {
    if (sessionCoordinator.cancelPendingAutoSave(cid)) pausedTimerIds.push(cid);
  }
  return pausedTimerIds;
}

export function resolveFolderHierarchyTarget(
  targetFolderId: string | null | undefined,
  projectFiles: WorkspaceProjectItem[],
  findProjectItem: (id: string) => WorkspaceProjectItem | undefined,
): { id: string | null; path: string } {
  if (!targetFolderId) return { id: null, path: '' };
  const virtualFolderPath = parseVirtualFolderId(targetFolderId);
  if (virtualFolderPath === null) {
    const folderObj = findProjectItem(targetFolderId);
    const path = normalizeVirtualPath(folderObj?.path || folderObj?.title || folderObj?.name || '');
    return { id: targetFolderId, path };
  }
  const existingFolder = projectFiles.find((pf) => {
    const pfPath = normalizeVirtualPath(pf.path || pf.title || pf.name || '');
    return pfPath === virtualFolderPath && !pf.id.startsWith('folder:');
  });
  if (existingFolder?.id) {
    return { id: existingFolder.nodeId || existingFolder.id, path: virtualFolderPath };
  }
  return { id: null, path: virtualFolderPath };
}

export function applyRootDocFlagToWorkspaceLists(params: {
  fileId: string;
  resolvedDocId: string;
  effectiveProjectId: string;
  projectFiles: WorkspaceProjectItem[];
  projectFilesByScope: Map<string, WorkspaceProjectItem[]>;
}): WorkspaceProjectItem[] {
  const { fileId, resolvedDocId, effectiveProjectId, projectFiles, projectFilesByScope } = params;
  const isMatchingRoot = (pf: WorkspaceProjectItem) =>
    pf.id === fileId ||
    pf.nodeId === fileId ||
    pf.docId === fileId ||
    pf.id === resolvedDocId ||
    pf.docId === resolvedDocId;

  const nextFiles =
    projectFiles.length > 0
      ? projectFiles.map((pf) => ({ ...pf, isRootDoc: isMatchingRoot(pf) }))
      : projectFiles;
  const scopedFiles = projectFilesByScope.get(effectiveProjectId);
  if (scopedFiles && scopedFiles.length > 0) {
    projectFilesByScope.set(
      effectiveProjectId,
      scopedFiles.map((pf) => ({ ...pf, isRootDoc: isMatchingRoot(pf) })),
    );
  }
  return nextFiles;
}

export interface RestoredWorkspacePagePayload {
  id?: string;
  title?: string;
  name?: string;
  content?: unknown;
  projectId?: string;
}

export function applyRestoredFileToWorkspace(
  fileId: string,
  effectiveProjectId: string | null | undefined,
  rawRes: unknown,
): void {
  const outer = asRecord(rawRes);
  const candidate =
    (isRecord(outer?.page) ? outer.page : null) ??
    (isRecord(outer?.data) ? outer.data : null) ??
    outer;
  sessionCoordinator.unmarkDocDeleted(fileId);
  if (candidate) {
    const pageId = typeof candidate.id === 'string' ? candidate.id : undefined;
    const projId = typeof candidate.projectId === 'string' ? candidate.projectId : undefined;
    const title =
      (typeof candidate.title === 'string' && candidate.title) ||
      (typeof candidate.name === 'string' && candidate.name) ||
      'restored.tex';
    if (pageId) sessionCoordinator.unmarkDocDeleted(pageId);
    indexDocumentInWorkspace(
      projId || effectiveProjectId || '',
      pageId || fileId,
      title,
      typeof candidate.content === 'string' ? candidate.content : '',
    );
  }
  editorCommandBus.dispatch({
    type: 'filetree:updated',
    payload: { action: 'restore', fileId, page: candidate },
  });
}
