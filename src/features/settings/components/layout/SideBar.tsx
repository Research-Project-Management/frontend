'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { ArrowLeft, User, SlidersHorizontal, Sparkles, Lock, Tag, Blocks, CircleDot } from 'lucide-react';
import React from 'react';
import Link from 'next/link';
import { cn } from '@/shared/lib/utils';
import { getSafeRedirectUrl } from '@/shared/utils/auth-token.util';
import { useSpaceStore } from '@/features/shell/store/space.store';

interface NavItem {
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number | string }>;
  to: string;
}

export function SideBar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const activeSpace = useSpaceStore((s) => s.activeSpace);

  const rawReturnUrl = searchParams?.get('returnUrl');
  const candidateReturnUrl = getSafeRedirectUrl(rawReturnUrl, '');
  const safeReturnUrl =
    candidateReturnUrl &&
    candidateReturnUrl !== '/settings' &&
    !candidateReturnUrl.startsWith('/settings/') &&
    !candidateReturnUrl.startsWith('/settings?')
      ? candidateReturnUrl
      : '';

  const backLabel = safeReturnUrl.startsWith('/spaces/')
    ? `Back to ${activeSpace.type === 'project' && activeSpace.spaceName ? activeSpace.spaceName : 'project'}`
    : 'Back to Personal';

  const navSections: Array<{ title: string; items: NavItem[] }> = [
    {
      title: 'Account',
      items: [
        { label: 'Profile', icon: User, to: '/settings' },
        { label: 'Preferences', icon: SlidersHorizontal, to: '/settings/preferences' },
        { label: 'Security', icon: Lock, to: '/settings/security' },
      ],
    },
    {
      title: 'Workspace',
      items: [
        { label: 'States', icon: CircleDot, to: '/settings/states' },
        { label: 'Labels', icon: Tag, to: '/settings/labels' },
      ],
    },
    {
      title: 'Connections',
      items: [
        { label: 'AI Assistant', icon: Sparkles, to: '/settings/ai' },
        { label: 'Integrations', icon: Blocks, to: '/settings/integrations' },
      ],
    },
  ];

  const renderItem = (item: NavItem) => {
    const isActive =
      item.to === '/settings'
        ? pathname === '/settings' || pathname === '/settings/profile'
        : pathname === item.to || pathname.startsWith(item.to + '/');

    const href = safeReturnUrl
      ? `${item.to}?returnUrl=${encodeURIComponent(safeReturnUrl)}`
      : item.to;

    return (
      <Link
        href={href}
        key={item.label}
        title={item.label}
        aria-current={isActive ? 'page' : undefined}
        className={cn(
          'group/item relative flex h-8 items-center gap-2.5 rounded-md px-2.5 text-13 leading-5 select-none max-lg:shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-y-1.5 before:inset-x-0 lg:before:hidden',
          isActive
            ? 'bg-muted text-foreground font-medium'
            : 'text-foreground hover:bg-muted font-normal',
        )}
      >
        <item.icon
          className="relative z-10 size-4 shrink-0 text-foreground"
          strokeWidth={1.5}
        />
        <span className="relative z-10 min-w-0 truncate flex-1 tracking-tight">
          {item.label}
        </span>
      </Link>
    );
  };

  return (
    <aside
      aria-label="Settings navigation"
      className="h-full w-60 shrink-0 border-r border-border bg-background lg:bg-transparent flex flex-col select-none max-lg:w-full max-lg:h-auto max-lg:border-r-0 max-lg:border-b"
    >
      {/* Topbar Header */}
      <div className="h-11 px-3.5 flex items-center shrink-0">
        <span className="font-semibold text-13 tracking-tight text-foreground">
          Settings
        </span>
      </div>

      <div className="flex-1 min-h-0 flex flex-col p-2.5 overflow-hidden">
        <nav
          aria-label="Settings Navigation"
          className="flex-1 overflow-x-hidden overflow-y-auto flex flex-col gap-0.5 pr-1 max-lg:flex-row max-lg:gap-2 max-lg:overflow-x-auto max-lg:py-1.5 max-lg:px-1 scrollbar-none"
        >
          {safeReturnUrl && (
            <Link
              href={safeReturnUrl}
              className="group/back relative flex h-8 items-center gap-2 rounded-md px-2.5 text-12 font-medium text-muted-foreground hover:text-foreground hover:bg-muted select-none max-lg:shrink-0 lg:mb-1.5 lg:pb-1 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <ArrowLeft className="size-3.5 shrink-0" strokeWidth={1.75} />
              <span className="min-w-0 truncate tracking-tight">{backLabel}</span>
            </Link>
          )}
          {navSections.map((section, idx) => (
            <div
              key={section.title}
              className={cn(
                'flex flex-col gap-0.5 max-lg:flex-row max-lg:gap-2',
                idx > 0 && 'lg:mt-4',
              )}
            >
              <span className="px-2.5 pb-1 text-12 font-medium text-foreground max-lg:hidden">
                {section.title}
              </span>
              {section.items.map(renderItem)}
            </div>
          ))}
        </nav>
      </div>
    </aside>
  );
}

export default SideBar;
