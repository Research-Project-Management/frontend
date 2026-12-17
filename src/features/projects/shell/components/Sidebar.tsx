'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useParams, usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ChevronDown,
  Home,
  UserStar,
  Compass,
  Flag,
  BarChart3,
  MessageSquare,
  PanelLeft,
  ShieldCheck,
  ClipboardCheck,
  Archive,
  Trash2,
} from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import { APP_EVENTS, emitAppEvent } from '@/config/events';
import {
  DraftsIcon,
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
  const router = useRouter();
  const params = useParams<{ projectId?: string }>();
  const pathname = usePathname();
  const [workOpen, setWorkOpen] = useState(true);

  const activeSpace = useSpaceStore((s) => s.activeSpace);
  const validateOrHealSpace = useSpaceStore((s) => s.validateOrHealSpace);

  const { projects = [], isLoading: isProjectsLoading } = useProjectsQuery();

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
    if (!routeProjectId && !isProjectsLoading && projects.length > 0 && activeSpace.type === 'project') {
      validateOrHealSpace(projects.filter((p) => !p.isArchived));
    }
  }, [routeProjectId, isProjectsLoading, projects, activeSpace.type, validateOrHealSpace]);

  // ── 1. Personal Space (Private) Navigation ─────────────────────────────────
  const personalNavItems: NavItem[] = useMemo(
    () => [
      { label: 'Home', icon: Home, to: '/home', exact: true },
      { label: 'Drafts', icon: DraftsIcon, to: '/drafts', exact: false },
      { label: 'Your work', icon: UserStar, to: '/your-work', exact: false },
      { label: 'Stickies', icon: StickiesIcon, to: '/stickies', exact: false },
    ],
    []
  );

  const personalWorkNavItems: NavItem[] = useMemo(
    () => [
      { label: 'Work items', icon: WorkItemsIcon, to: '/work-items', exact: false },
      { label: 'Milestones', icon: Flag, to: '/milestones', exact: false },
      { label: 'Archives', icon: Archive, to: '/work-items/archives', exact: false },
      { label: 'Trash', icon: Trash2, to: '/work-items/trash', exact: false },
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
        label: 'Analytics',
        icon: BarChart3,
        to: `/projects/${resolvedProjectId}/analytics`,
        moduleKey: 'analytics',
      },
      {
        label: 'Work items',
        icon: WorkItemsIcon,
        to: `/projects/${resolvedProjectId}/work-items`,
        moduleKey: 'work-items',
      },
      {
        label: 'Archives',
        icon: Archive,
        to: `/projects/${resolvedProjectId}/archives`,
        moduleKey: 'archives',
      },
      {
        label: 'Trash',
        icon: Trash2,
        to: `/projects/${resolvedProjectId}/work-items/trash`,
        moduleKey: 'trash',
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
        label: 'Review',
        icon: ShieldCheck,
        to: `/projects/${resolvedProjectId}/review`,
        moduleKey: 'review',
      },
      {
        label: 'Closeout',
        icon: ClipboardCheck,
        to: `/projects/${resolvedProjectId}/closeout`,
        moduleKey: 'closeout',
      },
    ];

    const rawModules = activeProject?.modules;
    if (!rawModules || rawModules.length === 0) {
      return allItems.filter(
        (item) =>
          item.moduleKey !== 'archives' &&
          item.moduleKey !== 'trash' &&
          item.moduleKey !== 'closeout',
      );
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
        item.moduleKey === 'analytics'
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
      <div className="flex-1 min-h-0 overflow-y-auto sidebar-scrollbar flex flex-col gap-1.5 p-2.5 pt-2.5 pb-1">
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
                        {item.label === 'Archives'
                          ? 'Work item archives'
                          : item.label === 'Trash'
                            ? 'Work item trash'
                            : item.label}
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
            <button
              type="button"
              onClick={() => {
                if (pathname === '/work-items' || pathname.startsWith('/work-items/')) {
                  emitAppEvent(APP_EVENTS.OPEN_NEW_WORK_ITEM_MODAL);
                } else {
                  router.push('/work-items?create=1');
                }
              }}
              className="flex h-8 w-full items-center gap-2 rounded-md border border-border bg-background px-2.5 text-13 font-medium text-foreground shadow-none outline-none transition-colors hover:bg-muted focus-visible:ring-1 focus-visible:ring-primary"
            >
              <WorkItemsIcon className="size-4 shrink-0 text-foreground" />
              <span className="truncate">New work item</span>
            </button>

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

            <div className="pt-1 shrink-0">
              <button
                type="button"
                onClick={() => setWorkOpen((open) => !open)}
                aria-expanded={workOpen}
                className="flex h-7 w-full items-center justify-between rounded-md px-2.5 text-11 font-medium text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring"
              >
                <span>Work</span>
                <ChevronDown
                  className={cn('size-3.5 transition-transform', !workOpen && '-rotate-90')}
                  strokeWidth={1.75}
                />
              </button>
              {workOpen && (
                <nav className="flex flex-col gap-0.5" aria-label="Personal work management">
                  {personalWorkNavItems.map((item) => {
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
              )}
            </div>

          </>
        )}
      </div>
    </aside>
  );
}

export default Sidebar;
