/**
 * Unified Smart Upload Engine for Flux Frontend.
 * Consolidates client SHA-256 instant CAS deduplication, automatic size-based routing
 * (Single Presigned PUT <= 15 MB vs Parallel Resumable Multipart > 15 MB),
 * persistent localStorage/memory checkpoints for network-drop resume, and clean abort.
 */

import { apiDelete, apiGet, apiPost } from '@/shared/lib/api';
import {
  CHECKPOINT_TTL_MS,
  DEFAULT_MULTIPART_THRESHOLD_BYTES,
  DEFAULT_PART_CONCURRENCY,
  DEFAULT_PART_MAX_RETRIES,
  DEFINITIVE_CLIENT_ERROR_STATUSES,
  MAX_CLIENT_HASH_BYTES,
  MultipartCheckpointStore,
  USER_ABORT_ERROR_MESSAGE,
  UploadHttpError,
  buildUploadFingerprint,
  defaultCheckpointStore,
  type InitiateMultipartPayload,
  type MultipartCheckpoint,
  type PartUrlPayload,
  type PresignResponsePayload,
  type SmartUploadOptions,
  type SmartUploadResult,
  type StorageLike,
  type UploadCompletePayload,
  type UploadFingerprintInput,
} from './smart-upload-checkpoint';
import {
  computeClientSha256Hex,
  extractHttpStatus,
  isAbortError,
  normalizeCompletedResult,
  unwrapPayload,
  uploadDirectMultipartForm,
  xhrPutBinary,
} from './smart-upload-transport';

function resolveFilesEndpoint(options: SmartUploadOptions): string {
  const explicit = options.baseEndpoint?.replace(/\/+$/, '');
  if (explicit && explicit !== '/api/v1/files') return explicit;
  if (options.spaceId) {
    return `/api/v1/spaces/${encodeURIComponent(options.spaceId)}/files`;
  }
  return explicit || '/api/v1/files';
}

export {
  CHECKPOINT_TTL_MS,
  DEFAULT_MULTIPART_THRESHOLD_BYTES,
  DEFAULT_PART_CONCURRENCY,
  DEFAULT_PART_MAX_RETRIES,
  MAX_CLIENT_HASH_BYTES,
  MultipartCheckpointStore,
  USER_ABORT_ERROR_MESSAGE,
  UploadHttpError,
  buildUploadFingerprint,
  computeClientSha256Hex,
  defaultCheckpointStore,
  type MultipartCheckpoint,
  type SmartUploadOptions,
  type SmartUploadResult,
  type StorageLike,
  type UploadFingerprintInput,
};

async function executePresignedSingleUpload(
  blob: Blob,
  filename: string,
  mimeType: string,
  options: SmartUploadOptions,
): Promise<SmartUploadResult> {
  const baseEndpoint = resolveFilesEndpoint(options);
  const effectiveSpaceId = options.spaceId;

  if (options.signal?.aborted) {
    throw new Error(USER_ABORT_ERROR_MESSAGE);
  }

  try {
    const contentHash =
      options.contentHash ??
      (await computeClientSha256Hex(blob, MAX_CLIENT_HASH_BYTES, options.signal));
    const apiHeadersOpt = options.headers ? { headers: options.headers } : {};
    const presignRaw = await apiPost<PresignResponsePayload>(
      `${baseEndpoint}/presign`,
      {
        filename,
        mimeType,
        size: blob.size,
        sizeBytes: blob.size,
        ...(effectiveSpaceId ? { spaceId: effectiveSpaceId } : {}),
        ...(options.parentId ? { parentId: options.parentId } : {}),
        ...(contentHash ? { contentHash } : {}),
        ...(options.metaData ? { metaData: options.metaData } : {}),
      },
      { ...apiHeadersOpt, signal: options.signal, silent: true },
    );
    const presigned = unwrapPayload<PresignResponsePayload>(presignRaw);

    if (presigned?.deduplicated && presigned.url) {
      options.onProgress?.(100);
      return normalizeCompletedResult(
        presigned,
        filename,
        blob.size,
        mimeType,
        true,
        options.resolveUrl,
      );
    }

    if (presigned?.uploadUrl && presigned?.storageKey) {
      await xhrPutBinary({
        url: presigned.uploadUrl,
        body: blob,
        contentType: mimeType,
        signal: options.signal,
        onProgress: (_loaded, _total, percent) => {
          options.onProgress?.(percent);
        },
      });

      const completeRaw = await apiPost<UploadCompletePayload>(
        `${baseEndpoint}/presign/complete`,
        {
          storageKey: presigned.storageKey,
          filename,
          size: blob.size,
          sizeBytes: blob.size,
          mimeType,
          ...(effectiveSpaceId ? { spaceId: effectiveSpaceId } : {}),
          ...(options.parentId ? { parentId: options.parentId } : {}),
          ...(contentHash ? { contentHash } : {}),
          ...(options.metaData ? { metaData: options.metaData } : {}),
        },
        { ...apiHeadersOpt, signal: options.signal },
      );
      const completed = unwrapPayload<UploadCompletePayload>(completeRaw);
      options.onProgress?.(100);
      return normalizeCompletedResult(
        completed,
        filename,
        blob.size,
        mimeType,
        false,
        options.resolveUrl,
      );
    }
  } catch (err: unknown) {
    if (isAbortError(err, options.signal)) {
      throw new Error(USER_ABORT_ERROR_MESSAGE, { cause: err });
    }
    const status = extractHttpStatus(err);
    if (
      options.allowDirectFallback === false ||
      DEFINITIVE_CLIENT_ERROR_STATUSES.has(status)
    ) {
      throw err;
    }
  }

  return uploadDirectMultipartForm(blob, filename, mimeType, options);
}

class StaleSessionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StaleSessionError';
  }
}

async function runResumableMultipartAttempt(
  blob: Blob,
  filename: string,
  mimeType: string,
  options: SmartUploadOptions,
  fingerprint: string,
  checkpointStore: MultipartCheckpointStore,
  allowStaleRecovery: boolean,
): Promise<SmartUploadResult> {
  const baseEndpoint = resolveFilesEndpoint(options);
  const effectiveSpaceId = options.spaceId;
  const concurrency = Math.max(1, options.concurrency ?? DEFAULT_PART_CONCURRENCY);
  const maxPartRetries = Math.max(1, options.maxPartRetries ?? DEFAULT_PART_MAX_RETRIES);

  if (options.signal?.aborted) {
    throw new Error(USER_ABORT_ERROR_MESSAGE);
  }

  const apiHeadersOpt = options.headers ? { headers: options.headers } : {};
  const expectedHash =
    options.contentHash ??
    (await computeClientSha256Hex(blob, MAX_CLIENT_HASH_BYTES, options.signal));
  let checkpoint = checkpointStore.load(fingerprint);
  const resumedFromCheckpoint = Boolean(checkpoint);

  if (!checkpoint) {
    const initiateRaw = await apiPost<InitiateMultipartPayload>(
      `${baseEndpoint}/multipart/initiate`,
      {
        filename,
        mimeType,
        totalSize: blob.size,
        sizeBytes: blob.size,
        ...(effectiveSpaceId ? { spaceId: effectiveSpaceId } : {}),
        ...(options.parentId ? { parentId: options.parentId } : {}),
        ...(expectedHash ? { expectedHash } : {}),
      },
      { ...apiHeadersOpt, signal: options.signal },
    );
    const initiated = unwrapPayload<InitiateMultipartPayload>(initiateRaw);

    if (initiated?.deduplicated && initiated.url) {
      options.onProgress?.(100);
      return normalizeCompletedResult(
        initiated,
        filename,
        blob.size,
        mimeType,
        true,
        options.resolveUrl,
      );
    }

    const now = Date.now();
    checkpoint = {
      sessionId: initiated.sessionId,
      uploadId: initiated.uploadId,
      partSize: initiated.partSize,
      totalParts: initiated.totalParts,
      totalSize: blob.size,
      createdAt: now,
      expiresAt: now + CHECKPOINT_TTL_MS,
      completedParts: {},
    };
    checkpointStore.save(fingerprint, checkpoint);
  }

  const { sessionId, partSize, totalParts } = checkpoint;
  const parts: Array<{ partNumber: number; eTag: string } | undefined> = new Array(totalParts);
  const partLoadedBytes = new Array<number>(totalParts).fill(0);
  const pendingPartNumbers: number[] = [];

  for (let partNumber = 1; partNumber <= totalParts; partNumber++) {
    const savedEtag = checkpoint.completedParts[String(partNumber)];
    const start = (partNumber - 1) * partSize;
    const end = Math.min(start + partSize, blob.size);
    const partLength = Math.max(0, end - start);

    if (typeof savedEtag === 'string' && savedEtag.length > 0) {
      parts[partNumber - 1] = { partNumber, eTag: savedEtag };
      partLoadedBytes[partNumber - 1] = partLength;
    } else {
      pendingPartNumbers.push(partNumber);
    }
  }

  const reportProgress = () => {
    if (!options.onProgress || blob.size <= 0) return;
    const loaded = partLoadedBytes.reduce((sum, n) => sum + n, 0);
    options.onProgress(Math.min(100, Math.round((loaded / blob.size) * 100)));
  };

  if (pendingPartNumbers.length < totalParts) {
    reportProgress();
  }

  const partUrlCache = new Map<number, string>();
  const BATCH_PART_URL_SIZE = 15;

  const prefetchPartUrlBatches = async () => {
    if (pendingPartNumbers.length <= 1) return;
    for (let i = 0; i < pendingPartNumbers.length; i += BATCH_PART_URL_SIZE) {
      if (options.signal?.aborted) break;
      const batch = pendingPartNumbers.slice(i, i + BATCH_PART_URL_SIZE);
      try {
        const batchRaw = await apiPost<{ parts?: PartUrlPayload[] }>(
          `${baseEndpoint}/multipart/${encodeURIComponent(sessionId)}/part-urls`,
          { partNumbers: batch },
          { ...apiHeadersOpt, signal: options.signal, silent: true },
        );
        const batchPayload = unwrapPayload<{ parts?: PartUrlPayload[] }>(batchRaw);
        const items = batchPayload?.parts;
        if (!Array.isArray(items) || items.length === 0) {
          break;
        }
        for (const item of items) {
          const url = item?.uploadUrl || item?.partUrl;
          if (item && typeof item.partNumber === 'number' && url) {
            partUrlCache.set(item.partNumber, url);
          }
        }
      } catch (err: unknown) {
        if (isAbortError(err, options.signal)) {
          throw new Error(USER_ABORT_ERROR_MESSAGE, { cause: err });
        }
        break;
      }
    }
  };

  const uploadSinglePartWithRetry = async (partNumber: number): Promise<void> => {
    const start = (partNumber - 1) * partSize;
    const end = Math.min(start + partSize, blob.size);
    const chunk = blob.slice(start, end);

    for (let attempt = 1; attempt <= maxPartRetries; attempt++) {
      if (options.signal?.aborted) {
        throw new Error(USER_ABORT_ERROR_MESSAGE);
      }

      try {
        let partUploadUrl = partUrlCache.get(partNumber) || '';
        if (partUploadUrl) {
          partUrlCache.delete(partNumber);
        } else {
          const partUrlRaw = await apiGet<PartUrlPayload>(
            `${baseEndpoint}/multipart/${encodeURIComponent(sessionId)}/part-url`,
            {
              ...apiHeadersOpt,
              params: { partNumber },
              signal: options.signal,
              silent: resumedFromCheckpoint && allowStaleRecovery,
            },
          );
          const unwrappedPartUrl = unwrapPayload<PartUrlPayload>(partUrlRaw);
          partUploadUrl = unwrappedPartUrl?.uploadUrl || unwrappedPartUrl?.partUrl || '';
        }
        if (!partUploadUrl) {
          throw new Error(`Missing presigned URL for part ${partNumber}`);
        }

        const { eTag } = await xhrPutBinary({
          url: partUploadUrl,
          body: chunk,
          signal: options.signal,
          onProgress: (loadedBytes) => {
            partLoadedBytes[partNumber - 1] = loadedBytes;
            reportProgress();
          },
        });

        partLoadedBytes[partNumber - 1] = chunk.size;
        parts[partNumber - 1] = { partNumber, eTag };
        checkpointStore.recordPart(fingerprint, partNumber, eTag);
        reportProgress();
        return;
      } catch (err: unknown) {
        if (isAbortError(err, options.signal)) {
          throw new Error(USER_ABORT_ERROR_MESSAGE, { cause: err });
        }
        const status = extractHttpStatus(err);
        if (
          resumedFromCheckpoint &&
          allowStaleRecovery &&
          (status === 400 || status === 404)
        ) {
          throw new StaleSessionError(
            err instanceof Error ? err.message : 'Multipart session expired',
          );
        }
        partLoadedBytes[partNumber - 1] = 0;
        if (
          attempt === maxPartRetries ||
          (status > 0 && DEFINITIVE_CLIENT_ERROR_STATUSES.has(status))
        ) {
          throw err;
        }
        await new Promise((resolve) => setTimeout(resolve, 500 * attempt));
      }
    }
  };

  try {
    await prefetchPartUrlBatches();

    let cursor = 0;
    const worker = async () => {
      while (cursor < pendingPartNumbers.length) {
        if (options.signal?.aborted) {
          throw new Error(USER_ABORT_ERROR_MESSAGE);
        }
        const idx = cursor++;
        await uploadSinglePartWithRetry(pendingPartNumbers[idx]);
      }
    };

    const workerCount = Math.min(concurrency, pendingPartNumbers.length);
    if (workerCount > 0) {
      await Promise.all(Array.from({ length: workerCount }, () => worker()));
    }

    const completedParts = parts.filter(
      (p): p is { partNumber: number; eTag: string } => Boolean(p),
    );
    const completeRaw = await apiPost<UploadCompletePayload>(
      `${baseEndpoint}/multipart/complete`,
      { sessionId, parts: completedParts },
      { ...apiHeadersOpt, signal: options.signal },
    );
    const completed = unwrapPayload<UploadCompletePayload>(completeRaw);
    checkpointStore.remove(fingerprint);
    options.onProgress?.(100);

    return normalizeCompletedResult(
      completed,
      filename,
      blob.size,
      mimeType,
      false,
      options.resolveUrl,
    );
  } catch (err: unknown) {
    if (isAbortError(err, options.signal)) {
      checkpointStore.remove(fingerprint);
      await apiDelete(`${baseEndpoint}/multipart/${encodeURIComponent(sessionId)}`, {
        ...apiHeadersOpt,
        silent: true,
      }).catch(() => {});
      throw new Error(USER_ABORT_ERROR_MESSAGE, { cause: err });
    }

    const status = extractHttpStatus(err);
    if (
      err instanceof StaleSessionError ||
      (resumedFromCheckpoint && allowStaleRecovery && (status === 400 || status === 404))
    ) {
      checkpointStore.remove(fingerprint);
      throw new StaleSessionError(
        err instanceof Error ? err.message : 'Multipart session stale',
      );
    }

    throw err;
  }
}

