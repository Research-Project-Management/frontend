'use client';

import React from 'react';
import { ChevronDown, ChevronRight, Plus } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';

import { Button } from '@/shared/components/ui/button';
interface InspectorSectionProps {
  id: string;
  title: string;
  isExpanded: boolean;
  onToggle: () => void;
  onAdd?: () => void;
  addLabel?: string;
  actionSlot?: React.ReactNode;
  children: React.ReactNode;
}

export function InspectorSection({
  id,
  title,
  isExpanded,
  onToggle,
  onAdd,
  addLabel,
  actionSlot,
  children,
}: InspectorSectionProps) {
  return (
    <div
      id={`exp-inspector-section-${id}`}
      className="border-b border-border last:border-b-0 w-full"
    >
      <div
        onClick={onToggle}
        className="flex items-center justify-between px-3 h-9 box-border select-none w-full cursor-pointer"
      >
        <Button variant="ghost"
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggle();
          }}
          aria-expanded={isExpanded}
          aria-controls={isExpanded ? `exp-section-body-${id}` : undefined}
          className="flex-1 flex items-center gap-1.5 min-w-0 h-full text-left outline-none focus-visible:ring-1 focus-visible:ring-ring rounded-xs cursor-pointer px-0 py-0 has-[>svg]:px-0 font-normal text-[length:inherit] whitespace-normal justify-start text-inherit hover:bg-transparent"
        >
          <span className="text-12 font-medium text-foreground tracking-tight truncate">
            {title}
          </span>
        </Button>

        <div
          role="presentation"
          className="flex items-center gap-1.5 shrink-0 ml-2"
          onClick={(e) => e.stopPropagation()}
        >
          {actionSlot}
          {onAdd && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon-xs"
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onAdd();
                  }}
                  aria-label={addLabel ?? `Add ${title.toLowerCase()}`}
                  className="relative size-5 rounded flex items-center justify-center text-foreground hover:bg-muted cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-2 md:before:hidden p-0"
                >
                  <Plus className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" sideOffset={6}>
                {addLabel ?? `Add ${title.toLowerCase()}`}
              </TooltipContent>
            </Tooltip>
          )}

          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon-xs"
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggle();
                }}
                aria-label={isExpanded ? 'Collapse section' : 'Expand section'}
                aria-expanded={isExpanded}
                aria-controls={isExpanded ? `exp-section-body-${id}` : undefined}
                className="relative size-5 rounded flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-2 md:before:hidden p-0"
              >
                {isExpanded ? (
                  <ChevronDown className="size-3.5 shrink-0" strokeWidth={1.5} />
                ) : (
                  <ChevronRight className="size-3.5 shrink-0" strokeWidth={1.5} />
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={6}>
              {isExpanded ? 'Collapse section' : 'Expand section'}
            </TooltipContent>
          </Tooltip>
        </div>
      </div>

      {isExpanded && (
        <div id={`exp-section-body-${id}`} className="px-3 pt-1.5 pb-3 bg-background">
          {children}
        </div>
      )}
    </div>
  );
}
