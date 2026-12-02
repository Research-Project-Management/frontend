'use client';

import React, { useMemo } from 'react';
import { FileText, Folder, Library } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import type { Collection } from '@/features/library/types/core.types';

export interface PersonalCollectionNode {
  id: string;
  name: string;
  parentId?: string | null;
  children: PersonalCollectionNode[];
}

export interface ImportPersonalSidebarProps {
  selectedScope: string;
  onSelectScope: (scope: string) => void;
  collections: Collection[];
  collectionCounts: Record<string, number>;
}

export function buildPersonalCollectionTree(
  collections: Collection[],
): PersonalCollectionNode[] {
  const byId = new Map<string, PersonalCollectionNode>();
  for (const col of collections) {
    if (!col.id) continue;
    byId.set(col.id, {
      id: col.id,
      name: col.name || 'Untitled',
      parentId: col.parentId ?? null,
      children: [],
    });
  }

  const roots: PersonalCollectionNode[] = [];
  for (const node of byId.values()) {
    if (node.parentId && byId.has(node.parentId) && node.parentId !== node.id) {
      byId.get(node.parentId)!.children.push(node);
    } else {
      roots.push(node);
    }
  }
  return roots;
}

function flattenNodes(
  nodes: PersonalCollectionNode[],
  counts: Record<string, number>,
  depth = 0,
): Array<{ id: string; label: string }> {
  const out: Array<{ id: string; label: string }> = [];
  for (const node of nodes) {
    const count = counts[node.id];
    const prefix = depth > 0 ? `${'  '.repeat(depth)}↳ ` : '';
    const suffix = typeof count === 'number' ? ` (${count})` : '';
    out.push({ id: node.id, label: `${prefix}${node.name}${suffix}` });
    if (node.children.length > 0) {
      out.push(...flattenNodes(node.children, counts, depth + 1));
    }
  }
  return out;
}

export function ImportPersonalSidebar({
  selectedScope,
  onSelectScope,
  collections,
  collectionCounts,
}: ImportPersonalSidebarProps) {
  const tree = useMemo(
    () => buildPersonalCollectionTree(collections),
    [collections],
  );

  const mobileOptions = useMemo(
    () => flattenNodes(tree, collectionCounts),
    [tree, collectionCounts],
  );

  const renderNode = (node: PersonalCollectionNode, depth = 0) => {
    const isActive = selectedScope === node.id;
    const count = collectionCounts[node.id] ?? 0;

    return (
      <div key={node.id}>
        <button
          type="button"
          onClick={() => onSelectScope(node.id)}
          aria-current={isActive ? 'page' : undefined}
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
          <span className="text-10 tabular-nums opacity-70 shrink-0">
            {count}
          </span>
        </button>
        {node.children.length > 0 && (
          <div className="mt-0.5 space-y-0.5">
            {node.children.map((child) => renderNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  const isAllActive = selectedScope === 'all';
  const isUnfiledActive = selectedScope === 'unfiled';
  const allCount = collectionCounts.all ?? 0;
  const unfiledCount = collectionCounts.unfiled ?? 0;

  return (
    <>
      {/* Mobile collection selector (< sm) */}
      <div className="flex sm:hidden items-center gap-2 px-3 py-2 border-b border-border bg-muted/20 shrink-0 select-none">
        <select
          aria-label="Select library collection"
          value={selectedScope}
          onChange={(e) => onSelectScope(e.target.value)}
          className="flex-1 min-w-0 h-8 px-2.5 rounded-md border border-border bg-background text-12 text-foreground outline-none focus-visible:ring-1 focus-visible:ring-ring cursor-pointer"
        >
          <option value="all">All Library ({allCount})</option>
          {mobileOptions.map((opt) => (
            <option key={opt.id} value={opt.id}>
              {opt.label}
            </option>
          ))}
          {unfiledCount > 0 && (
            <option value="unfiled">Unfiled ({unfiledCount})</option>
          )}
        </select>
      </div>

      {/* Desktop/Tablet sidebar (>= sm) — matching CitationSidebar */}
      <aside
        aria-label="Personal library collections"
        className="hidden sm:flex sm:w-[180px] lg:w-[200px] shrink-0 flex-col border-r border-border bg-muted/20 select-none"
      >
        <div className="flex-1 overflow-y-auto px-2 py-2.5 space-y-4">
          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => onSelectScope('all')}
              aria-current={isAllActive ? 'page' : undefined}
              className={cn(
                'w-full px-2 py-1.5 flex items-center justify-between gap-1.5 rounded-md text-11 transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-border',
                isAllActive
                  ? 'bg-muted text-foreground font-medium'
                  : 'text-muted-foreground hover:text-foreground hover:bg-muted/50',
              )}
            >
              <span className="flex items-center gap-1.5 min-w-0">
                <Library className="size-3.5 shrink-0 opacity-75" strokeWidth={1.6} />
                <span className="truncate">All Library</span>
              </span>
              <span className="text-10 tabular-nums opacity-70 shrink-0">
                {allCount}
              </span>
            </button>

            {unfiledCount > 0 && (
              <button
                type="button"
                onClick={() => onSelectScope('unfiled')}
                aria-current={isUnfiledActive ? 'page' : undefined}
                className={cn(
                  'w-full px-2 py-1.5 flex items-center justify-between gap-1.5 rounded-md text-11 transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-border',
                  isUnfiledActive
                    ? 'bg-muted text-foreground font-medium'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted/50',
                )}
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <FileText className="size-3.5 shrink-0 opacity-75" strokeWidth={1.6} />
                  <span className="truncate">Unfiled</span>
                </span>
                <span className="text-10 tabular-nums opacity-70 shrink-0">
                  {unfiledCount}
                </span>
              </button>
            )}
          </div>

          {tree.length > 0 && (
            <div className="space-y-0.5">
              {tree.map((node) => renderNode(node, 0))}
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
