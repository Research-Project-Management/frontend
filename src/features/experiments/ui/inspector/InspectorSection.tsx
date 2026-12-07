'use client';

import React from 'react';
import { ChevronDown, ChevronRight, Plus } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import type { InspectorSectionId } from '../../types/common.types';

interface InspectorSectionProps {
  id: InspectorSectionId | string;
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
      <div className="flex items-center justify-between px-2.5 h-8 select-none w-full">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={isExpanded}
          aria-controls={isExpanded ? `exp-section-body-${id}` : undefined}
          className="flex-1 flex items-center gap-1.5 min-w-0 h-full text-left outline-none focus-visible:ring-1 focus-visible:ring-ring rounded-xs cursor-pointer"
        >
          {isExpanded ? (
            <ChevronDown className="size-3.5 text-muted-foreground shrink-0" strokeWidth={1.5} />
          ) : (
            <ChevronRight className="size-3.5 text-muted-foreground shrink-0" strokeWidth={1.5} />
          )}
          <span className="text-12 font-medium text-foreground tracking-tight truncate">
            {title}
          </span>
        </button>

        {(actionSlot || onAdd) && (
          <div
            role="presentation"
            className="flex items-center gap-1 shrink-0 ml-1"
            onClick={(e) => e.stopPropagation()}
          >
            {actionSlot}
            {onAdd && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onAdd();
                    }}
                    aria-label={addLabel ?? `Add ${title.toLowerCase()}`}
                    className="relative size-6 rounded flex items-center justify-center text-foreground hover:bg-muted cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-2 md:before:hidden"
                  >
                    <Plus className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom" sideOffset={6}>
                  {addLabel ?? `Add ${title.toLowerCase()}`}
                </TooltipContent>
              </Tooltip>
            )}
          </div>
        )}
      </div>

      {isExpanded && (
        <div id={`exp-section-body-${id}`} className="px-2.5 pt-1 pb-2.5 bg-background">
          {children}
        </div>
      )}
    </div>
  );
}
