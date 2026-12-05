/**
 * cpm.ts
 *
 * Thin client-side hydration & pixel-coordinate helpers for Server CPM Analysis
 * (`GET /api/v1/projects/:projectId/work-items/cpm`).
 * All Critical Path Method (CPM), topological sort, and cycle detection live on the backend.
 */

import type {
  Item,
  CpmDependencyType,
  CpmEdge,
  CpmNode,
  CpmAnalysisResult,
  ServerCpmAnalysisDto,
} from '@/features/projects/project-id/work-items/types/item.types';

export type { CpmDependencyType, CpmEdge, CpmNode, CpmAnalysisResult, ServerCpmAnalysisDto };

export const EMPTY_CPM_ANALYSIS: CpmAnalysisResult = {
  nodes: new Map(),
  criticalPathItemIds: new Set(),
  criticalEdges: new Set(),
  violatedEdges: new Set(),
  hasCycle: false,
  cycleNodeIds: [],
  projectDurationDays: 0,
  topologicalOrder: [],
};

export function parseDateOnly(dateStr?: string | null): Date | null {
  if (!dateStr) return null;
  const parts = dateStr.slice(0, 10).split('-');
  if (parts.length === 3) {
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const day = parseInt(parts[2], 10);
    if (!isNaN(year) && !isNaN(month) && !isNaN(day)) {
      return new Date(year, month, day, 0, 0, 0, 0);
    }
  }
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return null;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/**
 * Calculates duration in days (minimum 1 day).
 */
export function computeDurationDays(startDate?: string | null, dueDate?: string | null): number {
  const start = parseDateOnly(startDate);
  const due = parseDateOnly(dueDate);
  if (start && due) {
    const diffMs = due.getTime() - start.getTime();
    const days = Math.round(diffMs / (1000 * 60 * 60 * 24)) + 1;
    return Math.max(1, days);
  }
  return 1;
}

/**
 * Hydrates a ServerCpmAnalysisDto returned by GET /api/v1/projects/:projectId/work-items/cpm
 * into the CpmAnalysisResult structure consumed by TimelineView.
 */
export function hydrateServerCpmResult(dto: ServerCpmAnalysisDto, items: Item[] = []): CpmAnalysisResult {
  const itemById = new Map<string, Item>(items.map((it) => [it.id, it]));
  const nodes = new Map<string, CpmNode>();

  if (dto?.nodes && typeof dto.nodes === 'object') {
    for (const [id, n] of Object.entries(dto.nodes)) {
      const localItem = itemById.get(id);
      nodes.set(id, {
        id: n.id || id,
        title: n.title || localItem?.title || '',
        durationDays: n.durationDays ?? 1,
        startDate: parseDateOnly(localItem?.startDate),
        dueDate: parseDateOnly(localItem?.dueDate),
        earliestStart: n.es ?? 0,
        earliestFinish: n.ef ?? 1,
        latestStart: n.ls ?? 0,
        latestFinish: n.lf ?? 1,
        slackDays: n.totalFloat ?? 0,
        isCritical: Boolean(n.isCritical),
        predecessors: Array.isArray(n.predecessors) ? n.predecessors : [],
        successors: Array.isArray(n.successors) ? n.successors : [],
      });
    }
  }

  return {
    nodes,
    criticalPathItemIds: new Set(Array.isArray(dto?.criticalPathItemIds) ? dto.criticalPathItemIds : []),
    criticalEdges: new Set(Array.isArray(dto?.criticalEdges) ? dto.criticalEdges : []),
    violatedEdges: new Set(Array.isArray(dto?.violatedEdges) ? dto.violatedEdges : []),
    hasCycle: Boolean(dto?.hasCycle),
    cycleNodeIds: Array.isArray(dto?.cycleNodeIds) ? dto.cycleNodeIds : [],
    projectDurationDays: dto?.projectDurationDays ?? 0,
    topologicalOrder: Array.isArray(dto?.topologicalOrder) ? dto.topologicalOrder : [],
  };
}

/**
 * Fast O(log C) binary search to resolve pixel X position for a timestamp.
 * Replaces O(C) linear iteration across columns.
 */
export function getPixelForTimeBinarySearch(
  time: number,
  columns: Array<{ startDate: Date; endDate: Date; width: number }>,
  isEnd = false
): number {
  const len = columns.length;
  if (len === 0) return 0;

  const minTime = columns[0].startDate.getTime();
  const maxTime = columns[len - 1].endDate.getTime();

  let totalWidth = 0;
  for (let i = 0; i < len; i++) totalWidth += columns[i].width;

  if (time <= minTime) return 0;
  if (time >= maxTime) return totalWidth;

  let low = 0;
  let high = len - 1;
  let foundIdx = -1;

  while (low <= high) {
    const mid = (low + high) >>> 1;
    const colStart = columns[mid].startDate.getTime();
    const colEnd = columns[mid].endDate.getTime();
    if (time >= colStart && time <= colEnd) {
      foundIdx = mid;
      break;
    } else if (time < colStart) {
      high = mid - 1;
    } else {
      low = mid + 1;
    }
  }

  if (foundIdx === -1) {
    foundIdx = Math.max(0, Math.min(len - 1, low));
  }

  let accX = 0;
  for (let i = 0; i < foundIdx; i++) accX += columns[i].width;

  const col = columns[foundIdx];
  const colStart = col.startDate.getTime();
  const colEnd = col.endDate.getTime();
  const span = Math.max(1, colEnd - colStart);
  const ratio = Math.max(0, Math.min(1, (time - colStart) / span));

  return accX + (isEnd && ratio === 0 ? col.width : ratio * col.width);
}

/**
 * Normalizes bidirectional work item relations into deduplicated directed dependency edges
 * (`fromId -> toId` with `FS` / `SS` / `FF` / `SF` type) for Gantt dependency arrow rendering.
 */
export function extractNormalizedEdges(items: Item[]): CpmEdge[] {
  const edges: CpmEdge[] = [];
  const validIds = new Set(items.map((i) => i.id));
  const seenEdges = new Set<string>();

  for (const item of items) {
    const relations =
      (item.relations as Array<{ targetWorkItemId?: string; targetId?: string; type?: string }>) || [];
    if (!Array.isArray(relations) || relations.length === 0) continue;

    for (const rel of relations) {
      const rawType = rel?.type;
      const targetId = rel?.targetWorkItemId || rel?.targetId;
      if (!rawType || !targetId || !validIds.has(targetId) || item.id === targetId) continue;

      const type = String(rawType).toLowerCase();
      let fromId: string;
      let toId: string;
      let depType: CpmDependencyType;

      switch (type) {
        case 'blocks':
        case 'finish_to_start':
        case 'fs':
        case 'precedes':
          fromId = item.id;
          toId = targetId;
          depType = 'FS';
          break;
        case 'blocked_by':
        case 'succeeds':
          fromId = targetId;
          toId = item.id;
          depType = 'FS';
          break;
        case 'starts_before':
        case 'start_to_start':
        case 'ss':
          fromId = item.id;
          toId = targetId;
          depType = 'SS';
          break;
        case 'starts_after':
          fromId = targetId;
          toId = item.id;
          depType = 'SS';
          break;
        case 'finishes_before':
        case 'finish_to_finish':
        case 'ff':
          fromId = item.id;
          toId = targetId;
          depType = 'FF';
          break;
        case 'finishes_after':
          fromId = targetId;
          toId = item.id;
          depType = 'FF';
          break;
        case 'start_to_finish':
        case 'sf':
          fromId = item.id;
          toId = targetId;
          depType = 'SF';
          break;
        default:
          continue;
      }

      const edgeKey = `${fromId}->${toId}:${depType}`;
      if (!seenEdges.has(edgeKey)) {
        seenEdges.add(edgeKey);
        edges.push({ fromId, toId, type: depType });
      }
    }
  }

  return edges;
}
