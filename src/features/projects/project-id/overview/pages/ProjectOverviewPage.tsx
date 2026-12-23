'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { uploadFileWithDetails } from '@/shared/lib/file-client';
import {
  Building2,
  Calendar,
  CalendarCheck,
  ChevronDown,
  ChevronRight,
  Clock,
  Diamond,
  ExternalLink,
  FlaskConical,
  LayoutGrid,
  LibraryBig,
  Link2,
  PanelRight,
  Paperclip,
  PenLine,
  Plus,
  SquareActivity,
  Trash2,
  User,
  Users,
} from 'lucide-react';
import { IconPicker, ProjectAvatar, WorkItemsIcon } from '@/shared/components/icons';
import { OverviewService, overviewKeys } from '../services/overview.service';
import { CoverModal } from '@/shared/components/ui/cover-modal';
import { useGeneral } from '../../settings/hooks/use-general';
import {
  WorkspaceOverviewSkeleton,
  WorkspaceViewTransition,
} from '@/shared/components/layout/WorkspaceSkeleton';
import { ErrorState } from '@/shared/components/ui/ErrorState';
import { CustomizeOverviewModal } from '../components/CustomizeOverviewModal';
import { ProjectOverviewRightRail } from '../components/ProjectOverviewRightRail';
import { MilestoneFocusCard } from '../components/MilestoneFocusCard';
import { ProjectSidebarCard } from '../components/ProjectSidebarCard';
import { RecentActivityCard } from '../components/RecentActivityCard';
import { useProjectOverview } from '../hooks/use-project-overview';

