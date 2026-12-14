'use client';

/**
 * use-pdf-search.ts
 *
 * In-document PDF Search Engine (Block 6: UI Features Layer).
 * Location: `features/editor/subsystems/compiler/ui/hooks/usePdfSearch.ts`
 *
 * Features:
 * - Real-time case sensitivity, whole word boundary, and regex matching.
 * - Multi-page text indexing with page numbers and match coordinates.
 * - Live DOM text layer highlighting with active match spotlight (.flux-pdf-highlight / .flux-pdf-highlight-current).
 * - CodeMirror editor selection synchronization and command bus integration.
 * - Keyboard shortcuts: Enter / Shift+Enter navigation, Alt+C, Alt+W, Alt+R, Esc.
 */

import { useState, useRef, useEffect, useCallback } from 'react';
import { logger } from '@/shared/lib/logger';
import {
  editorCommandBus,
  getActiveEditorEngine,
} from '@/features/editor/core';
import {
  extractTextItemsFromTextContent,
  performRecursiveXyCut,
  type RawPdfTextContentItem,
} from '@/features/editor/subsystems/compiler/synctex/xy-cut';

export interface PdfSearchMatch {
  pageNum: number; // 1-based page number
  matchIndexInPage: number; // 0-based match index within page
  totalIndex: number; // 0-based match index across document
  text?: string;
}

export interface PdfDocumentProxyLike {
  numPages?: number;
  getPage(pageNumber: number): Promise<{
    view?: number[];
    getTextContent(): Promise<{ items: RawPdfTextContentItem[] }>;
  }>;
}

export interface UsePdfSearchOptions {
  pdfDocRef: React.MutableRefObject<PdfDocumentProxyLike | null>;
  pdfContainerRef: React.MutableRefObject<HTMLDivElement | null>;
  onScrollToPage?: (pageNum: number) => void;
}

const pdfPageTextCache = new WeakMap<PdfDocumentProxyLike, Map<number, string>>();

