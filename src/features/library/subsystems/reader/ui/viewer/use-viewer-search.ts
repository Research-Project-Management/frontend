'use client';

import React, { useState, useEffect, useRef, useMemo, useCallback, useDeferredValue } from 'react';
import { isPdfDocumentValid } from '@/shared/lib/pdfjs-worker';
import type { DocumentFulltext } from '@/features/library/subsystems/reader/types/reader.types';
import { useViewerSearchAnchors } from '@/features/library/subsystems/reader/core/use-pdf-interaction';
import {
  foldDiacritics,
  isRecord,
  searchPdfPages,
  cyclePdfSearchMatch,
  type PdfTextMatch,
} from '@/features/library/subsystems/reader/core/reader.view-model';

export interface PdfSearchDocumentProxy {
  numPages: number;
  getPage?: (pageNumber: number) => Promise<{
    getTextContent: () => Promise<{
      items: Array<unknown>;
    }>;
    cleanup?: () => Promise<void> | void;
  }>;
}

export interface UseViewerSearchOptions {
  isSearchOpen: boolean;
  initialSearchQuery?: string;
  attachmentId?: string;
  spaceId?: string;
  fulltext?: DocumentFulltext | null;
  numPages: number;
  pageRefs: React.MutableRefObject<Map<number, HTMLDivElement>>;
  pdfDocument?: PdfSearchDocumentProxy | null;
  scrollToPage: (page: number) => void;
}

