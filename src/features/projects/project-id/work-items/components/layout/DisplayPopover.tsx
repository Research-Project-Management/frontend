'use client';

import React from 'react';
import {
  ArrowUpNarrowWide,
  ArrowDownNarrowWide,
  Check,
  ChevronDown,
} from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';
import { Separator } from '@/shared/components/ui/separator';
import { cn } from '@/shared/lib/utils';
import type {
  DisplayPropertyKey,
  GroupByOption,
  OrderByOption,
  DisplayPopoverProps,
} from '@/features/projects/project-id/work-items/types/item.types';

export const DISPLAY_PROPERTY_ITEMS: Array<{ key: DisplayPropertyKey; label: string }> = [
  { key: 'id', label: 'ID' },
  { key: 'state', label: 'State' },
  { key: 'priority', label: 'Priority' },
  { key: 'assignee', label: 'Assignee' },
  { key: 'labels', label: 'Labels' },
  { key: 'startDate', label: 'Start date' },
  { key: 'dueDate', label: 'Due date' },
  { key: 'attachmentCount', label: 'Attachments' },
  { key: 'link', label: 'Links' },
];

export const GROUP_BY_OPTIONS: Array<{ value: GroupByOption; label: string }> = [
  { value: 'state', label: 'States' },
  { value: 'priority', label: 'Priority' },
  { value: 'labels', label: 'Labels' },
  { value: 'assignee', label: 'Assignees' },
  { value: 'none', label: 'None' },
];

export const ORDER_BY_OPTIONS: Array<{ value: OrderByOption; label: string }> = [
  { value: 'manual', label: 'Manual' },
  { value: 'createdAt', label: 'Created at' },
  { value: 'updatedAt', label: 'Updated at' },
  { value: 'dueDate', label: 'Due date' },
  { value: 'priority', label: 'Priority' },
];

export type { DisplayPopoverProps };

export function DisplayPopover({
  displayOptions,
  onDisplayOptionsChange = () => {},
  onPropertyToggle = () => {},
  open = false,
  onOpenChange = () => {},
}: DisplayPopoverProps) {
  const {
    properties,
    groupBy,
    orderBy,
    orderDirection,
    showEmptyGroups,
  } = displayOptions;
  const isChildWorkItemsShown = displayOptions.showChildWorkItems ?? true;

  const activeGroupLabel =
    GROUP_BY_OPTIONS.find((o) => o.value === groupBy)?.label ?? 'States';
  const activeOrderLabel =
    ORDER_BY_OPTIONS.find((o) => o.value === orderBy)?.label ?? 'Manual';

  const handleGroupByChange = (value: GroupByOption) => {
    onDisplayOptionsChange({ ...displayOptions, groupBy: value });
  };

  const handleOrderByChange = (value: OrderByOption) => {
    onDisplayOptionsChange({ ...displayOptions, orderBy: value });
  };

  const toggleOrderDirection = () => {
    onDisplayOptionsChange({
      ...displayOptions,
      orderDirection: orderDirection === 'asc' ? 'desc' : 'asc',
    });
  };

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="relative h-8 px-3 text-13 font-medium bg-background text-foreground hover:bg-muted rounded-md border border-border shadow-none cursor-pointer transition-colors shrink-0 outline-none focus-visible:outline-none focus-visible:ring-0 focus-visible:border-border before:absolute before:-inset-1 md:before:hidden"
          aria-label="Display options"
        >
          <span>Display</span>
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        collisionPadding={12}
        className="w-72 p-3.5 rounded-md text-12 border-border bg-popover shadow-overlay space-y-3"
      >
        {/* 1. Display Properties (Pills) */}
        <div className="space-y-2">
          <span className="block text-11 font-medium text-muted-foreground">
            Display properties
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {DISPLAY_PROPERTY_ITEMS.map((item) => {
              const isSelected = Boolean(properties[item.key]);
              return (
                <button
                  key={item.key}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onPropertyToggle(item.key, !isSelected)}
                  className={cn(
                    'h-6 px-2 text-11 font-medium rounded-md border transition-colors cursor-pointer select-none outline-none',
                    isSelected
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-background text-muted-foreground hover:text-foreground hover:bg-muted/50',
                  )}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        <Separator />

        {/* 2. Group By (Checkbox List) */}
        <div className="space-y-1.5">
          <span className="block text-11 font-medium text-muted-foreground">
            Group by
          </span>
          <div className="flex flex-col gap-0.5">
            {GROUP_BY_OPTIONS.map((opt) => {
              const id = `display-group-${opt.value}`;
              const isSelected = groupBy === opt.value;
              return (
                <label
                  key={opt.value}
                  htmlFor={id}
                  className="flex items-center justify-between py-1 px-1.5 rounded-md text-12 text-foreground hover:bg-muted/50 cursor-pointer select-none"
                >
                  <span>{opt.label}</span>
                  <Checkbox
                    id={id}
                    checked={isSelected}
                    onCheckedChange={(checked) => {
                      if (checked) handleGroupByChange(opt.value);
                    }}
                  />
                </label>
              );
            })}
          </div>

          <div className="space-y-1.5 pt-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-11 font-medium text-muted-foreground">Order by</span>
              <button
                type="button"
                onClick={toggleOrderDirection}
                title={orderDirection === 'asc' ? 'Ascending' : 'Descending'}
                aria-label="Toggle sort direction"
                className="size-7 rounded-md border border-border bg-background hover:bg-muted text-foreground flex items-center justify-center transition-colors cursor-pointer outline-none shrink-0"
              >
                {orderDirection === 'asc' ? (
                  <ArrowUpNarrowWide className="size-3.5 shrink-0" />
                ) : (
                  <ArrowDownNarrowWide className="size-3.5 shrink-0" />
                )}
              </button>
            </div>
            <div className="flex flex-col gap-0.5">
              {ORDER_BY_OPTIONS.map((opt) => {
                const id = `display-order-${opt.value}`;
                const isSelected = orderBy === opt.value;
                return (
                  <label
                    key={opt.value}
                    htmlFor={id}
                    className="flex items-center justify-between py-1 px-1.5 rounded-md text-12 text-foreground hover:bg-muted/50 cursor-pointer select-none"
                  >
                    <span>{opt.label}</span>
                    <Checkbox
                      id={id}
                      checked={isSelected}
                      onCheckedChange={(checked) => {
                        if (checked) handleOrderByChange(opt.value);
                      }}
                    />
                  </label>
                );
              })}
            </div>
          </div>
        </div>

        <Separator />

        {/* 3. View Toggles */}
        <div className="space-y-1">
          <label className="flex items-center justify-between text-12 text-foreground cursor-pointer select-none py-1 rounded-md">
            <span>Show checklist</span>
            <Checkbox
              checked={isChildWorkItemsShown}
              onCheckedChange={(checked) =>
                onDisplayOptionsChange({
                  ...displayOptions,
                  showChildWorkItems: Boolean(checked),
                })
              }
              className="size-4 rounded-sm"
            />
          </label>

          <label className="flex items-center justify-between text-12 text-foreground cursor-pointer select-none py-1 rounded-md">
            <span>Show empty groups</span>
            <Checkbox
              checked={showEmptyGroups}
              onCheckedChange={(checked) =>
                onDisplayOptionsChange({
                  ...displayOptions,
                  showEmptyGroups: Boolean(checked),
                })
              }
              className="size-4 rounded-sm"
            />
          </label>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export default DisplayPopover;
