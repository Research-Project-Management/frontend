'use client';

import { useState, useMemo, useCallback, useRef } from 'react';
import {
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import {
  AlignLeft,
  MessageSquare,
  Paperclip,
  CheckSquare,
  GitBranch,
  AlertCircle,
  ArrowUp,
  Minus,
  ArrowDown,
  type LucideIcon,
} from 'lucide-react';

import type { Item, Column } from '@/features/projects/project-id/work-items/types/item.types';
import type {
  ItemCardLabel,
  CardMetadataItem,
  UseKanbanOptions,
  UseCardOptions,
} from '@/features/projects/project-id/work-items/types/item.types';
import {
  resolveColumnId,
  ItemHelpers,
} from '@/features/projects/project-id/work-items/utils/item';
import {
  createKanbanDndIndex,
  isSameDropIndicator,
  kanbanCollisionDetection,
  lookupActiveItem,
  resolveDragDropCommand,
  resolveDropIndicator,
  type DropIndicator,
} from '@/features/projects/project-id/work-items/utils/kanban-dnd.engine';

export type {
  ItemCardLabel,
  CardMetadataItem,
  UseKanbanOptions,
  UseCardOptions,
};

export function useKanban({
  items: propItems,
  workItems: propWorkItems,
  columns = [],
  onMoveItem,
  onReorderItem,
  isReadOnly = false,
  subGroupBy = 'none',
  groupBy = 'state',
  itemsByColumnId: propItemsByColumnId,
}: UseKanbanOptions) {
  const items = useMemo(() => propItems || propWorkItems || [], [propItems, propWorkItems]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeCardWidth, setActiveCardWidth] = useState<number | null>(null);
  const [dropIndicator, setDropIndicator] = useState<DropIndicator | null>(null);
  const dropIndicatorRef = useRef<DropIndicator | null>(null);
  const rafIndicatorRef = useRef<number | null>(null);

  const cancelPendingIndicatorRaf = useCallback(() => {
    if (rafIndicatorRef.current !== null) {
      cancelAnimationFrame(rafIndicatorRef.current);
      rafIndicatorRef.current = null;
    }
  }, []);

  const mouseSensor = useSensor(MouseSensor, {
    activationConstraint: { distance: 5 },
  });
  const touchSensor = useSensor(TouchSensor, {
    activationConstraint: { delay: 200, tolerance: 5 },
  });
  const keyboardSensor = useSensor(KeyboardSensor, {
    coordinateGetter: sortableKeyboardCoordinates,
  });
  const sensors = useSensors(mouseSensor, touchSensor, keyboardSensor);

  // Single O(N + C) pass building O(1) maps for dragStart/dragOver/dragEnd
  const dndIndex = useMemo(
    () => createKanbanDndIndex(items, columns, groupBy, propItemsByColumnId),
    [items, columns, groupBy, propItemsByColumnId],
  );

  // O(1) active item lookup
  const activeItem = useMemo(
    () => lookupActiveItem(activeId, dndIndex),
    [activeId, dndIndex],
  );

  const resetDragState = useCallback(() => {
    cancelPendingIndicatorRaf();
    setActiveId(null);
    setActiveCardWidth(null);
    dropIndicatorRef.current = null;
    setDropIndicator(null);
  }, [cancelPendingIndicatorRaf]);

  const dragStart = useCallback((event: DragStartEvent) => {
    cancelPendingIndicatorRaf();
    setActiveId(String(event.active.id));
    const initialWidth = event.active.rect.current.initial?.width;
    setActiveCardWidth(
      typeof initialWidth === 'number' && initialWidth > 0 ? initialWidth : null,
    );
    dropIndicatorRef.current = null;
    setDropIndicator(null);
  }, [cancelPendingIndicatorRaf]);

  const dragOver = useCallback(
    (event: DragOverEvent) => {
      const { active, over } = event;
      const nextIndicator = resolveDropIndicator(
        {
          active: {
            id: String(active.id),
            data: active.data.current as { columnId?: string; laneId?: string } | undefined,
            rect: active.rect.current.translated ?? active.rect.current.initial,
          },
          over: over
            ? {
                id: String(over.id),
                data: over.data.current as { columnId?: string; laneId?: string } | undefined,
                rect: over.rect,
              }
            : null,
          isReadOnly,
          groupBy,
          subGroupBy,
        },
        dndIndex,
      );

      if (!isSameDropIndicator(dropIndicatorRef.current, nextIndicator)) {
        dropIndicatorRef.current = nextIndicator;
        cancelPendingIndicatorRaf();
        rafIndicatorRef.current = requestAnimationFrame(() => {
          rafIndicatorRef.current = null;
          setDropIndicator(dropIndicatorRef.current);
        });
      }
    },
    [dndIndex, isReadOnly, groupBy, subGroupBy, cancelPendingIndicatorRaf],
  );

  const dragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      const lastIndicator = dropIndicatorRef.current;
      resetDragState();

      const command = resolveDragDropCommand(
        {
          active: {
            id: String(active.id),
            data: active.data.current as { columnId?: string; laneId?: string } | undefined,
            rect: active.rect.current.translated ?? active.rect.current.initial,
          },
          over: over
            ? {
                id: String(over.id),
                data: over.data.current as { columnId?: string; laneId?: string } | undefined,
                rect: over.rect,
              }
            : null,
          isReadOnly,
          groupBy,
          subGroupBy,
          canReorder: Boolean(onReorderItem),
          dropPosition: lastIndicator?.position,
        },
        dndIndex,
      );

      if (command.kind === 'reorder') {
        onReorderItem?.(
          command.itemId,
          command.targetColumnId,
          command.targetIndex,
          command.sourceColumnId,
        );
      } else if (command.kind === 'move') {
        onMoveItem?.(
          command.itemId,
          command.targetColumnId,
          command.laneContext,
          command.sourceColumnId,
        );
      }
    },
    [dndIndex, isReadOnly, groupBy, subGroupBy, onMoveItem, onReorderItem, resetDragState],
  );

  const dragCancel = useCallback(() => {
    resetDragState();
  }, [resetDragState]);

  const state = useMemo(
    () => ({
      activeId,
      activeItem,
      activeWorkItem: activeItem,
      activeCardWidth,
      dropIndicator,
      itemsByColumn: dndIndex.itemsByColumn,
      workItemsByColumn: dndIndex.itemsByColumn,
      sensors,
      collisionDetection: kanbanCollisionDetection,
    }),
    [activeId, activeItem, activeCardWidth, dropIndicator, dndIndex.itemsByColumn, sensors]
  );

  const actions = useMemo(
    () => ({
      dragStart,
      dragOver,
      dragEnd,
      dragCancel,
    }),
    [dragStart, dragOver, dragEnd, dragCancel]
  );

  return { state, actions };
}

