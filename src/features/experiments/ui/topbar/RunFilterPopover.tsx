'use client';

import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Search, X } from 'lucide-react';
import { FilterFunnelIcon } from '@/shared/components/icons';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';
import { cn } from '@/shared/lib/utils';
import { useExperimentsUIStore, type MarkerFilter } from '../../core/store/ui.store';
import type { RunStatus } from '../../types/run.types';

const STATUS_FACETS: ReadonlyArray<{ id: RunStatus; label: string; dotClass: string }> = [
  { id: 'running', label: 'Running', dotClass: 'bg-warning' },
  { id: 'completed', label: 'Completed', dotClass: 'bg-success' },
  { id: 'failed', label: 'Failed', dotClass: 'bg-destructive' },
  { id: 'cancelled', label: 'Cancelled', dotClass: 'bg-muted-foreground' },
];

const MARKER_FACETS: ReadonlyArray<{ id: MarkerFilter; label: string }> = [
  { id: 'starred', label: 'Starred' },
  { id: 'baseline', label: 'Baseline' },
  { id: 'sota', label: 'SOTA' },
];

interface RunFilterPopoverProps {
  availableDevices: string[];
  availableTags?: string[];
  hasActiveFilters: boolean;
}

export function RunFilterPopover({
  availableDevices,
  availableTags = [],
  hasActiveFilters,
}: RunFilterPopoverProps) {
  const [open, setOpen] = useState(false);
  const [facetSearch, setFacetSearch] = useState('');
  const [statusOpen, setStatusOpen] = useState(true);
  const [markersOpen, setMarkersOpen] = useState(true);
  const [tagsOpen, setTagsOpen] = useState(true);
  const [deviceOpen, setDeviceOpen] = useState(true);

  const statusFilter = useExperimentsUIStore((s) => s.statusFilter);
  const setStatusFilter = useExperimentsUIStore((s) => s.setStatusFilter);
  const deviceFilter = useExperimentsUIStore((s) => s.deviceFilter);
  const setDeviceFilter = useExperimentsUIStore((s) => s.setDeviceFilter);
  const tagFilter = useExperimentsUIStore((s) => s.tagFilter);
  const setTagFilter = useExperimentsUIStore((s) => s.setTagFilter);
  const stalledFilter = useExperimentsUIStore((s) => s.stalledFilter);
  const setStalledFilter = useExperimentsUIStore((s) => s.setStalledFilter);
  const markerFilters = useExperimentsUIStore((s) => s.markerFilters);
  const toggleMarkerFilter = useExperimentsUIStore((s) => s.toggleMarkerFilter);
  const clearAllFilters = useExperimentsUIStore((s) => s.clearAllFilters);

  const q = facetSearch.trim().toLowerCase();
  const visibleStatuses = q
    ? STATUS_FACETS.filter((s) => s.label.toLowerCase().includes(q))
    : STATUS_FACETS;
  const visibleMarkers = q
    ? MARKER_FACETS.filter((m) => m.label.toLowerCase().includes(q))
    : MARKER_FACETS;
  const visibleTags = q
    ? availableTags.filter((t) => t.toLowerCase().includes(q))
    : availableTags;
  const visibleDevices = q
    ? availableDevices.filter((d) => d.toLowerCase().includes(q))
    : availableDevices;

  const activeCount =
    (statusFilter ? 1 : 0) +
    (stalledFilter ? 1 : 0) +
    markerFilters.length +
    (tagFilter ? 1 : 0) +
    (deviceFilter ? 1 : 0);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Filter experiment runs"
          className={cn(
            'relative size-8 rounded-md border border-border bg-background text-foreground hover:bg-muted cursor-pointer transition-colors shrink-0 select-none shadow-none',
            (open || hasActiveFilters) && 'bg-muted',
          )}
        >
          <FilterFunnelIcon className="size-4 shrink-0 text-foreground" />
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        sideOffset={6}
        className="w-72 max-h-[85vh] p-2 rounded-md border border-border bg-popover text-popover-foreground shadow-raised-200 z-50 flex flex-col select-none"
      >
        <div
          role="presentation"
          className="-mx-2 -mt-2 mb-1 px-2.5 h-8 border-b border-border flex items-center gap-2 shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          <Search className="size-3.5 text-muted-foreground pointer-events-none shrink-0" strokeWidth={1.5} />
          <input
            type="text"
            placeholder="Search..."
            aria-label="Search filter options"
            value={facetSearch}
            onChange={(e) => setFacetSearch(e.target.value)}
            className="flex-1 min-w-0 h-full bg-transparent border-none outline-none text-12 text-foreground placeholder:text-muted-foreground"
          />
          {facetSearch && (
            <button
              type="button"
              onClick={() => setFacetSearch('')}
              aria-label="Clear filter search"
              className="size-4 flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer rounded"
            >
              <X className="size-3 shrink-0" />
            </button>
          )}
        </div>

        {hasActiveFilters && (
          <div className="flex items-center justify-between px-1 pb-1.5 mb-1 border-b border-border text-11 shrink-0">
            <span className="text-muted-foreground font-normal">
              {activeCount} {activeCount === 1 ? 'filter' : 'filters'} active
            </span>
            <button
              type="button"
              onClick={clearAllFilters}
              className="text-11 font-medium text-primary hover:underline cursor-pointer"
            >
              Clear all
            </button>
          </div>
        )}

        <div className="space-y-2.5 overflow-y-auto pr-0.5">
          {visibleStatuses.length > 0 && (
            <div>
              <button
                type="button"
                onClick={() => setStatusOpen((v) => !v)}
                className="flex w-full items-center justify-between px-1 py-0.5 text-12 font-medium text-foreground cursor-pointer"
              >
                <span>Status & Health</span>
                {statusOpen ? (
                  <ChevronUp className="size-3.5 shrink-0" />
                ) : (
                  <ChevronDown className="size-3.5 shrink-0" />
                )}
              </button>
              {statusOpen && (
                <div className="space-y-0.5 pt-1">
                  {visibleStatuses.map((st) => {
                    const checked = statusFilter === st.id;
                    return (
                      <label
                        key={st.id}
                        className={cn(
                          'flex items-center gap-2 py-1 px-1.5 rounded-md text-12 text-foreground cursor-pointer hover:bg-muted',
                          checked && 'bg-muted font-medium',
                        )}
                      >
                        <Checkbox
                          checked={checked}
                          onCheckedChange={() => setStatusFilter(checked ? null : st.id)}
                          className="size-3.5 border-border data-[state=checked]:border-primary shrink-0"
                        />
                        <span className={cn('size-2 rounded-full shrink-0', st.dotClass)} />
                        <span>{st.label}</span>
                      </label>
                    );
                  })}
                  <label
                    className={cn(
                      'flex items-center gap-2 py-1 px-1.5 rounded-md text-12 text-foreground cursor-pointer hover:bg-muted',
                      stalledFilter && 'bg-muted font-medium',
                    )}
                  >
                    <Checkbox
                      checked={stalledFilter}
                      onCheckedChange={() => setStalledFilter(!stalledFilter)}
                      className="size-3.5 border-border data-[state=checked]:border-primary shrink-0"
                    />
                    <span className="size-2 rounded-full bg-warning shrink-0" />
                    <span>Stalled</span>
                  </label>
                </div>
              )}
            </div>
          )}

          {visibleMarkers.length > 0 && (
            <div>
              <button
                type="button"
                onClick={() => setMarkersOpen((v) => !v)}
                className="flex w-full items-center justify-between px-1 py-0.5 text-12 font-medium text-foreground cursor-pointer"
              >
                <span>Markers</span>
                {markersOpen ? (
                  <ChevronUp className="size-3.5 shrink-0" />
                ) : (
                  <ChevronDown className="size-3.5 shrink-0" />
                )}
              </button>
              {markersOpen && (
                <div className="space-y-0.5 pt-1">
                  {visibleMarkers.map((mk) => {
                    const checked = markerFilters.includes(mk.id);
                    return (
                      <label
                        key={mk.id}
                        className={cn(
                          'flex items-center gap-2 py-1 px-1.5 rounded-md text-12 text-foreground cursor-pointer hover:bg-muted',
                          checked && 'bg-muted font-medium',
                        )}
                      >
                        <Checkbox
                          checked={checked}
                          onCheckedChange={() => toggleMarkerFilter(mk.id)}
                          className="size-3.5 border-border data-[state=checked]:border-primary shrink-0"
                        />
                        <span>{mk.label}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {visibleTags.length > 0 && (
            <div>
              <button
                type="button"
                onClick={() => setTagsOpen((v) => !v)}
                className="flex w-full items-center justify-between px-1 py-0.5 text-12 font-medium text-foreground cursor-pointer"
              >
                <span>Tags</span>
                {tagsOpen ? (
                  <ChevronUp className="size-3.5 shrink-0" />
                ) : (
                  <ChevronDown className="size-3.5 shrink-0" />
                )}
              </button>
              {tagsOpen && (
                <div className="space-y-0.5 pt-1 max-h-28 overflow-y-auto">
                  {visibleTags.map((tag) => {
                    const checked = tagFilter === tag;
                    return (
                      <label
                        key={tag}
                        className={cn(
                          'flex items-center gap-2 py-1 px-1.5 rounded-md text-12 text-foreground cursor-pointer hover:bg-muted',
                          checked && 'bg-muted font-medium',
                        )}
                      >
                        <Checkbox
                          checked={checked}
                          onCheckedChange={() => setTagFilter(checked ? null : tag)}
                          className="size-3.5 border-border data-[state=checked]:border-primary shrink-0"
                        />
                        <span className="truncate">{tag}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {visibleDevices.length > 0 && (
            <div>
              <button
                type="button"
                onClick={() => setDeviceOpen((v) => !v)}
                className="flex w-full items-center justify-between px-1 py-0.5 text-12 font-medium text-foreground cursor-pointer"
              >
                <span>Device</span>
                {deviceOpen ? (
                  <ChevronUp className="size-3.5 shrink-0" />
                ) : (
                  <ChevronDown className="size-3.5 shrink-0" />
                )}
              </button>
              {deviceOpen && (
                <div className="space-y-0.5 pt-1 max-h-28 overflow-y-auto">
                  {visibleDevices.map((dev) => {
                    const checked = deviceFilter === dev;
                    return (
                      <label
                        key={dev}
                        className={cn(
                          'flex items-center gap-2 py-1 px-1.5 rounded-md text-12 font-mono text-foreground cursor-pointer hover:bg-muted',
                          checked && 'bg-muted font-medium',
                        )}
                      >
                        <Checkbox
                          checked={checked}
                          onCheckedChange={() => setDeviceFilter(checked ? null : dev)}
                          className="size-3.5 border-border data-[state=checked]:border-primary shrink-0"
                        />
                        <span className="truncate">{dev}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
