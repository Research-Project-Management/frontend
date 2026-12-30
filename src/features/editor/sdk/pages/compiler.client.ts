/**
 * compiler.client.ts
 *
 * Compilation & SyncTeX sub-APIs: LaTeX compile, preview compile, word count,
 * aux artifacts, clean aux, and forward/reverse SyncTeX mapping.
 */

import { contractDeletePath, contractGetPath, contractPostPath } from '@/shared/lib/contract-api';
import { rawFetch } from '@/shared/lib/api';
import { isApiError } from '@/shared/types/api.types';
import { PAGES_API_BASE, getPagesBaseUrl } from './base';
import { resolveSdkSpaceId } from './scope-port';
import {
  DEFAULT_COMPILER_ENGINE,
  type CompilerEngine,
} from '@/features/editor/domain/types/compiler.types';
import {
  getErrorMessage,
  isAbortError,
} from '@/features/editor/domain/utils/type-guards';
import type {
  CompileLatexPayload,
  CompileLatexResponse,
  CompileOutcome,
  WordCountResponse,
  PreviewCompileResult,
  AuxFileItem,
  ForwardSyncPayload,
  ForwardSyncResult,
  ReverseSyncPayload,
  ReverseSyncResult,
} from './types/compiler.types';

const CLSI_API_BASE = `${PAGES_API_BASE}/clsi`;

function getClsiBaseUrl(): string {
  return `${getPagesBaseUrl().replace(/\/+$/, '')}/clsi`;
}

function resolveArtifactRequestUrl(
  artifactUrlOrPath: string,
  spaceId?: string,
): string {
  const trimmed = artifactUrlOrPath.trim();
  const normalizeLegacyPageArtifactPath = (value: string): string => {
    if (!spaceId) return value;
    return value.replace(
      /\/api\/v1\/pages\/clsi\/pages\/([^/]+)\/artifacts(?=\/|\?|$)/,
      `/api/v1/pages/clsi/spaces/${encodeURIComponent(spaceId)}/pages/$1/artifacts`,
    );
  };

  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return normalizeLegacyPageArtifactPath(trimmed);
  }
  const pagesBase = getPagesBaseUrl().replace(/\/+$/, '');
  if (trimmed.startsWith('/api/v1/pages')) {
    return `${pagesBase}${normalizeLegacyPageArtifactPath(trimmed).slice('/api/v1/pages'.length)}`;
  }
  return `${pagesBase}/${trimmed.replace(/^\/+/, '')}`;
}

