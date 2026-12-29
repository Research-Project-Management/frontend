'use client';

import React, { useState, useMemo } from 'react';
import { useParams, usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  ChevronDown,
  PlusCircle,
  Mail,
  LogOut,
  Settings,
  User,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from '@/shared/components/ui/popover';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/components/ui/avatar';
import { resolveFileUrl } from '@/shared/lib/file-client';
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

const SERVER_PERSONAL_SPACE = { type: 'personal' as const, spaceId: null };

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
      <Avatar
        className={cn(
          'shrink-0 border border-border/60 rounded-full',
          isMd ? 'size-8' : 'size-7',
        )}
      >
        {avatar ? (
          <AvatarImage
            src={resolveFileUrl(avatar) || undefined}
            alt={name}
            referrerPolicy="no-referrer"
          />
        ) : null}
        <AvatarFallback className="bg-background text-muted-foreground">
          <User
            className={cn('shrink-0', isMd ? 'size-4' : 'size-3.5')}
            strokeWidth={1.75}
            aria-hidden="true"
          />
        </AvatarFallback>
      </Avatar>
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

export default function SpaceSwitcher({ compact = false }: { compact?: boolean } = {}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryProjectId = searchParams.get('project');
  const params = useParams<{ spaceId?: string }>();
  const { user, logout } = useAuth();
  const { projects = [], isLoading: isLoadingProjects, isError: isProjectsError } = useProjects();
  const { data: invitations = [] } = useMyProjectInvitations();

  const activeSpace = useSpaceStore((s) => s.activeSpace);
  const syncOwnerUser = useSpaceStore((s) => s.syncOwnerUser);
  const setPersonalSpace = useSpaceStore((s) => s.setPersonalSpace);
  const setProjectSpace = useSpaceStore((s) => s.setProjectSpace);
  const validateOrHealSpace = useSpaceStore((s) => s.validateOrHealSpace);

  const [open, setOpen] = useState(false);
  const [isCreateProjectOpen, setIsCreateProjectOpen] = useState(false);
  const [isProjectInvitesOpen, setIsProjectInvitesOpen] = useState(false);
  const isHydrated = React.useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false,
  );

  const activeProjects = useMemo(
    () => projects.filter((p) => !p.isArchived),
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

  // Reset persisted activeSpace whenever the authenticated user changes.
  React.useEffect(() => {
    if (user?.id) {
      syncOwnerUser(user.id);
    }
  }, [user?.id, syncOwnerUser]);

  // Auto-heal workspace space and library scope if active project is deleted/inaccessible
  React.useEffect(() => {
    if (
      !params?.spaceId &&
      !isLoadingProjects &&
      !isProjectsError &&
      Array.isArray(projects)
    ) {
      validateOrHealSpace(activeProjects);
    }
  }, [
    params?.spaceId,
    isLoadingProjects,
    isProjectsError,
    projects,
    activeProjects,
    validateOrHealSpace,
  ]);

  // Sync URL [projectId] param and personal /settings routes with useSpaceStore
  React.useEffect(() => {
    const urlSpaceId = params?.spaceId || queryProjectId;
    if (urlSpaceId && urlSpaceId !== 'personal' && urlSpaceId !== 'pages') {
      const matched = projects.find((p) => p.id === urlSpaceId);
      const currentName = activeSpace.type === 'project' ? activeSpace.spaceName : undefined;
      const currentAvatar = activeSpace.type === 'project' ? activeSpace.spaceAvatar : null;
      const resolvedName = matched?.name || currentName || 'Project';
      if (
        matched?.spaceId &&
        (activeSpace.type !== 'project' ||
          activeSpace.spaceId !== matched.spaceId ||
          currentName !== matched.name)
      ) {
        setProjectSpace({
          spaceId: matched.spaceId,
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
    params?.spaceId,
    queryProjectId,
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

  const displayActiveSpace = isHydrated
    ? activeSpace
    : SERVER_PERSONAL_SPACE;

  const currentProject: Project | null = useMemo(() => {
    if (displayActiveSpace.type !== 'project') return null;
    return projects.find((p) => p.spaceId === displayActiveSpace.spaceId) ?? null;
  }, [displayActiveSpace, projects]);

  const isPersonal = displayActiveSpace.type === 'personal';
  const activeSpaceId = displayActiveSpace.type === 'project' ? displayActiveSpace.spaceId : null;

  const handleSelectPersonal = () => {
    setOpen(false);
    setPersonalSpace();
    const search = typeof window !== 'undefined' ? window.location.search : undefined;
    const nextPath = resolvePersonalSwitchPath(pathname, search);
    if (nextPath) router.push(nextPath);
  };

  const handleSelectProject = (proj: {
    id: string;
    spaceId: string;
    name: string;
    avatar?: string | null;
  }) => {
    setOpen(false);
    setProjectSpace({
      spaceId: proj.spaceId,
      name: proj.name,
      avatar: proj.avatar,
    });
    const search = typeof window !== 'undefined' ? window.location.search : undefined;
    const nextPath = resolveProjectSwitchPath(pathname, proj.id, params?.spaceId, search);
    if (nextPath) router.push(nextPath);
  };

  const activeTitle =
    displayActiveSpace.type === 'personal'
      ? 'Personal'
      : currentProject?.name || displayActiveSpace.spaceName || 'Project';

  const activeAvatar =
    !isHydrated
      ? null
      : displayActiveSpace.type === 'personal'
        ? (user?.avatar ?? null)
        : (currentProject?.avatar ?? displayActiveSpace.spaceAvatar ?? null);

  return (
    <>
      {isCreateProjectOpen && (
        <CreateProjectModal
          open={isCreateProjectOpen}
          onOpenChange={setIsCreateProjectOpen}
          onSuccess={(newProj) => {
            setIsCreateProjectOpen(false);
            if (newProj?.id && newProj.spaceId) {
              setProjectSpace({
                spaceId: newProj.spaceId,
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
            title={isPersonal ? 'Flux · Personal space' : activeTitle}
            className={cn(
              compact
                ? 'p-0 flex size-9 items-center justify-center rounded-md border-0 shadow-none transition-colors hover:bg-sidebar-hover cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-primary select-none'
                : 'py-0 whitespace-normal has-[>svg]:px-2 group flex h-8 items-center gap-2 rounded-md border-0 shadow-none px-2 text-13 font-medium text-foreground transition-colors hover:bg-background/80 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-primary select-none max-w-[200px]',
              open && (compact ? 'bg-sidebar-hover' : 'bg-background/80')
            )}
          >
            <SpaceSquareIcon
              name={activeTitle}
              avatar={activeAvatar}
              id={isPersonal ? user?.id || 'personal' : activeSpaceId || undefined}
              size="sm"
              isPersonal={isPersonal}
            />

            {!compact && (
              <span className="truncate text-13 font-medium tracking-tight text-foreground">
                {activeTitle}
              </span>
            )}

            {!compact && (
              <ChevronDown
                className={cn(
                  'size-3.5 text-muted-foreground transition-transform duration-150 shrink-0',
                  open && 'rotate-180 text-foreground'
                )}
                strokeWidth={1.75}
              />
            )}
          </Button>
        </PopoverTrigger>

        <PopoverContent
          side={compact ? 'right' : 'bottom'}
          align={compact ? 'end' : 'start'}
          sideOffset={compact ? 8 : 6}
          className="w-64 p-0 border border-border bg-background text-foreground rounded-lg shadow-raised-200 select-none z-50 overflow-hidden"
        >
          {/* ── 1. Personal Space (always pinned at top) ── */}
          <div className="p-1.5 pb-0.5">
            <Button variant="ghost"
              type="button"
              onClick={handleSelectPersonal}
              className={cn(
                'text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-2.5',
                'flex h-11 w-full items-center gap-2.5 px-2.5 py-0 rounded-md border-0 shadow-none transition-colors cursor-pointer text-left outline-none',
                isPersonal ? 'bg-muted/70' : 'hover:bg-muted/60',
              )}
            >
              <SpaceSquareIcon
                name={personalDisplayName}
                avatar={user?.avatar ?? null}
                id={user?.id || 'personal'}
                size="md"
                isPersonal
              />
              <div className="flex flex-col min-w-0 flex-1">
                <span className="truncate text-13 font-semibold text-foreground leading-tight">
                  {personalDisplayName}
                </span>
                <span className="truncate text-11 text-muted-foreground leading-tight mt-0.5">
                  {user?.email || 'Personal space'}
                </span>
              </div>
            </Button>
          </div>

          {/* ── 2. Project Spaces List ── */}
          {activeProjects.length > 0 && (
            <div>
              <div className="w-full border-t border-border/60" aria-hidden="true" />
              <div className="max-h-[240px] overflow-y-auto px-1.5 pb-1.5 pt-0.5 space-y-0.5">
              {activeProjects.map((proj) => {
                const memberCount = getProjectMemberCount(proj);
                const isSelectedProject = !isPersonal && proj.spaceId === activeSpaceId;
                return (
                  <Button variant="ghost"
                    key={proj.id}
                    type="button"
                    onClick={() =>
                      handleSelectProject({
                        id: proj.id,
                        spaceId: proj.spaceId,
                        name: proj.name,
                        avatar: proj.avatar,
                      })
                    }
                    className={cn(
                      'text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-2.5',
                      'flex h-11 w-full items-center gap-2.5 px-2.5 py-0 rounded-md border-0 shadow-none transition-colors cursor-pointer text-left outline-none',
                      isSelectedProject ? 'bg-muted/70' : 'hover:bg-muted/60',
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
            </div>
          )}

          {/* ── 3. Actions (Create project, Invites, Settings & Sign out) ── */}
          <div className="border-t border-border/60 p-1.5 space-y-0.5">
            <Button variant="ghost"
              type="button"
              onClick={() => {
                setOpen(false);
                setIsCreateProjectOpen(true);
              }}
              className="whitespace-normal has-[>svg]:px-2.5 flex h-8.5 w-full items-center justify-start gap-2.5 px-2.5 py-0 rounded-md border-0 shadow-none text-13 font-normal text-foreground hover:bg-muted/60 transition-colors cursor-pointer text-left outline-none"
            >
              <PlusCircle className="size-4 text-muted-foreground shrink-0" />
              <span>Create project</span>
            </Button>

            <Button variant="ghost"
              type="button"
              onClick={() => {
                setOpen(false);
                setIsProjectInvitesOpen(true);
              }}
              className="whitespace-normal has-[>svg]:px-2.5 flex h-8.5 w-full items-center justify-start gap-2.5 px-2.5 py-0 rounded-md border-0 shadow-none text-13 font-normal text-foreground hover:bg-muted/60 transition-colors cursor-pointer text-left outline-none"
            >
              <Mail className="size-4 text-muted-foreground shrink-0" />
              <span>Project invites</span>
              {invitations.length > 0 && (
                <span className="ml-auto inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-primary px-1 text-10 font-semibold leading-none tabular-nums text-primary-foreground">
                  {invitations.length}
                </span>
              )}
            </Button>

            <Button variant="ghost"
              type="button"
              onClick={() => {
                setOpen(false);
                router.push(activeSpaceId ? `/spaces/${activeSpaceId}/settings` : '/settings');
              }}
              className="whitespace-normal has-[>svg]:px-2.5 flex h-8.5 w-full items-center justify-start gap-2.5 px-2.5 py-0 rounded-md border-0 shadow-none text-13 font-normal text-foreground hover:bg-muted/60 transition-colors cursor-pointer text-left outline-none"
            >
              <Settings className="size-4 text-muted-foreground shrink-0" />
              <span>{isPersonal ? 'Settings' : 'Project settings'}</span>
            </Button>

            <Button variant="ghost"
              type="button"
              onClick={() => {
                setOpen(false);
                setPersonalSpace();
                logout();
              }}
              className="whitespace-normal has-[>svg]:px-2.5 flex h-8.5 w-full items-center justify-start gap-2.5 px-2.5 py-0 rounded-md border-0 shadow-none text-13 font-normal text-destructive hover:bg-destructive/10 transition-colors cursor-pointer text-left outline-none"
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
