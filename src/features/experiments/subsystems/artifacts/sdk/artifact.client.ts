import { apiDelete, apiGet, apiPatch, apiPost } from '@/shared/lib/api';
import {
  buildUploadFingerprint,
  computeClientSha256Hex,
  defaultCheckpointStore,
  downloadFileAuthorized,
  resolveFileUrl,
  smartUpload,
} from '@/shared/lib/file-client';
import type {
  ArtifactDownloadInfo,
  ArtifactItem,
  ArtifactKind,
  ArtifactRole,
  ArtifactStage,
  CompleteArtifactPayload,
  CreateArtifactPayload,
  PresignArtifactPayload,
  PresignArtifactResponse,
} from '../types/artifact.types';

const basePath = (spaceId: string) =>
  `/api/v1/spaces/${encodeURIComponent(spaceId)}/experiment-artifacts`;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const PART_CONCURRENCY = 3;
const PART_MAX_RETRIES = 3;
const NON_RETRYABLE_STATUSES = new Set([400, 401, 403, 404, 413, 422]);

class NonRetryableUploadError extends Error {}

async function putChunkWithRetry(
  uploadUrl: string,
  chunk: Blob,
  partNumber: number,
  contentType?: string,
): Promise<string> {
  const resolvedUrl = uploadUrl.startsWith('/') ? resolveFileUrl(uploadUrl) : uploadUrl;
  if (!resolvedUrl) {
    throw new NonRetryableUploadError(`Invalid upload URL for part ${partNumber}`);
  }
  let attempt = 0;
  while (true) {
    try {
      const putRes = await fetch(resolvedUrl, {
        method: 'PUT',
        body: chunk,
        ...(contentType ? { headers: { 'Content-Type': contentType } } : {}),
      });
      if (!putRes.ok) {
        const msg = `Upload chunk ${partNumber} failed (${putRes.status})`;
        if (NON_RETRYABLE_STATUSES.has(putRes.status)) {
          throw new NonRetryableUploadError(msg);
        }
        throw new Error(msg);
      }
      return (putRes.headers.get('etag') || `"part-${partNumber}"`).trim();
    } catch (err) {
      if (err instanceof NonRetryableUploadError) throw err;
      attempt += 1;
      if (attempt >= PART_MAX_RETRIES) throw err;
      await new Promise((r) => setTimeout(r, 200 * 2 ** (attempt - 1)));
    }
  }
}

