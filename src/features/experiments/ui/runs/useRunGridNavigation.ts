import { useCallback } from 'react';
import type React from 'react';
import type { ExperimentRunItem } from '../../types/run.types';

interface UseRunGridNavigationParams {
  runs: ExperimentRunItem[];
  focusedRowIndex: number;
  setFocusedRowIndex: (idx: number) => void;
  isVirtualized: boolean;
  scrollToIndex: (idx: number) => void;
  scrollParentRef: React.RefObject<HTMLDivElement | null>;
  lastClickedIndexRef: React.MutableRefObject<number | null>;
  selectRangeRuns: (ids: string[]) => void;
  setActiveRunId: (id: string | null) => void;
  toggleSelectRun: (id: string) => void;
  clearSelectedRuns: () => void;
}

export function useRunGridNavigation({
  runs,
  focusedRowIndex,
  setFocusedRowIndex,
  isVirtualized,
  scrollToIndex,
  scrollParentRef,
  lastClickedIndexRef,
  selectRangeRuns,
  setActiveRunId,
  toggleSelectRun,
  clearSelectedRuns,
}: UseRunGridNavigationParams) {
  const effectiveFocusedIndex =
    focusedRowIndex >= 0 && focusedRowIndex < runs.length ? focusedRowIndex : 0;

  const focusRowAtIndex = useCallback(
    (nextIndex: number) => {
      if (runs.length === 0) return;
      const bounded = Math.max(0, Math.min(runs.length - 1, nextIndex));
      setFocusedRowIndex(bounded);
      if (isVirtualized) {
        scrollToIndex(bounded);
      }
      requestAnimationFrame(() => {
        const rowEl = scrollParentRef.current?.querySelector<HTMLTableRowElement>(
          `tr[data-exp-row-index="${bounded}"]`,
        );
        rowEl?.focus({ preventScroll: isVirtualized });
      });
    },
    [runs.length, setFocusedRowIndex, isVirtualized, scrollToIndex, scrollParentRef],
  );

  const handleRowKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTableRowElement>, run: ExperimentRunItem, index: number) => {
      if (e.target !== e.currentTarget) return;
      if (e.key === 'ArrowDown' || e.key === 'j') {
        e.preventDefault();
        const nextIdx = Math.min(runs.length - 1, index + 1);
        if (e.shiftKey) {
          const anchor = lastClickedIndexRef.current ?? index;
          if (lastClickedIndexRef.current === null) lastClickedIndexRef.current = index;
          const start = Math.min(anchor, nextIdx);
          const end = Math.max(anchor, nextIdx);
          selectRangeRuns(runs.slice(start, end + 1).map((r) => r.id));
          if (index < anchor && nextIdx > index) {
            toggleSelectRun(run.id);
          }
        }
        focusRowAtIndex(nextIdx);
      } else if (e.key === 'ArrowUp' || e.key === 'k') {
        e.preventDefault();
        const nextIdx = Math.max(0, index - 1);
        if (e.shiftKey) {
          const anchor = lastClickedIndexRef.current ?? index;
          if (lastClickedIndexRef.current === null) lastClickedIndexRef.current = index;
          const start = Math.min(anchor, nextIdx);
          const end = Math.max(anchor, nextIdx);
          selectRangeRuns(runs.slice(start, end + 1).map((r) => r.id));
          if (index > anchor && nextIdx < index) {
            toggleSelectRun(run.id);
          }
        }
        focusRowAtIndex(nextIdx);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        setActiveRunId(run.id);
        lastClickedIndexRef.current = index;
      } else if (e.key === ' ' || e.key === 'x') {
        e.preventDefault();
        toggleSelectRun(run.id);
        lastClickedIndexRef.current = index;
      } else if (e.key === 'Escape') {
        e.preventDefault();
        clearSelectedRuns();
      }
    },
    [
      runs,
      lastClickedIndexRef,
      selectRangeRuns,
      focusRowAtIndex,
      setActiveRunId,
      toggleSelectRun,
      clearSelectedRuns,
    ],
  );

  return { effectiveFocusedIndex, handleRowKeyDown };
}
