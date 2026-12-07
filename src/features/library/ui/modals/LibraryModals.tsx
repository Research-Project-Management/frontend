'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  useLibraryUIStore,
  type LibraryModalType,
} from '@/features/library/core/store/ui.store';
import { useActiveLibrarySpace } from '@/features/library/core/coordinator/navigation.coordinator';
import { useProcessModalStore } from '@/features/library/subsystems/ingestion/core/process-modal.store';
import { useResumeBatchPolling } from '@/features/library/subsystems/ingestion/core/ingestion.coordinator';
import { subscribeFeedAutoTitle } from '@/features/library/subsystems/feeds/core/feeds.coordinator';
import {
  useBatchRestoreItemsMutation,
  useUpdateLibraryItemMutation,
  useLibraryCacheSynchronizer,
  useSetMyPublicationMutation,
} from '@/features/library/core/coordinator/item-action.coordinator';
import {
  useLibraryCommandStore,
  buildPreConversionSnapshot,
  createConvertItemTypeCommand,
} from '@/features/library/core/manager/command.manager';
import {
  mergeDuplicatesWithUndo,
  useMergeDuplicates,
  useDismissDuplicatesMutation,
} from '@/features/library/subsystems/curation/core/curation.coordinator';
import {
  useFetchFeed,
  useSubscribeFeedMutation,
} from '@/features/library/subsystems/feeds/core/feeds.coordinator';
import {
  useTrackedIdentifierIngestion,
} from '@/features/library/subsystems/ingestion/core/ingestion.coordinator';
import { useItemTypeConversion } from '@/features/library/core/coordinator/item-action.coordinator';
import type { SavedFeedSubscription } from '@/features/library/types/ingestion.types';
import type { AddFeedFormValues } from '@/features/library/types/core.types';
import { parseBatchIdentifiersInput } from '@/features/library/core/view-models/library.view-model';
import type { Item } from '@/features/library/types/core.types';
import { ALL_ITEM_TYPES_FLAT } from '@/features/library/core/view-models/library.view-model';
import {
  type LibraryModalPayload,
  type ModalHostProps,
  CollectionModalsHost,
  WorkspaceIntegrationsModalsHost,
  DestructiveItemModalsHost,
  SavedSearchModalHost,
} from './ModalHosts';

export {
  type LibraryModalPayload,
  type ModalHostProps,
  CollectionModalsHost,
  WorkspaceIntegrationsModalsHost,
  DestructiveItemModalsHost,
  SavedSearchModalHost,
};

const ProcessModal = dynamic(() => import('@/features/library/subsystems/ingestion/ui/ProcessModal'), { ssr: false });
const AddLinkModal = dynamic(
  () => import('@/features/library/subsystems/ingestion/ui/AddLinkModal').then((m) => m.AddLinkModal),
  { ssr: false },
);
const ImportPersonalModal = dynamic(() => import('@/features/library/subsystems/ingestion/ui/ImportPersonalModal'), { ssr: false });
const TypeConversionModal = dynamic(
  () => import('./TypeConversionModal').then((m) => m.TypeConversionModal),
  { ssr: false },
);
const MergeModal = dynamic(() => import('@/features/library/subsystems/curation/ui/MergeModal'), { ssr: false });
const UploadFilesModal = dynamic(() => import('@/features/library/subsystems/ingestion/ui/UploadFilesModal'), { ssr: false });
const AddFeedModal = dynamic(() => import('@/features/library/subsystems/feeds/ui/AddFeedModal'), { ssr: false });
const EditFeedModal = dynamic(
  () => import('@/features/library/subsystems/feeds/ui/AddFeedModal').then((m) => m.EditFeedModal),
  { ssr: false },
);
const CslStyleSearchModal = dynamic(
  () => import('./CslStyleSearchModal').then((m) => m.CslStyleSearchModal),
  { ssr: false },
);
const MyPublicationModal = dynamic(
  () => import('./MyPublicationModal').then((m) => m.MyPublicationModal),
  { ssr: false },
);

