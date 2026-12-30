/**
 * Low-level SHA-256 hashing, XHR upload transports, and payload parsers for Smart Upload Engine.
 */

import { API_BASE_URL } from '@/config/env';
import { getAuthToken, getEffectiveBaseUrl, isApiError } from '@/shared/lib/api';
import { sha256HexOfBlobStreaming } from '@/shared/lib/sha256-stream';
import {
  MAX_CLIENT_HASH_BYTES,
  SMALL_HASH_FASTPATH_BYTES,
  USER_ABORT_ERROR_MESSAGE,
  UploadHttpError,
  type SmartUploadOptions,
  type SmartUploadResult,
  type UploadCompletePayload,
} from './smart-upload-checkpoint';

export async function computeClientSha256Hex(
  blob: Blob,
  maxBytes = MAX_CLIENT_HASH_BYTES,
  signal?: AbortSignal,
): Promise<string | undefined> {
  if (blob.size <= 0 || blob.size > maxBytes) {
    return undefined;
  }
  if (typeof blob.arrayBuffer !== 'function') {
    return undefined;
  }
  try {
    if (blob.size > SMALL_HASH_FASTPATH_BYTES && typeof blob.slice === 'function') {
      return await sha256HexOfBlobStreaming(blob, signal);
    }

    const subtle =
      globalThis.crypto?.subtle ??
      (typeof window !== 'undefined' ? window.crypto?.subtle : undefined);
    if (!subtle) {
      return undefined;
    }
    const buffer = await blob.arrayBuffer();
    const hashBuffer = await subtle.digest('SHA-256', buffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return undefined;
  }
}

export function resolveApiEndpoint(path: string): string {
  if (path.startsWith('http://') || path.startsWith('https://')) {
    return path;
  }
  if (typeof window !== 'undefined') {
    return `${getEffectiveBaseUrl()}${path}`;
  }
  return `${API_BASE_URL}${path}`;
}

function resolveReturnUrl(
  rawUrl: string,
  customResolver?: (path: string | null | undefined) => string | null,
): string {
  if (!rawUrl) return '';
  if (customResolver) {
    return customResolver(rawUrl) || rawUrl;
  }
  if (rawUrl.startsWith('http://') || rawUrl.startsWith('https://')) {
    return rawUrl;
  }
  const normalized = rawUrl.startsWith('/') ? rawUrl : `/${rawUrl}`;
  return typeof window !== 'undefined' ? normalized : `${API_BASE_URL}${normalized}`;
}

export function unwrapPayload<T>(raw: unknown): T {
  if (raw && typeof raw === 'object' && 'data' in raw) {
    const dataVal = (raw as { data?: unknown }).data;
    if (dataVal !== undefined) {
      return dataVal as T;
    }
  }
  return raw as T;
}

export function extractHttpStatus(err: unknown): number {
  if (isApiError(err)) return err.statusCode;
  if (err instanceof UploadHttpError) return err.status;
  if (err && typeof err === 'object') {
    const obj = err as { status?: unknown; statusCode?: unknown };
    if (typeof obj.statusCode === 'number') return obj.statusCode;
    if (typeof obj.status === 'number') return obj.status;
  }
  return 0;
}

export function isAbortError(err: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) return true;
  if (err instanceof Error) {
    return (
      err.message === USER_ABORT_ERROR_MESSAGE ||
      err.name === 'AbortError' ||
      err.message.toLowerCase().includes('aborted')
    );
  }
  return false;
}

function parseErrorText(rawText: string, fallback: string): string {
  if (!rawText) return fallback;
  try {
    const errRes = JSON.parse(rawText) as Record<string, unknown> | string;
    if (typeof errRes === 'string') return errRes;
    if (errRes && typeof errRes === 'object') {
      if (errRes.message) {
        if (Array.isArray(errRes.message)) {
          return errRes.message
            .map((m: unknown) =>
              typeof m === 'object' && m !== null && 'message' in m
                ? String((m as { message?: unknown }).message ?? '')
                : typeof m === 'object' && m !== null
                  ? JSON.stringify(m)
                  : String(m),
            )
            .join(', ');
        }
        if (typeof errRes.message === 'object' && errRes.message !== null) {
          const mObj = errRes.message as Record<string, unknown>;
          return String(mObj.message || mObj.error || JSON.stringify(errRes.message));
        }
        return String(errRes.message);
      }
      if (errRes.error) {
        if (typeof errRes.error === 'object' && errRes.error !== null) {
          const eObj = errRes.error as Record<string, unknown>;
          return String(eObj.message || eObj.error || JSON.stringify(errRes.error));
        }
        return String(errRes.error);
      }
      if (errRes.detail) {
        return typeof errRes.detail === 'object'
          ? JSON.stringify(errRes.detail)
          : String(errRes.detail);
      }
    }
  } catch {
    return rawText.slice(0, 300);
  }
  return fallback;
}

export function normalizeCompletedResult(
  payload: UploadCompletePayload,
  fallbackFilename: string,
  fallbackSize: number,
  fallbackMimeType: string,
  deduplicated: boolean,
  resolveUrl?: (path: string | null | undefined) => string | null,
): SmartUploadResult {
  const rawUrl = payload.url || payload.file?.url || payload.path || '';
  const url = resolveReturnUrl(rawUrl, resolveUrl);
  const fileId = payload.fileId || payload.file?.id || payload.id || payload.blobId || '';
  return {
    fileId,
    blobId: payload.blobId || fileId || undefined,
    url,
    path: rawUrl || url,
    filename: payload.filename || fallbackFilename,
    size: payload.size ?? fallbackSize,
    mimeType: payload.mimeType || fallbackMimeType,
    deduplicated,
  };
}

