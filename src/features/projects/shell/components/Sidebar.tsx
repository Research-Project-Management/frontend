'use client';

import React, { useEffect, useMemo } from 'react';
import { useParams, usePathname } from 'next/navigation';
import Link from 'next/link';
import {
  Activity,
  Archive,
  BarChart3,
  Home,
  UserStar,
  Compass,
  Flag,
  MessageSquare,
  PanelLeft,
  Plus,
} from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import { APP_EVENTS, emitAppEvent } from '@/config/events';
import {
  DraftsIcon,
  ProjectAvatar,
  WorkItemsIcon,
  StickiesIcon,
} from '@/shared/components/icons';
import { useProjectsQuery } from '../hooks/use-project';
import { useQueryClient } from '@tanstack/react-query';
import { useSpaceStore } from '@/features/shell/store/space.store';
import {
  prefetchWorkspaceRoute,
  prefetchProjectSubmodule,
} from '@/features/shell/lib/navigation-prefetch';
import { ProjectChatSubNav } from './ProjectChatSubNav';
import { ProjectModulesPopover } from './ProjectModulesPopover';

type NavItem = {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  to: string;
  exact?: boolean;
  moduleKey?: string;
};

// ── Component ─────────────────────────────────────────────────────────────────

export function Sidebar({ onToggle }: { onToggle?: () => void }) {
  const queryClient = useQueryClient();
  const params = useParams<{ projectId?: string }>();
  const pathname = usePathname();

  const activeSpace = useSpaceStore((s) => s.activeSpace);
  const setProjectSpace = useSpaceStore((s) => s.setProjectSpace);
  const validateOrHealSpace = useSpaceStore((s) => s.validateOrHealSpace);

  const { projects = [], isLoading: isProjectsLoading } = useProjectsQuery();
  const activeProjects = useMemo(
    () => projects.filter((p) => !p.isArchived),
    [projects],
  );

  const isExplicitPersonalRoute =
    Boolean(pathname) &&
    (/^\/(home|work-items|milestones|your-work|stickies|drafts)(\/|$)/.test(pathname) ||
      /^\/projects\/(archives|favorite|invites)(\/|$)/.test(pathname));

  const routeProjectId =
    params?.projectId &&
    params.projectId !== 'personal' &&
    params.projectId !== 'archives' &&
    params.projectId !== 'favorite' &&
    params.projectId !== 'invites'
      ? params.projectId
      : null;

  const resolvedSpaceId =
    routeProjectId ||
    (!isExplicitPersonalRoute ? activeSpace.spaceId : null) ||
    null;

  const isProjectMode = Boolean(resolvedSpaceId);

  const resolvedProjectId =
    resolvedSpaceId ||
    (projects && projects.length > 0 ? projects[0]?.id : '') ||
    '';

  const activeProject = useMemo(
    () => (resolvedProjectId ? projects.find((p) => p.id === resolvedProjectId) : undefined),
    [projects, resolvedProjectId],
  );

  useEffect(() => {
    if (!isProjectsLoading && projects.length > 0 && activeSpace.type === 'project') {
      validateOrHealSpace(projects.filter((p) => !p.isArchived));
    }
  }, [isProjectsLoading, projects, activeSpace.type, validateOrHealSpace]);

  // ── 1. Personal Space (Private) Navigation ─────────────────────────────────
  const personalNavItems: NavItem[] = useMemo(
    () => [
      { label: 'Home', icon: Home, to: '/home', exact: true },
      { label: 'Work items', icon: WorkItemsIcon, to: '/work-items', exact: false },
      { label: 'Milestones', icon: Flag, to: '/milestones', exact: false },
      { label: 'Your work', icon: UserStar, to: '/your-work', exact: false },
      { label: 'Drafts', icon: DraftsIcon, to: '/drafts', exact: false },
      { label: 'Stickies', icon: StickiesIcon, to: '/stickies', exact: false },
    ],
    []
  );

  // ── 2. Project Space Navigation (100% Project-Scoped) ──────────────────────
  const projectModuleItems: NavItem[] = useMemo(() => {
    if (!resolvedProjectId) return [];

    const allItems: NavItem[] = [
      {
        label: 'Overview',
        icon: Compass,
        to: `/projects/${resolvedProjectId}/overview`,
        moduleKey: 'overview',
      },
      {
        label: 'Work items',
        icon: WorkItemsIcon,
        to: `/projects/${resolvedProjectId}/work-items`,
        moduleKey: 'work-items',
      },
      {
        label: 'Milestones',
        icon: Flag,
        to: `/projects/${resolvedProjectId}/milestones`,
        moduleKey: 'milestones',
      },
      {
        label: 'Chat',
        icon: MessageSquare,
        to: `/projects/${resolvedProjectId}/chat`,
        moduleKey: 'messages',
      },
      {
        label: 'Analytics',
        icon: BarChart3,
        to: `/projects/${resolvedProjectId}/analytics`,
        moduleKey: 'analytics',
      },
      {
        label: 'Activity',
        icon: Activity,
        to: `/projects/${resolvedProjectId}/activity`,
        moduleKey: 'activity',
      },
      {
        label: 'Archives',
        icon: Archive,
        to: `/projects/${resolvedProjectId}/archives`,
        moduleKey: 'archives',
      },
    ];

    const rawModules = activeProject?.modules;
    if (!rawModules || rawModules.length === 0) {
      return allItems;
    }

    const enabledSet = new Set(
      rawModules.map((m) => {
        const normalized = String(m).trim().toLowerCase().replace(/_/g, '-');
        return normalized === 'messages' ? 'chat' : normalized;
      }),
    );

    return allItems.filter((item) => {
      if (
        item.moduleKey === 'overview' ||
        item.moduleKey === 'work-items' ||
        item.moduleKey === 'analytics' ||
        item.moduleKey === 'activity'
      ) {
        return true;
      }
      const canonical = item.moduleKey === 'messages' ? 'chat' : item.moduleKey;
      return !canonical || enabledSet.has(canonical);
    });
  }, [resolvedProjectId, activeProject?.modules]);

  // ── Navigation Helpers ─────────────────────────────────────────────────────
  const isItemActive = (item: NavItem) => {
    if (item.exact) return pathname === item.to || pathname === item.to + '/';
    return pathname === item.to || pathname.startsWith(item.to + '/');
  };

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <aside className="flex flex-col h-full w-full shrink-0 overflow-hidden bg-transparent select-none">
      {/* Topbar Header matching Library, Labs & Settings h-11 */}
      <div className="h-11 px-2.5 flex items-center shrink-0">
        <div className="flex items-center justify-between h-8 px-1 font-semibold text-sm tracking-tight text-foreground select-none w-full">
          <span className="shrink-0 font-semibold text-15 tracking-tight text-foreground truncate max-w-[180px]">
            {isProjectMode
              ? activeProject?.name ||
                (activeSpace.type === 'project' ? activeSpace.spaceName : undefined) ||
                'Project'
              : 'Personal'}
          </span>
          <div className="flex items-center gap-0.5 shrink-0">
            {isProjectMode && resolvedProjectId ? (
              <ProjectModulesPopover projectId={resolvedProjectId} />
            ) : null}
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => {
                    if (onToggle) {
                      onToggle();
                    } else {
                      emitAppEvent(APP_EVENTS.TOGGLE_PROJECT_SIDEBAR);
                    }
                  }}
                  aria-label="Collapse sidebar"
                  className="rounded-md p-1.5 text-foreground hover:bg-muted cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-primary shrink-0"
                >
                  <PanelLeft className="size-4 shrink-0 text-foreground" strokeWidth={1.5} />
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom" align="start" sideOffset={6} alignOffset={2}>
                Collapse sidebar
              </TooltipContent>
            </Tooltip>
          </div>
        </div>
      </div>

      {/* Scrollable Navigation Content */}
      <div className="flex-1 min-h-0 overflow-y-auto sidebar-scrollbar flex flex-col gap-3 p-2.5 pt-2.5 pb-1">
        {isProjectMode ? (
          /* ── PROJECT SPACE VIEW (100% Project-Scoped) ── */
          <div className="shrink-0">
            <nav className="flex flex-col gap-0.5" aria-label="Project modules">
              {projectModuleItems.map((item) => {
                const active = isItemActive(item);
                return (
                  <React.Fragment key={item.label}>
                    <Link
                      href={item.to}
                      onMouseEnter={() => {
                        if (item.moduleKey && resolvedProjectId) {
                          prefetchProjectSubmodule(queryClient, resolvedProjectId, item.moduleKey);
                        } else {
                          prefetchWorkspaceRoute(queryClient, item.to);
                        }
                      }}
                      onFocus={() => {
                        if (item.moduleKey && resolvedProjectId) {
                          prefetchProjectSubmodule(queryClient, resolvedProjectId, item.moduleKey);
                        } else {
                          prefetchWorkspaceRoute(queryClient, item.to);
                        }
                      }}
                      className={cn(
                        'group relative flex h-8 items-center gap-2.5 rounded-md px-2.5 text-13 leading-5 outline-none',
                        active
                          ? 'bg-muted text-foreground font-medium'
                          : 'text-foreground hover:bg-muted font-normal'
                      )}
                    >
                      <item.icon className="relative z-10 size-4 shrink-0 text-foreground" />
                      <span className="relative z-10 min-w-0 truncate tracking-tight">
                        {item.label}
                      </span>
                    </Link>
                    {item.moduleKey === 'messages' && active && resolvedProjectId && (
                      <ProjectChatSubNav projectId={resolvedProjectId} />
                    )}
                  </React.Fragment>
                );
              })}
            </nav>
          </div>
        ) : (
          /* ── PERSONAL SPACE (PRIVATE) VIEW ── */
          <>
            <div className="shrink-0">
              <nav className="flex flex-col gap-0.5" aria-label="Personal navigation">
                {personalNavItems.map((item) => {
                  const active = isItemActive(item);
                  return (
                    <Link
                      href={item.to}
                      key={item.label}
                      onMouseEnter={() => prefetchWorkspaceRoute(queryClient, item.to)}
                      onFocus={() => prefetchWorkspaceRoute(queryClient, item.to)}
                      className={cn(
                        'group relative flex h-8 items-center gap-2.5 rounded-md px-2.5 text-13 leading-5 outline-none',
                        active
                          ? 'bg-muted text-foreground font-medium'
                          : 'text-foreground hover:bg-muted font-normal'
                      )}
                    >
                      <item.icon className="relative z-10 size-4 shrink-0 text-foreground" />
                      <span className="relative z-10 min-w-0 truncate tracking-tight">
                        {item.label}
                      </span>
                    </Link>
                  );
                })}
              </nav>
            </div>

            <div className="pt-2 border-t border-border/60 shrink-0">
              <div className="flex items-center justify-between px-2.5 pb-1">
                <span className="text-11 font-medium text-muted-foreground tracking-tight">
                  Projects
                </span>
                <button
                  type="button"
                  onClick={() => emitAppEvent(APP_EVENTS.OPEN_CREATE_PROJECT)}
                  aria-label="Create project"
                  title="Create project"
                  className="rounded-md p-1 text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-ring shrink-0"
                >
                  <Plus className="size-3.5 shrink-0" strokeWidth={1.75} />
                </button>
              </div>

              {activeProjects.length > 0 ? (
                <nav className="flex flex-col gap-0.5" aria-label="Projects list">
                  {activeProjects.slice(0, 6).map((proj) => (
                    <Link
                      key={proj.id}
                      href={`/projects/${encodeURIComponent(proj.id)}/overview`}
                      onClick={() =>
                        setProjectSpace({
                          id: proj.id,
                          name: proj.name,
                          avatar: proj.avatar ?? null,
                        })
                      }
                      className="group relative flex h-8 items-center gap-2.5 rounded-md px-2.5 text-13 leading-5 text-foreground hover:bg-muted font-normal outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    >
                      <ProjectAvatar
                        avatar={proj.avatar}
                        name={proj.name}
                        id={proj.id}
                        size="xs"
                        className="size-4 rounded-[4px] shrink-0"
                      />
                      <span className="min-w-0 truncate tracking-tight">
                        {proj.name}
                      </span>
                    </Link>
                  ))}
                </nav>
              ) : (
                <button
                  type="button"
                  onClick={() => emitAppEvent(APP_EVENTS.OPEN_CREATE_PROJECT)}
                  className="flex w-full h-8 items-center gap-2.5 rounded-md px-2.5 text-13 leading-5 text-muted-foreground hover:text-foreground hover:bg-muted font-normal cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-ring text-left"
                >
                  <Plus className="size-4 shrink-0" strokeWidth={1.5} />
                  <span className="min-w-0 truncate tracking-tight">Create project</span>
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </aside>
  );
}

export default Sidebar;
