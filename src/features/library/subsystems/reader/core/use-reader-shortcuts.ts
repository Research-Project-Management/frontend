'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import type { ReaderTab } from '@/features/library/subsystems/reader/core/reader.store';
import {
  MIN_READER_ZOOM,
  MAX_READER_ZOOM,
  normalizeReaderFitMode,
  normalizeReaderTheme,
  normalizeReaderZoom,
} from '@/features/library/core/adapters/local-storage.adapter';

export type ViewerFitMode = 'fit-width' | 'fit-page' | 'auto' | 'custom';
export type ViewerThemeMode = 'normal' | 'sepia' | 'dark' | 'invert';

export interface UseReaderTabPresentationOptions {
  effectiveTabId: string | null | undefined;
  activeTab: ReaderTab | undefined;
  zoom: number;
  visiblePage: number;
  setZoom: (updater: number | ((prev: number) => number)) => void;
  updateTabState: (
    tabId: string,
    updates: Partial<Pick<ReaderTab, 'currentPage' | 'zoom' | 'rotation' | 'fitMode' | 'theme'>>,
  ) => void;
}

export function useReaderTabPresentation({
  effectiveTabId,
  activeTab,
  zoom,
  visiblePage,
  setZoom,
  updateTabState,
}: UseReaderTabPresentationOptions) {
  const [fallbackFitMode, setFitModeState] = useState<ViewerFitMode>(() =>
    normalizeReaderFitMode(activeTab?.fitMode),
  );
  const [fallbackRotation, setRotationState] = useState<number>(() => activeTab?.rotation ?? 0);
  const [fallbackThemeMode, setThemeModeState] = useState<ViewerThemeMode>(() =>
    normalizeReaderTheme(activeTab?.theme),
  );

  const fitMode: ViewerFitMode = activeTab
    ? normalizeReaderFitMode(activeTab.fitMode)
    : fallbackFitMode;
  const rotation: number = activeTab ? (activeTab.rotation ?? 0) : fallbackRotation;
  const themeMode: ViewerThemeMode = activeTab
    ? normalizeReaderTheme(activeTab.theme)
    : fallbackThemeMode;

  const activeTabId = activeTab?.id;
  const activeTabZoom = activeTab?.zoom;

  useEffect(() => {
    if (activeTabId && typeof activeTabZoom === 'number') setZoom(activeTabZoom);
  }, [activeTabId, activeTabZoom, setZoom]);

  const prevTabIdRef = useRef(effectiveTabId);

  useEffect(() => {
    if (!effectiveTabId || effectiveTabId === 'library' || visiblePage < 1) return undefined;
    if (prevTabIdRef.current !== effectiveTabId) {
      prevTabIdRef.current = effectiveTabId;
      return undefined;
    }
    const timeout = setTimeout(() => {
      updateTabState(effectiveTabId, { currentPage: visiblePage });
    }, 400);
    return () => clearTimeout(timeout);
  }, [effectiveTabId, visiblePage, updateTabState]);

  const setTabZoom = useCallback(
    (
      nextOrUpdater: number | ((prev: number) => number),
      nextFitMode: ViewerFitMode = 'custom',
    ) => {
      const currentZoom = activeTab?.zoom ?? zoom;
      const rawResolved =
        typeof nextOrUpdater === 'function' ? nextOrUpdater(currentZoom) : nextOrUpdater;
      const resolved = normalizeReaderZoom(rawResolved);
      const mappedFitMode = normalizeReaderFitMode(nextFitMode);
      setZoom(resolved);
      setFitModeState(mappedFitMode);
      if (effectiveTabId && effectiveTabId !== 'library') {
        updateTabState(effectiveTabId, { zoom: resolved, fitMode: mappedFitMode });
      }
    },
    [effectiveTabId, activeTab?.zoom, zoom, setZoom, updateTabState],
  );

  const setFitMode = useCallback(
    (next: ViewerFitMode) => {
      const mappedFitMode = normalizeReaderFitMode(next);
      setFitModeState(mappedFitMode);
      if (effectiveTabId && effectiveTabId !== 'library') {
        updateTabState(effectiveTabId, { fitMode: mappedFitMode });
      }
    },
    [effectiveTabId, updateTabState],
  );

  const setRotation = useCallback(
    (nextOrUpdater: number | ((prev: number) => number)) => {
      const resolved = typeof nextOrUpdater === 'function' ? nextOrUpdater(rotation) : nextOrUpdater;
      setRotationState(resolved);
      if (effectiveTabId && effectiveTabId !== 'library') {
        updateTabState(effectiveTabId, { rotation: resolved });
      }
    },
    [effectiveTabId, rotation, updateTabState],
  );

  const setThemeMode = useCallback(
    (nextOrUpdater: ViewerThemeMode | ((prev: ViewerThemeMode) => ViewerThemeMode)) => {
      const resolved =
        typeof nextOrUpdater === 'function' ? nextOrUpdater(themeMode) : nextOrUpdater;
      setThemeModeState(resolved);
      if (effectiveTabId && effectiveTabId !== 'library') {
        updateTabState(effectiveTabId, { theme: resolved });
      }
    },
    [effectiveTabId, themeMode, updateTabState],
  );

  return {
    fitMode,
    setFitMode,
    rotation,
    setRotation,
    themeMode,
    setThemeMode,
    setTabZoom,
  };
}

