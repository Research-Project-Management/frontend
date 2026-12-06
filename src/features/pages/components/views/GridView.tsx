'use client';

import React from 'react';
import type { Page } from '@/features/pages/types/page.types';
import { Card } from '../card/Card';

interface GridViewProps {
  pages: Page[];
  onEdit?: (page: Page) => void;
  starredPageIds?: Set<string>;
  onToggleStar?: (pageId: string, isStarred: boolean) => void;
}

export const GridView = React.memo(function GridView({
  pages,
  onEdit,
  starredPageIds,
  onToggleStar,
}: GridViewProps) {
  return (
    <div className="p-4 pb-12 sm:pb-16 w-full">
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-4.5">
        {pages.map((page) => (
          <Card
            key={page.id}
            page={page}
            onEdit={onEdit}
            isStarred={starredPageIds?.has(page.id) ?? false}
            onToggleStar={onToggleStar}
          />
        ))}
      </div>
    </div>
  );
});

export default GridView;

