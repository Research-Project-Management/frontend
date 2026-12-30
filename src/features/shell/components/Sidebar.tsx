'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  FlaskConical,
  LibraryBig,
  PenLine,
  Search,
  Settings,
} from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { AIIcon, ProjectsIcon } from '@/shared/components/icons';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/shared/components/ui/tooltip';
import { Button } from '@/shared/components/ui/button';
import {
  buildExperimentsHref,
  isExperimentsPathname,
  isProjectExperimentsPathname,
} from '@/shared/lib/experiments-routes';
import { cn } from '@/shared/lib/utils';
import { APP_EVENTS, emitAppEvent } from '@/config/events';
import { useAiCompanionStore } from '@/features/ai/engine/shell';
import { useSpaceStore } from '../store/space.store';
import { resolveNullableSpaceId } from '../lib/space-id';
import { prefetchAppSection } from '@/features/shell/lib/navigation-prefetch';
import SpaceSwitcher from './SpaceSwitcher';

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
  getHref: (spaceId) => (spaceId ? `/spaces/${spaceId}/overview` : '/home'),
};

const LIBRARY_NAV_ITEM: ShellNavItem = {
  id: 'library',
  label: 'Library',
  icon: LibraryBig,
  getHref: () => '/library',
};

const EXPERIMENTS_NAV_ITEM: ShellNavItem = {
  id: 'experiments',
  label: 'Experiments',
  icon: FlaskConical,
  getHref: (spaceId) => buildExperimentsHref({ spaceId }),
};

const WRITING_NAV_ITEM: ShellNavItem = {
  id: 'pages',
  label: 'Writing',
  icon: PenLine,
  getHref: (spaceId) => (spaceId ? `/spaces/${spaceId}/writing` : '/writing'),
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
  getHref: (spaceId) => (spaceId ? `/spaces/${spaceId}/settings` : '/settings'),
};

// Desktop order follows the work pipeline: hub → inputs → output → cross-cutting assistant.
const CORE_PILLARS: ShellNavItem[] = [
  PROJECTS_NAV_ITEM,
  LIBRARY_NAV_ITEM,
  EXPERIMENTS_NAV_ITEM,
  WRITING_NAV_ITEM,
  AI_NAV_ITEM,
];

// Mobile keeps AI as the elevated center button, so it is not part of either side.
const MOBILE_LEFT_ITEMS = [PROJECTS_NAV_ITEM, LIBRARY_NAV_ITEM];
const MOBILE_RIGHT_ITEMS = [EXPERIMENTS_NAV_ITEM, WRITING_NAV_ITEM, SETTINGS_NAV_ITEM];

