/**
 * WorkbenchShell.tsx
 *
 * Canonical Page Editor Workbench Shell (Block 7: UI Shell Layer).
 * Location: `features/editor/core/shell/WorkbenchShell.tsx`
 *
 * Slots & Anatomy:
 * 1. TopBarSlot: Global project metadata & menu bar.
 * 2. ActivityBarSlot: Far-left 48px icon strip to toggle Primary Sidebar viewlets (Files, Search, Citations, Review, AI).
 * 3. LeftSidebarSlot: Primary Sidebar Viewlet Container (Files + File Outline, Search, Citations, Review, AI).
 * 4. EditorSlot: Scoped EditorTabBar + Scoped EditorToolbar + CodeMirror / Visual Editor View.
 * 5. PreviewSlot: Scoped PdfToolbar + PDF.js Canvas Scroller & CompilerLogs.
 * 6. CenterSplitter: Smooth resizable divider between Editor and Preview.
 *
 * State & Sizing: Fully managed by `useWorkspaceStore`.
 */

'use client';

import React, { useRef, useCallback, useEffect, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { editorCommandBus } from '../core/bus/command-bus';
import { useWorkspaceStore } from '../core/store/workspace.store';
import { useSettingsStore } from '../core/store/settings.store';
import { ResizeHandle } from './ResizeHandle';
import {
  MEDIA_QUERY_TABLET,
  subscribeMediaQuery,
  useIsMobile,
  useIsTablet,
} from '@/shared/hooks/use-media-query';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/components/ui/button';

export interface WorkbenchShellProps {
  topBar?: React.ReactNode;
  activityBar?: React.ReactNode;
  leftSidebar?: React.ReactNode;
  editor?: React.ReactNode;
  preview?: React.ReactNode;
  className?: string;
}

export function WorkbenchShell({
  topBar,
  activityBar,
  leftSidebar,
  editor,
  preview,
  className,
}: WorkbenchShellProps) {
  const {
    sidebarLeftOpen,
    sidebarLeftWidth,
    setSidebarLeftOpen,
    setSidebarLeftWidth,
    toggleSidebarLeft,
    splitRatio,
    setSplitRatio,
    isPreviewCollapsed,
    setPreviewCollapsed,
    togglePreviewCollapsed,
  } = useWorkspaceStore(
    useShallow((s) => ({
      sidebarLeftOpen: s.sidebarLeftOpen,
      sidebarLeftWidth: s.sidebarLeftWidth,
      setSidebarLeftOpen: s.setSidebarLeftOpen,
      setSidebarLeftWidth: s.setSidebarLeftWidth,
      toggleSidebarLeft: s.toggleSidebarLeft,
      splitRatio: s.splitRatio,
      setSplitRatio: s.setSplitRatio,
      isPreviewCollapsed: s.isPreviewCollapsed,
      setPreviewCollapsed: s.setPreviewCollapsed,
      togglePreviewCollapsed: s.togglePreviewCollapsed,
    }))
  );

  const layout = useSettingsStore((s) => s.layout);
  const isTablet = useIsTablet();
  const isMobile = useIsMobile();
  const [mobilePaneIntent, setMobileActivePane] = useState<'code' | 'pdf'>('code');
  const mobileActivePane =
    layout === 'viewer-only' ? 'pdf' : layout === 'editor-only' ? 'code' : mobilePaneIntent;

  useEffect(() => {
    if (window.matchMedia(MEDIA_QUERY_TABLET).matches) {
      setSidebarLeftOpen(false);
    }
    return subscribeMediaQuery(MEDIA_QUERY_TABLET, (matches) => {
      if (matches) {
        setSidebarLeftOpen(false);
      }
    });
  }, [setSidebarLeftOpen]);

  useEffect(() => {
    if (!isMobile) return undefined;
    return editorCommandBus.subscribe('editor:jump-to-line', () => {
      setMobileActivePane('code');
    });
  }, [isMobile]);

  useEffect(() => {
    if (layout === 'split' || layout === 'viewer-only') {
      setPreviewCollapsed(false);
    }
  }, [layout, setPreviewCollapsed]);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const leftSidebarRef = useRef<HTMLElement | null>(null);
  const editorSectionRef = useRef<HTMLElement | null>(null);
  const previewSectionRef = useRef<HTMLElement | null>(null);
  const dragStartWidthRef = useRef(sidebarLeftWidth);
  const pendingLeftWidthRef = useRef<number | null>(null);
  const centerDragRectRef = useRef<{ left: number; width: number } | null>(null);
  const pendingSplitRatioRef = useRef<number | null>(null);

  const handleLeftSidebarDragStart = useCallback(() => {
    const currentWidth = useWorkspaceStore.getState().sidebarLeftWidth;
    dragStartWidthRef.current = currentWidth;
    pendingLeftWidthRef.current = currentWidth;
  }, []);

  const handleLeftSidebarDrag = useCallback(
    (clientX: number, startX: number) => {
      const maxAllowed =
        typeof window !== 'undefined'
          ? Math.max(480, Math.round(window.innerWidth * 0.75))
          : 960;
      const nextWidth = Math.max(180, Math.min(maxAllowed, Math.round(dragStartWidthRef.current + (clientX - startX))));
      pendingLeftWidthRef.current = nextWidth;
      const aside = leftSidebarRef.current;
      if (aside) {
        const px = `${nextWidth}px`;
        aside.style.width = px;
        aside.style.minWidth = px;
        aside.style.maxWidth = px;
      }
    },
    [],
  );

  const handleLeftSidebarDragEnd = useCallback(() => {
    if (pendingLeftWidthRef.current !== null) {
      setSidebarLeftWidth(pendingLeftWidthRef.current);
      pendingLeftWidthRef.current = null;
    }
  }, [setSidebarLeftWidth]);

  const handleLeftSidebarDoubleClick = useCallback(() => {
    setSidebarLeftOpen(true);
    setSidebarLeftWidth(260);
  }, [setSidebarLeftOpen, setSidebarLeftWidth]);

  const handleLeftSidebarKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      const step = e.shiftKey ? 48 : 16;
      const current = useWorkspaceStore.getState();
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (!current.sidebarLeftOpen) {
          setSidebarLeftOpen(true);
        } else {
          setSidebarLeftWidth(current.sidebarLeftWidth + step);
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (current.sidebarLeftOpen) {
          setSidebarLeftWidth(current.sidebarLeftWidth - step);
        }
      } else if (e.key === 'Home') {
        e.preventDefault();
        setSidebarLeftOpen(true);
        setSidebarLeftWidth(180);
      } else if (e.key === 'End') {
        e.preventDefault();
        setSidebarLeftOpen(true);
        const maxAllowed =
          typeof window !== 'undefined'
            ? Math.max(480, Math.round(window.innerWidth * 0.75))
            : 960;
        setSidebarLeftWidth(maxAllowed);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggleSidebarLeft();
      }
    },
    [setSidebarLeftOpen, setSidebarLeftWidth, toggleSidebarLeft],
  );

  const handleCenterSplitDragStart = useCallback(() => {
    const container = containerRef.current;
    if (container) {
      const rect = container.getBoundingClientRect();
      centerDragRectRef.current = { left: rect.left, width: rect.width };
    }
    pendingSplitRatioRef.current = useWorkspaceStore.getState().splitRatio;
  }, []);

  const handleCenterSplitDrag = useCallback(
    (clientX: number) => {
      const rect = centerDragRectRef.current ?? containerRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0) return;
      const ratio = Math.max(0.15, Math.min(0.85, (clientX - rect.left) / rect.width));
      pendingSplitRatioRef.current = ratio;
      if (editorSectionRef.current) {
        editorSectionRef.current.style.flex = `${ratio} 1 0%`;
      }
      if (previewSectionRef.current) {
        previewSectionRef.current.style.flex = `${1 - ratio} 1 0%`;
      }
    },
    [],
  );

  const handleCenterSplitDragEnd = useCallback(() => {
    centerDragRectRef.current = null;
    if (pendingSplitRatioRef.current !== null) {
      setSplitRatio(pendingSplitRatioRef.current);
      pendingSplitRatioRef.current = null;
    }
  }, [setSplitRatio]);

  const handleCenterSplitKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      const step = e.shiftKey ? 0.08 : 0.03;
      const currentRatio = useWorkspaceStore.getState().splitRatio;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (isPreviewCollapsed) return;
        setSplitRatio(currentRatio + step);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (isPreviewCollapsed) {
          setPreviewCollapsed(false);
        } else {
          setSplitRatio(currentRatio - step);
        }
      } else if (e.key === 'Home') {
        e.preventDefault();
        setPreviewCollapsed(false);
        setSplitRatio(0.15);
      } else if (e.key === 'End') {
        e.preventDefault();
        setPreviewCollapsed(false);
        setSplitRatio(0.85);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        togglePreviewCollapsed();
      }
    },
    [isPreviewCollapsed, setPreviewCollapsed, setSplitRatio, togglePreviewCollapsed],
  );

  const canSwitchMobilePanes = isMobile && Boolean(editor && preview);

  return (
    <div className={cn('h-full w-full flex flex-col bg-background min-h-0', className)}>
      {/* ── Slot 1: Global Topbar ─────────────────────────────────────────── */}
      {topBar && <header className="shrink-0 z-30">{topBar}</header>}

      {/* ── Core Workspace (Horizontal Shell Area) ────────────────────────── */}
      <main className="flex-1 flex relative min-h-0">
        {/* ── Slot 2: Far-Left Activity Bar (Icon Strip, >= md) ───────────── */}
        {activityBar && (
          <div className="hidden md:block h-full shrink-0 z-20">
            {activityBar}
          </div>
        )}

        {/* ── Slot 3: Left Primary Sidebar (Overlay Drawer on <= 1023px, Inline on >= 1024px) */}
        {leftSidebar && isTablet && sidebarLeftOpen && (
          <>
            <div
              onClick={() => setSidebarLeftOpen(false)}
              aria-hidden="true"
              className="fixed top-10 bottom-0 left-0 md:left-12 right-0 z-30 bg-black/40"
            />
            <aside
              aria-label="Primary Sidebar Drawer"
              className="fixed top-10 bottom-0 left-0 md:left-12 z-40 w-[min(280px,calc(100vw-3rem))] flex flex-col bg-background border-r border-border shadow-raised-200 overflow-hidden"
            >
              {leftSidebar}
            </aside>
          </>
        )}

        {leftSidebar && !isTablet && (
          <>
            {sidebarLeftOpen && (
              <aside
                ref={leftSidebarRef}
                style={{ width: `${sidebarLeftWidth}px`, minWidth: `${sidebarLeftWidth}px`, maxWidth: `${sidebarLeftWidth}px` }}
                className="h-full shrink-0 flex flex-col bg-background overflow-hidden z-20"
              >
                {leftSidebar}
              </aside>
            )}
            <ResizeHandle
              onDragStart={handleLeftSidebarDragStart}
              onDragX={sidebarLeftOpen ? handleLeftSidebarDrag : undefined}
              onDragEnd={handleLeftSidebarDragEnd}
              onDoubleClick={handleLeftSidebarDoubleClick}
              onKeyDown={handleLeftSidebarKeyDown}
              label={sidebarLeftOpen ? 'Resize or collapse left sidebar' : 'Expand left sidebar'}
              valueNow={sidebarLeftOpen ? Math.round(sidebarLeftWidth) : 0}
              valueMin={180}
              valueMax={
                typeof window !== 'undefined'
                  ? Math.max(480, Math.round(window.innerWidth * 0.75))
                  : 960
              }
              showCollapseButton
              isCollapsed={!sidebarLeftOpen}
              onToggleCollapse={toggleSidebarLeft}
              collapseDirection="left"
              showGripDots={sidebarLeftOpen}
            />
          </>
        )}

        {/* ── Center Work Area: Editor & PDF Preview ──────────────────────── */}
        <div ref={containerRef} className="flex-1 flex flex-col min-w-0 min-h-0">
          {/* Persistent Mobile Single-Pane Switcher (< 768px) */}
          {canSwitchMobilePanes && (
            <div className="flex md:hidden items-center justify-between gap-2 h-9 px-2.5 border-b border-border bg-panel shrink-0 select-none">
              <div
                role="tablist"
                aria-label="Mobile editor view"
                className="grid grid-cols-2 w-full h-7 p-0.5 rounded-md bg-muted/70 border border-border/60 gap-0.5"
              >
                <Button variant="ghost"
                  type="button"
                  role="tab"
                  aria-selected={mobileActivePane === 'code'}
                  onClick={() => setMobileActivePane('code')}
                  className={cn(
                    'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-0', 'h-full rounded-sm text-12 font-medium flex items-center justify-center cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring duration-0',
                    mobileActivePane === 'code'
                      ? 'bg-background text-foreground font-semibold border border-border/60'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  Code
                </Button>
                <Button variant="ghost"
                  type="button"
                  role="tab"
                  aria-selected={mobileActivePane === 'pdf'}
                  onClick={() => setMobileActivePane('pdf')}
                  className={cn(
                    'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-0', 'h-full rounded-sm text-12 font-medium flex items-center justify-center cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring duration-0',
                    mobileActivePane === 'pdf'
                      ? 'bg-background text-foreground font-semibold border border-border/60'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  PDF
                </Button>
              </div>
            </div>
          )}

          <div className="flex-1 flex min-h-0 min-w-0">
            {/* ── Slot 4: Center Editor Area ────────────────────────────────── */}
            {editor && (
              <section
                ref={editorSectionRef}
                style={
                  isMobile
                    ? { flex: '1 1 100%' }
                    : { flex: isPreviewCollapsed || !preview ? '1 1 0%' : `${splitRatio} 1 0%` }
                }
                className={cn(
                  'h-full flex flex-col min-w-0 sm:min-w-[200px] min-h-0 bg-canvas relative',
                  canSwitchMobilePanes && mobileActivePane !== 'code' && 'hidden',
                )}
              >
                {editor}
              </section>
            )}

            {/* ── Slot 6: Center Splitter Handle between Editor and Preview ─── */}
            {!isMobile && editor && preview && (
              <ResizeHandle
                onDragStart={handleCenterSplitDragStart}
                onDragX={isPreviewCollapsed ? undefined : handleCenterSplitDrag}
                onDragEnd={handleCenterSplitDragEnd}
                onDoubleClick={() => {
                  setPreviewCollapsed(false);
                  setSplitRatio(0.5);
                }}
                onKeyDown={handleCenterSplitKeyDown}
                label={isPreviewCollapsed ? 'Expand PDF preview' : 'Resize or collapse PDF preview'}
                valueNow={isPreviewCollapsed ? 100 : Math.round(splitRatio * 100)}
                valueMin={15}
                valueMax={85}
                showCollapseButton
                isCollapsed={isPreviewCollapsed}
                onToggleCollapse={togglePreviewCollapsed}
                collapseDirection="right"
                showGripDots={!isPreviewCollapsed}
              />
            )}

            {/* ── Slot 5: Right Document Preview Area ───────────────────────── */}
            {preview && (isMobile || !isPreviewCollapsed) && (
              <section
                ref={previewSectionRef}
                style={
                  isMobile
                    ? { flex: '1 1 100%' }
                    : { flex: !editor ? '1 1 0%' : `${1 - splitRatio} 1 0%` }
                }
                className={cn(
                  'h-full flex flex-col min-w-0 sm:min-w-[200px] min-h-0 bg-canvas relative',
                  canSwitchMobilePanes && mobileActivePane !== 'pdf' && 'hidden',
                )}
              >
                {preview}
              </section>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

export default WorkbenchShell;