async function executeResumableMultipartUpload(
  blob: Blob,
  filename: string,
  mimeType: string,
  options: SmartUploadOptions,
): Promise<SmartUploadResult> {
  const baseEndpoint = resolveFilesEndpoint(options);
  const effectiveSpaceId = options.spaceId;
  const checkpointStore = options.checkpointStore ?? defaultCheckpointStore;
  const lastModified = blob instanceof File ? blob.lastModified : 0;
  const fingerprint = buildUploadFingerprint({
    baseEndpoint,
    filename,
    size: blob.size,
    lastModified,
    spaceId: effectiveSpaceId,
    parentId: options.parentId,
  });

  try {
    return await runResumableMultipartAttempt(
      blob,
      filename,
      mimeType,
      options,
      fingerprint,
      checkpointStore,
      true,
    );
  } catch (err: unknown) {
    if (err instanceof StaleSessionError) {
      return runResumableMultipartAttempt(
        blob,
        filename,
        mimeType,
        options,
        fingerprint,
        checkpointStore,
        false,
      );
    }
    throw err;
  }
}

export async function smartUpload(
  blob: Blob | File,
  options: SmartUploadOptions = {},
): Promise<SmartUploadResult> {
  const filename =
    options.filename || (blob instanceof File ? blob.name : 'uploaded-file');
  const mimeType = options.mimeType || blob.type || 'application/octet-stream';
  const threshold =
    options.multipartThresholdBytes ?? DEFAULT_MULTIPART_THRESHOLD_BYTES;

  if (blob.size > threshold && blob.size > 0) {
    return executeResumableMultipartUpload(blob, filename, mimeType, options);
  }

  return executePresignedSingleUpload(blob, filename, mimeType, options);
}
