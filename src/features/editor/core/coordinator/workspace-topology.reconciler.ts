/**
 * workspace-topology.reconciler.ts
 *
 * Deterministic Remote & Local Workspace Topology Reconciler (Deep Module).
 *
 * Resolves file and folder renames, moves, and deletions deterministically across:
 * 1. Rich `fileTree:update` payloads (`{ docId, oldPath, path, isFolder, deletedDocIds }`)
 * 2. Resilient fallbacks across `tabsByProject`, `lruDocumentCache`, and `projectFiles`
 *    (even when `FilesTab` was never opened and container `FOLDER` nodes aren't indexed)
 * 3. Deleted-doc tombstones (`sessionCoordinator.markDocDeleted`) + Secondary Split Pane cleanup.
 */

import { assertNever } from '@/features/editor/domain/permissions/editing-capability.policy';
import { lruDocumentCache } from '@/features/editor/domain/document/lru-document-cache';
import { normalizeVirtualPath } from '@/features/editor/domain/document/document-naming';
import { latexDependencyGraph } from '@/features/editor/domain/latex/dependency-graph';
import { latexSymbolsIndex } from '@/features/editor/domain/latex/latex-symbols-index';
import { evictYjsProviderByDocId } from '@/features/editor/sdk/realtime';
import { editorCommandBus } from '../bus/command-bus';
import { sessionCoordinator } from './session.coordinator';
import { useWorkspaceStore } from '../store/workspace.store';
import { usePageStore } from '../store/editor.store';
import { documentFacade } from './document.facade';
import {
  findWorkspaceProjectItem,
  type WorkspaceProjectItem,
} from './workspace-file-index';

interface BatchMutable {
  withBatchMutation?: <R>(fn: () => R) => R;
  withBatchUpdate?: <R>(fn: () => R) => R;
}

export function runWithLatexIndexBatch<T>(fn: () => T): T {
  const sym = latexSymbolsIndex as typeof latexSymbolsIndex & BatchMutable;
  const dag = latexDependencyGraph as typeof latexDependencyGraph & BatchMutable;
  const runSymbols = (): T =>
    typeof sym.withBatchMutation === 'function' ? sym.withBatchMutation(fn) : fn();
  if (typeof dag.withBatchUpdate === 'function') {
    return dag.withBatchUpdate(runSymbols);
  }
  return typeof dag.withBatchMutation === 'function'
    ? dag.withBatchMutation(runSymbols)
    : runSymbols();
}

export function matchesPathOrFolderInSet(
  rawCandidatePath: string | null | undefined,
  targetPathSet: ReadonlySet<string>,
): boolean {
  if (targetPathSet.size === 0 || !rawCandidatePath) return false;
  const clean = normalizeVirtualPath(rawCandidatePath);
  if (!clean) return false;
  if (targetPathSet.has(clean)) return true;
  let slashIdx = clean.indexOf('/');
  while (slashIdx !== -1) {
    if (targetPathSet.has(clean.slice(0, slashIdx))) return true;
    slashIdx = clean.indexOf('/', slashIdx + 1);
  }
  return false;
}

interface RemoteNodeRecord {
  readonly id?: string;
  readonly nodeId?: string;
  readonly docId?: string | null;
  readonly fileId?: string | null;
  readonly name?: string;
  readonly title?: string;
  readonly path?: string;
  readonly oldPath?: string;
  readonly previousPath?: string;
  readonly type?: string;
  readonly isFolder?: boolean;
  readonly isRootDoc?: boolean;
  readonly deletedDocIds?: readonly unknown[];
}

export type NormalizedTopologyEvent =
  | {
      readonly kind: 'delete';
      readonly targetIds: readonly string[];
      readonly deletedDocIds: readonly string[];
      readonly explicitPath: string;
      readonly isFolder: boolean;
    }
  | {
      readonly kind: 'rename';
      readonly targetId: string;
      readonly candidateIds: readonly string[];
      readonly explicitOldPath: string;
      readonly newPath: string;
      readonly isFolder: boolean;
    }
  | {
      readonly kind: 'set-root';
      readonly rootPath: string;
      readonly rootDocId: string | null;
    }
  | { readonly kind: 'ignore' };

