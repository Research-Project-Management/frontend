'use client';

import React, { useCallback } from 'react';
import { ChevronRight } from 'lucide-react';
import { WorkItemsIcon, ListIcon, BoardIcon, CalendarIcon, TableIcon, TimelineIcon } from '@/shared/components/icons';
import { Button } from '@/shared/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import type {
  AssigneeFilterOption,
  ViewMode,
  TopbarProps,
} from '@/features/projects/project-id/work-items/types/item.types';
import { countActiveFilters } from '@/features/projects/project-id/work-items/utils/item';
import { DisplayPopover } from './DisplayPopover';
import { FilterDropdown } from '@/features/projects/project-id/work-items/components/filters/FilterDropdown';

export type { AssigneeFilterOption, ViewMode, TopbarProps };

const VIEW_OPTIONS: Array<{
  id: ViewMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'list', label: 'List', icon: ListIcon },
  { id: 'board', label: 'Board', icon: BoardIcon },
  { id: 'calendar', label: 'Calendar', icon: CalendarIcon },
  { id: 'table', label: 'Table', icon: TableIcon },
  { id: 'timeline', label: 'Timeline', icon: TimelineIcon },
];

export function Topbar({
  showArchived = false,
  title = 'Work Items',
  icon,
  Icon: PropIcon,
  count,
  items = [],
  viewMode,
  onViewChange,
  onViewModeChange,
  columns,
  selectedColumnIds = [],
  onColumnFilterChange,
  onToggleColumn,
  assignees,
  members,
  selectedAssigneeIds = [],
  onAssigneeFilterChange,
  onToggleAssignee,
  selectedPriorities = [],
  onTogglePriority,
  dueDateFilter = 'all',
  onDueDateFilterChange,
  onClearAllFilters,
  totalActiveFilters: propTotalActiveFilters,
  filters: propFilters,
  onToggleFilter: propOnToggleFilter,
  onRemoveFilter: propOnRemoveFilter,
  displayOptions,
  onDisplayOptionsChange,
  onPropertyToggle,
  displayOpen = false,
  onDisplayOpenChange,
  onOpenAnalytics,
  onAddItem,
  isReadOnly = false,
  className,
}: TopbarProps) {
  const HeaderIcon = (icon || PropIcon || WorkItemsIcon) as React.ComponentType<{
    className?: string;
  }>;
  const handleSelectView = onViewChange || onViewModeChange;

  const handleAdd = useCallback(() => {
    onAddItem?.();
  }, [onAddItem]);

  const handleToggleCol = useCallback(
    (colId: string) => {
      if (onToggleColumn) {
        onToggleColumn(colId);
      } else if (propOnToggleFilter) {
        propOnToggleFilter('state', colId);
      } else {
        onColumnFilterChange?.(
          selectedColumnIds.includes(colId)
            ? selectedColumnIds.filter((id) => id !== colId)
            : [...selectedColumnIds, colId]
        );
      }
    },
    [onToggleColumn, propOnToggleFilter, onColumnFilterChange, selectedColumnIds]
  );

  const handleToggleAssignee = useCallback(
    (userId: string) => {
      if (onToggleAssignee) {
        onToggleAssignee(userId);
      } else if (propOnToggleFilter) {
        propOnToggleFilter('assignees', userId);
      } else {
        onAssigneeFilterChange?.(
          selectedAssigneeIds.includes(userId)
            ? selectedAssigneeIds.filter((id) => id !== userId)
            : [...selectedAssigneeIds, userId]
        );
      }
    },
    [onToggleAssignee, propOnToggleFilter, onAssigneeFilterChange, selectedAssigneeIds]
  );

  const totalActiveFilters =
    propTotalActiveFilters !== undefined
      ? propTotalActiveFilters
      : propFilters
        ? countActiveFilters(propFilters)
        : selectedColumnIds.length +
          selectedAssigneeIds.length +
          selectedPriorities.length +
          (dueDateFilter !== 'all' ? 1 : 0);

  const badgeNode = (
    <div className="flex items-center gap-1.5">
      {count !== undefined && count > 0 && (
        <span className="px-1.5 py-0.5 rounded-sm text-11 font-mono font-medium text-muted-foreground bg-muted tabular-nums">
          {count}
        </span>
      )}
      {showArchived && (
        <span className="inline-flex items-center gap-1 text-12 font-medium text-muted-foreground">
          <ChevronRight className="size-3.5 text-muted-foreground shrink-0" strokeWidth={1.75} />
          <span>Archived</span>
        </span>
      )}
    </div>
  );

  const secondaryControlsNode = (
    <>
      {/* 1. View Toggle Segmented Control */}
      <div
        role="tablist"
        aria-label="View modes"
        className="flex items-center bg-muted/70 p-0.5 rounded-md shrink-0 gap-0.5 h-8 border border-border shadow-none"
      >
        {VIEW_OPTIONS.map((v) => {
          const IconComp = v.icon;
          const isSelected = viewMode === v.id;
          return (
            <Tooltip key={v.id}>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => React.startTransition(() => handleSelectView?.(v.id))}
                  className={cn(
                    'relative size-7 flex items-center justify-center rounded-sm transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1.5 [@media(pointer:fine)]:before:hidden',
                    isSelected
                      ? 'bg-background border border-border text-foreground font-medium'
                      : 'text-muted-foreground hover:text-foreground hover:bg-background/50'
                  )}
                  aria-label={v.label}
                >
                  <IconComp className="size-4 shrink-0" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom" sideOffset={6}>
                {v.label}
              </TooltipContent>
            </Tooltip>
          );
        })}
      </div>

      {/* 2. Filter Dropdown Menu */}
      <FilterDropdown
        items={items}
        columns={columns}
        selectedColumnIds={selectedColumnIds}
        onToggleColumn={handleToggleCol}
        assignees={assignees}
        members={members}
        selectedAssigneeIds={selectedAssigneeIds}
        onToggleAssignee={handleToggleAssignee}
        selectedPriorities={selectedPriorities}
        onTogglePriority={onTogglePriority || ((p) => propOnToggleFilter?.('priority', p))}
        dueDateFilter={dueDateFilter}
        onDueDateFilterChange={onDueDateFilterChange || (() => {})}
        totalActiveFilters={propFilters ? countActiveFilters(propFilters) : totalActiveFilters}
        onClearAll={onClearAllFilters}
        filters={propFilters}
        onToggleFilter={propOnToggleFilter}
        onRemoveFilter={propOnRemoveFilter}
      />

      {/* 3. Display Popover Button */}
      {displayOptions && onDisplayOptionsChange && onPropertyToggle && (
        <DisplayPopover
          displayOptions={displayOptions}
          onDisplayOptionsChange={onDisplayOptionsChange}
          onPropertyToggle={onPropertyToggle}
          open={displayOpen}
          onOpenChange={onDisplayOpenChange || (() => {})}
        />
      )}

      {/* 4. Analytics Button */}
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={onOpenAnalytics}
        className="relative h-8 px-3 text-13 font-medium bg-background text-foreground hover:bg-muted rounded-md border border-border shadow-none cursor-pointer transition-colors shrink-0 focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1 [@media(pointer:fine)]:before:hidden"
        aria-label="Analytics"
      >
        <span>Analytics</span>
      </Button>
    </>
  );

  return (
    <header
      className={cn(
        '@container shrink-0 bg-background z-20 sticky top-0 border-b border-border select-none',
        className
      )}
    >
      <div className="flex flex-wrap items-center justify-between px-3 sm:px-4">
        {/* Primary Left: Icon + Title + Count Badge */}
        <div
          style={{ paddingLeft: 'var(--header-offset, 0px)' }}
          className="order-1 flex items-center gap-2.5 h-11 min-w-0 flex-1 pr-2"
        >
          <HeaderIcon className="size-4 text-foreground shrink-0" />
          <h1 className="text-13 font-semibold tracking-tight text-foreground truncate">
            {title}
          </h1>
          <div className="flex items-center shrink-0">{badgeNode}</div>
        </div>

        {/* Primary Right CTA ("Add work item" stays on row 1 at all widths) */}
        {!isReadOnly && (
          <div className="order-2 @3xl:order-3 flex items-center h-11 shrink-0 pl-1.5">
            <Button
              type="button"
              size="sm"
              onClick={handleAdd}
              className="relative h-8 px-3 text-13 font-medium bg-primary text-primary-foreground hover:bg-primary-hover rounded-md cursor-pointer transition-colors shadow-none shrink-0 focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1 [@media(pointer:fine)]:before:hidden"
            >
              <span>Add work item</span>
            </Button>
          </div>
        )}

        {/* Responsive Controls Bar: Row 2 on < @3xl (768px), inline on >= @3xl */}
        <div className="order-3 @3xl:order-2 w-full @3xl:w-auto -mx-3 sm:-mx-4 px-3 sm:px-4 @3xl:mx-0 @3xl:px-0 border-t border-border @3xl:border-t-0 flex items-center gap-1.5 sm:gap-2 h-10 @3xl:h-11 overflow-x-auto no-scrollbar @3xl:overflow-visible shrink-0 @3xl:ml-auto">
          {secondaryControlsNode}
        </div>
      </div>
    </header>
  );
}

export default Topbar;