export interface UseReaderKeyboardShortcutsOptions {
  activeTool: string;
  setActiveTool: (
    tool: 'select' | 'highlight' | 'underline' | 'note' | 'text' | 'area' | 'ink' | 'eraser',
  ) => void;
  setInteractionMode: (mode: 'select' | 'hand') => void;
  onNavigateBack: () => void;
  onNavigateForward: () => void;
  onNavigatePage: (pageNumber: number) => void;
  visiblePage: number;
  totalPages: number;
  setTabZoom: (updater: number | ((prev: number) => number), fitMode?: ViewerFitMode) => void;
  setFitMode: (mode: ViewerFitMode) => void;
  setRotation: (updater: number | ((prev: number) => number)) => void;
  onSelectNextTab?: () => void;
  onSelectPrevTab?: () => void;
  onCloseActiveTab?: () => void;
  onSelectTabByIndex?: (index: number) => void;
}

export function useReaderKeyboardShortcuts({
  activeTool,
  setActiveTool,
  setInteractionMode,
  onNavigateBack,
  onNavigateForward,
  onNavigatePage,
  visiblePage,
  totalPages,
  setTabZoom,
  setFitMode,
  setRotation,
  onSelectNextTab,
  onSelectPrevTab,
  onCloseActiveTab,
  onSelectTabByIndex,
}: UseReaderKeyboardShortcutsOptions): void {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target instanceof HTMLElement ? e.target : null;
      const isEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isEditable) return;

      if (
        (e.ctrlKey && e.key === 'PageDown') ||
        (e.altKey && e.key === ']') ||
        (e.ctrlKey && !e.shiftKey && e.key === 'Tab')
      ) {
        e.preventDefault();
        onSelectNextTab?.();
        return;
      }

      if (
        (e.ctrlKey && e.key === 'PageUp') ||
        (e.altKey && e.key === '[') ||
        (e.ctrlKey && e.shiftKey && e.key === 'Tab')
      ) {
        e.preventDefault();
        onSelectPrevTab?.();
        return;
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'w' || e.key === 'W')) {
        e.preventDefault();
        onCloseActiveTab?.();
        return;
      }

      const digitMatch = /^Digit([1-9])$/.exec(e.code);
      if ((e.altKey || (e.ctrlKey && e.shiftKey)) && e.shiftKey && digitMatch) {
        const targetIdx = parseInt(digitMatch[1], 10) - 1;
        e.preventDefault();
        onSelectTabByIndex?.(targetIdx);
        return;
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          onNavigateBack();
          return;
        }
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          onNavigateForward();
          return;
        }
        const toolMap: Record<
          string,
          'highlight' | 'underline' | 'note' | 'text' | 'area' | 'ink' | 'eraser'
        > = {
          '1': 'highlight',
          '2': 'underline',
          '3': 'note',
          '4': 'text',
          '5': 'area',
          '6': 'ink',
          '7': 'eraser',
        };
        const mapped = toolMap[e.key];
        if (mapped) {
          e.preventDefault();
          setInteractionMode('select');
          setActiveTool(activeTool === mapped ? 'select' : mapped);
          return;
        }
      }

      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        if (e.key === '=' || e.key === '+') {
          e.preventDefault();
          setTabZoom((z) => Math.min(MAX_READER_ZOOM, Number((z + 0.1).toFixed(2))), 'custom');
          return;
        }
        if (e.key === '-') {
          e.preventDefault();
          setTabZoom((z) => Math.max(MIN_READER_ZOOM, Number((z - 0.1).toFixed(2))), 'custom');
          return;
        }
        if (e.key === '0') {
          e.preventDefault();
          setTabZoom(1.0, 'fit-width');
          setFitMode('fit-width');
          return;
        }
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        setInteractionMode('select');
        setActiveTool('select');
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        setInteractionMode('hand');
        setActiveTool('select');
        return;
      }
      if (e.key === 'r') {
        e.preventDefault();
        setRotation((r) => (r + 90) % 360);
        return;
      }
      if (e.key === 'R' && e.shiftKey) {
        e.preventDefault();
        setRotation((r) => (r + 270) % 360);
        return;
      }
      if (e.key === 'PageUp') {
        if (visiblePage > 1) {
          e.preventDefault();
          onNavigatePage(visiblePage - 1);
        }
        return;
      }
      if (e.key === 'PageDown') {
        if (totalPages > 0 && visiblePage < totalPages) {
          e.preventDefault();
          onNavigatePage(visiblePage + 1);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    activeTool,
    setActiveTool,
    setInteractionMode,
    onNavigateBack,
    onNavigateForward,
    onNavigatePage,
    visiblePage,
    totalPages,
    setTabZoom,
    setFitMode,
    setRotation,
    onSelectNextTab,
    onSelectPrevTab,
    onCloseActiveTab,
    onSelectTabByIndex,
  ]);
}
