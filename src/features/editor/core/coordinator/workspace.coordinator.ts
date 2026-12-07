/**
 * workspace.coordinator.ts
 *
 * Workspace & File System Lifecycle Coordinator (Coordinators Layer).
 * Location: `features/editor/core/coordinator/workspace.coordinator.ts`
 */

import { logger } from '@/shared/lib/logger';
import { getErrorMessage } from '@/shared/lib/utils';
import {
  asRecord,
  getStringField,
  isRecord,
} from '@/features/editor/domain/utils/type-guards';
import { lruDocumentCache } from '@/features/editor/domain/document/lru-document-cache';
import {
  normalizeVirtualPath,
  splitVirtualPath,
  joinVirtualPath,
} from '@/features/editor/domain/document/document-naming';
import {
  clearYjsProviderPool,
  wipeAllOfflineYjsDatabases,
} from '@/features/editor/sdk/realtime';
import type {
  WorkspaceCoordinatorPorts,
  WorkspaceNotificationPort,
  WorkspaceServicePort,
  WorkspaceStorePort,
} from '@/features/editor/domain/workspace/workspace-service-port';
import { editorCommandBus } from '../bus/command-bus';
import { sessionCoordinator } from './session.coordinator';
import { usePageStore } from '../store/editor.store';
import { useSettingsStore } from '../store/settings.store';
import {
  defaultWorkspaceServicePort,
  defaultWorkspaceNotificationPort,
  defaultWorkspaceStorePort,
  findWorkspaceProjectItem,
  resolveWorkspaceDocId,
  indexDocumentInWorkspace,
  runInitProjectSymbols,
  mergeWorkspaceStructureItems,
  type CreatedFileNode,
  type WorkspaceProjectItem,
  type WorkspaceStructureSyncItem,
} from './workspace-file-index';
import {
  applyRestoredFileToWorkspace,
  applyRootDocFlagToWorkspaceLists,
  executeCascadePathChange,
  executeEvictDeletedFileResources,
  executeReconcileRemoteFileTreeEvent,
  isRootFileProtectedFromDelete,
  pauseAutoSaveTimersBeforeDelete,
  resolveFolderHierarchyTarget,
} from './workspace-cascade';

export interface CreateFileOptions {
  name: string;
  folderId?: string | null;
  content?: string;
  projectId?: string;
  openAfterCreate?: boolean;
}

export interface RenameItemOptions {
  itemId: string;
  oldName: string;
  newName: string;
  projectId?: string;
}

export interface MoveItemOptions {
  itemId: string;
  targetFolderId: string | null;
  projectId?: string;
}

export class WorkspaceCoordinator {
  private initialized = false;
  private projectFiles: WorkspaceProjectItem[] = [];
  private readonly projectFilesByScope = new Map<string, WorkspaceProjectItem[]>();
  private servicePort: WorkspaceServicePort = defaultWorkspaceServicePort;
  private notificationPort: WorkspaceNotificationPort = defaultWorkspaceNotificationPort;
  private storePort: WorkspaceStorePort = defaultWorkspaceStorePort;
  private lastIndexedProjectKey = '';
  private lastIndexedFingerprint = '';

  constructor(ports?: WorkspaceCoordinatorPorts) {
    if (ports) this.setPorts(ports);
    this.initCommandSubscriptions();
  }

  public setPorts(ports: WorkspaceCoordinatorPorts): void {
    if (ports.service) this.servicePort = ports.service;
    if (ports.notification) this.notificationPort = ports.notification;
    if (ports.store) this.storePort = ports.store;
  }

  public resetPorts(): void {
    this.servicePort = defaultWorkspaceServicePort;
    this.notificationPort = defaultWorkspaceNotificationPort;
    this.storePort = defaultWorkspaceStorePort;
  }

  private getActiveProjectId(): string | null {
    return this.storePort.getActiveProjectId();
  }

  private closeTabInStore(fileId: string): void {
    this.storePort.closeTab(fileId);
  }

  private updateTabTitleInStore(projectId: string, itemId: string, newTitle: string): void {
    this.storePort.updateTabTitle(projectId, itemId, newTitle);
  }