export const compiler = {
  compile: async (payload: CompileLatexPayload, signal?: AbortSignal): Promise<CompileLatexResponse> => {
    const effectiveSignal = signal || payload.signal;
    const { signal: _unused, ...body } = payload;
    const resolvedSpaceId = resolveSdkSpaceId(payload.spaceId);
    const requestBody = { ...body, spaceId: resolvedSpaceId };
    // Let the server enforce its authoritative tier cap; only give the client HTTP layer
    // enough headroom (+10s) so server-side timeout diagnostics arrive cleanly instead of AbortError.
    const defaultClientHttpTimeout = body.syntaxOnly
      ? 30000
      : body.priority === 'auto'
        ? 40000
        : body.draft
          ? 55000
          : 105000;
    const clientHttpTimeout =
      typeof body.timeoutMs === 'number'
        ? body.timeoutMs + 10000
        : defaultClientHttpTimeout;
    if (effectiveSignal?.aborted) {
      const abortErr = new Error('Compilation superseded');
      abortErr.name = 'AbortError';
      throw abortErr;
    }

    try {
      return await contractPostPath('/api/v1/pages/clsi/spaces/{spaceId}/pages/compile', { spaceId: resolvedSpaceId } as never, requestBody as never, {
          signal: effectiveSignal,
          timeout: clientHttpTimeout,
          silent: true,
        }) as CompileLatexResponse;
    } catch (err: unknown) {
      const errMsg = getErrorMessage(err);
      const isClientAborted =
        Boolean(effectiveSignal?.aborted) ||
        isAbortError(err) ||
        errMsg.toLowerCase().includes('aborted');
      const isServerSuperseded =
        isApiError(err) &&
        err.statusCode === 409 &&
        (['COMPILE_SUPERSEDED', 'COMPILE_ABORTED', 'PROJECT_LOCK_ABORTED'].includes(err.code ?? '') ||
          /superseded|cancelled/i.test(err.message));

      if (isClientAborted || isServerSuperseded) {
        const abortErr = err instanceof Error ? err : new Error('Compilation superseded');
        abortErr.name = 'AbortError';
        throw abortErr;
      }

      const errorMessage =
        err instanceof Error && err.message ? err.message : 'Failed to reach compiler service';

      if (isApiError(err)) {
        const outcome: CompileOutcome =
          err.statusCode === 429 ||
          err.code === 'COMPILE_RATE_LIMITED' ||
          err.code === 'AUTO_COMPILE_SHED' ||
          err.code === 'RATE_LIMIT_EXCEEDED'
            ? 'rate-limited'
            : err.statusCode === 504 || err.code === 'COMPILE_QUEUE_TIMEOUT'
              ? 'timedout'
              : err.statusCode === 503 ||
                  err.statusCode >= 500 ||
                  err.statusCode === 0 ||
                  err.code === 'PROJECT_LOCK_TIMEOUT'
                ? 'clsi-unavailable'
                : 'validation-problems';

        return {
          success: false,
          outcome,
          statusCode: err.statusCode,
          errorCode: err.code,
          pdf: '',
          logs: errorMessage,
          error: errorMessage,
        };
      }

      return {
        success: false,
        outcome: 'clsi-unavailable',
        pdf: '',
        logs: errorMessage,
        error: errorMessage,
      };
    }
  },

  wordCount: async (
    source?: string,
    projectId?: string,
    options?: {
      includeBib?: boolean;
      filename?: string;
      files?: Record<string, string>;
      pageId?: string;
    },
  ): Promise<WordCountResponse> => {
    const resolvedSpaceId = resolveSdkSpaceId(projectId);
    return await contractPostPath('/api/v1/pages/clsi/spaces/{spaceId}/pages/word-count', { spaceId: resolvedSpaceId } as never, {
        ...(source !== undefined ? { source } : {}),
        spaceId: resolvedSpaceId,
        ...(options?.pageId ? { pageId: options.pageId } : {}),
        ...(options?.includeBib !== undefined
          ? { includeBib: options.includeBib }
          : {}),
        ...(options?.filename ? { filename: options.filename } : {}),
        ...(options?.files ? { files: options.files } : {}),
      } as never, { silent: true }) as WordCountResponse;
  },

  preview: async (opts: {
    baseContent?: string;
    suggestion?: string;
    sessionId?: string;
    code?: string;
    engine?: CompilerEngine;
  }): Promise<PreviewCompileResult> => {
    const source = opts.code || opts.suggestion || opts.baseContent || '';
    const engine = opts.engine || DEFAULT_COMPILER_ENGINE;

    try {
      const res = await contractPostPath('/api/v1/pages/clsi/spaces/{spaceId}/pages/compile', { spaceId: resolveSdkSpaceId() } as never, {
          // The route scope is authoritative. A synthetic `preview` space makes
          // the payload disagree with the authenticated route and is rejected by
          // the backend scope guard. Inline preview source is already isolated by
          // the request payload, so it must use the same canonical space as URL.
          spaceId: resolveSdkSpaceId(),
          mainFile: 'preview.tex',
          engine,
          source,
          draft: true,
          useCache: false,
        } as never) as { pdf?: string; logs?: string; synctex?: string; error?: string };

      return {
        success: Boolean(res.pdf),
        pdf: res.pdf,
        pdfUrl: res.pdf,
        log: res.logs || '',
        error: res.error,
      };
    } catch (err: unknown) {
      const msg = getErrorMessage(err);
      return {
        success: false,
        pdf: '',
        pdfUrl: '',
        log: msg || String(err),
        error: msg || 'Preview compile failed',
      };
    }
  },

  listAuxFiles: async (
    pageId: string,
    _options?: { isPageScoped?: boolean },
  ): Promise<AuxFileItem[]> => {
    if (!pageId) return [];
    try {
      const data = await contractGetPath('/api/v1/pages/clsi/spaces/{spaceId}/pages/{pageId}/artifacts', { spaceId: resolveSdkSpaceId(), pageId } as never, { silent: true }) as {
        files?: AuxFileItem[];
        data?: { files?: AuxFileItem[]; data?: { files?: AuxFileItem[] } };
      };
      const files = data?.files ?? data?.data?.files ?? data?.data?.data?.files;
      return Array.isArray(files) ? files : [];
    } catch {
      return [];
    }
  },

  downloadAuxFileUrl: (
    pageId: string,
    filename: string,
    _options?: { isPageScoped?: boolean },
  ): string => {
    return `${CLSI_API_BASE}/spaces/${encodeURIComponent(resolveSdkSpaceId())}/pages/${encodeURIComponent(pageId)}/artifacts/${encodeURIComponent(filename)}`;
  },

  fetchArtifactBlob: async (
    artifactUrlOrPath: string,
    signal?: AbortSignal,
    options?: { spaceId?: string },
  ): Promise<{ url: string; blob: Blob } | null> => {
    if (!artifactUrlOrPath?.trim()) return null;
    try {
      const scopedArtifactUrl = options?.spaceId
        ? `${artifactUrlOrPath}${artifactUrlOrPath.includes('?') ? '&' : '?'}spaceId=${encodeURIComponent(options.spaceId)}`
        : artifactUrlOrPath;
      const res = await rawFetch(
        resolveArtifactRequestUrl(scopedArtifactUrl, options?.spaceId),
        'GET',
        undefined,
        { silent: true, signal },
      );
      if (!res.ok) return null;
      const rawBlob = await res.blob();
      if (!rawBlob) return null;
      const pathOnly = scopedArtifactUrl.split('?')[0].toLowerCase();
      if (pathOnly.endsWith('.pdf') && rawBlob.size === 0) return null;
      const typedBlob =
        rawBlob.type === 'application/pdf' || !pathOnly.endsWith('.pdf')
          ? rawBlob
          : new Blob([rawBlob], { type: 'application/pdf' });
      return { url: URL.createObjectURL(typedBlob), blob: typedBlob };
    } catch (err: unknown) {
      if (signal?.aborted || isAbortError(err)) {
        throw err;
      }
      return null;
    }
  },

  fetchArtifactBlobUrl: async (
    pageId: string,
    filename = 'output.pdf',
    _options?: { isPageScoped?: boolean },
  ): Promise<string | null> => {
    if (!pageId) return null;
    try {
      const res = await rawFetch(
        `${getClsiBaseUrl()}/spaces/${encodeURIComponent(resolveSdkSpaceId())}/pages/${encodeURIComponent(pageId)}/artifacts/${encodeURIComponent(filename)}`,
        'GET',
        undefined,
        { silent: true },
      );
      if (!res.ok) return null;
      const rawBlob = await res.blob();
      if (!rawBlob || rawBlob.size === 0) return null;
      const typedBlob =
        rawBlob.type === 'application/pdf' || !filename.endsWith('.pdf')
          ? rawBlob
          : new Blob([rawBlob], { type: 'application/pdf' });
      return URL.createObjectURL(typedBlob);
    } catch {
      return null;
    }
  },

  downloadAllArtifactsZipUrl: (
    pageId: string,
    _options?: { isPageScoped?: boolean },
  ): string => {
    return `${CLSI_API_BASE}/spaces/${encodeURIComponent(resolveSdkSpaceId())}/pages/${encodeURIComponent(pageId)}/artifacts/archive`;
  },

  cancelCompile: async (
    pageId: string,
    _options?: { isPageScoped?: boolean },
  ): Promise<{ success: boolean; cancelled: boolean }> => {
    try {
      return await contractDeletePath('/api/v1/pages/clsi/spaces/{spaceId}/pages/{pageId}/compile', { spaceId: resolveSdkSpaceId(), pageId } as never) as { success: boolean; cancelled: boolean };
    } catch {
      return { success: false, cancelled: false };
    }
  },

  cleanAuxFiles: async (
    pageId: string,
    _options?: { isPageScoped?: boolean },
  ): Promise<{ success: boolean }> => {
    if (!pageId) return { success: false };
    try {
      return await contractDeletePath('/api/v1/pages/clsi/spaces/{spaceId}/pages/{pageId}/artifacts', { spaceId: resolveSdkSpaceId(), pageId } as never) as { success: boolean };
    } catch {
      return { success: false };
    }
  },

  getStatus: async (): Promise<{
    status: string;
    compilers?: Record<string, unknown>;
    engines?: string[];
    offline?: boolean;
  }> => {
    try {
      return await contractGetPath('/api/v1/pages/clsi/status', {}) as {
        status: string;
        compilers?: Record<string, unknown>;
        engines?: string[];
        offline?: boolean;
      };
    } catch {
      return { status: 'degraded', engines: ['pdflatex', 'xelatex', 'lualatex', 'latex'], offline: true };
    }
  },
};

