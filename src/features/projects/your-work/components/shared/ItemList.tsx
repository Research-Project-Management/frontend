'use client';

import React, { useState, useMemo, useCallback } from 'react';
import {
  ChevronRight,
  Clock3,
  MessageSquare,
  GitBranch,
  Search,
  X,
  UserCheck,
  PlusSquare,
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/components/ui/avatar';
import {
  HighPriorityBoxIcon,
  LowPriorityBoxIcon,
  MediumPriorityBoxIcon,
  ProjectAvatar,
  UrgentPriorityBoxIcon,
} from '@/shared/components/icons';
import { Input } from '@/shared/components/ui/input';
import { cn } from "@/shared/lib/utils";
import { getWorkItemProject, type ProjectMap } from '../../utils/your-work.utils';
import {
  inferStateGroup,
  STATE_GROUP_CONFIG,
  type StateGroup,
} from '../../utils/your-work.utils';
import type { YourWorkItem } from '../../schemas/your-work.schema';
import { EmptyState } from './EmptyState';
import { Button } from "@/shared/components/ui/button";

/** Parse a date-only (YYYY-MM-DD / ISO) string as a local calendar date. */
function parseLocalDueDate(value: string): Date {
  const [y, m, d] = value.slice(0, 10).split('-').map(Number);
  if (y && m && d) return new Date(y, m - 1, d);
  const parsed = new Date(value);
  return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
}

const PRIORITY_BADGES: Record<
  string,
  { label: string; icon: React.ElementType }
> = {
  urgent: {
    label: 'Urgent',
    icon: UrgentPriorityBoxIcon,
  },
  high: {
    label: 'High',
    icon: HighPriorityBoxIcon,
  },
  medium: {
    label: 'Medium',
    icon: MediumPriorityBoxIcon,
  },
  low: {
    label: 'Low',
    icon: LowPriorityBoxIcon,
  },
};

export type ListVariant = 'assigned' | 'created';

const VARIANT_DEFAULTS: Record<
  ListVariant,
  { title: string; emptyMessage: string; emptyIcon: React.ElementType }
> = {
  assigned: {
    title: 'Work items assigned to you',
    emptyMessage: 'No work items assigned to you.',
    emptyIcon: UserCheck,
  },
  created: {
    title: 'Work items created by you',
    emptyMessage: 'No work items created by you.',
    emptyIcon: PlusSquare,
  },
};

export interface ItemListProps {
  variant?: ListVariant;
  title?: string;
  workItems?: YourWorkItem[];
  onWorkItemClick?: (workItemId: string) => void;
  workItemProjectMap?: ProjectMap;
  emptyMessage?: string;
  emptyIcon?: React.ElementType;
  className?: string;
}

export function ItemList({
  variant,
  title: propTitle,
  workItems = [],
  onWorkItemClick,
  workItemProjectMap = {},
  emptyMessage: propEmptyMessage,
  className,
}: ItemListProps) {
  const variantConfig = variant ? VARIANT_DEFAULTS[variant] : undefined;
  const title = propTitle ?? variantConfig?.title ?? 'Work items';
  const emptyMessage = propEmptyMessage ?? variantConfig?.emptyMessage ?? 'No work items found.';
  const actualOnClick = onWorkItemClick ?? (() => {});

  const [searchQuery, setSearchQuery] = useState('');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());

  const toggleExpand = useCallback((id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  // Filter items by search query
  const filteredWorkItems = useMemo(() => {
    if (!searchQuery.trim()) return workItems;
    const query = searchQuery.toLowerCase().trim();
    return workItems.filter((item) => {
      const titleMatch = (item.title || '').toLowerCase().includes(query);
      const identifierMatch = (item.identifier || '').toLowerCase().includes(query);
      const project = getWorkItemProject(item, workItemProjectMap);
      const projectMatch = project ? project.name.toLowerCase().includes(query) : false;
      return titleMatch || identifierMatch || projectMatch;
    });
  }, [workItems, searchQuery, workItemProjectMap]);

  // Grouping by State Group
  const stateGroups = useMemo(() => {
    const map = new Map<StateGroup, YourWorkItem[]>();
    filteredWorkItems.forEach((item) => {
      let colName = item.columnId;
      const cols = (item.project as { workItemColumns?: Array<{ id?: string; name?: string; title?: string }> } | undefined)?.workItemColumns;
      if (Array.isArray(cols)) {
        const matched = (cols as Array<Record<string, unknown>>).find(
          (c) => c.id === item.columnId,
        );
        if (matched?.title || matched?.name) {
          colName = String(matched.title || matched.name);
        }
      }
      const extra = item as { stateGroup?: string; state?: { group?: string } };
      const rawGroup = extra.stateGroup || extra.state?.group;
      const group =
        rawGroup && rawGroup in STATE_GROUP_CONFIG
          ? (rawGroup as StateGroup)
          : inferStateGroup(item.columnId, colName || '');
      if (!map.has(group)) map.set(group, []);
      map.get(group)!.push(item);
    });

    const order: StateGroup[] = ['backlog', 'unstarted', 'started', 'completed', 'cancelled'];
    return order
      .filter((groupKey) => map.has(groupKey))
      .map((groupKey) => ({
        key: groupKey,
        label: STATE_GROUP_CONFIG[groupKey]?.label || groupKey,
        items: map.get(groupKey) || [],
      }));
  }, [filteredWorkItems]);

  return (
    <div className={cn('space-y-4', className)}>
      {/* Header, Search & GroupBy Control */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 px-0.5">
        <div className="flex items-center gap-2">
          <h2 className="text-foreground font-semibold text-13 tracking-tight">
            {title}
          </h2>
        </div>

        {workItems.length > 0 && (
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Quick Search */}
            <div className="relative w-full sm:w-60">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none shrink-0" />
              <Input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Filter work items"
                placeholder="Filter work items..."
                className="h-9 pl-9 pr-8 text-13 rounded-md bg-white border border-border shadow-none transition-colors placeholder:text-muted-foreground hover:bg-white focus-visible:bg-white focus-visible:border-border focus-visible:ring-0"
              />
              {searchQuery && (
                <Button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent absolute right-2 top-1/2 -translate-y-1/2 size-4 text-muted-foreground hover:text-foreground flex items-center justify-center rounded-sm before:absolute before:-inset-2 md:before:hidden focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <X className="size-3 shrink-0" />
                </Button>
              )}
            </div>

          </div>
        )}
      </div>

      {/* List content */}
      <div className="space-y-3">
        {filteredWorkItems.length === 0 ? (
          searchQuery ? (
            <EmptyState
              variant="search"
              searchQuery={searchQuery}
              onClearSearch={() => setSearchQuery('')}
            />
          ) : (
            <EmptyState
              variant={
                title.toLowerCase().includes('assigned')
                  ? 'assigned'
                  : title.toLowerCase().includes('created')
                    ? 'created'
                    : 'default'
              }
              title={emptyMessage}
            />
          )
        ) : (
          /* Render by State Groups */
          stateGroups.map((group) => {
            const isCollapsed = expandedIds.has(group.key);

            return (
              <div
                key={group.key}
                className="rounded-md overflow-hidden bg-muted/30 shadow-none"
              >
                {/* State Group Header */}
                <div
                  role="button"
                  tabIndex={0}
                  aria-expanded={!isCollapsed}
                  className="flex items-center gap-2 px-3 py-1.5 min-h-8 bg-muted/60 transition-colors group cursor-pointer hover:bg-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring select-none"
                  onClick={() => toggleExpand(group.key)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      toggleExpand(group.key);
                    }
                  }}
                >
                  <ChevronRight
                    className={cn(
                      'size-3.5 text-muted-foreground transition-transform duration-200 shrink-0',
                      !isCollapsed && 'rotate-90'
                    )}
                  />
                  <span className="text-12 font-semibold text-foreground">
                    {group.label}
                  </span>
                  <span className="text-11 px-1.5 py-0.2 rounded-full bg-muted text-muted-foreground font-medium tabular-nums">
                    {group.items.length}
                  </span>
                </div>

                <div
                  className={cn(
                    'divide-y divide-border/60',
                    isCollapsed ? 'hidden' : 'block',
                  )}
                >
                  {group.items.map((item) => (
                    <ItemRow
                      key={item.id}
                      item={item}
                      onWorkItemClick={actualOnClick}
                      workItemProjectMap={workItemProjectMap}
                      showProjectBadge={false}
                      showStateBadge={false}
                    />
                  ))}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

interface ItemRowProps {
  item: YourWorkItem;
  onWorkItemClick: (workItemId: string) => void;
  workItemProjectMap: ProjectMap;
  showProjectBadge: boolean;
  showStateBadge: boolean;
}

const ItemRow = React.memo(function ItemRow({
  item,
  onWorkItemClick,
  workItemProjectMap,
  showProjectBadge,
  showStateBadge,
}: ItemRowProps) {
  const workItemId = item.id;
  const projectInfo = getWorkItemProject(item, workItemProjectMap);
  const isDone = item.columnId === 'done' || item.completed || item.stateGroup === 'completed' || item.state?.group === 'completed';
  const isCancelled = item.columnId === 'cancelled' || item.columnId === 'cancel' || item.stateGroup === 'cancelled' || item.state?.group === 'cancelled';
  const dueDateValue = item.dueDate
    ? parseLocalDueDate(item.dueDate)
    : null;
  const todayStart = getTodayStart();
  const isOverdue =
    dueDateValue && dueDateValue < todayStart && !isDone && !isCancelled;
  const priorityKey = item.priority || 'none';
  const priorityConfig = PRIORITY_BADGES[priorityKey];
  const PriorityIcon = priorityConfig?.icon;
  const childCount = item.childWorkItemCount ?? (item.childWorkItems?.length ?? 0);
  const childDone =
    item.childWorkItemCompletedCount ??
    (item.childWorkItems?.filter((s) => s.completed || s.columnId === 'done').length ?? 0);

  const resolvedIdentifier =
    item.identifier ||
    (item.project?.identifier && item.sequenceNumber
      ? `${item.project.identifier}-${item.sequenceNumber}`
      : null);

  const assigneeObj = typeof item.assignee === 'object' ? item.assignee : null;

  let colName = item.columnId;
  const cols = (item.project as { workItemColumns?: Array<{ id?: string; name?: string; title?: string }> } | undefined)?.workItemColumns;
  if (Array.isArray(cols)) {
    const matched = (cols as Array<Record<string, unknown>>).find(
      (c) => c.id === item.columnId,
    );
    if (matched?.title || matched?.name) {
      colName = String(matched.title || matched.name);
    }
  }
  const stateGroup = item.stateGroup || item.state?.group || inferStateGroup(item.columnId, colName || '');
  const stateConfig = STATE_GROUP_CONFIG[stateGroup as StateGroup];

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onWorkItemClick(workItemId || '')}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onWorkItemClick(workItemId || '');
        }
      }}
      className="w-full flex items-center gap-3 px-3.5 h-9 bg-background hover:bg-muted/60 focus-visible:bg-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring transition-colors text-left group cursor-pointer"
    >
      {/* Identifier */}
      {resolvedIdentifier && (
        <span className="text-12 font-mono text-muted-foreground tabular-nums shrink-0 min-w-[54px]">
          {resolvedIdentifier}
        </span>
      )}

      {/* Title */}
      <div className="flex-1 min-w-0 flex items-center gap-2">
        <span
          className={cn(
            'text-13 truncate font-normal text-foreground transition-colors',
            isCancelled && 'text-muted-foreground line-through',
            isDone && !isCancelled && 'text-muted-foreground',
          )}
        >
          {item.title}
        </span>
      </div>

      {/* Metadata columns (aligned with ListView — no pill clutter) */}
      <div className="flex items-center gap-3.5 shrink-0">
        {showProjectBadge && projectInfo && (
          <span className="hidden sm:inline-flex items-center gap-1.5 text-12 text-muted-foreground shrink-0">
            <ProjectAvatar
              avatar={projectInfo.avatar}
              name={projectInfo.name}
              id={projectInfo.id}
              size="xs"
              className="size-3.5 text-10"
            />
            <span className="truncate max-w-[120px]">{projectInfo.name}</span>
          </span>
        )}

        {showStateBadge && stateConfig && (
          <span className="hidden sm:inline-flex items-center gap-1.5 text-12 text-muted-foreground shrink-0">
            <span
              className="size-1.5 rounded-full shrink-0"
              style={{ backgroundColor: stateConfig.hex }}
            />
            <span>{stateConfig.label}</span>
          </span>
        )}

        {priorityConfig && PriorityIcon && (
          <span className="inline-flex items-center gap-1 text-12 text-muted-foreground shrink-0">
            <PriorityIcon className="size-3.5" />
            <span className="hidden md:inline">{priorityConfig.label}</span>
          </span>
        )}

        {childCount > 0 && (
          <span className="inline-flex items-center gap-1 text-12 font-mono text-muted-foreground tabular-nums shrink-0">
            <GitBranch className="size-3 shrink-0" />
            <span>
              {childDone}/{childCount}
            </span>
          </span>
        )}

        {(item.commentCount ?? 0) > 0 && (
          <div className="flex items-center gap-1 text-12 text-muted-foreground tabular-nums">
            <MessageSquare className="size-3 shrink-0" />
            <span>{item.commentCount}</span>
          </div>
        )}

        {item.dueDate && (
          <span
            className={cn(
              'flex items-center gap-1 text-12 tabular-nums shrink-0',
              isOverdue ? 'text-destructive font-medium' : 'text-muted-foreground',
            )}
          >
            <Clock3 className="size-3 shrink-0" />
            <span>
              {new Date(item.dueDate).toLocaleDateString('en-GB', {
                day: 'numeric',
                month: 'short',
              })}
            </span>
          </span>
        )}

        {assigneeObj && (
          <Avatar className="size-5 rounded-full shrink-0">
            <AvatarImage
              src={assigneeObj.avatar || undefined}
              alt={assigneeObj.name || 'Assignee'}
            />
            <AvatarFallback className="text-10 font-medium bg-muted">
              {assigneeObj.name?.charAt(0) || 'U'}
            </AvatarFallback>
          </Avatar>
        )}
      </div>
    </div>
  );
});

export default ItemList;


function getTodayStart(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}
