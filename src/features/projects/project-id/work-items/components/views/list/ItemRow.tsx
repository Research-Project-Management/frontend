'use client';

import React, { useState, useMemo, memo } from 'react';
import {
  ChevronRight,
  CornerDownRight,
  Copy,
  Link2,
  Pencil,
  Trash2,
  MoreHorizontal,
  User,
  Paperclip,
  Tag,
} from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { StatusIcon } from '@/shared/components/icons';
import { cn } from '@/shared/lib/utils';
import {
  ItemHelpers,
  formatDateDisplay,
  EMPTY_ARRAY,
} from '@/features/projects/project-id/work-items/utils/item';
import { PriorityPicker } from '@/features/projects/project-id/work-items/components/pickers/PriorityPicker';
import { MemberPicker, AvatarStack } from '@/features/projects/project-id/work-items/components/pickers/MemberPicker';
import { RangeDatePicker } from '@/features/projects/project-id/work-items/components/pickers/DatePicker';
import { LabelPicker } from '@/features/projects/project-id/work-items/components/pickers/LabelPicker';
import { StatePicker } from '@/features/projects/project-id/work-items/components/pickers/StatePicker';
import { useCopyItemText } from '@/features/projects/project-id/work-items/hooks/use-work-item';
import type { Item, Priority, SubItem } from '@/features/projects/project-id/work-items/types/item.types';
import type { ItemRowProps } from '@/features/projects/project-id/work-items/types/item.types';
export const ItemRow = memo(function ItemRow({
  item,
  columns,
  projectStates,
  currentColumn,
  isSelected = false,
  onToggleSelect,
  onEditItem,
  onDuplicateItem,
  onDeleteItem,
  onMoveItem,
  onUpdateItem,
  displayOptions,
  members = EMPTY_ARRAY,
  labelMap,
  isDragging = false,
  isReadOnly = false,
  isChildrenExpanded = false,
  onToggleExpandChildren,
}: ItemRowProps) {
  // Popover state triggers for inline editing
  const [stateOpen, setStateOpen] = useState(false);
  const [priorityOpen, setPriorityOpen] = useState(false);
  const [assigneeOpen, setAssigneeOpen] = useState(false);
  const [dateOpen, setDateOpen] = useState(false);
  const [labelOpen, setLabelOpen] = useState(false);
  const copyItemText = useCopyItemText();
  // Property visibility flags from displayOptions
  const propsConfig = displayOptions?.properties;
  const showId = propsConfig?.id !== false;
  const showState = propsConfig?.state !== false;
  const showPriority = propsConfig?.priority !== false;
  const showStartDate = Boolean(propsConfig?.startDate) || (Boolean(item.startDate) && Boolean(item.dueDate));
  const showDueDate = propsConfig?.dueDate !== false;
  const showAssignee = propsConfig?.assignee !== false;
  const showAttach = Boolean(propsConfig?.attachmentCount ?? propsConfig?.attachment ?? propsConfig?.attach);
  const showLabels = propsConfig?.labels !== false;
  const showSubIssues = Boolean(propsConfig?.childWorkItemCount ?? propsConfig?.subItemCount);
  const showLinks = Boolean(propsConfig?.link);
  const showChildWorkItems = displayOptions?.showChildWorkItems !== false;
  const handleCopyLink = (event: React.MouseEvent) => {
    event.stopPropagation();
    const targetProjectId = item.spaceId;
    const url =
      typeof window !== 'undefined'
        ? targetProjectId
          ? `${window.location.origin}/spaces/${targetProjectId}/work-items?itemId=${item.identifier || item.id}`
          : window.location.href
        : '';
    if (url) copyItemText(url, 'Link copied to clipboard');
  };
  const rawItem = item as Item & {
    linkCount?: number;
    links?: unknown[];
    attach?: {
      links?: unknown[];
      pages?: Array<{ id: string; title?: string }>;
      papers?: Array<{ id: string; title?: string }>;
      files?: Array<{ id: string; name?: string; title?: string }>;
    };
  };
  const itemMeta = useMemo(
    () =>
      ItemHelpers.resolveItemMeta(
        item,
        columns,
        projectStates,
        !displayOptions?.groupBy || displayOptions.groupBy === 'state' ? currentColumn : undefined
      ),
    [item, columns, projectStates, currentColumn, displayOptions?.groupBy]
  );
  const {
    linksCount,
    attachmentsCount,
    colTitle,
    currentColor,
    stateGroup,
    isCancelled,
    isCompleted,
  } = itemMeta;

  const priorityKey = (item.priority || 'none').toLowerCase() as Priority;
  const statePool = projectStates && projectStates.length > 0 ? projectStates : columns;
  const resolvedAssignees = ItemHelpers.resolveAssignees(item, members);
  const assignee = ItemHelpers.resolveAssignee(item) || resolvedAssignees[0] || null;
  const assigneeId = ItemHelpers.resolveAssigneeId(item) || resolvedAssignees[0]?.id || null;
  const resolvedAssigneeIds = ItemHelpers.resolveAssigneeIds(item);

  const formattedStart = formatDateDisplay(item.startDate);
  const formattedDue = formatDateDisplay(item.dueDate);
  // Overdue and Due Today Calculations (excluding Completed & Cancelled states)
  const isOverdue = useMemo(() => {
    if (!item.dueDate || isCompleted || isCancelled) return false;
    return ItemHelpers.checkOverdue(item.dueDate);
  }, [item.dueDate, isCompleted, isCancelled]);

  // Attachments label resolved from both item.attachments and legacy item.attach
  const attachLabel = useMemo(() => {
    const rawAttach = item.attachments || rawItem.attach;
    if (!rawAttach) return attachmentsCount > 0 ? `${attachmentsCount}` : null;
    if (Array.isArray(rawAttach)) {
      if (rawAttach.length === 0) return null;
      if (rawAttach.length === 1) {
        const first = rawAttach[0] as { name?: string; title?: string };
        return first?.name || first?.title || '1 attachment';
      }
      return `${rawAttach.length}`;
    }
    const itemsList: string[] = [];
    const attObj = rawAttach as {
      pages?: Array<{ title?: string }>;
      papers?: Array<{ title?: string }>;
      files?: Array<{ name?: string; title?: string }>;
      links?: Array<{ title?: string }>;
    };
    if (Array.isArray(attObj.pages)) {
      attObj.pages.forEach((p) => itemsList.push(p.title || 'Page'));
    }
    if (Array.isArray(attObj.papers)) {
      attObj.papers.forEach((p) => itemsList.push(p.title || 'Paper'));
    }
    if (Array.isArray(attObj.files)) {
      attObj.files.forEach((f) => itemsList.push(f.name || f.title || 'File'));
    }
    if (Array.isArray(attObj.links)) {
      attObj.links.forEach((l) => itemsList.push(l.title || 'Link'));
    }
    if (itemsList.length === 0) return attachmentsCount > 0 ? `${attachmentsCount}` : null;
    if (itemsList.length === 1) return itemsList[0];
    return `${itemsList.length}`;
  }, [item.attachments, rawItem.attach, attachmentsCount]);

  // Labels resolved via labelMap so optimistic string IDs never flash raw UUIDs
  const labelsList = useMemo(
    () => ItemHelpers.resolveLabels(item, labelMap),
    [item, labelMap],
  );
  return (
    <div
      className={cn(
        'group/row relative h-9 pl-9 pr-2 sm:pr-2.5 flex items-center border-b border-border bg-background hover:bg-muted/40 select-none text-13 transition-colors duration-0',
        !isReadOnly && 'cursor-grab active:cursor-grabbing',
        isDragging && 'opacity-50 bg-muted',
        isSelected && 'bg-muted ring-1 ring-inset ring-border font-medium',
        isCompleted && 'opacity-75',
      )}
    >
      {/* Gutter: Selection Checkbox only (entire row is draggable) */}
      <div
        className="absolute left-2.5 top-1/2 -translate-y-1/2 flex items-center z-10"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="size-4 flex items-center justify-center cursor-pointer before:absolute before:-inset-2.5 md:before:hidden">
          <Checkbox
            checked={isSelected}
            onCheckedChange={() => onToggleSelect?.(item.id)}
            aria-label={`Select item ${item.identifier || item.title || 'untitled'}`}
            className={cn(
              'size-3.5 rounded-sm transition-opacity duration-150',
              isSelected
                ? 'opacity-100 pointer-events-auto'
                : 'max-sm:opacity-100 max-sm:pointer-events-auto sm:opacity-0 sm:pointer-events-none sm:group-hover/row:opacity-100 sm:group-hover/row:pointer-events-auto group-focus-within/row:opacity-100 group-focus-within/row:pointer-events-auto focus-visible:opacity-100 focus-visible:pointer-events-auto',
            )}
          />
        </div>
      </div>

      {/* Left: Identifier & Title */}
      <div className="flex items-center gap-2 min-w-0 shrink-0 max-w-[45%] mr-3 sm:mr-4">
        {/* Child Items Expand/Collapse Toggle */}
        {(() => {
          const childList = (item.childWorkItems && item.childWorkItems.length > 0)
            ? item.childWorkItems
            : (item.subItems || []);
          if (childList.length === 0) return null;
          if (!showChildWorkItems && !showSubIssues) return null;
          const completedCount = childList.filter(
            (s: Item | SubItem) => ItemHelpers.isCompleted(s, statePool)
          ).length;

          return (
            <div className="flex items-center gap-1 shrink-0">
              {showChildWorkItems && (
                <Button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleExpandChildren?.(item.id);
                  }}
                  aria-label={isChildrenExpanded ? 'Collapse sub-items' : 'Expand sub-items'}
                  variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent size-4.5 rounded-md flex items-center justify-center text-foreground hover:bg-muted transition-colors cursor-pointer -ml-0.5"
                >
                  <ChevronRight
                    className={cn(
                      'size-3.5 transition-transform duration-150',
                      isChildrenExpanded && 'rotate-90'
                    )}
                  />
                </Button>
              )}
              {showSubIssues && (
                <span
                  role={showChildWorkItems ? 'button' : undefined}
                  tabIndex={showChildWorkItems ? 0 : undefined}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (showChildWorkItems) onToggleExpandChildren?.(item.id);
                  }}
                  title={`${completedCount} of ${childList.length} sub-items completed`}
                  className={cn(
                    'font-mono text-11 font-medium text-muted-foreground bg-muted px-1.5 py-0.5 rounded-md tabular-nums shrink-0',
                    showChildWorkItems && 'cursor-pointer hover:bg-muted/80'
                  )}
                >
                  {completedCount}/{childList.length}
                </span>
              )}
            </div>
          );
        })()}

        {/* Work Item Identifier (e.g. TIEPT-3) */}
        {showId && item.identifier && (
          <span className="font-mono text-12 font-medium text-muted-foreground shrink-0 select-none tracking-tight tabular-nums mr-1.5">
            {item.identifier}
          </span>
        )}

        {/* Work Item Title (Accessible Keyboard Trigger + Drawer Open) */}
        <span
          role="button"
          tabIndex={0}
          onClick={() => onEditItem(item)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onEditItem(item);
            }
          }}
          className={cn(
            'font-normal truncate cursor-pointer text-foreground transition-colors outline-none focus-visible:ring-1 focus-visible:ring-ring rounded-xs',
            isCancelled && 'text-muted-foreground line-through',
            isCompleted && !isCancelled && 'text-muted-foreground',
            !item.title?.trim() && 'italic text-muted-foreground',
          )}
        >
          {item.title?.trim() || '(Untitled work item)'}
        </span>
      </div>

      {/* Right: Responsively Sized & Colorized Property Pills */}
      <div
        className="flex items-center gap-2 flex-1 min-w-0 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 1. State */}
        {showState && (
          <StatePicker
            open={stateOpen}
            onOpenChange={setStateOpen}
            columnId={item.columnId}
            columns={projectStates && projectStates.length > 0 ? projectStates : columns}
            isReadOnly={isReadOnly}
            setColumnId={(cId) => {
              if (onUpdateItem) {
                onUpdateItem(item.id, { columnId: cId });
              } else {
                onMoveItem(item.id, cId);
              }
            }}
          >
            <Button
              type="button"
              disabled={isReadOnly}
              variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-2 text-inherit hover:bg-transparent justify-start relative h-6 px-2 text-11 font-medium rounded-sm border border-border bg-background hover:bg-muted text-foreground inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1 md:before:hidden"
              aria-label={`State: ${colTitle}`}
            >
              <StatusIcon
                id={item.columnId}
                title={colTitle}
                group={stateGroup}
                color={currentColor}
                className="size-3.5 shrink-0"
              />
              <span className="truncate max-w-[96px]">{colTitle}</span>
            </Button>
          </StatePicker>
        )}

        {/* 2. Priority */}
        {showPriority && (
          <div className="shrink-0 hidden xs:flex">
            <PriorityPicker
              open={priorityOpen}
              onOpenChange={setPriorityOpen}
              priority={priorityKey as Priority}
              setPriority={(p) => onUpdateItem?.(item.id, { priority: p })}
              isReadOnly={isReadOnly}
              actionBtnClass="h-6 px-2 gap-1.5 text-11 font-medium border border-border bg-background hover:bg-muted text-foreground rounded-sm shadow-none inline-flex items-center justify-center cursor-pointer shrink-0"
            />
          </div>
        )}

        {/* 3. Date Range / Start & Due Date */}
        {(showStartDate || showDueDate) && (
          <div className="shrink-0 hidden sm:flex">
            <RangeDatePicker
              open={dateOpen}
              onOpenChange={setDateOpen}
              startDate={item.startDate || null}
              dueDate={item.dueDate || null}
              label={
                formattedStart && formattedDue
                  ? `${formattedStart} – ${formattedDue}`
                  : formattedDue || formattedStart || 'Date'
              }
              isReadOnly={isReadOnly}
              onApplyDates={(payload) => {
                onUpdateItem?.(item.id, {
                  startDate: payload.startDate,
                  dueDate: payload.dueDate,
                });
              }}
              actionBtnClass={cn(
                formattedStart || formattedDue
                  ? cn(
                      'h-6 px-2 text-11 font-mono tabular-nums font-medium rounded-sm border border-border bg-background hover:bg-muted inline-flex items-center gap-1.5 transition-colors shadow-none cursor-pointer',
                      isOverdue
                        ? 'text-destructive border-destructive/40 [&_svg]:text-destructive'
                        : 'text-foreground',
                    )
                  : 'size-6 p-0 has-[>svg]:px-0 rounded-sm border border-border bg-background hover:bg-muted text-muted-foreground hover:text-foreground flex items-center justify-center shrink-0 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity [&>span]:hidden shadow-none cursor-pointer',
              )}
            />
          </div>
        )}

        {/* 4. Assignee */}
        {showAssignee && (
          <div className="relative shrink-0">
            <MemberPicker
              open={assigneeOpen}
              onOpenChange={setAssigneeOpen}
              assigneeId={assigneeId ?? null}
              assigneeIds={resolvedAssigneeIds}
              setAssigneeIds={(ids) =>
                onUpdateItem?.(item.id, {
                  assigneeIds: ids,
                  assigneeId: ids[0] ?? null,
                })
              }
              isMulti={true}
              members={members}
              isReadOnly={isReadOnly}
            >
              {resolvedAssignees.length > 1 ? (
                <Button
                  type="button"
                  disabled={isReadOnly}
                  aria-label={`Assignees (${resolvedAssignees.length})`}
                  variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent relative cursor-pointer hover:opacity-90 focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none transition-opacity rounded-full shrink-0 before:absolute before:-inset-1 [@media(pointer:fine)]:before:hidden"
                  title={`${resolvedAssignees.length} assignees`}
                >
                  <AvatarStack users={resolvedAssignees} size="sm" max={3} />
                </Button>
              ) : resolvedAssignees.length === 1 ? (
                <Button
                  type="button"
                  disabled={isReadOnly}
                  aria-label={`Assignee: ${resolvedAssignees[0].name || 'Assignee'}`}
                  variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent relative size-6 rounded-full border border-border overflow-hidden flex items-center justify-center shrink-0 cursor-pointer hover:ring-1 hover:ring-ring focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none transition-colors before:absolute before:-inset-1 [@media(pointer:fine)]:before:hidden"
                  title={resolvedAssignees[0].name || 'Assignee'}
                >
                  <Avatar className="size-full shrink-0">
                    <AvatarImage
                      src={resolvedAssignees[0].avatar || undefined}
                      alt={resolvedAssignees[0].name || 'Assignee'}
                    />
                    <AvatarFallback className="text-10 font-medium bg-muted text-foreground">
                      {(resolvedAssignees[0].name || 'U').slice(0, 1).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                </Button>
              ) : assignee ? (
                <Button
                  type="button"
                  disabled={isReadOnly}
                  aria-label={`Assignee: ${assignee.name || 'Assignee'}`}
                  variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent relative size-6 rounded-full border border-border overflow-hidden flex items-center justify-center shrink-0 cursor-pointer hover:ring-1 hover:ring-ring focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none transition-colors before:absolute before:-inset-1 [@media(pointer:fine)]:before:hidden"
                  title={assignee.name || 'Assignee'}
                >
                  <Avatar className="size-full shrink-0">
                    <AvatarImage
                      src={assignee.avatar || undefined}
                      alt={assignee.name || 'Assignee'}
                    />
                    <AvatarFallback className="text-10 font-medium bg-muted text-foreground">
                      {(assignee.name || 'U').slice(0, 1).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                </Button>
              ) : (
                <Button
                  type="button"
                  disabled={isReadOnly}
                  variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent relative size-6 rounded-full border-0 bg-transparent hover:bg-muted text-muted-foreground hover:text-foreground flex items-center justify-center shrink-0 transition-colors cursor-pointer sm:opacity-0 sm:group-hover:opacity-100 [@media(hover:none)]:opacity-100 focus-visible:opacity-100 focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none before:absolute before:-inset-1 [@media(pointer:fine)]:before:hidden"
                  aria-label="Assign member"
                  title="Assign member"
                >
                  <User className="size-3.5 shrink-0" />
                </Button>
              )}
            </MemberPicker>
          </div>
        )}

        {/* 5. Attachments */}
        {showAttach && attachLabel && (
          <Button
            type="button"
            onClick={() => onEditItem(item)}
            variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-1.5 text-inherit hover:bg-transparent h-6 px-1.5 text-11 font-normal rounded-sm border-0 bg-transparent hover:bg-muted text-muted-foreground hover:text-foreground hidden xl:flex items-center gap-1 shrink-0 transition-colors cursor-pointer focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
            title="Attachments"
          >
            <Paperclip className="size-3 shrink-0" />
            <span className="truncate max-w-[100px]">{attachLabel}</span>
          </Button>
        )}

        {/* 6. Links */}
        {showLinks && linksCount > 0 && (
          <Button
            type="button"
            onClick={() => onEditItem(item)}
            variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-1.5 text-inherit hover:bg-transparent h-6 px-1.5 text-11 font-normal rounded-sm border-0 bg-transparent hover:bg-muted text-muted-foreground hover:text-foreground hidden xl:flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
            title={`${linksCount} links`}
          >
            <Link2 className="size-3 shrink-0" />
            <span className="tabular-nums font-mono">{linksCount}</span>
          </Button>
        )}

        {/* 7. Labels */}
        {showLabels && (labelsList.length > 0 || !isReadOnly) && (
          <div className="hidden md:flex items-center gap-1.5 shrink-0">
            <LabelPicker
              projectId={item.spaceId}
              open={labelOpen}
              onOpenChange={setLabelOpen}
              labels={labelsList.map((l) => l.id)}
              setLabels={(updater) => {
                const currentIds = labelsList.map((l) => l.id);
                const nextIds = typeof updater === 'function' ? updater(currentIds) : updater;
                onUpdateItem?.(item.id, { labels: nextIds });
              }}
              iconOnly
              isReadOnly={isReadOnly}
              actionBtnClass="size-6 p-0 has-[>svg]:px-0 rounded-sm border border-border bg-background hover:bg-muted text-muted-foreground hover:text-foreground flex items-center justify-center shrink-0 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity shadow-none cursor-pointer"
            >
              {labelsList.length > 0 ? (
                <Button
                  type="button"
                  disabled={isReadOnly}
                  aria-label="Edit labels"
                  variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent justify-start inline-flex items-center gap-1.5 cursor-pointer outline-none"
                >
                  {labelsList.slice(0, 2).map((lbl) => {
                    const lblColor = lbl.color || '#64748b';
                    return (
                      <span
                        key={lbl.id}
                        className="h-6 px-2 rounded-sm border border-border bg-background hover:bg-muted text-11 font-medium text-foreground inline-flex items-center gap-1.5 shrink-0"
                      >
                        <Tag
                          className="size-3 shrink-0"
                          style={{ color: lblColor, fill: lblColor }}
                        />
                        <span className="truncate max-w-[96px]">{lbl.name}</span>
                      </span>
                    );
                  })}
                  {labelsList.length > 2 && (
                    <span
                      className="h-6 px-1.5 text-11 font-mono text-muted-foreground rounded-sm border border-border bg-background inline-flex items-center tabular-nums shrink-0"
                    >
                      +{labelsList.length - 2}
                    </span>
                  )}
                </Button>
              ) : undefined}
            </LabelPicker>
          </div>
        )}

        {/* 9. More Actions Dropdown (Touch & Hover Friendly) */}
        {!isReadOnly && (
          <div className="ml-auto shrink-0">
            <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="relative size-6 text-foreground hover:bg-muted rounded-md cursor-pointer transition-colors shrink-0 shadow-none focus-visible:ring-1 focus-visible:ring-ring flex items-center justify-center before:absolute before:-inset-2 md:before:hidden"
                aria-label="More options"
              >
                <MoreHorizontal className="size-3.5 shrink-0" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44 p-1 text-xs z-100 rounded-md shadow-overlay">
              <DropdownMenuItem
                onClick={() => onEditItem(item)}
                className="cursor-pointer gap-2 py-1.5 rounded-md"
              >
                <Pencil className="size-3.5 text-foreground shrink-0" />
                <span>Open</span>
              </DropdownMenuItem>

              <DropdownMenuItem
                onClick={handleCopyLink}
                className="cursor-pointer gap-2 py-1.5 rounded-md"
              >
                <Link2 className="size-3.5 text-foreground shrink-0" />
                <span>Copy link</span>
              </DropdownMenuItem>

              <DropdownMenuItem
                onClick={() => onDuplicateItem(item)}
                className="cursor-pointer gap-2 py-1.5 rounded-md"
              >
                <Copy className="size-3.5 text-foreground shrink-0" />
                <span>Duplicate</span>
              </DropdownMenuItem>

              <DropdownMenuItem
                onClick={() => onToggleExpandChildren?.(item.id)}
                className="cursor-pointer gap-2 py-1.5 rounded-md"
              >
                <CornerDownRight className="size-3.5 text-foreground shrink-0" />
                <span>Sub-items</span>
              </DropdownMenuItem>

              <DropdownMenuSeparator />

              <DropdownMenuItem
                onClick={() => onDeleteItem(item)}
                className="cursor-pointer gap-2 py-1.5 rounded-md text-destructive focus:text-destructive focus:bg-destructive/10"
              >
                <Trash2 className="size-3.5 shrink-0" />
                <span>Delete</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </div>
    </div>
  );
});