function asNonEmptyString(val: unknown): string {
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : '';
}

function collectNonEmptyStrings(values: readonly unknown[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of values) {
    const str = asNonEmptyString(v);
    if (str && !seen.has(str)) {
      seen.add(str);
      out.push(str);
    }
  }
  return out;
}

function extractNodeRecord(raw: unknown): RemoteNodeRecord | undefined {
  return raw && typeof raw === 'object' ? (raw as RemoteNodeRecord) : undefined;
}

export function normalizeRemoteFileTreeEvent(
  payload?: Record<string, unknown>,
): NormalizedTopologyEvent {
  if (!payload || typeof payload !== 'object' || payload.local === true) {
    return { kind: 'ignore' };
  }

  const action = asNonEmptyString(payload.action);
  const node = extractNodeRecord(payload.node) ?? extractNodeRecord(payload.file);

  if (action === 'delete') {
    const rawDeletedIds = Array.isArray(payload.deletedDocIds)
      ? payload.deletedDocIds
      : Array.isArray(node?.deletedDocIds)
        ? node.deletedDocIds
        : [];
    const deletedDocIds = collectNonEmptyStrings(rawDeletedIds);
    const targetIds = collectNonEmptyStrings([
      payload.fileId, payload.docId, payload.nodeId, payload.itemId,
      node?.docId, node?.id, node?.nodeId, node?.fileId, ...deletedDocIds,
    ]);
    const explicitPath = normalizeVirtualPath(
      asNonEmptyString(payload.oldPath) || asNonEmptyString(payload.path) ||
        asNonEmptyString(node?.oldPath) || asNonEmptyString(node?.path) ||
        asNonEmptyString(node?.title) || asNonEmptyString(node?.name),
    );
    const isFolder = Boolean(
      payload.isFolder === true || node?.isFolder === true ||
        payload.type === 'FOLDER' || node?.type === 'FOLDER',
    );
    if (targetIds.length === 0 && !explicitPath) return { kind: 'ignore' };
    return { kind: 'delete', targetIds, deletedDocIds, explicitPath, isFolder };
  }

  if (action === 'rename' || action === 'move') {
    const candidateIds = collectNonEmptyStrings([
      payload.docId, payload.itemId, payload.fileId, payload.nodeId,
      node?.docId, node?.id, node?.nodeId, node?.fileId,
    ]);
    const explicitOldPath = normalizeVirtualPath(
      asNonEmptyString(payload.oldPath) || asNonEmptyString(payload.oldName) ||
        asNonEmptyString(node?.oldPath) || asNonEmptyString(node?.previousPath),
    );
    const newPath = normalizeVirtualPath(
      asNonEmptyString(payload.path) || asNonEmptyString(payload.newPath) ||
        asNonEmptyString(payload.newName) || asNonEmptyString(node?.path) ||
        asNonEmptyString(node?.title) || asNonEmptyString(node?.name),
    );
    const isFolder = Boolean(
      payload.isFolder === true || node?.isFolder === true ||
        payload.type === 'FOLDER' || node?.type === 'FOLDER',
    );
    const targetId = candidateIds[0] || (explicitOldPath ? `folder:${explicitOldPath}` : '');
    if (!newPath || (!targetId && !explicitOldPath)) return { kind: 'ignore' };
    return { kind: 'rename', targetId, candidateIds, explicitOldPath, newPath, isFolder };
  }

  if (action === 'set-root') {
    const rootPath = normalizeVirtualPath(
      asNonEmptyString(payload.path) || asNonEmptyString(node?.path) ||
        asNonEmptyString(node?.title) || asNonEmptyString(node?.name),
    );
    const rootDocId =
      asNonEmptyString(payload.docId) || asNonEmptyString(node?.docId) ||
      asNonEmptyString(node?.id) || null;
    if (!rootPath) return { kind: 'ignore' };
    return { kind: 'set-root', rootPath, rootDocId };
  }

  return { kind: 'ignore' };
}

