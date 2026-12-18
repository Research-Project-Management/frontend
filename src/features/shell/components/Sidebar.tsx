'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  FlaskConical,
  LibraryBig,
  PenLine,
  Settings,
} from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { AIIcon, ProjectsIcon } from '@/shared/components/icons';
import { buildExperimentsHref } from '@/shared/lib/experiments-routes';
import { cn } from '@/shared/lib/utils';
import { useAiCompanionStore } from '@/features/ai/engine/shell';
import { useSpaceStore } from '../store/space.store';
import { resolveNullableSpaceId } from '../lib/space-id';
import { prefetchAppSection } from '@/features/shell/lib/navigation-prefetch';

type NavItemId = 'projects' | 'ai' | 'library' | 'experiments' | 'pages' | 'settings';

interface ShellNavItem {
  id: NavItemId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  getHref: (spaceId: string | null) => string;
}

const PROJECTS_NAV_ITEM: ShellNavItem = {
  id: 'projects',
  label: 'Projects',
  icon: ProjectsIcon,
  getHref: (spaceId) => (spaceId ? `/projects/${spaceId}/overview` : '/home'),
};

const LIBRARY_NAV_ITEM: ShellNavItem = {
  id: 'library',
  label: 'Library',
  icon: LibraryBig,
  getHref: () => '/library',
};

const LABS_NAV_ITEM: ShellNavItem = {
  id: 'experiments',
  label: 'Labs',
  icon: FlaskConical,
  getHref: (spaceId) => buildExperimentsHref({ spaceId }),
};

const WRITING_NAV_ITEM: ShellNavItem = {
  id: 'pages',
  label: 'Writing',
  icon: PenLine,
  getHref: (spaceId) => (spaceId ? `/projects/${spaceId}/writing` : '/writing'),
};

const AI_NAV_ITEM: ShellNavItem = {
  id: 'ai',
  label: 'AI',
  icon: AIIcon,
  getHref: () => '/ai',
};

const SETTINGS_NAV_ITEM: ShellNavItem = {
  id: 'settings',
  label: 'Settings',
  icon: Settings,
  getHref: (spaceId) => (spaceId ? `/projects/${spaceId}/settings` : '/settings'),
};

// Desktop order follows the work pipeline: hub → inputs → output → cross-cutting assistant.
const CORE_PILLARS: ShellNavItem[] = [
  PROJECTS_NAV_ITEM,
  LIBRARY_NAV_ITEM,
  LABS_NAV_ITEM,
  WRITING_NAV_ITEM,
  AI_NAV_ITEM,
];

// Mobile keeps AI as the elevated center button, so it is not part of either side.
const MOBILE_LEFT_ITEMS = [PROJECTS_NAV_ITEM, LIBRARY_NAV_ITEM];
const MOBILE_RIGHT_ITEMS = [LABS_NAV_ITEM, WRITING_NAV_ITEM, SETTINGS_NAV_ITEM];

