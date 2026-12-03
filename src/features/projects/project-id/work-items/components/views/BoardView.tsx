'use client';

import React, { useMemo, useState, useRef, useEffect, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  DndContext,
  DragOverlay,
  MeasuringStrategy,
  defaultDropAnimationSideEffects,
  useDroppable,
  type AutoScrollOptions,
  type DropAnimation,
} from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
  type AnimateLayoutChanges,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { createPortal } from 'react-dom';
import {
  Plus,
  MoreHorizontal,
  Trash2,
  Copy,
  User,
  Tag,
  ChevronDown,
  CheckSquare,
  Paperclip,
  Link2,
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/components/ui/avatar';
import { Button } from '@/shared/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/shared/components/ui/dropdown-menu';
import { StatusIcon } from "@/shared/components/icons";
import { cn } from "@/shared/lib/utils";
import { useKanban, useCard } from '@/features/projects/project-id/work-items/hooks/use-view';
import {
  encodeCompositeCardId,
  encodeSwimlaneColumnId,
  type DropIndicator,
} from '@/features/projects/project-id/work-items/utils/kanban-dnd.engine';
import { PriorityPicker } from '@/features/projects/project-id/work-items/components/pickers/PriorityPicker';
import { RangeDatePicker } from '@/features/projects/project-id/work-items/components/pickers/DatePicker';
import { MemberPicker, AvatarStack } from '@/features/projects/project-id/work-items/components/pickers/MemberPicker';
import { prefetchWorkItemDetail } from '@/features/projects/project-id/work-items/hooks/use-query';
import { LabelPicker, LabelChip } from '@/features/projects/project-id/work-items/components/pickers/LabelPicker';
import {
  ItemHelpers,
  MemberHelpers,
  resolveColumnId,
  getItemBucketKeys,
  resolveColumnColor,
  PRIORITY_THEME_COLORS,
  GROUP_DEFAULT_COLORS,
} from '@/features/projects/project-id/work-items/utils/item';
import {
  type Item,
  type DisplayOptions,
  type BaseViewProps,
  type ItemHandlers,
  type Priority,
  type ProjectMember,
} from '@/features/projects/project-id/work-items/types/item.types';
import type {
  ItemCardLabel,
  CardProps,
  ColumnProps,
  BoardViewProps,
  SwimlaneDef,
} from '@/features/projects/project-id/work-items/types/item.types';
import { EMPTY_ARRAY } from '@/features/projects/project-id/work-items/utils/item';

export type { ItemCardLabel, CardProps, ColumnProps, BoardViewProps, SwimlaneDef };

// ── Icons & Themes ──────────────────────────────────────────────────────────

export function ModuleGridIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      className={cn("size-3.5 shrink-0", className)}
    >
      <rect x="2" y="2" width="5" height="5" rx="1" stroke="currentColor" strokeWidth="1.2" />
      <rect x="9" y="2" width="5" height="5" rx="1" stroke="currentColor" strokeWidth="1.2" />
      <rect x="2" y="9" width="5" height="5" rx="1" stroke="currentColor" strokeWidth="1.2" />
      <rect x="9" y="9" width="5" height="5" rx="1" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}

export function CollapseColumnIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      className={cn("size-3.5 shrink-0", className)}
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2.5 6.5h4v-4M6.5 6.5L2 2M13.5 9.5h-4v4M9.5 9.5L14 14" />
    </svg>
  );
}

export function ExpandColumnIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      className={cn("size-3.5 shrink-0", className)}
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M6.5 2.5h-4v4M2.5 2.5L7 7M9.5 13.5h4v-4M13.5 13.5L9 9" />
    </svg>
  );
}

// ── Card Component ──────────────────────────────────────────────────────────

