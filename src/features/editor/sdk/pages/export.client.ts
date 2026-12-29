/**
 * export.client.ts
 *
 * Canonical 1:1 HTTP client for Backend `ExportImportController` (`api/v1/pages`).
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

function buildQuery(
  entries: Record<string, string | number | boolean | undefined>,
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(entries)) {
    if (value === undefined) continue;
    const str = typeof value === 'boolean' ? String(value) : String(value).trim();
    if (str) params.set(key, str);
  }
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

function toFileFormData(file: File | Blob): FormData {
  const formData = new FormData();
  formData.append('file', file);
  return formData;
}

async function parseErrorMessage(res: Response, fallbackPrefix: string): Promise<string> {
  const errBody: unknown = await res.json().catch(() => null);
  if (errBody && typeof errBody === 'object' && 'message' in errBody) {
    if (Array.isArray(errBody.message)) {
      const joined = errBody.message.filter((m): m is string => typeof m === 'string').join(', ');
      if (joined) return joined;
    } else if (typeof errBody.message === 'string' && errBody.message) {
      return errBody.message;
    }
  }
  return `${fallbackPrefix}: ${res.statusText || `HTTP ${res.status}`}`;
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
  ): Promise<ExportFileResult> =>
    contractPostPath('/api/v1/spaces/{spaceId}/pages/docs/{pageId}/export', { spaceId: resolveSdkSpaceId(), pageId: docId } as never, { format, includeChildren } as never) as Promise<ExportFileResult>,
};
