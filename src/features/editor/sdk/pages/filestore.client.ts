/**
 * filestore.client.ts
 *
 * Filestore binary assets & linked files sub-API: stream URLs, multipart uploads,
 * deletion, and cross-project linked files.
 */

import { contractPostPath, contractDeletePath } from '@/shared/lib/contract-api';
import {
  PAGES_API_BASE,
  resolveFilestoreCollectionRoute,
} from './base';
import { structure } from './structure.client';
import { normalizeVirtualPath, parseVirtualFolderId } from '@/features/editor/domain/document/document-naming';
import { getSdkPageScopeState, resolveSdkSpaceId } from './scope-port';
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
    return await contractPostPath('/api/v1/spaces/{spaceId}/pages/files', { spaceId: resolveSdkSpaceId(projectIdOrPageId) } as never, formData as never, { params: { name, pageId } }) as FileMetadataDto;
  },

  delete: async (projectIdOrPageId: string, fileId: string, pageId?: string): Promise<void> => {
    await contractDeletePath('/api/v1/spaces/{spaceId}/pages/files/{fileId}', { spaceId: resolveSdkSpaceId(projectIdOrPageId), fileId } as never, undefined, { params: { pageId } });
  },

  importFromProject: async (
    projectIdOrPageId: string,
    payload: ImportFromProjectPayload,
  ): Promise<{ file: Record<string, unknown> }> => {
    return await contractPostPath('/api/v1/spaces/{spaceId}/pages/files/import-from-project', { spaceId: resolveSdkSpaceId(projectIdOrPageId) } as never, payload as never) as { file: Record<string, unknown> };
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
