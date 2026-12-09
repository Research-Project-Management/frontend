'use client';

import React from 'react';
import {
  WorkspaceRowListSkeleton,
  WorkspaceViewTransition,
} from '@/shared/components/layout/WorkspaceSkeleton';
import { WorkspaceErrorState } from '@/shared/components/ui/WorkspaceErrorState';
import { useOptionalYourWorkContext } from '../../context/your-work.context';

export interface PageLayoutProps {
  isLoading: boolean;
  isError?: boolean;
  error?: Error | null;
  children?: React.ReactNode;
  renderList?: (handleOpenItem: (id: string, projectId?: string) => void) => React.ReactNode;
}

export function PageLayout({
  isLoading,
  isError = false,
  error = null,
  children,
  renderList,
}: PageLayoutProps) {
  const context = useOptionalYourWorkContext();
  const handleOpenWorkItem = context?.openWorkItem ?? (() => {});

  if (isLoading) {
    return (
      <div className="max-w-6xl mx-auto p-6">
        <WorkspaceRowListSkeleton
          rows={8}
          variant="your-work"
          className="p-0"
        />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="max-w-6xl mx-auto p-6">
        <WorkspaceErrorState
          title="Unable to load your work"
          description="An issue occurred while retrieving your work items and activities. Other features remain unaffected."
          error={error || new Error('Internal Server Error')}
        />
      </div>
    );
  }

  return (
    <WorkspaceViewTransition className="space-y-6 max-w-6xl mx-auto p-6">
      {renderList ? renderList(handleOpenWorkItem) : children}
    </WorkspaceViewTransition>
  );
}

export default PageLayout;
