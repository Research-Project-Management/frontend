/**
 * kanban-dnd.engine.ts
 *
 * Deep, pure drag-and-drop engine for Work Items Kanban Board.
 *
 * Architecture:
 * - Matt Pocock Deep Module: small external seam (index builder, ID codecs, pure command resolver, collision strategy);
 *   all delimiter parsing, target resolution, and index bookkeeping stay private behind the seam.
 * - GoF Patterns:
 *   1. Command Pattern (`DragDropCommand`): pure discriminated union returned instead of triggering side effects.
 *   2. Chain of Responsibility (`resolveDropTarget`): DirectColumn -> SwimlaneColumn -> CardTarget.
 *   3. Strategy Pattern (`kanbanCollisionDetection`): `pointerWithin` first (accurate empty-column/swimlane drop),
 *      falling back to `closestCorners` for card-to-card reordering.
 * - Big-O Complexity:
 *   - Index build: O(N + C) single pass (amortized once per items/columns change).
 *   - dragStart active lookup: O(1) via `itemById`.
 *   - dragEnd resolution & reorder index lookup: O(1) via `validColumnIds`, `itemById`, `cardIndexByColumn`.
 */

import {
  closestCorners,
  pointerWithin,
  type CollisionDetection,
} from '@dnd-kit/core';
import type {
  Column,
  Item,
} from '@/features/projects/project-id/work-items/types/item.types';
import {
  getItemBucketKey,
  getItemBucketKeys,
  resolveColumnId,
} from '@/features/projects/project-id/work-items/utils/item';

const CARD_COMPOSITE_DELIMITER = '@@';
const SWIMLANE_COLUMN_DELIMITER = ':::';

export interface KanbanDndIndex {
  readonly itemsByColumn: Map<string, Item[]>;
  readonly itemById: Map<string, Item>;
  readonly cardIndexByColumn: Map<string, Map<string, number>>;
  readonly validColumnIds: Set<string>;
}

export type DropPosition = 'top' | 'bottom' | 'column';

export interface DropIndicator {
  readonly columnId: string;
  readonly laneId: string | null;
  readonly overItemId: string | null;
  readonly position: DropPosition;
}

export interface RectBounds {
  readonly top: number;
  readonly height: number;
}

export interface DragEndpointInput {
  readonly id: string;
  readonly data?: {
    readonly columnId?: string;
    readonly laneId?: string;
  };
  readonly rect?: RectBounds | null;
}

export interface ResolveDropIndicatorInput {
  readonly active: DragEndpointInput;
  readonly over: DragEndpointInput | null;
  readonly isReadOnly: boolean;
  readonly groupBy: string;
  readonly subGroupBy: string;
}

export interface ResolveDragDropInput {
  readonly active: DragEndpointInput;
  readonly over: DragEndpointInput | null;
  readonly isReadOnly: boolean;
  readonly groupBy: string;
  readonly subGroupBy: string;
  readonly canReorder: boolean;
  readonly dropPosition?: DropPosition;
}

export type DragDropCommand =
  | { readonly kind: 'noop' }
  | {
      readonly kind: 'move';
      readonly itemId: string;
      readonly targetColumnId: string;
      readonly sourceColumnId?: string;
      readonly laneContext?: {
        readonly subGroupBy: string;
        readonly laneId: string;
        readonly sourceLaneId?: string;
      };
    }
  | {
      readonly kind: 'reorder';
      readonly itemId: string;
      readonly targetColumnId: string;
      readonly targetIndex: number;
      readonly sourceColumnId?: string;
    };

// ── ID Codecs (Single Source of Truth) ────────────────────────────────────────

export function encodeSwimlaneColumnId(laneId: string, columnId: string): string {
  return `${laneId}${SWIMLANE_COLUMN_DELIMITER}${columnId}`;
}

export function encodeCompositeCardId(columnId: string, itemId: string): string {
  return `${columnId}${CARD_COMPOSITE_DELIMITER}${itemId}`;
}

function parseCompositeCardId(rawId: string): { columnId?: string; itemId: string } {
  const sepIdx = rawId.indexOf(CARD_COMPOSITE_DELIMITER);
  if (sepIdx !== -1) {
    const colPart = rawId.slice(0, sepIdx);
    const itemPart = rawId.slice(sepIdx + CARD_COMPOSITE_DELIMITER.length);
    return { columnId: colPart || undefined, itemId: itemPart || rawId };
  }
  return { itemId: rawId };
}

function parseSwimlaneColumnId(
  rawId: string,
): { laneId: string; columnId: string } | null {
  const sepIdx = rawId.indexOf(SWIMLANE_COLUMN_DELIMITER);
  if (sepIdx === -1) return null;
  const laneId = rawId.slice(0, sepIdx);
  const columnId = rawId.slice(sepIdx + SWIMLANE_COLUMN_DELIMITER.length);
  if (!laneId || !columnId) return null;
  return { laneId, columnId };
}

