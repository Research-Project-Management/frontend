'use client';

import React, { useMemo, useSyncExternalStore } from "react";
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ShieldAlert, FileEdit, LoaderCircle } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { useActiveLibrarySpace } from '@/features/library/core/coordinator/navigation.coordinator';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/shared/components/ui/tooltip';
import type { Collection, CslStyle, Item } from '@/features/library/types/core.types';
import { useLibraryBatchCoordinator } from '@/features/library/core/coordinator/batch-action.coordinator';
import {
  executeCopyMultiCite,
  executeCopyInTextCite,
  executeExportAllBibtex,
  executeDownloadBibFile,
  normalizeCitationStyleId,
  useCitationStyles,
} from '@/features/library/core/coordinator/citation.coordinator';
import { useBatchRenameAttachmentsMutation } from '@/features/library/core/coordinator/item-action.coordinator';
import { formatCitationStyleLabel } from '@/features/library/core/view-models/library.view-model';
import { useOnboardingPreferences } from '@/features/onboarding/hooks/use-onboarding-preferences';
import { BatchMoveCollectionPopover, BatchCitationExportPopovers, BatchSmartViewActions, BatchLifecycleActions } from '@/features/library/ui/content/BatchBarPopovers';

interface BatchBarProps {
  items?: Item[];
  collectionId?: string | null;
  view?: string;
  collections: Collection[];
  isTrash?: boolean;
  spaceId?: string;
  canEdit?: boolean;
  canDelete?: boolean;
  canPurge?: boolean;
}

const EXCLUDED_CITATION_STYLE_IDS = new Set([
  "bibtex",
  "ris",
  "auto",
  "auto-numeric",
]);

const emptySubscribe = () => () => {};

