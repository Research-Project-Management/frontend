'use client';

import React, { useState, useEffect, useCallback, useRef, useMemo, useDeferredValue } from 'react';
import { BookOpen, Loader2 } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { WorkspaceEmptyState } from '@/shared/components/ui/WorkspaceEmptyState';
import { cn } from '@/shared/lib/utils';
import { useReaderDocumentBlobLoader } from '@/features/library/subsystems/reader/core/use-reader';
import {
  DEFAULT_ANNOTATION_COLOR,
  sanitizeReaderHtml,
  unpackEpubArchiveChapters,
  highlightReaderHtml,
  type EpubChapter,
} from '@/features/library/subsystems/reader/core/reader.view-model';
import type {
  ReaderNavigationTarget,
  ReaderAnnotation,
  PdfOutlineItem,
  ActiveHighlightTooltipState,
} from '@/features/library/subsystems/reader/types/reader.types';
import { AnnotationQuickEditCard } from '@/features/library/subsystems/reader/ui/viewer/AnnotationQuickEditCard';
import {
  EpubSearchAndTocOverlay,
  EpubViewerTopBar,
} from './EpubViewerControls';

export type { EpubChapter };

export interface EpubAndSnapshotViewerProps {
  url: string;
  mode: 'epub' | 'snapshot';
  spaceId?: string;
  title?: string;
  sourceUrl?: string;
  themeMode?: 'normal' | 'sepia' | 'dark' | 'invert';
  zoom?: number;
  activeColor?: string;
  onSelectColor?: (hex: string) => void;
  annotations?: ReaderAnnotation[];
  onOutlineLoad?: (outline: PdfOutlineItem[]) => void;
  targetPage?: ReaderNavigationTarget | null;
  onVisiblePageChange?: (page: number) => void;
  onAddToNote?: (text: string, pageNumber?: number, annotationId?: string) => void;
  onAskAi?: (text: string, pageNumber?: number) => void;
  onAnnotate?: (
    text: string,
    pageNum?: number,
    colorHex?: string,
  ) => Promise<unknown> | void;
  onUpdateAnnotation?: (
    annotationId: string,
    expectedVersion: number | undefined,
    dto: { color?: string; comment?: string; tags?: string[] },
  ) => Promise<unknown>;
  onDeleteAnnotation?: (annotation: ReaderAnnotation) => void;
  onPageChange?: (current: number, total: number) => void;
  isSearchOpen?: boolean;
  onCloseSearch?: () => void;
  initialSearchQuery?: string;
}

/**
 * Unified EPUB & Web Snapshot Reader
 * Supports:
 * - Native `.epub` archive unpacking via JSZip (OPF spine + TOC + Chapter HTML)
 * - Clean Web Snapshot HTML rendering
 * - Text selection toolbar to Highlight & Add to Note (1:1 with PDF Reader)
 * - Reading themes (Normal, Sepia, Dark) & Zoom scaling
 */
