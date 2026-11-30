'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from "@/shared/lib/utils";

export const TABS = [
  { key: 'summary', label: 'Summary', href: '' },
  { key: 'assigned', label: 'Assigned', href: '/assigned' },
  { key: 'created', label: 'Created', href: '/created' },
  { key: 'subscribed', label: 'Subscribed', href: '/subscribed' },
  { key: 'activity', label: 'Activity', href: '/activity' },
] as const;

export type TabKey = (typeof TABS)[number]['key'];

export interface NavigationBarProps {
  counts?: Partial<Record<TabKey, number>>;
  className?: string;
}

export default function NavigationBar({
  counts = {},
  className,
}: NavigationBarProps) {
  const pathname = usePathname();

  const basePath = '/your-work';

  const getIsActive = (tabHref: string) => {
    const fullPath = `${basePath}${tabHref}`;
    if (tabHref === '') {
      return pathname === basePath || pathname === `${basePath}/`;
    }
    return pathname.startsWith(fullPath);
  };

  return (
    <nav
      aria-label="Your Work Sub Navigation"
      className={cn(
        'flex items-center gap-1 border-b border-border overflow-x-auto no-scrollbar px-4 sm:px-6 bg-background select-none shrink-0 h-10 min-h-10',
        className,
      )}
    >
      {TABS.map((tab) => {
        const isActive = getIsActive(tab.href);
        const count = counts[tab.key];
        const targetHref = `${basePath}${tab.href}`;

        return (
          <Link
            key={tab.key}
            href={targetHref}
            aria-current={isActive ? 'page' : undefined}
            className={cn(
              'relative flex h-full items-center gap-2 px-3.5 text-13 font-medium transition-colors outline-none focus-visible:ring-1 focus-visible:ring-ring shrink-0 before:absolute before:-inset-y-0.5 before:inset-x-0 md:before:hidden',
              isActive
                ? 'text-primary'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <span>{tab.label}</span>
            {typeof count === 'number' && count > 0 && (
              <span
                className={cn(
                  'text-11 px-1.5 py-0.5 rounded-full font-medium leading-none tabular-nums',
                  isActive
                    ? 'bg-primary/10 text-primary'
                    : 'bg-muted text-muted-foreground',
                )}
              >
                {count}
              </span>
            )}

            {isActive && (
              <div className="absolute -bottom-[1px] left-0 right-0 h-[2px] bg-primary" />
            )}
          </Link>
        );
      })}
    </nav>
  );
}