// ── O(N + C) Index Builder ────────────────────────────────────────────────────

export function createKanbanDndIndex(
  items: readonly Item[],
  columns: readonly Column[],
  groupBy: string,
  prebuiltItemsByColumn?: Map<string, Item[]>,
): KanbanDndIndex {
  const validColumnIds = new Set<string>();
  const itemById = new Map<string, Item>();

  for (const column of columns) {
    const colId = resolveColumnId(column);
    if (colId) validColumnIds.add(colId);
  }

  for (const item of items) {
    itemById.set(item.id, item);
  }

  let itemsByColumn: Map<string, Item[]>;
  if (prebuiltItemsByColumn && prebuiltItemsByColumn.size > 0) {
    itemsByColumn = prebuiltItemsByColumn;
  } else {
    itemsByColumn = new Map<string, Item[]>();
    for (const colId of validColumnIds) {
      itemsByColumn.set(colId, []);
    }
    for (const item of items) {
      const bucketKeys = getItemBucketKeys(item, groupBy);
      let placed = false;
      for (const bucketKey of bucketKeys) {
        if (bucketKey && itemsByColumn.has(bucketKey)) {
          itemsByColumn.get(bucketKey)!.push(item);
          placed = true;
        }
      }
      if (!placed && item.columnId && itemsByColumn.has(item.columnId)) {
        itemsByColumn.get(item.columnId)!.push(item);
      }
    }
  }

  // O(N) precomputation of each card's index within its column for O(1) reorder lookups
  const cardIndexByColumn = new Map<string, Map<string, number>>();
  for (const [colId, colItems] of itemsByColumn.entries()) {
    const indexMap = new Map<string, number>();
    for (let i = 0; i < colItems.length; i++) {
      indexMap.set(colItems[i].id, i);
    }
    cardIndexByColumn.set(colId, indexMap);
  }

  return {
    itemsByColumn,
    itemById,
    cardIndexByColumn,
    validColumnIds,
  };
}

export function lookupActiveItem(
  activeId: string | null,
  index: KanbanDndIndex,
): Item | null {
  if (!activeId) return null;
  const { itemId } = parseCompositeCardId(activeId);
  return index.itemById.get(itemId) ?? null;
}

// ── GoF Chain of Responsibility: Drop Target Resolution ───────────────────────

interface ResolvedDropTarget {
  readonly targetColumnId: string;
  readonly targetLaneId: string | null;
  readonly overItemId: string | null;
  readonly isOverCard: boolean;
}

function resolveDropTarget(
  over: DragEndpointInput,
  index: KanbanDndIndex,
  groupBy: string,
  subGroupBy: string,
): ResolvedDropTarget | null {
  const rawOverId = over.id;

  // Handler 1: Direct column droppable
  if (index.validColumnIds.has(rawOverId)) {
    return {
      targetColumnId: rawOverId,
      targetLaneId: null,
      overItemId: null,
      isOverCard: false,
    };
  }

  // Handler 2: Swimlane + column composite droppable
  const swimlaneHit = parseSwimlaneColumnId(rawOverId);
  if (swimlaneHit) {
    return {
      targetColumnId: swimlaneHit.columnId,
      targetLaneId: swimlaneHit.laneId,
      overItemId: null,
      isOverCard: false,
    };
  }

  // Handler 3: Sortable card target (O(1) lookup via itemById)
  const parsedOver = parseCompositeCardId(rawOverId);
  const overItem = index.itemById.get(parsedOver.itemId);
  if (!overItem) return null;

  const targetColumnId =
    parsedOver.columnId ||
    over.data?.columnId ||
    getItemBucketKey(overItem, groupBy) ||
    overItem.columnId ||
    null;

  if (!targetColumnId) return null;

  const targetLaneId =
    subGroupBy && subGroupBy !== 'none'
      ? over.data?.laneId || getItemBucketKey(overItem, subGroupBy) || null
      : null;

  return {
    targetColumnId,
    targetLaneId,
    overItemId: parsedOver.itemId,
    isOverCard: true,
  };
}

// ── Pure O(1) Drop Indicator Resolver ─────────────────────────────────────────

function computeCardDropPosition(
  activeRect?: RectBounds | null,
  overRect?: RectBounds | null,
): 'top' | 'bottom' {
  if (!activeRect || !overRect || overRect.height <= 0) {
    return 'top';
  }
  const activeCenterY = activeRect.top + activeRect.height / 2;
  const overMidpointY = overRect.top + overRect.height / 2;
  return activeCenterY > overMidpointY ? 'bottom' : 'top';
}