export const artifactClient = {
  list(spaceId: string, kind?: ArtifactKind, stage?: ArtifactStage) {
    const sp = new URLSearchParams();
    if (kind) sp.set('kind', kind);
    if (stage) sp.set('stage', stage);
    const qs = sp.toString();
    return apiGet<ArtifactItem[]>(`${basePath(spaceId)}${qs ? `?${qs}` : ''}`);
  },
  getById(spaceId: string, id: string) {
    return apiGet<ArtifactItem>(`${basePath(spaceId)}/${encodeURIComponent(id)}`);
  },
  create(spaceId: string, body: CreateArtifactPayload) {
    return apiPost<ArtifactItem>(basePath(spaceId), body);
  },
  presignUpload(spaceId: string, body: PresignArtifactPayload) {
    return apiPost<PresignArtifactResponse>(`${basePath(spaceId)}/presign`, body);
  },
  completeUpload(spaceId: string, body: CompleteArtifactPayload) {
    return apiPost<{ artifact: ArtifactItem; isDeduplicated: boolean }>(
      `${basePath(spaceId)}/complete`,
      body,
    );
  },
  async uploadAndRegisterCas(
    spaceId: string,
    file: File,
    meta: CreateArtifactPayload,
    onProgress?: (pct: number) => void,
  ): Promise<{ artifact: ArtifactItem; deduplicated: boolean }> {
    const mimeType = file.type || 'application/octet-stream';
    const sha256 = meta.sha256 || (await computeClientSha256Hex(file)) || '';
    const presignReq: PresignArtifactPayload = {
      filename: file.name,
      mimeType,
      sizeBytes: file.size,
      sha256: sha256 || undefined,
      kind: meta.kind,
      name: meta.name,
      version: meta.version,
      format: meta.format,
      stage: meta.stage,
      description: meta.description,
    };

    const presigned = await artifactClient.presignUpload(spaceId, presignReq);
    if (presigned.deduplicated && presigned.artifact) {
      onProgress?.(100);
      return { artifact: presigned.artifact, deduplicated: true };
    }

    if (presigned.mode === 'single' && presigned.uploadUrl) {
      await putChunkWithRetry(presigned.uploadUrl, file, 1, mimeType);
      onProgress?.(100);
      const completed = await artifactClient.completeUpload(spaceId, {
        ...presignReq,
        mode: 'single',
        storageKey: presigned.storageKey,
      });
      return {
        artifact: completed.artifact,
        deduplicated: completed.isDeduplicated,
      };
    }

    if (
      presigned.mode === 'multipart' &&
      presigned.sessionId &&
      presigned.partSize &&
      presigned.parts &&
      presigned.parts.length > 0
    ) {
      const fp = buildUploadFingerprint({
        baseEndpoint: basePath(spaceId),
        filename: file.name,
        size: file.size,
        lastModified: file.lastModified,
        spaceId,
      });
      const existingCkpt = defaultCheckpointStore.load(fp);
      const completedMap: Record<number, string> = {};

      if (existingCkpt && existingCkpt.sessionId === presigned.sessionId) {
        for (const [k, etag] of Object.entries(existingCkpt.completedParts)) {
          completedMap[Number(k)] = etag;
        }
      } else {
        defaultCheckpointStore.save(fp, {
          sessionId: presigned.sessionId,
          partSize: presigned.partSize,
          totalParts: presigned.parts.length,
          totalSize: file.size,
          createdAt: Date.now(),
          expiresAt: Date.now() + 20 * 3600_000,
          completedParts: {},
        });
      }

      const partSize = presigned.partSize;
      const totalParts = presigned.parts.length;
      const pendingParts = presigned.parts.filter(
        (p) => !completedMap[p.partNumber],
      );
      let cursor = 0;

      const worker = async () => {
        while (cursor < pendingParts.length) {
          const idx = cursor;
          cursor += 1;
          const part = pendingParts[idx];
          if (!part) break;
          const start = (part.partNumber - 1) * partSize;
          const end = Math.min(file.size, start + partSize);
          const etag = await putChunkWithRetry(
            part.uploadUrl,
            file.slice(start, end),
            part.partNumber,
          );
          completedMap[part.partNumber] = etag;
          defaultCheckpointStore.recordPart(fp, part.partNumber, etag);
          onProgress?.(
            Math.round((Object.keys(completedMap).length / totalParts) * 100),
          );
        }
      };

      await Promise.all(
        Array.from(
          { length: Math.min(PART_CONCURRENCY, Math.max(1, pendingParts.length)) },
          () => worker(),
        ),
      );

      const orderedParts = Object.entries(completedMap)
        .map(([k, etag]) => ({ partNumber: Number(k), etag }))
        .sort((a, b) => a.partNumber - b.partNumber);

      const completed = await artifactClient.completeUpload(spaceId, {
        ...presignReq,
        mode: 'multipart',
        sessionId: presigned.sessionId,
        parts: orderedParts,
      });
      defaultCheckpointStore.remove(fp);
      return {
        artifact: completed.artifact,
        deduplicated: completed.isDeduplicated,
      };
    }

    // Fallback when local object storage does not expose external presigned URLs
    const scopedSpaceId = UUID_REGEX.test(spaceId) ? spaceId : undefined;
    const fallback = await smartUpload(file, {
      baseEndpoint: '/api/v1/files',
      filename: file.name,
      mimeType,
      spaceId: scopedSpaceId,
      contentHash: sha256 || undefined,
      onProgress,
      resolveUrl: resolveFileUrl,
    });
    const artifact = await artifactClient.create(spaceId, {
      ...meta,
      fileNodeId: fallback.fileId,
      sizeBytes: file.size,
      sha256: sha256 || undefined,
    });
    return { artifact, deduplicated: Boolean(fallback.deduplicated) };
  },
  async downloadBinary(spaceId: string, id: string): Promise<string> {
    const info = await apiGet<ArtifactDownloadInfo>(
      `${basePath(spaceId)}/${encodeURIComponent(id)}/download`,
    );
    const resolvedUrl = resolveFileUrl(info.url);
    const isDirectSignedUrl =
      /^https?:\/\//i.test(info.url) || info.url.includes('sig=');
    if (isDirectSignedUrl && resolvedUrl && typeof document !== 'undefined') {
      const anchor = document.createElement('a');
      anchor.href = resolvedUrl;
      anchor.download = info.filename;
      anchor.rel = 'noopener noreferrer';
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      setTimeout(() => anchor.remove(), 0);
      return info.filename;
    }
    await downloadFileAuthorized(info.url, info.filename);
    return info.filename;
  },
  updateStage(spaceId: string, id: string, stage: ArtifactStage) {
    return apiPatch<ArtifactItem>(
      `${basePath(spaceId)}/${encodeURIComponent(id)}/stage`,
      { stage },
    );
  },
  remove(spaceId: string, id: string) {
    return apiDelete<{ deleted: boolean }>(
      `${basePath(spaceId)}/${encodeURIComponent(id)}`,
    );
  },
  linkToRun(spaceId: string, artifactId: string, runId: string, role: ArtifactRole) {
    return apiPost(`${basePath(spaceId)}/${encodeURIComponent(artifactId)}/links`, {
      runId,
      role,
    });
  },
  unlinkFromRun(spaceId: string, artifactId: string, runId: string, role: ArtifactRole) {
    const qs = new URLSearchParams({ runId, role }).toString();
    return apiDelete(
      `${basePath(spaceId)}/${encodeURIComponent(artifactId)}/links?${qs}`,
    );
  },
};
