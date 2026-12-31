'use client';

import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { ItemsService } from '@/features/library/sdk/clients/items.client';
import { normalizeAnnotationEntity } from '@/features/library/subsystems/reader/sdk/annotations.client';
import {
  itemKeys,
  readerQueryKeys,
  annotationKeys,
  noteKeys,
  relationKeys,
  normalizeSpaceId,
  prepareBootstrapScope,
  registerBootstrapPromise,
  waitForBootstrapCache,
  getReaderBootstrapScope,
} from '@/features/library/sdk/query-keys';
import {
  readerDocumentSchema,
  readerAnnotationSchema,
  type ReaderAnnotation,
  type ReaderDocument,
} from '@/features/library/subsystems/reader/types/reader.types';
import { getArrayField, getStringField, isRecord } from '@/features/library/domain/type-guards';

function toReaderDocument(raw: unknown): ReaderDocument {
  const parsed = readerDocumentSchema.safeParse(raw);
  if (parsed.success) return parsed.data;
  const rec = isRecord(raw) ? raw : {};
  return {
    ...rec,
    id: getStringField(rec, 'id') ?? '',
    title: getStringField(rec, 'title') ?? 'Untitled Item',
  };
}

function toReaderAnnotationList(raw: unknown[]): ReaderAnnotation[] {
  const result: ReaderAnnotation[] = [];
  for (const entry of raw) {
    const parsed = readerAnnotationSchema.safeParse(entry);
    if (parsed.success) {
      const rectCoords = isRecord(entry) ? entry.rectCoords : undefined;
      result.push(
        normalizeAnnotationEntity({
          ...parsed.data,
          ...(rectCoords !== undefined ? { rectCoords } : {}),
        }),
      );
    } else if (isRecord(entry)) {
      const id = getStringField(entry, 'id');
      if (id) {
        result.push(
          normalizeAnnotationEntity({
            id,
            color: getStringField(entry, 'color') ?? '#ffd400',
            type: 'highlight',
            quoteText: getStringField(entry, 'quoteText'),
            text: getStringField(entry, 'text'),
            comment: getStringField(entry, 'comment'),
            pageIndex: typeof entry.pageIndex === 'number' ? entry.pageIndex : undefined,
            pageNumber: typeof entry.pageNumber === 'number' ? entry.pageNumber : undefined,
            rectCoords: entry.rectCoords,
          }),
        );
      }
    }
  }
  return result;
}

function hydrateReaderBootstrapPayload(
  queryClient: QueryClient,
  targetScope: string,
  itemId: string,
  attachmentId: string | undefined,
  res: Awaited<ReturnType<typeof ItemsService.getReaderBootstrap>>,
) {
  if (!res || typeof res !== 'object') return null;

  const degradedBranches = Array.isArray(res.degradedBranches) ? res.degradedBranches : [];

  if (res.item) {
    queryClient.setQueryData<ReaderDocument>(
      readerQueryKeys.item(targetScope, itemId),
      toReaderDocument(res.item),
    );
    const rawAttachments = Array.isArray(res.item.attachments) ? res.item.attachments : [];
    for (const attachment of rawAttachments) {
      const attachmentRecord: Record<string, unknown> = { ...attachment };
      const hydratedAttachmentId =
        typeof attachment.id === 'string'
          ? attachment.id
          : typeof attachmentRecord.attachmentId === 'string'
            ? attachmentRecord.attachmentId
            : undefined;
      const rawAnns = getArrayField(attachmentRecord, 'annotations');
      if (hydratedAttachmentId && rawAnns) {
        const normalizedAttachmentAnns = toReaderAnnotationList(rawAnns);
        queryClient.setQueryData<ReaderAnnotation[]>(
          annotationKeys.byAttachment(targetScope, hydratedAttachmentId),
          normalizedAttachmentAnns,
        );
      }
    }
  }

  if (res.activeAttachmentId && Array.isArray(res.annotations)) {
    const normalizedActiveAnns = res.annotations.map(normalizeAnnotationEntity);
    queryClient.setQueryData<ReaderAnnotation[]>(
      annotationKeys.byAttachment(targetScope, res.activeAttachmentId),
      normalizedActiveAnns,
    );
  }

  if (res.fulltext !== undefined && !degradedBranches.includes('fulltext')) {
    queryClient.setQueryData(
      readerQueryKeys.fulltext(targetScope, itemId, attachmentId),
      res.fulltext,
    );
  }

  if (res.readingState) {
    queryClient.setQueryData(itemKeys.state(targetScope, itemId), res.readingState);
  }

  if (Array.isArray(res.notes)) {
    queryClient.setQueryData(noteKeys.list(targetScope, itemId), res.notes);
  }

  if (Array.isArray(res.relations)) {
    queryClient.setQueryData(relationKeys.all(targetScope, itemId), {
      relatedItems: res.relations,
      total: res.relations.length,
    });
  }

  if (res.permissions && !degradedBranches.includes('permissions')) {
    const existingCounts = queryClient.getQueryData<Record<string, unknown>>(
      itemKeys.counts(targetScope),
    );
    if (existingCounts) {
      queryClient.setQueryData(itemKeys.counts(targetScope), {
        ...existingCounts,
        role: res.role ?? existingCounts.role,
        permissions: res.permissions,
      });
    }
  }

  return res;
}

