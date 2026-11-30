'use client';

import React, {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { cn } from '@/shared/lib/utils';
import { useMediaQuery } from '@/shared/hooks/use-media-query';
import { STORAGE_KEYS } from '@/config/storage-keys';
import {
  useAddRelationMutation,
  useProjectCpmQuery,
} from '@/features/projects/project-id/work-items/hooks/use-relation';
import {
  ItemHelpers,
  resolveColumnId,
} from '@/features/projects/project-id/work-items/utils/item';
import {
  analyzeCriticalPath,
  hydrateServerCpmResult,
} from '@/features/projects/project-id/work-items/utils/cpm';
import type {
  Item,
  TimelineBarData,
  TimelineViewProps,
  TimelineZoom,
} from '@/features/projects/project-id/work-items/types/item.types';
import {
  buildTimelineData,
  COLUMN_WIDTHS,
  computeDependencyLines,
  DEFAULT_SIDEBAR_WIDTH,
  EMPTY_ARRAY,
  formatToDateStr,
  getDateAtPixelX,
  HEADER_HEIGHT,
  mapItemToBar,
  MONTH_NAMES_FULL,
  ROW_HEIGHT,
} from '@/features/projects/project-id/work-items/utils/timeline';
import { TimelineTopControls } from './timeline/TimelineTopControls';
import { TimelineGridHeader } from './timeline/TimelineGridHeader';
import { TimelineRowList } from './timeline/TimelineRowList';
import {
  type ActiveConnectionDrag,
  DependencyOverlay,
} from './timeline/DependencyOverlay';
import { TimelineBottomAddBar } from './timeline/TimelineBottomAddBar';
import {
  buildTimelineRowsLayout,
  type TimelineRowElement,
} from './timeline/timeline-rows.utils';

export * from '@/features/projects/project-id/work-items/types/item.types';
export * from '@/features/projects/project-id/work-items/utils/timeline';
export { TimelineBottomAddBar } from './timeline/TimelineBottomAddBar';

function safeGetStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch (_err) {
    // Ignore storage access errors in restricted browser contexts
    return null;
  }
}

function safeSetStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch (_err) {
    // Ignore storage quota or privacy errors in restricted browser contexts
  }
}

