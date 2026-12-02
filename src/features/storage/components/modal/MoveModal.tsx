'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { logger } from '@/shared/lib/logger';
import {
  Folder,
  FolderOpen,
  FolderPlus,
  ChevronRight,
  HardDrive,
  Loader2,
  Check,
  ArrowLeft,
  CornerDownRight,
  FolderInput,
} from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/shared/components/ui/dialog';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { cn } from '@/shared/lib/utils';
import type { StorageItem } from '@/features/storage/types/storage.types';
import { getAllFiles as getWorkspaceFiles } from '@/features/storage/services/drive.service';
import {
  useMoveItem,
  useBatchMoveItems,
  useCreateFolder,
} from '@/features/storage/hooks/use-storage';
import { storageKeys } from '@/features/storage/constants/storage.keys';
import {
  useStorageUIStore,
  useStorageSelectionStore,
} from '@/features/storage/store/storage-ui.store';

interface MoveModalProps {
  spaceId?: string;
}

interface BreadcrumbStep {
  id: string | null;
  name: string;
}

export default function MoveModal({ spaceId: propSpaceId }: MoveModalProps) {
  const params = useParams() as { projectId?: string; id?: string };
  const clearSelection = useStorageSelectionStore((s) => s.clearSelection);

  const itemsToMove = useStorageUIStore((s) => s.movingItems);
  const closeMoveModal = useStorageUIStore((s) => s.closeMoveModal);
  const open = itemsToMove.length > 0;

  const targetSpaceId = propSpaceId || params.projectId || params.id || undefined;

  // Navigation state
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [breadcrumbs, setBreadcrumbs] = useState<BreadcrumbStep[]>([
    { id: null, name: 'My Drive' },
  ]);

  // Destination selection (selected folder in the list or the current folder level)
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [selectedFolderName, setSelectedFolderName] = useState<string>('My Drive');

  // Inline new folder creation state
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  const { mutateAsync: moveItemMutation, isPending: isMovingSingle } = useMoveItem();
  const { mutateAsync: batchMoveMutation, isPending: isMovingBatch } = useBatchMoveItems();
  const { mutateAsync: createFolderMutation, isPending: isCreating } = useCreateFolder();
  const isMoving = isMovingSingle || isMovingBatch;

  // Reset navigation state when modal opens with a new selection
  useEffect(() => {
    if (open) {
      setCurrentFolderId(null);
      setBreadcrumbs([{ id: null, name: 'My Drive' }]);
      setSelectedFolderId(null);
      setSelectedFolderName('My Drive');
      setIsCreatingFolder(false);
      setNewFolderName('');
    }
  }, [open]);

  // Fetch subfolders in the current folder being browsed
  const { data, isLoading, refetch } = useQuery({
    queryKey: storageKeys.moveFolders(targetSpaceId ?? null, currentFolderId),
    queryFn: () => getWorkspaceFiles(targetSpaceId, currentFolderId),
    enabled: open,
  });

  const availableFolders = useMemo(() => {
    return (data?.files || []).filter((f) => f.isFolder) as StorageItem[];
  }, [data?.files]);

  // Set of forbidden IDs: Any folder being moved cannot be chosen as target or navigated into
  const forbiddenFolderIds = useMemo(() => {
    return new Set(itemsToMove.filter((i) => i.isFolder).map((i) => i.id));
  }, [itemsToMove]);

  // Check if target is already the current location of all items
  const isCurrentLocation = useMemo(() => {
    if (itemsToMove.length === 0) return false;
    return itemsToMove.every((item) => (item.parentId ?? null) === selectedFolderId);
  }, [itemsToMove, selectedFolderId]);

  // Navigate into a folder
  const handleEnterFolder = (folder: StorageItem) => {
    if (forbiddenFolderIds.has(folder.id)) return;
    setCurrentFolderId(folder.id);
    setBreadcrumbs((prev) => [...prev, { id: folder.id, name: folder.filename }]);
    setSelectedFolderId(folder.id);
    setSelectedFolderName(folder.filename);
    setIsCreatingFolder(false);
  };

  // Navigate to a breadcrumb step
  const handleNavigateBreadcrumb = (index: number) => {
    const target = breadcrumbs[index];
    setCurrentFolderId(target.id);
    setBreadcrumbs((prev) => prev.slice(0, index + 1));
    setSelectedFolderId(target.id);
    setSelectedFolderName(target.name);
    setIsCreatingFolder(false);
  };

  // Navigate back one step
  const handleBackOneStep = () => {
    if (breadcrumbs.length <= 1) return;
    handleNavigateBreadcrumb(breadcrumbs.length - 2);
  };

  // Create folder inside current level
  const handleCreateFolder = async () => {
    if (!newFolderName.trim()) return;
    try {
      await createFolderMutation({
        name: newFolderName.trim(),
        spaceId: targetSpaceId,
        parentId: currentFolderId,
      });
      toast.success(`Created folder "${newFolderName.trim()}"`);
      setNewFolderName('');
      setIsCreatingFolder(false);
      await refetch();
    } catch (error) {
      toast.error('Failed to create folder');
      logger.error('[MoveModal] Move operation failed', error);
    }
  };

  // Execute Move
  const handleConfirmMove = async () => {
    if (itemsToMove.length === 0) return;
    if (isCurrentLocation) {
      toast.info('Item is already in this location');
      return;
    }

    try {
      if (itemsToMove.length === 1) {
        await moveItemMutation({
          itemId: itemsToMove[0].id,
          parentId: selectedFolderId,
        });
      } else {
        await batchMoveMutation({
          ids: itemsToMove.map((item) => item.id),
          parentId: selectedFolderId,
        });
      }

      const destName = selectedFolderId ? selectedFolderName : 'My Drive';
      if (itemsToMove.length === 1) {
        toast.success(`Moved "${itemsToMove[0].filename}" to ${destName}`);
      } else {
        toast.success(`Moved ${itemsToMove.length} items to ${destName}`);
      }

      clearSelection();
      closeMoveModal();
    } catch (error) {
      toast.error('Failed to move items');
      logger.error('[MoveModal] Move operation failed', error);
    }
  };

  const titleText =
    itemsToMove.length === 1
      ? `Move "${itemsToMove[0].filename}"`
      : `Move ${itemsToMove.length} items`;

  return (
    <Dialog
      open={open}
      onOpenChange={(val) => {
        if (!val) closeMoveModal();
      }}
    >
      <DialogContent
        onCloseAutoFocus={(e) => e.preventDefault()}
        className="sm:max-w-lg max-h-[85dvh] flex flex-col p-0 gap-0 overflow-hidden bg-popover text-popover-foreground border border-border rounded-md shadow-raised-200"
      >
        <DialogHeader className="px-4 sm:px-5 py-4 pr-10 border-b border-border shrink-0">
          <div className="flex items-center gap-2">
            <div className="size-8 rounded-md bg-muted text-primary flex items-center justify-center shrink-0">
              <FolderInput className="size-4 shrink-0" />
            </div>
            <div className="min-w-0 flex-1">
              <DialogTitle className="text-sm font-semibold truncate text-foreground">
                {titleText}
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                Select a destination folder
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Navigation & Breadcrumb Toolbar */}
        <div className="px-4 sm:px-5 py-2.5 bg-background border-b border-border flex items-center justify-between gap-2 min-w-0 shrink-0">
          <div className="flex items-center gap-1.5 min-w-0 overflow-x-auto no-scrollbar py-0.5 text-xs">
            {breadcrumbs.length > 1 && (
              <button
                type="button"
                aria-label="Go back"
                onClick={handleBackOneStep}
                className="p-1 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer mr-1"
                title="Go back"
              >
                <ArrowLeft className="size-3.5 shrink-0" />
              </button>
            )}
            <HardDrive className="size-3.5 text-muted-foreground shrink-0" />
            {breadcrumbs.map((step, idx) => {
              const isLast = idx === breadcrumbs.length - 1;
              return (
                <div key={step.id || `root-${idx}`} className="flex items-center gap-1 shrink-0">
                  {idx > 0 && <ChevronRight className="size-3 text-muted-foreground/50 shrink-0" />}
                  <button
                    type="button"
                    onClick={() => handleNavigateBreadcrumb(idx)}
                    disabled={isLast}
                    className={cn(
                      'px-1.5 py-0.5 rounded-md transition-colors max-w-[130px] truncate',
                      isLast
                        ? 'font-semibold text-foreground cursor-default'
                        : 'text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer',
                    )}
                  >
                    {step.name}
                  </button>
                </div>
              );
            })}
          </div>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setIsCreatingFolder((prev) => !prev)}
            className="h-7 px-2 text-xs gap-1 text-muted-foreground hover:text-foreground cursor-pointer shrink-0"
          >
            <FolderPlus className="size-3.5 shrink-0" />
            <span>New folder</span>
          </Button>
        </div>

        {/* Inline New Folder Input */}
        {isCreatingFolder && (
          <div className="px-4 sm:px-5 py-2.5 bg-accent border-b border-border/40 flex items-center gap-2 animate-in fade-in-0 duration-150 shrink-0">
            <FolderPlus className="size-4 text-primary shrink-0" />
            <Input
              aria-label="New folder name"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="New folder name"
              autoFocus
              disabled={isCreating}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleCreateFolder();
                } else if (e.key === 'Escape') {
                  setIsCreatingFolder(false);
                }
              }}
              className="h-8 text-xs bg-background"
            />
            <Button
              type="button"
              size="sm"
              onClick={handleCreateFolder}
              disabled={!newFolderName.trim() || isCreating}
              className="h-8 px-3 text-xs cursor-pointer"
            >
              {isCreating ? <Loader2 className="size-3 animate-spin shrink-0" /> : 'Create'}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setIsCreatingFolder(false)}
              disabled={isCreating}
              className="h-8 px-2 text-xs cursor-pointer text-muted-foreground"
            >
              Cancel
            </Button>
          </div>
        )}

        {/* Folder List / Explorer Area */}
        <div className="p-3 flex-1 min-h-[180px] max-h-[50dvh] overflow-y-auto space-y-1">
          {/* Option: Current Browsed Folder Root Level */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => {
              setSelectedFolderId(currentFolderId);
              setSelectedFolderName(breadcrumbs[breadcrumbs.length - 1].name);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setSelectedFolderId(currentFolderId);
                setSelectedFolderName(breadcrumbs[breadcrumbs.length - 1].name);
              }
            }}
            className={cn(
              'flex items-center justify-between px-3 py-2 rounded-md text-xs cursor-pointer border transition-colors duration-150 select-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
              selectedFolderId === currentFolderId
                ? 'bg-muted border-primary text-primary font-medium'
                : 'border-transparent hover:bg-muted text-foreground',
            )}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <HardDrive className="size-4 text-muted-foreground shrink-0" />
              <div className="flex items-center gap-1.5 truncate">
                <span className="truncate">
                  {currentFolderId === null ? 'My Drive (Root directory)' : `Current: ${breadcrumbs[breadcrumbs.length - 1].name}`}
                </span>
                {itemsToMove.every((i) => (i.parentId ?? null) === currentFolderId) && (
                  <span className="text-10 text-muted-foreground font-normal px-1.5 py-0.5 rounded-sm bg-muted">
                    Current location
                  </span>
                )}
              </div>
            </div>
            {selectedFolderId === currentFolderId && (
              <Check className="size-4 text-primary shrink-0 ml-2" />
            )}
          </div>

          {isLoading ? (
            <div className="space-y-1.5 pt-1 border-t border-border/30">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="flex items-center gap-2.5 px-2.5 py-2">
                  <Skeleton className="size-4 rounded-sm shrink-0" />
                  <Skeleton className="h-3.5 w-40 rounded-sm" />
                </div>
              ))}
            </div>
          ) : availableFolders.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted-foreground/70">
              No subfolders in this location
            </div>
          ) : (
            <div className="space-y-1 pt-1 border-t border-border/30">
              {availableFolders.map((folder) => {
                const isForbidden = forbiddenFolderIds.has(folder.id);
                const isSelected = selectedFolderId === folder.id;
                const isFolderCurrentLocation = itemsToMove.every((i) => (i.parentId ?? null) === folder.id);

                return (
                  <div
                    key={folder.id}
                    role="button"
                    tabIndex={isForbidden ? -1 : 0}
                    aria-disabled={isForbidden}
                    onClick={() => {
                      if (!isForbidden) {
                        setSelectedFolderId(folder.id);
                        setSelectedFolderName(folder.filename);
                      }
                    }}
                    onDoubleClick={() => {
                      if (!isForbidden) {
                        handleEnterFolder(folder);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (isForbidden) return;
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedFolderId(folder.id);
                        setSelectedFolderName(folder.filename);
                      } else if (e.key === 'ArrowRight') {
                        e.preventDefault();
                        handleEnterFolder(folder);
                      }
                    }}
                    className={cn(
                      'flex items-center justify-between px-3 py-2 rounded-md text-xs group transition-colors duration-150 border select-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
                      isForbidden && 'opacity-40 pointer-events-none bg-muted border-transparent',
                      isSelected
                        ? 'bg-muted border-primary text-primary font-medium'
                        : 'border-transparent hover:bg-muted text-foreground cursor-pointer',
                    )}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      {isSelected ? (
                        <FolderOpen className="size-4 text-primary shrink-0" />
                      ) : (
                        <Folder className="size-4 text-muted-foreground shrink-0" />
                      )}
                      <span className="truncate">{folder.filename}</span>
                      {isFolderCurrentLocation && (
                        <span className="text-10 text-muted-foreground font-normal px-1.5 py-0.2 rounded-sm bg-muted shrink-0">
                          Current location
                        </span>
                      )}
                      {isForbidden && (
                        <span className="text-10 text-destructive font-normal px-1.5 py-0.2 rounded-sm bg-destructive/10 shrink-0">
                          Cannot move into itself
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 ml-2">
                      {isSelected && <Check className="size-4 text-primary shrink-0" />}
                      <button
                        type="button"
                        aria-label={`Browse into ${folder.filename}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleEnterFolder(folder);
                        }}
                        disabled={isForbidden}
                        className="p-1 rounded-md hover:bg-muted text-foreground transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                        title={`Browse into ${folder.filename}`}
                      >
                        <ChevronRight className="size-3.5 shrink-0" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer with Destination Preview and Confirm Action */}
        <DialogFooter className="px-4 sm:px-5 py-3.5 bg-background border-t border-border flex flex-wrap sm:items-center sm:justify-between gap-3 shrink-0">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground truncate min-w-0">
            <CornerDownRight className="size-3.5 text-primary shrink-0" />
            <span className="shrink-0">Destination:</span>
            <strong className="text-foreground font-semibold truncate">
              {selectedFolderId === null ? 'My Drive' : selectedFolderName}
            </strong>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={closeMoveModal}
              disabled={isMoving}
              className="h-8 px-3 text-xs cursor-pointer text-foreground hover:bg-muted"
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleConfirmMove}
              disabled={isMoving || isCurrentLocation}
              className="h-8 px-4 text-xs font-medium cursor-pointer"
            >
              {isMoving ? (
                <>
                  <Loader2 className="size-3.5 animate-spin mr-1.5 shrink-0" />
                  Moving…
                </>
              ) : isCurrentLocation ? (
                'Already here'
              ) : (
                'Move here'
              )}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
