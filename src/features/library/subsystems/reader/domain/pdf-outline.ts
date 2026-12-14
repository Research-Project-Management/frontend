/**
 * PDF Outline Resolution, Filtering, and Reader Preference Persistence Domain.
 */

import type {
  PdfOutlineItem,
  PdfOutlineNode,
  PdfOutlineProxyDoc,
  PdfSearchCycleResult,
  PdfTextMatch,
} from '@/features/library/subsystems/reader/types/reader.types';
import { foldDiacritics } from '@/features/library/domain/citations';
import {
  getStringField,
  isRecord,
  toSafeString,
} from '@/features/library/domain/type-guards';

const FOLDED_PAGE_TEXT_CACHE = new WeakMap<
  { pageNumber: number; text: string },
  {
    rawText: string;
    foldedText: string;
    foldedToRawStart: number[];
    foldedToRawEnd: number[];
  }
>();

const COMBINING_MARK_RE = /\p{M}/u;

function buildFoldedTextWithMap(rawText: string): {
  rawText: string;
  foldedText: string;
  foldedToRawStart: number[];
  foldedToRawEnd: number[];
} {
  let foldedText = '';
  const foldedToRawStart: number[] = [];
  const foldedToRawEnd: number[] = [];

  for (let i = 0; i < rawText.length; ) {
    const start = i;
    const cp = rawText.codePointAt(i) ?? 0;
    i += cp > 0xffff ? 2 : 1;
    while (i < rawText.length) {
      const nextCp = rawText.codePointAt(i) ?? 0;
      const nextStep = nextCp > 0xffff ? 2 : 1;
      const nextSlice = rawText.slice(i, i + nextStep);
      if (!COMBINING_MARK_RE.test(nextSlice)) break;
      i += nextStep;
    }
    const end = i;
    const foldedChunk = foldDiacritics(rawText.slice(start, end));
    for (let k = 0; k < foldedChunk.length; k += 1) {
      foldedToRawStart.push(start);
      foldedToRawEnd.push(end);
    }
    foldedText += foldedChunk;
  }

  return { rawText, foldedText, foldedToRawStart, foldedToRawEnd };
}

export interface SearchPdfPagesOptions {
  snippetRadius?: number;
  matchCase?: boolean;
  wholeWords?: boolean;
}

function isWordBoundaryChar(ch?: string): boolean {
  if (!ch) return false;
  return /[\p{L}\p{N}_]/u.test(ch);
}

export function searchPdfPages(
  pages: ReadonlyArray<{ pageNumber: number; text: string }>,
  query?: string | null,
  snippetRadiusOrOptions: number | SearchPdfPagesOptions = 35,
): PdfTextMatch[] {
  if (!query || typeof query !== 'string') return [];
  const cleanQuery = query.trim().normalize('NFC');
  if (!cleanQuery) return [];

  const opts: SearchPdfPagesOptions =
    typeof snippetRadiusOrOptions === 'number'
      ? { snippetRadius: snippetRadiusOrOptions }
      : snippetRadiusOrOptions;
  const snippetRadius = opts.snippetRadius ?? 35;
  const matchCase = Boolean(opts.matchCase);
  const wholeWords = Boolean(opts.wholeWords);

  const targetQuery = matchCase ? cleanQuery : foldDiacritics(cleanQuery);
  if (!targetQuery) return [];

  const matches: PdfTextMatch[] = [];
  let matchIndex = 0;

  for (const page of pages) {
    if (!page.text) continue;
    let cached = FOLDED_PAGE_TEXT_CACHE.get(page);
    if (!cached) {
      cached = buildFoldedTextWithMap(page.text.normalize('NFC'));
      FOLDED_PAGE_TEXT_CACHE.set(page, cached);
    }
    const { rawText, foldedText, foldedToRawStart, foldedToRawEnd } = cached;
    const targetHaystack = matchCase ? rawText : foldedText;

    let searchPos = 0;
    while (searchPos <= targetHaystack.length - targetQuery.length) {
      const idx = targetHaystack.indexOf(targetQuery, searchPos);
      if (idx === -1) break;

      const matchEnd = idx + targetQuery.length;
      const rawStart = matchCase ? idx : (foldedToRawStart[idx] ?? idx);
      const rawEnd = matchCase ? matchEnd : (foldedToRawEnd[matchEnd - 1] ?? rawStart);
      if (wholeWords) {
        const charBefore = rawStart > 0 ? rawText[rawStart - 1] : undefined;
        const charAfter = rawEnd < rawText.length ? rawText[rawEnd] : undefined;
        if (isWordBoundaryChar(charBefore) || isWordBoundaryChar(charAfter)) {
          searchPos = idx + 1;
          continue;
        }
      }

      const matchedText = rawText.slice(rawStart, rawEnd);
      const snippetStart = Math.max(0, rawStart - snippetRadius);
      const snippetEnd = Math.min(rawText.length, rawEnd + snippetRadius);
      const prefix = snippetStart > 0 ? '...' : '';
      const suffix = snippetEnd < rawText.length ? '...' : '';
      const snippet = `${prefix}${rawText.slice(snippetStart, snippetEnd).trim()}${suffix}`;

      matches.push({
        matchIndex: matchIndex++,
        pageNumber: page.pageNumber,
        matchedText,
        snippet,
        charOffset: rawStart,
      });

      searchPos = idx + Math.max(1, targetQuery.length);
    }
  }

  return matches;
}

