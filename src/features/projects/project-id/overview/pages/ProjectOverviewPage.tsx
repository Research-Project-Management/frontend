'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { Compass } from 'lucide-react';
import {
  WorkspaceOverviewSkeleton,
  WorkspaceViewTransition,
} from '@/shared/components/layout/WorkspaceSkeleton';
import { Button } from '@/shared/components/ui/button';
import { WorkspaceErrorState } from '@/shared/components/ui/WorkspaceErrorState';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { ProjectBriefCard } from '../components/ProjectBriefCard';
import { ProjectSidebarCard } from '../components/ProjectSidebarCard';
import { RecentActivityCard } from '../components/RecentActivityCard';
import { RecentAssetsCard } from '../components/RecentAssetsCard';
import { StatusUpdateCard } from '../components/StatusUpdateCard';
import { useProjectOverview } from '../hooks/use-project-overview';

export function ProjectOverviewPage() {
  const params = useParams<{ projectId?: string }>();
  const projectId = params?.projectId ?? '';
  const { user } = useAuth();
  const currentUserId = user?.id;

  const {
    overview,
    activities,
    isLoading,
    isLoadingActivities,
    isError,
    error,
    refetch,
    updateDescription,
    isSavingDescription,
    createStatusUpdate,
    isCreatingStatus,
    deleteStatusUpdate,
    isDeletingStatus,
  } = useProjectOverview(projectId);

  const myRole = (overview?.members ?? [])
    .find((m) => m.userId === currentUserId)
    ?.role?.toLowerCase();
  const canEdit = myRole === 'owner' || myRole === 'coordinator';

  return (
    <div className="flex-1 flex min-h-0 flex-col h-full bg-background overflow-hidden">
      <header
        className="h-11 border-b border-border px-3 sm:px-4 flex items-center justify-between gap-2.5 bg-transparent shrink-0 text-13 w-full min-w-0 select-none sticky top-0 z-20"
        style={{ paddingLeft: 'max(0.75rem, var(--header-offset, 0px))' }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Compass
            className="size-4 text-foreground shrink-0"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <h1 className="text-13 font-semibold text-foreground tracking-tight truncate">
            Overview
          </h1>
        </div>
      </header>

      {isLoading ? (
        <WorkspaceOverviewSkeleton />
      ) : isError || !overview || !overview.project ? (
        <WorkspaceErrorState
          title="Unable to load project overview"
          description={error?.message ?? 'Please try again.'}
          action={
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              Retry
            </Button>
          }
        />
      ) : (
        <WorkspaceViewTransition className="flex-1 overflow-y-auto p-4 sm:p-6 w-full">
          <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
            <div className="lg:col-span-2 space-y-4">
              <ProjectBriefCard
                description={overview.project.description}
                canEdit={canEdit}
                isSaving={isSavingDescription}
                onSave={updateDescription}
              />

              <StatusUpdateCard
                latestUpdate={overview.latestUpdate ?? null}
                canEdit={canEdit}
                isCreating={isCreatingStatus}
                isDeleting={isDeletingStatus}
                onCreate={createStatusUpdate}
                onDelete={deleteStatusUpdate}
              />

              <RecentAssetsCard
                projectId={projectId}
                recentPages={overview.recentPages ?? []}
                recentLibraryItems={overview.recentLibraryItems ?? []}
              />

              <RecentActivityCard
                projectId={projectId}
                activities={activities ?? []}
                isLoading={isLoadingActivities}
              />
            </div>

            <ProjectSidebarCard
              project={overview.project}
              members={overview.members ?? []}
            />
          </div>
        </WorkspaceViewTransition>
      )}
    </div>
  );
}

export default ProjectOverviewPage;
