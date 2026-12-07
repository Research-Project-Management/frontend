'use client';

import type { QueryClient } from '@tanstack/react-query';
import { getIngestionProgressPort } from '@/features/library/sdk/ports';
import { IngestionService } from '@/features/library/subsystems/ingestion/sdk/ingestion.client';
import { lookupAcademicIdentifierDirect } from '@/features/library/subsystems/ingestion/sdk/external-lookup.client';
import type { UnifiedIngestionPayload } from '@/features/library/types/core.types';
import { itemKeys, invalidateCollections } from '@/features/library/sdk/query-keys';
import {
  cleanDoi,
  extractArxivId,
  extractPmid,
  extractPmcId,
  cleanIsbn,
} from '@/features/library/domain/identifiers';
export { lookupAcademicIdentifierDirect };

export type PollRunOutcome =
  | {
      kind: 'completed';
      ok: true;
      status: string;
      timedOut?: false;
      title?: string;
      itemId?: string;
    }
  | {
      kind: 'timed_out';
      ok: false;
      status: 'PENDING';
      timedOut: true;
      title?: string;
      itemId?: string;
      error: string;
    }
  | {
      kind: 'failed';
      ok: false;
      status: 'FAILED' | 'BLOCKED' | 'STALLED';
      timedOut?: false;
      title?: string;
      itemId?: string;
      error: string;
    };

export interface PollIngestionRunOptions {
  fallbackTitle?: string;
  initialItemId?: string;
  pollIntervalMs?: number;
  maxWaitMs?: number;
  slowPollThresholdMs?: number;
  onSlowPollThreshold?: () => void;
  signal?: AbortSignal;
  adaptiveBackoff?: boolean;
}

function computeNextPollDelayMs(
  baseIntervalMs: number,
  attempt: number,
  adaptiveBackoff: boolean,
): number {
  if (!adaptiveBackoff || attempt < 3) {
    return baseIntervalMs;
  }
  const maxIntervalMs = Math.max(baseIntervalMs, 4000);
  const multiplier = Math.min(3.5, Math.pow(1.35, attempt - 2));
  const rawDelay = Math.min(maxIntervalMs, Math.round(baseIntervalMs * multiplier));
  const jitterFactor = 0.9 + Math.random() * 0.2;
  return Math.max(baseIntervalMs, Math.round(rawDelay * jitterFactor));
}

function abortableSleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (!signal) {
    return new Promise((r) => setTimeout(r, ms));
  }
  if (signal.aborted) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