/**
 * 4. CurationModalsHost
 * Only mounts duplicate merge, duplicate dismiss, item type conversion, and item update hooks when open.
 * Pushes reversible Undo/Redo commands onto `useLibraryCommandStore`.
 */
function CurationModalsHost({
  activeModal,
  payload,
  effectiveSpaceId,
  closeModal,
}: ModalHostProps) {
  const clearSelection = useLibraryUIStore((s) => s.clearSelection);
  const {
    invalidateScopeItemsAndCounts,
    resolveCachedItem,
    syncConvertedOrPatchedItem,
  } = useLibraryCacheSynchronizer(effectiveSpaceId);

  const mergeDuplicatesMutation = useMergeDuplicates(effectiveSpaceId);
  const dismissDuplicatesMutation = useDismissDuplicatesMutation(effectiveSpaceId);
  const restoreItemsMutation = useBatchRestoreItemsMutation(effectiveSpaceId);
  const updateItemMutation = useUpdateLibraryItemMutation(effectiveSpaceId);
  const { convertAsync } = useItemTypeConversion(effectiveSpaceId);
  const executeCommand = useLibraryCommandStore((s) => s.executeCommand);
  const pushExecutedCommand = useLibraryCommandStore((s) => s.pushExecutedCommand);

  const isConvertOpen = activeModal === 'TYPE_CONVERSION';
  const isMergeOpen = activeModal === 'MERGE_DUPLICATES';

  const sourceItemForConversion = React.useMemo<Item | undefined>(() => {
    const targetId = payload?.item?.id || payload?.itemId;
    const cached = targetId ? resolveCachedItem(targetId, effectiveSpaceId) : undefined;
    if (payload?.item && cached) {
      return { ...cached, ...payload.item };
    }
    if (payload?.item) return payload.item;
    if (cached) return cached;
    return undefined;
  }, [effectiveSpaceId, payload?.item, payload?.itemId, resolveCachedItem]);

  const mergeDuplicates = payload?.items || payload?.duplicates || [];

  const handleMergeDuplicates = async (
    masterPaper: Item,
    mergedFields: Record<string, unknown>,
    duplicateIdsToDelete: string[],
  ) => {
    await mergeDuplicatesWithUndo({
      masterPaper,
      mergedFields,
      duplicateIdsToDelete,
      effectiveSpaceId: effectiveSpaceId,
      resolveCachedItem,
      executeCommand,
      mergeMutation: mergeDuplicatesMutation,
      restoreMutation: restoreItemsMutation,
      updateItemMutation,
      invalidateScopeItemsAndCounts,
    });

    clearSelection();
    closeModal();
  };

  const handleDismissDuplicates = async (itemIds: string[]) => {
    if (payload?.onDismissDuplicate) {
      await payload.onDismissDuplicate(itemIds);
    } else {
      await dismissDuplicatesMutation.mutateAsync(itemIds);
    }
    clearSelection();
    closeModal();
  };

  if (isConvertOpen) {
    if (!sourceItemForConversion || !payload?.targetType) {
      return null;
    }
    const targetType = payload.targetType;
    const targetTypeLabel =
      ALL_ITEM_TYPES_FLAT.find((t) => t.value === targetType)?.label || targetType;
    const preConversionSnapshot: Partial<Item> =
      buildPreConversionSnapshot(sourceItemForConversion);

    return (
      <TypeConversionModal
        open={isConvertOpen}
        onOpenChange={(open) => !open && closeModal()}
        item={sourceItemForConversion}
        targetType={targetType}
        spaceId={effectiveSpaceId}
        onSuccess={(updatedItem: Item, retainUnmapped?: boolean) => {
          const targetItemId =
            updatedItem?.id || sourceItemForConversion?.id || payload?.itemId;
          if (!targetItemId || !updatedItem) {
            void invalidateScopeItemsAndCounts(effectiveSpaceId);
          }

          if (
            targetItemId &&
            preConversionSnapshot &&
            preConversionSnapshot.itemType &&
            preConversionSnapshot.itemType !== targetType
          ) {
            pushExecutedCommand(
              createConvertItemTypeCommand({
                itemId: targetItemId,
                itemTitle: preConversionSnapshot.title || updatedItem?.title,
                sourceItem: preConversionSnapshot,
                targetType,
                targetTypeLabel,
                retainUnmappedInExtra: retainUnmapped ?? true,
                convertType: convertAsync,
                applyMetadataPatch: (itemId, patch) =>
                  updateItemMutation.mutateAsync({
                    itemId,
                    data: patch,
                    silent: true,
                  }),
                onStateSynced: (syncedItem) => {
                  if (syncedItem) {
                    syncConvertedOrPatchedItem(targetItemId, syncedItem, effectiveSpaceId);
                  } else {
                    void invalidateScopeItemsAndCounts(effectiveSpaceId);
                  }
                },
              }),
              { silentToast: true },
            );
          }

          closeModal();
        }}
      />
    );
  }

  if (isMergeOpen && mergeDuplicates.length >= 2) {
    return (
      <MergeModal
        open={isMergeOpen}
        onOpenChange={(open) => !open && closeModal()}
        duplicates={mergeDuplicates}
        recommendedMasterId={payload?.recommendedMasterId}
        onMerge={handleMergeDuplicates}
        onDismissDuplicate={handleDismissDuplicates}
      />
    );
  }

  return null;
}