export const TimelineView = memo(function TimelineView({
  items = EMPTY_ARRAY,
  columns,
  projectStates,
  projectId = '',
  members = EMPTY_ARRAY,
  labels = EMPTY_ARRAY,
  labelMap,
  displayOptions,
  onAddItem,
  onEditItem,
  onUpdateItem,
  isReadOnly = false,
}: TimelineViewProps) {
  const [zoom, setZoom] = useState<TimelineZoom>('week');
  const [showCriticalPath, setShowCriticalPath] = useState(false);
  const [showScheduledOnly, setShowScheduledOnly] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState<number>(DEFAULT_SIDEBAR_WIDTH);
  const isSmallScreen = useMediaQuery('(max-width: 639px)');
  const effectiveSidebarWidth = isSmallScreen ? Math.min(sidebarWidth, 160) : sidebarWidth;
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [scrollLeftPx, setScrollLeftPx] = useState(0);
  const [highlightedItemId, setHighlightedItemId] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const mainScrollRef = useRef<HTMLDivElement>(null);
  const scrollRafRef = useRef<number | null>(null);
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { data: serverCpm } = useProjectCpmQuery(projectId, Boolean(projectId));
  const cpmAnalysis = useMemo(
    () =>
      serverCpm
        ? hydrateServerCpmResult(serverCpm, items)
        : analyzeCriticalPath(items),
    [serverCpm, items]
  );

  useEffect(() => {
    const savedZoom = safeGetStorage(STORAGE_KEYS.TIMELINE_ZOOM);
    if (savedZoom === 'week' || savedZoom === 'month' || savedZoom === 'quarter') {
      setZoom(savedZoom);
    }
    const savedWidth = safeGetStorage(STORAGE_KEYS.TIMELINE_SIDEBAR_WIDTH);
    if (savedWidth) {
      const val = parseInt(savedWidth, 10);
      if (!isNaN(val) && val >= 200 && val <= 650) {
        setSidebarWidth(val === 280 ? DEFAULT_SIDEBAR_WIDTH : val);
      }
    }
  }, []);

  useEffect(() => {
    return () => {
      if (scrollRafRef.current !== null) {
        cancelAnimationFrame(scrollRafRef.current);
      }
      if (highlightTimerRef.current !== null) {
        clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  const handleZoomChange = useCallback((newZoom: TimelineZoom) => {
    setZoom(newZoom);
    if (typeof window !== 'undefined') {
      safeSetStorage(STORAGE_KEYS.TIMELINE_ZOOM, newZoom);
    }
  }, []);

  const handleSidebarResizePointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startWidth = effectiveSidebarWidth;
    const minW = isSmallScreen ? 120 : 220;
    const maxW = isSmallScreen ? 200 : 650;
    let latestWidth = startWidth;

    const onPointerMove = (moveEvent: PointerEvent) => {
      latestWidth = Math.min(maxW, Math.max(minW, startWidth + (moveEvent.clientX - startX)));
      setSidebarWidth(latestWidth);
    };

    const onPointerUp = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      if (!isSmallScreen) {
        safeSetStorage(STORAGE_KEYS.TIMELINE_SIDEBAR_WIDTH, String(latestWidth));
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  };

  const { columns: timelineColumns, tier1Groups, currentColumnIndex } = useMemo(
    () => buildTimelineData(zoom, new Date(), items),
    [zoom, items]
  );

  const totalTimelineWidth = useMemo(
    () => timelineColumns.reduce((acc, col) => acc + col.width, 0),
    [timelineColumns]
  );

  const barDataMap = useMemo(() => {
    const map = new Map<string, TimelineBarData>();
    for (const item of items) {
      map.set(item.id, mapItemToBar(item, timelineColumns, zoom));
    }
    return map;
  }, [items, timelineColumns, zoom]);

  const showChildWorkItems = displayOptions?.showChildWorkItems ?? true;

  const visibleScopeItems = useMemo(
    () =>
      showChildWorkItems
        ? items
        : items.filter((it) => !ItemHelpers.isChildItem(it)),
    [items, showChildWorkItems]
  );

  const scheduledCount = useMemo(() => {
    let count = 0;
    for (const item of visibleScopeItems) {
      if (item.startDate || item.dueDate) count++;
    }
    return count;
  }, [visibleScopeItems]);

  const visiblePeriodLabel = useMemo(() => {
    if (timelineColumns.length === 0) return '';
    const d = getDateAtPixelX(Math.max(0, scrollLeftPx + 24), timelineColumns);
    if (zoom === 'quarter') {
      const q = Math.floor(d.getMonth() / 3) + 1;
      return `Q${q} ${d.getFullYear()}`;
    }
    return `${MONTH_NAMES_FULL[d.getMonth()]} ${d.getFullYear()}`;
  }, [scrollLeftPx, timelineColumns, zoom]);

  const handleMainScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    const nextLeft = e.currentTarget.scrollLeft;
    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = null;
      setScrollLeftPx(nextLeft);
    });
  }, []);

  const scrollToToday = useCallback(() => {
    const el = mainScrollRef.current;
    if (!el || currentColumnIndex === -1) return;
    const colWidth = COLUMN_WIDTHS[zoom];
    const timelineViewportWidth = Math.max(200, el.clientWidth - effectiveSidebarWidth);
    const targetLeft =
      currentColumnIndex * colWidth - timelineViewportWidth / 2 + colWidth / 2;
    el.scrollTo({
      left: Math.max(0, targetLeft),
      behavior: 'smooth',
    });
  }, [currentColumnIndex, zoom, effectiveSidebarWidth]);

  useEffect(() => {
    const timer = setTimeout(() => {
      scrollToToday();
    }, 80);
    return () => clearTimeout(timer);
  }, [zoom, scrollToToday]);

  const handleToggleFullscreen = useCallback(() => {
    if (!containerRef.current) return;
    if (!isFullscreen) {
      if (containerRef.current.requestFullscreen) {
        containerRef.current.requestFullscreen().catch((_err) => {
          // Ignore browser fullscreen permission rejection
        });
      }
      setIsFullscreen(true);
    } else {
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch((_err) => {
          // Ignore fullscreen exit rejection
        });
      }
      setIsFullscreen(false);
    }
  }, [isFullscreen]);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  const [collapsedParentIds, setCollapsedParentIds] = useState<Set<string>>(new Set());
  const [collapsedGroupKeys, setCollapsedGroupKeys] = useState<Set<string>>(new Set());

  const toggleExpandChildren = useCallback((parentId: string) => {
    setCollapsedParentIds((prev) => {
      const next = new Set(prev);
      if (next.has(parentId)) next.delete(parentId);
      else next.add(parentId);
      return next;
    });
  }, []);

  const toggleGroupCollapse = useCallback((groupKey: string) => {
    setCollapsedGroupKeys((prev) => {
      const next = new Set(prev);
      if (next.has(groupKey)) next.delete(groupKey);
      else next.add(groupKey);
      return next;
    });
  }, []);

  const stateList = useMemo(
    () => (projectStates && projectStates.length > 0 ? projectStates : columns),
    [projectStates, columns]
  );

  const { visibleRowElements, rowYMap, totalContentHeight } = useMemo(
    () =>
      buildTimelineRowsLayout({
        items,
        stateList,
        members,
        labels,
        labelMap,
        displayOptions,
        collapsedParentIds,
        collapsedGroupKeys,
        showScheduledOnly,
      }),
    [
      items,
      stateList,
      members,
      labels,
      labelMap,
      displayOptions,
      collapsedParentIds,
      collapsedGroupKeys,
      showScheduledOnly,
    ]
  );

  const scrollToItemBar = useCallback(
    (itemId: string) => {
      const el = mainScrollRef.current;
      const bar = barDataMap.get(itemId);
      if (!el || !bar || !bar.hasDates) return;

      const timelineViewportWidth = Math.max(200, el.clientWidth - effectiveSidebarWidth);
      const barCenter = bar.pixelLeft + bar.pixelWidth / 2;
      const targetLeft = Math.max(0, barCenter - timelineViewportWidth / 2);

      el.scrollTo({ left: targetLeft, behavior: 'smooth' });

      setHighlightedItemId(itemId);
      if (highlightTimerRef.current !== null) {
        clearTimeout(highlightTimerRef.current);
      }
      highlightTimerRef.current = setTimeout(() => {
        setHighlightedItemId(null);
      }, 1400);
    },
    [barDataMap, effectiveSidebarWidth]
  );

  const depLines = useMemo(
    () =>
      computeDependencyLines(
        items,
        barDataMap,
        rowYMap,
        showCriticalPath ? cpmAnalysis.criticalEdges : undefined,
        cpmAnalysis.violatedEdges
      ),
    [
      items,
      barDataMap,
      rowYMap,
      showCriticalPath,
      cpmAnalysis.criticalEdges,
      cpmAnalysis.violatedEdges,
    ]
  );

  const violatedCount = useMemo(
    () => depLines.filter((l) => l.violated).length,
    [depLines]
  );

  const rightConnectorItemIds = useMemo(() => {
    const ids = new Set<string>();
    for (const line of depLines) {
      if (line.dependencyType === 'FS' || line.dependencyType === 'FF' || line.type === 'FS' || line.type === 'FF') {
        ids.add(line.fromItemId);
      }
      if (line.dependencyType === 'SF' || line.dependencyType === 'FF' || line.type === 'SF' || line.type === 'FF') {
        ids.add(line.toItemId);
      }
    }
    return ids;
  }, [depLines]);

  const handleEmptyTrackClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>, item: Item) => {
      if (isReadOnly || !onUpdateItem) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const clickX = Math.max(0, e.clientX - rect.left);
      const clickedDate = getDateAtPixelX(clickX, timelineColumns);
      const dateStr = formatToDateStr(clickedDate);
      onUpdateItem({
        id: item.id,
        startDate: dateStr,
        dueDate: dateStr,
      });
    },
    [isReadOnly, onUpdateItem, timelineColumns]
  );

  const [activeDrag, setActiveDrag] = useState<ActiveConnectionDrag | null>(null);
  const { createDependencyWithCycleCheck } = useAddRelationMutation();
  const visibleRowsRef = useRef<TimelineRowElement[]>(visibleRowElements);
  visibleRowsRef.current = visibleRowElements;
  const itemsRef = useRef<Item[]>(items);
  itemsRef.current = items;
  const sidebarWidthRef = useRef<number>(effectiveSidebarWidth);
  sidebarWidthRef.current = effectiveSidebarWidth;

  const handleStartConnect = useCallback(
    (sourceItemId: string, side: 'start' | 'end', startX: number, startY: number) => {
      if (isReadOnly) return;
      const sourceType: 'blocks' | 'blocked_by' =
        side === 'end' ? 'blocks' : 'blocked_by';
      setActiveDrag({
        sourceItemId,
        sourceType,
        startX,
        startY,
        currentX: startX,
        currentY: startY,
        hoveredItemId: null,
      });

      const onPointerMove = (e: PointerEvent) => {
        const scrollEl = mainScrollRef.current;
        if (!scrollEl) return;
        const rect = scrollEl.getBoundingClientRect();
        const x =
          e.clientX - rect.left + scrollEl.scrollLeft - sidebarWidthRef.current;
        const y = e.clientY - rect.top + scrollEl.scrollTop - HEADER_HEIGHT;

        let targetId: string | null = null;
        for (const row of visibleRowsRef.current) {
          if (row.type === 'item' && y >= row.y && y < row.y + ROW_HEIGHT) {
            if (row.item.id !== sourceItemId) {
              targetId = row.item.id;
            }
            break;
          }
        }

        setActiveDrag((prev) =>
          prev
            ? {
                ...prev,
                currentX: x,
                currentY: Math.max(0, y),
                hoveredItemId: targetId,
              }
            : null
        );
      };

      const onPointerUp = () => {
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);

        setActiveDrag((currentDrag) => {
          if (
            currentDrag &&
            currentDrag.hoveredItemId &&
            currentDrag.hoveredItemId !== currentDrag.sourceItemId
          ) {
            const fromId =
              currentDrag.sourceType === 'blocks'
                ? currentDrag.sourceItemId
                : currentDrag.hoveredItemId;
            const toId =
              currentDrag.sourceType === 'blocks'
                ? currentDrag.hoveredItemId
                : currentDrag.sourceItemId;

            createDependencyWithCycleCheck(fromId, toId, itemsRef.current, {
              type: 'blocks',
            });
          }
          return null;
        });
      };

      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
    },
    [isReadOnly, createDependencyWithCycleCheck]
  );

  const defaultColId = useMemo(() => {
    const defaultCol = columns.find((c) => c.isDefault) || columns[0];
    return defaultCol ? resolveColumnId(defaultCol) : 'backlog';
  }, [columns]);

  const currentCol =
    currentColumnIndex >= 0 ? timelineColumns[currentColumnIndex] : null;
  const currentColLeft =
    currentColumnIndex >= 0
      ? timelineColumns
          .slice(0, currentColumnIndex)
          .reduce((acc, c) => acc + c.width, 0)
      : 0;
  const currentColWidth = currentCol?.width || 0;

  return (
    <div
      ref={containerRef}
      className={cn(
        'flex flex-col flex-1 h-full w-full min-h-0 select-none relative',
        isFullscreen && 'fixed inset-0 z-50 bg-background'
      )}
    >
      <TimelineTopControls
        zoom={zoom}
        onZoomChange={handleZoomChange}
        onTodayClick={scrollToToday}
        isFullscreen={isFullscreen}
        onToggleFullscreen={handleToggleFullscreen}
        visiblePeriodLabel={visiblePeriodLabel}
        scheduledCount={scheduledCount}
        totalCount={visibleScopeItems.length}
        showScheduledOnly={showScheduledOnly}
        onToggleScheduledOnly={() => setShowScheduledOnly((prev) => !prev)}
        showCriticalPath={showCriticalPath}
        onToggleCriticalPath={() => setShowCriticalPath((prev) => !prev)}
        criticalCount={cpmAnalysis.criticalPathItemIds.size}
        violatedCount={violatedCount}
        hasCycle={cpmAnalysis.hasCycle}
      />

      <div
        ref={mainScrollRef}
        onScroll={handleMainScroll}
        className="flex-1 overflow-auto select-none bg-background relative min-h-0 interactive-scrollbar"
      >
        <div
          style={{ minWidth: `${effectiveSidebarWidth + totalTimelineWidth}px` }}
          className="relative flex flex-col min-h-full"
        >
          <TimelineGridHeader
            sidebarWidth={effectiveSidebarWidth}
            totalTimelineWidth={totalTimelineWidth}
            zoom={zoom}
            tier1Groups={tier1Groups}
            timelineColumns={timelineColumns}
            onSidebarResizePointerDown={handleSidebarResizePointerDown}
          />

          <div
            style={{ minHeight: `${totalContentHeight}px` }}
            className="relative flex-1 flex flex-col"
          >
            <div
              style={{
                left: `${effectiveSidebarWidth}px`,
                width: `${totalTimelineWidth}px`,
              }}
              className="absolute top-0 bottom-0 pointer-events-none z-0 flex"
            >
              {timelineColumns.map((col, idx) => (
                <div
                  key={`grid-${col.id}`}
                  style={{ width: `${col.width}px` }}
                  className={cn(
                    'shrink-0 border-r border-border h-full',
                    col.isWeekend && 'bg-muted/15',
                    col.isWeekStart && idx > 0 && 'border-l border-l-foreground/10'
                  )}
                />
              ))}

              {currentCol && (
                <div
                  aria-hidden="true"
                  style={{
                    left: `${currentColLeft}px`,
                    width: `${currentColWidth}px`,
                  }}
                  className="absolute top-0 bottom-0 bg-primary/5 border-x border-primary/20 pointer-events-none z-0"
                />
              )}

              {currentCol && (
                <div
                  aria-hidden="true"
                  style={{
                    left: `${currentColLeft + currentColWidth / 2}px`,
                  }}
                  className="absolute top-0 bottom-0 w-[2px] bg-primary/80 pointer-events-none z-15"
                >
                  <div className="size-2 rounded-full bg-primary -ml-[3px] -mt-1" />
                </div>
              )}
            </div>

            <div
              style={{
                left: `${effectiveSidebarWidth}px`,
                width: `${totalTimelineWidth}px`,
                height: `${totalContentHeight}px`,
              }}
              className="absolute top-0 pointer-events-none z-[5] overflow-hidden"
            >
              <DependencyOverlay
                lines={depLines}
                activeDrag={null}
                totalWidth={totalTimelineWidth}
                totalHeight={totalContentHeight}
              />
            </div>

            {activeDrag && (
              <div
                style={{
                  left: `${effectiveSidebarWidth}px`,
                  width: `${totalTimelineWidth}px`,
                  height: `${totalContentHeight}px`,
                }}
                className="absolute top-0 pointer-events-none z-25 overflow-hidden"
              >
                <DependencyOverlay
                  lines={EMPTY_ARRAY}
                  activeDrag={activeDrag}
                  totalWidth={totalTimelineWidth}
                  totalHeight={totalContentHeight}
                />
              </div>
            )}

            <TimelineRowList
              visibleRowElements={visibleRowElements}
              sidebarWidth={effectiveSidebarWidth}
              totalTimelineWidth={totalTimelineWidth}
              stateList={stateList}
              barDataMap={barDataMap}
              rightConnectorItemIds={rightConnectorItemIds}
              timelineColumns={timelineColumns}
              zoom={zoom}
              activeDrag={activeDrag}
              highlightedItemId={highlightedItemId}
              showScheduledOnly={showScheduledOnly}
              showCriticalPath={showCriticalPath}
              criticalPathItemIds={cpmAnalysis.criticalPathItemIds}
              isReadOnly={isReadOnly}
              onEditItem={onEditItem}
              onUpdateItem={onUpdateItem}
              onStartConnect={handleStartConnect}
              onToggleExpandChildren={toggleExpandChildren}
              onToggleGroupCollapse={toggleGroupCollapse}
              onScrollToItemBar={scrollToItemBar}
              onEmptyTrackClick={handleEmptyTrackClick}
            />
          </div>
        </div>
      </div>

      {!isReadOnly && (
        <TimelineBottomAddBar
          defaultColId={defaultColId}
          onAddItem={onAddItem}
          sidebarWidth={effectiveSidebarWidth}
        />
      )}
    </div>
  );
});

export default TimelineView;