export async function pollIngestionRunCompletion(
  spaceId: string,
  runId: string,
  opts: PollIngestionRunOptions = {},
): Promise<PollRunOutcome> {
  const startTime = Date.now();
  const maxWaitMs = opts.maxWaitMs ?? 120000;
  const pollIntervalMs = opts.pollIntervalMs ?? 1200;
  const useAdaptiveBackoff =
    opts.adaptiveBackoff ?? opts.pollIntervalMs === undefined;
  let finalTitle = opts.fallbackTitle || 'Document';
  let finalItemId = opts.initialItemId;
  let slowThresholdTriggered = false;
  let attempt = 0;
  let consecutiveErrors = 0;

  while (Date.now() - startTime < maxWaitMs) {
    if (opts.signal?.aborted) {
      return { kind: 'failed', ok: false, status: 'FAILED', error: 'Polling aborted' };
    }
    const nextDelayMs = computeNextPollDelayMs(
      pollIntervalMs,
      attempt,
      useAdaptiveBackoff,
    );
    attempt++;
    await abortableSleep(nextDelayMs, opts.signal);
    if (opts.signal?.aborted) {
      return { kind: 'failed', ok: false, status: 'FAILED', error: 'Polling aborted' };
    }

    if (
      !slowThresholdTriggered &&
      opts.slowPollThresholdMs !== undefined &&
      opts.onSlowPollThreshold &&
      Date.now() - startTime >= opts.slowPollThresholdMs
    ) {
      slowThresholdTriggered = true;
      opts.onSlowPollThreshold();
    }

    try {
      const runStatus = await IngestionService.getRunStatus(spaceId, runId);
      consecutiveErrors = 0;
      const statusPayload = runStatus as {
        data?: {
          status?: string;
          ingestionStatus?: string;
          resolutionStatus?: string;
          title?: string;
          itemId?: string;
          lastError?: string;
          errorMessage?: string;
        };
        status?: string;
        ingestionStatus?: string;
        resolutionStatus?: string;
        title?: string;
        itemId?: string;
        lastError?: string;
        errorMessage?: string;
      } | null;
      const currentRun = statusPayload?.data || statusPayload;
      const currentStatus = (currentRun?.status || '').toUpperCase();
      const currentIngestionStatus = (currentRun?.ingestionStatus || '').toUpperCase();
      const currentResolutionStatus = (currentRun?.resolutionStatus || '').toUpperCase();

      if (
        currentStatus === 'BLOCKED' ||
        currentIngestionStatus === 'BLOCKED' ||
        currentResolutionStatus === 'BLOCKED'
      ) {
        return {
          kind: 'failed',
          ok: false,
          status: 'BLOCKED',
          error:
            currentRun?.lastError ||
            currentRun?.errorMessage ||
            'Publisher blocked automated access — please download and upload the PDF directly.',
        };
      }

      if (
        currentStatus === 'COMPLETED' ||
        currentStatus === 'READY' ||
        currentStatus === 'SUCCEEDED' ||
        currentStatus === 'PARTIAL' ||
        currentRun?.resolutionStatus === 'NEEDS_REVIEW' ||
        currentResolutionStatus === 'NEEDS_REVIEW' ||
        currentStatus === 'NEEDS_REVIEW'
      ) {
        if (currentRun?.title && currentRun.title !== 'Uploaded Document') {
          finalTitle = currentRun.title;
        }
        if (currentRun?.itemId) {
          finalItemId = currentRun.itemId;
        }
        return {
          kind: 'completed',
          ok: true,
          status: currentStatus || 'COMPLETED',
          title: finalTitle,
          itemId: finalItemId,
        };
      }

      if (
        currentStatus === 'FAILED_FINAL' ||
        currentStatus === 'FAILED_RETRYABLE' ||
        currentStatus === 'STALLED' ||
        currentIngestionStatus === 'STALLED' ||
        currentStatus === 'CANCELLED' ||
        currentStatus === 'CANCELED' ||
        currentStatus === 'FAILED'
      ) {
        return {
          kind: 'failed',
          ok: false,
          status: currentStatus === 'STALLED' || currentIngestionStatus === 'STALLED' ? 'STALLED' : 'FAILED',
          error:
            currentRun?.lastError ||
            currentRun?.errorMessage ||
            (currentStatus === 'STALLED' || currentIngestionStatus === 'STALLED'
              ? 'Ingestion stalled on the server — please retry.'
              : 'Extraction failed'),
        };
      }
    } catch (err: unknown) {
      consecutiveErrors += 1;
      const errObj = err as { status?: number; statusCode?: number; response?: { status?: number } } | null;
      const status = errObj?.status ?? errObj?.statusCode ?? errObj?.response?.status;
      if (status === 401 || status === 403 || status === 404 || consecutiveErrors >= 5) {
        throw err;
      }
      // Retry on transient poll network glitch
    }
  }

  return {
    kind: 'timed_out',
    ok: false,
    status: 'PENDING',
    timedOut: true,
    title: finalTitle,
    itemId: finalItemId,
    error: 'Ingestion is still processing on the server.',
  };
}