export function cyclePdfSearchMatch(
  matches: ReadonlyArray<PdfTextMatch>,
  currentIndex: number,
  direction: 'next' | 'prev',
): PdfSearchCycleResult {
  const total = matches.length;
  if (total === 0) {
    return {
      activeMatchIndex: -1,
      displayPosition: '0 of 0',
      targetPageNumber: null,
      activeMatch: null,
    };
  }

  const normalizedCurrent = ((currentIndex % total) + total) % total;
  const nextIndex =
    direction === 'next'
      ? (normalizedCurrent + 1) % total
      : (normalizedCurrent - 1 + total) % total;

  const activeMatch = matches[nextIndex] ?? null;
  return {
    activeMatchIndex: nextIndex,
    displayPosition: `${nextIndex + 1} of ${total}`,
    targetPageNumber: activeMatch ? activeMatch.pageNumber : null,
    activeMatch,
  };
}

export function filterPdfOutlineTree(
  nodes: ReadonlyArray<PdfOutlineNode>,
  query?: string | null,
): PdfOutlineNode[] {
  if (!query || typeof query !== 'string' || !query.trim()) {
    return [...nodes];
  }
  const foldedQuery = foldDiacritics(query.trim());

  const filterRecursive = (list: ReadonlyArray<PdfOutlineNode>): PdfOutlineNode[] => {
    const out: PdfOutlineNode[] = [];
    for (const node of list) {
      const childList = node.items ?? node.children ?? [];
      const filteredChildren = childList.length > 0 ? filterRecursive(childList) : [];
      const selfMatches = foldDiacritics(node.title || '').includes(foldedQuery);

      if (selfMatches || filteredChildren.length > 0) {
        const cloned: PdfOutlineNode = {
          ...node,
          ...(node.items !== undefined
            ? { items: selfMatches && filteredChildren.length === 0 ? node.items : filteredChildren }
            : {}),
          ...(node.children !== undefined
            ? {
                children:
                  selfMatches && filteredChildren.length === 0 ? node.children : filteredChildren,
              }
            : {}),
        };
        out.push(cloned);
      }
    }
    return out;
  };

  return filterRecursive(nodes);
}

export interface ReaderPreferenceStoragePort {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function readReaderPreference(
  key: string,
  fallback: boolean,
  storage?: ReaderPreferenceStoragePort | null,
): boolean;
export function readReaderPreference(
  key: string,
  fallback: number,
  storage?: ReaderPreferenceStoragePort | null,
): number;
export function readReaderPreference(
  key: string,
  fallback: string,
  storage?: ReaderPreferenceStoragePort | null,
): string;
export function readReaderPreference(
  key: string,
  fallback: boolean | number | string,
  storage?: ReaderPreferenceStoragePort | null,
): boolean | number | string {
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(key);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (parsed === null || parsed === undefined) return fallback;
    if (typeof fallback === 'boolean') return typeof parsed === 'boolean' ? parsed : fallback;
    if (typeof fallback === 'number') {
      return typeof parsed === 'number' && Number.isFinite(parsed) ? parsed : fallback;
    }
    if (typeof fallback === 'string') return typeof parsed === 'string' ? parsed : fallback;
    return fallback;
  } catch {
    return fallback;
  }
}

export function writeReaderPreference(
  key: string,
  value: unknown,
  storage?: ReaderPreferenceStoragePort | null,
): void {
  if (!storage) return;
  const serialized = JSON.stringify(value);
  try {
    storage.setItem(key, serialized);
  } catch (_err) {
    // Ignore storage quota errors
  }
}