export function BatchBar({
  items = [],
  collectionId,
  view,
  collections,
  isTrash = false,
  spaceId: propsSpaceId,
  canEdit = true,
  canDelete = canEdit,
  canPurge = canEdit,
}: BatchBarProps) {
  const { isProject: isProjectSpace, spaceId: activeSpaceId, name: activeSpaceName } = useActiveLibrarySpace();
  const effectiveSpaceId =
    propsSpaceId ||
    activeSpaceId || "";

  const coordinator = useLibraryBatchCoordinator({
    items,
    spaceId: effectiveSpaceId,
    collectionId: collectionId || undefined,
    view,
    isTrash,
    canEdit,
    canDelete,
    canPurge,
  });

  const rootLibraryName = isProjectSpace
    ? activeSpaceName || "Project"
    : "My Library";

  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  const {
    selectedCount,
    selectedItems: resolvedItems,
    selectedItemsWithFilesIds: coordinatorFileIds,
    clearSelection: onClearSelection,
    batchMove: onBatchMove,
    batchAssign: onBatchAssign,
    batchDelete: onBatchDelete,
    batchRestore: onBatchRestore,
    batchDetach: onBatchDetach,
    batchMerge: onBatchMerge,
    batchUnstar: onBatchUnstar,
    batchRemoveFromMyPublications: onBatchRemoveFromMyPublications,
    batchRecheckRetraction: onBatchRecheckRetraction,
    batchClearRetractionFlags: onBatchClearRetractionFlags,
    isCheckingRetraction,
    isUnflaggingRetraction,
    hasProcessingSelection,
    processingIds,
    retractedSelected,
  } = coordinator;

  const effectiveView = view ?? coordinator.view;
  const effectiveIsTrash = isTrash || effectiveView === "trash" || coordinator.isTrash;
  const isDuplicatesView = effectiveView === "duplicates";
  const isUnfiledView = effectiveView === "unfiled";
  const isStarredView = effectiveView === "starred";
  const isMyPublicationsView = effectiveView === "my-publications";
  const isRetractedView = effectiveView === "retracted";

  // Target collections available for Move To in the current page context:
  // - Inside a collection: exclude the current collection itself.
  // - Root / Smart views: all collections.
  const targetableCollections = useMemo(
    () =>
      collectionId
        ? collections.filter((c) => c.id !== collectionId)
        : collections,
    [collections, collectionId],
  );

  // Whether "Move to > Root (My Library / Unfile)" is meaningful on the current page:
  const canMoveToRootUnfiled = useMemo(
    () =>
      Boolean(onBatchMove) &&
      !isUnfiledView &&
      (Boolean(collectionId) ||
        resolvedItems.some(
          (it) => Array.isArray(it.collectionIds) && it.collectionIds.length > 0,
        )),
    [onBatchMove, isUnfiledView, collectionId, resolvedItems],
  );

  const showMoveDropdown =
    Boolean(onBatchMove || onBatchAssign) &&
    targetableCollections.length > 0;

  const { onboarding } = useOnboardingPreferences();
  const preferredCslStyle: CslStyle = onboarding?.citationStyle
    ? normalizeCitationStyleId(onboarding.citationStyle)
    : 'apa-7th';

  const { data: serverStyles = [] } = useCitationStyles(effectiveSpaceId, {
    enabled: !effectiveIsTrash && selectedCount > 0,
  });

  const citationStyles = useMemo(
    () =>
      (serverStyles || [])
        .filter((s) => !EXCLUDED_CITATION_STYLE_IDS.has(s.id))
        .map((s) => ({
          id: s.id,
          label: formatCitationStyleLabel(s),
        }))
        .sort((a, b) => {
          if (a.id === preferredCslStyle && b.id !== preferredCslStyle) return -1;
          if (b.id === preferredCslStyle && a.id !== preferredCslStyle) return 1;
          return 0;
        }),
    [serverStyles, preferredCslStyle],
  );

  const renameMutation = useBatchRenameAttachmentsMutation(effectiveSpaceId);

  if (selectedCount === 0) return null;

  const handleBatchRenamePdfs = async () => {
    if (coordinatorFileIds.length === 0) return;
    try {
      await renameMutation.mutateAsync({ itemIds: coordinatorFileIds });
    } catch (_err) {
      // Error toast handled inside renameMutation
    }
  };

  const handleCopyMultiCite = (style: CslStyle = preferredCslStyle) =>
    executeCopyMultiCite(
      resolvedItems,
      effectiveSpaceId,
      style,
      retractedSelected.length,
    );

  const handleCopyInTextCite = (style: CslStyle = "apa") =>
    executeCopyInTextCite(
      resolvedItems,
      effectiveSpaceId,
      style,
      retractedSelected.length,
    );

  const handleExportAllBibtex = () =>
    executeExportAllBibtex(
      resolvedItems,
      effectiveSpaceId,
      selectedCount,
      retractedSelected.length,
    );

  const handleDownloadBibFile = () =>
    executeDownloadBibFile(
      resolvedItems,
      effectiveSpaceId,
      selectedCount,
      retractedSelected.length,
    );

  if (!mounted || typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <AnimatePresence>
      {selectedCount > 0 && (
        <motion.div
          key="batch-selection-bar"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 10 }}
          transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
          role="toolbar"
          aria-label="Library selection actions"
          className="fixed bottom-[calc(3.5rem+env(safe-area-inset-bottom)+0.75rem)] md:bottom-6 left-1/2 -translate-x-1/2 z-40 flex items-center gap-1.5 px-2.5 py-1.5 bg-background border border-border rounded-lg select-none shadow-raised-200 max-w-[calc(100vw-1.5rem)] overflow-x-auto scrollbar-none"
        >
          {/* Selection Count */}
          <div className="flex items-center gap-2 pr-2.5 border-r border-border shrink-0">
            <span className="text-12 font-medium text-foreground whitespace-nowrap">
              <span className="font-mono tabular-nums">{selectedCount}</span>{" "}
              {selectedCount === 1 ? 'item selected' : 'items selected'}
            </span>
            {hasProcessingSelection && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="inline-flex items-center gap-1 rounded-md border border-warning/30 bg-warning/10 px-1.5 py-0.5 text-10 font-medium text-warning whitespace-nowrap">
                    <LoaderCircle className="size-3 shrink-0" strokeWidth={1.5} />
                    {processingIds.size} processing
                  </span>
                </TooltipTrigger>
                <TooltipContent side="top" sideOffset={8}>
                  Finish uploading or processing before using batch actions
                </TooltipContent>
              </Tooltip>
            )}
            {!effectiveIsTrash && retractedSelected.length > 0 && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-10 font-medium bg-destructive/10 text-destructive rounded-md border border-destructive/30 cursor-help">
                    <ShieldAlert
                      className="size-3 text-destructive shrink-0"
                      strokeWidth={1.5}
                    />
                    <span>{retractedSelected.length} retracted</span>
                  </span>
                </TooltipTrigger>
                <TooltipContent side="top" sideOffset={8}>
                  Warning: {retractedSelected.length} selected item(s) have
                  retraction notices
                </TooltipContent>
              </Tooltip>
            )}
          </div>

          {/* Move To / Add To Collection Dropdowns (Non-Trash, Non-Duplicates, Editable) */}
          {showMoveDropdown && onBatchMove && (
            <BatchMoveCollectionPopover
              isUnfiledView={isUnfiledView}
              hasProcessingSelection={hasProcessingSelection}
              canMoveToRootUnfiled={canMoveToRootUnfiled}
              isProjectSpace={isProjectSpace}
              rootLibraryName={rootLibraryName}
              targetableCollections={targetableCollections}
              allCollections={collections}
              onBatchMove={onBatchMove}
              onBatchAssign={onBatchAssign}
            />
          )}

          {/* Smart Views Contextual Actions */}
          <BatchSmartViewActions
            effectiveIsTrash={effectiveIsTrash}
            isDuplicatesView={isDuplicatesView}
            isStarredView={isStarredView}
            isMyPublicationsView={isMyPublicationsView}
            isRetractedView={isRetractedView}
            canEdit={canEdit}
            selectedCount={selectedCount}
            hasProcessingSelection={hasProcessingSelection}
            isCheckingRetraction={isCheckingRetraction}
            isUnflaggingRetraction={isUnflaggingRetraction}
            onBatchMerge={onBatchMerge}
            onBatchUnstar={onBatchUnstar}
            onBatchRemoveFromMyPublications={onBatchRemoveFromMyPublications}
            onBatchRecheckRetraction={onBatchRecheckRetraction}
            onBatchClearRetractionFlags={onBatchClearRetractionFlags}
          />

          {/* Batch Rename PDFs (Only when selected items have attachments and not trash) */}
          {canEdit && !effectiveIsTrash && coordinatorFileIds.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              disabled={hasProcessingSelection || renameMutation.isPending}
              onClick={handleBatchRenamePdfs}
              className="h-8 px-2.5 gap-1.5 text-12 font-medium text-foreground hover:bg-muted rounded-md cursor-pointer transition-colors shadow-none inline-flex items-center relative before:absolute before:-inset-1 md:before:hidden"
            >
              <FileEdit className="size-3.5 shrink-0 text-foreground" />
              <span>Rename PDFs</span>
            </Button>
          )}

          {/* Citation & Export Actions — Hidden on Trash page */}
          {!effectiveIsTrash && (
            <BatchCitationExportPopovers
              citationStyles={citationStyles}
              resolvedItems={resolvedItems}
              effectiveSpaceId={effectiveSpaceId}
              retractedCount={retractedSelected.length}
              onCopyMultiCite={(style) => void handleCopyMultiCite(style)}
              onCopyInTextCite={(style) => void handleCopyInTextCite(style)}
              onExportAllBibtex={() => void handleExportAllBibtex()}
              onDownloadBibFile={() => void handleDownloadBibFile()}
            />
          )}

          {/* Batch Restore / Batch Move to Trash / Batch Purge */}
          <BatchLifecycleActions
            effectiveIsTrash={effectiveIsTrash}
            canEdit={canEdit}
            canDelete={canDelete}
            canPurge={canPurge}
            hasProcessingSelection={hasProcessingSelection}
            onBatchRestore={onBatchRestore}
            onBatchDelete={onBatchDelete}
            onBatchDetach={onBatchDetach}
          />

          {/* Dismiss selection */}
          <div className="ml-0.5 border-l border-border pl-1">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost"
                type="button"
                onClick={onClearSelection}
                className="h-8 w-8 rounded-md text-foreground hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring relative before:absolute before:-inset-2 md:before:hidden"
                aria-label="Clear selection"
              >
                <X className="size-3.5 text-foreground shrink-0" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top" sideOffset={8}>
              Clear selection (Esc)
            </TooltipContent>
          </Tooltip>
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

export default BatchBar;
