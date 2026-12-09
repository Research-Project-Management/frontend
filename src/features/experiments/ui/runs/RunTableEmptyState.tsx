'use client';

import React from 'react';
import { WorkspaceEmptyState } from '@/shared/components/ui/WorkspaceEmptyState';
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
  emptyAction,
}: RunTableEmptyStateProps) {
  if (hasActiveFilters) {
    return (
      <WorkspaceEmptyState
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
      <WorkspaceEmptyState
        variant="archive"
        title="Trash is empty"
        description="Deleted experiment groups and runs appear here before permanent removal."
      />
    );
  }

  if (activeView === 'starred') {
    return (
      <WorkspaceEmptyState
        variant="experiments"
        title="No starred runs"
        description="Star key runs to keep important milestones within quick reach."
      />
    );
  }

  if (activeView === 'benchmarks') {
    return (
      <WorkspaceEmptyState
        variant="experiments"
        title="No benchmark runs"
        description="Mark reference runs as Baseline or SOTA to anchor metric comparisons."
      />
    );
  }

  return (
    <WorkspaceEmptyState
      variant="experiments"
      title="No experiment runs recorded"
      description="Use New in the top toolbar to log a run manually or stream metrics from Python."
      action={emptyAction}
    />
  );
}
