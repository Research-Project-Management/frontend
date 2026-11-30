'use client';

import React, { useState } from 'react';
import {
  ChevronUp,
  ChevronDown,
  ArrowUpNarrowWide,
  ArrowDownNarrowWide,
} from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/shared/components/ui/collapsible';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';
import { RadioGroup, RadioGroupItem } from '@/shared/components/ui/radio-group';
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
  { key: 'startDate', label: 'Start date' },
  { key: 'dueDate', label: 'Due date' },
  { key: 'labels', label: 'Labels' },
  { key: 'childWorkItemCount', label: 'Sub-items' },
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

  const [propertiesOpen, setPropertiesOpen] = useState(true);
  const [groupByOpen, setGroupByOpen] = useState(true);
  const [orderByOpen, setOrderByOpen] = useState(true);

  const handleGroupByChange = (value: string) => {
    onDisplayOptionsChange({
      ...displayOptions,
      groupBy: value as GroupByOption,
    });
  };

  const handleOrderByChange = (value: string) => {
    onDisplayOptionsChange({
      ...displayOptions,
      orderBy: value as OrderByOption,
    });
  };

  const toggleOrderDirection = (e: React.MouseEvent) => {
    e.stopPropagation();
    onDisplayOptionsChange({
      ...displayOptions,
      orderDirection: orderDirection === 'asc' ? 'desc' : 'asc',
    });
  };

  const handleShowEmptyGroupsToggle = (checked: boolean) => {
    onDisplayOptionsChange({
      ...displayOptions,
      showEmptyGroups: checked,
    });
  };

  const handleShowChildWorkItemsToggle = (checked: boolean) => {
    onDisplayOptionsChange({
      ...displayOptions,
      showChildWorkItems: checked,
    });
  };

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="relative h-8 px-3 text-13 font-medium bg-background text-foreground hover:bg-muted rounded-md border border-border shadow-none cursor-pointer transition-colors shrink-0 outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1 [@media(pointer:fine)]:before:hidden"
          aria-label="Display options"
        >
          <span>Display</span>
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        collisionPadding={12}
        className="w-68 sm:w-72 max-h-[85dvh] overflow-y-auto p-2.5 rounded-md text-12 border-border bg-popover shadow-overlay space-y-2"
      >
        {/* 1. Group By */}
        <Collapsible open={groupByOpen} onOpenChange={setGroupByOpen}>
          <CollapsibleTrigger asChild>
            <button
              type="button"
              className="flex w-full items-center justify-between px-1 py-1 text-12 font-medium text-foreground hover:bg-muted/50 transition-colors cursor-pointer select-none focus-visible:ring-1 focus-visible:ring-ring rounded-sm outline-none"
            >
              <span>Group by</span>
              {groupByOpen ? (
                <ChevronUp className="size-3.5 text-muted-foreground shrink-0" />
              ) : (
                <ChevronDown className="size-3.5 text-muted-foreground shrink-0" />
              )}
            </button>
          </CollapsibleTrigger>
          <CollapsibleContent className="pt-1">
            <RadioGroup
              value={groupBy}
              onValueChange={handleGroupByChange}
              aria-label="Group by"
              className="gap-0.5"
            >
              {GROUP_BY_OPTIONS.map((opt) => {
                const id = `display-group-${opt.value}`;
                const isSelected = groupBy === opt.value;
                return (
                  <label
                    key={opt.value}
                    htmlFor={id}
                    className={cn(
                      'flex w-full items-center gap-2.5 py-1.5 px-2 rounded-md text-12 transition-colors cursor-pointer select-none',
                      isSelected ? 'text-foreground font-medium bg-muted/50' : 'text-foreground hover:bg-muted/40'
                    )}
                  >
                    <RadioGroupItem id={id} value={opt.value} />
                    <span>{opt.label}</span>
                  </label>
                );
              })}
            </RadioGroup>
          </CollapsibleContent>
        </Collapsible>

        <Separator />

        {/* 2. Order By */}
        <Collapsible open={orderByOpen} onOpenChange={setOrderByOpen}>
          <div className="flex w-full items-center justify-between px-1 py-1 text-12 font-medium text-foreground select-none">
            <CollapsibleTrigger asChild>
              <button
                type="button"
                className="flex items-center gap-1 hover:bg-muted/50 transition-colors cursor-pointer focus-visible:ring-1 focus-visible:ring-ring rounded-sm px-1 outline-none"
              >
                <span>Order by</span>
                {orderByOpen ? (
                  <ChevronUp className="size-3.5 text-muted-foreground shrink-0" />
                ) : (
                  <ChevronDown className="size-3.5 text-muted-foreground shrink-0" />
                )}
              </button>
            </CollapsibleTrigger>
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={toggleOrderDirection}
              className="relative size-6 rounded-md border border-border bg-background hover:bg-muted text-foreground shadow-none cursor-pointer before:absolute before:-inset-1 md:before:hidden"
              title={orderDirection === 'asc' ? 'Ascending' : 'Descending'}
              aria-label="Toggle sort direction"
            >
              {orderDirection === 'asc' ? (
                <ArrowUpNarrowWide className="size-3 text-foreground shrink-0" />
              ) : (
                <ArrowDownNarrowWide className="size-3 text-foreground shrink-0" />
              )}
            </Button>
          </div>
          <CollapsibleContent className="pt-1">
            <RadioGroup
              value={orderBy}
              onValueChange={handleOrderByChange}
              aria-label="Order by"
              className="gap-0.5"
            >
              {ORDER_BY_OPTIONS.map((opt) => {
                const id = `display-order-${opt.value}`;
                const isSelected = orderBy === opt.value;
                return (
                  <label
                    key={opt.value}
                    htmlFor={id}
                    className={cn(
                      'flex w-full items-center gap-2.5 py-1.5 px-2 rounded-md text-12 transition-colors cursor-pointer select-none',
                      isSelected ? 'text-foreground font-medium bg-muted/50' : 'text-foreground hover:bg-muted/40'
                    )}
                  >
                    <RadioGroupItem id={id} value={opt.value} />
                    <span>{opt.label}</span>
                  </label>
                );
              })}
            </RadioGroup>
          </CollapsibleContent>
        </Collapsible>

        <Separator />

        {/* 3. Display Properties */}
        <Collapsible open={propertiesOpen} onOpenChange={setPropertiesOpen}>
          <CollapsibleTrigger asChild>
            <button
              type="button"
              className="flex w-full items-center justify-between px-1 py-1 text-12 font-medium text-foreground hover:bg-muted/50 transition-colors cursor-pointer select-none rounded-sm outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <span>Display properties</span>
              {propertiesOpen ? (
                <ChevronUp className="size-3.5 text-muted-foreground shrink-0" />
              ) : (
                <ChevronDown className="size-3.5 text-muted-foreground shrink-0" />
              )}
            </button>
          </CollapsibleTrigger>
          <CollapsibleContent className="flex flex-wrap items-center gap-1.5 pt-1.5 px-0.5">
            {DISPLAY_PROPERTY_ITEMS.map((item) => {
              const isSelected = Boolean(properties[item.key]);
              return (
                <button
                  key={item.key}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onPropertyToggle(item.key, !isSelected)}
                  className={cn(
                    'px-2.5 py-1 text-12 font-medium rounded-md border transition-colors cursor-pointer select-none focus-visible:ring-1 focus-visible:ring-ring outline-none relative before:absolute before:-inset-1 md:before:hidden',
                    isSelected
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-background text-foreground hover:bg-muted'
                  )}
                >
                  {item.label}
                </button>
              );
            })}
          </CollapsibleContent>
        </Collapsible>

        <Separator />

        {/* 4. Sub-work items and Empty groups checkboxes */}
        <div className="space-y-1 pt-0.5 select-none">
          <label className="flex items-center gap-2.5 text-12 text-foreground cursor-pointer select-none py-1 px-1 rounded-md hover:bg-muted/40 transition-colors">
            <Checkbox
              checked={isChildWorkItemsShown}
              onCheckedChange={handleShowChildWorkItemsToggle}
              className="size-4 rounded-sm"
            />
            <span className="font-normal">Show sub-work items</span>
          </label>

          <label className="flex items-center gap-2.5 text-12 text-foreground cursor-pointer select-none py-1 px-1 rounded-md hover:bg-muted/40 transition-colors">
            <Checkbox
              checked={showEmptyGroups}
              onCheckedChange={handleShowEmptyGroupsToggle}
              className="size-4 rounded-sm"
            />
            <span className="font-normal">Show empty groups</span>
          </label>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export default DisplayPopover;