export function isSameDropIndicator(
  a: DropIndicator | null,
  b: DropIndicator | null,
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.columnId === b.columnId &&
    a.laneId === b.laneId &&
    a.overItemId === b.overItemId &&
    a.position === b.position
  );
}

export function resolveDropIndicator(
  input: ResolveDropIndicatorInput,
  index: KanbanDndIndex,
): DropIndicator | null {
  if (!input.over || input.isReadOnly) {
    return null;
  }

  const parsedActive = parseCompositeCardId(input.active.id);
  const activeItemId = parsedActive.itemId;
  const sourceColumnId = parsedActive.columnId || input.active.data?.columnId;

  const target = resolveDropTarget(
    input.over,
    index,
    input.groupBy,
    input.subGroupBy,
  );
  if (!target) {
    return null;
  }

  if (target.isOverCard && target.overItemId) {
    if (
      target.overItemId === activeItemId &&
      sourceColumnId === target.targetColumnId
    ) {
      return {
        columnId: target.targetColumnId,
        laneId: target.targetLaneId,
        overItemId: null,
        position: 'column',
      };
    }

    const position = computeCardDropPosition(input.active.rect, input.over.rect);
    return {
      columnId: target.targetColumnId,
      laneId: target.targetLaneId,
      overItemId: target.overItemId,
      position,
    };
  }

  return {
    columnId: target.targetColumnId,
    laneId: target.targetLaneId,
    overItemId: null,
    position: 'column',
  };
}

// ── GoF Command Pattern: Pure O(1) Drop Command Resolver ──────────────────────

export function resolveDragDropCommand(
  input: ResolveDragDropInput,
  index: KanbanDndIndex,
): DragDropCommand {
  if (!input.over || input.isReadOnly) {
    return { kind: 'noop' };
  }

  const parsedActive = parseCompositeCardId(input.active.id);
  const activeItemId = parsedActive.itemId;
  const sourceColumnId = parsedActive.columnId || input.active.data?.columnId;

  const target = resolveDropTarget(
    input.over,
    index,
    input.groupBy,
    input.subGroupBy,
  );
  if (!target) {
    return { kind: 'noop' };
  }

  if (target.targetLaneId) {
    return {
      kind: 'move',
      itemId: activeItemId,
      targetColumnId: target.targetColumnId,
      sourceColumnId,
      laneContext: {
        subGroupBy: input.subGroupBy,
        laneId: target.targetLaneId,
        sourceLaneId: input.active.data?.laneId || undefined,
      },
    };
  }

  if (target.isOverCard && target.overItemId && input.canReorder) {
    if (activeItemId === target.overItemId && sourceColumnId === target.targetColumnId) {
      return { kind: 'noop' };
    }
    const overIndex = index.cardIndexByColumn
      .get(target.targetColumnId)
      ?.get(target.overItemId);
    if (overIndex !== undefined) {
      const effectivePosition =
        input.dropPosition === 'top' || input.dropPosition === 'bottom'
          ? input.dropPosition
          : computeCardDropPosition(input.active.rect, input.over.rect);

      const rawIndex = effectivePosition === 'bottom' ? overIndex + 1 : overIndex;
      const activeIndex =
        sourceColumnId === target.targetColumnId
          ? index.cardIndexByColumn.get(target.targetColumnId)?.get(activeItemId)
          : undefined;

      const targetIndex =
        activeIndex !== undefined && activeIndex < rawIndex
          ? rawIndex - 1
          : rawIndex;

      if (activeIndex !== undefined && targetIndex === activeIndex) {
        return { kind: 'noop' };
      }

      return {
        kind: 'reorder',
        itemId: activeItemId,
        targetColumnId: target.targetColumnId,
        targetIndex,
        sourceColumnId,
      };
    }
  }

  if (sourceColumnId && sourceColumnId === target.targetColumnId) {
    return { kind: 'noop' };
  }

  return {
    kind: 'move',
    itemId: activeItemId,
    targetColumnId: target.targetColumnId,
    sourceColumnId,
  };
}

// ── GoF Strategy Pattern: Hybrid Collision Detection ──────────────────────────

export const kanbanCollisionDetection: CollisionDetection = (args) => {
  const pointerCollisions = pointerWithin(args);
  if (pointerCollisions.length > 0) {
    // Prefer card-level droppables over their enclosing column container so
    // card-to-card reordering never flickers back to the column droppable.
    const cardCollisions = pointerCollisions.filter((c) =>
      String(c.id).includes(CARD_COMPOSITE_DELIMITER),
    );
    return cardCollisions.length > 0 ? cardCollisions : pointerCollisions;
  }
  return closestCorners(args);
};
