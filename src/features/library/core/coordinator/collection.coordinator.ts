import { useState, useCallback, useMemo } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  copyLibraryCollection,
  exportCollectionBibtex,
  exportCollectionBundle,
  useCollections,
  invalidateCollections,
} from '@/features/library/sdk/queries/collections.queries';

export {
  useCollections,
  useCollectionsQuery,
  useMoveCollectionItemsMutation,
  useAssignCollectionItemsMutation,
  useBatchDetachItemsMutation,
  useCreateCollectionMutation,
} from '@/features/library/sdk/queries/collections.queries';
import { triggerBrowserTextDownload } from '@/features/library/core/coordinator/citation.coordinator';
import { canMoveCollection, getDescendantCollectionIds } from '@/features/library/domain/collection-tree';
import { useLibraryUIStore } from '@/features/library/core/store/ui.store';
import { useSpaceStore } from '@/features/library/core/adapters/space.adapter';
import { isProjectSpaceId } from '@/shared/lib/space-scope';
import type {
  Collection,
  CollectionInput,
} from '@/features/library/types/core.types';

export const DEFAULT_COLLECTION_COLOR = '#2563eb';

interface UseCollectionCoordinatorParams {
  collectionService: ReturnType<typeof useCollections>;
  effectiveSpaceId: string;
  collections: Collection[];
  allCollectionsByScope?: {
    personal: Collection[];
    project: Collection[];
    personalSpaceId?: string;
    projectSpaceId?: string;
  };
  activeCollectionId?: string | null;
  onNavigate?: (path: string) => void;
}

/**
 * Headless Coordinator for Collection Management & Lifecycle Workflows.
 *
 * Centralizes:
 * 1. Collection creation (root and subcollections).
 * 2. Inline renaming and validation.
 * 3. Soft-deletion & trash confirmation modal routing.
 * 4. Move and copy tree operations.
 * 5. Full collection exports (BibTeX and JSON bundle download).
 */