/**
 * 5. IngestionAndUtilityModalsHost
 * Lazy host for identifier link ingestion, PDF upload, personal library import, feeds, and CSL style picker.
 */
function IngestionAndUtilityModalsHost({
  activeModal,
  payload,
  effectiveSpaceId,
  closeModal,
}: ModalHostProps) {
  const runTrackedIdentifierIngestion = useTrackedIdentifierIngestion(effectiveSpaceId);
  const { name: activeSpaceName } = useActiveLibrarySpace();
  const addProcessingItem = useProcessModalStore((s) => s.addProcessingItem);
  const dismissProcessingItem = useProcessModalStore((s) => s.dismissProcessingItem);
  const { invalidateScopeItemsAndCounts } = useLibraryCacheSynchronizer(effectiveSpaceId);

  const isImportFromUserOpen = activeModal === 'IMPORT_FROM_USER';
  const existingProjectTitles = React.useMemo(() => {
    if (payload?.existingTitles && Array.isArray(payload.existingTitles)) {
      return payload.existingTitles;
    }
    return [] as string[];
  }, [payload?.existingTitles]);

  const [isSubmittingLink, setIsSubmittingLink] = React.useState(false);
  const router = useRouter();
  const setMyPublicationMutation = useSetMyPublicationMutation(effectiveSpaceId);
  const { mutateAsync: subscribeFeed } = useSubscribeFeedMutation(effectiveSpaceId);
  const { mutateAsync: fetchAcademicFeed } = useFetchFeed();
  const [isSubmittingFeed, setIsSubmittingFeed] = React.useState(false);

  const handleAddFeedSubmit = async (data: AddFeedFormValues) => {
    setIsSubmittingFeed(true);
    try {
      const newFeed = await subscribeFeedAutoTitle({
        data,
        fetchAcademicFeed,
        subscribeFeed,
      });
      toast.success(`Subscribed to "${newFeed.name}"`, { id: 'feed-subscribe' });
      await invalidateScopeItemsAndCounts(effectiveSpaceId);
      closeModal();
      if (newFeed.id) {
        const feedBasePath =
          effectiveSpaceId && effectiveSpaceId !== 'user'
            ? `/projects/${encodeURIComponent(effectiveSpaceId)}/library`
            : '/library';
        router.push(`${feedBasePath}/feeds/${newFeed.id}`);
      }
    } catch (err: unknown) {
      toast.error('Failed to subscribe to feed', { id: 'feed-subscribe' });
      throw err;
    } finally {
      setIsSubmittingFeed(false);
    }
  };

  const handleAddLinkSubmit = async (data: {
    url: string;
    title?: string;
    attachOaPdf?: boolean;
    saveSnapshot?: boolean;
  }) => {
    const raw = (data.url || '').trim();
    if (!raw) return;

    const batchItems = parseBatchIdentifiersInput(raw);
    const inputsToIngest =
      batchItems.length > 1 ? batchItems.map((entry) => entry.raw) : [raw];

    setIsSubmittingLink(true);
    try {
      if (inputsToIngest.length > 1) {
        closeModal();
        await Promise.allSettled(
          inputsToIngest.map((singleInput) =>
            runTrackedIdentifierIngestion({
              rawInput: singleInput,
              title: undefined,
              attachOaPdf: data.attachOaPdf,
              saveSnapshot: data.saveSnapshot,
              collectionId: payload?.collectionId,
              onCloseModal: () => {},
              onAddProvisionalItem: addProcessingItem,
              onDismissProvisionalItem: dismissProcessingItem,
            }),
          ),
        );
      } else {
        await runTrackedIdentifierIngestion({
          rawInput: inputsToIngest[0]!,
          title: data.title,
          attachOaPdf: data.attachOaPdf,
          saveSnapshot: data.saveSnapshot,
          collectionId: payload?.collectionId,
          rethrowOnError: true,
          onCloseModal: closeModal,
          onAddProvisionalItem: addProcessingItem,
          onDismissProvisionalItem: dismissProcessingItem,
        });
      }
    } finally {
      setIsSubmittingLink(false);
    }
  };

  if (activeModal === 'ADD_BY_IDENTIFIER') {
    return (
      <AddLinkModal
        open={true}
        onOpenChange={(open) => !open && closeModal()}
        onSubmit={handleAddLinkSubmit}
        isPending={isSubmittingLink}
      />
    );
  }

  if (isImportFromUserOpen) {
    return (
      <ImportPersonalModal
        open={true}
        onOpenChange={(open) => !open && closeModal()}
        spaceId={effectiveSpaceId}
        projectName={activeSpaceName || 'Project'}
        existingTitles={existingProjectTitles}
        onSuccess={() => {
          void invalidateScopeItemsAndCounts(effectiveSpaceId);
          closeModal();
        }}
      />
    );
  }

  if (activeModal === 'UPLOAD_PDF') {
    return (
      <UploadFilesModal
        open={true}
        onOpenChange={(open) => !open && closeModal()}
        spaceId={effectiveSpaceId}
        defaultCollectionId={payload?.collectionId || ''}
        initialFiles={payload?.files || payload?.initialFiles || []}
        mode={payload?.mode === 'folder' ? 'folder' : 'file'}
        onSuccess={() => {
          closeModal();
        }}
      />
    );
  }

  if (activeModal === 'ADD_FEED') {
    return (
      <AddFeedModal
        open={true}
        onOpenChange={(open) => !open && closeModal()}
        onSubmit={handleAddFeedSubmit}
        isPending={isSubmittingFeed}
        spaceId={effectiveSpaceId}
      />
    );
  }

  if (activeModal === 'EDIT_FEED') {
    return (
      <EditFeedModal
        open={true}
        onOpenChange={(open) => !open && closeModal()}
        feed={payload?.feed as SavedFeedSubscription | null}
        spaceId={effectiveSpaceId}
      />
    );
  }

  if (activeModal === 'CSL_STYLE_MANAGER') {
    return (
      <CslStyleSearchModal
        open={true}
        onOpenChange={(open) => !open && closeModal()}
        currentStyleId={
          typeof payload?.currentStyleId === 'string'
            ? payload.currentStyleId
            : undefined
        }
        onSelectStyle={(style) => {
          if (typeof payload?.onSelectStyle === 'function') {
            payload.onSelectStyle(style);
          }
          closeModal();
        }}
      />
    );
  }

  if (activeModal === 'MY_PUBLICATION_CONFIRM') {
    const targetItem = payload?.item as Item | undefined;
    const targetItemIds =
      Array.isArray(payload?.itemIds) && payload.itemIds.length > 0
        ? (payload.itemIds as string[])
        : targetItem
          ? [targetItem.id]
          : [];
    const customOnConfirm = payload?.onConfirm as
      | ((opts: {
          contributorId?: string | null;
          isPublic?: boolean;
          openAccessLicense?: string | null;
          includeAttachments?: boolean;
        }) => Promise<void> | void)
      | undefined;

    return (
      <MyPublicationModal
        open={true}
        onOpenChange={(open) => !open && closeModal()}
        item={targetItem}
        onConfirm={async (options) => {
          if (typeof customOnConfirm === 'function') {
            await customOnConfirm(options);
          } else if (targetItemIds.length > 0) {
            for (const itemId of targetItemIds) {
              await setMyPublicationMutation.mutateAsync({
                itemId,
                isMyPublication: true,
                options: itemId === targetItem?.id ? options : { ...options, contributorId: null },
              });
            }
          }
          closeModal();
        }}
      />
    );
  }

  return null;
}

