'use client';

import { Input } from '@/shared/components/ui/input';
import { Button } from '@/shared/components/ui/button';
import React, { useId, useState } from 'react';
import {
  ChevronRight,
  Folder,
  FolderOpen,
  Library,
  Search,
} from 'lucide-react';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { WorkspaceEmptyState } from '@/shared/components/ui/WorkspaceEmptyState';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { cn } from '@/shared/lib/utils';
import {
  useLibraryContextItems,
  type LibraryCollectionNode,
} from '../../context/library';
import type { LibraryReadiness, SourceEntry } from '../../context/source.port';

export interface LibraryTabProps {
  spaceId?: string | null;
  pending: ReadonlyMap<string, SourceEntry>;
  selectedIds?: ReadonlySet<string>;
  onToggle: (entry: SourceEntry) => void;
  onQuickAttach: (entry: SourceEntry) => void;
  onAttachMany?: (entries: SourceEntry[]) => void;
}

const READINESS_META: Record<
  LibraryReadiness,
  { label: string; title: string; className: string }
> = {
  indexed: {
    label: 'Full-text',
    title: 'Full text is indexed for fast Q&A',
    className:
      'bg-success/10 text-success border-success/20',
  },
  pdf: {
    label: '',
    title: 'PDF attached — indexed automatically when queried',
    className: '',
  },
  metadata: {
    label: '',
    title: 'Metadata & notes only',
    className: '',
  },
};

