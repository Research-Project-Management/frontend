import type { QueryClient } from '@tanstack/react-query';
import { getQueryClient } from '@/shared/lib/get-query-client';
import { readerQueryKeys } from '@/features/library/sdk/query-keys';
import { useReaderStore, type ReaderTab } from '@/features/library/subsystems/reader/core/reader.store';
import { PdfAnnotationEngine } from '@/features/library/subsystems/reader/domain/reader';
import type {
  DocumentFulltext,
  ReaderAnnotation,
} from '@/features/library/subsystems/reader/types/reader.types';
import type {
  ReaderHighlightSnippet,
  ReaderTabTurnContext,
  ReaderTurnContext,
  ReaderViewportPageSnippet,
} from '../types/context';
import type { SourceEntry } from './source.port';
import { aiOfflineDocCache, type OfflineCachedPage } from './offline-cache';

const MAX_READER_TABS_CTX = 8;
const MAX_HIGHLIGHTS_PER_TAB = 10;
const MAX_PAGE_TEXT_CHARS = 3500;
const MAX_PREEXTRACTED_PAGES_PER_TAB = 64;
const MAX_TOTAL_READER_WIRE_CHARS = 20000;

export function extractPagesFromFulltext(
  fulltext?: DocumentFulltext | null,
): OfflineCachedPage[] {
  if (!fulltext) return [];
  const sectionByPage = new Map<number, string>();
  for (const sec of fulltext.sections ?? []) {
    if (typeof sec.page === 'number' && sec.page >= 1 && !sectionByPage.has(sec.page)) {
      const heading = `${sec.num ? `${sec.num} ` : ''}${sec.title}`.trim();
      if (heading) sectionByPage.set(sec.page, heading);
    }
  }

  if (Array.isArray(fulltext.pages) && fulltext.pages.length > 0) {
    const sorted = [...fulltext.pages].sort((a, b) => a.pageNumber - b.pageNumber);
    const out: OfflineCachedPage[] = [];
    for (const pg of sorted) {
      const text = pg.text.trim();
      if (!text || pg.pageNumber < 1) continue;
      const section = sectionByPage.get(pg.pageNumber);
      out.push({
        page: pg.pageNumber,
        ...(section ? { section } : {}),
        text: text.slice(0, MAX_PAGE_TEXT_CHARS),
      });
    }
    if (out.length > 0) return out;
  }

  const byPage = new Map<number, { section?: string; chunks: string[] }>();
  for (const sec of fulltext.sections ?? []) {
    const page = sec.page >= 1 ? sec.page : 1;
    const text = sec.paragraphs.join('\n').trim();
    if (!text) continue;
    const entry = byPage.get(page) ?? {
      section: `${sec.num ? `${sec.num} ` : ''}${sec.title}`.trim() || undefined,
      chunks: [],
    };
    entry.chunks.push(text);
    byPage.set(page, entry);
  }
  return [...byPage.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([page, val]) => ({
      page,
      ...(val.section ? { section: val.section } : {}),
      text: val.chunks.join('\n\n').slice(0, MAX_PAGE_TEXT_CHARS),
    }));
}

export async function hydrateAiOfflineDocFromFulltext(params: {
  spaceId?: string | null;
  sourceId: string;
  itemId?: string;
  fileId?: string;
  title: string;
  fulltext?: DocumentFulltext | null;
}): Promise<number> {
  const spaceId = (params.spaceId ?? '').trim();
  const sourceId = params.sourceId.trim();
  if (!spaceId || !sourceId) return 0;
  const pages = extractPagesFromFulltext(params.fulltext);
  if (pages.length === 0) return 0;
  await aiOfflineDocCache.put({
    spaceId,
    sourceId,
    itemId: params.itemId,
    fileId: params.fileId,
    title: params.title,
    pages,
  });
  return pages.length;
}

