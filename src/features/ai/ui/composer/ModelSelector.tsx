'use client';

import { Button } from '@/shared/components/ui/button';
import React from 'react';
import { ChevronDown } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { cn } from '@/shared/lib/utils';
import { useAiByokStatus } from '../../engine/queries';

export interface ModelSelectorProps {
  compact?: boolean;
  disabled?: boolean;
}

export function ModelSelector({
  compact = false,
  disabled = false,
}: ModelSelectorProps) {
  const byok = useAiByokStatus();

  if (byok.isActive) {
    return null;
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          type="button"
          disabled={disabled}
          aria-label="Select AI model"
          className={cn(
            'py-0 inline-flex items-center gap-1 rounded-md transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring select-none max-w-[160px]',
            'text-muted-foreground hover:text-foreground hover:bg-muted data-[state=open]:bg-muted data-[state=open]:text-foreground',
            compact ? 'h-7 px-2 text-11 has-[>svg]:px-2' : 'h-8 px-2.5 text-12 has-[>svg]:px-2.5',
            disabled && 'opacity-40 cursor-not-allowed disabled:opacity-40',
          )}
        >
          <span className="truncate font-medium">Auto</span>
          <ChevronDown className="size-3 shrink-0 opacity-70" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="start"
        side="top"
        sideOffset={8}
        className="w-52 p-1 rounded-lg shadow-overlay border border-border bg-popover text-foreground select-none space-y-0.5"
      >
        <div className="flex h-8 items-center justify-center px-2.5 text-center text-13 font-normal text-muted-foreground">
          Coming soon
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
