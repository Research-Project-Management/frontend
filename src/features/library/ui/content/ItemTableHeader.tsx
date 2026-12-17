'use client';

import React from 'react';
import { ArrowUp, ArrowDown } from 'lucide-react';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import { Button } from '@/shared/components/ui/button';

interface ItemTableColGroupProps {
  columns: Partial<Record<string, boolean>>;
  isTrash?: boolean;
  colWidths: {
    authors?: string;
    publication?: string;
  };
}

/** Compute active column count, minimum width, and proportional widths for ItemTable. */
export function computeItemTableLayout(
  columns: Partial<Record<string, boolean>>,
  isTrash: boolean,
): {
  activeColumnCount: number;
  tableMinWidth: number;
  colWidths: { authors?: string; publication?: string };
} {
  const showAuthors = columns.authors !== false;
  const showPub = columns.publication !== false;

  let activeColumnCount = 1;
  let tableMinWidth = 280; // Baseline Title column (Checkbox + status badges + title text)
  let fixedPx = 44; // Actions column

  if (showAuthors) {
    activeColumnCount++;
    tableMinWidth += 180;
  }
  if (columns.year !== false) {
    activeColumnCount++;
    tableMinWidth += 72;
    fixedPx += 72;
  }
  if (showPub) {
    activeColumnCount++;
    tableMinWidth += 180;
  }
  if (columns.itemType) {
    activeColumnCount++;
    tableMinWidth += 130;
    fixedPx += 130;
  }
  if (columns.doi) {
    activeColumnCount++;
    tableMinWidth += 180;
    fixedPx += 180;
  }
  if (columns.citationKey) {
    activeColumnCount++;
    tableMinWidth += 160;
    fixedPx += 160;
  }
  if (columns.createdAt) {
    activeColumnCount++;
    tableMinWidth += 110;
    fixedPx += 110;
  }
  if (columns.citations) {
    activeColumnCount++;
    tableMinWidth += 84;
    fixedPx += 84;
  }
  if (isTrash) {
    activeColumnCount++;
    tableMinWidth += 140;
    fixedPx += 140;
  }

  activeColumnCount++; // Dedicated Actions column
  tableMinWidth = Math.max(640, tableMinWidth + 44);

  let authorsWidth: string | undefined;
  let pubWidth: string | undefined;
  if (showAuthors && showPub) {
    authorsWidth = fixedPx > 200 ? '22%' : '30.9%';
    pubWidth = fixedPx > 200 ? '16%' : '19.1%';
  } else if (showAuthors) {
    authorsWidth = fixedPx > 200 ? '28%' : '38.2%';
  } else if (showPub) {
    pubWidth = fixedPx > 200 ? '24%' : '38.2%';
  }

  return {
    activeColumnCount,
    tableMinWidth,
    colWidths: { authors: authorsWidth, publication: pubWidth },
  };
}

export function ItemTableColGroup({
  columns,
  isTrash = false,
  colWidths,
}: ItemTableColGroupProps) {
  return (
    <colgroup>
      <col style={{ minWidth: '260px' }} />
      {columns.authors !== false && (
        <col style={{ width: colWidths.authors, minWidth: '160px' }} />
      )}
      {columns.year !== false && <col style={{ width: '72px' }} />}
      {columns.publication !== false && (
        <col style={{ width: colWidths.publication, minWidth: '160px' }} />
      )}
      {columns.itemType && <col style={{ width: '130px' }} />}
      {columns.doi && <col style={{ width: '180px' }} />}
      {columns.citationKey && <col style={{ width: '160px' }} />}
      {columns.createdAt && <col style={{ width: '110px' }} />}
      {columns.citations && <col style={{ width: '84px' }} />}
      {isTrash && <col style={{ width: '140px' }} />}
      <col style={{ width: '44px' }} />
    </colgroup>
  );
}

interface ItemTableHeaderProps {
  columns: Partial<Record<string, boolean>>;
  isTrash?: boolean;
  isAllSelected: boolean;
  onSelectAll: () => void;
  sortColumn: string | null;
  sortDirection: 'asc' | 'desc';
  onSort: (columnKey: string) => void;
}