export default function Sidebar() {
  const queryClient = useQueryClient();
  const pathname = usePathname();
  const isOpen = useAiCompanionStore((s) => s.isOpen);
  const toggleOpen = useAiCompanionStore((s) => s.toggleOpen);
  const activeSpace = useSpaceStore((s) => s.activeSpace);

  const activeProjectSpaceId =
    activeSpace.type === 'project' ? resolveNullableSpaceId(activeSpace) : null;

  const isNavItemActive = (id: NavItemId): boolean => {
    if (!pathname) return false;

    const isPagesRoute =
      pathname === '/writing' ||
      pathname.startsWith('/writing/') ||
      /^\/spaces\/[^/]+\/writing(\/|$)/.test(pathname);

    const isProjectSettingsRoute = /^\/spaces\/[^/]+\/settings(\/|$)/.test(pathname);
    const isProjectExperimentsRoute = isProjectExperimentsPathname(pathname);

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
        pathname === '/spaces' ||
        pathname.startsWith('/spaces/') ||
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
      return isExperimentsPathname(pathname) || pathname.startsWith('/experiments/');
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

  const renderNavLink = (item: ShellNavItem, showTooltip = false) => {
    const Icon = item.icon;
    const fullPath = item.getHref(activeProjectSpaceId);
    const isActive = isNavItemActive(item.id);

    const handlePrefetch = () => prefetchAppSection(queryClient, item.label);

    const link = (
      <Link
        key={showTooltip ? undefined : item.id}
        href={fullPath}
        data-tour={`nav-${item.id}`}
        title={showTooltip ? undefined : item.label}
        aria-label={item.label}
        onMouseEnter={handlePrefetch}
        onFocus={handlePrefetch}
        aria-current={isActive ? 'page' : undefined}
        className="group relative flex flex-1 md:flex-none md:w-full cursor-pointer flex-col items-center justify-center gap-0.5 select-none outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 text-foreground shrink-0 py-0.5 md:py-0"
      >
        <div
          className={cn(
            'relative flex size-7 md:size-9 shrink-0 items-center justify-center rounded-md transition-colors text-foreground',
            isActive
              ? 'bg-background border border-border/60'
              : 'group-hover:bg-sidebar-hover'
          )}
        >
          <Icon className="relative z-10 size-4.5" />
        </div>

        <span
          className={cn(
            'md:hidden relative z-10 whitespace-nowrap text-center text-10 tracking-tight leading-none select-none text-foreground',
            isActive ? 'font-medium' : 'font-normal'
          )}
        >
          {item.label}
        </span>
      </Link>
    );

    if (!showTooltip) {
      return link;
    }

    return (
      <Tooltip key={item.id}>
        <TooltipTrigger asChild>{link}</TooltipTrigger>
        <TooltipContent side="right" sideOffset={8}>
          {item.label}
        </TooltipContent>
      </Tooltip>
    );
  };

  return (
    <nav
      aria-label="Main Navigation"
      className="order-2 relative flex h-[calc(3.5rem+env(safe-area-inset-bottom))] shrink-0 items-center justify-between bg-transparent px-2 pt-1 pb-[env(safe-area-inset-bottom)] md:order-1 md:h-full md:w-14 md:flex-col md:justify-start md:rounded-none md:border-t-0 md:border-r-0 md:bg-muted md:px-2.5 md:py-3 select-none z-30"
    >
      {/* ── Mobile Navigation Bar Background ── */}
      <div className="md:hidden absolute inset-0 pointer-events-none -z-10 bg-muted border-t border-border" />

      {/* ── Mobile Layout (< md): Left 2 items + Elevated Center AI Button + Right items ── */}
      <div className="flex md:hidden items-center justify-around w-full">
        {MOBILE_LEFT_ITEMS.map((item) => renderNavLink(item))}

        {/* Center Floating AI Chat Button nested in Notch */}
        <div className="flex items-center justify-center px-1 shrink-0">
          <Button
            variant="ghost"
            size="icon"
            type="button"
            data-tour="nav-ai"
            onClick={toggleOpen}
            aria-label="Ask AI Assistant"
            className={cn(
              'relative flex size-10 shrink-0 -translate-y-4 items-center justify-center rounded-full bg-background border border-border cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ai select-none overflow-hidden z-20 p-0',
              isOpen && 'ring-1 ring-ai'
            )}
          >
            <img
              src="/Chat.svg"
              alt="AI Assistant"
              className="size-full object-cover rounded-full block"
            />
          </Button>
        </div>

        {MOBILE_RIGHT_ITEMS.map((item) => renderNavLink(item))}
      </div>

      {/* ── Desktop Layout (>= md): Flux Logo + 5 Core Pillars + Search at Top, Settings + SpaceSwitcher at Bottom ── */}
      <div className="hidden md:flex flex-col items-center justify-start gap-2 w-full shrink-0">
        <Link
          href={activeProjectSpaceId ? `/spaces/${activeProjectSpaceId}/overview` : '/home'}
          aria-label="Flux Home"
          className="mb-2 flex size-9 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-sidebar-hover outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <Image
            src="/Flux.svg"
            width={22}
            height={22}
            priority
            className="size-5.5 shrink-0 object-contain"
            alt="Flux"
          />
        </Link>
        {CORE_PILLARS.map((item) => renderNavLink(item, true))}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-md"
              type="button"
              onClick={() => emitAppEvent(APP_EVENTS.OPEN_QUICK_SEARCH)}
              aria-label="Search"
              className="group relative flex size-9 shrink-0 items-center justify-center rounded-md text-foreground transition-colors hover:bg-sidebar-hover cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <Search className="size-4.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="right" sideOffset={8}>
            Search
          </TooltipContent>
        </Tooltip>
      </div>

      <div className="hidden md:flex flex-col items-center gap-2 mt-auto w-full shrink-0">
        <SpaceSwitcher compact />
      </div>
    </nav>
  );
}
