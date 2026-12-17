/**
 * filestore.client.ts
 *
 * Filestore binary assets & linked files sub-API: stream URLs, multipart uploads,
 * deletion, and cross-project linked files.
 */

import {
  apiPost,
  apiDelete,
} from '@/shared/lib/api';
import {
  PAGES_API_BASE,
  resolveFilestoreCollectionRoute,
} from './base';
import { structure } from './structure.client';
import { normalizeVirtualPath, parseVirtualFolderId } from '@/features/editor/domain/document/document-naming';
import { getSdkPageScopeState } from './scope-port';
import type { FileMetadataDto, ImportFromProjectPayload } from './types/structure.types';
import type { EditorFileNode } from '@/features/editor/domain/types/file-node.types';

export type { FileMetadataDto, ImportFromProjectPayload };

function getStoreContext(): { spaceId?: string; rootPageId?: string } {
  const pageState = getSdkPageScopeState();
  return {
    spaceId: pageState?.spaceId || undefined,
    rootPageId: pageState?.rootPageId || pageState?.parentPageId || undefined,
  };
}

export const filestore = {
  getStreamUrl: (projectIdOrPageId: string, fileId: string, pageId?: string): string => {
    const { basePath, pageQuery } = resolveFilestoreCollectionRoute(
      PAGES_API_BASE,
      projectIdOrPageId,
      pageId,
      getStoreContext(),
    );
    return `${basePath}/${encodeURIComponent(fileId)}${pageQuery ? `?${pageQuery}` : ''}`;
  },

  upload: async (
    projectIdOrPageId: string,
    file: File | Blob,
    filename?: string,
    pageId?: string,
  ): Promise<FileMetadataDto> => {
    const name = filename || (file instanceof File ? file.name : 'unnamed.bin');
    const formData = new FormData();
    formData.append('file', file, name);
    const { basePath, pageQuery } = resolveFilestoreCollectionRoute(
      PAGES_API_BASE,
      projectIdOrPageId,
      pageId,
      getStoreContext(),
    );
    return await apiPost<FileMetadataDto>(
      `${basePath}?name=${encodeURIComponent(name)}${pageQuery ? `&${pageQuery}` : ''}`,
      formData,
    );
  },

  delete: async (projectIdOrPageId: string, fileId: string, pageId?: string): Promise<void> => {
    const { basePath, pageQuery } = resolveFilestoreCollectionRoute(
      PAGES_API_BASE,
      projectIdOrPageId,
      pageId,
      getStoreContext(),
    );
    const url = pageQuery
      ? `${basePath}/${encodeURIComponent(fileId)}?${pageQuery}`
      : `${basePath}/${encodeURIComponent(fileId)}`;
    return await apiDelete(url);
  },

  importFromProject: async (
    projectIdOrPageId: string,
    payload: ImportFromProjectPayload,
  ): Promise<{ file: Record<string, unknown> }> => {
    const targetSpace = projectIdOrPageId?.trim() || 'personal';
    return await apiPost<{ file: Record<string, unknown> }>(
      `${PAGES_API_BASE}/spaces/${encodeURIComponent(targetSpace)}/files/import-from-project`,
      payload,
    );
  },

  uploadPageFile: async (
    pageId: string,
    file: File,
    parentId?: string | null,
    onProgress?: (progress: number) => void,
    projectId?: string,
  ): Promise<EditorFileNode> => {
    const targetPageId = pageId || projectId || '';
    const storeSpaceId =
      getSdkPageScopeState()?.spaceId?.trim() || '';
    const resolvedSpaceId = projectId?.trim() || storeSpaceId || '';
    let effectiveName = file.name;
    if (parentId && !file.name.includes('/')) {
      const virtualFolder = parseVirtualFolderId(parentId);
      if (virtualFolder) {
        effectiveName = `${virtualFolder}/${file.name}`;
      } else if (targetPageId) {
        const folderNode = await structure.getNodeById(targetPageId, parentId).catch(() => null);
        const folderPath = normalizeVirtualPath(folderNode?.path || folderNode?.name || '');
        if (folderPath) {
          effectiveName = `${folderPath}/${file.name}`;
        }
      }
    }
    const uploaded = await filestore.upload(
      resolvedSpaceId || targetPageId,
      file,
      effectiveName,
      pageId || undefined,
    );
    onProgress?.(100);
    const id = uploaded.id || '';
    const filename = uploaded.name || uploaded.filename || effectiveName;
    const normalizedPath = normalizeVirtualPath(uploaded.path || filename) || filename;
    const itemSpaceId = uploaded.spaceId ?? resolvedSpaceId ?? uploaded.projectId ?? null;
    const itemPageId = uploaded.pageId ?? pageId ?? projectId ?? null;
    return {
      id,
      nodeId: uploaded.nodeId ?? id,
      spaceId: itemSpaceId,
      pageId: itemPageId,
      projectId: uploaded.projectId ?? resolvedSpaceId ?? pageId ?? null,
      filename,
      path: normalizedPath,
      size: uploaded.sizeBytes ?? file.size,
      mimeType: uploaded.mimeType || file.type,
      isFolder: false,
      nodeType: 'FILE',
      docId: uploaded.docId ?? null,
      fileId: uploaded.fileId ?? id,
      isRootDoc: false,
      parentId: parentId || null,
      url: filestore.getStreamUrl(
        itemSpaceId || targetPageId,
        id,
        itemPageId || undefined,
      ),
    };
  },
};