export function escapePdfSearchRegExp(string: string): string {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function buildPdfSearchRegex(
  query: string,
  caseSensitive: boolean,
  wholeWord: boolean,
  regex: boolean,
  global: boolean = true,
): RegExp | null {
  const trimmed = query.trim();
  if (!trimmed) return null;
  try {
    let pattern = regex ? trimmed : escapePdfSearchRegExp(trimmed);
    if (wholeWord) {
      pattern = `\\b(?:${pattern})\\b`;
    }
    const flags = (caseSensitive ? '' : 'i') + (global ? 'g' : '');
    return new RegExp(pattern, flags);
  } catch {
    return null;
  }
}

export function usePdfSearch({
  pdfDocRef,
  pdfContainerRef,
  onScrollToPage,
}: UsePdfSearchOptions) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [regex, setRegex] = useState(false);
  const [isRegexError, setIsRegexError] = useState(false);

  const [matches, setMatches] = useState<PdfSearchMatch[]>([]);
  const matchesRef = useRef<PdfSearchMatch[]>([]);
  const [currentMatchIndex, setCurrentMatchIndex] = useState<number>(0);
  const currentMatchIndexRef = useRef<number>(0);
  const [isSearching, setIsSearching] = useState(false);

  useEffect(() => {
    matchesRef.current = matches;
  }, [matches]);

  useEffect(() => {
    currentMatchIndexRef.current = currentMatchIndex;
  }, [currentMatchIndex]);

  // Clear any existing DOM highlight spans in .textLayer / .react-pdf__Page__textContent
  const clearDomHighlights = useCallback(() => {
    if (typeof document === 'undefined') return;
    const container = pdfContainerRef.current;
    if (!container) return;

    const highlights = container.querySelectorAll(
      '.flux-pdf-highlight, .flux-pdf-highlight-current',
    );
    highlights.forEach((node) => {
      const parent = node.parentNode;
      if (parent) {
        parent.replaceChild(document.createTextNode(node.textContent || ''), node);
        parent.normalize();
      }
    });
  }, [pdfContainerRef]);

  // Apply visual highlight marks into DOM .textLayer
  const applyDomHighlights = useCallback(
    (
      activeMatchIdx: number = currentMatchIndexRef.current,
      searchQuery: string = query,
      cs: boolean = caseSensitive,
      ww: boolean = wholeWord,
      re: boolean = regex,
    ) => {
      if (typeof document === 'undefined') return;
      const container = pdfContainerRef.current;
      if (!container) return;

      clearDomHighlights();

      const rx = buildPdfSearchRegex(searchQuery, cs, ww, re, true);
      if (!rx) return;

      const textLayers = container.querySelectorAll(
        '.textLayer, .react-pdf__Page__textContent',
      );
      if (!textLayers || textLayers.length === 0) return;

      const pageCounters = new Map<number, number>();
      for (const m of matchesRef.current) {
        if (!pageCounters.has(m.pageNum)) {
          pageCounters.set(m.pageNum, m.totalIndex);
        }
      }

      let fallbackCounter = 0;

      textLayers.forEach((layer) => {
        const pageShell = layer.closest<HTMLElement>('[data-page-num]');
        const pageNum = pageShell ? Number(pageShell.dataset.pageNum) : NaN;
        const hasPageBase = !Number.isNaN(pageNum) && pageCounters.has(pageNum);
        let layerCounter = hasPageBase ? pageCounters.get(pageNum)! : fallbackCounter;

        const spans = layer.querySelectorAll('span');
        spans.forEach((span) => {
          const originalText = span.textContent || '';
          if (!originalText) return;

          rx.lastIndex = 0;
          if (!rx.test(originalText)) return;

          rx.lastIndex = 0;
          const fragment = document.createDocumentFragment();
          let lastIndex = 0;
          let match: RegExpExecArray | null;

          while ((match = rx.exec(originalText)) !== null) {
            const start = match.index;
            const end = start + match[0].length;
            if (end === start) {
              rx.lastIndex++;
              continue;
            }

            if (start > lastIndex) {
              fragment.appendChild(
                document.createTextNode(originalText.slice(lastIndex, start)),
              );
            }

            const isCurrent = layerCounter === activeMatchIdx;
            const mark = document.createElement('mark');
            mark.className = isCurrent
              ? 'flux-pdf-highlight flux-pdf-highlight-current'
              : 'flux-pdf-highlight';
            mark.setAttribute('data-match-index', String(layerCounter));
            mark.textContent = match[0];
            fragment.appendChild(mark);

            layerCounter++;
            lastIndex = end;
          }

          if (lastIndex < originalText.length) {
            fragment.appendChild(
              document.createTextNode(originalText.slice(lastIndex)),
            );
          }

          span.textContent = '';
          span.appendChild(fragment);
        });

        if (hasPageBase) {
          pageCounters.set(pageNum, layerCounter);
        } else {
          fallbackCounter = layerCounter;
        }
      });

      const activeMark = container.querySelector<HTMLElement>(
        `mark[data-match-index="${activeMatchIdx}"]`,
      );
      if (activeMark && typeof activeMark.scrollIntoView === 'function') {
        activeMark.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
          inline: 'nearest',
        });
      }
    },
    [
      pdfContainerRef,
      clearDomHighlights,
      query,
      caseSensitive,
      wholeWord,
      regex,
    ],
  );

  // Update active mark spotlight when index changes
  const updateActiveHighlight = useCallback(
    (targetIndex: number) => {
      if (typeof document === 'undefined') return;
      const container = pdfContainerRef.current;
      if (!container) return;

      const currentMarks = container.querySelectorAll('.flux-pdf-highlight-current');
      currentMarks.forEach((m) => m.classList.remove('flux-pdf-highlight-current'));

      const targetMark = container.querySelector<HTMLElement>(
        `mark[data-match-index="${targetIndex}"]`,
      );

      if (targetMark) {
        targetMark.classList.add('flux-pdf-highlight-current');
        if (typeof targetMark.scrollIntoView === 'function') {
          targetMark.scrollIntoView({
            behavior: 'smooth',
            block: 'center',
            inline: 'nearest',
          });
        }
      } else {
        applyDomHighlights(targetIndex);
      }
    },
    [pdfContainerRef, applyDomHighlights],
  );

  // Scroll viewport to target match page
  const scrollToMatch = useCallback(
    (match: PdfSearchMatch, matchIndex: number) => {
      if (onScrollToPage) {
        onScrollToPage(match.pageNum);
      }
      updateActiveHighlight(matchIndex);
    },
    [onScrollToPage, updateActiveHighlight],
  );

  // Track active search generation to cancel stale in-flight page extractions
  const searchGenerationRef = useRef<number>(0);

  // Execute text extraction and matching across all document pages
  const executeSearch = useCallback(
    async (
      searchQuery: string,
      opts?: {
        caseSens?: boolean;
        word?: boolean;
        reg?: boolean;
      },
    ) => {
      const currentGen = ++searchGenerationRef.current;
      clearDomHighlights();

      const cs = opts?.caseSens ?? caseSensitive;
      const ww = opts?.word ?? wholeWord;
      const re = opts?.reg ?? regex;

      const trimmed = searchQuery.trim();
      if (!trimmed || !pdfDocRef.current) {
        matchesRef.current = [];
        setMatches([]);
        setCurrentMatchIndex(0);
        setIsSearching(false);
        setIsRegexError(false);
        return;
      }

      const rx = buildPdfSearchRegex(trimmed, cs, ww, re, true);
      if (!rx) {
        if (re) {
          setIsRegexError(true);
        }
        matchesRef.current = [];
        setMatches([]);
        setCurrentMatchIndex(0);
        setIsSearching(false);
        return;
      }

      setIsRegexError(false);
      setIsSearching(true);
      const pdf = pdfDocRef.current;
      const totalPages = pdf.numPages || 0;
      const foundMatches: PdfSearchMatch[] = [];

      let docPageCache = pdfPageTextCache.get(pdf);
      if (!docPageCache) {
        docPageCache = new Map<number, string>();
        pdfPageTextCache.set(pdf, docPageCache);
      }

      const extractSinglePageText = async (p: number): Promise<string> => {
        const cached = docPageCache.get(p);
        if (cached !== undefined) return cached;

        const page = await pdf.getPage(p);
        if (!page || typeof page.getTextContent !== 'function') return '';
        const textContent = await page.getTextContent();
        if (!textContent || !Array.isArray(textContent.items)) return '';

        let pageStr = '';
        try {
          const textItems = extractTextItemsFromTextContent(textContent, page.view);
          const pageWidth =
            page.view && page.view.length >= 4
              ? page.view[2] - page.view[0]
              : 595;
          const pageHeight =
            page.view && page.view.length >= 4
              ? page.view[3] - page.view[1]
              : 842;
          const layout = performRecursiveXyCut(textItems, {
            pageWidth: pageWidth > 0 ? pageWidth : 595,
            pageHeight: pageHeight > 0 ? pageHeight : 842,
          });
          pageStr = layout.fullText;
        } catch {
          pageStr = '';
        }

        if (!pageStr) {
          pageStr = textContent.items
            .map((item) => item.str || '')
            .join(' ');
        }
        docPageCache.set(p, pageStr);
        const cleanupFn =
          page && typeof page === 'object' && 'cleanup' in page ? page.cleanup : undefined;
        if (typeof cleanupFn === 'function') {
          try {
            cleanupFn.call(page);
          } catch (_err) {
            // Ignore PDF.js page cleanup error during search text extraction
          }
        }
        return pageStr;
      };

      try {
        // Hydrate uncached pages in bounded concurrent batches (8 pages per batch)
        const PAGE_BATCH_SIZE = 8;
        for (let batchStart = 1; batchStart <= totalPages; batchStart += PAGE_BATCH_SIZE) {
          if (searchGenerationRef.current !== currentGen) return;
          const batchEnd = Math.min(totalPages, batchStart + PAGE_BATCH_SIZE - 1);
          const uncachedPages: number[] = [];
          for (let p = batchStart; p <= batchEnd; p++) {
            if (!docPageCache.has(p)) {
              uncachedPages.push(p);
            }
          }
          if (uncachedPages.length > 0) {
            await Promise.all(uncachedPages.map(extractSinglePageText));
          }
        }

        if (searchGenerationRef.current !== currentGen) return;

        let globalIdx = 0;
        for (let p = 1; p <= totalPages; p++) {
          const pageStr = docPageCache.get(p);
          if (!pageStr) continue;

          rx.lastIndex = 0;
          let match: RegExpExecArray | null;
          let pageMatchIdx = 0;

          while ((match = rx.exec(pageStr)) !== null) {
            foundMatches.push({
              pageNum: p,
              matchIndexInPage: pageMatchIdx,
              totalIndex: globalIdx,
              text: match[0],
            });
            globalIdx++;
            pageMatchIdx++;

            if (match[0].length === 0) {
              rx.lastIndex++;
            }
          }
        }

        matchesRef.current = foundMatches;
        setMatches(foundMatches);
        setCurrentMatchIndex(0);

        if (foundMatches.length > 0) {
          scrollToMatch(foundMatches[0], 0);
          applyDomHighlights(0, trimmed, cs, ww, re);
        }
      } catch (err) {
        if (searchGenerationRef.current === currentGen) {
          logger.warn('[usePdfSearch] Error during search', { error: err });
          matchesRef.current = [];
          setMatches([]);
        }
      } finally {
        if (searchGenerationRef.current === currentGen) {
          setIsSearching(false);
        }
      }
    },
    [
      pdfDocRef,
      clearDomHighlights,
      caseSensitive,
      wholeWord,
      regex,
      scrollToMatch,
      applyDomHighlights,
    ],
  );

  // Helper to get selected text from editor or window selection
  const getSelectedText = useCallback((): string => {
    if (typeof window === 'undefined') return '';
    let editorSel: string | undefined;
    try {
      editorSel = getActiveEditorEngine()?.getSelectedText?.();
    } catch (_err) {
      // Ignore selection read failure when active editor surface is unavailable
    }
    if (
      editorSel &&
      editorSel.trim() &&
      editorSel.length < 100 &&
      !editorSel.includes('\n')
    ) {
      return editorSel.trim();
    }

    const sel = window.getSelection()?.toString();
    if (sel && sel.trim() && sel.length < 100 && !sel.includes('\n')) {
      return sel.trim();
    }
    return '';
  }, []);

  // Advance to next match
  const nextMatch = useCallback(() => {
    if (matches.length === 0) return;
    const nextIdx = (currentMatchIndex + 1) % matches.length;
    setCurrentMatchIndex(nextIdx);
    scrollToMatch(matches[nextIdx], nextIdx);
  }, [matches, currentMatchIndex, scrollToMatch]);

  // Go to previous match
  const prevMatch = useCallback(() => {
    if (matches.length === 0) return;
    const prevIdx = (currentMatchIndex - 1 + matches.length) % matches.length;
    setCurrentMatchIndex(prevIdx);
    scrollToMatch(matches[prevIdx], prevIdx);
  }, [matches, currentMatchIndex, scrollToMatch]);

  // Option toggles
  const toggleCaseSensitive = useCallback(() => {
    setCaseSensitive((prev) => !prev);
  }, []);

  const toggleWholeWord = useCallback(() => {
    setWholeWord((prev) => !prev);
  }, []);

  const toggleRegex = useCallback(() => {
    setRegex((prev) => !prev);
  }, []);

  // Open search with optional pre-fill
  const openSearch = useCallback(
    (initialQuery?: string) => {
      setIsOpen(true);
      if (initialQuery !== undefined) {
        setQuery(initialQuery);
      } else if (!query) {
        const sel = getSelectedText();
        if (sel) setQuery(sel);
      }
    },
    [query, getSelectedText],
  );

  const closeSearch = useCallback(() => {
    setIsOpen(false);
    setQuery('');
    matchesRef.current = [];
    setMatches([]);
    setCurrentMatchIndex(0);
    setIsRegexError(false);
    clearDomHighlights();
  }, [clearDomHighlights]);

  const toggleSearch = useCallback(() => {
    setIsOpen((prev) => {
      const next = !prev;
      if (next) {
        if (!query) {
          const sel = getSelectedText();
          if (sel) setQuery(sel);
        }
      } else {
        setQuery('');
        matchesRef.current = [];
        setMatches([]);
        setCurrentMatchIndex(0);
        setIsRegexError(false);
        clearDomHighlights();
      }
      return next;
    });
  }, [query, clearDomHighlights, getSelectedText]);

  // Debounced search when query or options change
  useEffect(() => {
    if (!isOpen) return undefined;
    const timer = setTimeout(() => {
      void executeSearch(query);
    }, 180);
    return () => clearTimeout(timer);
  }, [query, isOpen, executeSearch]);

  // Command bus subscriptions
  useEffect(() => {
    const unsubFind = editorCommandBus.subscribe('viewer:find', (cmd) => {
      if (cmd.open === false) {
        closeSearch();
        return;
      }
      setIsOpen(true);
      if (cmd.caseSensitive !== undefined) setCaseSensitive(cmd.caseSensitive);
      if (cmd.wholeWord !== undefined) setWholeWord(cmd.wholeWord);
      if (cmd.regex !== undefined) setRegex(cmd.regex);
      if (cmd.query !== undefined) {
        setQuery(cmd.query);
      } else if (!query) {
        const sel = getSelectedText();
        if (sel) setQuery(sel);
      }
    });

    const unsubNext = editorCommandBus.subscribe('viewer:find-next', () => {
      nextMatch();
    });

    const unsubPrev = editorCommandBus.subscribe('viewer:find-prev', () => {
      prevMatch();
    });

    return () => {
      unsubFind();
      unsubNext();
      unsubPrev();
    };
  }, [closeSearch, query, getSelectedText, nextMatch, prevMatch]);

  // Global Ctrl+F / Cmd+F shortcut inside viewer
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        const container = pdfContainerRef.current;
        if (
          container &&
          (container.contains(document.activeElement) ||
            container.matches(':hover'))
        ) {
          e.preventDefault();
          e.stopPropagation();
          openSearch();
        }
      } else if (e.key === 'Escape' && isOpen) {
        e.preventDefault();
        closeSearch();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, openSearch, closeSearch, pdfContainerRef]);

  return {
    isOpen,
    query,
    setQuery,
    matches,
    currentMatchIndex,
    isSearching,
    caseSensitive,
    setCaseSensitive,
    toggleCaseSensitive,
    wholeWord,
    setWholeWord,
    toggleWholeWord,
    regex,
    setRegex,
    toggleRegex,
    isRegexError,
    nextMatch,
    prevMatch,
    openSearch,
    closeSearch,
    toggleSearch,
    applyDomHighlights,
    clearDomHighlights,
    executeSearch,
  };
}