  private initCommandSubscriptions(): void {
    if (typeof window === 'undefined' || this.initialized) return;
    this.initialized = true;

    editorCommandBus.registerExecutor('workspace:create-file', async (cmd) =>
      this.createFile({ name: cmd.name, folderId: cmd.folderId, content: cmd.content }),
    );
    editorCommandBus.registerExecutor('workspace:rename-file', async (cmd) =>
      this.renameItem({ itemId: cmd.fileId, oldName: cmd.oldPath, newName: cmd.newPath }),
    );
    editorCommandBus.registerExecutor('workspace:delete-file', async (cmd) =>
      this.deleteFile(cmd.fileId),
    );
    editorCommandBus.registerExecutor('workspace:set-main-file', async (cmd) =>
      this.setMainFile(cmd.fileId, cmd.projectId),
    );

    editorCommandBus.subscribe('workspace:open-file', (cmd) => {
      editorCommandBus.dispatch({
        type: 'navigation:open-tab',
        fileId: cmd.fileId,
        title: cmd.filePath || cmd.fileId,
        path: cmd.filePath,
      });
    });

    editorCommandBus.subscribe('history:open-modal', () => {
      useSettingsStore.getState().setIsHistoryOpen(true);
    });
    editorCommandBus.subscribe('history:open', () => {
      useSettingsStore.getState().setIsHistoryOpen(true);
    });

    editorCommandBus.subscribe('filetree:updated', (cmd) => {
      this.reconcileRemoteFileTreeEvent(asRecord(cmd.payload) ?? undefined);
    });
  }

  public reconcileRemoteFileTreeEvent(payload?: Record<string, unknown>): void {
    executeReconcileRemoteFileTreeEvent({
      payload,
      effectiveProjectId: this.getActiveProjectId() || '',
      findProjectItem: (id, scope) => this.findProjectItem(id, scope),
      evictDeletedFileResources: (id, pid, extra) =>
        this.evictDeletedFileResources(id, pid, extra),
      cascadePathChange: (pid, id, oldP, newP) => this.cascadePathChange(pid, id, oldP, newP),
      setMainFileInStore: (p, rootDocId) => this.storePort.setMainFile(p, rootDocId),
    });
  }

  private findProjectItem(itemId: string, scopeKey?: string) {
    return findWorkspaceProjectItem(
      this.projectFiles,
      this.projectFilesByScope,
      itemId,
      scopeKey,
    );
  }

  public resolveDocId(itemIdOrPath: string, scopeKey?: string): string {
    return resolveWorkspaceDocId(
      this.projectFiles,
      this.projectFilesByScope,
      itemIdOrPath,
      scopeKey,
    );
  }

  public async createFile(options: CreateFileOptions): Promise<CreatedFileNode | null> {
    const {
      name,
      folderId = null,
      content = '',
      projectId: optProjectId,
      openAfterCreate = true,
    } = options;
    const effectiveProjectId = optProjectId || this.getActiveProjectId();

    if (!effectiveProjectId) {
      this.notificationPort.notifyError('Cannot create file: no active project');
      return null;
    }

    try {
      const { folderPath, leafName } = splitVirtualPath(name);
      const effectiveLeafName = leafName || name;
      const explicitPath = !folderId && folderPath ? `/${normalizeVirtualPath(name)}` : undefined;

      const rawRes = await this.servicePort.createNode(effectiveProjectId, {
        name: explicitPath ? effectiveLeafName : name,
        ...(explicitPath ? { path: explicitPath } : {}),
        parentId: folderId,
        content,
        type: 'DOC',
      });
      const resRec = asRecord(rawRes);
      const rawNode = isRecord(resRec?.data) ? resRec.data : resRec;
      const nodeId = getStringField(rawNode, 'id');
      if (!rawNode || !nodeId) return null;
      const newFile: CreatedFileNode = {
        id: nodeId,
        docId: getStringField(rawNode, 'docId') ?? null,
        fileId: getStringField(rawNode, 'fileId') ?? null,
        name: getStringField(rawNode, 'name'),
        title: getStringField(rawNode, 'title'),
        path: getStringField(rawNode, 'path'),
        content: getStringField(rawNode, 'content'),
      };

      const resolvedFileId = newFile.docId || newFile.id;
      const resolvedTitle =
        normalizeVirtualPath(newFile.path || newFile.title || '') || newFile.name || name;
      sessionCoordinator.unmarkDocDeleted(resolvedFileId);

      indexDocumentInWorkspace(
        effectiveProjectId,
        resolvedFileId,
        resolvedTitle,
        newFile.content || content,
      );

      editorCommandBus.dispatch({
        type: 'filetree:updated',
        payload: { action: 'create', file: newFile, local: true },
      });

      if (openAfterCreate) {
        editorCommandBus.dispatch({
          type: 'navigation:open-tab',
          fileId: resolvedFileId,
          title: resolvedTitle,
          path: resolvedTitle,
        });
      }
      return newFile;
    } catch (err: unknown) {
      logger.error('[WorkspaceCoordinator] Create file error', err);
      this.notificationPort.notifyError(
        getErrorMessage(err) || `Failed to create "${name}"`,
        `create-file-${name}`,
      );
      return null;
    }
  }