export function xhrPutBinary(params: {
  url: string;
  body: Blob;
  contentType?: string;
  signal?: AbortSignal;
  onProgress?: (loadedBytes: number, totalBytes: number, percent: number) => void;
}): Promise<{ eTag: string }> {
  const { url, body, contentType, signal, onProgress } = params;
  const isRelativeLocal = url.startsWith('/');
  const targetUrl = isRelativeLocal ? resolveApiEndpoint(url) : url;

  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      return reject(new Error(USER_ABORT_ERROR_MESSAGE));
    }

    const xhr = new XMLHttpRequest();
    xhr.withCredentials = isRelativeLocal;

    if (onProgress) {
      xhr.upload.onprogress = (event) => {
        const total = event.lengthComputable && event.total > 0 ? event.total : body.size;
        const percent = total > 0 ? Math.min(100, Math.round((event.loaded / total) * 100)) : 100;
        onProgress(event.loaded, total, percent);
      };
    }

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        let eTag = (
          xhr.getResponseHeader('ETag') ||
          xhr.getResponseHeader('etag') ||
          ''
        ).replace(/^"|"$/g, '');

        if (!eTag && xhr.responseText) {
          let parsed: { eTag?: string } | null = null;
          try {
            parsed = unwrapPayload<{ eTag?: string }>(JSON.parse(xhr.responseText));
          } catch (_err) {
            // Non-JSON PUT response from R2/S3 is expected
          }
          if (parsed?.eTag) {
            eTag = String(parsed.eTag).replace(/^"|"$/g, '');
          }
        }
        resolve({ eTag });
      } else {
        const msg = parseErrorText(
          xhr.responseText,
          `Direct upload failed with status ${xhr.status}`,
        );
        reject(new UploadHttpError(msg, xhr.status));
      }
    };

    xhr.onerror = () => reject(new UploadHttpError('Network error during upload', 0, 'NETWORK_ERROR'));
    xhr.onabort = () => reject(new Error(USER_ABORT_ERROR_MESSAGE));

    if (signal) {
      signal.addEventListener('abort', () => xhr.abort(), { once: true });
    }

    xhr.open('PUT', targetUrl, true);
    if (contentType) {
      xhr.setRequestHeader('Content-Type', contentType);
    }
    xhr.send(body);
  });
}

export function uploadDirectMultipartForm(
  blob: Blob,
  filename: string,
  mimeType: string,
  options: SmartUploadOptions,
): Promise<SmartUploadResult> {
  const baseEndpoint =
    options.baseEndpoint && options.baseEndpoint !== '/api/v1/files'
      ? options.baseEndpoint.replace(/\/+$/, '')
      : options.spaceId
        ? `/api/v1/spaces/${encodeURIComponent(options.spaceId)}/files`
        : '/api/v1/files';
  const effectiveSpaceId = options.spaceId;

  return new Promise((resolve, reject) => {
    if (options.signal?.aborted) {
      return reject(new Error(USER_ABORT_ERROR_MESSAGE));
    }

    const formData = new FormData();
    formData.append('file', blob, filename);
    formData.append('fileName', filename);
    if (effectiveSpaceId) {
      formData.append('spaceId', effectiveSpaceId);
    }
    if (options.parentId) formData.append('parentId', options.parentId);
    if (options.extraFormFields) {
      for (const [k, v] of Object.entries(options.extraFormFields)) {
        formData.append(k, v);
      }
    }

    const xhr = new XMLHttpRequest();
    xhr.withCredentials = true;

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0 && options.onProgress) {
        options.onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const parsed = unwrapPayload<UploadCompletePayload>(JSON.parse(xhr.responseText));
          const rawUrl = parsed.url || parsed.file?.url || parsed.path || '';
          const url = resolveReturnUrl(rawUrl, options.resolveUrl);
          const fileId = parsed.fileId || parsed.file?.id || parsed.id || '';
          resolve({
            fileId,
            blobId: parsed.blobId || fileId || undefined,
            url,
            path: rawUrl || url,
            filename: parsed.filename || parsed.file?.filename || filename,
            size: parsed.size ?? parsed.file?.size ?? blob.size,
            mimeType: parsed.mimeType || mimeType,
            deduplicated: false,
          });
        } catch {
          reject(new Error('Failed to parse backend response'));
        }
      } else {
        const errorMsg = parseErrorText(xhr.responseText, `Upload failed with status ${xhr.status}`);
        reject(new UploadHttpError(errorMsg, xhr.status));
      }
    };

    xhr.onerror = () => reject(new UploadHttpError('Network error during upload', 0, 'NETWORK_ERROR'));
    xhr.onabort = () => reject(new Error(USER_ABORT_ERROR_MESSAGE));

    const directTargetUrl = options.directUploadEndpoint
      ? resolveApiEndpoint(options.directUploadEndpoint)
      : resolveApiEndpoint(`${baseEndpoint}/upload`);
    xhr.open('POST', directTargetUrl, true);
    const token = getAuthToken();
    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    }
    if (options.headers) {
      for (const [k, v] of Object.entries(options.headers)) {
        if (k.toLowerCase() === 'authorization' && token) continue;
        xhr.setRequestHeader(k, v);
      }
    }
    if (options.signal) {
      options.signal.addEventListener('abort', () => xhr.abort(), { once: true });
    }
    xhr.send(formData);
  });
}
