'use client';

import React from 'react';
import { EmptyState } from '@/shared/components/ui/EmptyState';
import type { ExperimentsViewId } from '../../types/common.types';
import type { ExperimentItem } from '../../types/group.types';
import { TrashedGroupsBanner } from './TrashedGroupsBanner';

interface RunTableEmptyStateProps {
  spaceId: string | null;
  activeView: ExperimentsViewId;
  isTrashView: boolean;
  deletedGroups: ExperimentItem[];
  canEdit: boolean;
  hasActiveFilters: boolean;
  emptyAction?: React.ReactNode;
}

export function RunTableEmptyState({
  spaceId,
  activeView,
  isTrashView,
  deletedGroups,
  canEdit,
  hasActiveFilters,
}: RunTableEmptyStateProps) {
  if (hasActiveFilters) {
    return (
      <EmptyState
        variant="search"
        title="No matching experiment runs"
        description="No runs match your current search or filter criteria."
      />
    );
  }

  if (isTrashView) {
    if (deletedGroups.length > 0) {
      return (
        <div className="flex flex-col h-full w-full overflow-auto">
          <TrashedGroupsBanner
            spaceId={spaceId}
            deletedGroups={deletedGroups}
            canEdit={canEdit}
          />
        </div>
      );
    }
    return (
      <EmptyState
        variant="archive"
        title="Trash is empty"
        description="Deleted experiment groups and runs appear here before permanent removal."
      />
    );
  }

  if (activeView === 'starred') {
    return (
      <EmptyState
        variant="experiments"
        title="No starred runs"
        description="Star key runs to keep important milestones within quick reach."
      />
    );
  }

  if (activeView === 'benchmarks') {
    return (
      <EmptyState
        variant="experiments"
        title="No benchmark runs"
        description="Mark reference runs as Baseline or SOTA to anchor metric comparisons."
      />
    );
  }

  return (
    <EmptyState
      variant="experiments"
      title="No experiment runs yet"
      description="Use New above to log a run, or stream metrics from Python via SDK Tokens."
    />
  );
}
