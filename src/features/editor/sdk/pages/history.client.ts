/**
 * history.client.ts
 * Canonical History SDK client targeting `api/v1/spaces/:spaceId/pages/history`.
 */

import { contractGetPath, contractPostPath, contractDeletePath } from '@/shared/lib/contract-api';
import { resolveSdkSpaceId } from './scope-port';
import type {
  ProjectVersionListItem,
  ProjectSnapshotDetail,
  ProjectDiffResponse,
  VersionLabelItem,
  RestoreProjectVersionFileResult,
} from './types/history.types';

export const historyKeys = {
  all: ['history'] as const,
  versions: (spaceId: string, pageId?: string) =>
    pageId
      ? (['history', 'space', spaceId, 'page', pageId, 'versions'] as const)
      : (['history', 'space', spaceId, 'versions'] as const),
};

export const history = {
  getProjectVersions: async (
    spaceId: string,
    options?: { pageId?: string },
  ): Promise<ProjectVersionListItem[]> => {
    const res = await contractGetPath('/api/v1/spaces/{spaceId}/pages/history/versions', { spaceId: resolveSdkSpaceId(spaceId) } as never, { params: { pageId: options?.pageId } }) as ProjectVersionListItem[];
    return Array.isArray(res) ? res : [];
  },

  getProjectSnapshot: async (
    spaceId: string,
    version: number,
    options?: { pageId?: string },
  ): Promise<ProjectSnapshotDetail | null> => {
    return contractGetPath('/api/v1/spaces/{spaceId}/pages/history/versions/{version}', { spaceId: resolveSdkSpaceId(spaceId), version } as never, { params: { pageId: options?.pageId } }) as Promise<ProjectSnapshotDetail>;
  },

  compareProjectVersions: async (
    spaceId: string,
    baseVersion: number,
    targetVersion: number,
    options?: { pageId?: string },
  ): Promise<ProjectDiffResponse | null> => {
    return contractGetPath('/api/v1/spaces/{spaceId}/pages/history/diff', { spaceId: resolveSdkSpaceId(spaceId) } as never, { params: { baseVersion, targetVersion, pageId: options?.pageId } }) as Promise<ProjectDiffResponse>;
  },

  labelProjectVersion: async (
    spaceId: string,
    version: number,
    label: string,
    options?: { pageId?: string },
  ): Promise<VersionLabelItem | null> => {
    const cleanPageId = options?.pageId?.trim();
    return contractPostPath('/api/v1/spaces/{spaceId}/pages/history/versions/{version}/labels', { spaceId: resolveSdkSpaceId(spaceId), version } as never, { label, ...(cleanPageId ? { pageId: cleanPageId } : {}) } as never) as Promise<VersionLabelItem>;
  },

  deleteProjectLabel: async (
    spaceId: string,
    labelId: string,
    options?: { pageId?: string },
  ): Promise<void> => {
    await contractDeletePath('/api/v1/spaces/{spaceId}/pages/history/labels/{labelId}', { spaceId: resolveSdkSpaceId(spaceId), labelId } as never, undefined, { params: { pageId: options?.pageId } });
  },

  restoreProjectVersion: async (
    spaceId: string,
    targetVersion: number,
    options?: { pageId?: string },
  ): Promise<{
    restoredSnapshot: ProjectSnapshotDetail;
    newSnapshot: ProjectSnapshotDetail;
    restoreResult: { restoredFilesCount: number; restoredDocIds: string[] };
  }> => {
    const cleanPageId = options?.pageId?.trim();
    return contractPostPath('/api/v1/spaces/{spaceId}/pages/history/restore', { spaceId } as never, { targetVersion, ...(cleanPageId ? { pageId: cleanPageId } : {}) } as never) as Promise<{ restoredSnapshot: ProjectSnapshotDetail; newSnapshot: ProjectSnapshotDetail; restoreResult: { restoredFilesCount: number; restoredDocIds: string[] } }>;
  },

  restoreProjectVersionFile: async (
    spaceId: string,
    version: number,
    pathname: string,
    fileId?: string,
    options?: { pageId?: string },
  ): Promise<RestoreProjectVersionFileResult> => {
    const cleanPageId = options?.pageId?.trim();
    return contractPostPath('/api/v1/spaces/{spaceId}/pages/history/versions/{version}/restore-file', { spaceId: resolveSdkSpaceId(spaceId), version } as never, {
        pathname,
        ...(fileId ? { fileId } : {}),
        ...(cleanPageId ? { pageId: cleanPageId } : {}),
      } as never) as Promise<RestoreProjectVersionFileResult>;
  },

  exportVersionZip: async (
    spaceId: string,
    version: number | string,
    projectName?: string,
    options?: { pageId?: string },
  ): Promise<Blob> => {
    return contractGetPath('/api/v1/spaces/{spaceId}/pages/history/versions/{version}/export-zip', { spaceId: resolveSdkSpaceId(spaceId), version: String(version) } as never, { params: { projectName, pageId: options?.pageId }, responseType: 'blob' }) as Promise<Blob>;
  },

  flushHistory: async (
    spaceId: string,
    options?: { pageId?: string },
  ): Promise<{ flushed: boolean; snapshot: ProjectSnapshotDetail | null }> => {
    return contractPostPath('/api/v1/spaces/{spaceId}/pages/history/flush', { spaceId: resolveSdkSpaceId(spaceId) } as never, { pageId: options?.pageId } as never, { params: { pageId: options?.pageId } });
  },
};
