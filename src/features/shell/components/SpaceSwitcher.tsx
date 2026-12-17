'use client';

import React, { useState, useMemo } from 'react';
import { useParams, usePathname, useRouter } from 'next/navigation';
import {
  ChevronDown,
  PlusCircle,
  Mail,
  Archive,
  LogOut,
  User,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from '@/shared/components/ui/popover';
import { ProjectAvatar } from '@/shared/components/icons';
import { useProjects } from '@/features/projects/shell/hooks/use-project';
import { useMyProjectInvitations } from '@/features/projects/invitation/hooks/use-project-invitations';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { useSpaceStore } from '../store/space.store';
import {
  getProjectMemberCount,
  isPersonalSpaceRoute,
  resolvePersonalSwitchPath,
  resolveProjectSwitchPath,
} from '../lib/space-routing';
import { cn } from '@/shared/lib/utils';
import { APP_EVENTS, onAppEvent } from '@/config/events';
import type { Project } from '@/features/projects/shell/types/project.types';
import { Button } from '@/shared/components/ui/button';

const CreateProjectModal = dynamic(
  () =>
    import('@/features/projects/shell/components/project/CreateProjectModal').then(
      (m) => m.CreateProjectModal
    ),
  { ssr: false }
);

const ProjectInvitesModal = dynamic(
  () =>
    import('@/features/projects/invitation/components/ProjectInvitesModal').then(
      (m) => m.ProjectInvitesModal
    ),
  { ssr: false }
);

function SpaceSquareIcon({
  name,
  avatar,
  id,
  size = 'sm',
  isPersonal = false,
}: {
  name: string;
  avatar?: string | null;
  id?: string;
  size?: 'sm' | 'md';
  isPersonal?: boolean;
}) {
  if (isPersonal) {
    const isMd = size === 'md';
    return (
      <div
        className={cn(
          'flex shrink-0 items-center justify-center select-none bg-muted text-muted-foreground border border-border',
          isMd ? 'size-8 rounded-md' : 'size-5 rounded-[5px]',
        )}
        aria-hidden="true"
      >
        <User
          className={cn('shrink-0', isMd ? 'size-4' : 'size-3')}
          strokeWidth={1.75}
        />
      </div>
    );
  }

  return (
    <ProjectAvatar
      avatar={avatar}
      name={name}
      id={id || name}
      size={size === 'md' ? 'md' : 'xs'}
      className={cn(size === 'md' ? 'size-8 rounded-md' : 'size-5 rounded-[5px]')}
    />
  );
}

export default function SpaceSwitcher() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useParams<{ projectId?: string }>();
  const { user, logout } = useAuth();
  const { projects = [], isLoading: isLoadingProjects, isError: isProjectsError } = useProjects();
  const { data: invitations = [] } = useMyProjectInvitations();

  const activeSpace = useSpaceStore((s) => s.activeSpace);
  const setPersonalSpace = useSpaceStore((s) => s.setPersonalSpace);
  const setProjectSpace = useSpaceStore((s) => s.setProjectSpace);
  const validateOrHealSpace = useSpaceStore((s) => s.validateOrHealSpace);

  const [open, setOpen] = useState(false);
  const [isCreateProjectOpen, setIsCreateProjectOpen] = useState(false);
  const [isProjectInvitesOpen, setIsProjectInvitesOpen] = useState(false);

  const activeProjects = useMemo(
    () => projects.filter((p) => !p.isArchived),
    [projects]
  );

  const archivedProjectsCount = useMemo(
    () => projects.filter((p) => p.isArchived).length,
    [projects]
  );

  // Listen for global Create Project & Project Invites triggers
  React.useEffect(() => {
    const offCreate = onAppEvent(APP_EVENTS.OPEN_CREATE_PROJECT, () => {
      setOpen(false);
      setIsCreateProjectOpen(true);
    });
    const offInvites = onAppEvent(APP_EVENTS.OPEN_PROJECT_INVITES, () => {
      setOpen(false);
      setIsProjectInvitesOpen(true);
    });
    return () => {
      offCreate();
      offInvites();
    };
  }, []);

  // Auto-heal workspace space and library scope if active project is deleted/inaccessible
  React.useEffect(() => {
    if (
      !params?.projectId &&
      !isLoadingProjects &&
      !isProjectsError &&
      Array.isArray(projects)
    ) {
      validateOrHealSpace(projects);
    }
  }, [
    params?.projectId,
    isLoadingProjects,
    isProjectsError,
    projects,
    validateOrHealSpace,
  ]);

  // Sync URL [projectId] param and personal /settings routes with useSpaceStore
  React.useEffect(() => {
    const urlSpaceId = params?.projectId;
    if (urlSpaceId && urlSpaceId !== 'personal' && urlSpaceId !== 'pages') {
      const matched = projects.find((p) => p.id === urlSpaceId);
      const currentName = activeSpace.type === 'project' ? activeSpace.spaceName : undefined;
      const currentAvatar = activeSpace.type === 'project' ? activeSpace.spaceAvatar : null;
      const resolvedName = matched?.name || currentName || 'Project';
      if (
        activeSpace.type !== 'project' ||
        activeSpace.spaceId !== urlSpaceId ||
        (matched && currentName !== matched.name)
      ) {
        setProjectSpace({
          id: urlSpaceId,
          name: resolvedName,
          avatar: matched?.avatar ?? currentAvatar ?? null,
        });
      }
      return;
    }

    const isAccountReturnSettings =
      Boolean(pathname?.startsWith('/settings')) &&
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).has('returnUrl');

    if (isPersonalSpaceRoute(pathname) && !isAccountReturnSettings && activeSpace.type !== 'personal') {
      setPersonalSpace();
    }
  }, [
    params?.projectId,
    pathname,
    projects,
    activeSpace,
    setProjectSpace,
    setPersonalSpace,
  ]);

  const personalDisplayName = useMemo(() => {
    if (user?.name && user.name.trim()) return user.name.trim();
    if (user?.email) return user.email.split('@')[0];
    return 'Personal';
  }, [user]);

  const currentProject: Project | null = useMemo(() => {
    if (activeSpace.type !== 'project') return null;
    return projects.find((p) => p.id === activeSpace.spaceId) ?? null;
  }, [activeSpace, projects]);

  const isPersonal = activeSpace.type === 'personal';
  const activeSpaceId = activeSpace.type === 'project' ? activeSpace.spaceId : null;

  const handleSelectPersonal = () => {
    setOpen(false);
    setPersonalSpace();
    const search = typeof window !== 'undefined' ? window.location.search : undefined;
    const nextPath = resolvePersonalSwitchPath(pathname, search);
    if (nextPath) router.push(nextPath);
  };

  const handleSelectProject = (proj: {
    id: string;
    name: string;
    avatar?: string | null;
  }) => {
    setOpen(false);
    setProjectSpace(proj);
    const search = typeof window !== 'undefined' ? window.location.search : undefined;
    const nextPath = resolveProjectSwitchPath(pathname, proj.id, params?.projectId, search);
    if (nextPath) router.push(nextPath);
  };

  const activeTitle =
    activeSpace.type === 'personal'
      ? personalDisplayName
      : currentProject?.name || activeSpace.spaceName || 'Project';

  const activeAvatar =
    activeSpace.type === 'personal'
      ? (user?.avatar ?? null)
      : (currentProject?.avatar ?? activeSpace.spaceAvatar ?? null);

  return (
    <>
      {isCreateProjectOpen && (
        <CreateProjectModal
          open={isCreateProjectOpen}
          onOpenChange={setIsCreateProjectOpen}
          onSuccess={(newProj) => {
            setIsCreateProjectOpen(false);
            if (newProj?.id) {
              setProjectSpace({
                id: newProj.id,
                name: newProj.name || 'New Project',
                avatar: newProj.avatar ?? null,
              });
            }
          }}
        />
      )}

      {isProjectInvitesOpen && (
        <ProjectInvitesModal
          open={isProjectInvitesOpen}
          onOpenChange={setIsProjectInvitesOpen}
        />
      )}

      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button variant="ghost"
            type="button"
            aria-label="Switch space"
            className={cn(
              'py-0 whitespace-normal has-[>svg]:px-2',
              'group flex h-8 items-center gap-2 rounded-md px-2 text-13 font-medium text-foreground transition-colors hover:bg-background/80 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-primary select-none max-w-[200px]',
              open && 'bg-background shadow-2xs border border-border/60'
            )}
          >
            <SpaceSquareIcon
              name={activeTitle}
              avatar={activeAvatar}
              id={isPersonal ? user?.id || 'personal' : activeSpaceId || undefined}
              size="sm"
              isPersonal={isPersonal}
            />

            <span className="truncate text-13 font-medium tracking-tight text-foreground">
              {activeTitle}
            </span>

            <ChevronDown
              className={cn(
                'size-3.5 text-muted-foreground transition-transform duration-150 shrink-0',
                open && 'rotate-180 text-foreground'
              )}
              strokeWidth={1.75}
            />
          </Button>
        </PopoverTrigger>

        <PopoverContent
          align="start"
          sideOffset={6}
          className="w-72 p-0 border border-border bg-background text-foreground rounded-lg shadow-raised-200 select-none z-50 overflow-hidden"
        >
          {/* ── 1. Personal Space (always pinned at top) ── */}
          <div className="border-b border-border p-1.5">
            <Button variant="ghost"
              type="button"
              onClick={handleSelectPersonal}
              className={cn(
                'h-auto text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-2',
                'flex w-full items-center gap-2.5 px-2 py-1.5 rounded-md transition-colors cursor-pointer text-left outline-none',
                isPersonal ? 'bg-muted/60' : 'hover:bg-muted',
              )}
            >
              <SpaceSquareIcon
                name={personalDisplayName}
                id={user?.id || 'personal'}
                size="md"
                isPersonal
              />
              <div className="flex flex-col min-w-0 flex-1">
                <span className="truncate text-13 font-semibold text-foreground leading-tight">
                  {personalDisplayName}
                </span>
                <span className="truncate text-11 text-muted-foreground leading-tight mt-0.5">
                  Personal space
                </span>
              </div>
            </Button>
          </div>

          {/* ── 2. Project Spaces List ── */}
          {activeProjects.length > 0 && (
            <div className="max-h-60 overflow-y-auto p-1.5 space-y-0.5">
              {activeProjects.map((proj) => {
                const memberCount = getProjectMemberCount(proj);
                const isSelectedProject = !isPersonal && proj.id === activeSpaceId;
                return (
                  <Button variant="ghost"
                    key={proj.id}
                    type="button"
                    onClick={() =>
                      handleSelectProject({
                        id: proj.id,
                        name: proj.name,
                        avatar: proj.avatar,
                      })
                    }
                    className={cn(
                      'h-auto text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-2',
                      'flex w-full items-center gap-2.5 px-2 py-1.5 rounded-md transition-colors cursor-pointer text-left outline-none',
                      isSelectedProject ? 'bg-muted/60' : 'hover:bg-muted',
                    )}
                  >
                    <SpaceSquareIcon
                      name={proj.name}
                      avatar={proj.avatar}
                      id={proj.id}
                      size="md"
                    />
                    <div className="flex flex-col min-w-0 flex-1">
                      <span className="truncate text-13 font-medium text-foreground leading-tight">
                        {proj.name}
                      </span>
                      <span className="truncate text-11 text-muted-foreground leading-tight mt-0.5">
                        {memberCount} member{memberCount > 1 ? 's' : ''}
                      </span>
                    </div>
                  </Button>
                );
              })}
            </div>
          )}

          {/* ── 3. Footer Actions (Create project & Invites) ── */}
          <div className="border-t border-border p-1.5 space-y-0.5">
            <Button variant="ghost"
              type="button"
              onClick={() => {
                setOpen(false);
                setIsCreateProjectOpen(true);
              }}
              className="h-auto whitespace-normal has-[>svg]:px-2.5 flex w-full items-center justify-start gap-2.5 px-2.5 py-1.5 rounded-md text-13 font-normal text-foreground hover:bg-muted transition-colors cursor-pointer text-left outline-none"
            >
              <PlusCircle className="size-4 text-foreground shrink-0" />
              <span>Create project</span>
            </Button>

            <Button variant="ghost"
              type="button"
              onClick={() => {
                setOpen(false);
                setIsProjectInvitesOpen(true);
              }}
              className="h-auto whitespace-normal has-[>svg]:px-2.5 flex w-full items-center justify-start gap-2.5 px-2.5 py-1.5 rounded-md text-13 font-normal text-foreground hover:bg-muted transition-colors cursor-pointer text-left outline-none"
            >
              <Mail className="size-4 text-foreground shrink-0" />
              <span>Project invites</span>
              {invitations.length > 0 && (
                <span className="ml-auto inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-primary px-1 text-10 font-semibold leading-none tabular-nums text-primary-foreground">
                  {invitations.length}
                </span>
              )}
            </Button>

            {archivedProjectsCount > 0 && (
              <Button variant="ghost"
                type="button"
                onClick={() => {
                  setOpen(false);
                  router.push('/projects/archives');
                }}
                className="h-auto whitespace-normal has-[>svg]:px-2.5 flex w-full items-center justify-start gap-2.5 px-2.5 py-1.5 rounded-md text-13 font-normal text-foreground hover:bg-muted transition-colors cursor-pointer text-left outline-none"
              >
                <Archive className="size-4 text-foreground shrink-0" />
                <span>Archived projects</span>
                <span className="ml-auto text-11 font-mono text-muted-foreground">
                  {archivedProjectsCount}
                </span>
              </Button>
            )}
          </div>

          {/* ── 4. Sign Out Row ── */}
          <div className="border-t border-border p-1.5">
            <Button variant="ghost"
              type="button"
              onClick={() => {
                setOpen(false);
                setPersonalSpace();
                logout();
              }}
              className="h-auto whitespace-normal has-[>svg]:px-2.5 flex w-full items-center justify-start gap-2.5 px-2.5 py-1.5 rounded-md text-13 font-normal text-destructive hover:bg-destructive/10 transition-colors cursor-pointer text-left outline-none"
            >
              <LogOut className="size-4 text-destructive shrink-0" />
              <span>Sign out</span>
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </>
  );
}