export function findPathAcrossOpenTabs(candidateIds: readonly string[]): string {
  if (candidateIds.length === 0) return '';
  const idSet = new Set<string>();
  for (const id of candidateIds) {
    idSet.add(id);
    idSet.add(`asset:${id}`);
  }
  const wsState = useWorkspaceStore.getState();
  for (const tabs of Object.values(wsState.tabsByProject)) {
    for (const tab of tabs ?? []) {
      if (idSet.has(tab.id)) {
        const clean = normalizeVirtualPath(tab.path || tab.title || '');
        if (clean) return clean;
      }
    }
  }
  return '';
}

function reconcileSecondarySplitPaneOnDelete(deletedIds: ReadonlySet<string>): void {
  const wsStore = useWorkspaceStore.getState();
  let secondaryWasDeleted = false;

  const matchesDeleted = (id: string | null | undefined): boolean => {
    if (!id) return false;
    if (deletedIds.has(id)) return true;
    return id.startsWith('asset:') && deletedIds.has(id.slice('asset:'.length));
  };

  if (matchesDeleted(wsStore.secondaryFileId)) {
    secondaryWasDeleted = true;
    wsStore.setSecondaryFileId(null);
  }

  for (const [pId, secId] of Object.entries(wsStore.secondaryActiveByProject)) {
    if (matchesDeleted(secId)) {
      secondaryWasDeleted = true;
      wsStore.setSecondaryActiveTab(pId, null);
    }
  }

  if (secondaryWasDeleted && wsStore.editorSplitMode !== 'none') {
    const latest = useWorkspaceStore.getState();
    const hasRemainingSecondary =
      Boolean(latest.secondaryFileId) ||
      Object.values(latest.secondaryActiveByProject).some((id) => Boolean(id));
    if (!hasRemainingSecondary) {
      latest.setEditorSplitMode('none');
      latest.setActiveEditorPane('primary');
    }
  }
}

export interface EvictDeletedTopologyOptions {
  fileId: string;
  extraDeletedIds?: readonly string[];
  explicitPath?: string;
  isFolder?: boolean;
  effectiveProjectId: string | null;
  projectFiles: WorkspaceProjectItem[];
  projectFilesByScope: Map<string, WorkspaceProjectItem[]>;
  closeTabInStore: (fileId: string) => void;
}

