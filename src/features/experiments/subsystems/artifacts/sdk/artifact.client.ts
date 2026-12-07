import { apiDelete, apiGet, apiPatch, apiPost } from '@/shared/lib/api';
import {
  computeClientSha256Hex,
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

export const artifactClient = {
  list(spaceId: string, kind?: ArtifactKind) {
    const qs = kind ? `?kind=${encodeURIComponent(kind)}` : '';
    return apiGet<ArtifactItem[]>(`${basePath(spaceId)}${qs}`);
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
    return apiPost<ArtifactItem>(`${basePath(spaceId)}/complete`, body);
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
      const putRes = await fetch(presigned.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': mimeType },
        body: file,
      });
      if (!putRes.ok) {
        throw new Error(`Direct S3 upload failed (${putRes.status})`);
      }
      onProgress?.(100);
      const artifact = await artifactClient.completeUpload(spaceId, {
        ...presignReq,
        mode: 'single',
        storageKey: presigned.storageKey,
      });
      return { artifact, deduplicated: false };
    }

    if (
      presigned.mode === 'multipart' &&
      presigned.sessionId &&
      presigned.partSize &&
      presigned.parts &&
      presigned.parts.length > 0
    ) {
      const completedParts: Array<{ partNumber: number; etag: string }> = [];
      for (let i = 0; i < presigned.parts.length; i += 1) {
        const part = presigned.parts[i];
        const start = (part.partNumber - 1) * presigned.partSize;
        const end = Math.min(file.size, start + presigned.partSize);
        const chunk = file.slice(start, end);
        const putRes = await fetch(part.uploadUrl, {
          method: 'PUT',
          body: chunk,
        });
        if (!putRes.ok) {
          throw new Error(`Multipart S3 chunk ${part.partNumber} failed (${putRes.status})`);
        }
        const etag = (putRes.headers.get('etag') || `"part-${part.partNumber}"`).trim();
        completedParts.push({ partNumber: part.partNumber, etag });
        onProgress?.(Math.round(((i + 1) / presigned.parts.length) * 100));
      }
      const artifact = await artifactClient.completeUpload(spaceId, {
        ...presignReq,
        mode: 'multipart',
        sessionId: presigned.sessionId,
        parts: completedParts,
      });
      return { artifact, deduplicated: false };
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
  async downloadBinary(spaceId: string, id: string): Promise<void> {
    const info = await apiGet<ArtifactDownloadInfo>(
      `${basePath(spaceId)}/${encodeURIComponent(id)}/download`,
    );
    await downloadFileAuthorized(info.url, info.filename);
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