export async function prefetchReaderBootstrap(
  queryClient: QueryClient,
  spaceId: string | undefined,
  itemId: string,
  attachmentId?: string,
): Promise<void> {
  if (!itemId || itemId === 'library') return;
  const targetScope = normalizeSpaceId(spaceId);
  const bootstrapKey = readerQueryKeys.bootstrap(targetScope, itemId, attachmentId);
  if (queryClient.getQueryData(bootstrapKey) !== undefined) return;

  await queryClient.prefetchQuery({
    queryKey: bootstrapKey,
    staleTime: 1000 * 60 * 5,
    queryFn: async ({ client, signal }) => {
      if (typeof ItemsService.getReaderBootstrap !== 'function') return null;
      try {
        const res = await ItemsService.getReaderBootstrap(targetScope, itemId, attachmentId, {
          signal,
        });
        return hydrateReaderBootstrapPayload(client, targetScope, itemId, attachmentId, res);
      } catch {
        return null;
      }
    },
  });
}

export function useReaderBootstrap(
  spaceId?: string,
  itemId?: string,
  attachmentId?: string,
  options?: { enabled?: boolean },
) {
  const queryClient = useQueryClient();
  const targetScope = normalizeSpaceId(spaceId);
  const bootstrapKey = readerQueryKeys.bootstrap(targetScope, itemId, attachmentId);
  const isEnabled = Boolean(itemId) && (options?.enabled ?? true);

  if (isEnabled && queryClient.getQueryData(bootstrapKey) === undefined) {
    prepareBootstrapScope(queryClient, getReaderBootstrapScope(targetScope));
  }

  return useQuery({
    queryKey: bootstrapKey,
    enabled: isEnabled,
    refetchOnWindowFocus: false,
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 10,
    queryFn: ({ client, signal }) =>
      registerBootstrapPromise(
        client,
        getReaderBootstrapScope(targetScope),
        (async () => {
          if (!itemId || typeof ItemsService.getReaderBootstrap !== 'function') {
            return null;
          }
          try {
            const res = await ItemsService.getReaderBootstrap(targetScope, itemId, attachmentId, {
              signal,
            });
             return hydrateReaderBootstrapPayload(client, targetScope, itemId, attachmentId, res);
          } catch {
            return null;
          }
        })(),
      ),
  });
}

export function useReaderItem(spaceId?: string, itemId?: string) {
  const targetScope = normalizeSpaceId(spaceId);
  return useQuery({
    queryKey: readerQueryKeys.item(targetScope, itemId),
    queryFn: async ({ client, queryKey }) => {
      if (!itemId) return null;
      const seeded = await waitForBootstrapCache<ReaderDocument | null>(
        client,
        getReaderBootstrapScope(targetScope),
        queryKey,
      );
      if (seeded !== undefined) return seeded;
      const fetched = await ItemsService.getById(targetScope, itemId);
      return fetched ? toReaderDocument(fetched) : null;
    },
    enabled: Boolean(itemId),
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 10,
  });
}

export function useReaderFulltext(
  spaceId?: string,
  itemId?: string,
  attachmentId?: string,
) {
  const targetScope = normalizeSpaceId(spaceId);
  return useQuery({
    queryKey: readerQueryKeys.fulltext(targetScope, itemId, attachmentId),
    queryFn: async ({ client, queryKey }) => {
      if (!itemId) return null;
      const seeded = await waitForBootstrapCache<
        Awaited<ReturnType<typeof ItemsService.getFulltext>>
      >(client, getReaderBootstrapScope(targetScope), queryKey);
      if (seeded !== undefined) return seeded;
      return ItemsService.getFulltext(targetScope, itemId, attachmentId);
    },
    enabled: Boolean(itemId),
    staleTime: 1000 * 60 * 10,
    gcTime: 1000 * 60 * 20,
  });
}
