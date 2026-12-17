'use client';

import React, { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { getCollectionAncestorPath } from '@/features/library/core/view-models/library.view-model';
import type { Collection } from '@/features/library/types/core.types';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';

interface ItemMenuCollectionSublistProps {
  collections: Collection[];
  renderItem: (col: Collection, displayLabel: string) => React.ReactNode;
}

export function ItemMenuCollectionSublist({
  collections,
  renderItem,
}: ItemMenuCollectionSublistProps) {
  const [query, setQuery] = useState('');

  const labeledCollections = useMemo(() => {
    const byId = new Map<string, Collection>();
    for (const c of collections) {
      if (c.id) byId.set(c.id, c);
    }
    const memo = new Map<string, string>();
    return collections.map((col) => {
      const ancestor = getCollectionAncestorPath(col.id, byId, memo);
      const displayLabel = ancestor ? `${ancestor} / ${col.name}` : col.name;
      return { col, displayLabel };
    });
  }, [collections]);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return labeledCollections;
    return labeledCollections.filter(
      ({ col, displayLabel }) =>
        col.name.toLowerCase().includes(normalized) ||
        displayLabel.toLowerCase().includes(normalized),
    );
  }, [labeledCollections, query]);

  return (
    <>
      {collections.length > 5 && (
        <div
          className="flex items-center gap-1.5 px-2 h-7 mb-1 border-b border-border/60"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            if (e.key !== 'Escape' && e.key !== 'ArrowDown' && e.key !== 'ArrowUp') {
              e.stopPropagation();
            }
          }}
        >
          <Search className="size-3 text-muted-foreground shrink-0" strokeWidth={1.5} />
          <Input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter collections..."
            aria-label="Filter collections"
            className="h-auto w-auto rounded-none border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0 text-[length:inherit] flex-1 min-w-0 bg-transparent text-11 text-foreground placeholder:text-muted-foreground outline-none border-none"
          />
          {query && (
            <Button variant="ghost"
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear collection filter"
              className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent size-4 flex items-center justify-center text-muted-foreground hover:text-foreground rounded cursor-pointer"
            >
              <X className="size-3" strokeWidth={1.5} />
            </Button>
          )}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="px-2 py-2.5 text-center text-11 text-muted-foreground">
          No matching collections
        </div>
      ) : (
        filtered.map(({ col, displayLabel }) => renderItem(col, displayLabel))
      )}
    </>
  );
}
