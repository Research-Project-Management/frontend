'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useParams, usePathname } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  ChevronDown,
  Home,
  UserStar,
  SquareActivity,
  Diamond,
  SquareChartGantt,
  MessageSquare,
  PanelLeft,
  SquareCheckBig,
  ShieldCheck,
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
      { label: 'Milestones', icon: Diamond, to: '/milestones', exact: false },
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
        icon: SquareActivity,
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
        icon: Diamond,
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
        icon: SquareChartGantt,
        to: `/projects/${resolvedProjectId}/analytics`,
        moduleKey: 'analytics',
      },
      {
        label: 'Review',
        icon: SquareCheckBig,
        to: `/projects/${resolvedProjectId}/review`,
        moduleKey: 'review',
      },
      {
        label: 'Closeout',
        icon: ShieldCheck,
        to: `/projects/${resolvedProjectId}/closeout`,
        moduleKey: 'closeout',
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
        item.moduleKey === 'work-items'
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

  const isProjectChatRoute = Boolean(
    resolvedProjectId &&
      pathname?.startsWith(`/projects/${resolvedProjectId}/chat`),
  );
  const [showProjectNavInChat, setShowProjectNavInChat] = useState(false);
  const [insightsOpen, setInsightsOpen] = useState(true);
  const [manageOpen, setManageOpen] = useState(true);

  useEffect(() => {
    if (isProjectChatRoute) {
      setShowProjectNavInChat(false);
    }
  }, [isProjectChatRoute]);

  const showChatDrilldown = isProjectChatRoute && !showProjectNavInChat;

  return (
    <aside className="relative flex flex-col h-full w-full shrink-0 bg-transparent select-none">
      {/* Topbar Header matching Library, Labs & Settings h-11 */}
      <div className="h-11 px-2.5 flex items-center shrink-0">
        <div className="flex items-center justify-between h-8 font-semibold text-sm tracking-tight text-foreground select-none w-full">
          {showChatDrilldown ? (
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setShowProjectNavInChat(true)}
                aria-label="Back to project"
                className="size-7 rounded-md hover:bg-muted text-foreground flex items-center justify-center transition-colors cursor-pointer shrink-0 outline-none focus-visible:ring-1 focus-visible:ring-primary"
              >
                <ArrowLeft className="size-3.5" aria-hidden="true" />
              </button>
              <span className="shrink-0 font-semibold text-15 tracking-tight text-foreground truncate">
                Chat
              </span>
            </div>
          ) : (
            <span className="min-w-0 flex-1 font-semibold text-15 tracking-tight text-foreground truncate">
              {isProjectMode
                ? activeProject?.name ||
                  (activeSpace.type === 'project' ? activeSpace.spaceName : undefined) ||
                  'Project'
                : 'Personal'}
            </span>
          )}
          <div className="flex items-center gap-0.5 shrink-0">
            {isProjectMode && resolvedProjectId && !showChatDrilldown ? (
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
          showChatDrilldown && resolvedProjectId ? (
            <div className="min-h-0 flex-1">
              <ProjectChatSubNav projectId={resolvedProjectId} />
            </div>
          ) : (
            <div className="shrink-0 space-y-2">
              <button
                type="button"
                onClick={() => emitAppEvent(APP_EVENTS.OPEN_NEW_WORK_ITEM_MODAL)}
                className="flex h-8 w-full items-center gap-2 rounded-md border border-border bg-background px-2.5 text-13 font-medium text-foreground shadow-none outline-none transition-colors hover:bg-muted focus-visible:ring-1 focus-visible:ring-primary cursor-pointer"
              >
                <WorkItemsIcon className="size-4 shrink-0 text-foreground" />
                <span className="truncate">New work item</span>
              </button>
              <nav className="flex flex-col gap-0.5" aria-label="Project modules">
                {(() => {
                  const INSIGHTS_KEYS = new Set(['analytics', 'review', 'closeout']);
                  const MANAGE_KEYS = new Set(['archives', 'trash']);
                  const coreItems = projectModuleItems.filter(
                    (it) => !INSIGHTS_KEYS.has(it.moduleKey || '') && !MANAGE_KEYS.has(it.moduleKey || ''),
                  );
                  const insightsItems = projectModuleItems.filter((it) =>
                    INSIGHTS_KEYS.has(it.moduleKey || ''),
                  );
                  const manageItems = projectModuleItems.filter((it) =>
                    MANAGE_KEYS.has(it.moduleKey || ''),
                  );

                  const renderItem = (item: (typeof projectModuleItems)[number]) => {
                    const active = isItemActive(item);
                    return (
                      <Link
                        key={item.label}
                        href={item.to}
                        onClick={() => {
                          if (item.moduleKey === 'messages' && isProjectChatRoute) {
                            setShowProjectNavInChat(false);
                          }
                        }}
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
                            : 'text-foreground hover:bg-muted font-normal',
                        )}
                      >
                        <item.icon className="relative z-10 size-4 shrink-0 text-foreground" />
                        <span className="relative z-10 min-w-0 truncate tracking-tight">
                          {item.label}
                        </span>
                      </Link>
                    );
                  };

                  return (
                    <>
                      {coreItems.map(renderItem)}

                      {insightsItems.length > 0 && (
                        <div className="mt-1.5 flex flex-col gap-0.5">
                          <button
                            type="button"
                            onClick={() => setInsightsOpen((v) => !v)}
                            className="flex h-6 items-center justify-between px-2.5 text-11 font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer select-none"
                          >
                            <span>Insights</span>
                            <ChevronDown
                              className={cn(
                                'size-3 transition-transform',
                                !insightsOpen && '-rotate-90',
                              )}
                              aria-hidden="true"
                            />
                          </button>
                          {insightsOpen && insightsItems.map(renderItem)}
                        </div>
                      )}

                      {manageItems.length > 0 && (
                        <div className="mt-1.5 flex flex-col gap-0.5">
                          <button
                            type="button"
                            onClick={() => setManageOpen((v) => !v)}
                            className="flex h-6 items-center justify-between px-2.5 text-11 font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer select-none"
                          >
                            <span>Manage</span>
                            <ChevronDown
                              className={cn(
                                'size-3 transition-transform',
                                !manageOpen && '-rotate-90',
                              )}
                              aria-hidden="true"
                            />
                          </button>
                          {manageOpen && manageItems.map(renderItem)}
                        </div>
                      )}
                    </>
                  );
                })()}
              </nav>
            </div>
          )
        ) : (
          /* ── PERSONAL SPACE (PRIVATE) VIEW ── */
          <>
            <button
              type="button"
              onClick={() => emitAppEvent(APP_EVENTS.OPEN_NEW_WORK_ITEM_MODAL)}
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