export function EpubAndSnapshotViewer({
  url,
  mode,
  spaceId,
  title,
  sourceUrl,
  themeMode = 'normal',
  zoom = 1.0,
  activeColor = DEFAULT_ANNOTATION_COLOR,
  onSelectColor,
  annotations = [],
  onOutlineLoad,
  targetPage,
  onVisiblePageChange,
  onAddToNote,
  onAskAi,
  onAnnotate,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onPageChange,
  isSearchOpen = false,
  onCloseSearch,
  initialSearchQuery = '',
}: EpubAndSnapshotViewerProps) {
  const [chapters, setChapters] = useState<EpubChapter[]>([]);
  const [currentChapterIndex, setCurrentChapterIndex] = useState(0);
  const [searchQuery, setSearchQuery] = useState(initialSearchQuery);
  const deferredSearchQuery = useDeferredValue(searchQuery);

  const onPageChangeRef = useRef(onPageChange);
  useEffect(() => {
    onPageChangeRef.current = onPageChange;
  }, [onPageChange]);

  const onVisiblePageChangeRef = useRef(onVisiblePageChange);
  useEffect(() => {
    onVisiblePageChangeRef.current = onVisiblePageChange;
  }, [onVisiblePageChange]);

  const onOutlineLoadRef = useRef(onOutlineLoad);
  useEffect(() => {
    onOutlineLoadRef.current = onOutlineLoad;
  }, [onOutlineLoad]);

  const [snapshotHtml, setSnapshotHtml] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isTocOpen, setIsTocOpen] = useState(false);
  const [selectedText, setSelectedText] = useState('');
  const [activeHighlightTooltip, setActiveHighlightTooltip] =
    useState<ActiveHighlightTooltipState | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);

  const loadDocumentBlob = useReaderDocumentBlobLoader();

  // Load EPUB or Snapshot
  useEffect(() => {
    let cancelled = false;
    const abortController = new AbortController();

    async function loadContent() {
      setIsLoading(true);
      setError(null);
      try {
        if (mode === 'snapshot') {
          const blob = await loadDocumentBlob(url, abortController.signal, {
            spaceId,
            allowHtml: true,
          });
          if (cancelled || abortController.signal.aborted) return;

          const magicBytes = await blob.slice(0, 5).text();
          if (magicBytes === '%PDF-' || blob.type === 'application/pdf') {
            throw new Error(
              'This document is a PDF document, not an HTML web snapshot. Please open it with the PDF viewer.',
            );
          }

          const rawHtml = await blob.text();
          if (cancelled || abortController.signal.aborted) return;
          const sanitized = sanitizeReaderHtml(rawHtml);
          setSnapshotHtml(sanitized);
          onPageChangeRef.current?.(1, 1);
          onVisiblePageChangeRef.current?.(1);
          setIsLoading(false);
          return;
        }

        const blob = await loadDocumentBlob(url, abortController.signal, { spaceId });
        if (cancelled || abortController.signal.aborted) return;

        const epubMagic = await blob.slice(0, 5).text();
        if (epubMagic === '%PDF-' || blob.type === 'application/pdf') {
          throw new Error(
            'This document is a PDF document, not an EPUB eBook. Please open it with the PDF viewer.',
          );
        }

        const buffer = await blob.arrayBuffer();
        if (cancelled || abortController.signal.aborted) return;
        const loadedChapters = await unpackEpubArchiveChapters(
          buffer,
          abortController.signal,
        );
        if (cancelled || abortController.signal.aborted) return;

        setChapters(loadedChapters);
        setCurrentChapterIndex(0);
        const total = Math.max(1, loadedChapters.length);
        onPageChangeRef.current?.(1, total);
        onVisiblePageChangeRef.current?.(1);
        onOutlineLoadRef.current?.(
          loadedChapters.map((ch, idx) => ({
            title: ch.title,
            pageNumber: idx + 1,
          })),
        );
      } catch (err) {
        if (!cancelled && !abortController.signal.aborted) {
          setError(
            err instanceof Error
              ? err.message
              : 'Could not render this document.',
          );
        }
      } finally {
        if (!cancelled && !abortController.signal.aborted) {
          setIsLoading(false);
        }
      }
    }

    void loadContent();
    return () => {
      cancelled = true;
      abortController.abort();
    };
  }, [url, mode, spaceId, loadDocumentBlob]);

  // Sync external targetPage navigation (from ReaderToolbar or ReaderSidebar)
  const targetNavKey =
    targetPage && targetPage.pageNumber >= 1
      ? `${targetPage.pageNumber}:${targetPage.timestamp}:${chapters.length}:${mode}`
      : null;
  const [prevTargetNavKey, setPrevTargetNavKey] = useState<string | null>(targetNavKey);
  if (prevTargetNavKey !== targetNavKey) {
    setPrevTargetNavKey(targetNavKey);
    if (targetPage && targetPage.pageNumber >= 1 && mode === 'epub' && chapters.length > 0) {
      const nextIdx = Math.max(0, Math.min(chapters.length - 1, targetPage.pageNumber - 1));
      setCurrentChapterIndex(nextIdx);
    }
  }
  useEffect(() => {
    if (!targetPage || targetPage.pageNumber < 1) return;
    if (mode === 'epub' && chapters.length > 0) {
      const nextIdx = Math.max(0, Math.min(chapters.length - 1, targetPage.pageNumber - 1));
      onPageChangeRef.current?.(nextIdx + 1, chapters.length);
      onVisiblePageChangeRef.current?.(nextIdx + 1);
    } else if (mode === 'snapshot') {
      onPageChangeRef.current?.(1, 1);
      onVisiblePageChangeRef.current?.(1);
    }
  }, [targetPage, mode, chapters.length]);

  const syncSelectionFromDom = useCallback(() => {
    if (typeof window === 'undefined') return;
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) {
      setSelectedText('');
      return;
    }
    const viewport = viewportRef.current;
    const anchorNode = selection.anchorNode;
    if (viewport && anchorNode && !viewport.contains(anchorNode)) {
      return;
    }
    setSelectedText(selection.toString().trim());
  }, []);

  const handleMouseUp = useCallback(() => {
    syncSelectionFromDom();
  }, [syncSelectionFromDom]);

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const handleSelectionChange = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        syncSelectionFromDom();
      }, 180);
    };
    document.addEventListener('selectionchange', handleSelectionChange);
    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      document.removeEventListener('selectionchange', handleSelectionChange);
    };
  }, [syncSelectionFromDom]);

  const handleViewportClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const target = e.target instanceof Element ? e.target : null;
      if (!target) return;
      const anchorEl = target.closest('a');
      if (anchorEl) {
        const epubHref = anchorEl.getAttribute('data-epub-href');
        const rawHref = anchorEl.getAttribute('href') || '';
        if (epubHref) {
          e.preventDefault();
          const cleanTarget = epubHref.split('#')[0]?.replace(/^(\.\/|\.\.\/)+/, '') || '';
          if (mode === 'epub' && cleanTarget) {
            const targetIdx = chapters.findIndex(
              (ch) => ch.href === cleanTarget || ch.href.endsWith(`/${cleanTarget}`),
            );
            if (targetIdx >= 0) {
              setCurrentChapterIndex(targetIdx);
              onPageChangeRef.current?.(targetIdx + 1, chapters.length);
              onVisiblePageChangeRef.current?.(targetIdx + 1);
            }
          }
          return;
        }
        if (rawHref && !rawHref.startsWith('#') && !/^(https?:|mailto:|tel:|\/\/)/i.test(rawHref)) {
          e.preventDefault();
          return;
        }
      }
      const markEl = target.closest<HTMLElement>('mark[data-annotation-id]');
      if (!markEl) {
        setActiveHighlightTooltip(null);
        return;
      }
      const annId = markEl.getAttribute('data-annotation-id');
      if (!annId) return;
      const matchedAnn = annotations.find((a) => a.id === annId);
      if (!matchedAnn) return;

      const viewport = viewportRef.current;
      if (!viewport) return;
      const markRect = markEl.getBoundingClientRect();
      const vpRect = viewport.getBoundingClientRect();
      const top = markRect.bottom - vpRect.top + viewport.scrollTop + 6;
      const left = Math.max(
        16,
        Math.min(
          viewport.clientWidth - 300,
          markRect.left - vpRect.left + viewport.scrollLeft,
        ),
      );

      setActiveHighlightTooltip({
        id: matchedAnn.id,
        color: matchedAnn.color || DEFAULT_ANNOTATION_COLOR,
        comment: matchedAnn.comment || '',
        quote: matchedAnn.quoteText || matchedAnn.text || markEl.textContent || '',
        top,
        left,
        ann: matchedAnn,
      });
    },
    [annotations, chapters, mode],
  );

  const handlePrevChapter = () => {
    const next = Math.max(0, currentChapterIndex - 1);
    setCurrentChapterIndex(next);
    onPageChangeRef.current?.(next + 1, chapters.length);
    onVisiblePageChangeRef.current?.(next + 1);
  };

  const handleNextChapter = () => {
    const next = Math.min(chapters.length - 1, currentChapterIndex + 1);
    setCurrentChapterIndex(next);
    onPageChangeRef.current?.(next + 1, chapters.length);
    onVisiblePageChangeRef.current?.(next + 1);
  };

  const currentChapter = chapters[currentChapterIndex];
  const currentPageNum = mode === 'epub' ? currentChapterIndex + 1 : 1;

  const renderedChapterHtml = useMemo(() => {
    if (!currentChapter) return '';
    return highlightReaderHtml(
      currentChapter.htmlContent,
      annotations,
      currentPageNum,
      isSearchOpen,
      deferredSearchQuery,
    );
  }, [currentChapter, annotations, currentPageNum, isSearchOpen, deferredSearchQuery]);

  const renderedSnapshotHtml = useMemo(() => {
    if (!snapshotHtml) return '';
    return highlightReaderHtml(
      snapshotHtml,
      annotations,
      1,
      isSearchOpen,
      deferredSearchQuery,
    );
  }, [snapshotHtml, annotations, isSearchOpen, deferredSearchQuery]);

  const themeClasses =
    themeMode === 'dark'
      ? 'bg-canvas text-foreground'
      : themeMode === 'invert'
        ? 'bg-canvas text-foreground invert hue-rotate-180'
        : themeMode === 'sepia'
          ? 'bg-[#f4ecd8] text-[#3c3222]'
          : 'bg-canvas text-foreground';

  if (isLoading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-2.5 bg-canvas">
        <Loader2 className="size-5 animate-spin text-muted-foreground" />
        <p className="text-12 text-muted-foreground">
          {mode === 'epub'
            ? 'Opening EPUB eBook chapters...'
            : 'Loading archived Web Snapshot...'}
        </p>
      </div>
    );
  }

  if (error) {
    const rawFallbackUrl = sourceUrl || url;
    let safeFallbackUrl: string | null = null;
    if (rawFallbackUrl) {
      if (rawFallbackUrl.startsWith('/') && !rawFallbackUrl.startsWith('//')) {
        safeFallbackUrl = rawFallbackUrl;
      } else {
        try {
          const parsed = new URL(rawFallbackUrl);
          if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
            safeFallbackUrl = parsed.toString();
          }
        } catch (_err) {
          // Invalid URL protocol or syntax — refuse to open
          safeFallbackUrl = null;
        }
      }
    }
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-13 font-medium text-foreground">{error}</p>
        {safeFallbackUrl && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => window.open(safeFallbackUrl, '_blank', 'noopener,noreferrer')}
          >
            {mode === 'snapshot' && sourceUrl ? 'Open Original Page' : 'Download File Instead'}
          </Button>
        )}
      </div>
    );
  }

  return (
    <div
      className={cn(
        'flex-1 flex flex-col min-h-0 overflow-hidden relative',
        themeClasses,
      )}
    >
      <EpubViewerTopBar
        mode={mode}
        chapters={chapters}
        currentChapterIndex={currentChapterIndex}
        title={title}
        sourceUrl={sourceUrl}
        selectedText={selectedText}
        activeColor={activeColor}
        onClearSelection={() => setSelectedText('')}
        onToggleToc={() => setIsTocOpen((v) => !v)}
        onPrevChapter={handlePrevChapter}
        onNextChapter={handleNextChapter}
        onSelectColor={onSelectColor}
        onAnnotate={onAnnotate}
        onAddToNote={onAddToNote}
        onAskAi={onAskAi}
      />

      {/* Main Content Area with Collapsible EPUB Table of Contents */}
      <div className="flex-1 min-h-0 flex overflow-hidden relative">
        <EpubSearchAndTocOverlay
          mode={mode}
          isSearchOpen={isSearchOpen}
          searchQuery={searchQuery}
          onSearchQueryChange={setSearchQuery}
          onCloseSearch={onCloseSearch}
          isTocOpen={isTocOpen}
          onCloseToc={() => setIsTocOpen(false)}
          chapters={chapters}
          currentChapterIndex={currentChapterIndex}
          onSelectChapter={(idx) => {
            setCurrentChapterIndex(idx);
            onPageChange?.(idx + 1, chapters.length);
            onVisiblePageChange?.(idx + 1);
            setIsTocOpen(false);
          }}
        />

        {/* Reader Scroll Viewport */}
        <div
          ref={viewportRef}
          onMouseUp={handleMouseUp}
          onTouchEnd={handleMouseUp}
          onClick={handleViewportClick}
          className="flex-1 overflow-y-auto px-4 sm:px-6 py-8 md:px-14 relative"
        >
          {activeHighlightTooltip && (
            <AnnotationQuickEditCard
              tooltip={activeHighlightTooltip}
              visiblePage={currentPageNum}
              onUpdateAnnotation={onUpdateAnnotation}
              onDeleteAnnotation={onDeleteAnnotation}
              onAddToNote={onAddToNote}
              onAskAi={onAskAi}
              onUpdateTooltip={setActiveHighlightTooltip}
              onClose={() => setActiveHighlightTooltip(null)}
            />
          )}
          {mode === 'epub' ? (
            currentChapter ? (
              <article
                style={{ fontSize: `${Math.round(zoom * 100)}%`, contain: 'layout paint' }}
                className="max-w-3xl mx-auto prose prose-sm md:prose-base dark:prose-invert leading-relaxed select-text relative overflow-x-hidden"
                dangerouslySetInnerHTML={{ __html: renderedChapterHtml }}
              />
            ) : (
              <div className="text-center text-muted-foreground py-12 text-13">
                <BookOpen className="size-8 mx-auto mb-2 stroke-1" />
                No readable chapters found in this EPUB file.
              </div>
            )
          ) : snapshotHtml ? (
            <article
              style={{ fontSize: `${Math.round(zoom * 100)}%`, contain: 'layout paint' }}
              className="max-w-4xl mx-auto prose prose-sm md:prose-base dark:prose-invert leading-relaxed select-text relative overflow-x-hidden"
              dangerouslySetInnerHTML={{ __html: renderedSnapshotHtml }}
            />
          ) : (
            <WorkspaceEmptyState
              variant="document"
              title="Empty snapshot content"
              description="This web snapshot does not contain any readable HTML content."
            />
          )}
        </div>
      </div>
    </div>
  );
}

export default EpubAndSnapshotViewer;