export function executeEvictDeletedFileResources(
  params: EvictDeletedTopologyOptions,
): WorkspaceProjectItem[] {
  const {
    fileId,
    extraDeletedIds = [],
    explicitPath,
    effectiveProjectId,
    projectFiles,
    projectFilesByScope,
    closeTabInStore,
  } = params;

  const candidateIds = new Set<string>();
  if (fileId) candidateIds.add(fileId);
  for (const extraId of extraDeletedIds) {
    if (extraId) candidateIds.add(extraId);
  }

  const targetPaths = new Set<string>();
  const primaryPathById = new Map<string, string>();
  const recordIdPath = (id: string | null | undefined, cleanPath: string) => {
    if (id && cleanPath && !primaryPathById.has(id)) {
      primaryPathById.set(id, cleanPath);
    }
  };

  const cleanExplicit = normalizeVirtualPath(explicitPath || '');
  if (cleanExplicit) {
    targetPaths.add(cleanExplicit);
    recordIdPath(fileId, cleanExplicit);
  }

  for (const id of Array.from(candidateIds)) {
    const cachedModel = lruDocumentCache.getModel(id);
    const fileObj = findWorkspaceProjectItem(projectFiles, projectFilesByScope, id);
    if (fileObj?.docId) candidateIds.add(fileObj.docId);
    if (fileObj?.nodeId) candidateIds.add(fileObj.nodeId);
    if (fileObj?.id) candidateIds.add(fileObj.id);
    if (fileObj?.fileId) candidateIds.add(fileObj.fileId);

    const resolvedPath = normalizeVirtualPath(
      cachedModel?.filePath || fileObj?.path || fileObj?.title || fileObj?.name || '',
    );
    if (resolvedPath) {
      targetPaths.add(resolvedPath);
      recordIdPath(id, resolvedPath);
      recordIdPath(fileObj?.docId, resolvedPath);
      recordIdPath(fileObj?.nodeId, resolvedPath);
      recordIdPath(fileObj?.id, resolvedPath);
      recordIdPath(fileObj?.fileId, resolvedPath);
    }
  }

  if (targetPaths.size === 0) {
    const tabPath = findPathAcrossOpenTabs(Array.from(candidateIds));
    if (tabPath) {
      targetPaths.add(tabPath);
      recordIdPath(fileId, tabPath);
    }
  }

  const matchesPathOrFolder = (rawCandidatePath?: string | null): boolean =>
    matchesPathOrFolderInSet(rawCandidatePath, targetPaths);

  // Discover all descendant models, indexed project files, and open tabs
  const removedPaths = new Set<string>(targetPaths);

  for (const model of lruDocumentCache.getAllModels()) {
    if (candidateIds.has(model.fileId) || matchesPathOrFolder(model.filePath)) {
      candidateIds.add(model.fileId);
      if (model.filePath) {
        const cleanModelPath = normalizeVirtualPath(model.filePath);
        if (cleanModelPath) {
          removedPaths.add(cleanModelPath);
          recordIdPath(model.fileId, cleanModelPath);
        }
      }
    }
  }

  const allFileLists = [projectFiles, ...Array.from(projectFilesByScope.values())];
  for (const list of allFileLists) {
    for (const f of list) {
      const fPath = f.path || f.title || f.name || '';
      const fIds = collectNonEmptyStrings([f.id, f.nodeId, f.docId, f.fileId]);
      if (fIds.some((id) => candidateIds.has(id)) || matchesPathOrFolder(fPath)) {
        const cleanFPath = fPath ? normalizeVirtualPath(fPath) : '';
        if (cleanFPath) removedPaths.add(cleanFPath);
        for (const dId of fIds) {
          candidateIds.add(dId);
          if (cleanFPath) recordIdPath(dId, cleanFPath);
        }
      }
    }
  }

  const wsSnapshot = useWorkspaceStore.getState();
  for (const tabs of Object.values(wsSnapshot.tabsByProject)) {
    for (const t of tabs ?? []) {
      const strippedId = t.id.startsWith('asset:') ? t.id.slice('asset:'.length) : t.id;
      const tabPath = t.path || t.title || '';
      if (candidateIds.has(strippedId) || matchesPathOrFolder(tabPath)) {
        candidateIds.add(strippedId);
        if (tabPath) {
          const cleanTabPath = normalizeVirtualPath(tabPath);
          if (cleanTabPath) {
            removedPaths.add(cleanTabPath);
            recordIdPath(strippedId, cleanTabPath);
          }
        }
      }
    }
  }

  // Reconcile Secondary Split Pane BEFORE closing tabs so deleted secondary panes close split cleanly
  reconcileSecondarySplitPaneOnDelete(candidateIds);

  // Tombstone & evict every discovered document/node ID
  for (const id of candidateIds) {
    evictYjsProviderByDocId(id, { skipFlush: true, wipeData: true });
    sessionCoordinator.markDocDeleted(id);
    lruDocumentCache.evictModel(id, { skipPersistence: true });
    editorCommandBus.dispatch({ type: 'navigation:close-tab', fileId: id });
    editorCommandBus.dispatch({ type: 'navigation:close-tab', fileId: `asset:${id}` });
    closeTabInStore(id);
    closeTabInStore(`asset:${id}`);
  }

  const pageStore = usePageStore.getState();
  if (
    (pageStore.selectedAsset?.id && candidateIds.has(pageStore.selectedAsset.id)) ||
    matchesPathOrFolder(pageStore.selectedAsset?.filename)
  ) {
    pageStore.setSelectedAsset(null);
  }

  for (const removedPath of removedPaths) {
    if (removedPath) {
      editorCommandBus.dispatch({ type: 'diagnostics:remove-path', filePath: removedPath });
    }
  }

  runWithLatexIndexBatch(() => {
    for (const removedPath of removedPaths) {
      if (removedPath) latexDependencyGraph.removeFileNode(removedPath);
    }
    if (removedPaths.size === 0 && fileId) {
      latexDependencyGraph.removeFileNode(fileId);
    }

    const coveredPaths = new Set<string>();
    for (const id of candidateIds) {
      const mappedPath = primaryPathById.get(id);
      if (mappedPath) coveredPaths.add(mappedPath);
      latexSymbolsIndex.removeFile(id, mappedPath);
    }
    for (const removedPath of removedPaths) {
      if (removedPath && !coveredPaths.has(removedPath) && !candidateIds.has(removedPath)) {
        latexSymbolsIndex.removeFile(removedPath, removedPath);
      }
    }
  });

  const shouldKeepItem = (f: WorkspaceProjectItem): boolean => {
    if (
      candidateIds.has(f.id) ||
      (f.nodeId && candidateIds.has(f.nodeId)) ||
      (f.docId && candidateIds.has(f.docId)) ||
      (f.fileId && candidateIds.has(f.fileId))
    ) {
      return false;
    }
    if (matchesPathOrFolder(f.path || f.title || f.name || '')) {
      return false;
    }
    return true;
  };

  let nextProjectFiles = projectFiles;
  if (projectFiles.length > 0) {
    nextProjectFiles = projectFiles.filter(shouldKeepItem);
  }
  for (const [scopeKey, scopedList] of projectFilesByScope.entries()) {
    const filtered = scopedList.filter(shouldKeepItem);
    if (filtered.length !== scopedList.length) {
      projectFilesByScope.set(scopeKey, filtered);
      documentFacade.hydrateServerProjectFiles(scopeKey, filtered);
    }
  }
  if (effectiveProjectId && !projectFilesByScope.has(effectiveProjectId) && projectFiles.length > 0) {
    projectFilesByScope.set(effectiveProjectId, nextProjectFiles);
    documentFacade.hydrateServerProjectFiles(effectiveProjectId, nextProjectFiles);
  }

  return nextProjectFiles;
}

