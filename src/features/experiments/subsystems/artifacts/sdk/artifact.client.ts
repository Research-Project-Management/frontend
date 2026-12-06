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
  CreateArtifactPayload,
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
  create(spaceId: string, body: CreateArtifactPayload) {
    return apiPost<ArtifactItem>(basePath(spaceId), body);
  },
  async uploadBinary(
    spaceId: string,
    file: File,
    onProgress?: (pct: number) => void,
  ): Promise<{ fileNodeId: string; sha256: string; sizeBytes: number }> {
    const scopedSpaceId = UUID_REGEX.test(spaceId) ? spaceId : undefined;
    const sha256 = (await computeClientSha256Hex(file)) ?? '';
    const res = await smartUpload(file, {
      baseEndpoint: '/api/v1/files',
      filename: file.name,
      mimeType: file.type || 'application/octet-stream',
      spaceId: scopedSpaceId,
      contentHash: sha256 || undefined,
      onProgress,
      resolveUrl: resolveFileUrl,
    });
    return {
      fileNodeId: res.fileId,
      sha256,
      sizeBytes: file.size,
    };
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
