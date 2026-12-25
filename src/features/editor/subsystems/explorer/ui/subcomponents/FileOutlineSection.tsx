'use client';

import React, { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { ChevronRight } from 'lucide-react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { cn } from '@/shared/lib/utils';
import { FILE_OUTLINE_VIRTUAL_THRESHOLD } from '@/features/editor/domain/constants/editor.constants';
import { editorCommandBus, usePageStore, documentFacade } from '@/features/editor/core';
import { extractDocumentContentString } from '@/features/editor/domain/types/core.types';
import {
  parseDocumentOutline,
  cacheBackendOutline,
  type OutlineEntry,
} from '@/features/editor/subsystems/compiler';
import { useEditorInstance } from '@/features/editor/core/hooks/useEditorInstance';
import { useWorkspaceStore } from '@/features/editor/core';
import { Button } from '@/shared/components/ui/button';

export interface FileOutlineSectionProps {
  isFileTreeOpen: boolean;
  docContent?: string;
  activeFileName?: string;
}

interface LazyMutatableEngine {
  onDocumentDidMutate(handler: (getText: () => string) => void): () => void;
}

function hasLazyMutationHook(candidate: unknown): candidate is LazyMutatableEngine {
  return (
    typeof candidate === 'object' &&
    candidate !== null &&
    'onDocumentDidMutate' in candidate &&
    typeof candidate.onDocumentDidMutate === 'function'
  );
}

const OUTLINE_IDLE_DEBOUNCE_MS = 180;

export const FileOutlineSection = React.memo(function FileOutlineSection({
  isFileTreeOpen,
  docContent,
  activeFileName,
}: FileOutlineSectionProps) {
  const { engine } = useEditorInstance();
  const isOutlineOpen = useWorkspaceStore((s) => s.fileOutlineOpen);
  const toggleFileOutline = useWorkspaceStore((s) => s.toggleFileOutline);
  const [outlineHeight, setOutlineHeight] = useState(200);
  const [activeLine, setActiveLine] = useState<number>(1);
  const [content, setContent] = useState<string>(() => docContent ?? '');
  const activeItemRef = useRef<HTMLDivElement | null>(null);

  // Sync with prop changes when active file changes
  useEffect(() => {
    if (docContent !== undefined) {
      setContent(docContent);
      return;
    }
    if (!isOutlineOpen) return;
    const currentText = engine?.getContent() || documentFacade.getDocumentContent();
    if (currentText) {
      setContent(currentText);
      return;
    }
    const pageState = usePageStore.getState();
    setContent(
      extractDocumentContentString(
        pageState.activeFilePage?.content || pageState.currentPage?.content,
      ),
    );
  }, [docContent, activeFileName, isOutlineOpen, engine]);

  // Subscribe to real-time keystrokes and cursor updates from the active editor engine only when open
  useEffect(() => {
    if (!engine || !isOutlineOpen) return undefined;

    const initialPos = engine.getCursorPosition();
    if (initialPos) {
      setActiveLine(initialPos.line);
    }

    const currentText = engine.getContent();
    if (currentText) {
      setContent(currentText);
    } else if (docContent === undefined) {
      const pageState = usePageStore.getState();
      setContent(
        extractDocumentContentString(
          pageState.activeFilePage?.content || pageState.currentPage?.content,
        ),
      );
    }

    const unsubCursor = engine.onCursorChange((line: number) => {
      setActiveLine((prev) => (prev === line ? prev : line));
    });

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const unsubContent = hasLazyMutationHook(engine)
      ? engine.onDocumentDidMutate((getText) => {
          if (debounceTimer) clearTimeout(debounceTimer);
          debounceTimer = setTimeout(() => {
            setContent(getText());
          }, OUTLINE_IDLE_DEBOUNCE_MS);
        })
      : engine.onContentChange((latestContent: string) => {
          if (debounceTimer) clearTimeout(debounceTimer);
          debounceTimer = setTimeout(() => {
            setContent(latestContent);
          }, OUTLINE_IDLE_DEBOUNCE_MS);
        });

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      unsubCursor();
      unsubContent();
    };
  }, [engine, isOutlineOpen, docContent]);

  const resizeCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      resizeCleanupRef.current?.();
    };
  }, []);

  const startResizeOutline = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();
      resizeCleanupRef.current?.();

      const startY = e.clientY;
      const startH = outlineHeight;

      const onPointerMove = (ev: PointerEvent) => {
        const deltaY = startY - ev.clientY;
        const newH = Math.min(Math.max(startH + deltaY, 80), 500);
        setOutlineHeight(newH);
      };

      const cleanup = () => {
        document.removeEventListener('pointermove', onPointerMove);
        document.removeEventListener('pointerup', onPointerUp);
        document.removeEventListener('pointercancel', onPointerUp);
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        resizeCleanupRef.current = null;
      };

      const onPointerUp = () => {
        cleanup();
      };

      resizeCleanupRef.current = cleanup;
      document.addEventListener('pointermove', onPointerMove);
      document.addEventListener('pointerup', onPointerUp);
      document.addEventListener('pointercancel', onPointerUp);
      document.body.style.cursor = 'row-resize';
      document.body.style.userSelect = 'none';
    },
    [outlineHeight],
  );

  const [collapsedKeys, setCollapsedKeys] = useState<Set<string>>(() => new Set());
  const outlineScrollRef = useRef<HTMLDivElement | null>(null);

  // Reset collapsed sections only when switching to a different file
  useEffect(() => {
    setCollapsedKeys(new Set());
  }, [activeFileName]);

  const toggleSectionCollapse = useCallback((collapseKey: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setCollapsedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(collapseKey)) next.delete(collapseKey);
      else next.add(collapseKey);
      return next;
    });
  }, []);

  // Parse outline instantaneously on the client (< 1ms) without redundant backend round-trips per keystroke
  const outline = useMemo<OutlineEntry[]>(() => {
    if (!isOutlineOpen) return [];
    return parseDocumentOutline(content, activeFileName);
  }, [content, activeFileName, isOutlineOpen]);

  useEffect(() => {
    if (isOutlineOpen) {
      cacheBackendOutline(outline);
    }
  }, [outline, isOutlineOpen]);

  const sectionOutline = useMemo(() => {
    const filtered = outline.filter((entry) => entry.type !== 'figure' && entry.type !== 'table');
    const seenCounts = new Map<string, number>();
    return filtered.map((entry) => {
      const baseKey = `${entry.level}:${entry.title}`;
      const occ = seenCounts.get(baseKey) ?? 0;
      seenCounts.set(baseKey, occ + 1);
      return {
        entry,
        collapseKey: `${baseKey}#${occ}`,
      };
    });
  }, [outline]);

  const minLevel = useMemo(
    () => (sectionOutline.length > 0 ? Math.min(...sectionOutline.map((e) => e.entry.level)) : 0),
    [sectionOutline],
  );

  const visibleEntries = useMemo(() => {
    const result: Array<{
      entry: OutlineEntry;
      collapseKey: string;
      hasChildren: boolean;
      isCollapsed: boolean;
    }> = [];
    const collapsedStack: number[] = [];

    for (let i = 0; i < sectionOutline.length; i++) {
      const { entry, collapseKey } = sectionOutline[i];
      while (collapsedStack.length > 0 && entry.level <= collapsedStack[collapsedStack.length - 1]) {
        collapsedStack.pop();
      }
      if (collapsedStack.length > 0) {
        continue;
      }

      const nextEntry = sectionOutline[i + 1]?.entry;
      const hasChildren = nextEntry !== undefined && nextEntry.level > entry.level;
      const isCollapsed = hasChildren && collapsedKeys.has(collapseKey);
      result.push({ entry, collapseKey, hasChildren, isCollapsed });

      if (isCollapsed) {
        collapsedStack.push(entry.level);
      }
    }
    return result;
  }, [sectionOutline, collapsedKeys]);

  const isVirtualized = isOutlineOpen && visibleEntries.length >= FILE_OUTLINE_VIRTUAL_THRESHOLD;
  const rowVirtualizer = useVirtualizer({
    count: visibleEntries.length,
    getScrollElement: () => outlineScrollRef.current,
    estimateSize: () => 30,
    overscan: 8,
    enabled: isVirtualized,
  });

  // O(log S) upper-bound binary search for the active section heading containing cursor line
  const activeSectionIndex = useMemo(() => {
    const count = visibleEntries.length;
    if (count === 0) return -1;
    let low = 0;
    let high = count - 1;
    let best = -1;
    while (low <= high) {
      const mid = (low + high) >>> 1;
      if (visibleEntries[mid].entry.line <= activeLine) {
        best = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }
    return best;
  }, [visibleEntries, activeLine]);

  // Scroll active item into view
  useEffect(() => {
    if (activeSectionIndex < 0 || !isOutlineOpen) return undefined;
    let cancelled = false;
    if (isVirtualized) {
      queueMicrotask(() => {
        if (!cancelled) {
          rowVirtualizer.scrollToIndex(activeSectionIndex, { align: 'auto' });
        }
      });
      return () => {
        cancelled = true;
      };
    }
    const itemEl = activeItemRef.current;
    const containerEl = outlineScrollRef.current;
    if (itemEl && containerEl) {
      const itemRect = itemEl.getBoundingClientRect();
      const containerRect = containerEl.getBoundingClientRect();
      if (itemRect.top < containerRect.top) {
        containerEl.scrollTop -= containerRect.top - itemRect.top;
      } else if (itemRect.bottom > containerRect.bottom) {
        containerEl.scrollTop += itemRect.bottom - containerRect.bottom;
      }
    }
    return undefined;
  }, [activeSectionIndex, isOutlineOpen, isVirtualized, rowVirtualizer]);

  const handleOutlineClick = useCallback(
    (line: number) => {
      if (engine) {
        engine.jumpToLine(line);
        engine.focus();
      } else {
        editorCommandBus.dispatch({ type: 'editor:jump-to-line', line });
      }
    },
    [engine],
  );

  const hasAnyCollapsible = useMemo(
    () => visibleEntries.some((v) => v.hasChildren),
    [visibleEntries],
  );

  const renderOutlineRow = (
    item: { entry: OutlineEntry; collapseKey: string; hasChildren: boolean; isCollapsed: boolean },
    index: number,
  ) => {
    const { entry, collapseKey, hasChildren, isCollapsed } = item;
    const isActive = index === activeSectionIndex;
    const relativeDepth = Math.max(0, entry.level - minLevel);
    return (
      <div
        key={`${collapseKey}-${entry.line}`}
        ref={!isVirtualized && isActive ? activeItemRef : undefined}
        role="button"
        tabIndex={0}
        onClick={() => handleOutlineClick(entry.line)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleOutlineClick(entry.line);
          }
        }}
        className={cn(
          'mx-1.5 flex h-7.5 items-center gap-1 rounded-md pr-2 text-left text-13 tracking-tight transition-colors motion-reduce:transition-none cursor-pointer outline-none focus-visible:bg-muted focus-visible:ring-1 focus-visible:ring-foreground focus-visible:ring-inset select-none',
          hasAnyCollapsible ? 'pl-1.5' : 'pl-2.5',
          isActive
            ? 'bg-muted text-foreground font-medium'
            : 'hover:bg-muted/60 text-foreground/85 font-normal',
        )}
      >
        {Array.from({ length: relativeDepth }, (_, d) => (
          <span
            key={d}
            className="w-3.5 self-stretch flex justify-center shrink-0"
            aria-hidden="true"
          >
            <span className="w-px h-full bg-border/80" />
          </span>
        ))}

        {hasChildren ? (
          <Button variant="ghost"
            type="button"
            onClick={(e) => toggleSectionCollapse(collapseKey, e)}
            aria-label={isCollapsed ? 'Expand section' : 'Collapse section'}
            className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0 text-inherit whitespace-normal size-4 flex items-center justify-center rounded-sm hover:bg-muted shrink-0 cursor-pointer"
          >
            <ChevronRight
              className={cn(
                'size-3.5 transition-transform duration-150',
                isActive ? 'text-foreground' : 'text-muted-foreground',
                !isCollapsed && 'rotate-90',
              )}
              strokeWidth={1.75}
            />
          </Button>
        ) : hasAnyCollapsible ? (
          <span className="w-4 shrink-0" aria-hidden="true" />
        ) : null}

        <span
          className={cn(
            'min-w-0 flex-1 truncate',
            isActive ? 'text-foreground font-medium' : 'text-foreground/85',
          )}
        >
          {entry.title}
        </span>
      </div>
    );
  };

  return (
    <div
      className={cn(
        'flex flex-col select-none relative bg-transparent',
        !isFileTreeOpen && isOutlineOpen ? 'flex-1 min-h-0' : 'shrink-0',
      )}
    >
      {/* Accessible row resize handle on top edge when both tree and outline are open */}
      {isOutlineOpen && isFileTreeOpen && (
        <div
          role="separator"
          tabIndex={0}
          aria-orientation="horizontal"
          aria-label="Resize file outline"
          aria-valuenow={Math.round(outlineHeight)}
          aria-valuemin={80}
          aria-valuemax={500}
          onPointerDown={startResizeOutline}
          onKeyDown={(e) => {
            if (e.key === 'ArrowUp') {
              e.preventDefault();
              setOutlineHeight((h) => Math.min(500, h + 16));
            } else if (e.key === 'ArrowDown') {
              e.preventDefault();
              setOutlineHeight((h) => Math.max(80, h - 16));
            }
          }}
          className="absolute -top-1 inset-x-0 h-2.5 z-10 cursor-row-resize touch-none bg-transparent before:absolute before:-inset-y-2 before:inset-x-0 [@media(pointer:fine)]:before:hidden focus-visible:outline-none focus-visible:bg-primary/30"
        />
      )}

      {/* Accordion header: matching File Tree styling */}
      <Button variant="ghost"
        type="button"
        onClick={toggleFileOutline}
        aria-expanded={isOutlineOpen}
        aria-label={isOutlineOpen ? 'Collapse File Outline' : 'Expand File Outline'}
        className={cn('px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-3 text-inherit whitespace-normal', 'flex h-9 w-full items-center justify-between px-3 text-left text-13 font-semibold tracking-tight text-foreground transition-colors hover:bg-muted/40 cursor-pointer select-none outline-none focus-visible:ring-1 focus-visible:ring-foreground focus-visible:ring-inset',
          !isFileTreeOpen && 'border-t border-border',
        )}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <ChevronRight
            className={cn(
              'size-3.5 shrink-0 transition-transform duration-150 text-foreground motion-reduce:transition-none',
              isOutlineOpen && 'rotate-90',
            )}
            strokeWidth={1.75}
          />
          <span className="truncate">File Outline</span>
        </div>
      </Button>

      {/* Outline content list */}
      {isOutlineOpen && (
        <div
          ref={outlineScrollRef}
          style={isFileTreeOpen ? { height: `${outlineHeight}px` } : undefined}
          className={cn(
            'overflow-y-auto pb-3',
            !isFileTreeOpen && 'flex-1 min-h-0',
          )}
        >
          {visibleEntries.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-center px-4 py-8 select-none">
              <p className="text-12 text-muted-foreground font-normal">
                No sections or subsections found in this document.
              </p>
              {activeFileName && (
                <p className="mt-1.5 text-12 font-mono text-muted-foreground/60 tracking-tight">
                  {activeFileName}
                </p>
              )}
            </div>
          ) : isVirtualized ? (
            <div
              style={{
                height: `${rowVirtualizer.getTotalSize()}px`,
                width: '100%',
                position: 'relative',
              }}
            >
              {rowVirtualizer.getVirtualItems().map((virtualRow) => {
                const item = visibleEntries[virtualRow.index];
                if (!item) return null;
                return (
                  <div
                    key={`${item.entry.line}-${virtualRow.index}`}
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      height: `${virtualRow.size}px`,
                      transform: `translateY(${virtualRow.start}px)`,
                    }}
                  >
                    {renderOutlineRow(item, virtualRow.index)}
                  </div>
                );
              })}
            </div>
          ) : (
            visibleEntries.map((item, index) => renderOutlineRow(item, index))
          )}
        </div>
      )}
    </div>
  );
});
