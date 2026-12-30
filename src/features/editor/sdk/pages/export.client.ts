/**
 * export.client.ts
 *
 * Canonical 1:1 HTTP client for Backend `ExportImportController` (space-scoped routes).
 */

import { contractGetPath, contractPostPath } from '@/shared/lib/contract-api';
import { resolveSdkSpaceId } from './scope-port';
import type {
  DocumentExportFormat,
  ExportFileResult,
  ExportZipQuery,
  ImportFromUrlInput,
  ImportFromUrlResult,
  ImportZipResult,
} from './types';

function toFileFormData(file: File | Blob): FormData {
  const formData = new FormData();
  formData.append('file', file);
  return formData;
}

export const exportDocs = {
  exportZip: async (
    spaceId: string,
    query: ExportZipQuery = {},
  ): Promise<Blob> => {
    const cleanPageId = query.pageId?.trim();
    const targetSpaceId = spaceId || cleanPageId || '';
    return contractGetPath('/api/v1/spaces/{spaceId}/pages/export/zip', { spaceId: resolveSdkSpaceId(targetSpaceId) } as never, { params: query as Record<string, string | number | boolean | undefined>, responseType: 'blob' }) as Promise<Blob>;
  },

  importZip: async (
    spaceId: string,
    file: File | Blob,
    options?: { preferredRootDoc?: string; pageId?: string },
  ): Promise<ImportZipResult> => {
    const params = {
      ...(options?.preferredRootDoc ? { preferredRootDoc: options.preferredRootDoc } : {}),
      ...(options?.pageId ? { pageId: options.pageId } : {}),
    };
    return contractPostPath(
      '/api/v1/spaces/{spaceId}/pages/import/zip',
      { spaceId: resolveSdkSpaceId(spaceId) } as never,
      toFileFormData(file) as never,
      Object.keys(params).length > 0 ? { params } : undefined,
    ) as Promise<ImportZipResult>;
  },

  importFromUrl: async (
    spaceId: string,
    input: ImportFromUrlInput,
  ): Promise<ImportFromUrlResult> => {
    const cleanPageId = input.pageId?.trim();
    return contractPostPath('/api/v1/spaces/{spaceId}/pages/import/url', { spaceId: resolveSdkSpaceId(spaceId) } as never, {
        url: input.url.trim(),
        ...(input.filename?.trim() ? { filename: input.filename.trim() } : {}),
        ...(cleanPageId ? { pageId: cleanPageId } : {}),
      } as never) as Promise<ImportFromUrlResult>;
  },

  convertDocument: async (
    spaceId: string,
    file: File | Blob,
    options?: { format?: 'docx' | 'md'; pageId?: string },
  ): Promise<ImportZipResult> => {
    const params = {
      ...(options?.format ? { format: options.format } : {}),
      ...(options?.pageId ? { pageId: options.pageId } : {}),
    };
    return contractPostPath(
      '/api/v1/spaces/{spaceId}/pages/import/convert',
      { spaceId: resolveSdkSpaceId(spaceId) } as never,
      toFileFormData(file) as never,
      Object.keys(params).length > 0 ? { params } : undefined,
    ) as Promise<ImportZipResult>;
  },

  exportDocument: (
    docId: string,
    format: DocumentExportFormat,
    includeChildren = true,
    spaceId?: string,
  ): Promise<ExportFileResult> =>
    contractPostPath('/api/v1/spaces/{spaceId}/pages/docs/{pageId}/export', { spaceId: resolveSdkSpaceId(spaceId), pageId: docId } as never, { format, includeChildren } as never) as Promise<ExportFileResult>,
};
