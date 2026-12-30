'use client';

import React, { useMemo } from 'react';
import { ArrowUp, ArrowDown, Check, SlidersHorizontal } from 'lucide-react';
import { Checkbox } from '@/shared/components/ui/checkbox';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/shared/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';
import { cn } from '@/shared/lib/utils';
import { type TablePropertyKey, type TableSortField, type TableSortOrder, type ColumnPropertiesPopoverProps } from '@/features/projects/project-id/work-items/types/item.types';
import { TABLE_PROPERTIES, DEFAULT_COLUMN_WIDTHS } from '@/features/projects/project-id/work-items/utils/item';
import { Button } from "@/shared/components/ui/button";

export type { ColumnPropertiesPopoverProps };

export function ColumnPropertiesPopover({
  visibleProperties,
  onToggleProperty,
  compact = false,
}: ColumnPropertiesPopoverProps) {
  const activeCount = useMemo(
    () => Object.values(visibleProperties).filter(Boolean).length,
    [visibleProperties]
  );

  return (
    <Popover>
      <PopoverTrigger asChild>
            {compact ? (
              <Button
                type="button"
                aria-label="Display properties"
                title="Display properties"
                variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent relative inline-flex items-center justify-center size-7 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer select-none outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1.5 [@media(pointer:fine)]:before:hidden"
              >
                <SlidersHorizontal className="size-3.5 shrink-0" />
              </Button>
            ) : (
              <Button
                type="button"
                variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-2.5 text-inherit hover:bg-transparent justify-start inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md text-xs font-medium text-foreground hover:bg-muted border border-border bg-background transition-colors cursor-pointer select-none relative before:absolute before:-inset-2 [@media(pointer:fine)]:before:hidden outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <SlidersHorizontal className="size-3.5 shrink-0" />
                <span>Display</span>
                <span className="rounded-md bg-muted px-1.5 py-0.5 text-11 font-mono font-medium text-foreground tabular-nums">
                  {activeCount}
                </span>
              </Button>
            )}
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={4}
        collisionPadding={12}
        className="w-60 p-0 border-border bg-popover shadow-overlay z-100 rounded-md overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <Command className="[&_[data-slot=command-input-wrapper]_kbd]:hidden">
          <CommandInput placeholder="Search properties..." className="h-8 text-xs" />
          <CommandList className="max-h-64 overflow-y-auto p-1">
            <CommandEmpty className="py-3 text-center text-12 text-muted-foreground">
              No properties found
            </CommandEmpty>
            <CommandGroup className="p-0">
              {TABLE_PROPERTIES.map((p) => {
                const Icon = p.icon;
                const isChecked = Boolean(visibleProperties[p.key]);
                return (
                  <CommandItem
                    key={p.key}
                    value={`${p.label} ${p.key}`}
                    onSelect={() => onToggleProperty(p.key)}
                    className="flex items-center justify-between rounded-md px-2 py-1.5 text-12 font-normal text-foreground cursor-pointer select-none"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Icon className="size-3.5 text-foreground shrink-0" />
                      <span className="truncate">{p.label}</span>
                    </span>
                    <span
                      aria-hidden="true"
                      className={cn(
                        'inline-flex size-3.5 shrink-0 items-center justify-center rounded-sm border transition-colors',
                        isChecked
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-input bg-background'
                      )}
                    >
                      {isChecked && (
                        <Check className="size-2.5 shrink-0 stroke-[2.5] text-primary-foreground" />
                      )}
                    </span>
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

export interface GroupHeaderProps {
  title: string;
  color?: string;
  icon?: React.ReactNode;
  count: number;
  isExpanded: boolean;
  onToggle: () => void;
  onQuickAdd?: () => void;
  isReadOnly?: boolean;
}

export function GroupHeader({
  title,
  color,
  icon,
  count,
  onToggle,
}: GroupHeaderProps) {
  return (
    <div
      role="row"
      onClick={onToggle}
      className="sticky top-9 z-20 flex items-center h-9 pl-[3px] pr-2.5 border-b border-border bg-muted/50 hover:bg-muted/70 backdrop-blur-xs transition-colors cursor-pointer select-none gap-2 text-xs font-medium text-foreground w-full"
    >
      <div className="sticky left-0 flex items-center gap-1 shrink-0">
        {icon ? (
          icon
        ) : (
          <span
            className="size-2 rounded-full shrink-0"
            style={{ backgroundColor: color || 'var(--state-backlog)' }}
          />
        )}

        <span className="font-semibold text-foreground truncate">{title}</span>

        <span className="rounded-md bg-background border border-border px-1.5 py-0.2 text-10 font-mono font-medium text-muted-foreground tabular-nums">
          {count}
        </span>
      </div>
    </div>
  );
}

export interface HeaderRowProps {
  visibleProperties: Record<TablePropertyKey, boolean>;
  columnWidths?: Record<string, number>;
  onToggleProperty?: (key: TablePropertyKey) => void;
  sortField?: TableSortField;
  sortOrder?: TableSortOrder;
  onSort?: (field: TableSortField) => void;
  allSelected?: boolean;
  indeterminate?: boolean;
  onToggleSelectAll?: () => void;
}

export function HeaderRow({
  visibleProperties,
  columnWidths,
  onToggleProperty,
  sortField,
  sortOrder,
  onSort,
  allSelected = false,
  indeterminate = false,
  onToggleSelectAll,
}: HeaderRowProps) {
  const activeProperties = useMemo(
    () => TABLE_PROPERTIES.filter((p) => visibleProperties[p.key]),
    [visibleProperties]
  );

  const renderSortIndicator = (field: TableSortField) => {
    if (sortField !== field) return null;
    return sortOrder === 'asc' ? (
      <ArrowUp className="size-3 text-foreground ml-1 shrink-0" />
    ) : (
      <ArrowDown className="size-3 text-foreground ml-1 shrink-0" />
    );
  };

  const titleWidth = columnWidths?.title || DEFAULT_COLUMN_WIDTHS.title;

  return (
    <div
      role="row"
      className="sticky top-0 z-20 flex items-center h-9 border-b border-border bg-background text-11 font-medium text-muted-foreground select-none w-full"
    >
      {/* 1. First Column: Work items Title (Frozen / Sticky Left, Expands Responsively) */}
      <div
        role="columnheader"
        style={{
          minWidth: `${titleWidth}px`,
          flex: `1 1 ${titleWidth}px`,
          left: 0,
        }}
        className="sticky left-0 z-30 flex items-center pl-1.5 pr-3 h-full border-r border-border group/header bg-background hover:bg-muted/50 transition-colors max-sm:!w-[180px] max-sm:!min-w-[160px] max-sm:!max-w-[52vw] max-sm:!flex-none"
      >
        <div className="flex items-center w-full min-w-0">
          {onToggleSelectAll && (
            <div
              onClick={(e) => e.stopPropagation()}
              className={cn(
                'mr-1.5 flex items-center shrink-0 transition-opacity',
                allSelected || indeterminate
                  ? 'opacity-100'
                  : 'opacity-0 group-hover/header:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100'
              )}
            >
              <Checkbox
                checked={indeterminate ? 'indeterminate' : allSelected}
                onCheckedChange={() => onToggleSelectAll()}
                aria-label="Select all work items"
                className="size-3.5 rounded-sm"
              />
            </div>
          )}
          <span
            onClick={() => onSort?.('title')}
            className="flex items-center gap-1.5 text-11 font-medium text-foreground cursor-pointer hover:text-foreground transition-colors truncate"
          >
            <span>Work items</span>
            {renderSortIndicator('title')}
          </span>
        </div>
      </div>

      {/* 2. Dynamic Property Headers */}
      {activeProperties.map((p) => {
        const Icon = p.icon;
        const isSortable = [
          'state',
          'priority',
          'dueDate',
          'startDate',
          'createdOn',
          'updatedOn',
        ].includes(p.key);
        const propWidth = columnWidths?.[p.key] || DEFAULT_COLUMN_WIDTHS[p.key] || p.minWidth || 144;

        return (
          <div
            key={p.key}
            role="columnheader"
            tabIndex={isSortable ? 0 : undefined}
            aria-sort={
              sortField === p.key ? (sortOrder === 'asc' ? 'ascending' : 'descending') : undefined
            }
            aria-label={isSortable ? `Sort by ${p.label}` : p.label}
            onKeyDown={(e) => {
              if (isSortable && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                onSort?.(p.key as TableSortField);
              }
            }}
            style={{
              minWidth: `${propWidth}px`,
              flex: `0 0 ${propWidth}px`,
            }}
            onClick={() => isSortable && onSort?.(p.key as TableSortField)}
            className={cn(
              'relative flex items-center gap-1.5 px-3 h-full text-xs font-medium text-foreground select-none transition-colors outline-none group/col border-r border-border whitespace-nowrap hover:bg-muted/50',
              isSortable && 'cursor-pointer hover:bg-muted/50 focus-visible:bg-muted/50 hover:text-foreground'
            )}
          >
            <Icon className="size-3.5 shrink-0 text-foreground" />
            <span className="truncate">{p.label}</span>
            {isSortable && renderSortIndicator(p.key as TableSortField)}
          </div>
        );
      })}

      {/* 3. Fixed Actions Column Header (Flush right edge, no trailing spacer) */}
      <div
        role="columnheader"
        aria-label="Actions"
        style={{ width: '48px', minWidth: '48px' }}
        className="sticky right-0 z-30 flex items-center justify-center h-full shrink-0 bg-background border-l border-border/60"
      >
        {onToggleProperty && (
          <ColumnPropertiesPopover
            visibleProperties={visibleProperties}
            onToggleProperty={onToggleProperty}
            compact
          />
        )}
      </div>
    </div>
  );
}