export function ProjectOverviewPage() {
  const params = useParams<{ projectId?: string }>();
  const projectId = params?.projectId ?? '';
  const {
    overview,
    activities,
    isLoading,
    isLoadingActivities,
    isError,
    error,
  } = useProjectOverview(projectId);

  const [isCustomizeOpen, setIsCustomizeOpen] = useState(false);
  const [isPropertiesOpen, setIsPropertiesOpen] = useState(true);
  const [isDetailsOpen, setIsDetailsOpen] = useState(true);
  const [isInProjectOpen, setIsInProjectOpen] = useState(true);
  const [isLinksOpen, setIsLinksOpen] = useState(true);
  const [isAttachmentsOpen, setIsAttachmentsOpen] = useState(true);
  const [isAddingLink, setIsAddingLink] = useState(false);
  const [linkTitle, setLinkTitle] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [isUploadingAttachment, setIsUploadingAttachment] = useState(false);
  const attachmentInputRef = useRef<HTMLInputElement>(null);

  const queryClient = useQueryClient();
  const { data: layoutData } = useQuery({
    queryKey: overviewKeys.layout(projectId),
    queryFn: ({ signal }) => OverviewService.getLayout(projectId, signal),
    enabled: Boolean(projectId),
  });

  const activeLayout = layoutData?.layout ?? [
    'status',
    'needs_attention',
    'milestones',
    'activity',
  ];

  const updateLayoutMutation = useMutation({
    mutationFn: (nextLayout: string[]) =>
      OverviewService.updateLayout(projectId, nextLayout),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: overviewKeys.layout(projectId),
      });
      setIsCustomizeOpen(false);
    },
  });

  const { data: resources } = useQuery({
    queryKey: overviewKeys.resources(projectId),
    queryFn: ({ signal }) => OverviewService.getResources(projectId, signal),
    enabled: Boolean(projectId),
  });

  const addLinkMutation = useMutation({
    mutationFn: (payload: { title: string; url: string }) =>
      OverviewService.addLink(projectId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: overviewKeys.resources(projectId),
      });
      setLinkTitle('');
      setLinkUrl('');
      setIsAddingLink(false);
    },
  });

  const addAttachmentMutation = useMutation({
    mutationFn: (payload: {
      filename: string;
      url: string;
      size?: number;
      mimeType?: string;
    }) => OverviewService.addAttachment(projectId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: overviewKeys.resources(projectId),
      });
    },
  });

  const handleAttachmentFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !projectId) return;
    setIsUploadingAttachment(true);
    try {
      const uploaded = await uploadFileWithDetails({
        file,
      });
      await addAttachmentMutation.mutateAsync({
        filename: file.name,
        url: uploaded.url,
        size: file.size,
        mimeType: file.type || 'application/octet-stream',
      });
    } finally {
      setIsUploadingAttachment(false);
    }
  };

  const removeResourceMutation = useMutation({
    mutationFn: (resourceId: string) =>
      OverviewService.removeResource(projectId, resourceId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: overviewKeys.resources(projectId),
      });
    },
  });
  const {
    avatar,
    cover,
    handleSelectAvatar,
    handleSelectCover,
    handleUploadCustomCover,
  } = useGeneral(projectId);

  const failedRuns = overview?.experiments?.failedRuns ?? 0;
  const workItemsTotal = overview?.workItems?.total ?? 0;
  const workItemsCompleted = overview?.workItems?.completed ?? 0;
  const milestonesTotal = overview?.milestones?.total ?? 0;
  const milestonesCompleted = overview?.milestones?.completed ?? 0;
  const experimentsTotal = overview?.experiments?.total ?? 0;
  const experimentsRuns =
    (overview?.experiments as { totalRuns?: number; runs?: number } | undefined)?.totalRuns ??
    (overview?.experiments as { runs?: number } | undefined)?.runs ??
    0;

  return (
    <div className="flex-1 flex min-h-0 flex-col h-full bg-background overflow-hidden">
      <header
        className="h-11 border-b border-border px-3 sm:px-4 flex items-center justify-between gap-2.5 bg-transparent shrink-0 text-13 w-full min-w-0 select-none sticky top-0 z-20"
        style={{ paddingLeft: 'max(0.75rem, var(--header-offset, 0px))' }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <SquareActivity
            className="size-4 text-foreground shrink-0"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <h1 className="text-13 font-semibold text-foreground tracking-tight truncate">
            Overview
          </h1>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setIsCustomizeOpen(true)}
            className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-12 font-medium text-foreground hover:bg-muted transition-colors cursor-pointer"
          >
            <LayoutGrid className="size-3.5 text-muted-foreground" aria-hidden="true" />
            <span>Customize</span>
          </button>
          <button
            type="button"
            onClick={() => setIsPropertiesOpen((v) => !v)}
            aria-label={isPropertiesOpen ? 'Hide properties' : 'Show properties'}
            className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
          >
            <PanelRight className="size-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      {isLoading ? (
        <WorkspaceOverviewSkeleton />
      ) : isError || !overview || !overview.project ? (
        <ErrorState
          title="Unable to load project overview"
          description={error?.message ?? 'Please try again.'}
        />
      ) : (
        <WorkspaceViewTransition className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden w-full">
          {/* Main Canvas (Left) */}
          <div className="flex-1 min-w-0 overflow-y-auto">
            {/* Cover Banner (matches GeneralBanner) */}
            <div className="relative h-36 w-full border-b border-border/60 overflow-hidden bg-zinc-900">
              {cover ? (
                <img
                  src={cover}
                  alt={`${overview.project.name} cover`}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div
                  className="absolute inset-0"
                  style={{
                    background:
                      'radial-gradient(120% 140% at 85% 15%, rgba(56, 189, 248, 0.22) 0%, rgba(15, 23, 42, 0.92) 55%, rgba(9, 9, 11, 1) 100%)',
                  }}
                />
              )}
              <CoverModal
                onSelectCover={handleSelectCover}
                onUploadCustomCover={handleUploadCustomCover}
              >
                <button
                  type="button"
                  className="absolute top-3 right-3 px-2.5 py-1 rounded-md bg-background/90 hover:bg-background text-12 font-medium text-foreground border border-border/60 transition-colors cursor-pointer"
                >
                  Change cover
                </button>
              </CoverModal>
            </div>

            <div className="max-w-4xl mx-auto px-5 pb-6 sm:px-8 space-y-7">
              {/* Project Header with overlapping Logo */}
              <div className="space-y-2 pb-5 border-b border-border/60">
                <div className="-mt-6 relative z-10 inline-flex">
                  <IconPicker
                    currentValue={avatar}
                    onSelect={handleSelectAvatar}
                  >
                    <button
                      type="button"
                      aria-label="Change project icon"
                      className="size-12 rounded-lg border border-border bg-background shadow-sm flex items-center justify-center hover:bg-muted/50 transition-colors cursor-pointer"
                    >
                      <ProjectAvatar
                        avatar={avatar}
                        name={overview.project.name}
                        size="lg"
                      />
                    </button>
                  </IconPicker>
                </div>
                <div>
                  {overview.project.identifier && (
                    <span className="inline-block px-1.5 py-0.5 rounded bg-muted text-12 font-mono font-medium text-muted-foreground">
                      {overview.project.identifier}
                    </span>
                  )}
                </div>
                <h2 className="text-20 font-semibold tracking-tight text-foreground">
                  {overview.project.name}
                </h2>
                {overview.project.description && (
                  <p className="text-14 text-muted-foreground leading-relaxed max-w-2xl">
                    {overview.project.description}
                  </p>
                )}
              </div>

              {/* Dynamic Customizable Widgets */}
              {activeLayout.map((widgetId) => {
                if (widgetId === 'status') {
                  return (
                    <section key="status" aria-label="Status" className="space-y-2.5">
                      <h3 className="text-15 font-semibold tracking-tight text-foreground">
                        Status
                      </h3>
                      <div className="rounded-lg border border-border bg-card grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-border/60">
                        <Link
                          href={`/projects/${projectId}/work-items`}
                          className="p-4 hover:bg-muted/30 transition-colors"
                        >
                          <p className="text-12 text-muted-foreground">Progress</p>
                          <p className="mt-1 text-20 font-semibold tabular-nums text-foreground">
                            {workItemsTotal > 0
                              ? `${Math.round((workItemsCompleted / workItemsTotal) * 100)}%`
                              : '0%'}
                          </p>
                          <p className="mt-0.5 text-12 text-muted-foreground tabular-nums">
                            {workItemsCompleted} of {workItemsTotal} completed
                          </p>
                        </Link>

                        <Link
                          href={`/projects/${projectId}/work-items`}
                          className="p-4 hover:bg-muted/30 transition-colors"
                        >
                          <p className="text-12 text-muted-foreground">Open work</p>
                          <p className="mt-1 text-20 font-semibold tabular-nums text-foreground">
                            {Math.max(0, workItemsTotal - workItemsCompleted)}
                          </p>
                          <p className="mt-0.5 text-12 text-muted-foreground tabular-nums">
                            {overview.workItems?.overdue ?? 0} overdue
                          </p>
                        </Link>

                        <Link
                          href={`/projects/${projectId}/milestones`}
                          className="p-4 hover:bg-muted/30 transition-colors"
                        >
                          <p className="text-12 text-muted-foreground">Active milestones</p>
                          <p className="mt-1 text-20 font-semibold tabular-nums text-foreground">
                            {overview.milestones?.active ?? 0}
                          </p>
                          <p className="mt-0.5 text-12 text-muted-foreground tabular-nums">
                            {milestonesCompleted} of {milestonesTotal} completed
                          </p>
                        </Link>
                      </div>
                    </section>
                  );
                }

                if (widgetId === 'needs_attention' && failedRuns > 0) {
                  return (
                    <section
                      key="needs_attention"
                      aria-label="Needs attention"
                      className="space-y-2.5"
                    >
                      <h3 className="text-15 font-semibold tracking-tight text-foreground">
                        Needs attention
                      </h3>
                      <div className="rounded-lg border border-border bg-card divide-y divide-border/60">
                        <Link
                          href={`/projects/${projectId}/experiments`}
                          className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-muted/40 transition-colors"
                        >
                          <span className="text-13 font-medium text-foreground">
                            {failedRuns} failed experiment{' '}
                            {failedRuns === 1 ? 'run' : 'runs'}
                          </span>
                          <ChevronRight
                            className="size-4 text-muted-foreground shrink-0"
                            aria-hidden="true"
                          />
                        </Link>
                      </div>
                    </section>
                  );
                }

                if (
                  widgetId === 'milestones' &&
                  (overview.milestoneFocus?.length ?? 0) > 0
                ) {
                  return (
                    <MilestoneFocusCard
                      key="milestones"
                      projectId={projectId}
                      milestones={overview.milestoneFocus ?? []}
                    />
                  );
                }

                if (widgetId === 'activity') {
                  return (
                    <RecentActivityCard
                      key="activity"
                      projectId={projectId}
                      activities={activities ?? []}
                      isLoading={isLoadingActivities}
                    />
                  );
                }

                return null;
              })}
            </div>
          </div>

          {/* Right Properties Sidebar (Plane.so style) */}
          {isPropertiesOpen && (
            <ProjectOverviewRightRail
              projectId={projectId}
              overview={overview}
              isInProjectOpen={isInProjectOpen}
              setIsInProjectOpen={setIsInProjectOpen}
              workItemsTotal={workItemsTotal}
              milestonesTotal={milestonesTotal}
              experimentsTotal={experimentsTotal}
              isUploadingAttachment={isUploadingAttachment}
              attachmentInputRef={attachmentInputRef}
              handleAttachmentFileChange={handleAttachmentFileChange}
              resources={resources}
              setIsAddingLink={setIsAddingLink}
              removeResourceMutation={removeResourceMutation}
            />
          )}
        </WorkspaceViewTransition>
      )}

      {/* Customize Overview Modal */}
      <CustomizeOverviewModal
        open={isCustomizeOpen}
        onOpenChange={setIsCustomizeOpen}
        layout={activeLayout}
        onSave={(nextLayout) => updateLayoutMutation.mutate(nextLayout)}
        isSaving={updateLayoutMutation.isPending}
      />

      {/* Add Link Modal */}
      <Dialog open={isAddingLink} onOpenChange={setIsAddingLink}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-14 font-semibold">Add link</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!linkUrl.trim()) return;
              addLinkMutation.mutate({
                title: linkTitle.trim() || linkUrl.trim(),
                url: linkUrl.trim(),
              });
            }}
            className="space-y-3"
          >
            <div className="space-y-1.5">
              <label className="text-12 font-medium text-foreground">
                URL <span className="text-destructive">*</span>
              </label>
              <input
                type="url"
                required
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://example.com"
                className="w-full h-8 px-2.5 rounded-md border border-border bg-background text-13 text-foreground placeholder:text-muted-foreground outline-none focus:border-primary"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-12 font-medium text-foreground">
                Title
              </label>
              <input
                type="text"
                value={linkTitle}
                onChange={(e) => setLinkTitle(e.target.value)}
                placeholder="e.g. Project documentation"
                className="w-full h-8 px-2.5 rounded-md border border-border bg-background text-13 text-foreground placeholder:text-muted-foreground outline-none focus:border-primary"
              />
            </div>
            <DialogFooter>
              <button
                type="button"
                onClick={() => setIsAddingLink(false)}
                className="h-8 px-3 rounded-md border border-border bg-background text-12 font-medium text-foreground hover:bg-muted cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={addLinkMutation.isPending}
                className="h-8 px-3 rounded-md bg-primary text-primary-foreground text-12 font-medium hover:bg-primary/90 cursor-pointer disabled:opacity-50"
              >
                {addLinkMutation.isPending ? 'Adding...' : 'Add link'}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default ProjectOverviewPage;
