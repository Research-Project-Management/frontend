'use client';

import React, { useState } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import { FilterFunnelIcon } from '@/shared/components/icons';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { Input } from '@/shared/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import { useExperimentsUIStore, type MarkerFilter } from '../../core/store/ui.store';
import { parseVisualConditionRules } from '../../core/view-models/run.vm';
import type { RunStatus } from '../../types/run.types';
import { RunConditionFilterSection } from './RunConditionFilterSection';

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
  availableMetricKeys?: string[];
  availableParamKeys?: string[];
  hasActiveFilters: boolean;
}

export function RunFilterPopover({
  availableDevices,
  availableTags = [],
  availableMetricKeys = [],
  availableParamKeys = [],
  hasActiveFilters,
}: RunFilterPopoverProps) {
  const statusFilter = useExperimentsUIStore((s) => s.statusFilter);
  const setStatusFilter = useExperimentsUIStore((s) => s.setStatusFilter);
  const deviceFilter = useExperimentsUIStore((s) => s.deviceFilter);
  const setDeviceFilter = useExperimentsUIStore((s) => s.setDeviceFilter);
  const tagFilter = useExperimentsUIStore((s) => s.tagFilter);
  const setTagFilter = useExperimentsUIStore((s) => s.setTagFilter);
  const stalledFilter = useExperimentsUIStore((s) => s.stalledFilter);
  const setStalledFilter = useExperimentsUIStore((s) => s.setStalledFilter);
  const filterExpr = useExperimentsUIStore((s) => s.filterExpr);
  const setFilterExpr = useExperimentsUIStore((s) => s.setFilterExpr);
  const markerFilters = useExperimentsUIStore((s) => s.markerFilters);
  const toggleMarkerFilter = useExperimentsUIStore((s) => s.toggleMarkerFilter);
  const clearAllFilters = useExperimentsUIStore((s) => s.clearAllFilters);

  const [open, setOpen] = useState(false);
  const [facetSearch, setFacetSearch] = useState('');
  const [statusOpen, setStatusOpen] = useState(true);
  const [markersOpen, setMarkersOpen] = useState(true);
  const [tagsOpen, setTagsOpen] = useState(false);
  const [deviceOpen, setDeviceOpen] = useState(false);

  const q = facetSearch.trim().toLowerCase();
  const visibleStatuses = q
    ? STATUS_FACETS.filter((s) => s.label.toLowerCase().includes(q))
    : STATUS_FACETS;
  const showStalled = !q || 'stalled'.includes(q);
  const visibleMarkers = q
    ? MARKER_FACETS.filter((m) => m.label.toLowerCase().includes(q))
    : MARKER_FACETS;
  const visibleTags = q
    ? availableTags.filter((t) => t.toLowerCase().includes(q))
    : availableTags;
  const visibleDevices = q
    ? availableDevices.filter((d) => d.toLowerCase().includes(q))
    : availableDevices;

  const conditionCount = parseVisualConditionRules(filterExpr).length;
  const activeCount =
    (statusFilter ? 1 : 0) +
    (stalledFilter ? 1 : 0) +
    (conditionCount > 0 ? conditionCount : filterExpr.trim() ? 1 : 0) +
    markerFilters.length +
    (tagFilter ? 1 : 0) +
    (deviceFilter ? 1 : 0);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger asChild>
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
        </TooltipTrigger>
        <TooltipContent side="bottom" sideOffset={6}>
          Filter runs
        </TooltipContent>
      </Tooltip>

      <PopoverContent
        align="end"
        sideOffset={6}
        className="w-72 max-h-[85vh] p-3 rounded-md border border-border bg-popover text-popover-foreground shadow-overlay z-50 flex flex-col select-none"
      >
        <div
          role="presentation"
          className="relative mb-2 shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          <Search
            className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none"
            strokeWidth={1.5}
          />
          <Input
            type="text"
            placeholder="Filter options..."
            aria-label="Search filter options"
            value={facetSearch}
            onChange={(e) => setFacetSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Escape') e.stopPropagation();
            }}
            className="h-8 pl-8 pr-7 text-12 bg-background border-border rounded-md placeholder:text-muted-foreground"
          />
          {facetSearch && (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => setFacetSearch('')}
              aria-label="Clear filter search"
              className="absolute right-1 top-1/2 -translate-y-1/2 size-5 text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X className="size-3 shrink-0" />
            </Button>
          )}
        </div>

        {hasActiveFilters && (
          <div className="flex items-center justify-between px-1 pb-1.5 mb-1 border-b border-border text-11 shrink-0">
            <span className="text-muted-foreground font-normal tabular-nums">
              {activeCount} {activeCount === 1 ? 'filter' : 'filters'} active
            </span>
            <Button variant="ghost"
              type="button"
              onClick={clearAllFilters}
              className="text-11 font-medium text-primary hover:underline cursor-pointer h-auto px-0 py-0 has-[>svg]:px-0 gap-0 rounded-none whitespace-normal hover:bg-transparent"
            >
              Clear all
            </Button>
          </div>
        )}

        <div className="space-y-2.5 overflow-y-auto pr-0.5">
          {(visibleStatuses.length > 0 || showStalled) && (
            <div>
              <Button variant="ghost"
                type="button"
                onClick={() => setStatusOpen((v) => !v)}
                className="flex w-full items-center justify-between px-1 py-0.5 text-12 font-medium text-foreground cursor-pointer h-auto has-[>svg]:px-1 gap-0 rounded-none whitespace-normal hover:bg-transparent"
              >
                <span>Status & Health</span>
                <ChevronDown
                  className={cn(
                    'size-3.5 shrink-0 text-muted-foreground transition-transform duration-150',
                    !statusOpen && '-rotate-90',
                  )}
                />
              </Button>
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
                  {showStalled && (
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
                  )}
                </div>
              )}
            </div>
          )}

          <RunConditionFilterSection
            filterExpr={filterExpr}
            onFilterExprChange={setFilterExpr}
            availableMetricKeys={availableMetricKeys}
            availableParamKeys={availableParamKeys}
          />

          {visibleMarkers.length > 0 && (
            <div>
              <Button variant="ghost"
                type="button"
                onClick={() => setMarkersOpen((v) => !v)}
                className="flex w-full items-center justify-between px-1 py-0.5 text-12 font-medium text-foreground cursor-pointer h-auto has-[>svg]:px-1 gap-0 rounded-none whitespace-normal hover:bg-transparent"
              >
                <span>Markers</span>
                <ChevronDown
                  className={cn(
                    'size-3.5 shrink-0 text-muted-foreground transition-transform duration-150',
                    !markersOpen && '-rotate-90',
                  )}
                />
              </Button>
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
              <Button variant="ghost"
                type="button"
                onClick={() => setTagsOpen((v) => !v)}
                className="flex w-full items-center justify-between px-1 py-0.5 text-12 font-medium text-foreground cursor-pointer h-auto has-[>svg]:px-1 gap-0 rounded-none whitespace-normal hover:bg-transparent"
              >
                <span>Tags</span>
                <ChevronDown
                  className={cn(
                    'size-3.5 shrink-0 text-muted-foreground transition-transform duration-150',
                    !(tagsOpen || Boolean(q) || Boolean(tagFilter)) && '-rotate-90',
                  )}
                />
              </Button>
              {(tagsOpen || Boolean(q) || Boolean(tagFilter)) && (
                <div className="space-y-0.5 pt-1 max-h-48 overflow-y-auto">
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
              <Button variant="ghost"
                type="button"
                onClick={() => setDeviceOpen((v) => !v)}
                className="flex w-full items-center justify-between px-1 py-0.5 text-12 font-medium text-foreground cursor-pointer h-auto has-[>svg]:px-1 gap-0 rounded-none whitespace-normal hover:bg-transparent"
              >
                <span>Device</span>
                <ChevronDown
                  className={cn(
                    'size-3.5 shrink-0 text-muted-foreground transition-transform duration-150',
                    !(deviceOpen || Boolean(q) || Boolean(deviceFilter)) && '-rotate-90',
                  )}
                />
              </Button>
              {(deviceOpen || Boolean(q) || Boolean(deviceFilter)) && (
                <div className="space-y-0.5 pt-1 max-h-48 overflow-y-auto">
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