export function useViewerSearch({
  isSearchOpen,
  initialSearchQuery,
  attachmentId,
  spaceId,
  fulltext,
  numPages,
  pageRefs,
  pdfDocument,
  scrollToPage,
}: UseViewerSearchOptions) {
  const [searchQuery, setSearchQuery] = useState(initialSearchQuery || '');
  const [debouncedState, setDebouncedState] = useState(initialSearchQuery || '');
  const debouncedSearchQuery = searchQuery.trim() ? debouncedState : '';
  const deferredSearchQuery = useDeferredValue(debouncedSearchQuery);
  const [matchCase, setMatchCase] = useState(false);
  const [wholeWords, setWholeWords] = useState(false);
  const [currentMatchIdx, setCurrentMatchIdx] = useState(0);

  const [prevInitialSearchQuery, setPrevInitialSearchQuery] = useState(initialSearchQuery);
  if (prevInitialSearchQuery !== initialSearchQuery) {
    setPrevInitialSearchQuery(initialSearchQuery);
    if (initialSearchQuery) {
      setSearchQuery(initialSearchQuery);
      setDebouncedState(initialSearchQuery);
    }
  }

  const [prevIsSearchOpen, setPrevIsSearchOpen] = useState(isSearchOpen);
  if (prevIsSearchOpen !== isSearchOpen) {
    setPrevIsSearchOpen(isSearchOpen);
    if (!isSearchOpen) {
      setSearchQuery('');
      setDebouncedState('');
      setCurrentMatchIdx(0);
    }
  }

  const [extractedDocPages, setExtractedDocPages] = useState<{
    doc: PdfSearchDocumentProxy | null;
    pages: ReadonlyArray<{ pageNumber: number; text: string }>;
  }>({ doc: null, pages: [] });

  const serverAnchorMatches = useViewerSearchAnchors(
    attachmentId,
    debouncedSearchQuery,
    spaceId,
  );
  const searchInputRef = useRef<HTMLInputElement>(null);
  const extractedForDocRef = useRef<PdfSearchDocumentProxy | null>(null);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      return undefined;
    }
    const timer = setTimeout(() => {
      setDebouncedState(trimmed);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    if (!isSearchOpen) {
      return undefined;
    }
    const timerId = setTimeout(() => searchInputRef.current?.focus(), 80);
    return () => clearTimeout(timerId);
  }, [isSearchOpen]);

  const fulltextSections = fulltext?.sections;
  const indexedSections = useMemo(() => {
    if (!fulltextSections) return null;
    return fulltextSections
      .filter((sec) => typeof sec.page === 'number' && Number.isFinite(sec.page) && sec.page >= 1)
      .map((sec) => {
        const lowerCorpus = [
          sec.title ? sec.title.toLowerCase() : '',
          ...(sec.paragraphs ? sec.paragraphs.map((p) => p.toLowerCase()) : []),
        ].join('\n');
        return {
          page: sec.page,
          title: sec.title,
          lowerCorpus,
          foldedCorpus: foldDiacritics(lowerCorpus),
        };
      });
  }, [fulltextSections]);

  const fulltextPages = fulltext?.pages;
  const backendFulltextPages = useMemo(() => {
    if (!Array.isArray(fulltextPages) || fulltextPages.length === 0) return null;
    return fulltextPages.filter(
      (p) =>
        p &&
        typeof p.pageNumber === 'number' &&
        p.pageNumber >= 1 &&
        typeof p.text === 'string',
    );
  }, [fulltextPages]);

  const hasActiveSearchQuery = debouncedSearchQuery.trim().length >= 2;

  useEffect(() => {
    if (backendFulltextPages && backendFulltextPages.length > 0) {
      return undefined;
    }
    if (!pdfDocument) {
      extractedForDocRef.current = null;
      return undefined;
    }
    if (!hasActiveSearchQuery) return undefined;
    if (extractedForDocRef.current === pdfDocument) return undefined;
    const getPageFn = pdfDocument.getPage;
    if (
      !isPdfDocumentValid(pdfDocument) ||
      typeof getPageFn !== 'function' ||
      numPages <= 0
    ) {
      return undefined;
    }

    const currentDoc = pdfDocument;
    const boundGetPage = getPageFn.bind(currentDoc);
    let cancelled = false;

    async function extractAllPagesText() {
      const pages: Array<{ pageNumber: number; text: string }> = [];
      const BATCH_SIZE = 4;
      for (let start = 1; start <= numPages; start += BATCH_SIZE) {
        if (cancelled) return;
        const end = Math.min(numPages, start + BATCH_SIZE - 1);
        const batchNums: number[] = [];
        for (let p = start; p <= end; p++) {
          batchNums.push(p);
        }
        const batchResults = await Promise.all(
          batchNums.map(async (p) => {
            if (cancelled) return null;
            let page:
              | Awaited<ReturnType<NonNullable<PdfSearchDocumentProxy['getPage']>>>
              | undefined;
            try {
              page = await boundGetPage(p);
              if (cancelled) return null;
              const textContent = await page.getTextContent();
              if (cancelled) return null;
              const pageStr = textContent.items
                .map((item) => {
                  if (isRecord(item) && typeof item.str === 'string') {
                    return item.str;
                  }
                  return '';
                })
                .join(' ');
              return { pageNumber: p, text: pageStr };
            } catch {
              return null;
            } finally {
              try {
                void page?.cleanup?.();
              } catch (_err) {
                // Ignore cleanup failure
              }
            }
          }),
        );
        for (const res of batchResults) {
          if (res) pages.push(res);
        }
      }
      if (!cancelled) {
        extractedForDocRef.current = currentDoc;
        setExtractedDocPages({ doc: currentDoc, pages });
      }
    }

    void extractAllPagesText();
    return () => {
      cancelled = true;
    };
  }, [backendFulltextPages, pdfDocument, numPages, hasActiveSearchQuery]);

  const extractedPageList = useMemo(() => {
    if (backendFulltextPages && backendFulltextPages.length > 0) {
      return backendFulltextPages;
    }
    if (pdfDocument && extractedDocPages.doc === pdfDocument) {
      return extractedDocPages.pages;
    }
    return null;
  }, [backendFulltextPages, pdfDocument, extractedDocPages]);

  const [domFallbackPages, setDomFallbackPages] = useState<
    ReadonlyArray<{ pageNumber: number; text: string }>
  >([]);
  useEffect(() => {
    const query = deferredSearchQuery.trim();
    if (!query || query.length < 2 || numPages <= 0) {
      return undefined;
    }
    const timer = setTimeout(() => {
      const nextDomPages: Array<{ pageNumber: number; text: string }> = [];
      for (let p = 1; p <= numPages; p++) {
        const pEl = pageRefs.current.get(p);
        const domText = pEl?.querySelector('.react-pdf__Page__textContent')?.textContent || '';
        if (domText) {
          nextDomPages.push({ pageNumber: p, text: domText });
        }
      }
      setDomFallbackPages((prev) => {
        if (
          prev.length === nextDomPages.length &&
          prev.every(
            (item, idx) =>
              item.pageNumber === nextDomPages[idx]?.pageNumber &&
              item.text === nextDomPages[idx]?.text,
          )
        ) {
          return prev;
        }
        return nextDomPages;
      });
    }, 0);
    return () => clearTimeout(timer);
  }, [deferredSearchQuery, numPages, pageRefs]);

  const searchMatches = useMemo(() => {
    const rawQuery = deferredSearchQuery.trim();
    if (!rawQuery || rawQuery.length < 2) return [];
    const qLower = rawQuery.toLowerCase();
    const qFolded = foldDiacritics(qLower);

    const list: Array<
      PdfTextMatch & {
        page: number;
        occurrenceInPage: number;
        title?: string;
      }
    > = [];
    const pageOccurrenceCounter = new Map<number, number>();
    const matchedPages = new Set<number>();

    if (numPages > 0) {
      const extractedByPage = new Map<number, { pageNumber: number; text: string }>();
      if (extractedPageList) {
        for (const pageObj of extractedPageList) {
          extractedByPage.set(pageObj.pageNumber, pageObj);
        }
      }
      for (const domObj of domFallbackPages) {
        if (!extractedByPage.has(domObj.pageNumber)) {
          extractedByPage.set(domObj.pageNumber, domObj);
        }
      }

      const candidatePages: Array<{ pageNumber: number; text: string }> = [];
      for (let p = 1; p <= numPages; p++) {
        const extractedObj = extractedByPage.get(p);
        if (extractedObj) {
          candidatePages.push(extractedObj);
        }
      }

      if (candidatePages.length > 0) {
        const pdfMatches = searchPdfPages(candidatePages, deferredSearchQuery, {
          matchCase,
          wholeWords,
        });
        for (const match of pdfMatches) {
          const occ = pageOccurrenceCounter.get(match.pageNumber) ?? 0;
          pageOccurrenceCounter.set(match.pageNumber, occ + 1);
          matchedPages.add(match.pageNumber);
          list.push({
            ...match,
            page: match.pageNumber,
            occurrenceInPage: occ,
          });
        }
      }
    }

    if (serverAnchorMatches.length > 0) {
      for (const anchor of serverAnchorMatches) {
        const pageNum =
          typeof anchor.pageIndex === 'number' && anchor.pageIndex >= 0
            ? anchor.pageIndex + 1
            : 1;
        if (matchedPages.has(pageNum)) continue;
        const occ = pageOccurrenceCounter.get(pageNum) ?? 0;
        pageOccurrenceCounter.set(pageNum, occ + 1);
        list.push({
          matchIndex: list.length,
          pageNumber: pageNum,
          page: pageNum,
          occurrenceInPage: occ,
          matchedText: rawQuery,
          snippet: anchor.snippet || '',
          charOffset: anchor.charOffsetStart || 0,
        });
      }
      for (const anchor of serverAnchorMatches) {
        const pageNum =
          typeof anchor.pageIndex === 'number' && anchor.pageIndex >= 0
            ? anchor.pageIndex + 1
            : 1;
        matchedPages.add(pageNum);
      }
    }

    if (indexedSections) {
      for (const sec of indexedSections) {
        if (matchedPages.has(sec.page)) continue;
        if (sec.lowerCorpus.includes(qLower) || (qFolded && sec.foldedCorpus.includes(qFolded))) {
          list.push({
            matchIndex: list.length,
            pageNumber: sec.page,
            page: sec.page,
            occurrenceInPage: 0,
            matchedText: rawQuery,
            snippet: sec.title || '',
            charOffset: 0,
            title: sec.title,
          });
          matchedPages.add(sec.page);
        }
      }
    }

    return list.sort((a, b) => a.page - b.page || a.occurrenceInPage - b.occurrenceInPage);
  }, [
    deferredSearchQuery,
    matchCase,
    wholeWords,
    serverAnchorMatches,
    indexedSections,
    numPages,
    extractedPageList,
    domFallbackPages,
  ]);

  const highlightActiveOccurrenceOnPage = useCallback(
    (pageNumber: number, occurrenceInPage: number) => {
      const applyMarkFocus = () => {
        const pageEl = pageRefs.current.get(pageNumber);
        if (!pageEl) return false;
        const marks = pageEl.querySelectorAll<HTMLElement>('mark[data-pdf-search-match="true"]');
        if (marks.length === 0) return false;

        pageRefs.current.forEach((el) => {
          el.querySelectorAll<HTMLElement>('mark[data-pdf-search-active="true"]').forEach((m) => {
            m.removeAttribute('data-pdf-search-active');
            m.style.backgroundColor = 'rgba(250, 204, 21, 0.45)';
            m.style.boxShadow = 'none';
          });
        });

        const targetMark = marks[occurrenceInPage] ?? marks[0];
        if (targetMark) {
          targetMark.setAttribute('data-pdf-search-active', 'true');
          targetMark.style.backgroundColor = 'rgba(249, 115, 22, 0.65)';
          targetMark.style.boxShadow = '0 0 0 2px rgba(249, 115, 22, 0.85)';
          if (typeof targetMark.scrollIntoView === 'function') {
            targetMark.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
          return true;
        }
        return false;
      };

      if (!applyMarkFocus()) {
        setTimeout(() => {
          applyMarkFocus();
        }, 120);
      }
    },
    [pageRefs],
  );

  const handleNextMatch = useCallback(() => {
    if (searchMatches.length === 0) return;
    const cycled = cyclePdfSearchMatch(searchMatches, currentMatchIdx, 'next');
    const nextIdx = cycled.activeMatchIndex >= 0 ? cycled.activeMatchIndex : 0;
    setCurrentMatchIdx(nextIdx);
    const m = searchMatches[nextIdx];
    if (m) {
      scrollToPage(m.page);
      highlightActiveOccurrenceOnPage(m.page, m.occurrenceInPage);
    }
  }, [searchMatches, currentMatchIdx, scrollToPage, highlightActiveOccurrenceOnPage]);

  const handlePrevMatch = useCallback(() => {
    if (searchMatches.length === 0) return;
    const cycled = cyclePdfSearchMatch(searchMatches, currentMatchIdx, 'prev');
    const prevIdx = cycled.activeMatchIndex >= 0 ? cycled.activeMatchIndex : 0;
    setCurrentMatchIdx(prevIdx);
    const m = searchMatches[prevIdx];
    if (m) {
      scrollToPage(m.page);
      highlightActiveOccurrenceOnPage(m.page, m.occurrenceInPage);
    }
  }, [searchMatches, currentMatchIdx, scrollToPage, highlightActiveOccurrenceOnPage]);

  const activeQueryScrollKey = useMemo(() => {
    const q = debouncedSearchQuery.trim();
    return q.length >= 2 && searchMatches.length > 0 ? `${q}|${matchCase}|${wholeWords}` : '';
  }, [debouncedSearchQuery, matchCase, wholeWords, searchMatches.length]);
  const [prevQueryScrollKey, setPrevQueryScrollKey] = useState<string>('');
  if (prevQueryScrollKey !== activeQueryScrollKey) {
    setPrevQueryScrollKey(activeQueryScrollKey);
    if (activeQueryScrollKey) {
      setCurrentMatchIdx(0);
    }
  }

  const lastScrolledQueryKeyRef = useRef<string>('');
  useEffect(() => {
    const q = debouncedSearchQuery.trim();
    const queryKey = `${q}|${matchCase}|${wholeWords}`;
    if (
      q &&
      q.length >= 2 &&
      searchMatches.length > 0 &&
      lastScrolledQueryKeyRef.current !== queryKey
    ) {
      lastScrolledQueryKeyRef.current = queryKey;
      const first = searchMatches[0];
      if (first?.page) {
        scrollToPage(first.page);
        highlightActiveOccurrenceOnPage(first.page, first.occurrenceInPage);
      }
    }
  }, [
    debouncedSearchQuery,
    matchCase,
    wholeWords,
    searchMatches,
    scrollToPage,
    highlightActiveOccurrenceOnPage,
  ]);

  const escapeHtml = useCallback((str: string) => {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }, []);

  const customTextRenderer = useMemo(() => {
    const q = debouncedSearchQuery.trim();
    if (!q || q.length < 2) return undefined;
    const cleanQuery = q.normalize('NFC');
    const targetQuery = matchCase ? cleanQuery : foldDiacritics(cleanQuery);
    if (!targetQuery) return undefined;

    const isWordChar = (ch?: string) => Boolean(ch && /[\p{L}\p{N}_]/u.test(ch));

    return ({ str }: { str: string }) => {
      if (!str) return '';
      const normStr = str.normalize('NFC');
      const quickHaystack = matchCase ? normStr : foldDiacritics(normStr);
      if (!quickHaystack.includes(targetQuery)) {
        return escapeHtml(normStr);
      }

      let targetStr = '';
      const targetToRawStart: number[] = [];
      const targetToRawEnd: number[] = [];

      if (matchCase) {
        targetStr = normStr;
        for (let i = 0; i < normStr.length; i++) {
          targetToRawStart.push(i);
          targetToRawEnd.push(i + 1);
        }
      } else {
        for (let i = 0; i < normStr.length; ) {
          const cp = normStr.codePointAt(i) ?? 0;
          const charLen = cp > 0xffff ? 2 : 1;
          const rawChar = normStr.slice(i, i + charLen);
          const foldedChar = foldDiacritics(rawChar);
          for (let k = 0; k < foldedChar.length; k++) {
            targetToRawStart.push(i);
            targetToRawEnd.push(i + charLen);
          }
          targetStr += foldedChar;
          i += charLen;
        }
      }

      if (!targetStr.includes(targetQuery)) {
        return escapeHtml(normStr);
      }

      let out = '';
      let rawCursor = 0;
      let searchPos = 0;
      while (searchPos <= targetStr.length - targetQuery.length) {
        const idx = targetStr.indexOf(targetQuery, searchPos);
        if (idx === -1) break;
        const matchEndIdx = idx + targetQuery.length - 1;
        const rawStart = targetToRawStart[idx] ?? 0;
        const rawEnd = targetToRawEnd[matchEndIdx] ?? normStr.length;

        if (wholeWords) {
          const before = rawStart > 0 ? normStr[rawStart - 1] : undefined;
          const after = rawEnd < normStr.length ? normStr[rawEnd] : undefined;
          if (isWordChar(before) || isWordChar(after)) {
            searchPos = idx + 1;
            continue;
          }
        }

        if (rawStart >= rawCursor && rawEnd > rawStart) {
          out += escapeHtml(normStr.slice(rawCursor, rawStart));
          out += `<mark data-pdf-search-match="true" class="bg-warning/40 text-transparent rounded-xs">${escapeHtml(normStr.slice(rawStart, rawEnd))}</mark>`;
          rawCursor = rawEnd;
        }
        searchPos = idx + Math.max(1, targetQuery.length);
      }

      out += escapeHtml(normStr.slice(rawCursor));
      return out;
    };
  }, [debouncedSearchQuery, matchCase, wholeWords, escapeHtml]);

  const pagesWithMatches = useMemo(() => {
    const pages = new Set<number>();
    for (const m of searchMatches) {
      pages.add(m.page);
    }
    return pages;
  }, [searchMatches]);

  const isSearchPending = Boolean(hasActiveSearchQuery && searchMatches.length === 0 && !extractedPageList && domFallbackPages.length === 0 && !indexedSections);

  return {
    searchQuery,
    setSearchQuery,
    matchCase,
    setMatchCase,
    wholeWords,
    setWholeWords,
    currentMatchIdx,
    searchMatches,
    pagesWithMatches,
    isSearchPending,
    searchInputRef,
    handleNextMatch,
    handlePrevMatch,
    customTextRenderer,
  };
}
