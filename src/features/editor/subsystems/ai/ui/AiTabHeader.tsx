'use client';

import React from 'react';
import { ArrowLeft, History, SquarePen } from 'lucide-react';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/shared/components/ui/tooltip';
import { Button } from '@/shared/components/ui/button';

export interface AiTabHeaderProps {
  isHistoryView: boolean;
  onBackToChat: () => void;
  onStartNewChat: () => void;
  onToggleHistoryView: () => void;
}

export function AiTabHeader({
  isHistoryView,
  onBackToChat,
  onStartNewChat,
  onToggleHistoryView,
}: AiTabHeaderProps) {
  if (isHistoryView) {
    return (
      <header className="flex h-10 items-center justify-between px-3 border-b border-border bg-transparent shrink-0 select-none">
        <div className="flex items-center gap-1.5 min-w-0">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost"
                type="button"
                onClick={onBackToChat}
                className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0 text-inherit whitespace-normal relative flex size-7 items-center justify-center rounded-md text-foreground hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ai"
                aria-label="Back to chat"
              >
                <ArrowLeft className="size-4 shrink-0 text-foreground" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={4}>
              Back to chat
            </TooltipContent>
          </Tooltip>
          <span className="text-13 font-semibold text-foreground tracking-tight truncate">
            Chat history
          </span>
        </div>
      </header>
    );
  }

  return (
    <header className="flex h-10 items-center justify-between px-3 border-b border-border bg-transparent shrink-0 select-none">
      <span className="text-13 font-semibold text-foreground tracking-tight truncate">
        AI Assistant
      </span>

      <div className="flex items-center gap-0.5 shrink-0">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost"
              type="button"
              onClick={onStartNewChat}
              className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0 text-inherit whitespace-normal relative flex size-7 items-center justify-center rounded-md text-foreground hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ai"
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
            <Button variant="ghost"
              type="button"
              onClick={onToggleHistoryView}
              className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0 text-inherit whitespace-normal relative flex size-7 items-center justify-center rounded-md text-foreground hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ai"
              aria-label="Chat history"
            >
              <History className="size-3.5 shrink-0 text-foreground" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={4}>
            Chat history
          </TooltipContent>
        </Tooltip>
      </div>
    </header>
  );
}