// ── 4. Card Presentation Controller (useCard) ────────────────────────────────

export function useCard({
  card,
  columns = [],
  labelMap,
  currentUserId,
  currentUserAvatar,
  onEdit,
  onDuplicate,
  onDelete,
  isReadOnly = false,
}: UseCardOptions) {
  const [showLabels, setShowLabels] = useState(false);
  const toggleLabels = useCallback(() => setShowLabels((prev) => !prev), []);

  const priorityMeta = useMemo(() => {
    switch (card.priority) {
      case 'urgent':
        return { label: 'Urgent', icon: AlertCircle, colorClass: 'text-destructive' };
      case 'high':
        return { label: 'High', icon: ArrowUp, colorClass: 'text-warning' };
      case 'medium':
        return { label: 'Medium', icon: Minus, colorClass: 'text-muted-foreground' };
      case 'low':
        return { label: 'Low', icon: ArrowDown, colorClass: 'text-muted-foreground' };
      default:
        return { label: 'No Priority', icon: Minus, colorClass: 'text-muted-foreground' };
    }
  }, [card.priority]);

  const dates = useMemo(() => {
    const rawCard = card as Item & { due_date?: string; start_date?: string };
    const rawDue = rawCard.dueDate || rawCard.due_date;
    const rawStart = rawCard.startDate || rawCard.start_date;
    if (!rawDue && !rawStart) return { display: null, isOverdue: false };

    const due = rawDue ? new Date(rawDue) : null;
    const isOverdue = rawDue
      ? ItemHelpers.isItemOverdue({ ...card, dueDate: rawDue }, columns)
      : false;
    const display = due ? ItemHelpers.formatDate(due) : rawStart ? ItemHelpers.formatDate(rawStart) : null;

    return { display, isOverdue };
  }, [card, columns]);

  const cardObj = card as Item & {
    commentCount?: number;
    comments?: unknown[];
    attachmentCount?: number;
    subItems?: unknown[];
    children?: unknown[];
  };
  const comments = cardObj.commentCount ?? cardObj.comments?.length ?? 0;
  const attachments = cardObj.attachmentCount ?? ItemHelpers.countAttachments(card.attachments);
  const childWorkItems = card.childWorkItems ?? cardObj.subItems ?? cardObj.children ?? [];
  const childWorkItemTotal = childWorkItems.length;
  const childWorkItemDone = childWorkItems.filter((st: unknown) => {
    const s = st as { completed?: boolean; stateGroup?: string; state?: { group?: string }; columnId?: string };
    return ItemHelpers.isCompleted(s, columns);
  }).length;

  const labels = useMemo(() => {
    return ItemHelpers.resolveLabels(card, labelMap);
  }, [card, labelMap]);

  const assignee = card.assignee as ({ id?: string; name?: string; avatar?: string; fullName?: string; avatarUrl?: string }) | undefined;
  const user = useMemo(() => {
    if (!assignee) return null;
    return {
      id: assignee.id || (assignee as { userId?: string }).userId,
      name: assignee.name || assignee.fullName || 'Unassigned',
      avatar: assignee.avatar || assignee.avatarUrl || currentUserAvatar,
    };
  }, [assignee, currentUserAvatar]);

  const isCurrentUser = Boolean(user && currentUserId && user.id === currentUserId);
  const initials = user?.name ? user.name.slice(0, 2).toUpperCase() : '??';

  const hasDesc = Boolean(card.description && card.description.trim().length > 0);

  const metadataItems = useMemo(() => {
    const items: CardMetadataItem[] = [];

    if (card.priority && card.priority !== 'none') {
      items.push({
        key: 'priority',
        icon: priorityMeta.icon,
        label: priorityMeta.label,
        text: priorityMeta.label,
      });
    }

    if (hasDesc) {
      items.push({
        key: 'description',
        icon: AlignLeft,
        label: 'Has description',
        text: '',
      });
    }

    if (childWorkItemTotal > 0) {
      items.push({
        key: 'childWorkItems',
        icon: CheckSquare,
        label: `${childWorkItemDone}/${childWorkItemTotal} sub-items`,
        text: `${childWorkItemDone}/${childWorkItemTotal}`,
      });
    }

    if (comments > 0) {
      items.push({
        key: 'comments',
        icon: MessageSquare,
        label: `${comments} comments`,
        text: String(comments),
      });
    }

    if (attachments > 0) {
      items.push({
        key: 'attachments',
        icon: Paperclip,
        label: `${attachments} attachments`,
        text: String(attachments),
      });
    }

    if (Array.isArray(card.relations) && card.relations.length > 0) {
      items.push({
        key: 'relations',
        icon: GitBranch,
        label: `${card.relations.length} relations`,
        text: String(card.relations.length),
      });
    }

    return items;
  }, [card.priority, priorityMeta, hasDesc, childWorkItemTotal, childWorkItemDone, comments, attachments, card.relations]);

  const isCompleted = Boolean(
    card.completed ||
    card.stateGroup === 'completed' ||
    card.state?.group === 'completed' ||
    card.columnId === 'done'
  );

  const isBlocked = useMemo(() => {
    return Array.isArray(card.relations) && card.relations.some((relation) => relation.type === 'blocked_by');
  }, [card.relations]);

  const assigneeData = useMemo(() => ({
    user,
    initials,
    isCurrentUser,
    avatar: user?.avatar,
  }), [user, initials, isCurrentUser]);

  const counts = useMemo(() => ({
    comments,
    attachments,
    childWorkItemTotal,
    childWorkItemDone,
  }), [comments, attachments, childWorkItemTotal, childWorkItemDone]);

  const status = useMemo(() => ({
    isCompleted,
    isReadOnly,
  }), [isCompleted, isReadOnly]);

  const state = useMemo(
    () => ({
      priority: priorityMeta,
      dates,
      counts,
      labels,
      assignee: assigneeData,
      hasDescription: hasDesc,
      showLabelDetails: showLabels,
      metadataItems,
      isBlocked,
      status,
    }),
    [
      priorityMeta,
      dates,
      counts,
      labels,
      assigneeData,
      hasDesc,
      showLabels,
      metadataItems,
      isBlocked,
      status,
    ]
  );

  const edit = useCallback(() => onEdit?.(card), [onEdit, card]);
  const duplicate = useCallback(() => onDuplicate?.(card), [onDuplicate, card]);
  const remove = useCallback(() => onDelete?.(card), [onDelete, card]);

  const actions = useMemo(
    () => ({
      setShowLabelDetails: setShowLabels,
      toggleLabelDetails: toggleLabels,
      toggleLabels,
      edit,
      duplicate,
      remove,
      delete: remove,
    }),
    [toggleLabels, edit, duplicate, remove]
  );

  return { state, actions };
}


