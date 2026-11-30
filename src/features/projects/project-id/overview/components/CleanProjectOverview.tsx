'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  FolderKanban,
  FileText,
  BookOpen,
  HardDrive,
  ChevronRight,
} from 'lucide-react';
import { Badge } from '@/shared/components/ui/badge';
import type { ProjectOverviewData } from '../types/overview.types';
import { WorkItemProgressCard } from './WorkItemProgressCard';
import { ProjectStatusCard } from './ProjectStatusCard';
import { ProjectPropertiesSidebar } from './ProjectPropertiesSidebar';
import { RecentActivityList } from './RecentActivityList';
import { AddStatusUpdateModal } from './AddStatusUpdateModal';
import { useCreateProjectStatusUpdate } from '../hooks/use-project-overview';

export interface CleanProjectOverviewProps {
  data: ProjectOverviewData;
}

export function CleanProjectOverview({ data }: CleanProjectOverviewProps) {
  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);
  const { project, metrics, recentActivities, currentUpdate, assets } = data;
  const createUpdateMutation = useCreateProjectStatusUpdate(project.id);

  const pagesCount = assets?.pagesCount ?? 0;
  const libraryCount = assets?.libraryCount ?? 0;
  const filesCount = assets?.filesCount ?? 0;

  return (
    <div className="max-w-6xl mx-auto w-full flex flex-col gap-6 py-2 px-1">
      {/* 1. PROJECT HEADER */}
      <div className="flex items-start justify-between gap-4 pb-4 border-b border-border/60">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="size-11 rounded-lg border border-border bg-muted/40 flex items-center justify-center text-foreground font-semibold text-lg select-none shrink-0 overflow-hidden">
            {project.avatar ? (
              <span className="text-xl">{project.avatar}</span>
            ) : (
              <FolderKanban className="size-5 text-muted-foreground" strokeWidth={1.5} />
            )}
          </div>
          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-18 font-semibold tracking-tight text-foreground truncate">
                {project.name}
              </h1>
              <Badge
                variant="outline"
                className="h-5 px-1.5 text-11 font-mono font-medium text-muted-foreground bg-muted/30 border-border/80 rounded-sm"
              >
                {project.identifier}
              </Badge>
            </div>
            {project.description ? (
              <p className="text-13 text-muted-foreground line-clamp-2 max-w-2xl mt-0.5">
                {project.description}
              </p>
            ) : null}
          </div>
        </div>
      </div>

      {/* 2. TWO-COLUMN MAIN CONTENT (Reflows via @container when CompanionDrawer opens) */}
      <div className="grid grid-cols-1 @3xl:grid-cols-12 gap-6">
        {/* Left Column (8 cols): Status -> Progress -> Activity */}
        <div className="@3xl:col-span-8 flex flex-col gap-5 min-w-0">
          <ProjectStatusCard
            projectId={project.id}
            currentUpdate={currentUpdate}
            isModalOpen={isStatusModalOpen}
            onModalOpenChange={setIsStatusModalOpen}
          />

          <WorkItemProgressCard
            projectId={project.id}
            metrics={metrics}
          />

          <RecentActivityList activities={recentActivities} />
        </div>

        {/* Right Column (4 cols): Properties & Assets */}
        <div className="@3xl:col-span-4 flex flex-col gap-5 min-w-0">
          <ProjectPropertiesSidebar
            project={project}
            currentUpdate={currentUpdate}
          />

          {/* Compact Resources Card */}
          <div className="rounded-lg border border-border bg-card p-4 flex flex-col gap-2">
            <h3 className="text-13 font-semibold tracking-tight text-foreground px-1">
              Resources
            </h3>
            <div className="flex flex-col divide-y divide-border/50">
              <Link
                href={`/projects/${project.id}/pages`}
                className="flex items-center justify-between py-2 px-1 text-12 text-foreground hover:text-primary transition-colors group"
              >
                <span className="flex items-center gap-2 text-muted-foreground group-hover:text-foreground">
                  <FileText className="size-3.5 shrink-0" />
                  <span>Pages</span>
                </span>
                <span className="flex items-center gap-1 font-mono text-11 text-muted-foreground">
                  {pagesCount}
                  <ChevronRight className="size-3.5 opacity-60" />
                </span>
              </Link>

              <Link
                href="/library"
                className="flex items-center justify-between py-2 px-1 text-12 text-foreground hover:text-primary transition-colors group"
              >
                <span className="flex items-center gap-2 text-muted-foreground group-hover:text-foreground">
                  <BookOpen className="size-3.5 shrink-0" />
                  <span>Library</span>
                </span>
                <span className="flex items-center gap-1 font-mono text-11 text-muted-foreground">
                  {libraryCount}
                  <ChevronRight className="size-3.5 opacity-60" />
                </span>
              </Link>

              <Link
                href={`/projects/${project.id}/experiments`}
                className="flex items-center justify-between py-2 px-1 text-12 text-foreground hover:text-primary transition-colors group"
              >
                <span className="flex items-center gap-2 text-muted-foreground group-hover:text-foreground">
                  <HardDrive className="size-3.5 shrink-0" />
                  <span>Files</span>
                </span>
                <span className="flex items-center gap-1 font-mono text-11 text-muted-foreground">
                  {filesCount}
                  <ChevronRight className="size-3.5 opacity-60" />
                </span>
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Status Update Modal */}
      {isStatusModalOpen && (
        <AddStatusUpdateModal
          open={isStatusModalOpen}
          onOpenChange={setIsStatusModalOpen}
          onSubmit={async (updateData) => {
            await createUpdateMutation.mutateAsync(updateData);
            setIsStatusModalOpen(false);
          }}
        />
      )}
    </div>
  );
}

export default CleanProjectOverview;
