'use client';

/**
 * useExplorerFiles.ts
 *
 * File-tree query and asset mutation hooks for Editor Files Explorer wired to:
 * - Page Structure Service (`/api/v1/pages/spaces/:spaceId/structure`)
 * - Page Filestore Service (`/api/v1/pages/spaces/:spaceId/files`)
 *
 * Architectural Optimization:
 * - Decoupled query and mutation lifecycles (useExplorerFileQuery, useExplorerFileMutations)
 * - Conditional query execution (enabled flag on folder expansion)
 * - Zero redundant root queries from child file/folder rows
 */

import { useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  pagesService,
  mapStructureNodesToFileNodes,
} from '@/features/editor/core/sdk';
import type { EditorFileNode } from '@/features/editor/domain/types/file-node.types';
import {
  usePageStore,
  workspaceCoordinator,
  editorCommandBus,
  resolveEditorScope,
  resolveEditorScopeFromState,
} from '@/features/editor/core';
import {
  invalidateFileTreeQueries,
  fileTreeKeys,
  waitForEditorBootstrap,
} from '@/features/editor/core/queries/document.queries';

function useResolvedExplorerScope(
  pageIdOrProjectId?: string | null,
  explicitProjectId?: string | null,
): { effectiveProjectId: string; effectivePageId: string } {
  const effectiveProjectId = usePageStore((s) => {
    const scope = resolveEditorScopeFromState(s, {
      pageId: pageIdOrProjectId,
      projectId: explicitProjectId,
    });
    const resolved = explicitProjectId || scope.spaceId;
    if (resolved) return resolved;
    const storeProjectId = s.spaceId || s.projectId;
    return pageIdOrProjectId && pageIdOrProjectId === storeProjectId ? pageIdOrProjectId : '';
  });

  const effectivePageId = usePageStore((s) => {
    const scope = resolveEditorScopeFromState(s, {
      pageId: pageIdOrProjectId,
      projectId: explicitProjectId,
    });
    return pageIdOrProjectId || scope.rootPageId || scope.spaceId || '';
  });

  return { effectiveProjectId, effectivePageId };
}

export interface UseExplorerFilesOptions {
  enabled?: boolean;
}

const EXPLORER_QUERY_STALE_TIME = 30_000;
const EXPLORER_QUERY_GC_TIME = 5 * 60_000;
const EMPTY_FILE_NODES: EditorFileNode[] = [];

function useExplorerFileQuery(
  pageIdOrProjectId?: string | null,
  parentId?: string | null,
  explicitProjectId?: string | null,
  options?: UseExplorerFilesOptions,
) {
  const { effectiveProjectId, effectivePageId } = useResolvedExplorerScope(
    pageIdOrProjectId,
    explicitProjectId,
  );

  const isEnabled = Boolean(
    (effectivePageId || effectiveProjectId || pageIdOrProjectId) && (options?.enabled ?? true),
  );

  const {
    data: itemsData,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: fileTreeKeys.files(effectivePageId || effectiveProjectId, pageIdOrProjectId),
    queryFn: async (): Promise<EditorFileNode[]> => {
      const targetPageId = effectivePageId || pageIdOrProjectId || effectiveProjectId || '';
      if (!targetPageId) return [];
      const pendingBoot =
        waitForEditorBootstrap(targetPageId) ||
        waitForEditorBootstrap(effectiveProjectId) ||
        waitForEditorBootstrap(pageIdOrProjectId);
      if (pendingBoot) {
        const boot = await pendingBoot;
        if (boot?.tree) {
          const itemsFromBoot = mapStructureNodesToFileNodes(
            boot.tree,
            boot.workspace.spaceId,
          );
          workspaceCoordinator.syncStructureItems(
            itemsFromBoot,
            boot.workspace.pageId || boot.workspace.rootDocId || targetPageId,
          );
          return itemsFromBoot;
        }
      }
      const result = pageIdOrProjectId
        ? await pagesService.structure.getPageFiles(targetPageId)
        : await pagesService.structure.getProjectFiles(targetPageId);
      workspaceCoordinator.syncStructureItems(result || [], targetPageId);
      return result || [];
    },
    enabled: isEnabled,
    staleTime: EXPLORER_QUERY_STALE_TIME,
    gcTime: EXPLORER_QUERY_GC_TIME,
  });

  const items = useMemo(() => {
    const allItems = itemsData ?? EMPTY_FILE_NODES;
    const trimmedParentId = parentId?.trim();
    if (!trimmedParentId) {
      return allItems;
    }
    if (trimmedParentId === 'root' || trimmedParentId === 'null') {
      return allItems.filter(
        (item) =>
          !item.parentId ||
          item.parentId === effectivePageId ||
          item.parentId === effectiveProjectId ||
          item.parentId === pageIdOrProjectId,
      );
    }
    const isFolderInTree = allItems.some(
      (item) => item.id === trimmedParentId && item.isFolder,
    );
    if (isFolderInTree) {
      return allItems.filter((item) => item.parentId === trimmedParentId);
    }
    return EMPTY_FILE_NODES;
  }, [itemsData, parentId, effectivePageId, effectiveProjectId, pageIdOrProjectId]);

  return {
    items,
    isLoading,
    refetch,
  };
}