export function buildIdentifierIngestionPayload(
  rawInput: string,
  options?: {
    collectionId?: string;
    title?: string;
    attachOaPdf?: boolean;
    saveSnapshot?: boolean;
  },
): UnifiedIngestionPayload {
  const raw = rawInput.trim();
  const collectionId = options?.collectionId || undefined;
  const userTitle = options?.title?.trim() || undefined;
  const overridesObj: Record<string, unknown> = {
    ...(userTitle ? { title: userTitle } : {}),
    ...(options?.attachOaPdf !== undefined ? { attachOaPdf: options.attachOaPdf } : {}),
    ...(options?.saveSnapshot !== undefined ? { saveSnapshot: options.saveSnapshot } : {}),
  };
  const overrides = Object.keys(overridesObj).length > 0 ? overridesObj : undefined;

  if (raw.startsWith('@') || /^(?:%[^\r\n]*[\r\n]+\s*)*@[a-zA-Z]+\s*\{/.test(raw)) {
    return { source: 'bibtex', content: raw, collectionId, ...(overrides ? { overrides } : {}) };
  }
  if (raw.startsWith('TY  -') || /^(?:\uFEFF)?\s*TY\s+-/m.test(raw)) {
    return { source: 'ris', content: raw, collectionId, ...(overrides ? { overrides } : {}) };
  }
  if (
    (raw.startsWith('[') && raw.endsWith(']')) ||
    (raw.startsWith('{') && raw.endsWith('}') && /"(?:title|type|author|DOI|issued)"/i.test(raw))
  ) {
    return { source: 'csl_json', content: raw, collectionId, ...(overrides ? { overrides } : {}) };
  }

  const lines = raw.split(/[\r\n]+/).map((l) => l.trim()).filter(Boolean);
  if (lines.length > 1 && lines.some((l) => /^@[a-zA-Z]+\s*\{/.test(l))) {
    return { source: 'bibtex', content: lines.join('\n'), collectionId, ...(overrides ? { overrides } : {}) };
  }

  const arxivCandidate = extractArxivId(raw);
  if (arxivCandidate && (/arxiv/i.test(raw) || /^\(?\[?(?:arxiv:\s*)?(\d{4}\.\d{4,5}|[a-z-]+\/\d{7})/i.test(raw))) {
    return { source: 'arxiv', arxivId: arxivCandidate, collectionId, overrides };
  }
  const pmcCandidate = extractPmcId(raw);
  if (pmcCandidate) return { source: 'pmid', pmid: pmcCandidate, collectionId, overrides };
  const pmidCandidate = extractPmid(raw);
  if (pmidCandidate) return { source: 'pmid', pmid: pmidCandidate, collectionId, overrides };
  const doiCandidate = cleanDoi(raw);
  if (doiCandidate && /^10\.\d{4,9}\//.test(doiCandidate)) return { source: 'doi', doi: doiCandidate, collectionId, overrides };
  const isbnCandidate = cleanIsbn(raw);
  if (isbnCandidate) return { source: 'isbn', isbn: isbnCandidate, collectionId, overrides };

  return { source: 'url', url: raw, collectionId, overrides };
}

export interface TrackedIdentifierIngestionOptions {
  spaceId: string;
  rawInput: string;
  title?: string;
  attachOaPdf?: boolean;
  saveSnapshot?: boolean;
  collectionId?: string;
  rethrowOnError?: boolean;
  queryClient: QueryClient;
  onCloseModal: () => void;
  onAddProvisionalItem: (item: {
    id: string;
    fileName: string;
    fileSize: number;
    mimeType: string;
    spaceId: string;
    collectionId?: string;
    status: 'PROCESSING';
    progress: number;
    extractedTitle: string;
    createdAt: string;
  }) => void;
  onDismissProvisionalItem: (id: string) => void;
}

/**
 * Submits an identifier/URL/BibTeX/RIS payload and orchestrates fast-path completion,
 * background polling, provisional item display, and scoped cache synchronization.
 */
export async function ingestByIdentifier({
  spaceId,
  rawInput,
  title,
  attachOaPdf,
  saveSnapshot,
  collectionId,
  rethrowOnError = false,
  queryClient,
  onCloseModal,
  onAddProvisionalItem,
  onDismissProvisionalItem,
}: TrackedIdentifierIngestionOptions): Promise<void> {
  const raw = rawInput.trim();
  if (!raw) return;

  const targetCollectionId = collectionId || undefined;
  const userTitle = title?.trim() || undefined;
  const initialDisplayTitle = userTitle || raw;
  const ingestionPayload = buildIdentifierIngestionPayload(raw, {
    collectionId: targetCollectionId,
    title: userTitle,
    attachOaPdf,
    saveSnapshot,
  });

  const progressPort = getIngestionProgressPort();
  const provisionalId = `provisional-link-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const toastId = `add-identifier-${provisionalId}`;
  progressPort.notifyLoading(`Adding ${initialDisplayTitle ? `"${initialDisplayTitle}"` : 'reference'}...`, toastId);
  let provisionalAdded = false;

  // Attempt fast direct browser CORS lookup from user's IP (OpenAlex / CrossRef / EuropePMC)
  const directOverrides = await lookupAcademicIdentifierDirect(ingestionPayload);
  const directTitle =
    typeof directOverrides?.title === 'string' && directOverrides.title.trim()
      ? directOverrides.title.trim()
      : undefined;
  const effectiveDisplayTitle = userTitle || directTitle || raw;
  if (
    directOverrides &&
    (ingestionPayload.source === 'doi' ||
      ingestionPayload.source === 'arxiv' ||
      ingestionPayload.source === 'pmid' ||
      ingestionPayload.source === 'isbn' ||
      ingestionPayload.source === 'url')
  ) {
    ingestionPayload.overrides = {
      ...directOverrides,
      _clientResolved: true,
      ...(ingestionPayload.overrides || {}),
      ...(userTitle ? { title: userTitle, _userTitle: true } : {}),
    };
    if (directTitle && !userTitle) {
      progressPort.notifyLoading(`Adding "${directTitle}"...`, toastId);
    }
  }

  const syncLibraryQueries = async () => {
    await Promise.all([
      queryClient.refetchQueries({ queryKey: itemKeys.all(spaceId) }),
      queryClient.refetchQueries({ queryKey: itemKeys.counts(spaceId) }),
      targetCollectionId
        ? queryClient.refetchQueries({
            queryKey: itemKeys.byCollection(spaceId, targetCollectionId),
          })
        : Promise.resolve(),
    ]);
    invalidateCollections(queryClient, spaceId);
  };

  try {
    const ingestRes = await IngestionService.ingest(spaceId, ingestionPayload);
    const ingestData = ingestRes?.data;
    const runId = ingestData?.runId;
    const initialStatus = (ingestData?.status || '').toUpperCase();
    const isAlreadyDone =
      initialStatus === 'COMPLETED' ||
      initialStatus === 'SUCCEEDED' ||
      initialStatus === 'READY' ||
      Boolean(ingestData?.deduplicated);

    const itemObj = ingestData?.item as Record<string, unknown> | undefined;
    let finalTitle =
      userTitle ||
      (typeof itemObj?.title === 'string' && itemObj.title ? itemObj.title : '') ||
      directTitle ||
      '';

    if (isAlreadyDone || !runId) {
      await syncLibraryQueries();
      progressPort.notifySuccess(
        ingestData?.deduplicated ? 'Reference already in library' : 'Document imported',
        finalTitle
          ? `"${finalTitle}" is ready in your library.`
          : 'Successfully added to your library.',
        toastId,
      );
      onCloseModal();
      return;
    }

    let modalClosed = false;
    let handedOffToBackground = false;
    const pollOutcome = await pollIngestionRunCompletion(spaceId, runId, {
      fallbackTitle: finalTitle,
      pollIntervalMs: 700,
      maxWaitMs: 60000,
      slowPollThresholdMs: 3500,
      onSlowPollThreshold: () => {
        handedOffToBackground = true;
        if (!modalClosed) {
          modalClosed = true;
          onCloseModal();
        }
        provisionalAdded = true;
        onAddProvisionalItem({
          id: provisionalId,
          fileName: effectiveDisplayTitle,
          fileSize: 0,
          mimeType: 'text/html',
          spaceId,
          collectionId: targetCollectionId,
          status: 'PROCESSING',
          progress: 50,
          extractedTitle: effectiveDisplayTitle,
          createdAt: new Date().toISOString(),
        });
        progressPort.startBackgroundRun({
          runId,
          itemId: provisionalId,
          title: effectiveDisplayTitle,
          spaceId,
          autoMinimize: false,
        });
      },
    });

    if (pollOutcome.timedOut) {
      finalTitle = pollOutcome.title || finalTitle;
      if (handedOffToBackground) {
        progressPort.updateBackgroundItem(provisionalId, {
          status: 'PROCESSING',
          title: finalTitle || effectiveDisplayTitle,
        });
      } else {
        if (!modalClosed) {
          modalClosed = true;
          onCloseModal();
        }
        progressPort.notifyLoading(
          finalTitle
            ? `"${finalTitle}" is still processing on the server...`
            : 'Ingestion is still processing on the server...',
          toastId,
        );
      }
      return;
    }

    if (!pollOutcome.ok) {
      throw new Error(pollOutcome.error || 'Extraction failed');
    }

    finalTitle = pollOutcome.title || finalTitle;
    await syncLibraryQueries();
    if (provisionalAdded) {
      onDismissProvisionalItem(provisionalId);
    }
    if (handedOffToBackground) {
      progressPort.updateBackgroundItem(provisionalId, {
        status: 'SUCCEEDED',
        title: finalTitle || effectiveDisplayTitle,
      });
      progressPort.completeBackgroundRun();
    }
    if (!handedOffToBackground && !modalClosed) {
      modalClosed = true;
      onCloseModal();
    }

    if (!handedOffToBackground) {
      progressPort.notifySuccess(
        'Document imported',
        finalTitle
          ? `"${finalTitle}" has been added to your library.`
          : 'Successfully added to your library.',
        toastId,
      );
    }
  } catch (err: unknown) {
    if (provisionalAdded) {
      onDismissProvisionalItem(provisionalId);
    }
    if (progressPort.hasBackgroundItem(provisionalId)) {
      const errorMessage = err instanceof Error ? err.message : 'Could not import reference.';
      progressPort.updateBackgroundItem(provisionalId, {
        status: 'FAILED',
        error: errorMessage,
      });
      progressPort.completeBackgroundRun(errorMessage);
    } else {
      progressPort.notifyError(
        'Import failed',
        err instanceof Error ? err.message : 'Could not import reference.',
        toastId,
      );
    }
    if (rethrowOnError && !provisionalAdded) {
      throw err instanceof Error ? err : new Error('Could not import reference.');
    }
  }
}
