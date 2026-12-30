'use client';

import React, { useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { useAiCompanionStore } from '@/features/ai/engine/shell';
import { usePathname } from 'next/navigation';
import SpaceSwitcher from './SpaceSwitcher';
import { StickyRailIcon, emitOpenStickiesModal } from './StickyDockParts';
import { APP_EVENTS, emitAppEvent } from '@/config/events';
import { Button } from '@/shared/components/ui/button';

export default function Topbar() {
  const pathname = usePathname();
  const isAiRoute = pathname?.startsWith('/ai');
  const toggleOpen = useAiCompanionStore((s) => s.toggleOpen);

  // Global keyboard shortcut: Cmd+J or Ctrl+J to toggle AI Companion
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        if (!isAiRoute) {
          toggleOpen();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggleOpen, isAiRoute]);

  return (
    <nav
      aria-label='App Header Navigation'
      className='md:hidden relative flex h-12 max-h-12 w-full shrink-0 items-center justify-between bg-muted px-3 select-none gap-2.5 border-b border-border/60'
    >
      {/* Left: Flux Home Logo */}
      <Link
        href='/home'
        aria-label='Flux Home'
        className='flex size-8 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-background/80 outline-none focus-visible:ring-1 focus-visible:ring-primary'
      >
        <Image
          src='/Flux.svg'
          width={20}
          height={20}
          className='size-5 shrink-0 object-contain'
          alt='Flux'
        />
      </Link>

      {/* Center: Mobile Search trigger */}
      <div className='flex-1 min-w-0'>
        <Button
          variant='ghost'
          type='button'
          onClick={() => emitAppEvent(APP_EVENTS.OPEN_QUICK_SEARCH)}
          className='py-0 font-normal whitespace-normal hover:bg-background has-[>svg]:px-2.5 justify-start flex h-8 w-full items-center gap-2 rounded-md border border-border bg-background px-2.5 text-13 text-muted-foreground transition-colors hover:border-foreground/30 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-primary'
          aria-label='Search'
        >
          <Search className='size-3.5 text-muted-foreground shrink-0' />
          <span className='text-13 font-normal leading-none truncate'>
            Search...
          </span>
        </Button>
      </div>

      {/* Right: Stickies Trigger + Unified SpaceSwitcher/Account Avatar */}
      <div
        data-tour='space-switcher'
        className='flex items-center justify-end gap-1 shrink-0 relative z-10'
      >
        <Button
          variant='ghost'
          size='icon'
          type='button'
          onClick={emitOpenStickiesModal}
          aria-label='Your stickies'
          title='Your stickies'
          className='p-0 relative flex items-center justify-center size-8 rounded-md text-foreground transition-colors hover:bg-background/80 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-primary'
        >
          <StickyRailIcon className='size-4 shrink-0 text-foreground' />
        </Button>
        <SpaceSwitcher compact popoverSide='bottom' popoverAlign='end' />
      </div>
    </nav>
  );
}
