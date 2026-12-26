'use client';

import { Button } from '@/shared/components/ui/button';
import React from 'react';
import { Globe } from 'lucide-react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/shared/components/ui/popover';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';

const WEB_MODE_MARKER = 'web';
const SCHOLAR_MODE_MARKER = 'scholar';

export interface WebSearchPopoverProps {
  enabled: boolean;
  sites: readonly string[];
  disabled?: boolean;
  buttonClass: string;
  onEnabledChange: (enabled: boolean) => void;
  onSitesChange?: (sites: string[]) => void;
}

function ToggleTrack({ checked }: { checked: boolean }) {
  return (
    <div
      className={cn(
        'relative inline-flex h-4 w-7 shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 motion-reduce:transition-none',
        checked ? 'bg-ai' : 'bg-muted-foreground/30',
      )}
    >
      <span
        className={cn(
          'pointer-events-none inline-block size-3 rounded-full transform transition duration-200 motion-reduce:transition-none',
          checked ? 'translate-x-3 bg-ai-foreground' : 'translate-x-0 bg-card',
        )}
      />
    </div>
  );
}

export function WebSearchPopover({
  enabled,
  sites,
  disabled = false,
  buttonClass,
  onEnabledChange,
  onSitesChange,
}: WebSearchPopoverProps) {
  const normalizedSites = sites.map((s) => s.trim().toLowerCase());
  const isAcademicOn = enabled && normalizedSites.includes(SCHOLAR_MODE_MARKER);
  const isWebOn =
    enabled &&
    (normalizedSites.length === 0 ||
      normalizedSites.includes(WEB_MODE_MARKER) ||
      !isAcademicOn);

  const tooltipLabel =
    isWebOn && isAcademicOn
      ? 'Web + Academic search'
      : isAcademicOn
        ? 'Academic search'
        : isWebOn
          ? 'Web search'
          : 'Search sources';

  const handleToggleWeb = () => {
    if (isWebOn) {
      if (isAcademicOn) {
        onEnabledChange(true);
        onSitesChange?.([SCHOLAR_MODE_MARKER]);
      } else {
        onEnabledChange(false);
        onSitesChange?.([]);
      }
      return;
    }
    onEnabledChange(true);
    onSitesChange?.(isAcademicOn ? [WEB_MODE_MARKER, SCHOLAR_MODE_MARKER] : []);
  };

  const handleToggleAcademic = () => {
    if (isAcademicOn) {
      if (isWebOn) {
        onEnabledChange(true);
        onSitesChange?.([]);
      } else {
        onEnabledChange(false);
        onSitesChange?.([]);
      }
      return;
    }
    onEnabledChange(true);
    onSitesChange?.(
      isWebOn
        ? [WEB_MODE_MARKER, SCHOLAR_MODE_MARKER]
        : [SCHOLAR_MODE_MARKER],
    );
  };

  const triggerButton = (
    <Button variant="ghost"
      type="button"
      disabled={disabled}
      aria-label={tooltipLabel}
      aria-pressed={!onSitesChange ? enabled : undefined}
      onClick={!onSitesChange ? () => onEnabledChange(!enabled) : undefined}
      className={cn(
        'p-0 has-[>svg]:p-0 disabled:opacity-40',
        buttonClass,
        enabled
          ? 'bg-ai/10 text-ai hover:bg-ai/15'
          : 'text-foreground hover:bg-muted',
      )}
    >
      <Globe className="size-4 shrink-0" aria-hidden="true" />
    </Button>
  );

  if (!onSitesChange) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>{triggerButton}</TooltipTrigger>
        <TooltipContent side="top" sideOffset={4}>
          {tooltipLabel}
        </TooltipContent>
      </Tooltip>
    );
  }

  return (
    <Popover>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>{triggerButton}</PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent side="top" sideOffset={4}>
          {tooltipLabel}
        </TooltipContent>
      </Tooltip>
      <PopoverContent
        align="start"
        side="top"
        sideOffset={8}
        className="z-[120] w-48 p-1.5 space-y-0.5"
      >
        <Button variant="ghost"
          type="button"
          role="switch"
          aria-checked={isWebOn}
          onClick={handleToggleWeb}
          className="py-0 gap-0 w-full h-8 flex items-center justify-between px-2 rounded-md hover:bg-muted focus:bg-muted transition-colors cursor-pointer select-none text-foreground text-13 font-normal outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          <span>Web</span>
          <ToggleTrack checked={isWebOn} />
        </Button>

        <Button variant="ghost"
          type="button"
          role="switch"
          aria-checked={isAcademicOn}
          onClick={handleToggleAcademic}
          className="py-0 gap-0 w-full h-8 flex items-center justify-between px-2 rounded-md hover:bg-muted focus:bg-muted transition-colors cursor-pointer select-none text-foreground text-13 font-normal outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          <span>Academic</span>
          <ToggleTrack checked={isAcademicOn} />
        </Button>
      </PopoverContent>
    </Popover>
  );
}
