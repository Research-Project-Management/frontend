'use client';

import { usePathname } from 'next/navigation';
import { User, SlidersHorizontal, KeyRound, Lock, Tag, Blocks } from 'lucide-react';
import React from 'react';
import Link from 'next/link';
import { cn } from '@/shared/lib/utils';

interface NavItem {
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number | string }>;
  to: string;
}

export function SideBar() {
  const pathname = usePathname();

  const navItems: NavItem[] = [
    { label: 'Profile', icon: User, to: '/settings' },
    { label: 'Preferences', icon: SlidersHorizontal, to: '/settings/preferences' },
    { label: 'AI Assistant', icon: KeyRound, to: '/settings/ai' },
    { label: 'Security', icon: Lock, to: '/settings/security' },
    { label: 'Labels', icon: Tag, to: '/settings/labels' },
    { label: 'Integrations', icon: Blocks, to: '/settings/integrations' },
  ];

  const renderItem = (item: NavItem) => {
    const isActive =
      item.to === '/settings'
        ? pathname === '/settings' || pathname === '/settings/profile'
        : pathname === item.to || pathname.startsWith(item.to + '/');

    return (
      <Link
        href={item.to}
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
          Personal Settings
        </span>
      </div>

      <div className="flex-1 min-h-0 flex flex-col p-2.5 overflow-hidden">
        <nav
          aria-label="Settings Navigation"
          className="flex-1 overflow-x-hidden overflow-y-auto flex flex-col gap-0.5 pr-1 max-lg:flex-row max-lg:gap-2 max-lg:overflow-x-auto max-lg:py-1.5 max-lg:px-1 scrollbar-none"
        >
          {navItems.map(renderItem)}
        </nav>
      </div>
    </aside>
  );
}

export default SideBar;