  private cascadePathChange(
    effectiveProjectId: string,
    itemId: string,
    oldPath: string,
    newPath: string,
  ): void {
    this.projectFiles = executeCascadePathChange({
      effectiveProjectId,
      itemId,
      oldPath,
      newPath,
      projectFiles: this.projectFiles,
      projectFilesByScope: this.projectFilesByScope,
      updateTabTitleInStore: (pId, id, title) => this.updateTabTitleInStore(pId, id, title),
    });
  }

  public evictDeletedFileResources(
    fileId: string,
    optProjectId?: string,
    extra?: { deletedDocIds?: readonly string[]; explicitPath?: string; isFolder?: boolean },
  ): void {
    const effectiveProjectId = optProjectId || this.getActiveProjectId();
    this.projectFiles = executeEvictDeletedFileResources({
      fileId,
      extraDeletedIds: extra?.deletedDocIds,
      explicitPath: extra?.explicitPath,
      isFolder: extra?.isFolder,
      effectiveProjectId,
      projectFiles: this.projectFiles,
      projectFilesByScope: this.projectFilesByScope,
      closeTabInStore: (id) => this.closeTabInStore(id),
    });
  }

  public async renameItem(options: RenameItemOptions): Promise<boolean> {
    const { itemId, oldName, newName, projectId: optProjectId } = options;
    const effectiveProjectId = optProjectId || this.getActiveProjectId();
    if (!effectiveProjectId) return false;

    try {
      const { folderPath: oldFolderPath } = splitVirtualPath(oldName);
      const { folderPath: newFolderPath, leafName: newLeafName } = splitVirtualPath(newName);
      const effectiveLeafName = newLeafName || newName;
      const resolvedFullNewPath = newFolderPath
        ? normalizeVirtualPath(newName)
        : oldFolderPath
          ? joinVirtualPath(oldFolderPath, effectiveLeafName)
          : effectiveLeafName;

      await this.servicePort.renameNode(effectiveProjectId, itemId, {
        name:
          newFolderPath && newFolderPath !== oldFolderPath
            ? resolvedFullNewPath
            : effectiveLeafName,
      });

      this.cascadePathChange(effectiveProjectId, itemId, oldName, resolvedFullNewPath);

      editorCommandBus.dispatch({
        type: 'filetree:updated',
        payload: { action: 'rename', itemId, oldName, newName: resolvedFullNewPath, local: true },
      });
      return true;
    } catch (err: unknown) {
      logger.error('[WorkspaceCoordinator] Rename error', err);
      this.notificationPort.notifyError(
        getErrorMessage(err) || `Failed to rename "${oldName}"`,
        `rename-file-${itemId}`,
      );
      return false;
    }
  }

