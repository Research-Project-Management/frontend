'use client';

import React, { useState } from 'react';
import { Globe, X } from 'lucide-react';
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

const PRESET_ACADEMIC_SITES: ReadonlyArray<{ label: string; domain: string }> = [
  { label: 'arXiv', domain: 'arxiv.org' },
  { label: 'PubMed', domain: 'pubmed.ncbi.nlm.nih.gov' },
  { label: 'OpenReview', domain: 'openreview.net' },
  { label: 'ACM', domain: 'dl.acm.org' },
  { label: 'Springer', domain: 'springer.com' },
  { label: 'IEEE', domain: 'ieee.org' },
];

export interface WebSearchPopoverProps {
  enabled: boolean;
  sites: readonly string[];
  disabled?: boolean;
  buttonClass: string;
  onEnabledChange: (enabled: boolean) => void;
  onSitesChange?: (sites: string[]) => void;
}

export function WebSearchPopover({
  enabled,
  sites,
  disabled = false,
  buttonClass,
  onEnabledChange,
  onSitesChange,
}: WebSearchPopoverProps) {
  const [newSiteInput, setNewSiteInput] = useState('');

  const handleAddSite = () => {
    const clean = newSiteInput
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/\/.*$/, '');
    if (!clean) return;
    if (!sites.includes(clean)) {
      onSitesChange?.([...sites, clean]);
    }
    setNewSiteInput('');
  };

  const triggerButton = (
    <button
      type="button"
      disabled={disabled}
      aria-label="Web search"
      aria-pressed={!onSitesChange ? enabled : undefined}
      onClick={!onSitesChange ? () => onEnabledChange(!enabled) : undefined}
      className={cn(
        buttonClass,
        enabled
          ? 'border border-border/80 bg-ai/10 text-ai hover:bg-ai/15'
          : 'text-foreground hover:bg-muted',
      )}
    >
      <Globe className="size-4 shrink-0" aria-hidden="true" />
    </button>
  );

  if (!onSitesChange) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>{triggerButton}</TooltipTrigger>
        <TooltipContent side="top" sideOffset={4}>
          {enabled ? 'Web search (on)' : 'Web search'}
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
          {enabled ? 'Web search (on)' : 'Web search'}
        </TooltipContent>
      </Tooltip>
      <PopoverContent
        align="start"
        side="top"
        sideOffset={8}
        className="w-64 p-2.5 space-y-2.5"
      >
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          onClick={() => onEnabledChange(!enabled)}
          className="w-full flex items-center justify-between px-1.5 py-1 rounded-md hover:bg-muted focus:bg-muted transition-colors cursor-pointer select-none text-foreground text-13 font-normal outline-none focus-visible:ring-1 focus-visible:ring-ai"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Globe className="size-4 text-foreground shrink-0" aria-hidden="true" />
            <span>Web search</span>
          </div>
          <div
            className={cn(
              'relative inline-flex h-4 w-7 shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 motion-reduce:transition-none',
              enabled ? 'bg-ai' : 'bg-muted-foreground/30',
            )}
          >
            <span
              className={cn(
                'pointer-events-none inline-block size-3 rounded-full transform transition duration-200 motion-reduce:transition-none',
                enabled
                  ? 'translate-x-3 bg-ai-foreground'
                  : 'translate-x-0 bg-card',
              )}
            />
          </div>
        </button>

        <div
          className={cn(
            'pt-2 border-t border-border/60 space-y-2 transition-opacity',
            !enabled && 'opacity-60',
          )}
        >
          <div className="space-y-0.5">
            <p className="text-11 font-medium text-foreground">
              Filter by domain (optional)
            </p>
            <p className="text-10 text-muted-foreground">
              {sites.length === 0
                ? 'Searching all web and academic sources'
                : `Restricted to ${sites.length} ${sites.length === 1 ? 'domain' : 'domains'}`}
            </p>
          </div>
          <div className="flex flex-wrap gap-1">
            {PRESET_ACADEMIC_SITES.map((preset) => {
              const active = sites.includes(preset.domain);
              return (
                <button
                  key={preset.domain}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    const next = active
                      ? sites.filter((s) => s !== preset.domain)
                      : [...sites, preset.domain];
                    onSitesChange(next);
                  }}
                  className={cn(
                    'px-1.5 py-0.5 rounded border text-10 font-medium cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-ai',
                    active
                      ? 'border-ai/40 bg-ai/10 text-ai'
                      : 'border-border bg-background text-muted-foreground hover:text-foreground hover:bg-muted',
                  )}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
          <div className="flex gap-1">
            <input
              aria-label="Domain filter"
              value={newSiteInput}
              onChange={(e) => setNewSiteInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddSite();
                }
              }}
              placeholder="Add custom domain…"
              className="flex-1 h-7 px-2 text-11 rounded border border-border bg-background outline-none focus-visible:border-ai focus-visible:ring-1 focus-visible:ring-ai/30"
            />
            <button
              type="button"
              onClick={handleAddSite}
              className="relative before:absolute before:-inset-2 md:before:hidden h-7 px-2 rounded bg-ai text-ai-foreground hover:bg-ai-hover text-11 font-medium cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-ai"
            >
              Add
            </button>
          </div>
          {sites.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {sites.map((site) => (
                <span
                  key={site}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-muted text-11 text-foreground"
                >
                  {site}
                  <button
                    type="button"
                    onClick={() => onSitesChange(sites.filter((s) => s !== site))}
                    className="relative before:absolute before:-inset-2.5 md:before:hidden hover:text-destructive cursor-pointer rounded outline-none focus-visible:ring-1 focus-visible:ring-ai"
                    aria-label={`Remove ${site}`}
                  >
                    <X className="size-2.5" aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