export function LibraryTab({
  spaceId = null,
  pending,
  selectedIds,
  onToggle,
}: LibraryTabProps) {
  const [selectedCollectionId, setSelectedCollectionId] = useState<
    string | undefined
  >(undefined);
  const [expandedCols, setExpandedCols] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState('');
  const listId = useId();

  const { tree, papers, isLoading } = useLibraryContextItems({
    spaceId,
    collectionId: selectedCollectionId,
    search,
    filter: 'all',
    enabled: true,
  });

  const renderCollectionTree = (nodes: LibraryCollectionNode[]) =>
    nodes.map((node) => {
      const hasChildren = node.children.length > 0;
      const isExp = expandedCols.has(node.id);
      const isSel = selectedCollectionId === node.id;

      return (
        <div key={node.id} className="space-y-0.5">
          <div
            className={cn(
              'group flex items-center gap-1 rounded-md px-2 py-1.5 transition-colors',
              isSel
                ? 'bg-muted text-foreground font-medium'
                : 'hover:bg-muted/60 text-muted-foreground hover:text-foreground',
            )}
          >
            <Button variant="ghost"
              type="button"
              onClick={() => setSelectedCollectionId(node.id)}
              className="h-auto justify-start px-0 py-0 rounded-none font-normal text-inherit hover:bg-transparent has-[>svg]:px-0 flex-1 min-w-0 flex items-center gap-2 text-12 text-left cursor-pointer outline-none"
            >
              {isExp ? (
                <FolderOpen
                  className="size-3.5 text-muted-foreground shrink-0"
                  aria-hidden="true"
                />
              ) : (
                <Folder
                  className="size-3.5 text-muted-foreground shrink-0"
                  aria-hidden="true"
                />
              )}
              <span className="truncate flex-1">{node.name}</span>
            </Button>

            {hasChildren && (
              <Button variant="ghost" size="icon-xs"
                type="button"
                aria-expanded={isExp}
                aria-label={`${isExp ? 'Collapse' : 'Expand'} ${node.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setExpandedCols((prev) => {
                    const next = new Set(prev);
                    if (next.has(node.id)) next.delete(node.id);
                    else next.add(node.id);
                    return next;
                  });
                }}
                className="size-5 p-0 flex items-center justify-center hover:bg-foreground/10 rounded cursor-pointer outline-none shrink-0"
              >
                <ChevronRight
                  className={cn(
                    'size-3 text-muted-foreground transition-transform motion-reduce:transition-none',
                    isExp && 'rotate-90',
                  )}
                  aria-hidden="true"
                />
              </Button>
            )}
          </div>
          {hasChildren && isExp && (
            <div className="pl-3">{renderCollectionTree(node.children)}</div>
          )}
        </div>
      );
    });

  return (
    <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
      <div className="w-full md:w-56 max-h-36 md:max-h-none border-b md:border-b-0 md:border-r border-border p-3 overflow-y-auto space-y-0.5 shrink-0 bg-background">
        <Button variant="ghost"
          type="button"
          onClick={() => setSelectedCollectionId(undefined)}
          className={cn(
            'justify-start py-0 font-normal has-[>svg]:px-2.5 w-full h-8 flex items-center gap-2 px-2.5 rounded-md text-12 text-left cursor-pointer transition-colors outline-none',
            !selectedCollectionId
              ? 'bg-muted text-foreground font-medium hover:bg-muted'
              : 'text-muted-foreground hover:text-foreground hover:bg-muted/60',
          )}
        >
          <Library className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">{spaceId ? 'Project library' : 'My library'}</span>
        </Button>
        {renderCollectionTree(tree)}
      </div>

      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        <div className="px-3 pt-3 pb-2">
          <div className="flex items-center gap-1.5 border border-border rounded-md px-2.5 h-8 w-full bg-background focus-within:border-primary transition-colors">
            <Search
              className="size-3.5 text-muted-foreground shrink-0"
              aria-hidden="true"
            />
            <Input
              aria-label="Search library"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search..."
              className="h-auto rounded-none border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0 w-full bg-transparent text-12 text-foreground placeholder:text-muted-foreground outline-none"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-1">
          {isLoading ? (
            <div
              role="status"
              aria-live="polite"
              aria-label="Loading library papers"
              className="space-y-1.5 py-1"
            >
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="flex items-start gap-2.5 px-2 py-2 rounded-md">
                  <Skeleton className="size-4 mt-0.5 rounded-sm shrink-0" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-3.5 w-4/5 rounded-sm" />
                    <Skeleton className="h-3 w-1/2 rounded-sm opacity-70" />
                  </div>
                </div>
              ))}
            </div>
          ) : papers.length === 0 ? (
            <WorkspaceEmptyState
              variant="citations"
              title="No library items"
              description="Add items to your library or adjust your search."
              isCompact
            />
          ) : (
            papers.map(({ itemId, title, subtitle, readiness, entry }) => {
              const isChecked =
                pending.has(entry.id) || Boolean(selectedIds?.has(entry.id));
              const rowId = `${listId}-${itemId}`;
              const badge = READINESS_META[readiness];
              return (
                <Button variant="ghost"
                  key={itemId}
                  type="button"
                  role="checkbox"
                  aria-checked={isChecked}
                  onClick={() => onToggle(entry)}
                  className={cn(
                    'h-auto justify-start font-normal whitespace-normal text-inherit text-[length:inherit] w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-left transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring',
                    isChecked
                      ? 'bg-primary/10 ring-1 ring-inset ring-primary/30 hover:bg-primary/10'
                      : 'hover:bg-muted/60',
                  )}
                >
                  <Checkbox
                    id={rowId}
                    checked={isChecked}
                    tabIndex={-1}
                    aria-hidden="true"
                    className="pointer-events-none"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <p className="text-12 font-medium text-foreground truncate flex-1">
                        {title}
                      </p>
                      {badge.label && (
                        <span
                          title={badge.title}
                          className={cn(
                            'shrink-0 px-1.5 py-0.5 rounded-sm text-11 font-medium border leading-none',
                            badge.className,
                          )}
                        >
                          {badge.label}
                        </span>
                      )}
                    </div>
                    {subtitle && (
                      <p className="text-11 text-muted-foreground truncate mt-0.5">
                        {subtitle}
                      </p>
                    )}
                  </div>
                </Button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
