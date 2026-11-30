'use client';

import React, { useState, useMemo } from 'react';
import { Star, Folder } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { resolveFileUrl } from '@/shared/lib/file-client';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { useInfiniteSentinel } from '../../hooks/use-storage';
import type { StorageItem, StorageViewProps } from '@/features/storage/types/storage.types';
import { getFileType, getFileIcon, formatFileSize, createFolderDropHandlers } from '../../utils/storage.util';
import { ItemActions } from './StorageItemActions';
import { useStorageSelectionStore } from '../../store/storage-ui.store';

const GridFileIconItem = React.memo(function GridFileIconItem({ item }: { item: StorageItem }) {
  const [hasError, setHasError] = useState(false);
  const fileType = getFileType(item);
  const imageUrl = !hasError
    ? resolveFileUrl(item.thumbnail || (fileType === 'image' ? item.url : undefined))
    : null;

  if (imageUrl) {
    return (
      <img
        src={imageUrl}
        alt={item.filename}
        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
        onError={() => setHasError(true)}
      />
    );
  }

  return (
    <div className="transition-transform duration-300 group-hover:scale-110 flex items-center justify-center text-foreground">
      {getFileIcon(fileType, 10)}
    </div>
  );
});

export const GridView = React.memo(function GridView({
  items,
  onToggleStar,
  onDelete,
  onRestore,
  onDownload,
  onFolderClick,
  onFileClick,
  isTrash,
  selectedItemId,
  highlightedItemId,
  onDropOnFolder,
  onDragStartFile,
  onOpenLocation,
  isReadOnly,
  hasMore,
  isFetchingNextPage,
  onLoadMore,
}: StorageViewProps) {
  const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null);
  const sentinelRef = useInfiniteSentinel({ hasMore, isFetchingNextPage, onLoadMore });

  const selectedIds = useStorageSelectionStore((s) => s.selectedIds);
  const toggleSelect = useStorageSelectionStore((s) => s.toggleSelect);
  const selectRange = useStorageSelectionStore((s) => s.selectRange);

  const allItemIds = useMemo(() => items.map((i) => i.id), [items]);
  const folders = useMemo(() => items.filter((i) => i.isFolder), [items]);
  const files = useMemo(() => items.filter((i) => !i.isFolder), [items]);

  return (
    <div className="space-y-6 select-none pb-6">
      {/* ── FOLDERS SECTION ─────────────────────────────────── */}
      {folders.length > 0 && (
        <div className="space-y-2.5">
          {files.length > 0 && (
            <div className="flex items-center gap-2 px-1">
              <span className="text-xs font-semibold tracking-normal text-muted-foreground">
                Folders ({folders.length})
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 @sm:grid-cols-2 @lg:grid-cols-3 @2xl:grid-cols-4 @5xl:grid-cols-5 gap-3">
            <AnimatePresence initial={false}>
              {folders.map((folder) => {
                const isMultiSelected = selectedIds.includes(folder.id);
                const isSingleSelected = selectedItemId === folder.id || highlightedItemId === folder.id;
                const isSelected = isMultiSelected || isSingleSelected;

                return (
                  <motion.div
                    key={folder.id}
                    id={`storage-item-${folder.id}`}
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.15, ease: [0.16, 1, 0.3, 1] } }}
                    transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
                    {...createFolderDropHandlers(folder, isReadOnly || isTrash, onDropOnFolder, setDragOverFolderId)}
                    onClick={(e: React.MouseEvent) => {
                      if (!isReadOnly && (e.shiftKey || e.ctrlKey || e.metaKey)) {
                        e.preventDefault();
                        if (e.shiftKey) {
                          selectRange(allItemIds, folder.id);
                        } else {
                          toggleSelect(folder.id);
                        }
                        return;
                      }
                      onFolderClick?.(folder);
                    }}
                    className={`group flex items-center justify-between p-3 rounded-md border bg-card hover:bg-muted hover:border-border transition-colors cursor-pointer relative ${
                      isSelected
                        ? 'border-primary bg-muted ring-1 ring-primary'
                        : 'border-border'
                    } ${dragOverFolderId === folder.id ? 'border-primary bg-muted ring-1 ring-primary' : ''}`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      {!isReadOnly && (
                        <div
                          role="checkbox"
                          aria-checked={isMultiSelected}
                          aria-label={`Select ${folder.filename}`}
                          tabIndex={0}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (e.shiftKey) {
                              selectRange(allItemIds, folder.id);
                            } else {
                              toggleSelect(folder.id);
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === ' ' || e.key === 'Enter') {
                              e.preventDefault();
                              e.stopPropagation();
                              toggleSelect(folder.id);
                            }
                          }}
                          className="flex items-center justify-center shrink-0 cursor-pointer rounded-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                          title={isMultiSelected ? 'Deselect' : 'Select'}
                        >
                          <Checkbox
                            checked={isMultiSelected}
                            tabIndex={-1}
                            aria-hidden="true"
                            className={`size-3.5 border-border data-[state=checked]:border-primary transition-opacity duration-150 pointer-events-none ${
                              !isMultiSelected ? 'opacity-0 group-hover:opacity-100 [@media(hover:none)]:opacity-100 group-focus-within:opacity-100' : ''
                            }`}
                          />
                        </div>
                      )}

                      <div className="size-7 rounded bg-muted/60 text-foreground flex items-center justify-center shrink-0">
                        <Folder className="size-4 shrink-0 text-foreground" strokeWidth={1.5} />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-medium text-foreground truncate" title={folder.filename}>
                            {folder.filename}
                          </span>
                          {folder.starred && (
                            <Star className="size-3 fill-warning text-warning shrink-0" />
                          )}
                        </div>
                      </div>
                    </div>

                    {!isReadOnly && (
                      <div className="opacity-100 md:opacity-0 md:group-hover:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity ml-1">
                        <ItemActions
                          item={folder}
                          onToggleStar={onToggleStar}
                          onDelete={onDelete}
                          onRestore={onRestore}
                          onDownload={onDownload}
                          isTrash={isTrash}
                          onOpenLocation={onOpenLocation}
                          alwaysVisible
                        />
                      </div>
                    )}
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        </div>
      )}

      {/* ─── FILES SECTION ──────────────────────────────────────────────── */}
      {files.length > 0 && (
        <div className="space-y-2.5">
          {folders.length > 0 && (
            <div className="flex items-center gap-2 px-1 pt-2">
              <span className="text-xs font-semibold tracking-normal text-muted-foreground">
                Files ({files.length})
              </span>
            </div>
          )}

          <div className="grid grid-cols-2 @sm:grid-cols-3 @lg:grid-cols-4 @2xl:grid-cols-5 @5xl:grid-cols-6 gap-2.5 sm:gap-3">
            <AnimatePresence initial={false}>
              {files.map((file) => {
                const isMultiSelected = selectedIds.includes(file.id);
                const isSingleSelected = selectedItemId === file.id || highlightedItemId === file.id;
                const isSelected = isMultiSelected || isSingleSelected;

                return (
                  <motion.div
                    key={file.id}
                    id={`storage-item-${file.id}`}
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.15, ease: [0.16, 1, 0.3, 1] } }}
                    transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
                    draggable={!isReadOnly && !isTrash && !!onDragStartFile}
                    onDragStart={(e: unknown) => {
                      if (!isReadOnly && !isTrash && onDragStartFile) {
                        onDragStartFile(file, e as React.DragEvent);
                      }
                    }}
                    className={`group bg-card border rounded-md overflow-hidden hover:border-border hover:bg-muted transition-colors cursor-pointer relative flex flex-col ${
                      isSelected
                        ? 'border-primary bg-muted ring-1 ring-primary'
                        : 'border-border'
                    }`}
                    onClick={(e: React.MouseEvent) => {
                      if (!isReadOnly && (e.shiftKey || e.ctrlKey || e.metaKey)) {
                        e.preventDefault();
                        if (e.shiftKey) {
                          selectRange(allItemIds, file.id);
                        } else {
                          toggleSelect(file.id);
                        }
                        return;
                      }
                      onFileClick?.(file);
                    }}
                  >
                    {/* Thumbnail Area */}
                    <div className="h-28 sm:h-32 flex items-center justify-center bg-muted/40 overflow-hidden relative border-b border-border">
                      {!isReadOnly && (
                        <div
                          role="checkbox"
                          aria-checked={isMultiSelected}
                          aria-label={`Select ${file.filename}`}
                          tabIndex={0}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (e.shiftKey) {
                              selectRange(allItemIds, file.id);
                            } else {
                              toggleSelect(file.id);
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === ' ' || e.key === 'Enter') {
                              e.preventDefault();
                              e.stopPropagation();
                              toggleSelect(file.id);
                            }
                          }}
                          className={`absolute top-1.5 left-1.5 z-10 size-6 rounded flex items-center justify-center bg-background/80 backdrop-blur-sm transition-opacity cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring ${
                            isMultiSelected
                              ? 'opacity-100 text-primary'
                              : 'opacity-0 group-hover:opacity-100 [@media(hover:none)]:opacity-100 focus-visible:opacity-100'
                          }`}
                          title={isMultiSelected ? 'Deselect' : 'Select'}
                        >
                          <Checkbox
                            checked={isMultiSelected}
                            tabIndex={-1}
                            aria-hidden="true"
                            className="size-3.5 border-border data-[state=checked]:border-primary pointer-events-none"
                          />
                        </div>
                      )}

                      <GridFileIconItem item={file} />

                      {!isReadOnly && (
                        <div className="absolute top-1.5 right-1.5 opacity-100 md:opacity-0 md:group-hover:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity z-10">
                          <div className="bg-background/90 backdrop-blur-sm rounded-md border border-border/60">
                            <ItemActions
                              item={file}
                              onToggleStar={onToggleStar}
                              onDelete={onDelete}
                              onRestore={onRestore}
                              onDownload={onDownload}
                              isTrash={isTrash}
                              onOpenLocation={onOpenLocation}
                              alwaysVisible
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Metadata Footer */}
                    <div className="p-3 flex-1 flex flex-col justify-between">
                      <div className="flex items-start gap-1.5 mb-1.5">
                        <h4 className="text-xs sm:text-sm font-medium text-foreground truncate flex-1" title={file.filename}>
                          {file.filename}
                        </h4>
                        {file.starred && (
                          <Star className="size-3.5 fill-warning text-warning shrink-0 mt-0.5" />
                        )}
                      </div>

                      <div className="flex items-center justify-between text-xs text-muted-foreground pt-1 border-t border-border/20">
                        <span className="text-11 font-medium">{formatFileSize(file.size)}</span>
                        {file.author && (
                          <div className="flex items-center gap-1" title={file.author.name}>
                            {file.author.avatar ? (
                              <img
                                src={resolveFileUrl(file.author.avatar) || ''}
                                alt=""
                                className="size-4 rounded-full object-cover"
                              />
                            ) : (
                              <div className="size-4 rounded-full bg-muted flex items-center justify-center">
                                <span className="text-9 font-medium">
                                  {file.author.name?.charAt(0)?.toUpperCase()}
                                </span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        </div>
      )}

      {/* Sentinel & Load more skeleton */}
      <div ref={sentinelRef} className="col-span-full py-2 flex items-center justify-center min-h-6">
        {isFetchingNextPage && (
          <div className="w-full grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 py-1">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="rounded-md border border-border bg-card p-3 flex items-center gap-2.5">
                <Skeleton className="size-7 rounded-sm shrink-0" />
                <div className="flex-1 min-w-0 space-y-1.5">
                  <Skeleton className="h-3 w-4/5 rounded-sm" />
                  <Skeleton className="h-2.5 w-1/2 rounded-sm" />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
});

export default GridView;