function buildHighlightsForTab(
  annotations: readonly ReaderAnnotation[] | undefined,
  currentPage: number,
): ReaderHighlightSnippet[] {
  if (!annotations || annotations.length === 0) return [];
  const scored = [...annotations]
    .map((ann) => {
      const page =
        typeof ann.pageNumber === 'number'
          ? ann.pageNumber
          : typeof ann.pageIndex === 'number'
            ? ann.pageIndex + 1
            : undefined;
      const dist = page !== undefined ? Math.abs(page - currentPage) : 999;
      const hasNote = Boolean(ann.comment?.trim());
      return { ann, page, rank: (dist <= 1 ? 0 : 100) + (hasNote ? 0 : 20) + dist };
    })
    .sort((a, b) => a.rank - b.rank);

  const out: ReaderHighlightSnippet[] = [];
  for (const item of scored) {
    if (out.length >= MAX_HIGHLIGHTS_PER_TAB) break;
    const text = (
      item.ann.quoteText ||
      item.ann.selectedText ||
      item.ann.text ||
      ''
    )
      .trim()
      .slice(0, 600);
    const note = (item.ann.comment || '').trim().slice(0, 600);
    if (!text && !note) continue;
    const label = PdfAnnotationEngine.getColorSemanticLabel(item.ann.color);
    out.push({
      ...(item.page !== undefined ? { page: item.page } : {}),
      text,
      ...(note ? { note } : {}),
      ...(label ? { color_label: label } : {}),
    });
  }
  return out;
}

function selectVisibleWindow(
  pages: readonly OfflineCachedPage[],
  currentPage: number,
): ReaderViewportPageSnippet[] {
  if (pages.length === 0) return [];
  const minPage = Math.max(1, currentPage - 1);
  const maxPage = currentPage + 1;
  const windowPages = pages
    .filter((p) => p.page >= minPage && p.page <= maxPage)
    .slice(0, 4);
  if (windowPages.length > 0) {
    return windowPages.map((p) => ({
      page: p.page,
      ...(p.section ? { section: p.section } : {}),
      text: p.text.slice(0, MAX_PAGE_TEXT_CHARS),
    }));
  }
  const nearest = pages[0];
  return nearest
    ? [
        {
          page: nearest.page,
          ...(nearest.section ? { section: nearest.section } : {}),
          text: nearest.text.slice(0, MAX_PAGE_TEXT_CHARS),
        },
      ]
    : [];
}

function resolveTabSourceMatch(
  tab: ReaderTab,
  sources: readonly SourceEntry[],
): SourceEntry | undefined {
  return sources.find(
    (s) =>
      s.id === tab.id ||
      s.itemId === tab.id ||
      (tab.attachmentId && (s.fileId === tab.attachmentId || s.ragDocId === tab.attachmentId)),
  );
}

function estimateTabChars(tab: ReaderTabTurnContext): number {
  let total = (tab.title?.length ?? 0) + 32;
  for (const vp of tab.visible_pages ?? []) total += vp.text.length + 24;
  for (const p of tab.pages ?? []) total += p.text.length + 24;
  for (const h of tab.highlights ?? []) {
    total += h.text.length + (h.note?.length ?? 0) + 24;
  }
  return total;
}