  public async deleteFile(fileId: string, optProjectId?: string): Promise<boolean> {
    const effectiveProjectId = optProjectId || this.getActiveProjectId();
    if (!effectiveProjectId) return false;

    const fileObj = this.findProjectItem(fileId);
    const { isRootProtected, folderPrefix } = isRootFileProtectedFromDelete(
      fileId,
      fileObj,
      this.projectFiles,
    );
    if (isRootProtected) {
      this.notificationPort.notifyError(
        'Cannot delete the main document. Set another .tex file as Main Document first.',
        `delete-file-${fileId}`,
      );
      return false;
    }

    const pausedTimerIds = pauseAutoSaveTimersBeforeDelete(fileId, fileObj, folderPrefix);

    try {
      await this.servicePort.deleteNode(effectiveProjectId, fileId);
      this.evictDeletedFileResources(fileId, effectiveProjectId, {
        explicitPath: folderPrefix || undefined,
        isFolder: Boolean(fileObj?.isFolder),
      });

      editorCommandBus.dispatch({
        type: 'filetree:updated',
        payload: { action: 'delete', fileId, local: true },
      });
      this.notificationPort.notifySuccess('File moved to trash', `delete-file-${fileId}`);
      return true;
    } catch (err: unknown) {
      for (const cid of pausedTimerIds) sessionCoordinator.resumeAutoSaveIfDirty(cid);
      logger.error('[WorkspaceCoordinator] Delete error', err);
      this.notificationPort.notifyError(
        getErrorMessage(err) || 'Failed to delete file',
        `delete-file-${fileId}`,
      );
      return false;
    }
  }

  public async ensureFolderHierarchyId(
    targetFolderId: string | null | undefined,
  ): Promise<{ id: string | null; path: string }> {
    return resolveFolderHierarchyTarget(targetFolderId, this.projectFiles, (id) =>
      this.findProjectItem(id),
    );
  }

  public async moveItem(options: MoveItemOptions): Promise<boolean> {
    const { itemId, targetFolderId, projectId: optProjectId } = options;
    const effectiveProjectId = optProjectId || this.getActiveProjectId();
    if (!effectiveProjectId) return false;

    try {
      const cachedModel = lruDocumentCache.getModel(itemId);
      const fileObj = this.findProjectItem(itemId);
      const oldPath = cachedModel?.filePath || fileObj?.path || fileObj?.title || fileObj?.name || '';

      const { id: resolvedTargetFolderId, path: targetFolderPrefix } =
        await this.ensureFolderHierarchyId(targetFolderId);
      const { leafName } = splitVirtualPath(oldPath);
      const computedDestPath =
        !resolvedTargetFolderId && targetFolderPrefix && leafName
          ? `/${joinVirtualPath(targetFolderPrefix, leafName)}`
          : undefined;

      const moveRes = asRecord(
        await this.servicePort.moveNode(effectiveProjectId, itemId, {
          destParentId: resolvedTargetFolderId,
          ...(computedDestPath ? { destPath: computedDestPath } : {}),
        }),
      );

      const returnedPath = normalizeVirtualPath(
        getStringField(moveRes?.data, 'path') || getStringField(moveRes, 'path') || '',
      );
      const nextPath = returnedPath || (leafName ? joinVirtualPath(targetFolderPrefix, leafName) : '');

      if (nextPath && oldPath && nextPath !== normalizeVirtualPath(oldPath)) {
        this.cascadePathChange(effectiveProjectId, itemId, oldPath, nextPath);
      }

      editorCommandBus.dispatch({
        type: 'filetree:updated',
        payload: {
          action: 'move',
          itemId,
          targetFolderId: resolvedTargetFolderId,
          oldName: oldPath,
          newName: nextPath,
          local: true,
        },
      });
      return true;
    } catch (err: unknown) {
      logger.error('[WorkspaceCoordinator] Move error', err);
      this.notificationPort.notifyError(
        getErrorMessage(err) || 'Failed to move item',
        `move-file-${itemId}`,
      );
      return false;
    }
  }

  public async restoreFile(fileId: string, optProjectId?: string): Promise<unknown> {
    const effectiveProjectId = optProjectId || this.getActiveProjectId();
    try {
      const res = await this.servicePort.restoreFile(fileId, effectiveProjectId || undefined);
      applyRestoredFileToWorkspace(fileId, effectiveProjectId, res);
      this.notificationPort.notifySuccess('File restored', `restore-file-${fileId}`);
      return res;
    } catch (err: unknown) {
      logger.error('[WorkspaceCoordinator] Restore error', err);
      this.notificationPort.notifyError(
        getErrorMessage(err) || 'Failed to restore file',
        `restore-file-${fileId}`,
      );
      throw err;
    }
  }