export function executeReconcileRemoteFileTreeEvent(params: {
  payload?: Record<string, unknown>;
  effectiveProjectId: string;
  findProjectItem: (itemId: string, scopeKey?: string) => WorkspaceProjectItem | undefined;
  evictDeletedFileResources: (
    fileId: string,
    optProjectId?: string,
    extra?: { deletedDocIds?: readonly string[]; explicitPath?: string; isFolder?: boolean },
  ) => void;
  cascadePathChange: (
    effectiveProjectId: string,
    itemId: string,
    oldPath: string,
    newPath: string,
  ) => void;
  setMainFileInStore: (filePath: string, rootDocId?: string | null) => void;
}): void {
  const {
    payload,
    effectiveProjectId,
    findProjectItem,
    evictDeletedFileResources,
    cascadePathChange,
    setMainFileInStore,
  } = params;

  const event = normalizeRemoteFileTreeEvent(payload);
  switch (event.kind) {
    case 'ignore':
      return;

    case 'delete': {
      const primaryId = event.targetIds[0] || `folder:${event.explicitPath}`;
      evictDeletedFileResources(primaryId, effectiveProjectId || undefined, {
        deletedDocIds: event.targetIds,
        explicitPath: event.explicitPath,
        isFolder: event.isFolder,
      });
      return;
    }

    case 'rename': {
      let resolvedOldPath = event.explicitOldPath;
      if (!resolvedOldPath) {
        for (const id of event.candidateIds) {
          const cached = lruDocumentCache.getModel(id);
          const existing = findProjectItem(id, effectiveProjectId || undefined);
          const candidatePath = normalizeVirtualPath(
            cached?.filePath || existing?.path || existing?.title || existing?.name || '',
          );
          if (candidatePath) {
            resolvedOldPath = candidatePath;
            break;
          }
        }
      }
      if (!resolvedOldPath) {
        resolvedOldPath = findPathAcrossOpenTabs(event.candidateIds);
      }

      if (resolvedOldPath && resolvedOldPath !== event.newPath) {
        cascadePathChange(
          effectiveProjectId,
          event.targetId,
          resolvedOldPath,
          event.newPath,
        );
      }
      return;
    }

    case 'set-root': {
      setMainFileInStore(event.rootPath, event.rootDocId);
      return;
    }

    default:
      assertNever(event);
  }
}