export async function resolvePdfOutlineFromDoc(
  outlineDoc: PdfOutlineProxyDoc,
): Promise<PdfOutlineItem[]> {
  if (!outlineDoc || typeof outlineDoc.getOutline !== 'function') return [];
  try {
    const rawOutline = await outlineDoc.getOutline();
    if (!Array.isArray(rawOutline) || rawOutline.length === 0) return [];

    const pageHeightCache = new Map<number, number>();
    const getPageHeight = async (pageNum: number): Promise<number> => {
      const cached = pageHeightCache.get(pageNum);
      if (cached !== undefined) return cached;
      let height = 792;
      if (typeof outlineDoc.getPage === 'function') {
        const page = await outlineDoc.getPage(pageNum).catch(() => null);
        const vp = page?.getViewport?.({ scale: 1 });
        if (vp && Number.isFinite(vp.height) && vp.height > 0) {
          height = vp.height;
        }
      }
      pageHeightCache.set(pageNum, height);
      return height;
    };

    const resolveDestination = async (
      dest: string | Array<unknown> | null | undefined,
    ): Promise<{ pageNumber: number; yRatio?: number }> => {
      if (!dest) return { pageNumber: 1 };
      const computeDestination = async (): Promise<{ pageNumber: number; yRatio?: number }> => {
        const destArray =
          typeof dest === 'string'
            ? typeof outlineDoc.getDestination === 'function'
              ? await outlineDoc.getDestination(dest)
              : null
            : Array.isArray(dest)
              ? dest
              : null;
        if (!destArray || destArray.length === 0) return { pageNumber: 1 };
        const pageRef = destArray[0];
        let pageNumber = 1;
        if (typeof pageRef === 'number') {
          pageNumber = Math.max(1, pageRef + 1);
        } else if (pageRef && typeof outlineDoc.getPageIndex === 'function') {
          const idx = await outlineDoc.getPageIndex(pageRef);
          pageNumber = Math.max(1, idx + 1);
        }

        const destType = destArray[1];
        const typeName =
          typeof destType === 'string'
            ? destType
            : isRecord(destType)
              ? toSafeString(destType.name)
              : '';

        let x = 0;
        let y: number | undefined;

        if (typeName === 'XYZ') {
          x = typeof destArray[2] === 'number' ? destArray[2] : 0;
          y =
            typeof destArray[3] === 'number' && Number.isFinite(destArray[3])
              ? destArray[3]
              : undefined;
        } else if (typeName === 'FitH' || typeName === 'FitBH') {
          y =
            typeof destArray[2] === 'number' && Number.isFinite(destArray[2])
              ? destArray[2]
              : undefined;
        } else if (typeName === 'FitR') {
          x = typeof destArray[2] === 'number' ? destArray[2] : 0;
          y =
            typeof destArray[5] === 'number' && Number.isFinite(destArray[5])
              ? destArray[5]
              : typeof destArray[3] === 'number' && Number.isFinite(destArray[3])
                ? destArray[3]
                : undefined;
        }

        if (typeof outlineDoc.getPage === 'function') {
          const page = await outlineDoc.getPage(pageNumber).catch(() => null);
          const vp = page?.getViewport?.({ scale: 1 });
          if (vp && Number.isFinite(vp.height) && vp.height > 0) {
            if (y === undefined) {
              return { pageNumber, yRatio: 0 };
            }
            if (typeof vp.convertToViewportPoint === 'function') {
              const [, vy] = vp.convertToViewportPoint(x, y);
              if (typeof vy === 'number' && Number.isFinite(vy)) {
                const yRatio = Math.max(0, Math.min(1, vy / vp.height));
                return { pageNumber, yRatio };
              }
            }
            const yRatio = Math.max(0, Math.min(1, (vp.height - y) / vp.height));
            return { pageNumber, yRatio };
          }
        }

        if (y !== undefined) {
          const pageHeight = await getPageHeight(pageNumber);
          const yRatio = Math.max(0, Math.min(1, 1 - y / pageHeight));
          return { pageNumber, yRatio };
        }
        return { pageNumber, yRatio: 0 };
      };
      try {
        return await computeDestination();
      } catch (_err) {
        // Ignore destination resolution error and default to page 1
        return { pageNumber: 1 };
      }
    };

    type RawOutlineNode = {
      title?: string;
      dest?: string | Array<unknown> | null;
      items?: Array<unknown>;
    };

    const toRawOutlineNode = (val: unknown): RawOutlineNode | null => {
      if (!isRecord(val)) return null;
      const rawDest = val.dest;
      const dest =
        typeof rawDest === 'string' || Array.isArray(rawDest) || rawDest === null
          ? rawDest
          : undefined;
      return {
        title: getStringField(val, 'title'),
        dest,
        items: Array.isArray(val.items) ? val.items : undefined,
      };
    };

    const mapNodes = async (nodes: RawOutlineNode[]): Promise<PdfOutlineItem[]> => {
      const results = await Promise.all(
        nodes.map(async (node): Promise<PdfOutlineItem | null> => {
          const title = (node.title || '').trim();
          if (!title) return null;
          const childRawNodes = Array.isArray(node.items)
            ? node.items
                .map(toRawOutlineNode)
                .filter((item): item is RawOutlineNode => item !== null)
            : [];
          const [resolved, children] = await Promise.all([
            resolveDestination(node.dest),
            childRawNodes.length > 0 ? mapNodes(childRawNodes) : Promise.resolve(undefined),
          ]);
          return {
            title,
            pageNumber: resolved.pageNumber,
            ...(resolved.yRatio !== undefined ? { yRatio: resolved.yRatio } : {}),
            dest: node.dest,
            items: children,
          };
        }),
      );
      return results.filter((item): item is PdfOutlineItem => item !== null);
    };

    return await mapNodes(rawOutline);
  } catch {
    return [];
  }
}