/**
 * Declarative Strategy Registry mapping every `LibraryModalType` to its lazy host container.
 * Ensures zero modal-specific TanStack Query / Mutation hooks subscribe when `activeModal === null`.
 */
const ACTIVE_MODAL_REGISTRY: Partial<
  Record<LibraryModalType, React.ComponentType<ModalHostProps>>
> = {
  CREATE_COLLECTION: CollectionModalsHost,
  EXPORT_LIBRARY: WorkspaceIntegrationsModalsHost,
  FEEDS_MANAGER: WorkspaceIntegrationsModalsHost,
  DELETE_CONFIRM: DestructiveItemModalsHost,
  EMPTY_TRASH: DestructiveItemModalsHost,
  MERGE_DUPLICATES: CurationModalsHost,
  TYPE_CONVERSION: CurationModalsHost,
  SAVED_SEARCH: SavedSearchModalHost,
  ADD_BY_IDENTIFIER: IngestionAndUtilityModalsHost,
  IMPORT_FROM_USER: IngestionAndUtilityModalsHost,
  UPLOAD_PDF: IngestionAndUtilityModalsHost,
  ADD_FEED: IngestionAndUtilityModalsHost,
  EDIT_FEED: IngestionAndUtilityModalsHost,
  CSL_STYLE_MANAGER: IngestionAndUtilityModalsHost,
  MY_PUBLICATION_CONFIRM: IngestionAndUtilityModalsHost,
};

