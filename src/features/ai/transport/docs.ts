import { contractDeletePath, contractGetPath, contractPostPath } from '@/shared/lib/contract-api';
import { getAuthToken, getEffectiveBaseUrl } from '@/shared/lib/api';
import type { DocumentItem, KnowledgeQuotaSummary } from '../types/session';
import { normalizeSpaceId } from './flux';

export interface UploadDocumentProgress {
  loaded: number;
  total: number;
  percent: number;
  stage: 'uploading' | 'processing';
}

export interface UploadDocumentOptions {
  chatId?: string | null;
  promoteToKb?: boolean;
}

export interface UploadDocumentResponse {
  id: string;
  fileId?: string;
  kbIndexed?: boolean;
  kind?: 'document' | 'image';
  name: string;
  size: number;
}

export function uploadDocument(
  spaceId: string | null | undefined,
  file: File,
  onProgress?: (progress: UploadDocumentProgress) => void,
  options?: UploadDocumentOptions,
): Promise<UploadDocumentResponse> {
  return new Promise((resolve, reject) => {
    const formData = new FormData();
    formData.append('file', file);
    const cleanSpaceId = normalizeSpaceId(spaceId);
    if (cleanSpaceId) {
      formData.append('spaceId', cleanSpaceId);
    }
    if (options?.chatId) {
      formData.append('chatId', options.chatId);
    }
    if (options?.promoteToKb !== undefined) {
      formData.append('promoteToKb', String(options.promoteToKb));
    }

    const xhr = new XMLHttpRequest();
    const url = `${getEffectiveBaseUrl()}/api/v1/ai/documents/upload`;

    xhr.open('POST', url);
    xhr.withCredentials = true;

    const token = getAuthToken();
    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    }

    xhr.upload.addEventListener('progress', (e) => {
      if (e.lengthComputable && e.total > 0) {
        const percent = Math.min(99, Math.round((e.loaded / e.total) * 100));
        onProgress?.({
          loaded: e.loaded,
          total: e.total,
          percent,
          stage: 'uploading',
        });
      }
    });

    xhr.upload.addEventListener('load', () => {
      onProgress?.({
        loaded: file.size,
        total: file.size,
        percent: 100,
        stage: 'processing',
      });
    });

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const json = JSON.parse(xhr.responseText) as {
            data?: {
              id: string;
              file_id?: string;
              kb_indexed?: boolean;
              kind?: 'document' | 'image';
              name: string;
              size: number;
            };
            id?: string;
            file_id?: string;
            kb_indexed?: boolean;
            kind?: 'document' | 'image';
            name?: string;
            size?: number;
          };
          const payload = json?.data || json;
          resolve({
            id: payload.id || '',
            fileId: payload.file_id,
            kbIndexed: payload.kb_indexed,
            kind: payload.kind,
            name: payload.name || file.name,
            size: payload.size ?? file.size,
          });
        } catch (err) {
          reject(
            err instanceof Error
              ? err
              : new Error('Invalid response from server'),
          );
        }
      } else {
        try {
          const errJson = JSON.parse(xhr.responseText) as { message?: string };
          reject(
            new Error(errJson?.message || `Upload failed with status ${xhr.status}`),
          );
        } catch (err) {
          reject(
            new Error(
              err instanceof Error
                ? `Failed to upload document: ${xhr.status} (${err.message})`
                : `Failed to upload document: ${xhr.status}`,
            ),
          );
        }
      }
    };

    xhr.onerror = () => reject(new Error('Network error during upload'));
    xhr.ontimeout = () => reject(new Error('Upload timed out'));

    xhr.send(formData);
  });
}

export async function fetchKnowledgeQuota(
  spaceId?: string | null,
): Promise<KnowledgeQuotaSummary> {
  const cleanId = normalizeSpaceId(spaceId);
  return contractGetPath('/api/v1/ai/documents/quota', {}, { params: { spaceId: cleanId } }) as Promise<KnowledgeQuotaSummary>;
}

export async function promoteDocumentToKb(
  docId: string,
  spaceId?: string | null,
): Promise<DocumentItem> {
  const cleanId = normalizeSpaceId(spaceId);
  return contractPostPath('/api/v1/ai/documents/{docId}/index', { docId } as never, undefined, { params: { spaceId: cleanId } }) as Promise<DocumentItem>;
}

export async function removeDocumentFromKb(
  docId: string,
  spaceId?: string | null,
): Promise<DocumentItem> {
  const cleanId = normalizeSpaceId(spaceId);
  return contractDeletePath('/api/v1/ai/documents/{docId}/index', { docId } as never, undefined, { params: { spaceId: cleanId } }) as Promise<DocumentItem>;
}

export async function fetchDocuments(
  spaceId?: string | null,
): Promise<DocumentItem[]> {
  const cleanId = normalizeSpaceId(spaceId);
  const res = await contractGetPath('/api/v1/ai/documents', {}, { params: { spaceId: cleanId } }) as DocumentItem[] | { documents?: DocumentItem[] };
  if (Array.isArray(res)) return res;
  return res?.documents ?? [];
}

export async function fetchDocumentContent(
  docId: string,
  spaceId?: string | null,
): Promise<{ text: string }> {
  const cleanId = normalizeSpaceId(spaceId);
  const data = await contractGetPath('/api/v1/ai/documents/{docId}/content', { docId } as never, { params: { spaceId: cleanId } }) as string | { text?: string; content?: string };

  const contentStr =
    typeof data === 'string' ? data : (data?.text ?? data?.content ?? '');

  return { text: contentStr };
}

export async function deleteDocument(
  docId: string,
  spaceId?: string | null,
): Promise<boolean> {
  const cleanId = normalizeSpaceId(spaceId);
  await contractDeletePath('/api/v1/ai/documents/{docId}', { docId } as never, undefined, { params: { spaceId: cleanId } });
  return true;
}
