'use client';

import React, { useCallback } from 'react';
import type { Page, PageStatus } from '@/features/pages/types/page.types';
import { usePageActions } from '@/features/pages/hooks/use-page';
import { Card } from '../card/Card';

interface GridViewProps {
  pages: Page[];
  isProjectMode?: boolean;
  needsReviewPageIds?: Set<string>;
  pinnedPageIds?: Set<string>;
  onTogglePin?: (pageId: string, isPinned: boolean) => void;
  onEdit?: (page: Page) => void;
  starredPageIds?: Set<string>;
  onToggleStar?: (pageId: string, isStarred: boolean) => void;
  onToggleArchive?: (pageId: string, currentStatus?: PageStatus) => void;
}

export const GridView = React.memo(function GridView({
  pages,
  isProjectMode = false,
  needsReviewPageIds,
  pinnedPageIds,
  onTogglePin,
  onEdit,
  starredPageIds,
  onToggleStar,
  onToggleArchive,
}: GridViewProps) {
  const {
    deletePage,
    duplicatePage,
    updateStatus,
    rememberPreArchiveStatus,
    consumeRestoreStatus,
  } = usePageActions();

  const handleDeletePage = useCallback(
    (pageId: string) => {
      deletePage.mutate(pageId);
    },
    [deletePage],
  );

  const handleDuplicatePage = useCallback(
    (pageId: string) => {
      duplicatePage.mutate(pageId);
    },
    [duplicatePage],
  );

  const handleToggleArchive = useCallback(
    (pageId: string, currentStatus?: PageStatus) => {
      if (onToggleArchive) {
        onToggleArchive(pageId, currentStatus);
        return;
      }
      const isArchived = currentStatus === 'archived';
      if (!isArchived) {
        rememberPreArchiveStatus(pageId, currentStatus);
      }
      updateStatus.mutate({
        pageId,
        status: isArchived ? consumeRestoreStatus(pageId) : 'archived',
      });
    },
    [onToggleArchive, rememberPreArchiveStatus, consumeRestoreStatus, updateStatus],
  );

  return (
    <div className="p-4 pb-12 sm:pb-16 w-full">
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-4.5">
        {pages.map((page) => (
          <Card
            key={page.id}
            page={page}
            isProjectMode={isProjectMode}
            needsReview={needsReviewPageIds?.has(page.id) ?? false}
            isPinned={pinnedPageIds?.has(page.id) ?? false}
            onTogglePin={onTogglePin}
            onEdit={onEdit}
            isStarred={starredPageIds?.has(page.id) ?? false}
            onToggleStar={onToggleStar}
            onDeletePage={handleDeletePage}
            onDuplicatePage={handleDuplicatePage}
            onToggleArchive={handleToggleArchive}
          />
        ))}
      </div>
    </div>
  );
});

export default GridView;

