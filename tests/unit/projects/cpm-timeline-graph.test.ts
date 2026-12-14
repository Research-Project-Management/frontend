import { describe, it, expect } from 'vitest';
import { fromPartial } from '@total-typescript/shoehorn';
import {
  EMPTY_CPM_ANALYSIS,
  computeDurationDays,
  extractNormalizedEdges,
  getPixelForTimeBinarySearch,
  hydrateServerCpmResult,
  parseDateOnly,
} from '@/features/projects/project-id/work-items/utils/cpm';
import type {
  Item,
  RelationType,
  ServerCpmAnalysisDto,
} from '@/features/projects/project-id/work-items/types/item.types';

describe('CPM Hydration, Edge Normalization & Coordinate Binary Search', () => {
  function createTestItem(
    id: string,
    title: string,
    startStr: string,
    dueStr: string,
    relations: Array<{ type: RelationType; targetWorkItemId: string }> = [],
  ): Item {
    return fromPartial<Item>({
      id,
      title,
      identifier: `TASK-${id}`,
      columnId: 'todo',
      startDate: startStr,
      dueDate: dueStr,
      relations: relations.map((r, i) => ({
        id: `rel-${id}-${i}`,
        type: r.type,
        targetWorkItemId: r.targetWorkItemId,
      })),
      priority: 'medium',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  }

  describe('Relation Normalization & Inversion Symmetry', () => {
    it('normalizes "blocks" from A to B as edge A -> B', () => {
      const items = [
        createTestItem('A', 'Task A', '2026-01-01', '2026-01-05', [
          { type: 'blocks', targetWorkItemId: 'B' },
        ]),
        createTestItem('B', 'Task B', '2026-01-06', '2026-01-10'),
      ];

      const edges = extractNormalizedEdges(items);
      expect(edges).toHaveLength(1);
      expect(edges[0]).toEqual({ fromId: 'A', toId: 'B', type: 'FS' });
    });

    it('inverts "blocked_by" from B to A so edge is correctly A -> B (A precedes B)', () => {
      const items = [
        createTestItem('A', 'Task A', '2026-01-01', '2026-01-05'),
        createTestItem('B', 'Task B', '2026-01-06', '2026-01-10', [
          { type: 'blocked_by', targetWorkItemId: 'A' },
        ]),
      ];

      const edges = extractNormalizedEdges(items);
      expect(edges).toHaveLength(1);
      expect(edges[0]).toEqual({ fromId: 'A', toId: 'B', type: 'FS' });
    });

    it('deduplicates reciprocal relations (A blocks B AND B is blocked_by A)', () => {
      const items = [
        createTestItem('A', 'Task A', '2026-01-01', '2026-01-05', [
          { type: 'blocks', targetWorkItemId: 'B' },
        ]),
        createTestItem('B', 'Task B', '2026-01-06', '2026-01-10', [
          { type: 'blocked_by', targetWorkItemId: 'A' },
        ]),
      ];

      const edges = extractNormalizedEdges(items);
      expect(edges).toHaveLength(1);
      expect(edges[0]).toEqual({ fromId: 'A', toId: 'B', type: 'FS' });
    });
  });

  describe('Date Parsing, Duration & Server CPM Hydration', () => {
    it('parses YYYY-MM-DD dates and computes inclusive durations accurately', () => {
      const parsed = parseDateOnly('2026-09-16');
      expect(parsed?.getFullYear()).toBe(2026);
      expect(parsed?.getMonth()).toBe(8);
      expect(parsed?.getDate()).toBe(16);

      expect(computeDurationDays('2026-09-16', '2026-09-16')).toBe(1);
      expect(computeDurationDays('2026-09-16', '2026-09-20')).toBe(5);
      expect(computeDurationDays(null, null)).toBe(1);
      expect(EMPTY_CPM_ANALYSIS.hasCycle).toBe(false);
    });

    it('hydrates ServerCpmAnalysisDto into CpmAnalysisResult with local item dates', () => {
      const items = [
        createTestItem('A', 'Start', '2026-01-01', '2026-01-02'),
        createTestItem('B', 'Short branch', '2026-01-03', '2026-01-04'),
        createTestItem('C', 'Long branch', '2026-01-03', '2026-01-08'),
      ];
      const dto: ServerCpmAnalysisDto = {
        nodes: {
          A: {
            id: 'A',
            title: 'Start',
            durationDays: 2,
            es: 0,
            ef: 2,
            ls: 0,
            lf: 2,
            totalFloat: 0,
            freeFloat: 0,
            isCritical: true,
            predecessors: [],
            successors: ['B', 'C'],
            hasActualDates: true,
          },
          B: {
            id: 'B',
            title: 'Short branch',
            durationDays: 2,
            es: 2,
            ef: 4,
            ls: 6,
            lf: 8,
            totalFloat: 4,
            freeFloat: 4,
            isCritical: false,
            predecessors: ['A'],
            successors: [],
            hasActualDates: true,
          },
          C: {
            id: 'C',
            title: 'Long branch',
            durationDays: 6,
            es: 2,
            ef: 8,
            ls: 2,
            lf: 8,
            totalFloat: 0,
            freeFloat: 0,
            isCritical: true,
            predecessors: ['A'],
            successors: [],
            hasActualDates: true,
          },
        },
        criticalPathItemIds: ['A', 'C'],
        criticalEdges: ['A->C'],
        violatedEdges: [],
        hasCycle: false,
        cycleNodeIds: [],
        projectDurationDays: 8,
        topologicalOrder: ['A', 'B', 'C'],
      };

      const hydrated = hydrateServerCpmResult(dto, items);
      expect(hydrated.projectDurationDays).toBe(8);
      expect(hydrated.criticalPathItemIds.has('A')).toBe(true);
      expect(hydrated.criticalPathItemIds.has('C')).toBe(true);
      expect(hydrated.criticalPathItemIds.has('B')).toBe(false);
      expect(hydrated.criticalEdges.has('A->C')).toBe(true);
      expect(hydrated.nodes.get('B')?.slackDays).toBe(4);
      expect(hydrated.nodes.get('A')?.startDate?.getDate()).toBe(1);
    });
  });

  describe('High-Speed Coordinate Lookup (Binary Search vs Linear)', () => {
    it('produces identical coordinate output to linear calculation in O(log C)', () => {
      const startDate = new Date(2026, 0, 1);
      const columns = Array.from({ length: 100 }, (_, i) => {
        const s = new Date(startDate.getTime() + i * 86400000);
        const e = new Date(s.getTime() + 86400000 - 1);
        return {
          startDate: s,
          endDate: e,
          width: 50,
        };
      });

      const testTime = startDate.getTime() + 45.5 * 86400000;
      const pixelX = getPixelForTimeBinarySearch(testTime, columns, false);
      expect(pixelX).toBeCloseTo(2275, 1);

      const beforeMin = startDate.getTime() - 100000;
      expect(getPixelForTimeBinarySearch(beforeMin, columns, false)).toBe(0);

      const afterMax = startDate.getTime() + 150 * 86400000;
      expect(getPixelForTimeBinarySearch(afterMax, columns, false)).toBe(100 * 50);
    });
  });
});
