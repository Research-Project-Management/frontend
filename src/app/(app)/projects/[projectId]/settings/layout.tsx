'use client';

import React from 'react';
import Link from 'next/link';
import { useParams, usePathname } from 'next/navigation';
import {
  ArrowLeft,
  SlidersHorizontal,
  Users,
  CircleDot,
  Tag,
  LayoutGrid,
} from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { cn } from '@/shared/lib/utils';
import { prefetchProjectSettingsTab } from '@/features/shell/lib/navigation-prefetch';

const PROJECT_SETTINGS_NAV = [
  {
    key: 'general' as const,
    label: 'General',
    icon: SlidersHorizontal,
    href: '',
  },
  {
    key: 'members' as const,
    label: 'Members',
    icon: Users,
    href: '/members',
  },
  {
    key: 'states' as const,
    label: 'States',
    icon: CircleDot,
    href: '/states',
  },
  {
    key: 'labels' as const,
    label: 'Labels',
    icon: Tag,
    href: '/labels',
  },
  {
    key: 'modules' as const,
    label: 'Modules',
    icon: LayoutGrid,
    href: '/modules',
  },
] as const;

export default function ProjectSettingLayout({
  children,
}: {
  children?: React.ReactNode;
}) {
  const params = useParams<{ projectId: string }>();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const projectId = params?.projectId || '';
  const basePath = `/projects/${projectId}/settings`;

  const getIsActive = (tabHref: string) => {
    if (tabHref === '') {
      return pathname === basePath || pathname === `${basePath}/`;
    }
    const fullPath = `${basePath}${tabHref}`;
    return pathname === fullPath || pathname.startsWith(fullPath + '/');
  };

  return (
    <div className="flex flex-col lg:flex-row h-full w-full bg-background overflow-hidden relative select-none">
      {/* Left Vertical Sidebar on >= 1024px; Top Horizontal Sub-bar on < 1024px */}
      <aside
        aria-label="Project Settings navigation"
        className="h-full w-60 shrink-0 border-r border-border bg-background lg:bg-transparent flex flex-col select-none max-lg:w-full max-lg:h-auto max-lg:border-r-0 max-lg:border-b"
      >
        <div
          className="h-11 px-3.5 flex items-center justify-between gap-2 shrink-0 border-b border-border/60 lg:border-b-0"
          style={{ paddingLeft: 'max(0.875rem, var(--header-offset, 0px))' }}
        >
          <Link
            href={`/projects/${projectId}/work-items`}
            className="relative inline-flex items-center gap-1.5 text-13 font-medium text-muted-foreground hover:text-foreground transition-colors rounded-md px-1.5 py-1 -ml-1.5 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1.5 [@media(pointer:fine)]:before:hidden"
          >
            <ArrowLeft className="size-3.5 shrink-0" />
            <span>Back to project</span>
          </Link>
        </div>

        <div className="px-3.5 pt-2 pb-1 shrink-0 max-lg:hidden">
          <span className="font-semibold text-13 tracking-tight text-foreground">
            Project Settings
          </span>
        </div>

        <div className="flex-1 min-h-0 flex flex-col p-2.5 max-lg:p-1.5 overflow-hidden">
          <nav
            aria-label="Project Settings Navigation"
            className="flex-1 overflow-x-hidden overflow-y-auto flex flex-col gap-0.5 pr-1 max-lg:flex-row max-lg:overflow-x-auto max-lg:no-scrollbar max-lg:py-0.5 max-lg:px-1"
          >
            {PROJECT_SETTINGS_NAV.map((item) => {
              const isActive = getIsActive(item.href);
              const targetHref = `${basePath}${item.href}`;
              const Icon = item.icon;

              return (
                <Link
                  key={item.key}
                  href={targetHref}
                  title={item.label}
                  onMouseEnter={() =>
                    prefetchProjectSettingsTab(queryClient, projectId, item.key)
                  }
                  onFocus={() =>
                    prefetchProjectSettingsTab(queryClient, projectId, item.key)
                  }
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'group/item relative flex h-8 items-center gap-2.5 rounded-md px-2.5 text-13 leading-5 select-none max-lg:shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1 [@media(pointer:fine)]:before:hidden',
                    isActive
                      ? 'bg-muted text-foreground font-medium'
                      : 'text-foreground hover:bg-muted font-normal'
                  )}
                >
                  <Icon
                    className="relative z-10 size-4 shrink-0 text-foreground"
                    strokeWidth={1.5}
                  />
                  <span className="relative z-10 min-w-0 truncate flex-1 tracking-tight">
                    {item.label}
                  </span>
                </Link>
              );
            })}
          </nav>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden relative">
        {children}
      </main>
    </div>
  );
}
