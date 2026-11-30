'use client';

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { logger } from '@/shared/lib/logger';
import {
  Download,
  Star,
  FolderInput,
  Trash2,
  RotateCcw,
  Loader2,
  X,
  CheckSquare,
  Square,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import dynamic from 'next/dynamic';

const ConfirmDeleteDialog = dynamic(
  () => import('@/shared/components/ui/confirm-delete-dialog').then((m) => m.ConfirmDeleteDialog),
  { ssr: false }
);
import { useShallow } from 'zustand/react/shallow';
import {
  useBatchDeleteItems,
  useBatchRestoreItems,
  useBatchPermanentDeleteItems,
  useBatchStarItems,
} from '../../hooks/use-storage';
import { downloadFileAuthorized } from '@/shared/lib/file-client';
import type { StorageItem } from '../../types/storage.types';
import {
  useStorageUIStore,
  useStorageSelectionStore,
} from '../../store/storage-ui.store';

export interface BulkActionBarProps {
  items: StorageItem[];
  isTrash?: boolean;
}

export function BulkActionBar({ items, isTrash }: BulkActionBarProps) {
  const { selectedIds, clearSelection, selectAll, isAllSelected } = useStorageSelectionStore(
    useShallow((s) => ({
      selectedIds: s.selectedIds,
      clearSelection: s.clearSelection,
      selectAll: s.selectAll,
      isAllSelected: s.isAllSelected,
    }))
  );
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);

  const { mutateAsync: batchDelete, isPending: isDeleting } = useBatchDeleteItems();
  const { mutateAsync: batchRestore, isPending: isRestoring } = useBatchRestoreItems();
  const { mutateAsync: batchPermanentDelete, isPending: isPermanentDeleting } = useBatchPermanentDeleteItems();
  const { mutateAsync: batchStar, isPending: isStarring } = useBatchStarItems();

  const selectedCount = selectedIds.length;
  const allItemIds = items.map((item) => item.id);
  const allSelected = isAllSelected(allItemIds);

  const selectedItems = items.filter((item) => selectedIds.includes(item.id));
  const hasUnstarred = selectedItems.some((item) => !item.starred);

  // Keyboard shortcut: Escape to clear selection
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && selectedCount > 0 && !isDeleteModalOpen) {
        clearSelection();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedCount, isDeleteModalOpen, clearSelection]);

  if (selectedCount === 0) return null;

  const handleToggleSelectAll = () => {
    if (allSelected) {
      clearSelection();
    } else {
      selectAll(allItemIds);
    }
  };

  const handleBulkDownload = async () => {
    if (selectedIds.length === 0) {
      toast.info('No items selected for download');
      return;
    }

    setIsDownloading(true);
    toast.info(`Packaging ${selectedCount} item(s) into ZIP archive...`);

    try {
      const zipUrl = `/api/v1/experiments/files/bulk-download?ids=${encodeURIComponent(selectedIds.join(','))}`;
      await downloadFileAuthorized(zipUrl, `flux_research_export_${Date.now()}.zip`);
      toast.success('Downloaded ZIP archive');
    } catch (err) {
      logger.error('[BulkActionBar] Failed to trigger bulk ZIP download', err);
      toast.error('Failed to download ZIP archive');
    } finally {
      setIsDownloading(false);
    }
  };

  const handleBulkStar = async () => {
    try {
      await batchStar({ ids: selectedIds, starred: hasUnstarred });
      toast.success(
        hasUnstarred
          ? `Starred ${selectedCount} item(s)`
          : `Removed star from ${selectedCount} item(s)`
      );
    } catch {
      toast.error('Failed to update star status');
    }
  };

  const handleBulkRestore = async () => {
    try {
      await batchRestore(selectedIds);
      toast.success(`Restored ${selectedCount} item(s)`);
      clearSelection();
    } catch {
      toast.error('Failed to restore items');
    }
  };

  const handleConfirmDelete = async () => {
    try {
      if (isTrash) {
        await batchPermanentDelete(selectedIds);
        toast.success(`Permanently deleted ${selectedCount} item(s)`);
      } else {
        await batchDelete(selectedIds);
        toast.success(`Moved ${selectedCount} item(s) to trash`);
      }
      clearSelection();
      setIsDeleteModalOpen(false);
    } catch {
      toast.error(isTrash ? 'Failed to delete items permanently' : 'Failed to move items to trash');
    }
  };

  return (
    <>
      <AnimatePresence>
        <motion.div
          initial={{ opacity: 0, y: 10, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 10, scale: 0.98 }}
          transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
          className="fixed bottom-16 sm:bottom-4 left-1/2 -translate-x-1/2 z-40 max-w-[calc(100vw-1rem)] sm:max-w-max flex items-center gap-1 sm:gap-1.5 p-1 sm:px-3 sm:py-1.5 rounded-md bg-popover border border-border text-popover-foreground text-xs select-none overflow-x-auto no-scrollbar shadow-overlay"
        >
          {/* Select all checkbox toggle */}
          <button
            type="button"
            aria-label={allSelected ? 'Deselect all' : 'Select all'}
            onClick={handleToggleSelectAll}
            className="flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-2 py-1 rounded-md hover:bg-muted transition-colors font-medium cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            title={allSelected ? 'Deselect all' : 'Select all'}
          >
            {allSelected ? (
              <CheckSquare className="size-4 text-primary shrink-0" />
            ) : (
              <Square className="size-4 text-muted-foreground shrink-0" />
            )}
            <span className="text-foreground font-semibold whitespace-nowrap">
              {selectedCount} <span className="hidden sm:inline">selected</span>
            </span>
          </button>

          <div className="h-4 w-px bg-border mx-0.5 sm:mx-1 shrink-0" />

          {/* Action buttons */}
          {!isTrash && (
            <>
              <Button
                variant="ghost"
                size="sm"
                className="h-8 px-2 sm:px-2.5 text-xs gap-1 sm:gap-1.5 text-muted-foreground hover:text-foreground cursor-pointer shrink-0 rounded-md"
                onClick={handleBulkDownload}
                disabled={isDownloading}
                title="Download selected items as ZIP archive"
              >
                {isDownloading ? (
                  <Loader2 className="size-3.5 animate-spin shrink-0" />
                ) : (
                  <Download className="size-3.5 shrink-0" />
                )}
                <span className="hidden sm:inline">Download ZIP</span>
                <span className="sm:hidden">ZIP</span>
              </Button>

              <Button
                variant="ghost"
                size="sm"
                className="h-8 px-2 sm:px-2.5 text-xs gap-1 sm:gap-1.5 text-muted-foreground hover:text-foreground cursor-pointer shrink-0 rounded-md"
                onClick={handleBulkStar}
                disabled={isStarring}
                title={hasUnstarred ? 'Star selected' : 'Unstar selected'}
              >
                <Star
                  className={`size-3.5 shrink-0 ${
                    !hasUnstarred ? 'fill-warning text-warning' : ''
                  }`}
                />
                {hasUnstarred ? 'Star' : 'Unstar'}
              </Button>

              <Button
                variant="ghost"
                size="sm"
                className="h-8 px-2 sm:px-2.5 text-xs gap-1 sm:gap-1.5 text-muted-foreground hover:text-foreground cursor-pointer shrink-0 rounded-md"
                onClick={() => {
                  useStorageUIStore.getState().openMoveModal(selectedItems);
                }}
                title="Move selected items"
              >
                <FolderInput className="size-3.5 shrink-0" />
                Move
              </Button>
            </>
          )}

          {isTrash ? (
            <>
              <Button
                variant="ghost"
                size="sm"
                className="h-8 px-2 sm:px-2.5 text-xs gap-1 sm:gap-1.5 text-success hover:bg-success/10 cursor-pointer shrink-0 rounded-md"
                onClick={handleBulkRestore}
                disabled={isRestoring}
                title="Restore selected items"
              >
                {isRestoring ? (
                  <Loader2 className="size-3.5 animate-spin shrink-0" />
                ) : (
                  <RotateCcw className="size-3.5 shrink-0" />
                )}
                Restore
              </Button>

              <Button
                variant="ghost"
                size="sm"
                className="h-8 px-2 sm:px-2.5 text-xs gap-1 sm:gap-1.5 text-destructive hover:bg-muted cursor-pointer shrink-0 rounded-md"
                onMouseEnter={() => import('@/shared/components/ui/confirm-delete-dialog')}
                onClick={() => setIsDeleteModalOpen(true)}
                disabled={isPermanentDeleting}
                title="Delete selected items permanently"
              >
                <Trash2 className="size-3.5 shrink-0" />
                <span className="hidden sm:inline">Delete permanently</span>
                <span className="sm:hidden">Delete</span>
              </Button>
            </>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              className="h-8 px-2 sm:px-2.5 text-xs gap-1 sm:gap-1.5 text-destructive hover:bg-muted cursor-pointer shrink-0 rounded-md"
              onMouseEnter={() => import('@/shared/components/ui/confirm-delete-dialog')}
              onClick={() => setIsDeleteModalOpen(true)}
              disabled={isDeleting}
              title="Move selected items to trash"
            >
              <Trash2 className="size-3.5 shrink-0" />
              Trash
            </Button>
          )}

          <div className="h-4 w-px bg-border mx-1 shrink-0" />

          {/* Clear selection */}
          <button
            type="button"
            aria-label="Clear selection"
            onClick={clearSelection}
            className="size-7 rounded-md flex items-center justify-center hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            title="Deselect all (Esc)"
          >
            <X className="size-3.5 shrink-0" />
          </button>
        </motion.div>
      </AnimatePresence>

      {/* Bulk Delete Modal */}
      {isDeleteModalOpen && (
        <ConfirmDeleteDialog
          open={isDeleteModalOpen}
          onOpenChange={(open) => !open && setIsDeleteModalOpen(false)}
          onConfirm={handleConfirmDelete}
          title={isTrash ? `Delete ${selectedCount} items permanently?` : `Move ${selectedCount} items to trash?`}
          description={
            isTrash
              ? `These ${selectedCount} items will be deleted permanently and cannot be recovered.`
              : `These ${selectedCount} items will be moved to trash and can be restored later.`
          }
          confirmLabel={isTrash ? 'Delete permanently' : 'Move to trash'}
          cancelLabel="Cancel"
          isLoading={isDeleting || isPermanentDeleting}
          icon={<Trash2 className="size-4 shrink-0" strokeWidth={1.75} />}
        />
      )}
    </>
  );
}

export default BulkActionBar;