export const synctex = {
  forwardSync: async (payload: ForwardSyncPayload): Promise<ForwardSyncResult | null> => {
    const res = await contractPostPath('/api/v1/pages/clsi/spaces/{spaceId}/pages/synctex/forward', { spaceId: resolveSdkSpaceId(payload.spaceId) } as never, payload as never) as {
      success?: boolean;
      result?: {
        page?: number;
        x?: number;
        y?: number;
        w?: number;
        h?: number;
        width?: number;
        height?: number;
      };
    };
    if (res?.success && res?.result) {
      return {
        page: res.result.page ?? 1,
        x: res.result.x ?? 72,
        y: res.result.y ?? 72,
        w: res.result.w ?? res.result.width ?? 450,
        h: res.result.h ?? res.result.height ?? 14,
      };
    }
    return null;
  },

  reverseSync: async (payload: ReverseSyncPayload): Promise<ReverseSyncResult | null> => {
    const res = await contractPostPath('/api/v1/pages/clsi/spaces/{spaceId}/pages/synctex/reverse', { spaceId: resolveSdkSpaceId(payload.spaceId) } as never, payload as never) as {
      success?: boolean;
      result?: {
        file?: string;
        line?: number;
        column?: number;
      };
    };
    if (res?.success && res?.result) {
      return {
        file: res.result.file ?? '',
        line: res.result.line ?? 1,
        column: res.result.column ?? 0,
      };
    }
    return null;
  },
};

export const listAuxFiles = (
  pageOrProjectId: string,
  options?: { isPageScoped?: boolean },
) => compiler.listAuxFiles(pageOrProjectId, options);

export const downloadAuxFileUrl = (
  pageOrProjectId: string,
  filename: string,
  options?: { isPageScoped?: boolean },
) => compiler.downloadAuxFileUrl(pageOrProjectId, filename, options);

export const downloadAllArtifactsZipUrl = (
  pageOrProjectId: string,
  options?: { isPageScoped?: boolean },
) => compiler.downloadAllArtifactsZipUrl(pageOrProjectId, options);

export const fetchArtifactBlob = (
  artifactUrlOrPath: string,
  signal?: AbortSignal,
  options?: { spaceId?: string },
) => compiler.fetchArtifactBlob(artifactUrlOrPath, signal, options);

export const fetchWordCount = async (
  source: string,
  projectId?: string,
  options?: {
    includeBib?: boolean;
    filename?: string;
    files?: Record<string, string>;
  },
) => {
  return await compiler.wordCount(source, projectId, options);
};
