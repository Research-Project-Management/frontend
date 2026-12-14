'use client';

import React from 'react';
import {
  WorkspaceEmptyState,
  type TIllustrationAssetProps,
} from '@/shared/components/ui/WorkspaceEmptyState';
import { WorkItemsIllustration } from '@/shared/components/illustrations';
import type { EmptyStateProps } from '@/features/projects/project-id/work-items/types/item.types';

export { type TIllustrationAssetProps, type EmptyStateProps };
export const WorkItemVerticalStackIllustration = WorkItemsIllustration;

export function EmptyState({
  hasFilters = false,
  onClearFilters,
  onCreateItem,
  isReadOnly = false,
}: EmptyStateProps) {
  if (hasFilters) {
    return (
      <WorkspaceEmptyState
        variant="search"
        title="No matching work items"
        description="No work items match the current filter criteria."
        action={
          onClearFilters
            ? { label: 'Clear filters', onClick: onClearFilters }
            : undefined
        }
        className="flex-1 min-h-[400px]"
      />
    );
  }

  return (
    <WorkspaceEmptyState
      variant="work-items"
      title="Start with your first work item"
      description="Create work items, assign team members, link literature references, and track project milestones."
      action={
        !isReadOnly && onCreateItem
          ? { label: 'New work item', onClick: onCreateItem }
          : undefined
      }
      className="flex-1 min-h-[440px]"
    />
  );
}

export default EmptyState;
