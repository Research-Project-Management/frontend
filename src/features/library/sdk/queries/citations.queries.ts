"use client";

import { useQuery } from "@tanstack/react-query";
import { CitationService, ExportsService } from "../clients/citations.client";
import { citationKeys, exportKeys, normalizeSpaceId } from "../query-keys";
import type { CslStyle } from "@/features/library/types/core.types";

export const formatCitationItem = CitationService.formatCitation;
export const batchFormatCitations = CitationService.batchFormat;
export const exportLibraryBibliography = ExportsService.exportLibrary;

interface CitationStyleSummary {
  id: string;
  name: string;
  shortTitle?: string;
  category?: string;
}

const EMPTY_CITATION_STYLES: CitationStyleSummary[] = [];

export function useCitationStyles(spaceId?: string, options?: { enabled?: boolean }) {
  const query = useQuery({
    queryKey: citationKeys.styles(spaceId),
    queryFn: () => CitationService.getStyles(spaceId),
    enabled: options?.enabled ?? true,
    staleTime: 1000 * 60 * 60 * 24,
    select: (rawData): CitationStyleSummary[] =>
      Array.isArray(rawData)
        ? rawData
            .map((s: unknown): CitationStyleSummary | null => {
              if (typeof s === 'string') return { id: s, name: s };
              if (s && typeof s === 'object' && 'id' in s) {
                const obj = s as Record<string, unknown>;
                const id = String(obj.id);
                return {
                  id,
                  name: typeof obj.name === 'string' ? obj.name : id,
                  shortTitle: typeof obj.shortTitle === 'string' ? obj.shortTitle : undefined,
                  category: typeof obj.category === 'string' ? obj.category : undefined,
                };
              }
              return null;
            })
            .filter((s): s is CitationStyleSummary => s !== null && Boolean(s.id))
        : EMPTY_CITATION_STYLES,
  });

  return Object.assign(query, { styles: query.data ?? EMPTY_CITATION_STYLES });
}

export function useCslCitation(
  spaceId?: string,
  itemId?: string,
  style: CslStyle = 'apa',
  index: number = 1,
  revision?: string | number,
) {
  return useQuery({
    queryKey: citationKeys.item(spaceId, itemId, style, index, revision),
    queryFn: () => CitationService.formatCitation(spaceId, itemId || '', style, index),
    enabled: Boolean(itemId),
    // Citation output is a projection of mutable item metadata. The revision
    // in the key gives every edit a fresh projection without serving a stale
    // citation from a long-lived cache.
    staleTime: 0,
  });
}

export function useSearchCslStyles(
  query: string = '',
  limit: number = 30,
  options?: { enabled?: boolean; spaceId?: string },
) {
  const effectiveSpaceId = normalizeSpaceId(options?.spaceId);
  return useQuery({
    queryKey: [...citationKeys.all, 'styles-search', effectiveSpaceId, query, limit] as const,
    queryFn: () => CitationService.searchStyles(query, limit, effectiveSpaceId),
    enabled: options?.enabled ?? true,
    staleTime: 1000 * 60 * 60,
  });
}

export function useExportItemCitationQuery(
  spaceId: string | undefined,
  itemId: string | undefined,
  format: 'bibtex' | 'ris',
  options?: { enabled?: boolean },
) {
  const effectiveSpaceId = normalizeSpaceId(spaceId);
  return useQuery({
    queryKey: [...exportKeys.all, 'item-citation', effectiveSpaceId, itemId || '', format] as const,
    queryFn: () =>
      ExportsService.exportLibrary(effectiveSpaceId, {
        format,
        itemIds: itemId ? [itemId] : [],
      }),
    enabled: (options?.enabled ?? true) && Boolean(itemId),
    staleTime: 1000 * 60 * 5,
  });
}

// ── Attachments & Extraction Queries ──────────────────────────────────────────