export function ItemTableHeader({
  columns,
  isTrash = false,
  isAllSelected,
  onSelectAll,
  sortColumn,
  sortDirection,
  onSort,
}: ItemTableHeaderProps) {
  const renderSortIndicator = (key: string) => {
    if (sortColumn !== key) return null;
    return sortDirection === 'asc' ? (
      <ArrowUp className="size-3 text-foreground ml-1 shrink-0" strokeWidth={1.5} />
    ) : (
      <ArrowDown className="size-3 text-foreground ml-1 shrink-0" strokeWidth={1.5} />
    );
  };

  const getAriaSort = (key: string): React.AriaAttributes['aria-sort'] => {
    if (sortColumn !== key) return 'none';
    return sortDirection === 'asc' ? 'ascending' : 'descending';
  };

  return (
    <thead className="sticky top-0 z-10 bg-background select-none">
      <tr className="h-8 text-foreground font-medium text-12">
        <th
          scope="col"
          className="pl-1.5 pr-3 h-8 py-0 align-middle font-medium select-none text-left bg-background border-b border-border"
        >
          <div className="flex items-center gap-1.5 w-full">
            <Tooltip>
              <TooltipTrigger asChild>
                <div
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectAll();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === ' ' || e.key === 'Enter') {
                      e.preventDefault();
                      e.stopPropagation();
                      onSelectAll();
                    }
                  }}
                  aria-label={isAllSelected ? 'Deselect all' : 'Select all'}
                  className="flex items-center justify-center shrink-0 cursor-pointer rounded-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary"
                >
                  <Checkbox
                    checked={isAllSelected}
                    tabIndex={-1}
                    aria-hidden="true"
                    className="size-3.5 border-border data-[state=checked]:border-primary pointer-events-none"
                  />
                </div>
              </TooltipTrigger>
              <TooltipContent>
                {isAllSelected ? 'Deselect all' : 'Select all'}
              </TooltipContent>
            </Tooltip>
            <Button variant="ghost"
              type="button"
              onClick={() => onSort('title')}
              aria-sort={getAriaSort('title')}
              className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-0 flex items-center gap-1.5 cursor-pointer min-w-0 text-foreground text-12 font-medium bg-transparent border-0 p-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary rounded-xs"
            >
              <span>Title</span>
              {renderSortIndicator('title')}
            </Button>
          </div>
        </th>

        {columns.authors !== false && (
          <th
            scope="col"
            aria-sort={getAriaSort('authors')}
            onClick={() => onSort('authors')}
            onKeyDown={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                onSort('authors');
              }
            }}
            tabIndex={0}
            className="px-3 h-8 py-0 align-middle font-medium cursor-pointer text-foreground select-none text-left bg-background border-b border-border focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary focus-visible:ring-inset"
          >
            <div className="flex items-center gap-1.5">
              <span>Creator</span>
              {renderSortIndicator('authors')}
            </div>
          </th>
        )}

        {columns.year !== false && (
          <th
            scope="col"
            aria-sort={getAriaSort('year')}
            onClick={() => onSort('year')}
            onKeyDown={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                onSort('year');
              }
            }}
            tabIndex={0}
            className="px-2 h-8 py-0 align-middle text-center font-medium cursor-pointer text-foreground select-none bg-background border-b border-border focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary focus-visible:ring-inset"
          >
            <div className="flex items-center justify-center gap-1.5">
              <span>Year</span>
              {renderSortIndicator('year')}
            </div>
          </th>
        )}

        {columns.publication !== false && (
          <th
            scope="col"
            aria-sort={getAriaSort('publicationTitle')}
            onClick={() => onSort('publicationTitle')}
            onKeyDown={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                onSort('publicationTitle');
              }
            }}
            tabIndex={0}
            className="px-3 h-8 py-0 align-middle font-medium cursor-pointer text-foreground select-none text-left bg-background border-b border-border focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary focus-visible:ring-inset"
          >
            <div className="flex items-center gap-1.5">
              <span>Publication</span>
              {renderSortIndicator('publicationTitle')}
            </div>
          </th>
        )}

        {columns.itemType && (
          <th scope="col" className="px-3 h-8 py-0 align-middle font-medium text-foreground text-left bg-background border-b border-border">
            Item Type
          </th>
        )}

        {columns.doi && (
          <th scope="col" className="px-3 h-8 py-0 align-middle font-medium text-foreground text-left bg-background border-b border-border">
            DOI
          </th>
        )}

        {columns.citationKey && (
          <th
            scope="col"
            aria-sort={getAriaSort('citationKey')}
            onClick={() => onSort('citationKey')}
            onKeyDown={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                onSort('citationKey');
              }
            }}
            tabIndex={0}
            className="px-3 h-8 py-0 align-middle font-medium cursor-pointer text-foreground select-none text-left bg-background border-b border-border focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary focus-visible:ring-inset"
          >
            <div className="flex items-center gap-1.5">
              <span>Citation Key</span>
              {renderSortIndicator('citationKey')}
            </div>
          </th>
        )}

        {columns.createdAt && (
          <th
            scope="col"
            aria-sort={getAriaSort('createdAt')}
            onClick={() => onSort('createdAt')}
            onKeyDown={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                onSort('createdAt');
              }
            }}
            tabIndex={0}
            className="px-3 h-8 py-0 align-middle font-medium cursor-pointer text-foreground select-none text-left bg-background border-b border-border focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary focus-visible:ring-inset"
          >
            <div className="flex items-center gap-1.5">
              <span>Date Added</span>
              {renderSortIndicator('createdAt')}
            </div>
          </th>
        )}

        {columns.citations && (
          <th
            scope="col"
            className="px-2 h-8 py-0 align-middle text-center font-medium text-foreground select-none bg-background border-b border-border"
          >
            <div className="flex items-center justify-center gap-1.5">
              <span>Citations</span>
            </div>
          </th>
        )}

        {isTrash && (
          <th
            scope="col"
            aria-sort={getAriaSort('deletedAt')}
            onClick={() => onSort('deletedAt')}
            onKeyDown={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                onSort('deletedAt');
              }
            }}
            tabIndex={0}
            className="px-3 h-8 py-0 align-middle font-medium cursor-pointer text-foreground select-none text-left bg-background border-b border-border focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary focus-visible:ring-inset"
          >
            <div className="flex items-center gap-1.5">
              <span>Date Deleted</span>
              {renderSortIndicator('deletedAt')}
            </div>
          </th>
        )}

        <th
          scope="col"
          aria-label="Actions"
          className="w-11 px-1 h-8 py-0 align-middle bg-background border-b border-border"
        />
      </tr>
    </thead>
  );
}

export default ItemTableHeader;
