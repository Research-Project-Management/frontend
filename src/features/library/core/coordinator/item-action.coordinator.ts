'use client';

import { useMemo, useCallback, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { copyToClipboard } from '@/shared/lib/utils';
import { isRecord } from '@/features/library/domain/type-guards';
import { mapBackendItem } from '@/features/library/domain/metadata/mapper';
import {
  openInNewTab,
  buildReaderPaperUrl,
  executeCopyMultiCite,
  executeCopyInTextCite,
  executeExportAllBibtex,
} from '@/features/library/core/coordinator/citation.coordinator';
import { isProjectSpace } from '@/features/library/domain/identifiers';
import { isItemRetracted } from '@/features/library/domain/system-views.policy';
import {
  isPersistedItemId,
  isPersistedLibraryItem,
} from '@/features/library/domain/permissions.policy';
import {
  useLibraryCommandStore,
  createTrashCommand,
  createRestoreCommand,
  createMoveItemsCommand,
  createToggleStarCommand,
} from '@/features/library/core/manager/command.manager';
import { resolveCachedItemFromScope } from '@/features/library/sdk/queries/cache-patcher.queries';
import { useCitationStyles } from '@/features/library/sdk/queries/citations.queries';
import { normalizeCitationStyleId } from '@/features/library/domain/citations';
import { useOnboardingPreferences } from '@/features/onboarding/hooks/use-onboarding-preferences';
import { useBatchRenameAttachmentsMutation } from '@/features/library/sdk/queries/attachments.queries';
import { useAssignCollectionItemsMutation } from '@/features/library/sdk/queries/collections.queries';
import {
  fetchLibraryItemById,
  useReResolveItemMetadataMutation,
  useSetMyPublicationMutation,
} from '@/features/library/sdk/queries/catalog.queries';

export { useBatchRenameAttachmentsMutation };
export { useTags } from '@/features/library/sdk/queries/tags.queries';
export { useNotes } from '@/features/library/sdk/queries/notes.queries';
export { useTrash } from '@/features/library/sdk/queries/trash.queries';
export { useRelations } from '@/features/library/sdk/queries/relations.queries';
export {
  useItemTypeConversion,
  useItemTypeConversionPreviewQuery,
  type TypeConversionPreview,
} from '@/features/library/sdk/queries/type-conversion.queries';

export {
  useSetMyPublicationMutation,
  useCreateLibraryItemMutation,
  useToggleStarItemMutation,
  useUpdateLibraryItemMutation,
  useDeleteLibraryItemsMutation,
  useBatchRestoreItemsMutation,
  useBatchPurgeItemsMutation,
  useLibraryItemsQuery,
  usePrefetchNextLibraryItemsPage,
  normalizeSpaceId,
  useItemTypes,
  useViewItems,
  useLibraryCountsQuery,
  useImportFromUserMutation,
  useLibraryCacheSynchronizer,
  useLibraryBootstrapQuery,
} from '@/features/library/sdk/queries/catalog.queries';
import { useLibraryUIStore } from '@/features/library/core/store/ui.store';
import { useRetraction } from '@/features/library/subsystems/curation/sdk/curation.queries';
import {
  DEFAULT_CITATION_STYLES,
  getCleanStyleLabel,
} from '@/features/library/domain/citations';
import { getAssignedCollectionIds } from '@/features/library/domain/metadata/mapper';
import type { Item, Collection, CslStyle } from '@/features/library/types/core.types';

interface UseItemActionHandlersOptions {
  spaceId?: string;
  isMenuOpen?: boolean;
  onOpenItem?: (id: string) => void;
  onOpenInNewTab?: (id: string) => void;
  onAddToCollection?: (collectionId: string) => void;
  onMoveToCollection?: (collectionId: string) => void;
  onAfterAction?: () => void;
}

interface CitationStyleOption {
  id: string;
  label: string;
}

/**
 * Shared Action & Citation Orchestration Hook for Library Item Row Actions & Context Menus.
 *
 * Eliminates duplicated mutation wiring and citation style resolution across
 * `ItemRowActions` and `ItemContextMenu`.
 */
export function useItemActionHandlers(
  item: Item,
  options: UseItemActionHandlersOptions = {},
) {
  const {
    spaceId,
    isMenuOpen = false,
    onOpenItem,
    onOpenInNewTab,
    onAddToCollection,
    onMoveToCollection,
    onAfterAction,
  } = options;

  const router = useRouter();
  const effectiveSpaceId = spaceId || '';

  const assignCollectionItemsMutation = useAssignCollectionItemsMutation(effectiveSpaceId);
  const reResolveMutation = useReResolveItemMetadataMutation(effectiveSpaceId);
  const setMyPublicationMutation = useSetMyPublicationMutation(effectiveSpaceId);
  const { flagItem, unflagItem } = useRetraction(effectiveSpaceId, { includeItems: false });
  const { data: serverStyles = [] } = useCitationStyles(effectiveSpaceId, { enabled: isMenuOpen });
  const { onboarding } = useOnboardingPreferences();
  const preferredCslStyle: CslStyle = onboarding?.citationStyle
    ? normalizeCitationStyleId(onboarding.citationStyle)
    : 'apa-7th';

  const hasReadableDocument = Boolean(
    item.hasFile ||
      (item.attachmentCount ?? 0) > 0 ||
      item.fileUrl ||
      (Array.isArray(item.attachments) && item.attachments.length > 0),
  );

  const availableStyles = useMemo<CitationStyleOption[]>(() => {
    const filteredServerStyles = serverStyles.filter(
      (s) => s.id !== 'bibtex' && s.id !== 'ris' && s.id !== 'auto' && s.id !== 'auto-numeric',
    );
    const baseList =
      filteredServerStyles.length > 0
        ? filteredServerStyles.map((s) => ({
            id: s.id,
            label: s.shortTitle || s.name || getCleanStyleLabel(s.id),
          }))
        : DEFAULT_CITATION_STYLES.map((s) => ({
            id: s.id,
            label: getCleanStyleLabel(s.id, s.label),
          }));
    return [...baseList].sort((a, b) => {
      if (a.id === preferredCslStyle && b.id !== preferredCslStyle) return -1;
      if (b.id === preferredCslStyle && a.id !== preferredCslStyle) return 1;
      return 0;
    });
  }, [serverStyles, preferredCslStyle]);

  const isStarred =
    item.isStarred ||
    (typeof item.rating === 'number' && item.rating > 0);

  const handleOpen = useCallback(() => {
    onAfterAction?.();
    if (!hasReadableDocument) {
      toast.info('This reference has no readable document', {
        description: 'Attach a PDF, EPUB, or web snapshot before opening Reader.',
        id: 'reader-document-required',
      });
      return;
    }
    if (onOpenItem) {
      onOpenItem(item.id);
    } else {
      router.push(buildReaderPaperUrl(item.id, { spaceId: effectiveSpaceId }));
    }
  }, [item.id, effectiveSpaceId, hasReadableDocument, onAfterAction, onOpenItem, router]);

  const handleOpenInNewTab = useCallback(() => {
    onAfterAction?.();
    if (!hasReadableDocument) {
      toast.info('This reference has no readable document', {
        description: 'Attach a PDF, EPUB, or web snapshot before opening Reader.',
        id: 'reader-document-required',
      });
      return;
    }
    if (onOpenInNewTab) {
      onOpenInNewTab(item.id);
    } else {
      openInNewTab(buildReaderPaperUrl(item.id, { spaceId: effectiveSpaceId }));
    }
  }, [item.id, effectiveSpaceId, hasReadableDocument, onAfterAction, onOpenInNewTab]);

  const handleCopyBibliography = useCallback(
    async (style: CslStyle = preferredCslStyle) => {
      onAfterAction?.();
      const retractedCount = isItemRetracted(item) ? 1 : 0;
      if (style === 'bibtex') {
        await executeExportAllBibtex([item], effectiveSpaceId, 1, retractedCount);
        return;
      }
      await executeCopyMultiCite([item], effectiveSpaceId, style, retractedCount);
    },
    [effectiveSpaceId, item, onAfterAction, preferredCslStyle],
  );

  const handleCopyInTextCitation = useCallback(
    async (style: CslStyle = preferredCslStyle) => {
      onAfterAction?.();
      const retractedCount = isItemRetracted(item) ? 1 : 0;
      await executeCopyInTextCite([item], effectiveSpaceId, style, retractedCount);
    },
    [effectiveSpaceId, item, onAfterAction, preferredCslStyle],
  );

  const handleCopyCitationKey = useCallback(
    (prefixLabel = 'Copied citation key') => {
      onAfterAction?.();
      const effectiveCiteKey = item.citationKey?.trim();
      if (effectiveCiteKey) {
        void copyToClipboard(effectiveCiteKey);
        toast.success(`${prefixLabel}: ${effectiveCiteKey}`, {
          id: 'library-clipboard',
        });
      } else {
        toast.info('Item does not have a citation key', {
          id: 'library-clipboard',
        });
      }
    },
    [item.citationKey, onAfterAction],
  );

  const handleRefreshMetadata = useCallback(() => {
    onAfterAction?.();
    void reResolveMutation.mutateAsync({
      itemId: item.id,
      attachOaPdf: true,
    });
  }, [item.id, onAfterAction, reResolveMutation]);

  const openModal = useLibraryUIStore((s) => s.openModal);

  const handleToggleMyPublications = useCallback(() => {
    onAfterAction?.();
    if (item.isMyPublication) {
      void setMyPublicationMutation.mutateAsync({
        itemId: item.id,
        isMyPublication: false,
      });
    } else {
      openModal('MY_PUBLICATION_CONFIRM', { item });
    }
  }, [item, onAfterAction, openModal, setMyPublicationMutation]);

  const handleToggleRetraction = useCallback(() => {
    onAfterAction?.();
    if (item.isRetracted) {
      void unflagItem(item.id);
    } else {
      void flagItem({
        itemId: item.id,
        data: {
          nature: 'retraction',
          reason: 'Manually flagged as retracted by user',
        },
      });
    }
  }, [flagItem, item.id, item.isRetracted, onAfterAction, unflagItem]);

  const handleSelectCollection = useCallback(
    async (col: Collection) => {
      onAfterAction?.();
      if (onAddToCollection) {
        onAddToCollection(col.id);
        return;
      }
      if (onMoveToCollection) {
        onMoveToCollection(col.id);
        return;
      }
      try {
        await assignCollectionItemsMutation.mutateAsync({
          collectionId: col.id,
          itemIds: [item.id],
        });
        toast.success(`Added to "${col.name}"`);
      } catch (err) {
        toast.error('Failed to add to collection', {
          description: err instanceof Error ? err.message : String(err),
        });
      }
    },
    [
      assignCollectionItemsMutation,
      item.id,
      onAddToCollection,
      onAfterAction,
      onMoveToCollection,
    ],
  );

  return {
    availableStyles,
    preferredCslStyle,
    isStarred,
    isUserScope: !isProjectSpace(effectiveSpaceId),
    isRetracted: isItemRetracted(item),
    isMyPublication: Boolean(item.isMyPublication),
    handleOpen,
    handleOpenInNewTab,
    handleCopyBibliography,
    handleCopyInTextCitation,
    handleCopyCitationKey,
    handleRefreshMetadata,
    handleToggleMyPublications,
    handleToggleRetraction,
    handleSelectCollection,
  };
}

/**
 * Hook to handle dragging and dropping items directly into the "My Publications" system collection.
 * Conforms to SC-009 by abstracting queryClient/ItemsService lookup into a coordinator hook.
 */
export function useDropToMyPublications(effectiveSpaceId: string = '') {
  const queryClient = useQueryClient();
  const openModal = useLibraryUIStore((s) => s.openModal);

  return useCallback(
    async (ids: string[]) => {
      if (!ids || ids.length === 0) return;
      const targetId = ids[0];
      try {
        const cachedRaw = resolveCachedItemFromScope(
          queryClient,
          effectiveSpaceId,
          targetId,
        );
        let item: Item | undefined = isRecord(cachedRaw) ? mapBackendItem(cachedRaw) : undefined;
        if (!item) {
          item = (await fetchLibraryItemById(effectiveSpaceId, targetId)) ?? undefined;
        }
        if (item) {
          openModal('MY_PUBLICATION_CONFIRM', { item, itemIds: ids });
        }
      } catch {
        toast.error('Failed to prepare item for My Publications', { id: 'drop-to-my-pub-error' });
      }
    },
    [queryClient, effectiveSpaceId, openModal],
  );
}

interface UseLibraryItemOperationsOptions {
  itemsById: Map<string, Item>;
  isTrash?: boolean;
  collectionId?: string;
  propOnMoveToCollection?: (itemId: string, collectionId: string) => void;
  onRestoreItems?: (ids: string[]) => void;
  onPermanentDeleteItems?: (ids: string[]) => void;
  toggleStarMutation: {
    mutate: (args: { id: string; isStarred: boolean }) => void;
    mutateAsync?: (args: { id: string; isStarred: boolean }) => Promise<unknown>;
  };
  deleteMutation: {
    mutate: (ids: string[], options?: { onSuccess?: () => void }) => void;
    mutateAsync?: (ids: string[]) => Promise<unknown>;
  };
  restoreMutation: {
    mutate: (ids: string[], options?: { onSuccess?: () => void }) => void;
    mutateAsync?: (ids: string[]) => Promise<unknown>;
  };
  purgeMutation: {
    mutate: (ids: string[], options?: { onSuccess?: () => void }) => void;
  };
  moveMutation: {
    mutateAsync: (args: {
      targetCollectionId: string | null;
      itemIds: string[];
      sourceCollectionId?: string | null;
      spaceId?: string;
    }) => Promise<unknown>;
  };
  detachMutation?: {
    mutateAsync: (args: { collectionId: string; itemIds: string[] }) => Promise<unknown>;
  };
  assignMutation?: {
    mutateAsync: (args: { collectionId: string; itemIds: string[] }) => Promise<unknown>;
  };
}

/**
 * useLibraryItemOperations
 * Centralizes granular document CRUD operations (Star, Delete, Restore, Permanent Purge, Move)
 * with robust processing item guards, user-facing notifications, and stable references.
 */
export function useLibraryItemOperations(options: UseLibraryItemOperationsOptions) {
  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  });

  const openModal = useLibraryUIStore((s) => s.openModal);

  const handleToggleStar = useCallback(
    (item: Item, isStarred: boolean) => {
      if (!isPersistedLibraryItem(item)) return;
      const toggleStarMutation = optionsRef.current.toggleStarMutation;
      if (toggleStarMutation.mutateAsync) {
        void useLibraryCommandStore
          .getState()
          .executeCommand(
            createToggleStarCommand({
              itemId: item.id,
              itemTitle: item.title,
              newStarred: !isStarred,
              toggleStarMutation: { mutateAsync: toggleStarMutation.mutateAsync },
            }),
            { silentToast: true },
          )
          .catch(() => undefined);
        return;
      }
      toggleStarMutation.mutate({
        id: item.id,
        isStarred: !isStarred,
      });
    },
    [],
  );

  const handleDelete = useCallback(
    (id: string) => {
      const opts = optionsRef.current;
      const targetItem = opts.itemsById.get(id);
      const isProcessing =
        !isPersistedItemId(id) ||
        (targetItem ? !isPersistedLibraryItem(targetItem) : false);
      if (isProcessing) {
        toast.warning(
          'Cannot delete an item that is currently uploading or processing',
          { id: 'library-item-guard' },
        );
        return;
      }

      const clearSelectionIfAffected = () => {
        useLibraryUIStore.getState().evictItems([id]);
      };

      if (opts.isTrash) {
        openModal('DELETE_CONFIRM', { itemIds: [id], permanent: true });
      } else if (opts.deleteMutation.mutateAsync && opts.restoreMutation.mutateAsync) {
        void useLibraryCommandStore
          .getState()
          .executeCommand(
            createTrashCommand({
              itemIds: [id],
              itemTitle: targetItem?.title,
              deleteMutation: { mutateAsync: opts.deleteMutation.mutateAsync },
              restoreMutation: { mutateAsync: opts.restoreMutation.mutateAsync },
              onExecuted: () => {
                clearSelectionIfAffected();
              },
            }),
            { silentToast: true },
          )
          .catch(() => undefined);
      } else {
        opts.deleteMutation.mutate([id], {
          onSuccess: () => {
            clearSelectionIfAffected();
          },
        });
      }
    },
    [openModal],
  );

  const handleRestore = useCallback(
    (id: string) => {
      const opts = optionsRef.current;
      const targetItem = opts.itemsById.get(id);
      if (opts.restoreMutation.mutateAsync && opts.deleteMutation.mutateAsync) {
        void useLibraryCommandStore
          .getState()
          .executeCommand(
            createRestoreCommand({
              itemIds: [id],
              itemTitle: targetItem?.title,
              restoreMutation: { mutateAsync: opts.restoreMutation.mutateAsync },
              deleteMutation: { mutateAsync: opts.deleteMutation.mutateAsync },
              onExecuted: () => opts.onRestoreItems?.([id]),
            }),
            { silentToast: true },
          )
          .catch(() => undefined);
      } else if (opts.onRestoreItems) {
        opts.onRestoreItems([id]);
      } else {
        opts.restoreMutation.mutate([id]);
      }
    },
    [],
  );

  const handlePurge = useCallback(
    (id: string) => {
      const opts = optionsRef.current;
      const targetItem = opts.itemsById.get(id);
      const isProcessing =
        !isPersistedItemId(id) ||
        (targetItem ? !isPersistedLibraryItem(targetItem) : false);
      if (isProcessing) {
        toast.warning(
          'Cannot delete an item that is currently uploading or processing',
          { id: 'library-item-guard' },
        );
        return;
      }
      if (opts.onPermanentDeleteItems) {
        opts.onPermanentDeleteItems([id]);
      } else {
        useLibraryUIStore.getState().openModal('DELETE_CONFIRM', {
          itemIds: [id],
          permanent: true,
          itemTitle: targetItem?.title,
        });
      }
    },
    [],
  );

  const handleMoveToCollection = useCallback(
    async (itemId: string, targetCollectionId: string) => {
      const opts = optionsRef.current;
      if (opts.propOnMoveToCollection) {
        opts.propOnMoveToCollection(itemId, targetCollectionId);
        return;
      }
      const targetItem = opts.itemsById.get(itemId);
      const previousCollectionsByItem = new Map<string, string[]>();
      if (targetItem) {
        const assigned = getAssignedCollectionIds(targetItem);
        if (assigned.length > 0) {
          previousCollectionsByItem.set(itemId, assigned);
        }
      }
      void useLibraryCommandStore
        .getState()
        .executeCommand(
          createMoveItemsCommand({
            itemIds: [itemId],
            sourceCollectionId: opts.collectionId || null,
            targetCollectionId,
            previousCollectionsByItem,
            moveMutation: opts.moveMutation,
            detachMutation: opts.detachMutation,
            assignMutation: opts.assignMutation,
          }),
        )
        .catch(() => undefined);
    },
    [],
  );

  return {
    handleToggleStar,
    handleDelete,
    handleRestore,
    handlePurge,
    handleMoveToCollection,
  };
}