export default function Sidebar() {
  const queryClient = useQueryClient();
  const pathname = usePathname();
  const isOpen = useAiCompanionStore((s) => s.isOpen);
  const toggleOpen = useAiCompanionStore((s) => s.toggleOpen);
  const activeSpace = useSpaceStore((s) => s.activeSpace);

  const activeProjectSpaceId = resolveNullableSpaceId(activeSpace);

  const isNavItemActive = (id: NavItemId): boolean => {
    if (!pathname) return false;

    const isPagesRoute =
      pathname === '/writing' ||
      pathname.startsWith('/writing/') ||
      /^\/projects\/[^/]+\/writing(\/|$)/.test(pathname);

    const isProjectSettingsRoute = /^\/projects\/[^/]+\/settings(\/|$)/.test(pathname);
    const isProjectExperimentsRoute = /^\/projects\/[^/]+\/experiments(\/|$)/.test(pathname);

    if (id === 'pages') {
      return isPagesRoute;
    }

    if (id === 'projects') {
      if (isPagesRoute || isProjectSettingsRoute || isProjectExperimentsRoute) return false;
      return (
        pathname === '/' ||
        pathname === '/home' ||
        pathname.startsWith('/home/') ||
        pathname === '/work-items' ||
        pathname.startsWith('/work-items/') ||
        pathname === '/milestones' ||
        pathname.startsWith('/milestones/') ||
        pathname === '/projects' ||
        pathname.startsWith('/projects/') ||
        pathname === '/drafts' ||
        pathname.startsWith('/drafts/') ||
        pathname === '/your-work' ||
        pathname.startsWith('/your-work/') ||
        pathname === '/stickies' ||
        pathname.startsWith('/stickies/')
      );
    }

    if (id === 'library') {
      return pathname === '/library' || pathname.startsWith('/library/');
    }

    if (id === 'experiments') {
      return (
        pathname === '/experiments' ||
        pathname.startsWith('/experiments/') ||
        /^\/projects\/[^/]+\/experiments(\/|$)/.test(pathname)
      );
    }

    if (id === 'ai') {
      return pathname === '/ai' || pathname.startsWith('/ai/');
    }

    if (id === 'settings') {
      return (
        pathname === '/settings' ||
        pathname.startsWith('/settings/') ||
        isProjectSettingsRoute
      );
    }

    return false;
  };

  const renderNavLink = (item: ShellNavItem) => {
    const Icon = item.icon;
    const fullPath = item.getHref(activeProjectSpaceId);
    const isActive = isNavItemActive(item.id);

    const handlePrefetch = () => prefetchAppSection(queryClient, item.label);

    return (
      <Link
        key={item.id}
        href={fullPath}
        data-tour={`nav-${item.id}`}
        onMouseEnter={handlePrefetch}
        onFocus={handlePrefetch}
        aria-current={isActive ? 'page' : undefined}
        className="group relative flex flex-1 md:flex-none md:w-full cursor-pointer flex-col items-center justify-center gap-0.5 select-none outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 text-foreground shrink-0 py-0.5"
      >
        <div
          className={cn(
            'relative flex size-7 shrink-0 items-center justify-center rounded-md',
            isActive ? 'bg-sidebar-accent' : 'group-hover:bg-sidebar-hover'
          )}
        >
          <Icon className="relative z-10 size-4.5 text-foreground" />
        </div>

        <span
          className={cn(
            'relative z-10 whitespace-nowrap text-center text-10 md:text-11 tracking-tight leading-none select-none text-foreground',
            isActive ? 'font-medium' : 'font-normal'
          )}
        >
          {item.label}
        </span>
      </Link>
    );
  };

  return (
    <nav
      aria-label="Main Navigation"
      className="order-2 relative flex h-[calc(3.5rem+env(safe-area-inset-bottom))] shrink-0 items-center justify-between bg-transparent px-2 pt-1 pb-[env(safe-area-inset-bottom)] md:order-1 md:h-full md:w-[68px] md:flex-col md:justify-start md:rounded-none md:border-t-0 md:border-r-0 md:bg-muted md:px-1 md:pt-2 md:pb-3 select-none z-30"
    >
      {/* ── Mobile Navigation Bar Background ── */}
      <div className="md:hidden absolute inset-0 pointer-events-none -z-10 bg-muted border-t border-border" />

      {/* ── Mobile Layout (< md): Left 2 items + Elevated Center AI Button + Right items ── */}
      <div className="flex md:hidden items-center justify-around w-full">
        {MOBILE_LEFT_ITEMS.map(renderNavLink)}

        {/* Center Floating AI Chat Button nested in Notch */}
        <div className="flex items-center justify-center px-1 shrink-0">
          <button
            type="button"
            data-tour="nav-ai"
            onClick={toggleOpen}
            aria-label="Ask AI Assistant"
            title="Ask AI Assistant"
            className={cn(
              'relative flex size-10 shrink-0 -translate-y-4 items-center justify-center rounded-full bg-background border border-border cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ai select-none overflow-hidden z-20',
              isOpen && 'ring-1 ring-ai'
            )}
          >
            <img
              src="/Chat.svg"
              alt="AI Assistant"
              className="size-full object-cover rounded-full block"
            />
          </button>
        </div>

        {MOBILE_RIGHT_ITEMS.map(renderNavLink)}
      </div>

      {/* ── Desktop Layout (>= md): 5 Core Pillars at Top + Settings Pinned at Bottom ── */}
      <div className="hidden md:flex flex-col items-center justify-start gap-3 w-full shrink-0">
        {CORE_PILLARS.map(renderNavLink)}
      </div>

      <div className="hidden md:flex flex-col items-center mt-auto w-full shrink-0">
        {renderNavLink(SETTINGS_NAV_ITEM)}
      </div>
    </nav>
  );
}