export const CardUI = React.memo(function CardUI({
  card,
  columns = EMPTY_ARRAY,
  projectStates,
  displayOptions,
  labelMap,
  currentUserId,
  currentUserAvatar,
  members = EMPTY_ARRAY,
  onEdit,
  onDuplicate,
  onDelete,
  onMoveItem: _onMoveItem,
  onUpdateItem,
  isReadOnly = false,
  isDragging = false,
  isSelected = false,
  onToggleSelect: _onToggleSelect,
}: CardProps) {
  const [priorityOpen, setPriorityOpen] = useState(false);
  const [dateOpen, setDateOpen] = useState(false);
  const [memberOpen, setMemberOpen] = useState(false);
  const [labelOpen, setLabelOpen] = useState(false);

  const resolvedAssignees = useMemo(() => {
    return ItemHelpers.resolveAssignees(card, members);
  }, [card, members]);

  const statePool = projectStates && projectStates.length > 0 ? projectStates : columns;

  const { state, actions } = useCard({
    card,
    columns: statePool,
    labelMap,
    currentUserId,
    currentUserAvatar,
    onEdit,
    onDuplicate,
    onDelete,
    isReadOnly,
  });

  const {
    dates,
    counts,
    labels,
  } = state;

  const {
    duplicate,
    remove,
    edit,
  } = actions;

  // State & metadata resolution
  const itemMeta = useMemo(
    () =>
      ItemHelpers.resolveItemMeta(
        card,
        columns,
        projectStates,
        !displayOptions?.groupBy || displayOptions.groupBy === 'state'
          ? columns.find((c) => resolveColumnId(c) === card.columnId)
          : undefined
      ),
    [card, columns, projectStates, displayOptions?.groupBy]
  );

  const rawCard = card as Item & {
    subItems?: unknown[];
    children?: unknown[];
  };

  const {
    colTitle,
    currentColor,
    stateGroup,
    linksCount,
    isCompleted: isDone,
    isCancelled,
  } = itemMeta;

  const priorityKey = (card.priority || 'none').toLowerCase() as Priority;

  // Formatted date range (unified single badge, supporting optional startDate-only display)
  const formattedDateRange =
    ItemHelpers.formatDateRange(card.startDate, card.dueDate) ||
    (displayOptions?.properties?.startDate && card.startDate
      ? ItemHelpers.formatDate(card.startDate)
      : '');
  const isOverdue = dates.isOverdue;

  // Sub-items
  const childWorkItems = card.childWorkItems ?? rawCard.subItems ?? rawCard.children ?? [];
  const childWorkItemTotal = childWorkItems.length;
  const childWorkItemDone = childWorkItems.filter((st: unknown) => {
    const s = st as { completed?: boolean; stateGroup?: string; state?: { group?: string }; columnId?: string };
    return ItemHelpers.isCompleted(s, statePool);
  }).length;

  const showSubItems = displayOptions?.properties?.childWorkItemCount !== false && childWorkItemTotal > 0;
  const showAttachments = Boolean(displayOptions?.properties?.attachmentCount) && counts.attachments > 0;
  const totalLinkAndRelCount = linksCount + (Array.isArray(card.relations) ? card.relations.length : 0);
  const showLinks = Boolean(displayOptions?.properties?.link) && totalLinkAndRelCount > 0;
  const showStateIcon =
    displayOptions?.properties?.state !== false &&
    Boolean(displayOptions?.groupBy && displayOptions.groupBy !== 'state');
  const queryClient = useQueryClient();
  const resolvedIdentifier = ItemHelpers.resolveIdentifier(card);

  return (
    <div
      role="button"
      tabIndex={0}
      onMouseEnter={() => prefetchWorkItemDetail(queryClient, card.id)}
      onClick={() => edit()}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          edit();
        }
      }}
      aria-label={`Work item: ${card.title}`}
      className={cn(
        'group relative min-w-0 rounded-md border border-border bg-card p-3 shadow-none hover:border-border-hover dark:hover:border-border transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring select-none',
        isDragging && 'opacity-35 border-dashed border-primary/40 bg-muted/30',
        isSelected && 'bg-primary/10 ring-1 ring-inset ring-primary/30 border-primary/30'
      )}
    >
      {/* Row 1: Identifier | Assignee + Options Menu */}
      <div className="flex items-center justify-between gap-1.5 min-w-0">
        <div
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          className="flex items-center gap-1.5 min-w-0 overflow-hidden"
        >
          {/* Identifier */}
          {resolvedIdentifier && (displayOptions?.properties?.id !== false) && (
            <span className="font-mono text-11 font-medium text-muted-foreground tracking-tight shrink-0 tabular-nums">
              {resolvedIdentifier}
            </span>
          )}
        </div>

        {/* Right: Hover Options Menu */}
        {!isReadOnly && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex items-center gap-1 shrink-0 ml-auto"
          >
            <DropdownMenu>
              <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Options for ${card.title}`}
                  className="relative size-5 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors rounded-sm flex items-center justify-center cursor-pointer sm:opacity-0 sm:group-hover:opacity-100 [@media(hover:none)]:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1.5 [@media(pointer:fine)]:before:hidden"
                >
                  <MoreHorizontal className="size-3.5 shrink-0" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-40 z-100 rounded-md shadow-overlay">
                {onDuplicate && (
                  <DropdownMenuItem onClick={duplicate} className="rounded-md cursor-pointer">
                    <Copy className="mr-2 size-3.5 shrink-0 text-foreground" />
                    Duplicate
                  </DropdownMenuItem>
                )}
                {onDelete && (
                  <DropdownMenuItem
                    onClick={remove}
                    className="text-destructive focus:text-destructive focus:bg-destructive/10 rounded-md cursor-pointer"
                  >
                    <Trash2 className="mr-2 size-3.5 shrink-0" />
                    Delete
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </div>

      {/* Row 2: Title */}
      <p
        className={cn(
          'mt-1.5 text-13 font-medium text-foreground leading-snug line-clamp-2 select-text',
          isCancelled && 'line-through text-muted-foreground',
          isDone && !isCancelled && 'text-muted-foreground'
        )}
      >
        {card.title}
      </p>

      {/* Row 3: Plane.so Unified Metadata Pills + Bottom-Right Assignee */}
      <div className="mt-2.5 flex items-end justify-between gap-2 min-w-0">
        <div className="flex items-center gap-1.5 flex-wrap min-w-0 flex-1">
          {/* 0. State pill */}
          {displayOptions?.properties?.state !== false && colTitle && (
            <span className="h-6 px-2 text-11 font-medium rounded-sm border border-border bg-background text-foreground inline-flex items-center gap-1.5 shrink-0">
              <StatusIcon
                id={card.columnId}
                title={colTitle}
                group={stateGroup}
                color={currentColor}
                className="size-3.5 shrink-0"
              />
              <span className="truncate max-w-[96px]">{colTitle}</span>
            </span>
          )}

          {/* 1. Priority pill */}
          {displayOptions?.properties?.priority !== false && (
            <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
              <PriorityPicker
                open={priorityOpen}
                onOpenChange={setPriorityOpen}
                priority={priorityKey as Priority}
                setPriority={(p) => onUpdateItem?.(card.id, { priority: p })}
                isReadOnly={isReadOnly}
                actionBtnClass="h-6 px-2 gap-1.5 text-11 font-medium border border-border bg-background hover:bg-muted text-foreground rounded-sm shadow-none inline-flex items-center justify-center cursor-pointer shrink-0"
              />
            </div>
          )}

          {/* 2. Date pill */}
          {displayOptions?.properties?.dueDate !== false && formattedDateRange && (
            <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
              <RangeDatePicker
                open={dateOpen}
                onOpenChange={setDateOpen}
                startDate={card.startDate || null}
                dueDate={card.dueDate || null}
                label={formattedDateRange}
                isReadOnly={isReadOnly}
                onApplyDates={(payload) => {
                  onUpdateItem?.(card.id, {
                    startDate: payload.startDate,
                    dueDate: payload.dueDate,
                  });
                }}
                actionBtnClass={cn(
                  'h-6 px-2 text-11 font-mono tabular-nums font-medium rounded-sm border border-border bg-background hover:bg-muted inline-flex items-center justify-center transition-colors cursor-pointer gap-1.5 shrink-0 shadow-none',
                  isOverdue
                    ? 'text-destructive border-destructive/40 [&_svg]:text-destructive'
                    : 'text-foreground'
                )}
              />
            </div>
          )}

          {/* 3. Labels (Plane.so clean white bordered pill with colored dot) */}
          {displayOptions?.properties?.labels !== false && (labels.length > 0 || !isReadOnly) && (
            <div
              className={cn(
                'inline-flex items-center gap-1.5 shrink-0',
                labels.length === 0 && 'opacity-0 group-hover:opacity-100 [@media(hover:none)]:opacity-100 focus-within:opacity-100 transition-opacity'
              )}
              onClick={(e) => e.stopPropagation()}
            >
              <LabelPicker
                open={labelOpen}
                onOpenChange={setLabelOpen}
                labels={ItemHelpers.uniqueLabels(card.labels)}
                setLabels={(updater) => {
                  const current = ItemHelpers.uniqueLabels(card.labels);
                  const next = typeof updater === 'function' ? updater(current) : updater;
                  onUpdateItem?.(card.id, { labels: next });
                }}
                isReadOnly={isReadOnly}
                iconOnly
                actionBtnClass="size-6 p-0 has-[>svg]:px-0 rounded-sm border border-border bg-background hover:bg-muted text-muted-foreground hover:text-foreground flex items-center justify-center transition-colors cursor-pointer shrink-0 [&>span]:hidden shadow-none"
              >
                {labels.length > 0 ? (
                  <button
                    type="button"
                    disabled={isReadOnly}
                    className="inline-flex items-center gap-1.5 cursor-pointer outline-none"
                    title="Edit labels"
                  >
                    {labels.slice(0, 2).map((lbl: { id?: string; name?: string; color?: string; title?: string }) => {
                      const lblName = lbl.title || lbl.name || lbl.id || '';
                      const lblColor = lbl.color || GROUP_DEFAULT_COLORS.label;
                      return (
                        <span
                          key={lbl.id || lblName}
                          className="h-6 px-2 rounded-sm border border-border bg-background hover:bg-muted text-11 font-medium text-foreground inline-flex items-center gap-1.5 shrink-0"
                        >
                          <Tag
                            className="size-3 shrink-0"
                            style={{ color: lblColor, fill: lblColor }}
                          />
                          <span className="truncate max-w-[96px]">{lblName}</span>
                        </span>
                      );
                    })}
                    {labels.length > 2 && (
                      <span
                        className="inline-flex items-center h-6 px-1.5 rounded-sm border border-border bg-background text-11 font-mono text-muted-foreground shrink-0 tabular-nums"
                      >
                        +{labels.length - 2}
                      </span>
                    )}
                  </button>
                ) : undefined}
              </LabelPicker>
            </div>
          )}

          {/* 5. Subitem Indicator */}
          {showSubItems && (
            <div
              className="inline-flex items-center gap-1 px-1 h-5 text-11 text-muted-foreground shrink-0"
              title={`${childWorkItemDone}/${childWorkItemTotal} sub-items`}
            >
              <CheckSquare className="size-3 shrink-0" />
              <span className="tabular-nums font-mono text-11">{childWorkItemDone}/{childWorkItemTotal}</span>
            </div>
          )}

          {/* 6. Attachment Count Indicator */}
          {showAttachments && (
            <div
              className="inline-flex items-center gap-1 px-1 h-5 text-11 text-muted-foreground shrink-0"
              title={`${counts.attachments} attachments`}
            >
              <Paperclip className="size-3 shrink-0" />
              <span className="tabular-nums font-mono text-11">{counts.attachments}</span>
            </div>
          )}

          {/* 7. Links & Relations Indicator */}
          {showLinks && (
            <div
              className="inline-flex items-center gap-1 px-1 h-5 text-11 text-muted-foreground shrink-0"
              title={`${totalLinkAndRelCount} links / relations`}
            >
              <Link2 className="size-3 shrink-0" />
              <span className="tabular-nums font-mono text-11">{totalLinkAndRelCount}</span>
            </div>
          )}

          {/* Quick Add Date if empty - visible on hover / touch */}
          {displayOptions?.properties?.dueDate !== false && !formattedDateRange && !isReadOnly && (
            <div className="shrink-0 sm:opacity-0 sm:group-hover:opacity-100 [@media(hover:none)]:opacity-100 focus-within:opacity-100 transition-opacity" onClick={(e) => e.stopPropagation()}>
              <RangeDatePicker
                open={dateOpen}
                onOpenChange={setDateOpen}
                startDate={card.startDate || null}
                dueDate={card.dueDate || null}
                label="Dates"
                isReadOnly={isReadOnly}
                onApplyDates={(payload) => {
                  onUpdateItem?.(card.id, {
                    startDate: payload.startDate,
                    dueDate: payload.dueDate,
                  });
                }}
                actionBtnClass="size-5 p-0 has-[>svg]:px-0 rounded-sm border-0 bg-transparent hover:bg-muted text-muted-foreground hover:text-foreground flex items-center justify-center transition-colors cursor-pointer shrink-0 [&>span]:hidden shadow-none"
              />
            </div>
          )}
        </div>

        {/* Bottom-Right: Assignee Avatar */}
        {displayOptions?.properties?.assignee !== false && (resolvedAssignees.length > 0 || !isReadOnly) && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="shrink-0 ml-auto flex items-center"
          >
            <MemberPicker
              open={memberOpen}
              onOpenChange={setMemberOpen}
              members={members}
              assigneeId={ItemHelpers.resolveAssigneeId(card) || null}
              assigneeIds={ItemHelpers.resolveAssigneeIds(card)}
              setAssigneeIds={(ids) =>
                onUpdateItem?.(card.id, {
                  assigneeIds: ids,
                  assigneeId: ids[0] ?? null,
                })
              }
              isMulti={true}
              isReadOnly={isReadOnly}
            >
              {resolvedAssignees.length > 1 ? (
                <button
                  type="button"
                  disabled={isReadOnly}
                  aria-label={`Assignees (${resolvedAssignees.length})`}
                  className="relative cursor-pointer hover:opacity-90 focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none transition-opacity rounded-full shrink-0"
                  title={`${resolvedAssignees.length} assignees`}
                >
                  <AvatarStack
                    users={resolvedAssignees}
                    size="sm"
                    max={2}
                    className="[&_[data-slot=avatar]]:ring-card [&>span]:ring-card"
                  />
                </button>
              ) : resolvedAssignees.length === 1 ? (
                <button
                  type="button"
                  disabled={isReadOnly}
                  aria-label={`Assignee: ${resolvedAssignees[0].name || 'Assignee'}`}
                  className="relative size-5 rounded-full border border-border overflow-hidden flex items-center justify-center shrink-0 cursor-pointer hover:ring-1 hover:ring-ring focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none transition-colors"
                  title={resolvedAssignees[0].name || 'Assignee'}
                >
                  <Avatar className="size-full shrink-0">
                    <AvatarImage src={resolvedAssignees[0].avatar || undefined} />
                    <AvatarFallback className="text-9 font-medium bg-muted text-foreground">
                      {(resolvedAssignees[0].name || 'U').charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isReadOnly}
                  aria-label="Assign member"
                  className="relative size-5 rounded-full bg-transparent hover:bg-muted text-muted-foreground hover:text-foreground flex items-center justify-center cursor-pointer transition-colors sm:opacity-0 sm:group-hover:opacity-100 [@media(hover:none)]:opacity-100 focus-visible:opacity-100 focus-visible:ring-1 focus-visible:ring-ring outline-none before:absolute before:-inset-1.5 [@media(pointer:fine)]:before:hidden"
                  title="Assign member"
                >
                  <User className="size-3 shrink-0" />
                </button>
              )}
            </MemberPicker>
          </div>
        )}
      </div>
    </div>
  );
});

const DISABLE_LAYOUT_ANIMATION: AnimateLayoutChanges = () => false;

const DND_MEASURING_CONFIG = {
  droppable: {
    strategy: MeasuringStrategy.BeforeDragging,
  },
};

const DND_AUTO_SCROLL_CONFIG: AutoScrollOptions = {
  threshold: { x: 0.15, y: 0.15 },
  acceleration: 10,
};

const DROP_ANIMATION_CONFIG: DropAnimation = {
  sideEffects: defaultDropAnimationSideEffects({
    styles: {
      active: {
        opacity: '0.35',
      },
    },
  }),
};

function DropInsertionLine({ position }: { position: 'top' | 'bottom' }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute inset-x-1 z-20 flex items-center',
        position === 'top' ? '-top-1.5' : '-bottom-1.5',
      )}
    >
      <span className="size-1.5 -ml-0.5 rounded-full bg-primary shrink-0" />
      <span className="h-0.5 flex-1 rounded-full bg-primary" />
    </div>
  );
}

export const Card = React.memo(function Card({
  sortableId,
  columnId,
  laneId,
  isVirtualized = false,
  dropPosition = null,
  ...cardUIProps
}: CardProps & {
  sortableId?: string;
  columnId?: string;
  laneId?: string;
  isVirtualized?: boolean;
  dropPosition?: 'top' | 'bottom' | null;
}) {
  const { card, isReadOnly } = cardUIProps;
  const sortableData = useMemo(
    () => ({
      type: 'Item' as const,
      item: card,
      columnId,
      laneId,
    }),
    [card, columnId, laneId],
  );
  const {
    attributes,
    listeners,
    setNodeRef,
    isDragging,
  } = useSortable({
    id: sortableId || card.id,
    data: sortableData,
    disabled: isReadOnly,
    animateLayoutChanges: DISABLE_LAYOUT_ANIMATION,
  });

  // DropInsertionLine renders the exact drop target without shifting cards via CSS transforms,
  // avoiding layout/composite thrashing across both virtualized and non-virtualized columns.
  return (
    <div
      ref={setNodeRef}
      className={cn(
        'relative',
        !isReadOnly && (isDragging ? 'cursor-grabbing' : 'cursor-grab'),
      )}
      {...attributes}
      {...listeners}
    >
      {dropPosition && !isDragging && <DropInsertionLine position={dropPosition} />}
      <CardUI {...cardUIProps} isDragging={isDragging} />
    </div>
  );
});

// ── Scroll Activity Helper (Zero Re-Render DOM Attribute) ───────────────────

function useScrollActivityAttribute(timeoutMs = 700) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const targetRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  return useCallback(
    (e: React.UIEvent<HTMLElement>) => {
      if (e.target !== e.currentTarget) return;
      const el = e.currentTarget;
      targetRef.current = el;
      if (el.dataset.scrolling !== 'true') {
        el.dataset.scrolling = 'true';
      }
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        if (targetRef.current) {
          delete targetRef.current.dataset.scrolling;
        }
      }, timeoutMs);
    },
    [timeoutMs],
  );
}

// ── Column Component ────────────────────────────────────────────────────────

export const Column = React.memo(function Column({
  column,
  cards,
  columns = EMPTY_ARRAY,
  projectStates,
  displayOptions,
  labelMap,
  currentUserId,
  currentUserAvatar,
  members = EMPTY_ARRAY,
  droppableId,
  laneId,
  subGroupBy,
  onAddItem,
  onEditItem,
  onDeleteItem,
  onDuplicateItem,
  onMoveItem,
  onUpdateItem,
  isReadOnly = false,
  selectedIds = EMPTY_ARRAY,
  onToggleSelect,
  isDropTarget = false,
  activeDropIndicator = null,
}: ColumnProps & {
  isDropTarget?: boolean;
  activeDropIndicator?: DropIndicator | null;
}) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [quickTitle, setQuickTitle] = useState('');
  const [isQuickAdding, setIsQuickAdding] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const columnId = resolveColumnId(column);
  const columnColor = resolveColumnColor(column);

  const effectiveDroppableId = droppableId || columnId;
  const droppableData = useMemo(
    () => ({
      type: 'Column' as const,
      column,
      laneId,
      subGroupBy,
    }),
    [column, laneId, subGroupBy],
  );
  const { setNodeRef, isOver } = useDroppable({
    id: effectiveDroppableId,
    data: droppableData,
  });

  const cardIds = useMemo(
    () => cards.map((c) => encodeCompositeCardId(effectiveDroppableId, c.id)),
    [cards, effectiveDroppableId],
  );
  const selectedIdsSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const cardListRef = useRef<HTMLDivElement>(null);
  const isVirtualized = cards.length > 25;
  const getItemKey = useCallback(
    (index: number) => cards[index]?.id ?? index,
    [cards],
  );
  const cardVirtualizer = useVirtualizer({
    count: cards.length,
    getScrollElement: () => cardListRef.current,
    getItemKey,
    estimateSize: () => 136,
    overscan: 8,
    enabled: isVirtualized,
  });

  useEffect(() => {
    if (isQuickAdding && inputRef.current) {
      inputRef.current.scrollIntoView({ block: 'nearest' });
      inputRef.current.focus();
    }
  }, [isQuickAdding]);

  const handleQuickAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim() || !onAddItem) return;
    onAddItem(
      columnId,
      quickTitle.trim(),
      laneId && subGroupBy && subGroupBy !== 'none'
        ? { subGroupBy, laneId }
        : undefined
    );
    setQuickTitle('');
    setIsQuickAdding(false);
  };

  const handleColumnScroll = useScrollActivityAttribute();
  const isHighlightedColumn = isDropTarget || isOver;

  // Collapsed Vertical Column Strip (Plane-style, e.g. "In Progress 2")
  if (isCollapsed) {
    return (
      <div
        ref={setNodeRef}
        onClick={() => setIsCollapsed(false)}
        className={cn(
          'flex flex-col items-center py-3 w-11 shrink-0 rounded-md bg-muted/40 dark:bg-muted/15 transition-colors cursor-pointer hover:bg-muted/60 h-full min-h-0 select-none',
          laneId && 'min-h-[260px]',
          isHighlightedColumn && 'ring-1 ring-inset ring-primary/35 bg-primary/[0.04]'
        )}
      >
        <div className="shrink-0 mb-2">
          <StatusIcon
            id={columnId}
            title={column.title || column.name}
            group={column.group}
            color={columnColor}
            className="size-4 shrink-0"
          />
        </div>

        <div className="flex-1 relative w-full flex items-center justify-center my-3 select-none overflow-hidden">
          <span className="text-xs font-semibold text-foreground tracking-tight flex items-center gap-1.5 whitespace-nowrap rotate-90 select-none">
            <span className="max-w-[160px] truncate">{column.title || column.name}</span>
            <span className="font-mono text-11 text-foreground tabular-nums">
              {cards.length}
            </span>
          </span>
        </div>

        <div
          className="flex flex-col items-center gap-1.5 mt-auto pt-2 shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          <Button
            variant="ghost"
            size="icon"
            aria-label="Expand column"
            className="size-7 text-foreground cursor-pointer rounded-md hover:bg-background/80 transition-colors relative before:absolute before:-inset-2 [@media(pointer:fine)]:before:hidden"
            onClick={() => setIsCollapsed(false)}
            title="Expand column"
          >
            <ExpandColumnIcon className="size-3.5 shrink-0" />
          </Button>

          {!isReadOnly && onAddItem && (
            <Button
              variant="ghost"
              size="icon"
              aria-label="Add work item"
              className="size-7 text-foreground cursor-pointer rounded-md hover:bg-background/80 transition-colors relative before:absolute before:-inset-2 [@media(pointer:fine)]:before:hidden"
              onClick={() => {
                setIsCollapsed(false);
                setIsQuickAdding(true);
              }}
              title="Add work item"
            >
              <Plus className="size-3.5 shrink-0" />
            </Button>
          )}
        </div>
      </div>
    );
  }

  // Expanded Column
  return (
    <div
      ref={setNodeRef}
      className={cn(
        'kanban-column flex flex-col w-[min(320px,calc(100vw-2rem))] shrink-0 h-full min-h-0 rounded-md bg-muted/40 dark:bg-muted/15 transition-colors overflow-hidden',
        laneId && 'min-h-[260px] max-h-[70vh]',
        isHighlightedColumn && 'ring-1 ring-inset ring-primary/35 bg-primary/[0.04]'
      )}
    >
      {/* Column Header */}
      <div className="flex items-center justify-between px-3 py-2.5 shrink-0 select-none">
        <div className="flex items-center gap-2 min-w-0">
          <StatusIcon
            id={columnId}
            title={column.title || column.name}
            group={column.group}
            color={columnColor}
            className="size-4 shrink-0"
          />
          <h2 className="text-xs font-semibold text-foreground truncate">
            {column.title || column.name}
          </h2>
          <span className="text-xs font-normal text-foreground ml-0.5 tabular-nums">
            {cards.length}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Collapse column"
            className="size-6 text-foreground hover:bg-muted cursor-pointer transition-colors rounded-md relative before:absolute before:-inset-2 [@media(pointer:fine)]:before:hidden"
            onClick={() => setIsCollapsed(true)}
            title="Collapse column"
          >
            <CollapseColumnIcon className="size-3.5 shrink-0" />
          </Button>

          {!isReadOnly && onAddItem && (
            <Button
              variant="ghost"
              size="icon"
              aria-label="Add work item"
              className="size-6 text-foreground hover:bg-muted cursor-pointer transition-colors rounded-md relative before:absolute before:-inset-2 [@media(pointer:fine)]:before:hidden"
              onClick={() => setIsQuickAdding(true)}
              title="Add work item"
            >
              <Plus className="size-3.5 shrink-0" />
            </Button>
          )}
        </div>
      </div>

      {/* Cards List */}
      <div
        ref={cardListRef}
        onScroll={handleColumnScroll}
        className={cn(
          "flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-2 pb-2 kanban-scrollbar kanban-column-scroll [overflow-anchor:none]",
          !isVirtualized && "space-y-2.5"
        )}
      >
        <SortableContext items={cardIds} strategy={verticalListSortingStrategy}>
          {isVirtualized ? (
            <div
              style={{
                height: `${cardVirtualizer.getTotalSize()}px`,
                width: '100%',
                position: 'relative',
              }}
            >
              {cardVirtualizer.getVirtualItems().map((virtualRow) => {
                const card = cards[virtualRow.index];
                if (!card) return null;
                const compositeId = encodeCompositeCardId(effectiveDroppableId, card.id);
                const cardDropPosition =
                  activeDropIndicator?.overItemId === card.id &&
                  activeDropIndicator.position !== 'column'
                    ? activeDropIndicator.position
                    : null;
                return (
                  <div
                    key={compositeId}
                    ref={(el) => cardVirtualizer.measureElement(el)}
                    data-index={virtualRow.index}
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      transform: `translateY(${virtualRow.start}px)`,
                      paddingBottom: '10px',
                    }}
                  >
                    <Card
                      card={card}
                      sortableId={compositeId}
                      columnId={columnId}
                      laneId={laneId}
                      isVirtualized={true}
                      dropPosition={cardDropPosition}
                      columns={columns}
                      projectStates={projectStates}
                      displayOptions={displayOptions}
                      labelMap={labelMap}
                      currentUserId={currentUserId}
                      currentUserAvatar={currentUserAvatar}
                      members={members}
                      onEdit={onEditItem}
                      onDuplicate={onDuplicateItem}
                      onDelete={onDeleteItem}
                      onMoveItem={onMoveItem}
                      onUpdateItem={onUpdateItem}
                      isReadOnly={isReadOnly}
                      isSelected={selectedIdsSet.has(card.id)}
                      onToggleSelect={onToggleSelect}
                    />
                  </div>
                );
              })}
            </div>
          ) : (
            cards.map((card) => {
              const compositeId = encodeCompositeCardId(effectiveDroppableId, card.id);
              const cardDropPosition =
                activeDropIndicator?.overItemId === card.id &&
                activeDropIndicator.position !== 'column'
                  ? activeDropIndicator.position
                  : null;
              return (
                <Card
                  key={compositeId}
                  card={card}
                  sortableId={compositeId}
                  columnId={columnId}
                  laneId={laneId}
                  isVirtualized={false}
                  dropPosition={cardDropPosition}
                  columns={columns}
                  projectStates={projectStates}
                  displayOptions={displayOptions}
                  labelMap={labelMap}
                  currentUserId={currentUserId}
                  currentUserAvatar={currentUserAvatar}
                  members={members}
                  onEdit={onEditItem}
                  onDuplicate={onDuplicateItem}
                  onDelete={onDeleteItem}
                  onMoveItem={onMoveItem}
                  onUpdateItem={onUpdateItem}
                  isReadOnly={isReadOnly}
                  isSelected={selectedIdsSet.has(card.id)}
                  onToggleSelect={onToggleSelect}
                />
              );
            })
          )}
        </SortableContext>

        {isQuickAdding ? (
          <form onSubmit={handleQuickAddSubmit} className="p-3 bg-card rounded-md border border-border shadow-none space-y-2.5 mt-2.5">
            <input
              ref={inputRef}
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setIsQuickAdding(false);
                  setQuickTitle('');
                }
              }}
              placeholder="What needs to be done?"
              aria-label="What needs to be done?"
              className="w-full text-13 bg-transparent border-none p-0 outline-none placeholder:text-muted-foreground text-foreground"
            />
            <div className="flex items-center justify-end gap-1.5 pt-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-6 text-11 px-2 text-foreground hover:bg-muted rounded-md"
                onClick={() => setIsQuickAdding(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                className="h-6 text-11 px-2.5 rounded-md"
                disabled={!quickTitle.trim()}
              >
                Add
              </Button>
            </div>
          </form>
        ) : (
          !isReadOnly && onAddItem && (
            <button
              type="button"
              onClick={() => setIsQuickAdding(true)}
              className="flex items-center gap-1.5 px-3 py-2 text-13 text-foreground hover:bg-muted/60 cursor-pointer rounded-md transition-colors w-full text-left font-normal"
            >
              <Plus className="size-3.5 shrink-0" />
              <span>New work item</span>
            </button>
          )
        )}
      </div>
    </div>
  );
});

// ── BoardView Component ─────────────────────────────────────────────────────

export const BoardView = React.memo(function BoardView({
  items: propItems = EMPTY_ARRAY,
  itemsByColumnId: propItemsByColumnId,
  columns,
  projectStates,
  displayOptions,
  labelMap,
  currentUserId,
  currentUserAvatar,
  members = EMPTY_ARRAY,
  onAddItem,
  onEditItem,
  onDeleteItem,
  onDuplicateItem,
  onMoveItem,
  onReorderItem,
  onUpdateItem,
  isReadOnly = false,
  selectedIds = EMPTY_ARRAY,
  onToggleSelect,
}: BoardViewProps) {
  const items = useMemo(() => {
    const showChildren = displayOptions?.showChildWorkItems ?? false;
    return showChildren ? propItems : propItems.filter((it) => !ItemHelpers.isChildItem(it));
  }, [propItems, displayOptions?.showChildWorkItems]);
  const itemsByColumnId = propItemsByColumnId;
  const subGroupBy = displayOptions?.subGroupBy || 'none';
  const VALID_SWIMLANE_OPTIONS = ['priority', 'assignee', 'labels', 'createdBy'] as const;
  const isSwimlanesActive = Boolean(
    subGroupBy &&
    subGroupBy !== 'none' &&
    VALID_SWIMLANE_OPTIONS.includes(subGroupBy as typeof VALID_SWIMLANE_OPTIONS[number]) &&
    subGroupBy !== displayOptions?.groupBy
  );

  const [collapsedLanes, setCollapsedLanes] = useState<Record<string, boolean>>({});

  const toggleLaneCollapse = (laneId: string) => {
    setCollapsedLanes((prev) => ({ ...prev, [laneId]: !prev[laneId] }));
  };

  const swimlanes = useMemo<Array<SwimlaneDef & { itemsByColumn: Map<string, Item[]>; count: number; completedCount: number }>>(() => {
    if (!isSwimlanesActive) return [];

    let defs: SwimlaneDef[] = [];
    if (subGroupBy === 'priority') {
      defs = [
        { id: 'urgent', title: 'Urgent', color: PRIORITY_THEME_COLORS.urgent },
        { id: 'high', title: 'High', color: PRIORITY_THEME_COLORS.high },
        { id: 'medium', title: 'Medium', color: PRIORITY_THEME_COLORS.medium },
        { id: 'low', title: 'Low', color: PRIORITY_THEME_COLORS.low },
        { id: 'none', title: 'No Priority', color: PRIORITY_THEME_COLORS.none },
      ];
    } else if (subGroupBy === 'assignee') {
      const memberLanes: SwimlaneDef[] = (members || []).map((m: unknown, idx: number) => {
        const mem = m as { userId?: string; id?: string; name?: string; avatar?: string; user?: { id?: string; name?: string; avatar?: string } };
        const userId = MemberHelpers.resolveUserId(mem, `member-${idx}`);
        const name = MemberHelpers.resolveDisplayName(mem, 'Member');
        const avatar = MemberHelpers.resolveAvatar(mem);
        return {
          id: userId,
          title: name,
          color: GROUP_DEFAULT_COLORS.assignee,
          icon: (
            <Avatar className="size-4 shrink-0">
              <AvatarImage src={avatar || undefined} />
              <AvatarFallback className="text-9">{name.charAt(0).toUpperCase()}</AvatarFallback>
            </Avatar>
          ),
        };
      });
      defs = [
        ...memberLanes,
        {
          id: '__unassigned__',
          title: 'Unassigned',
          color: GROUP_DEFAULT_COLORS.unassigned,
          icon: <User className="size-3.5 text-foreground shrink-0" />,
        },
      ];
    } else if (subGroupBy === 'labels') {
      const allLabels = new Set<string>();
      items.forEach((t: Item) => {
        if (Array.isArray(t.labels)) {
          t.labels.forEach((lbl: string | { id?: string; name?: string }) => {
            const str = typeof lbl === 'string' ? lbl : lbl?.name || lbl?.id;
            if (str) allLabels.add(str);
          });
        }
      });
      const labelLanes: SwimlaneDef[] = Array.from(allLabels).map((lbl) => {
        const meta = labelMap?.get(lbl);
        return {
          id: lbl,
          title: meta?.name || lbl,
          color: meta?.color || GROUP_DEFAULT_COLORS.label,
          icon: <Tag className="size-3.5 text-foreground shrink-0" />,
        };
      });
      defs = [
        ...labelLanes,
        {
          id: '__no_label__',
          title: 'No Label',
          color: GROUP_DEFAULT_COLORS.noLabel,
          icon: <Tag className="size-3.5 text-foreground shrink-0" />,
        },
      ];
    } else if (subGroupBy === 'createdBy') {
      const authorLanes: SwimlaneDef[] = (members || []).map((m: unknown, idx: number) => {
        const mem = m as { userId?: string; id?: string; name?: string; avatar?: string; user?: { id?: string; name?: string; avatar?: string } };
        const userId = MemberHelpers.resolveUserId(mem, `member-${idx}`);
        const name = MemberHelpers.resolveDisplayName(mem, 'Member');
        const avatar = MemberHelpers.resolveAvatar(mem);
        return {
          id: userId,
          title: name,
          color: GROUP_DEFAULT_COLORS.assignee,
          icon: (
            <Avatar className="size-4 shrink-0">
              <AvatarImage src={avatar || undefined} />
              <AvatarFallback className="text-9">{name.charAt(0).toUpperCase()}</AvatarFallback>
            </Avatar>
          ),
        };
      });
      defs = [
        ...authorLanes,
        {
          id: '__unknown_author__',
          title: 'Unknown Author',
          color: GROUP_DEFAULT_COLORS.unassigned,
          icon: <User className="size-3.5 text-foreground shrink-0" />,
        },
      ];
    } else {
      return [];
    }

    const columnIds = columns.map((c) => resolveColumnId(c));
    const statePool = projectStates || columns;

    // Single O(N) pass bucketing items into lanes instead of O(L * N)
    const laneAccumulators = new Map<
      string,
      {
        lane: SwimlaneDef;
        itemsByColumn: Map<string, Item[]>;
        seenIds: Set<string>;
        count: number;
        completedCount: number;
      }
    >();

    for (const lane of defs) {
      const laneMap = new Map<string, Item[]>();
      for (const cid of columnIds) {
        laneMap.set(cid, []);
      }
      laneAccumulators.set(lane.id, {
        lane,
        itemsByColumn: laneMap,
        seenIds: new Set<string>(),
        count: 0,
        completedCount: 0,
      });
    }

    for (const t of items) {
      const itemLaneIds = getItemBucketKeys(t, subGroupBy, labelMap);
      const colKeys = getItemBucketKeys(t, displayOptions?.groupBy, labelMap);
      const isDone = ItemHelpers.isCompleted(t, statePool);

      for (const laneId of itemLaneIds) {
        const acc = laneAccumulators.get(laneId);
        if (!acc) continue;

        if (!acc.seenIds.has(t.id)) {
          acc.seenIds.add(t.id);
          acc.count++;
          if (isDone) acc.completedCount++;
        }

        for (const colKey of colKeys) {
          const colId = colKey || t.columnId || columnIds[0] || 'backlog';
          const list = acc.itemsByColumn.get(colId);
          if (list) {
            list.push(t);
          } else {
            acc.itemsByColumn.set(colId, [t]);
          }
        }
      }
    }

    const result = defs.map((lane) => {
      const acc = laneAccumulators.get(lane.id)!;
      return {
        ...lane,
        itemsByColumn: acc.itemsByColumn,
        count: acc.count,
        completedCount: acc.completedCount,
      };
    });

    if (displayOptions?.showEmptyGroups === false) {
      const filtered = result.filter((l) => l.count > 0);
      return filtered.length > 0 ? filtered : result;
    }

    return result;
  }, [isSwimlanesActive, subGroupBy, members, columns, projectStates, items, labelMap, displayOptions?.showEmptyGroups, displayOptions?.groupBy]);

  const { state: kanbanState, actions: kanbanActions } = useKanban({
    items,
    columns,
    itemsByColumnId,
    groupBy: displayOptions?.groupBy,
    onMoveItem,
    onReorderItem,
    isReadOnly,
    subGroupBy,
  });

  const { itemsByColumn, activeItem, activeCardWidth, dropIndicator, sensors, collisionDetection } = kanbanState;
  const { dragStart, dragOver, dragEnd, dragCancel } = kanbanActions;

  const visibleColumns = useMemo(() => {
    if (displayOptions?.showEmptyGroups === false) {
      const nonEmpty = columns.filter((col) => {
        const colId = resolveColumnId(col);
        const colCards = (itemsByColumnId ? itemsByColumnId.get(colId) : itemsByColumn.get(colId)) || [];
        return colCards.length > 0;
      });
      return nonEmpty.length > 0 ? nonEmpty : columns;
    }
    return columns;
  }, [columns, itemsByColumn, itemsByColumnId, displayOptions?.showEmptyGroups]);

  const handleBoardScroll = useScrollActivityAttribute();
  const handleSwimlaneScroll = useScrollActivityAttribute();

  const [isMounted, setIsMounted] = useState(false);
  useEffect(() => {
    setIsMounted(true);
  }, []);

  return (
    <div
      onScroll={handleBoardScroll}
      className={cn(
        "flex-1 h-full min-h-0 overflow-x-auto px-2 pt-2 pb-1.5 sm:px-2.5 sm:pt-2.5 sm:pb-1.5 min-w-0 bg-background kanban-scrollbar kanban-board-scroll select-none",
        isSwimlanesActive ? "overflow-y-auto" : "overflow-y-hidden"
      )}
    >
      <DndContext
        sensors={sensors}
        collisionDetection={collisionDetection}
        measuring={DND_MEASURING_CONFIG}
        autoScroll={DND_AUTO_SCROLL_CONFIG}
        onDragStart={dragStart}
        onDragOver={dragOver}
        onDragEnd={dragEnd}
        onDragCancel={dragCancel}
      >
        {isSwimlanesActive && swimlanes.length > 0 ? (
          <div className="space-y-3 pb-3 min-w-max">
            {swimlanes.map((lane) => {
              const isCollapsed = Boolean(collapsedLanes[lane.id]);
              return (
                <div
                  key={lane.id}
                  className="rounded-md border border-border bg-card/40 overflow-hidden shadow-none"
                >
                  {/* Swimlane Header */}
                  <div
                    role="button"
                    tabIndex={0}
                    aria-expanded={!isCollapsed}
                    aria-label={`Toggle ${lane.title} swimlane`}
                    onClick={() => toggleLaneCollapse(lane.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleLaneCollapse(lane.id);
                      }
                    }}
                    className="flex items-center justify-between px-3.5 py-2 bg-muted/60 hover:bg-muted cursor-pointer select-none transition-colors border-b border-border"
                  >
                    <div className="flex items-center gap-2">
                      <ChevronDown
                        className={cn(
                          'size-4 text-foreground transition-transform duration-150',
                          isCollapsed && '-rotate-90'
                        )}
                      />
                      {lane.icon ? (
                        lane.icon
                      ) : (
                        <span
                          className="size-2 rounded-full shrink-0"
                          style={{ backgroundColor: lane.color || GROUP_DEFAULT_COLORS.unknown }}
                        />
                      )}
                      <span className="text-xs font-semibold text-foreground">
                        {lane.title}
                      </span>
                      <span className="font-mono text-10 font-medium text-foreground bg-muted px-1.5 py-0.2 rounded-md tabular-nums">
                        {lane.count}
                      </span>
                      {lane.count > 0 && lane.completedCount > 0 && (
                        <span className="text-10 text-foreground font-medium flex items-center gap-1">
                          <span>•</span>
                          <span>{Math.round((lane.completedCount / lane.count) * 100)}% done</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Swimlane Columns Grid */}
                  {!isCollapsed && (
                    <div
                      onScroll={handleSwimlaneScroll}
                      className="flex items-stretch gap-3 p-2.5 overflow-x-auto min-w-max pb-2 kanban-scrollbar kanban-swimlane-scroll"
                    >
                      {visibleColumns.map((col) => {
                        const colId = resolveColumnId(col);
                        const columnCards = lane.itemsByColumn.get(colId) || EMPTY_ARRAY;
                        const isDropTarget =
                          dropIndicator?.columnId === colId &&
                          dropIndicator?.laneId === lane.id;
                        return (
                          <Column
                            key={encodeSwimlaneColumnId(lane.id, colId)}
                            column={col}
                            cards={columnCards}
                            columns={columns}
                            projectStates={projectStates || columns}
                            droppableId={encodeSwimlaneColumnId(lane.id, colId)}
                            laneId={lane.id}
                            subGroupBy={subGroupBy}
                            displayOptions={displayOptions}
                            labelMap={labelMap}
                            currentUserId={currentUserId}
                            currentUserAvatar={currentUserAvatar}
                            members={members}
                            onAddItem={onAddItem}
                            onEditItem={onEditItem}
                            onDeleteItem={onDeleteItem}
                            onDuplicateItem={onDuplicateItem}
                            onMoveItem={onMoveItem}
                            onUpdateItem={onUpdateItem}
                            isReadOnly={isReadOnly}
                            selectedIds={selectedIds}
                            onToggleSelect={onToggleSelect}
                            isDropTarget={isDropTarget}
                            activeDropIndicator={isDropTarget ? dropIndicator : null}
                          />
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex h-full min-h-0 items-stretch gap-3 min-w-max">
            {visibleColumns.map((col) => {
              const colId = resolveColumnId(col);
              const columnCards = (itemsByColumnId ? itemsByColumnId.get(colId) : itemsByColumn.get(colId)) || EMPTY_ARRAY;
              const isDropTarget = dropIndicator?.columnId === colId && !dropIndicator?.laneId;
              return (
                <Column
                  key={colId}
                  column={col}
                  cards={columnCards}
                  columns={columns}
                  projectStates={projectStates || columns}
                  displayOptions={displayOptions}
                  labelMap={labelMap}
                  currentUserId={currentUserId}
                  currentUserAvatar={currentUserAvatar}
                  members={members}
                  onAddItem={onAddItem}
                  onEditItem={onEditItem}
                  onDeleteItem={onDeleteItem}
                  onDuplicateItem={onDuplicateItem}
                  onMoveItem={onMoveItem}
                  onUpdateItem={onUpdateItem}
                  isReadOnly={isReadOnly}
                  selectedIds={selectedIds}
                  onToggleSelect={onToggleSelect}
                  isDropTarget={isDropTarget}
                  activeDropIndicator={isDropTarget ? dropIndicator : null}
                />
              );
            })}
          </div>
        )}

        {isMounted &&
          createPortal(
            <DragOverlay dropAnimation={null}>
              {activeItem ? (
                <div
                  style={activeCardWidth ? { width: `${activeCardWidth}px` } : undefined}
                  className={cn(
                    'cursor-grabbing shadow-overlay ring-1 ring-primary/30 rounded-md bg-card border border-border px-3 py-2.5 pointer-events-none',
                    !activeCardWidth && 'w-[min(304px,calc(100vw-3rem))]',
                  )}
                >
                  {activeItem.identifier && (
                    <div className="font-mono text-11 text-muted-foreground tabular-nums mb-1">
                      {activeItem.identifier}
                    </div>
                  )}
                  <div className="text-13 font-medium text-foreground line-clamp-2 leading-snug">
                    {activeItem.title}
                  </div>
                </div>
              ) : null}
            </DragOverlay>,
            document.body
          )}
      </DndContext>
    </div>
  );
});

export default BoardView;