/**
 * LibraryModals Container (Lazy Host + Strategy Registry Pattern)
 * Mounts once at the workspace root and delegates modal-specific TanStack Query / Mutation hooks
 * to dedicated lazy host containers in `ACTIVE_MODAL_REGISTRY` only when `activeModal` is non-null.
 */
export function LibraryModals({ spaceId }: { spaceId?: string }) {
  const activeModal = useLibraryUIStore((s) => s.activeModal);
  const modalProps = useLibraryUIStore((s) => s.modalProps);
  const closeModal = useLibraryUIStore((s) => s.closeModal);
  const { isProject, spaceId: activeSpaceId } = useActiveLibrarySpace();
  const effectiveSpaceId =
    spaceId || (isProject ? activeSpaceId : 'user');

  // Standalone Process / Metadata Retrieval Modal State & Handlers
  const processModalState = useProcessModalStore((s) => s.state);
  const closeProcessModal = useProcessModalStore((s) => s.closeModal);
  const minimizeProcessModal = useProcessModalStore((s) => s.minimizeModal);
  const restoreProcessModal = useProcessModalStore((s) => s.restoreModal);

  // Resume polling on reload if there is an in-progress batch run
  useResumeBatchPolling(
    processModalState.data?.spaceId || effectiveSpaceId,
    processModalState.runId,
    processModalState.isComplete,
  );

  const ActiveModalHost = activeModal
    ? ACTIVE_MODAL_REGISTRY[activeModal]
    : undefined;

  return (
    <>
      {activeModal && ActiveModalHost && (
        <ActiveModalHost
          activeModal={activeModal}
          payload={modalProps as LibraryModalPayload}
          effectiveSpaceId={effectiveSpaceId}
          closeModal={closeModal}
        />
      )}

      {(processModalState.isOpen || processModalState.isMinimized) && (
        <ProcessModal
          state={processModalState}
          onClose={closeProcessModal}
          onMinimize={minimizeProcessModal}
          onRestore={restoreProcessModal}
        />
      )}
    </>
  );
}

export default LibraryModals;
