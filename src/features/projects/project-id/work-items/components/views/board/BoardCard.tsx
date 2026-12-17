'use client';

import React, { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSortable, type AnimateLayoutChanges } from '@dnd-kit/sortable';
import {
  CheckSquare,
  Copy,
  Link2,
  MoreHorizontal,
  Paperclip,
  Tag,
  Trash2,
  User,
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/components/ui/avatar';
import { Button } from '@/shared/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { StatusIcon } from '@/shared/components/icons';
import { cn } from '@/shared/lib/utils';
import { useCard } from '@/features/projects/project-id/work-items/hooks/use-view';
import { prefetchWorkItemDetail } from '@/features/projects/project-id/work-items/hooks/use-query';
import { PriorityPicker } from '@/features/projects/project-id/work-items/components/pickers/PriorityPicker';
import { RangeDatePicker } from '@/features/projects/project-id/work-items/components/pickers/DatePicker';
import { MemberPicker, AvatarStack } from '@/features/projects/project-id/work-items/components/pickers/MemberPicker';
import { LabelPicker } from '@/features/projects/project-id/work-items/components/pickers/LabelPicker';
import {
  EMPTY_ARRAY,
  GROUP_DEFAULT_COLORS,
  ItemHelpers,
  resolveColumnId,
} from '@/features/projects/project-id/work-items/utils/item';
import type {
  CardProps,
  Item,
  Priority,
} from '@/features/projects/project-id/work-items/types/item.types';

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

  const resolvedAssignees = useMemo(
    () => ItemHelpers.resolveAssignees(card, members),
    [card, members],
  );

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

  const { dates, counts, labels } = state;
  const { duplicate, remove, edit } = actions;

  const itemMeta = useMemo(
    () =>
      ItemHelpers.resolveItemMeta(
        card,
        columns,
        projectStates,
        !displayOptions?.groupBy || displayOptions.groupBy === 'state'
          ? columns.find((c) => resolveColumnId(c) === card.columnId)
          : undefined,
      ),
    [card, columns, projectStates, displayOptions?.groupBy],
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
  const formattedDateRange =
    ItemHelpers.formatDateRange(card.startDate, card.dueDate) ||
    (displayOptions?.properties?.startDate && card.startDate
      ? ItemHelpers.formatDate(card.startDate)
      : '');
  const isOverdue = dates.isOverdue;

  const childWorkItems = card.childWorkItems ?? rawCard.subItems ?? rawCard.children ?? [];
  const childWorkItemTotal = childWorkItems.length;
  const childWorkItemDone = childWorkItems.filter((st: unknown) => {
    const s = st as {
      completed?: boolean;
      stateGroup?: string;
      state?: { group?: string };
      columnId?: string;
    };
    return ItemHelpers.isCompleted(s, statePool);
  }).length;

  const showSubItems =
    displayOptions?.properties?.childWorkItemCount !== false && childWorkItemTotal > 0;
  const showAttachments =
    Boolean(displayOptions?.properties?.attachmentCount) && counts.attachments > 0;
  const totalLinkAndRelCount =
    linksCount + (Array.isArray(card.relations) ? card.relations.length : 0);
  const showLinks = Boolean(displayOptions?.properties?.link) && totalLinkAndRelCount > 0;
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
        isSelected && 'bg-primary/10 ring-1 ring-inset ring-primary/30 border-primary/30',
      )}
    >
      <div className="flex items-center justify-between gap-1.5 min-w-0">
        <div
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          className="flex items-center gap-1.5 min-w-0 overflow-hidden"
        >
          {resolvedIdentifier && displayOptions?.properties?.id !== false && (
            <span className="font-mono text-11 font-medium text-muted-foreground tracking-tight shrink-0 tabular-nums">
              {resolvedIdentifier}
            </span>
          )}
        </div>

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

      <p
        className={cn(
          'mt-1.5 text-13 font-medium text-foreground leading-snug line-clamp-2 select-text',
          isCancelled && 'line-through text-muted-foreground',
          isDone && !isCancelled && 'text-muted-foreground',
        )}
      >
        {card.title}
      </p>

      <div className="mt-2.5 flex items-end justify-between gap-2 min-w-0">
        <div className="flex items-center gap-1.5 flex-wrap min-w-0 flex-1">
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

          {displayOptions?.properties?.priority !== false && (
            <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
              <PriorityPicker
                open={priorityOpen}
                onOpenChange={setPriorityOpen}
                priority={priorityKey}
                setPriority={(p) => onUpdateItem?.(card.id, { priority: p })}
                isReadOnly={isReadOnly}
                actionBtnClass="h-6 px-2 gap-1.5 text-11 font-medium border border-border bg-background hover:bg-muted text-foreground rounded-sm shadow-none inline-flex items-center justify-center cursor-pointer shrink-0"
              />
            </div>
          )}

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
                    : 'text-foreground',
                )}
              />
            </div>
          )}

          {displayOptions?.properties?.labels !== false && (labels.length > 0 || !isReadOnly) && (
            <div
              className={cn(
                'inline-flex items-center gap-1.5 shrink-0',
                labels.length === 0 &&
                  'opacity-0 group-hover:opacity-100 [@media(hover:none)]:opacity-100 focus-within:opacity-100 transition-opacity',
              )}
              onClick={(e) => e.stopPropagation()}
            >
              <LabelPicker
                projectId={card.spaceId}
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
                  <Button
                    type="button"
                    disabled={isReadOnly}
                    variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent justify-start inline-flex items-center gap-1.5 cursor-pointer outline-none"
                    title="Edit labels"
                  >
                    {labels
                      .slice(0, 2)
                      .map((lbl: { id?: string; name?: string; color?: string; title?: string }) => {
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
                      <span className="inline-flex items-center h-6 px-1.5 rounded-sm border border-border bg-background text-11 font-mono text-muted-foreground shrink-0 tabular-nums">
                        +{labels.length - 2}
                      </span>
                    )}
                  </Button>
                ) : undefined}
              </LabelPicker>
            </div>
          )}

          {showSubItems && (
            <div
              className="inline-flex items-center gap-1 px-1 h-5 text-11 text-muted-foreground shrink-0"
              title={`${childWorkItemDone}/${childWorkItemTotal} sub-items`}
            >
              <CheckSquare className="size-3 shrink-0" />
              <span className="tabular-nums font-mono text-11">
                {childWorkItemDone}/{childWorkItemTotal}
              </span>
            </div>
          )}

          {showAttachments && (
            <div
              className="inline-flex items-center gap-1 px-1 h-5 text-11 text-muted-foreground shrink-0"
              title={`${counts.attachments} attachments`}
            >
              <Paperclip className="size-3 shrink-0" />
              <span className="tabular-nums font-mono text-11">{counts.attachments}</span>
            </div>
          )}

          {showLinks && (
            <div
              className="inline-flex items-center gap-1 px-1 h-5 text-11 text-muted-foreground shrink-0"
              title={`${totalLinkAndRelCount} links / relations`}
            >
              <Link2 className="size-3 shrink-0" />
              <span className="tabular-nums font-mono text-11">{totalLinkAndRelCount}</span>
            </div>
          )}

          {displayOptions?.properties?.dueDate !== false && !formattedDateRange && !isReadOnly && (
            <div
              className="shrink-0 sm:opacity-0 sm:group-hover:opacity-100 [@media(hover:none)]:opacity-100 focus-within:opacity-100 transition-opacity"
              onClick={(e) => e.stopPropagation()}
            >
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

        {displayOptions?.properties?.assignee !== false &&
          (resolvedAssignees.length > 0 || !isReadOnly) && (
            <div onClick={(e) => e.stopPropagation()} className="shrink-0 ml-auto flex items-center">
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
                  <Button
                    type="button"
                    disabled={isReadOnly}
                    aria-label={`Assignees (${resolvedAssignees.length})`}
                    variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent relative cursor-pointer hover:opacity-90 focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none transition-opacity rounded-full shrink-0"
                    title={`${resolvedAssignees.length} assignees`}
                  >
                    <AvatarStack
                      users={resolvedAssignees}
                      size="sm"
                      max={2}
                      className="[&_[data-slot=avatar]]:ring-card [&>span]:ring-card"
                    />
                  </Button>
                ) : resolvedAssignees.length === 1 ? (
                  <Button
                    type="button"
                    disabled={isReadOnly}
                    aria-label={`Assignee: ${resolvedAssignees[0].name || 'Assignee'}`}
                    variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent relative size-5 rounded-full border border-border overflow-hidden flex items-center justify-center shrink-0 cursor-pointer hover:ring-1 hover:ring-ring focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none transition-colors"
                    title={resolvedAssignees[0].name || 'Assignee'}
                  >
                    <Avatar className="size-full shrink-0">
                      <AvatarImage src={resolvedAssignees[0].avatar || undefined} />
                      <AvatarFallback className="text-9 font-medium bg-muted text-foreground">
                        {(resolvedAssignees[0].name || 'U').charAt(0).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                  </Button>
                ) : (
                  <Button
                    type="button"
                    disabled={isReadOnly}
                    aria-label="Assign member"
                    variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent relative size-5 rounded-full bg-transparent hover:bg-muted text-muted-foreground hover:text-foreground flex items-center justify-center cursor-pointer transition-colors sm:opacity-0 sm:group-hover:opacity-100 [@media(hover:none)]:opacity-100 focus-visible:opacity-100 focus-visible:ring-1 focus-visible:ring-ring outline-none before:absolute before:-inset-1.5 [@media(pointer:fine)]:before:hidden"
                    title="Assign member"
                  >
                    <User className="size-3 shrink-0" />
                  </Button>
                )}
              </MemberPicker>
            </div>
          )}
      </div>
    </div>
  );
});

const DISABLE_LAYOUT_ANIMATION: AnimateLayoutChanges = () => false;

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
  const { attributes, listeners, setNodeRef, isDragging } = useSortable({
    id: sortableId || card.id,
    data: sortableData,
    disabled: isReadOnly,
    animateLayoutChanges: DISABLE_LAYOUT_ANIMATION,
  });

  return (
    <div
      ref={setNodeRef}
      data-virtualized={isVirtualized ? 'true' : undefined}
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