export async function buildActiveReaderTurnContext(params: {
  spaceId?: string | null;
  sources?: readonly SourceEntry[];
  readerState?: {
    tabs: readonly ReaderTab[];
    activeTabId: string;
    readingPaperId: string | null;
  };
  queryClient?: QueryClient;
}): Promise<ReaderTurnContext | undefined> {
  const spaceId = (params.spaceId ?? '').trim();
  const state = params.readerState ?? useReaderStore.getState();
  const tabs = state.tabs;
  if (!tabs || tabs.length === 0) return undefined;

  const activeId = (state.readingPaperId || state.activeTabId || '').trim();
  const orderedTabs = [...tabs].sort((a, b) => {
    if (a.id === activeId && b.id !== activeId) return -1;
    if (b.id === activeId && a.id !== activeId) return 1;
    return 0;
  });

  const qc =
    params.queryClient ?? (typeof window !== 'undefined' ? getQueryClient() : undefined);
  const sources = params.sources ?? [];

  const resultTabs: ReaderTabTurnContext[] = [];
  let remainingChars = MAX_TOTAL_READER_WIRE_CHARS;

  for (const tab of orderedTabs.slice(0, MAX_READER_TABS_CTX)) {
    if (remainingChars <= 200) break;
    const matched = resolveTabSourceMatch(tab, sources);
    const sourceId = (
      matched?.ragDocId ||
      matched?.fileId ||
      tab.attachmentId ||
      matched?.id ||
      tab.id
    ).trim();
    const currentPage = Math.max(1, tab.currentPage ?? 1);
    const isEphemeralOrUnindexed = Boolean(matched?.ephemeral) || matched?.indexed === false;

    let pages: OfflineCachedPage[] = [];
    if (spaceId && qc) {
      const fulltext = qc.getQueryData<DocumentFulltext>(
        readerQueryKeys.fulltext(spaceId, tab.id),
      );
      pages = extractPagesFromFulltext(fulltext);
      if (pages.length > 0 && !aiOfflineDocCache.getSynchronouslyFromL1(spaceId, sourceId)) {
        void aiOfflineDocCache.put({
          spaceId,
          sourceId,
          itemId: tab.id,
          fileId: tab.attachmentId ?? matched?.fileId,
          title: tab.title,
          pages,
        });
      }
    }
    if (pages.length === 0 && spaceId) {
      const cached =
        (await aiOfflineDocCache.get(spaceId, sourceId)) ??
        (tab.id !== sourceId ? await aiOfflineDocCache.get(spaceId, tab.id) : undefined);
      if (cached) pages = cached.pages;
    }

    const annotations =
      spaceId && qc && tab.attachmentId
        ? qc.getQueryData<ReaderAnnotation[]>(
            readerQueryKeys.annotations(spaceId, tab.attachmentId),
          )
        : undefined;

    const visiblePages = selectVisibleWindow(pages, currentPage);
    const highlights = buildHighlightsForTab(annotations, currentPage);

    const entry: ReaderTabTurnContext = {
      item_id: tab.id,
      ...(sourceId ? { source_id: sourceId } : {}),
      ...(tab.attachmentId || matched?.fileId
        ? { file_id: tab.attachmentId || matched?.fileId }
        : {}),
      title: tab.title,
      current_page: currentPage,
      ...(matched?.ephemeral ? { ephemeral: true } : {}),
      ...(visiblePages.length > 0 ? { visible_pages: visiblePages } : {}),
      ...(highlights.length > 0 ? { highlights } : {}),
    };

    if (isEphemeralOrUnindexed && pages.length > 0) {
      const visibleCost = estimateTabChars(entry);
      const budgetForPages = remainingChars - visibleCost;
      if (budgetForPages > 300) {
        const boundedPages: ReaderViewportPageSnippet[] = [];
        let acc = 0;
        for (const p of pages.slice(0, MAX_PREEXTRACTED_PAGES_PER_TAB)) {
          if (acc + p.text.length + 24 > budgetForPages) break;
          boundedPages.push({
            page: p.page,
            ...(p.section ? { section: p.section } : {}),
            text: p.text.slice(0, MAX_PAGE_TEXT_CHARS),
          });
          acc += p.text.length + 24;
        }
        if (boundedPages.length > 0) entry.pages = boundedPages;
      }
    }

    const cost = estimateTabChars(entry);
    if (cost <= remainingChars || resultTabs.length === 0) {
      resultTabs.push(entry);
      remainingChars = Math.max(0, remainingChars - cost);
    }
  }

  if (resultTabs.length === 0) return undefined;
  const activeTab = orderedTabs.find((t) => t.id === activeId) ?? orderedTabs[0];
  return {
    ...(activeTab ? { active_paper_id: activeTab.id } : {}),
    ...(activeTab?.currentPage ? { active_page: activeTab.currentPage } : {}),
    tabs: resultTabs,
  };
}
