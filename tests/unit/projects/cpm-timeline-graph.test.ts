import { describe, it, expect } from 'vitest';
import {
  analyzeCriticalPath,
  extractNormalizedEdges,
  getPixelForTimeBinarySearch,
  wouldCauseCycle,
} from '@/features/projects/project-id/work-items/utils/cpm';
import {
  buildTimelineData,
  calculateDuration,
  formatCompactSchedule,
  formatToDateStr,
  parseDateOnly,
  formatTimelineDisplayDate,
  getDateAtPixelX,
  getStartOfWeek,
  getEndOfWeek,
  getISOWeekNumber,
  isLightHexColor,
  mapItemToBar,
  computeDependencyLines,
  type TimelineBarData,
} from '@/features/projects/project-id/work-items/components/views/TimelineView';
import {
  buildTimelineRowsLayout,
  resolveItemStateColumn,
} from '@/features/projects/project-id/work-items/components/views/timeline/timeline-rows.utils';
import type { Item } from '@/features/projects/project-id/work-items/types/item.types';

describe('CPM (Critical Path Method) & DAG Graph Engine', () => {
  function createTestItem(
    id: string,
    title: string,
    startStr: string,
    dueStr: string,
    relations: Array<{ type: string; targetWorkItemId: string }> = []
  ): Item {
    return {
      id,
      title,
      identifier: `TASK-${id}`,
      columnId: 'todo',
      startDate: startStr,
      dueDate: dueStr,
      relations: relations.map((r, i) => ({
        id: `rel-${id}-${i}`,
        type: r.type as any,
        targetWorkItemId: r.targetWorkItemId,
      })),
      priority: 'medium',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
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
      // Task B is blocked by Task A => Task A is the predecessor!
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

  describe('Cycle Detection (DFS 3-color)', () => {
    it('detects no cycle in a valid linear DAG', () => {
      const items = [
        createTestItem('A', 'Task A', '2026-01-01', '2026-01-02', [
          { type: 'blocks', targetWorkItemId: 'B' },
        ]),
        createTestItem('B', 'Task B', '2026-01-03', '2026-01-04', [
          { type: 'blocks', targetWorkItemId: 'C' },
        ]),
        createTestItem('C', 'Task C', '2026-01-05', '2026-01-06'),
      ];

      const result = analyzeCriticalPath(items);
      expect(result.hasCycle).toBe(false);
      expect(result.cycleNodeIds).toEqual([]);
      expect(result.topologicalOrder).toEqual(['A', 'B', 'C']);
    });

    it('detects cycle in circular dependencies A -> B -> C -> A gracefully', () => {
      const items = [
        createTestItem('A', 'Task A', '2026-01-01', '2026-01-02', [
          { type: 'blocks', targetWorkItemId: 'B' },
        ]),
        createTestItem('B', 'Task B', '2026-01-03', '2026-01-04', [
          { type: 'blocks', targetWorkItemId: 'C' },
        ]),
        createTestItem('C', 'Task C', '2026-01-05', '2026-01-06', [
          { type: 'blocks', targetWorkItemId: 'A' },
        ]),
      ];

      const result = analyzeCriticalPath(items);
      expect(result.hasCycle).toBe(true);
      expect(result.cycleNodeIds.length).toBeGreaterThanOrEqual(3);
      expect(result.criticalPathItemIds.size).toBe(0);
    });
  });

  describe('Critical Path Method (Forward/Backward Pass & Slack)', () => {
    it('identifies entire linear sequence as critical path', () => {
      // A (2 days) -> B (3 days) -> C (4 days) => Total = 9 days, all on critical path
      const items = [
        createTestItem('A', 'Task A', '2026-01-01', '2026-01-02', [
          { type: 'blocks', targetWorkItemId: 'B' },
        ]),
        createTestItem('B', 'Task B', '2026-01-03', '2026-01-05', [
          { type: 'blocks', targetWorkItemId: 'C' },
        ]),
        createTestItem('C', 'Task C', '2026-01-06', '2026-01-09'),
      ];

      const result = analyzeCriticalPath(items);
      expect(result.hasCycle).toBe(false);
      expect(result.projectDurationDays).toBe(9); // 2 + 3 + 4 = 9

      const nodeA = result.nodes.get('A')!;
      const nodeB = result.nodes.get('B')!;
      const nodeC = result.nodes.get('C')!;

      expect(nodeA.slackDays).toBe(0);
      expect(nodeB.slackDays).toBe(0);
      expect(nodeC.slackDays).toBe(0);

      expect(result.criticalPathItemIds.has('A')).toBe(true);
      expect(result.criticalPathItemIds.has('B')).toBe(true);
      expect(result.criticalPathItemIds.has('C')).toBe(true);
    });

    it('correctly calculates positive slack on non-critical parallel branch', () => {
      // Diamond Graph:
      // Start node: A (duration = 2)
      // Branch 1: B (duration = 2) -> Total A + B = 4
      // Branch 2: C (duration = 6) -> Total A + C = 8 (Longer!)
      // End node: D (duration = 3), depends on both B and C
      // Total project = A(2) + C(6) + D(3) = 11 days
      // Critical path: A -> C -> D
      // Non-critical node: B has slack = 6 - 2 = 4 days!
      const items = [
        createTestItem('A', 'Start', '2026-01-01', '2026-01-02', [
          { type: 'blocks', targetWorkItemId: 'B' },
          { type: 'blocks', targetWorkItemId: 'C' },
        ]),
        createTestItem('B', 'Short branch', '2026-01-03', '2026-01-04', [
          { type: 'blocks', targetWorkItemId: 'D' },
        ]),
        createTestItem('C', 'Long branch', '2026-01-03', '2026-01-08', [
          { type: 'blocks', targetWorkItemId: 'D' },
        ]),
        createTestItem('D', 'End', '2026-01-09', '2026-01-11'),
      ];

      const result = analyzeCriticalPath(items);
      expect(result.hasCycle).toBe(false);
      expect(result.projectDurationDays).toBe(11);

      const nodeB = result.nodes.get('B')!;
      const nodeC = result.nodes.get('C')!;

      expect(nodeC.slackDays).toBe(0);
      expect(nodeC.isCritical).toBe(true);

      // Node B should have 4 days of slack
      expect(nodeB.slackDays).toBe(4);
      expect(nodeB.isCritical).toBe(false);

      expect(result.criticalPathItemIds.has('A')).toBe(true);
      expect(result.criticalPathItemIds.has('C')).toBe(true);
      expect(result.criticalPathItemIds.has('D')).toBe(true);
      expect(result.criticalPathItemIds.has('B')).toBe(false);

      // Critical edges
      expect(result.criticalEdges.has('A->C')).toBe(true);
      expect(result.criticalEdges.has('C->D')).toBe(true);
      expect(result.criticalEdges.has('A->B')).toBe(false);
    });

    it('handles isolated tasks with no dependencies gracefully', () => {
      const items = [
        createTestItem('A', 'Task A', '2026-01-01', '2026-01-05'),
        createTestItem('B', 'Task B', '2026-01-06', '2026-01-10'),
      ];

      const result = analyzeCriticalPath(items);
      expect(result.hasCycle).toBe(false);
      expect(result.criticalPathItemIds.size).toBe(0); // No critical dependencies
    });

    it('detects schedule-violated edges locally when successor starts before predecessor due date', () => {
      const items = [
        createTestItem('A', 'Predecessor', '2026-01-05', '2026-01-10', [
          { type: 'blocks', targetWorkItemId: 'B' },
        ]),
        createTestItem('B', 'Overlapping Successor', '2026-01-08', '2026-01-12'),
      ];

      const result = analyzeCriticalPath(items);
      expect(result.violatedEdges?.has('A->B')).toBe(true);
    });
  });

  describe('High-Speed Coordinate Lookup (Binary Search vs Linear)', () => {
    it('produces identical coordinate output to linear calculation in O(log C)', () => {
      // Build 100 days of columns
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

      // Test random timestamp at day 45
      const testTime = startDate.getTime() + 45.5 * 86400000;
      const pixelX = getPixelForTimeBinarySearch(testTime, columns, false);

      // Day 45 * 50px + 0.5 * 50px = 2250 + 25 = 2275px
      expect(pixelX).toBeCloseTo(2275, 1);

      // Test boundary times
      const beforeMin = startDate.getTime() - 100000;
      expect(getPixelForTimeBinarySearch(beforeMin, columns, false)).toBe(0);

      const afterMax = startDate.getTime() + 150 * 86400000;
      expect(getPixelForTimeBinarySearch(afterMax, columns, false)).toBe(100 * 50);
    });
  });

  describe('Pre-connection Cycle Prevention (wouldCauseCycle)', () => {
    it('prevents circular dependency before API dispatch', () => {
      // Existing chain: A -> B -> C
      const existingEdges = [
        { fromId: 'A', toId: 'B', type: 'FS' as const },
        { fromId: 'B', toId: 'C', type: 'FS' as const },
      ];

      // Connecting C -> A would close the loop A -> B -> C -> A
      expect(wouldCauseCycle('C', 'A', existingEdges)).toBe(true);

      // Connecting B -> A would close the loop A -> B -> A
      expect(wouldCauseCycle('B', 'A', existingEdges)).toBe(true);

      // Self-loop A -> A
      expect(wouldCauseCycle('A', 'A', existingEdges)).toBe(true);

      // Valid new branch: C -> D or A -> D
      expect(wouldCauseCycle('C', 'D', existingEdges)).toBe(false);
      expect(wouldCauseCycle('A', 'D', existingEdges)).toBe(false);
    });
  });
});

describe('TimelineView Calculations & Granularity', () => {
  it('formats dates, durations, and ISO week boundaries accurately', () => {
    const testDate = new Date(2026, 8, 16);
    expect(formatToDateStr(testDate)).toBe('2026-09-16');

    const parsed = parseDateOnly('2026-09-16');
    expect(parsed?.getFullYear()).toBe(2026);
    expect(parsed?.getMonth()).toBe(8);
    expect(parsed?.getDate()).toBe(16);

    expect(formatTimelineDisplayDate('2026-09-28T16:41:55.848Z')).toBe('Sept 28, 2026');
    expect(formatTimelineDisplayDate('2026-10-08T16:41:55.848Z')).toBe('Oct 8, 2026');
    expect(formatTimelineDisplayDate(null)).toBe('');
    expect(formatTimelineDisplayDate(undefined)).toBe('');

    expect(calculateDuration(null, null).label).toBe('');
    expect(calculateDuration('2026-09-16', '2026-09-16').label).toBe('1 day');
    expect(calculateDuration('2026-09-16', '2026-09-20').label).toBe('5 days');
    expect(calculateDuration('2026-09-01', '2026-09-07').label).toBe('1 week');
    expect(calculateDuration('2026-09-01', '2026-09-14').label).toBe('2 weeks');
    expect(calculateDuration('2026-09-01', '2026-10-01').label).toBe('1 month');

    const monday = getStartOfWeek(testDate);
    expect(monday.getDay()).toBe(1);
    expect(monday.getDate()).toBe(14);
    const sunday = getEndOfWeek(testDate);
    expect(sunday.getDay()).toBe(0);
    expect(sunday.getDate()).toBe(20);
    expect(getISOWeekNumber(testDate)).toBe(38);
  });

  it('builds week, month, and quarter timeline columns and exact calendar-month groups', () => {
    const weekData = buildTimelineData('week', new Date(2026, 10, 30)); // Nov 30, 2026 (Monday)
    expect(weekData.columns.length).toBe(98);
    expect(weekData.columns[0].width).toBe(48);

    const totalSpan = weekData.tier1Groups.reduce((sum, g) => sum + g.spanCount, 0);
    expect(totalSpan).toBe(weekData.columns.length);

    // Nov 30, 2026 must end Nov 2026 and Dec 1, 2026 must begin Dec 2026
    const nov30Idx = weekData.columns.findIndex((c) => c.id === '2026-11-30');
    const dec01Idx = weekData.columns.findIndex((c) => c.id === '2026-12-01');
    expect(nov30Idx).toBeGreaterThanOrEqual(0);
    expect(dec01Idx).toBe(nov30Idx + 1);

    const novGroup = weekData.tier1Groups.find((g) => g.label === 'Nov 2026');
    const decGroup = weekData.tier1Groups.find((g) => g.label === 'Dec 2026');
    expect(novGroup).toBeDefined();
    expect(decGroup).toBeDefined();
    expect(novGroup!.startIndex + novGroup!.spanCount - 1).toBe(nov30Idx);
    expect(decGroup!.startIndex).toBe(dec01Idx);

    const monthData = buildTimelineData('month', new Date(2026, 8, 16));
    expect(monthData.columns.length).toBeGreaterThanOrEqual(28);
    expect(monthData.columns[0].width).toBe(84);
    expect(monthData.columns[0].primaryLabel).toMatch(/^W\d+$/);

    const quarterData = buildTimelineData('quarter', new Date(2026, 8, 16));
    expect(quarterData.columns.length).toBe(22);
    expect(quarterData.columns[0].width).toBe(110);
  });

  it('scales 1-day bar width accurately across Week, Month, and Quarter zooms without full-column snap', () => {
    const oneDayItem: Item = {
      id: 'item-1d',
      title: 'Single day task',
      identifier: 'FLUX-1',
      columnId: 'col-1',
      priority: 'medium',
      relations: [],
      startDate: '2026-12-01',
      dueDate: '2026-12-01',
      labels: [],
    };

    const weekCols = buildTimelineData('week', new Date(2026, 11, 1)).columns;
    const monthCols = buildTimelineData('month', new Date(2026, 11, 1)).columns;
    const quarterCols = buildTimelineData('quarter', new Date(2026, 11, 1)).columns;

    const weekBar = mapItemToBar(oneDayItem, weekCols, 'week');
    const monthBar = mapItemToBar(oneDayItem, monthCols, 'month');
    const quarterBar = mapItemToBar(oneDayItem, quarterCols, 'quarter');

    expect(weekBar.pixelWidth).toBeCloseTo(48, 1);
    expect(monthBar.pixelWidth).toBeCloseTo(12, 1);
    expect(quarterBar.pixelWidth).toBeLessThanOrEqual(12);
  });

  it('resolves exact calendar dates from pixel X across all zoom levels via getDateAtPixelX', () => {
    const monthCols = buildTimelineData('month', new Date(2026, 11, 1)).columns;
    const targetItem: Item = {
      id: 'item-wed',
      title: 'Wednesday task',
      identifier: 'FLUX-2',
      columnId: 'col-1',
      priority: 'low',
      relations: [],
      startDate: '2026-12-02',
      dueDate: '2026-12-02',
      labels: [],
    };

    const wedBar = mapItemToBar(targetItem, monthCols, 'month');
    const resolved = getDateAtPixelX(wedBar.pixelLeft + 2, monthCols);
    expect(formatToDateStr(resolved)).toBe('2026-12-02');

    const quarterCols = buildTimelineData('quarter', new Date(2026, 1, 15)).columns;
    const febIdx = quarterCols.findIndex((c) => c.id === 'month-2026-1');
    expect(febIdx).toBeGreaterThanOrEqual(0);
    const febStartPx = febIdx * 110;
    expect(formatToDateStr(getDateAtPixelX(febStartPx + 1, quarterCols))).toBe('2026-02-01');
    expect(formatToDateStr(getDateAtPixelX(febStartPx + 109, quarterCols))).toBe('2026-02-28');
  });

  it('supports grouping, sorting, stateId resolution, and compact schedule formatting', () => {
    expect(formatCompactSchedule('2026-11-30', '2026-11-30')).toEqual({
      dateLabel: 'Nov 30',
      durationShort: '1d',
    });
    expect(formatCompactSchedule('2026-11-12', '2026-11-15')).toEqual({
      dateLabel: 'Nov 12–15',
      durationShort: '4d',
    });
    expect(isLightHexColor('#FFFFFF')).toBe(true);
    expect(isLightHexColor('#0969DA')).toBe(false);

    const stateCols = [
      { id: 'state-todo', title: 'Todo', color: '#6B7280', items: [] },
      { id: 'state-prog', title: 'In Progress', color: '#0969DA', items: [] },
    ];
    const itemWithStateObj: Item = {
      id: 'it-1',
      title: 'Alpha',
      columnId: '',
      state: { id: 'state-prog', name: 'In Progress', color: '#0969DA' },
      priority: 'high',
      startDate: '2026-11-30',
      dueDate: '2026-11-30',
    };
    const unscheduledItem: Item = {
      id: 'it-2',
      title: 'Beta',
      columnId: 'state-todo',
      priority: 'low',
    };

    expect(resolveItemStateColumn(itemWithStateObj, stateCols)?.id).toBe('state-prog');

    const grouped = buildTimelineRowsLayout({
      items: [unscheduledItem, itemWithStateObj],
      stateList: stateCols,
      members: [],
      displayOptions: {
        properties: {
          id: true,
          assignee: true,
          startDate: false,
          dueDate: true,
          labels: true,
          priority: true,
          state: true,
          childWorkItemCount: false,
          subWorkItemCount: false,
          subItemCount: false,
          attachmentCount: false,
          attachment: false,
          link: false,
          dependencies: true,
          attach: false,
          createdOn: false,
          createdBy: false,
          updatedOn: false,
        },
        groupBy: 'state',
        subGroupBy: 'none',
        orderBy: 'priority',
        orderDirection: 'desc',
        showEmptyGroups: false,
        showChildWorkItems: true,
      },
      collapsedParentIds: new Set(),
      collapsedGroupKeys: new Set(),
      showScheduledOnly: true,
    });

    expect(grouped.visibleRowElements).toHaveLength(2);
    expect(grouped.visibleRowElements[0].type).toBe('group');
    expect(grouped.visibleRowElements[1].type).toBe('item');
  });

  it('maps items to timeline bars and computes dependency connector lines', () => {
    const { columns } = buildTimelineData('week', new Date(2026, 8, 16));
    const datedItem = {
      id: 'item-a',
      title: 'Task A',
      columnId: 'col-1',
      priority: 'medium',
      relations: [{ id: 'rel-1', type: 'blocks', targetId: 'item-b', targetWorkItemId: 'item-b' }],
      startDate: '2026-09-16',
      dueDate: '2026-09-18',
      labels: [],
    } as unknown as Item;
    const undatedItem = {
      id: 'item-b',
      title: 'Task B',
      columnId: 'col-1',
      priority: 'none',
      relations: [],
      labels: [],
    } as unknown as Item;

    const barA = mapItemToBar(datedItem, columns, 'week');
    expect(barA.hasDates).toBe(true);
    expect(barA.pixelWidth).toBeGreaterThan(0);
    expect(barA.durationLabel).toBe('3 days');

    const barB = mapItemToBar(undatedItem, columns, 'week');
    expect(barB.hasDates).toBe(false);
    expect(barB.durationLabel).toBe('');

    const barDataMap = new Map<string, TimelineBarData>([
      ['item-a', { item: datedItem, hasDates: true, pixelLeft: 100, pixelWidth: 50, durationDays: 3, durationLabel: '3 days' }],
      ['item-b', { item: undatedItem, hasDates: true, pixelLeft: 200, pixelWidth: 50, durationDays: 3, durationLabel: '3 days' }],
    ]);
    const rowYMap = new Map<string, number>([
      ['item-a', 50],
      ['item-b', 100],
    ]);
    const lines = computeDependencyLines([datedItem, undatedItem], barDataMap, rowYMap);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      fromItemId: 'item-a',
      toItemId: 'item-b',
      type: 'FS',
      fromX: 150,
      toX: 200,
      violated: false,
    });

    // Backwards FS dependency (pred due Nov 25 > succ start Nov 21) must always flag violated
    // even when server violatedEdges set is passed empty
    const latePred: Item = {
      id: 'flux-24',
      title: 'Write algorithm pseudo-code',
      columnId: 'col-1',
      priority: 'medium',
      startDate: '2026-11-25',
      dueDate: '2026-11-25',
      relations: [{ id: 'rel-v', type: 'blocks', targetWorkItemId: 'flux-23' }],
    };
    const earlySucc: Item = {
      id: 'flux-23',
      title: 'Draft Section 2',
      columnId: 'col-1',
      priority: 'medium',
      startDate: '2026-11-21',
      dueDate: '2026-12-01',
      relations: [],
    };
    const vBars = new Map<string, TimelineBarData>([
      ['flux-24', { item: latePred, hasDates: true, pixelLeft: 300, pixelWidth: 48, durationDays: 1, durationLabel: '1 day' }],
      ['flux-23', { item: earlySucc, hasDates: true, pixelLeft: 100, pixelWidth: 528, durationDays: 11, durationLabel: '11 days' }],
    ]);
    const vRows = new Map<string, number>([
      ['flux-23', 144],
      ['flux-24', 176],
    ]);
    const vLines = computeDependencyLines([latePred, earlySucc], vBars, vRows, undefined, new Set());
    expect(vLines).toHaveLength(1);
    expect(vLines[0].violated).toBe(true);
    expect(vLines[0].status).toBe('violated');
  });
});
