'use client';

import { Button } from '@/shared/components/ui/button';
import React from 'react';
import {
  ArrowLeft,
  History,
  Maximize2,
  SquarePen,
  X,
} from 'lucide-react';
import Link from 'next/link';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';

export interface CompanionDrawerHeaderProps {
  isHistoryView: boolean;
  isPaperReader: boolean;
  activeChatId: string | null;
  onBackFromHistory: () => void;
  onStartNewChat: () => void;
  onToggleHistoryView: () => void;
  onClose: () => void;
}

export function CompanionDrawerHeader({
  isHistoryView,
  isPaperReader,
  activeChatId,
  onBackFromHistory,
  onStartNewChat,
  onToggleHistoryView,
  onClose,
}: CompanionDrawerHeaderProps) {
  if (isHistoryView) {
    return (
      <header
        className={cn(
          'flex items-center justify-between px-2.5 sm:px-3 border-b border-border bg-transparent shrink-0 select-none',
          isPaperReader ? 'h-10 text-12' : 'h-11 text-13',
        )}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon-sm"
                type="button"
                onClick={onBackFromHistory}
                className="relative before:absolute before:-inset-2 [@media(pointer:fine)]:before:hidden flex size-7 items-center justify-center rounded-md text-foreground hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
                aria-label="Back to chat"
              >
                <ArrowLeft className="size-4 shrink-0 text-foreground" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={4}>
              Back to chat
            </TooltipContent>
          </Tooltip>
          <span
            className={cn(
              'font-semibold text-foreground tracking-tight truncate',
              isPaperReader ? 'text-12' : 'text-13',
            )}
          >
            Chat history
          </span>
        </div>
      </header>
    );
  }

  return (
    <header
      className={cn(
        'flex items-center justify-between px-2.5 sm:px-3 border-b border-border bg-transparent shrink-0 select-none',
        isPaperReader ? 'h-10 text-12' : 'h-11 text-13',
      )}
    >
      <div className="flex items-center min-w-0 flex-1 mr-2">
        <span
          className={cn(
            'font-semibold text-foreground tracking-tight truncate',
            isPaperReader ? 'text-12' : 'text-13',
          )}
          title="AI Assistant"
        >
          AI Assistant
        </span>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon-sm"
              type="button"
              onClick={onStartNewChat}
              className="relative before:absolute before:-inset-2 [@media(pointer:fine)]:before:hidden flex size-7 items-center justify-center rounded-md text-foreground hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
              aria-label="New chat"
            >
              <SquarePen className="size-3.5 shrink-0 text-foreground" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={4}>
            New chat
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon-sm"
              type="button"
              onClick={onToggleHistoryView}
              className="relative before:absolute before:-inset-2 [@media(pointer:fine)]:before:hidden flex size-7 items-center justify-center rounded-md text-foreground hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
              aria-label="Chat history"
            >
              <History className="size-3.5 shrink-0 text-foreground" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={4}>
            Chat history
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Link
              href={activeChatId ? `/ai/${activeChatId}` : '/ai'}
              onClick={onClose}
              className="relative before:absolute before:-inset-2 [@media(pointer:fine)]:before:hidden flex size-7 items-center justify-center rounded-md text-foreground hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
              aria-label="Full screen"
            >
              <Maximize2 className="size-3.5 shrink-0 text-foreground" />
            </Link>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={4}>
            Full screen
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon-sm"
              type="button"
              onClick={onClose}
              className="relative before:absolute before:-inset-2 [@media(pointer:fine)]:before:hidden flex size-7 items-center justify-center rounded-md text-foreground hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
              aria-label="Close (Ctrl+J)"
            >
              <X className="size-3.5 shrink-0 text-foreground" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={4}>
            Close (Ctrl+J)
          </TooltipContent>
        </Tooltip>
      </div>
    </header>
  );
}
