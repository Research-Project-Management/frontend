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
import type {
  ReaderAnnotation,
  ReaderDocument,
} from '@/features/library/subsystems/reader/types/reader.types';

function hydrateReaderBootstrapPayload(
  queryClient: QueryClient,
  targetScope: string,
  itemId: string,
  res: Awaited<ReturnType<typeof ItemsService.getReaderBootstrap>>,
) {
  if (!res || typeof res !== 'object') return null;

  const degradedBranches = Array.isArray(res.degradedBranches) ? res.degradedBranches : [];

  if (res.item) {
    queryClient.setQueryData(
      readerQueryKeys.item(targetScope, itemId),
      res.item as ReaderDocument,
    );
    const rawAttachments = Array.isArray(res.item.attachments) ? res.item.attachments : [];
    for (const attachment of rawAttachments) {
      const attachmentRecord: Record<string, unknown> = { ...attachment };
      const attachmentId =
        typeof attachment.id === 'string'
          ? attachment.id
          : typeof attachmentRecord.attachmentId === 'string'
            ? attachmentRecord.attachmentId
            : undefined;
      if (attachmentId && Array.isArray(attachmentRecord.annotations)) {
        const normalizedAttachmentAnns = (
          attachmentRecord.annotations as Array<
            ReaderAnnotation & { rectCoords?: unknown; quoteText?: string }
          >
        ).map(normalizeAnnotationEntity);
        queryClient.setQueryData<ReaderAnnotation[]>(
          annotationKeys.byAttachment(targetScope, attachmentId),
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
    queryClient.setQueryData(readerQueryKeys.fulltext(targetScope, itemId), res.fulltext);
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
        return hydrateReaderBootstrapPayload(client, targetScope, itemId, res);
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
            return hydrateReaderBootstrapPayload(client, targetScope, itemId, res);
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
      return (await ItemsService.getById(targetScope, itemId)) as ReaderDocument;
    },
    enabled: Boolean(itemId),
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 10,
  });
}

export function useReaderFulltext(spaceId?: string, itemId?: string) {
  const targetScope = normalizeSpaceId(spaceId);
  return useQuery({
    queryKey: readerQueryKeys.fulltext(targetScope, itemId),
    queryFn: async ({ client, queryKey }) => {
      if (!itemId) return null;
      const seeded = await waitForBootstrapCache<
        Awaited<ReturnType<typeof ItemsService.getFulltext>>
      >(client, getReaderBootstrapScope(targetScope), queryKey);
      if (seeded !== undefined) return seeded;
      return ItemsService.getFulltext(targetScope, itemId);
    },
    enabled: Boolean(itemId),
    staleTime: 1000 * 60 * 10,
    gcTime: 1000 * 60 * 20,
  });
}
