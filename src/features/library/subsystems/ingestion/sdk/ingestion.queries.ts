'use client';

import { useCallback } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { asRecord, getStringField } from '@/features/library/domain/type-guards';
import { getExternalIntegrationPort } from '@/features/library/sdk/ports';
import { IngestionService } from '@/features/library/subsystems/ingestion/sdk/ingestion.client';
import type { UnifiedIngestionPayload } from '@/features/library/types/core.types';
import {
  itemKeys,
  ingestKeys,
  invalidateCollections,
  normalizeSpaceId,
} from '@/features/library/sdk/query-keys';
import {
  type PollRunOutcome,
  type PollIngestionRunOptions,
  type TrackedIdentifierIngestionOptions,
  pollIngestionRunCompletion,
  buildIdentifierIngestionPayload,
  ingestByIdentifier,
  lookupAcademicIdentifierDirect,
} from '@/features/library/subsystems/ingestion/sdk/ingestion-polling.queries';

export {
  ingestKeys,
  type PollRunOutcome,
  type PollIngestionRunOptions,
  type TrackedIdentifierIngestionOptions,
  pollIngestionRunCompletion,
  buildIdentifierIngestionPayload,
  ingestByIdentifier,
  lookupAcademicIdentifierDirect,
};

export function executeLibraryIngestion(
  spaceId: string | undefined,
  payload: UnifiedIngestionPayload,
  options?: Parameters<typeof IngestionService.ingest>[2],
) {
  return IngestionService.ingest(spaceId, payload, options);
}

export function fetchIngestionRunStatus(spaceId: string | undefined, runId: string) {
  return IngestionService.getRunStatus(spaceId, runId);
}

export function fetchIngestionRunProgress(spaceId: string | undefined, runId: string) {
  return IngestionService.getRunProgress(spaceId, runId);
}

export function useTrackedIdentifierIngestion(spaceId: string) {
  const queryClient = useQueryClient();
  return useCallback(
    (
      options: Omit<TrackedIdentifierIngestionOptions, 'queryClient' | 'spaceId'> & {
        spaceId?: string;
      },
    ) =>
      ingestByIdentifier({
        spaceId: options.spaceId || spaceId,
        queryClient,
        ...options,
      }),
    [spaceId, queryClient],
  );
}

// ── Curation & Duplicates Queries ─────────────────────────────────────────────


export function useIngestMutation(spaceId?: string) {
  const queryClient = useQueryClient();
  const effectiveSpaceId = normalizeSpaceId(spaceId);

  return useMutation({
    mutationFn: async (payload: UnifiedIngestionPayload) => {
      const res = await IngestionService.ingest(effectiveSpaceId, payload);
      const dataRec = asRecord(asRecord(res)?.data);
      const runId = getStringField(dataRec, 'runId') || getStringField(res, 'runId');
      const initialStatus = (
        getStringField(dataRec, 'status') ||
        getStringField(res, 'status') ||
        ''
      ).toUpperCase();
      const isAlreadyDone =
        initialStatus === 'COMPLETED' ||
        initialStatus === 'SUCCEEDED' ||
        initialStatus === 'READY' ||
        initialStatus === 'PARTIAL' ||
        initialStatus === 'DUPLICATE' ||
        Boolean(dataRec?.deduplicated);
      if (runId && !isAlreadyDone) {
        const outcome = await pollIngestionRunCompletion(effectiveSpaceId, runId);
        if (!outcome.ok) {
          throw new Error(outcome.error || 'Ingestion run failed to complete');
        }
        if (res && typeof res === 'object') {
          Reflect.set(res, '_polled', true);
        }
      }
      return res;
    },
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: itemKeys.all(effectiveSpaceId) });
      const colId = getStringField(variables, 'collectionId');
      if (colId) {
        void queryClient.invalidateQueries({
          queryKey: itemKeys.byCollection(effectiveSpaceId, colId),
        });
      }
      void invalidateCollections(queryClient, effectiveSpaceId);
    },
  });
}


export function useSyncExternalBibtexMutation(spaceId?: string) {
  const queryClient = useQueryClient();
  const effectiveSpaceId = normalizeSpaceId(spaceId);
  return useMutation({
    mutationFn: async ({
      bibtex: providedBibtex,
      provider = 'zotero',
      remoteCollectionId,
      collectionId,
      remoteCollectionName,
    }: {
      bibtex?: string;
      provider?: 'zotero' | 'mendeley';
      remoteCollectionId?: string;
      collectionId?: string;
      remoteCollectionName: string;
    }) => {
      let bibtex = providedBibtex;
      if (!bibtex && remoteCollectionId) {
        const fetched = await getExternalIntegrationPort().getCollectionBibtex(
          provider,
          remoteCollectionId,
        );
        bibtex = fetched.bibtex;
      }
      if (!bibtex || !bibtex.trim()) {
        return { empty: true };
      }
      const res = await IngestionService.ingest(effectiveSpaceId, { source: 'bibtex', content: bibtex, collectionId });
      const runId = getStringField(asRecord(res)?.data, 'runId') || getStringField(res, 'runId');
      if (runId) {
        const pollOutcome = await pollIngestionRunCompletion(effectiveSpaceId, runId, { fallbackTitle: remoteCollectionName, maxWaitMs: 90000 });
        if (!pollOutcome.ok) throw new Error(pollOutcome.error || 'Ingestion run failed to complete');
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: itemKeys.all(effectiveSpaceId) }),
        invalidateCollections(queryClient, effectiveSpaceId),
      ]);
      return res;
    },
  });
}

