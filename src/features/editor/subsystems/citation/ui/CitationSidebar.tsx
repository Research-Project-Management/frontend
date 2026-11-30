'use client';

import React, { useMemo } from 'react';
import { Folder, Library, RefreshCw } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import type { CollectionNode } from '../hooks/useCitationModal';

export interface CitationSidebarProps {
  selectedNav: string;
  onSelectNav: (navId: string) => void;
  libraryCount: number;
  byCollectionCounts?: Record<string, number>;
  collections: CollectionNode[];
  canSyncCollection: boolean;
  isSyncingCollection: boolean;
  onSyncCollection: (collectionId: string) => void;
}

function flattenCollections(
  nodes: CollectionNode[],
  byCollectionCounts?: Record<string, number>,
  depth = 0,
): Array<{ id: string; label: string }> {
  const out: Array<{ id: string; label: string }> = [];
  for (const node of nodes) {
    const count = byCollectionCounts?.[node.id];
    const prefix = depth > 0 ? `${'  '.repeat(depth)}↳ ` : '';
    const suffix = typeof count === 'number' ? ` (${count})` : '';
    out.push({ id: node.id, label: `${prefix}${node.name}${suffix}` });
    if (node.children && node.children.length > 0) {
      out.push(...flattenCollections(node.children, byCollectionCounts, depth + 1));
    }
  }
  return out;
}

export function CitationSidebar({
  selectedNav,
  onSelectNav,
  libraryCount,
  byCollectionCounts,
  collections,
  canSyncCollection,
  isSyncingCollection,
  onSyncCollection,
}: CitationSidebarProps) {
  const selectedCollectionId =
    selectedNav && selectedNav !== 'library' ? selectedNav : null;

  const mobileOptions = useMemo(
    () => flattenCollections(collections, byCollectionCounts),
    [collections, byCollectionCounts],
  );

  const renderNode = (node: CollectionNode, depth = 0) => {
    const isActive = selectedNav === node.id;
    const count = byCollectionCounts?.[node.id];

    return (
      <div key={node.id}>
        <button
          type="button"
          onClick={() => onSelectNav(node.id)}
          style={{ paddingLeft: `${8 + depth * 12}px` }}
          className={cn(
            'w-full pr-2 py-1.5 flex items-center justify-between gap-1.5 rounded-md text-11 transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-border text-left',
            isActive
              ? 'bg-muted text-foreground font-medium'
              : 'text-muted-foreground hover:text-foreground hover:bg-muted/50',
          )}
        >
          <span className="flex items-center gap-1.5 min-w-0">
            <Folder className="size-3.5 shrink-0 opacity-75" strokeWidth={1.6} />
            <span className="truncate">{node.name}</span>
          </span>
          {typeof count === 'number' && (
            <span className="text-10 tabular-nums opacity-70 shrink-0">
              {count}
            </span>
          )}
        </button>
        {node.children && node.children.length > 0 && (
          <div className="mt-0.5 space-y-0.5">
            {node.children.map((child) => renderNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  const isLibraryActive = selectedNav === 'library';

  return (
    <>
      {/* Mobile collection selector (< sm) */}
      <div className="flex sm:hidden items-center gap-2 px-3 py-2 border-b border-border bg-muted/20 shrink-0 select-none">
        <select
          aria-label="Select library collection"
          value={selectedNav || 'library'}
          onChange={(e) => onSelectNav(e.target.value)}
          className="flex-1 min-w-0 h-8 px-2.5 rounded-md border border-border bg-background text-12 text-foreground outline-none focus-visible:ring-1 focus-visible:ring-ring cursor-pointer"
        >
          <option value="library">All Library ({libraryCount})</option>
          {mobileOptions.map((opt) => (
            <option key={opt.id} value={opt.id}>
              {opt.label}
            </option>
          ))}
        </select>

        {selectedCollectionId && canSyncCollection && (
          <button
            type="button"
            disabled={isSyncingCollection}
            onClick={() => onSyncCollection(selectedCollectionId)}
            aria-label="Sync collection"
            className="h-8 px-2.5 shrink-0 flex items-center justify-center gap-1.5 rounded-md border border-border bg-background text-11 font-medium text-foreground hover:bg-muted transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw
              className={cn(
                'size-3 shrink-0',
                isSyncingCollection && 'animate-spin motion-reduce:animate-none',
              )}
            />
            <span>Sync</span>
          </button>
        )}
      </div>

      {/* Desktop/Tablet sidebar (>= sm) */}
      <aside className="hidden sm:flex sm:w-[180px] lg:w-[200px] shrink-0 flex-col border-r border-border bg-muted/20 select-none">
      <div className="flex-1 overflow-y-auto px-2 py-2.5 space-y-4">
        <div className="space-y-0.5">
          <button
            type="button"
            onClick={() => onSelectNav('library')}
            className={cn(
              'w-full px-2 py-1.5 flex items-center justify-between gap-1.5 rounded-md text-11 transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-border',
              isLibraryActive
                ? 'bg-muted text-foreground font-medium'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted/50',
            )}
          >
            <span className="flex items-center gap-1.5 min-w-0">
              <Library className="size-3.5 shrink-0 opacity-75" strokeWidth={1.6} />
              <span className="truncate">All Library</span>
            </span>
            <span className="text-10 tabular-nums opacity-70 shrink-0">
              {libraryCount}
            </span>
          </button>
        </div>

        {collections.length > 0 && (
          <div className="space-y-0.5">
            {collections.map((node) => renderNode(node, 0))}
          </div>
        )}
      </div>

      {selectedCollectionId && canSyncCollection && (
        <div className="p-2 border-t border-border">
          <button
            type="button"
            disabled={isSyncingCollection}
            onClick={() => onSyncCollection(selectedCollectionId)}
            className="w-full h-7 px-2 flex items-center justify-center gap-1.5 rounded-md border border-border bg-background text-11 font-medium text-foreground hover:bg-muted transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw
              className={cn(
                'size-3 shrink-0',
                isSyncingCollection && 'animate-spin motion-reduce:animate-none',
              )}
            />
            <span>{isSyncingCollection ? 'Syncing...' : 'Sync collection'}</span>
          </button>
        </div>
      )}
      </aside>
    </>
  );
}