function useExplorerFileMutations(
  pageIdOrProjectId?: string | null,
  explicitProjectId?: string | null,
  defaultParentId?: string | null,
) {
  const queryClient = useQueryClient();
  const { effectiveProjectId, effectivePageId } = useResolvedExplorerScope(
    pageIdOrProjectId,
    explicitProjectId,
  );

  const invalidateExplorerState = (options?: { emitBusEvent?: boolean; includeRootDoc?: boolean }) => {
    const scope = resolveEditorScope({
      pageId: pageIdOrProjectId,
      projectId: explicitProjectId,
    });
    const parentPageId = pageIdOrProjectId || scope.rootPageId || effectivePageId;
    invalidateFileTreeQueries(queryClient, {
      parentPageId,
      includeRootDoc: options?.includeRootDoc,
    });
    if (options?.emitBusEvent) {
      editorCommandBus.dispatch({ type: 'filetree:updated' });
    }
  };

  const uploadFileMutation = useMutation({
    mutationFn: async ({
      file,
      projectId,
      pageId: targetPageId,
      parentId: targetParentId,
    }: {
      file: File;
      projectId?: string;
      pageId?: string;
      parentId?: string | null;
      skipInvalidation?: boolean;
      silent?: boolean;
    }): Promise<EditorFileNode> => {
      const scope = resolveEditorScope({
        projectId: projectId || explicitProjectId,
        pageId: targetPageId || pageIdOrProjectId,
      });
      const pid = projectId || scope.spaceId || effectiveProjectId;
      const targetId = targetPageId || pageIdOrProjectId || effectivePageId || pid || '';
      return await pagesService.filestore.uploadPageFile(
        targetId,
        file,
        targetParentId ?? defaultParentId,
        undefined,
        pid || undefined,
      );
    },
    onSuccess: (newItem, variables) => {
      if (!variables?.skipInvalidation) {
        invalidateExplorerState({ emitBusEvent: true });
      }
      if (!variables?.silent) {
        toast.success(`Uploaded "${newItem.filename}"`, { id: `upload-${newItem.filename}` });
      }
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : 'Failed to upload file';
      toast.error(msg, { id: 'upload-error' });
    },
  });

  const createFolderMutation = useMutation({
    mutationFn: async ({
      name,
      parentId: targetParentId,
      projectId: targetProjectId,
      pageId: targetPageId,
    }: {
      name: string;
      parentId?: string | null;
      projectId?: string;
      pageId?: string;
    }): Promise<unknown> => {
      const targetId = targetPageId || pageIdOrProjectId || effectivePageId || targetProjectId || effectiveProjectId || '';
      return await pagesService.structure.createFolder(targetId, name, targetParentId ?? defaultParentId);
    },
    onSuccess: () => {
      invalidateExplorerState({ emitBusEvent: true });
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : 'Failed to create folder';
      toast.error(msg, { id: 'create-folder' });
    },
  });

  const moveMutation = useMutation({
    mutationFn: async (args: { itemId?: string; targetFolderId?: string | null } | string): Promise<unknown> => {
      const itemId = typeof args === 'string' ? args : (args.itemId || '');
      const targetFolderId = typeof args === 'string' ? null : (args.targetFolderId ?? null);
      const ok = await workspaceCoordinator.moveItem({
        itemId,
        targetFolderId,
        projectId: effectivePageId || effectiveProjectId,
      });
      if (!ok) {
        throw new Error('Failed to move item');
      }
      return { success: true };
    },
    onSuccess: () => {
      invalidateExplorerState();
    },
    onError: () => {
      // Handled by workspaceCoordinator.notificationPort
    },
  });

  return {
    uploadFile: uploadFileMutation,
    createFolder: createFolderMutation,
    moveItem: moveMutation,
  };
}

export function useExplorerFiles(
  pageIdOrProjectId?: string | null,
  parentId?: string | null,
  explicitProjectId?: string | null,
  options?: UseExplorerFilesOptions,
) {
  const filesState = useExplorerFileQuery(pageIdOrProjectId, parentId, explicitProjectId, options);
  const mutations = useExplorerFileMutations(pageIdOrProjectId, explicitProjectId, parentId);

  return {
    items: filesState.items,
    isLoading: filesState.isLoading,
    refetch: filesState.refetch,
    ...mutations,
  };
}