export function useCollectionCoordinator({
  collectionService,
  effectiveSpaceId,
  collections,
  allCollectionsByScope,
  activeCollectionId: propActiveCollectionId,
  onNavigate,
}: UseCollectionCoordinatorParams) {
  const router = useRouter();
  const params = useParams() as { collectionId?: string } | null;
  const queryClient = useQueryClient();
  const storeCollectionId = useLibraryUIStore((s) => s.activeCollectionId);
  const setActiveCollectionId = useLibraryUIStore((s) => s.setActiveCollectionId);

  const resolvedActiveCollectionId =
    propActiveCollectionId ?? params?.collectionId ?? storeCollectionId;

  // Inline rename states
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');

  const findCollectionAndScope = useCallback(
    (collectionId: string): { collection?: Collection; spaceId: string } => {
      if (allCollectionsByScope) {
        const inPersonal = allCollectionsByScope.personal.find((c) => c.id === collectionId);
        if (inPersonal) {
          return {
            collection: inPersonal,
            spaceId: allCollectionsByScope.personalSpaceId || effectiveSpaceId,
          };
        }
        const inProj = allCollectionsByScope.project.find((c) => c.id === collectionId);
        if (inProj) {
          return {
            collection: inProj,
            spaceId: allCollectionsByScope.projectSpaceId || effectiveSpaceId,
          };
        }
      }
      const found = collections.find((c) => c.id === collectionId);
      return {
        collection: found,
        spaceId: effectiveSpaceId,
      };
    },
    [allCollectionsByScope, collections, effectiveSpaceId],
  );

  const openModal = useLibraryUIStore((s) => s.openModal);
  const activeSpace = useSpaceStore((s) => s.activeSpace);
  const isInProjectContext = activeSpace.type === 'project' && Boolean(activeSpace.spaceId);

  const openCreateModalForScope = useCallback(
    (targetSpaceId: string, defaultParentId: string | null) => {
      const scopedCollections =
        !isProjectSpaceId(targetSpaceId)
          ? (allCollectionsByScope?.personal ?? collections)
          : targetSpaceId
            ? (allCollectionsByScope?.project ?? collections)
            : collections;
      const rootLabel =
        !isProjectSpaceId(targetSpaceId)
          ? 'My Library'
          : isInProjectContext
            ? (activeSpace.spaceName || 'Project')
            : 'My Library';
      const rootType: 'personal' | 'project' =
        !isProjectSpaceId(targetSpaceId)
          ? 'personal'
          : isInProjectContext
            ? 'project'
            : 'personal';

      openModal('CREATE_COLLECTION', {
        parentId: defaultParentId,
        collections: scopedCollections,
        rootLabel,
        rootType,
        onSubmit: async (data: CollectionInput) => {
          const rawParent = data.parentId ?? defaultParentId ?? null;
          const cleanParentId = rawParent === 'root' || !rawParent ? null : rawParent;
          const resolvedScope =
            targetSpaceId ||
            (cleanParentId ? findCollectionAndScope(cleanParentId).spaceId : effectiveSpaceId);
          await new Promise<void>((resolve, reject) => {
            void collectionService.createCollection(
              {
                name: data.name?.trim() || 'Untitled',
                description: data.description?.trim() || '',
                color: data.color || DEFAULT_COLLECTION_COLOR,
                icon: data.icon || '',
                parentId: cleanParentId,
                spaceId: resolvedScope,
              },
              {
                onSuccess: () => {
                  resolve();
                },
                onError: (err) => reject(err),
              },
            );
          });
        },
      });
    },
    [
      activeSpace,
      isInProjectContext,
      allCollectionsByScope,
      collectionService,
      collections,
      effectiveSpaceId,
      findCollectionAndScope,
      openModal,
    ],
  );

  const openCreateSub = useCallback(
    (parentId: string) => {
      const { spaceId } = findCollectionAndScope(parentId);
      openCreateModalForScope(spaceId, parentId);
    },
    [findCollectionAndScope, openCreateModalForScope],
  );

  const openCreateRoot = useCallback(() => {
    openCreateModalForScope(effectiveSpaceId, null);
  }, [effectiveSpaceId, openCreateModalForScope]);

  const startRename = useCallback((collectionId: string, name: string) => {
    setRenamingId(collectionId);
    setRenameValue(name);
  }, []);

  const submitRename = useCallback(
    (collectionId: string) => {
      if (collectionId !== '__cancel__') {
        const trimmed = renameValue.trim();
        if (trimmed) {
          const { spaceId } = findCollectionAndScope(collectionId);
          void collectionService.updateCollection({
            collectionId,
            name: trimmed,
            spaceId,
          });
        }
      }
      setRenamingId(null);
      setRenameValue('');
    },
    [collectionService, findCollectionAndScope, renameValue],
  );

  const openDeleteCollectionModal = useCallback(
    (collectionId: string, withItems: boolean) => {
      const { collection: target, spaceId } = findCollectionAndScope(collectionId);
      const collectionTitle = target?.name || 'Untitled Collection';

      openModal('DELETE_CONFIRM', {
        title: withItems ? 'Delete collection and items' : 'Delete collection',
        description: withItems
          ? `Are you sure you want to delete collection "${collectionTitle}" and move all of its items to the trash?`
          : `Are you sure you want to delete collection "${collectionTitle}"? Items inside this collection will not be deleted and will remain in your library.`,
        confirmLabel: 'Move to Trash',
        onConfirm: async () => {
          const targetScope = spaceId || effectiveSpaceId;
          await collectionService.deleteCollection({
            collectionId,
            strategy: withItems ? 'cascade' : 'orphan',
            spaceId: targetScope,
          });
          const scopedCols =
            !isProjectSpaceId(targetScope)
              ? (allCollectionsByScope?.personal ?? collections)
              : (allCollectionsByScope?.project ?? collections);
          const removedIds = withItems
            ? new Set(getDescendantCollectionIds(scopedCols, collectionId))
            : new Set([collectionId]);
          if (resolvedActiveCollectionId && removedIds.has(resolvedActiveCollectionId)) {
            setActiveCollectionId(null);
            if (onNavigate) {
              onNavigate('/library');
            } else {
              router.push('/library');
            }
          }
        },
      });
    },
    [
      allCollectionsByScope,
      collectionService,
      collections,
      effectiveSpaceId,
      findCollectionAndScope,
      onNavigate,
      openModal,
      resolvedActiveCollectionId,
      router,
      setActiveCollectionId,
    ],
  );

  const handleDelete = useCallback(
    (collectionId: string) => {
      openDeleteCollectionModal(collectionId, false);
    },
    [openDeleteCollectionModal],
  );

  const handleDeleteWithItems = useCallback(
    (collectionId: string) => {
      openDeleteCollectionModal(collectionId, true);
    },
    [openDeleteCollectionModal],
  );

  const handleMove = useCallback(
    (collectionId: string, newParentId: string | null) => {
      const allCols = allCollectionsByScope
        ? [...allCollectionsByScope.personal, ...allCollectionsByScope.project]
        : collections;
      const targetList = allCols.length > 0 ? allCols : collections;
      if (!canMoveCollection(targetList, collectionId, newParentId)) {
        toast.warning('Cannot move collection into itself or its descendants');
        return;
      }
      const { spaceId } = findCollectionAndScope(collectionId);
      void collectionService.updateCollection({
        collectionId,
        parentId: newParentId,
        spaceId,
      });
    },
    [allCollectionsByScope, collectionService, collections, findCollectionAndScope],
  );

  const handleCopy = useCallback(
    async (collectionId: string, targetParentId: string | null) => {
      const { collection: target, spaceId } = findCollectionAndScope(collectionId);
      if (!target) return;

      const toastId = toast.loading(`Copying "${target.name}"...`, { id: 'collection-copy' });
      try {
        await copyLibraryCollection(spaceId, collectionId, {
          parentId: targetParentId,
        });
        void invalidateCollections(queryClient, spaceId);
        toast.success(`Successfully copied "${target.name}"`, { id: toastId });
      } catch (err: unknown) {
        toast.error('Failed to copy collection', {
          description: err instanceof Error ? err.message : String(err),
          id: toastId,
        });
      }
    },
    [findCollectionAndScope, queryClient],
  );

  const handleExportBibtex = useCallback(
    async (collectionId: string, name: string) => {
      const { spaceId } = findCollectionAndScope(collectionId);
      const toastId = toast.loading(`Exporting BibTeX for "${name}"...`, {
        id: 'collection-export',
      });
      try {
        const res = await exportCollectionBibtex(
          spaceId,
          collectionId,
        );
        const bibtex = res?.bibtex;
        if (!bibtex) {
          toast.warning('No citations found in this collection.', { id: toastId });
          return;
        }
        const filename =
          res?.filename || `${name.toLowerCase().replace(/\s+/g, '_')}.bib`;
        triggerBrowserTextDownload(
          bibtex,
          filename,
          'application/x-bibtex;charset=utf-8;',
        );
        const count = res?.total;
        toast.success(
          count ? `Exported ${count} items to ${filename}` : `Exported to ${filename}`,
          { id: toastId },
        );
      } catch (err: unknown) {
        toast.error('Failed to export BibTeX', {
          description: err instanceof Error ? err.message : String(err),
          id: toastId,
        });
      }
    },
    [findCollectionAndScope],
  );

  const handleExportBundle = useCallback(
    async (collectionId: string, name: string) => {
      const { spaceId } = findCollectionAndScope(collectionId);
      const toastId = toast.loading(`Preparing bundle for "${name}"...`, {
        id: 'bundle-export',
      });
      try {
        const data = await exportCollectionBundle(
          spaceId,
          collectionId,
        );
        if (!data) {
          toast.error('Failed to export bundle', { id: toastId });
          return;
        }
        const filename = `${name.toLowerCase().replace(/\s+/g, '_')}_bundle.json`;
        triggerBrowserTextDownload(
          JSON.stringify(data, null, 2),
          filename,
          'application/json;charset=utf-8;',
        );
        toast.success(
          `Exported bundle with ${data?.totalItems ?? data?.filesIncluded ?? 0} items and ${data?.totalFiles ?? 0} files`,
          { id: toastId },
        );
      } catch (err: unknown) {
        toast.error('Failed to export bundle', {
          description: err instanceof Error ? err.message : String(err),
          id: toastId,
        });
      }
    },
    [findCollectionAndScope],
  );

  const rename = useMemo(
    () => ({
      renamingId,
      renameValue,
      setRenameValue,
    }),
    [renamingId, renameValue],
  );

  const handlers = useMemo(
    () => ({
      openCreateSub,
      openCreateRoot,
      startRename,
      submitRename,
      handleDelete,
      handleDeleteWithItems,
      handleMove,
      handleCopy,
      handleExportBibtex,
      handleExportBundle,
    }),
    [
      openCreateSub,
      openCreateRoot,
      startRename,
      submitRename,
      handleDelete,
      handleDeleteWithItems,
      handleMove,
      handleCopy,
      handleExportBibtex,
      handleExportBundle,
    ],
  );

  return useMemo(
    () => ({
      rename,
      handlers,
    }),
    [rename, handlers],
  );
}