  public async setMainFile(fileId: string, optProjectId?: string): Promise<boolean> {
    const effectiveProjectId = optProjectId || this.getActiveProjectId();
    if (!effectiveProjectId) return false;

    try {
      await this.servicePort.setRootDoc(effectiveProjectId, fileId);
      const cached = lruDocumentCache.getModel(fileId);
      const matchedProjectFile = this.findProjectItem(fileId);
      const resolvedFileName = normalizeVirtualPath(
        cached?.filePath ||
          matchedProjectFile?.path ||
          matchedProjectFile?.title ||
          matchedProjectFile?.name ||
          fileId,
      );
      const resolvedDocId = matchedProjectFile?.docId || matchedProjectFile?.id || fileId;
      this.storePort.setMainFile(resolvedFileName || fileId, resolvedDocId);
      this.projectFiles = applyRootDocFlagToWorkspaceLists({
        fileId,
        resolvedDocId,
        effectiveProjectId,
        projectFiles: this.projectFiles,
        projectFilesByScope: this.projectFilesByScope,
      });

      editorCommandBus.dispatch({
        type: 'filetree:updated',
        payload: { action: 'set-root', fileId, local: true },
      });
      return true;
    } catch (err: unknown) {
      logger.error('[WorkspaceCoordinator] Set main document error', err);
      this.notificationPort.notifyError(
        getErrorMessage(err) || 'Failed to set main document',
        'set-main-file',
      );
      throw err;
    }
  }

  public initProjectSymbols(files: WorkspaceProjectItem[], workspaceId?: string): void {
    const projectKey = workspaceId || this.getActiveProjectId() || 'default';
    const result = runInitProjectSymbols({
      files,
      projectFiles: this.projectFiles,
      projectFilesByScope: this.projectFilesByScope,
      lastIndexedProjectKey: this.lastIndexedProjectKey,
      lastIndexedFingerprint: this.lastIndexedFingerprint,
      projectKey,
    });
    if (!result.skipped) {
      this.projectFiles = result.projectFiles;
      this.lastIndexedProjectKey = result.lastIndexedProjectKey;
      this.lastIndexedFingerprint = result.lastIndexedFingerprint;
    }
  }

  public syncStructureItems(items: WorkspaceStructureSyncItem[], workspaceId?: string): void {
    if (!Array.isArray(items) || items.length === 0) return;
    const activeScope = workspaceId || items[0]?.pageId || this.getActiveProjectId() || 'default';
    const next = mergeWorkspaceStructureItems({
      items,
      projectFiles: this.projectFiles,
      projectFilesByScope: this.projectFilesByScope,
      lastIndexedProjectKey: this.lastIndexedProjectKey,
      lastIndexedFingerprint: this.lastIndexedFingerprint,
      activeScope,
    });
    this.projectFiles = next.projectFiles;
    this.lastIndexedProjectKey = next.lastIndexedProjectKey;
    this.lastIndexedFingerprint = next.lastIndexedFingerprint;
  }

  public getProjectFiles(
    workspaceId?: string,
  ): Array<{ id: string; title?: string; name?: string; path?: string; content?: unknown }> {
    if (workspaceId && this.projectFilesByScope.has(workspaceId)) {
      return this.projectFilesByScope.get(workspaceId)!;
    }
    return this.projectFiles;
  }

  public resetAllState(
    options: { skipFlush?: boolean; scopeId?: string; wipeOfflineStorage?: boolean } = {},
  ): void {
    this.projectFiles = [];
    this.projectFilesByScope.clear();
    this.lastIndexedProjectKey = '';
    this.lastIndexedFingerprint = '';
    sessionCoordinator.resetSession();
    clearYjsProviderPool({
      skipFlush: options.skipFlush ?? true,
      wipeData: options.wipeOfflineStorage,
    });
    if (options.wipeOfflineStorage) {
      void wipeAllOfflineYjsDatabases();
    }
    lruDocumentCache.discardAll();
    if (typeof usePageStore?.getState === 'function') {
      usePageStore.getState().resetPageState();
    }
    editorCommandBus.dispatch({
      type: 'workspace:reset',
      ...(options.scopeId ? { scopeId: options.scopeId } : {}),
    });
  }
}

export const workspaceCoordinator = new WorkspaceCoordinator();
