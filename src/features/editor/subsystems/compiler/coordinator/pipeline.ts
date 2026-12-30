/**
 * compile-pipeline.ts
 *
 * Domain pipeline for client-side compilation orchestration:
 * - PDF decoding, base64 data URL handling, and blob conversion
 * - High-speed first page thumbnail generation via PDF.js canvas rendering
 * - Non-blocking dirty file assembly and in-flight compilation cancellation
 * - High precision forward and reverse SyncTeX mapping with O(log N) geometric pruning
 * - DOI and PDF metadata date extraction
 */

import {
  pagesService,
  type CompileLogMeta,
  type CompileOutcome,
  type CompileValidationIssue,
  type CompilerDiagnostic,
  type DiagnosticsSummary,
  type ForwardSyncResult,
} from '@/features/editor/core/sdk';
import { parseCompileErrors, type ParsedCompileError } from '@/features/editor/domain/latex/latex-structure';
import { sessionCoordinator } from '@/features/editor/core/coordinator/session.coordinator';
import { lruDocumentCache } from '@/features/editor/domain/document/lru-document-cache';
import { isAbortError } from '@/features/editor/domain/utils/type-guards';
import { logger } from '@/shared/lib/utils';
import { type SyncTeXMap } from '../synctex/synctex';
import {
  createPdfBlobAndUrl,
  type PdfBlobResult,
} from '../synctex/resolver';
import { buildCompileRequestPayload, generateFirstPageThumbnail } from './pdf-thumbnail';

// ── Compile Engine Execution Types ────────────────────────────────────────────

export type { CompilerDiagnostic, ForwardSyncResult };

export interface DirtyFileItem {
  fileId: string;
  id?: string;
  path?: string;
  content: string;
}

export interface CompileExecutionOptions {
  projectId: string;
  pageId?: string;
  content?: string;
  source?: string;
  files?: Record<string, string>;
  mainFile?: string;
  engine?: string;
  texLiveVersion?: string;
  draft?: boolean;
  useCache?: boolean;
  forceClean?: boolean;
  stopOnFirstError?: boolean;
  priority?: 'manual' | 'auto';
  timeoutMs?: number;
  signal?: AbortSignal;
  dirtyFiles?: DirtyFileItem[];
  onPhaseChange?: (phase: 'syncing' | 'compiling') => void;
  onThumbnailGenerated?: (dataUrl: string) => void;
}

export interface CompileExecutionResult {
  status?: 'success' | 'error' | 'aborted';
  outcome?: CompileOutcome;
  success: boolean;
  aborted?: boolean;
  pdfUrl?: string | null;
  pdfBlob?: Blob | null;
  rawLog?: string;
  logs?: string;
  logMeta?: CompileLogMeta;
  error?: string | null;
  errorCode?: string;
  statusCode?: number;
  errors?: ParsedCompileError[];
  diagnostics?: CompilerDiagnostic[];
  diagnosticsSummary?: DiagnosticsSummary;
  validationIssues?: CompileValidationIssue[];
  synctexData?: string | null;
  synctexPath?: string | null;
  synctexMap?: SyncTeXMap | null;
  synctexPromise?: Promise<SyncTeXMap | null>;
  compileDurationMs?: number | null;
  compiledAt?: Date | number | null;
  buildId?: string;
  cached?: boolean;
  flushedFileIds?: string[];
  flushErrors?: Array<{ fileId: string; error: unknown }>;
}

export interface CompilerPort {
  compile(opts: CompileExecutionOptions): Promise<CompileExecutionResult>;
  cancelInFlightCompile(projectId?: string): void;
  forceSync?(projectId: string): Promise<{ synced: string[] }>;
  resolveForwardRemote?(
    projectId: string,
    file: string,
    line: number,
    column?: number,
    pageId?: string,
    mainFile?: string,
  ): Promise<ForwardSyncResult | null>;
  resolveReverseRemote?(
    projectId: string,
    page: number,
    x: number,
    y: number,
    pageId?: string,
    mainFile?: string,
  ): Promise<{ sourcePath: string | null; line: number } | null>;
}

// Active compile controller for in-flight cancellation (debounce & anti-stacking)
let activeCompileController: AbortController | null = null;
let activeCompileTargetId: string | null = null;
let activeCancelPromise: Promise<unknown> | null = null;

function trackCancelCompile(targetId: string): void {
  const p = pagesService.compiler.cancelCompile(targetId).catch((err: unknown) => {
    logger.debug('[CompilePipeline] cancelCompile notice', { targetId, error: err });
  });
  const tracked = p.finally(() => {
    if (activeCancelPromise === tracked) activeCancelPromise = null;
  });
  activeCancelPromise = tracked;
}

// ── Deep Compile Pipeline ─────────────────────────────────────────────────────

export const CompilePipeline = {
  /**
   * Cancels any ongoing compilation request to free server resources.
   */
  cancelInFlightCompile(projectId?: string): void {
    const targetId = projectId || activeCompileTargetId;
    if (activeCompileController) {
      activeCompileController.abort();
      activeCompileController = null;
    }
    activeCompileTargetId = null;
    if (targetId) trackCancelCompile(targetId);
  },

  async compile(opts: CompileExecutionOptions): Promise<CompileExecutionResult> {
    const {
      projectId,
      pageId,
      mainFile,
      engine,
      draft,
      useCache,
      onPhaseChange,
      onThumbnailGenerated,
    } = opts;
    const dirtyFiles = opts.dirtyFiles ?? [];

    // 1. In-flight cancellation: Abort any previous compilation still running
    if (activeCompileController) {
      activeCompileController.abort();
      if (activeCompileTargetId) trackCancelCompile(activeCompileTargetId);
    }
    const controller = new AbortController();
    const forwardAbort = () => controller.abort();
    if (opts.signal) {
      if (opts.signal.aborted) controller.abort();
      else opts.signal.addEventListener('abort', forwardAbort, { once: true });
    }
    activeCompileController = controller;
    activeCompileTargetId = pageId || projectId || null;
    const currentSignal = controller.signal;

    // 2. Pre-compile dirty-file sync: await non-realtime dirty file flushes if not already flushed
    //    by FlushBarrier so POST /pages/compile never races against in-flight PUTs.
    const flushedFileIds: string[] = [];
    const flushErrors: Array<{ fileId: string; error: unknown }> = [];

    if (dirtyFiles.length > 0) {
      const flushTasks: Promise<unknown>[] = [];
      for (const { fileId } of dirtyFiles) {
        if (sessionCoordinator.isRealtimeConnected(fileId)) {
          flushedFileIds.push(fileId);
          continue;
        }
        // If sessionCoordinator already flushed this file (via FlushBarrier)
        // and its LRU model is now clean, skip redundant flush.
        if (!lruDocumentCache.isDirty(fileId)) {
          flushedFileIds.push(fileId);
          continue;
        }
        flushTasks.push(
          sessionCoordinator
            .flushFile(fileId)
            .then((ok) => {
              if (ok) {
                flushedFileIds.push(fileId);
              }
            })
            .catch((err: unknown) => {
              flushErrors.push({ fileId, error: err });
              logger.debug(`[CompilePipeline] Flush notice on ${fileId}`, { error: err });
            }),
        );
      }
      if (flushTasks.length > 0) {
        await Promise.allSettled(flushTasks);
      }
    }

    // 3. Compile: Enter compiling phase
    onPhaseChange?.('compiling');

    const payload = buildCompileRequestPayload({
      projectId,
      pageId,
      mainFile,
      source: opts.source,
      content: opts.content,
      files: opts.files,
      engine,
      texLiveVersion: opts.texLiveVersion,
      draft,
      useCache,
      forceClean: opts.forceClean,
      stopOnFirstError: opts.stopOnFirstError,
      priority: opts.priority,
      timeoutMs: opts.timeoutMs,
      dirtyFiles,
      flushedFileIds,
      flushErrors,
    });

    try {
      if (currentSignal.aborted) {
        logger.debug('[CompilePipeline] Compile request was aborted before execution.');
        return {
          status: 'aborted',
          success: false,
          aborted: true,
          error: 'Compilation superseded',
          logs: '',
          errors: [],
          flushedFileIds: [],
          flushErrors: [],
        };
      }

      if (activeCancelPromise) {
        await activeCancelPromise;
      }
      if (currentSignal.aborted) {
        logger.debug('[CompilePipeline] Compile request was aborted while awaiting previous cancel.');
        return {
          status: 'aborted',
          success: false,
          aborted: true,
          error: 'Compilation superseded',
          logs: '',
          errors: [],
          flushedFileIds: [],
          flushErrors: [],
        };
      }

      if (opts.forceClean) {
        const cleanTargetId = pageId || projectId;
        if (cleanTargetId) {
          await pagesService.compiler.cleanAuxFiles(cleanTargetId);
        }
      }

      const data = await pagesService.compiler.compile(payload, currentSignal);

      if (currentSignal.aborted || data?.outcome === 'terminated') {
        logger.debug('[CompilePipeline] Compile request aborted or superseded.');
        return {
          status: 'aborted',
          success: false,
          aborted: true,
          error: 'Compilation superseded',
          logs: '',
          errors: [],
          flushedFileIds: [],
          flushErrors: [],
        };
      }

      const rawPdf = data?.pdf;
      const hasInlinePdf = Boolean(rawPdf && typeof rawPdf === 'string' && rawPdf.trim().length > 0);
      const artifactUrl = data?.pdfArtifactUrl;

      let resolvedPdf: PdfBlobResult | null = null;
      if (hasInlinePdf) {
        resolvedPdf = createPdfBlobAndUrl(rawPdf);
      } else if (
        artifactUrl &&
        typeof pagesService.compiler.fetchArtifactBlob === 'function'
      ) {
        resolvedPdf = await pagesService.compiler.fetchArtifactBlob(artifactUrl, currentSignal, {
          spaceId: projectId,
        });
      }

      if (currentSignal.aborted) {
        if (resolvedPdf?.url?.startsWith('blob:') && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
          URL.revokeObjectURL(resolvedPdf.url);
        }
        logger.debug('[CompilePipeline] Compile request aborted during artifact fetch.');
        return {
          status: 'aborted',
          success: false,
          aborted: true,
          error: 'Compilation superseded',
          logs: '',
          errors: [],
          flushedFileIds: [],
          flushErrors: [],
        };
      }

      const isBuildSuccess = data?.success !== false;

      if (resolvedPdf?.url) {
        const url = resolvedPdf.url;
        const blob = resolvedPdf.blob;

        // SyncTeX resolution is authoritative on the backend (resolveForwardRemote / resolveReverseRemote).
        // Avoid browser-side gzip decompression and k-d tree parsing on the main thread.
        const initialSyncMap: SyncTeXMap | null = null;
        const synctexPromise = Promise.resolve<SyncTeXMap | null>(null);

        if (isBuildSuccess && blob && onThumbnailGenerated) {
          const runGen = () => {
            void generateFirstPageThumbnail(blob)
              .then((base64) => {
                if (base64) onThumbnailGenerated(base64);
              })
              .catch((thumbErr: unknown) => {
                logger.debug('[CompilePipeline] Thumbnail generation skipped', { error: thumbErr });
              });
          };
          if (typeof requestIdleCallback === 'function') {
            requestIdleCallback(runGen, { timeout: 2000 });
          } else {
            setTimeout(runGen, 150);
          }
        }

        if (!isBuildSuccess) {
          const log = data?.logs || data?.error || '';
          const parsedErrors = parseCompileErrors(log, data?.diagnostics);
          const partialOutcome: CompileOutcome =
            data?.outcome ||
            (opts.stopOnFirstError ? 'stopped-on-first-error' : 'failure');
          return {
            status: 'error',
            outcome: partialOutcome,
            success: false,
            pdfUrl: url,
            pdfBlob: blob || undefined,
            synctexMap: initialSyncMap,
            synctexPromise,
            error: data?.error || 'LaTeX compilation completed with errors',
            errorCode: data?.errorCode,
            statusCode: data?.statusCode,
            logs: log,
            logMeta: data.logMeta,
            errors: parsedErrors,
            diagnostics: data.diagnostics,
            diagnosticsSummary: data.diagnosticsSummary,
            validationIssues: data.validationIssues,
            flushedFileIds,
            flushErrors,
          };
        }

        return {
          status: 'success',
          outcome: data.outcome || 'success',
          success: true,
          pdfUrl: url,
          pdfBlob: blob || undefined,
          synctexMap: initialSyncMap,
          synctexPromise,
          logs: data.logs || '',
          logMeta: data.logMeta,
          compiledAt: new Date(),
          diagnostics: data.diagnostics,
          diagnosticsSummary: data.diagnosticsSummary,
          flushedFileIds,
          flushErrors,
        };
      }

      const log = data?.logs || data?.error || 'Compilation finished without generating a PDF.';
      const outcome: CompileOutcome =
        (data?.success === true ? 'failure' : data?.outcome) ||
        (opts.stopOnFirstError ? 'stopped-on-first-error' : 'failure');
      const isNonCodeOutcome =
        outcome === 'rate-limited' ||
        outcome === 'clsi-unavailable' ||
        outcome === 'validation-problems' ||
        outcome === 'offline-queued' ||
        outcome === 'code-check-blocked';
      const parsedErrors = isNonCodeOutcome
        ? []
        : parseCompileErrors(log, data?.diagnostics);

      return {
        status: 'error',
        outcome,
        success: false,
        error:
          data?.success === true
            ? 'Compiler reported success but the PDF artifact could not be loaded.'
            : data?.error || 'LaTeX compilation failed to produce a PDF.',
        errorCode: data?.errorCode,
        statusCode: data?.statusCode,
        logs: log,
        logMeta: data?.logMeta,
        errors: parsedErrors,
        diagnostics: isNonCodeOutcome ? [] : data?.diagnostics,
        diagnosticsSummary: data?.diagnosticsSummary,
        validationIssues: data?.validationIssues,
        flushedFileIds,
        flushErrors,
      };
    } catch (err: unknown) {
      const errStr = err instanceof Error ? err.message : String(err);
      const isCompileInProgress = /compile in progress/i.test(errStr);
      const isAborted = isAbortError(err) || currentSignal.aborted || isCompileInProgress;

      if (isAborted) {
        logger.debug('[CompilePipeline] Previous compile request aborted or coalesced.');
        return {
          status: 'aborted',
          outcome: 'terminated',
          success: false,
          aborted: true,
          error: isCompileInProgress ? 'Compile already in progress' : 'Compilation superseded',
          logs: '',
          errors: [],
          flushedFileIds: [],
          flushErrors: [],
        };
      }

      const isInfraError =
        /failed to fetch|network|econnrefused|503|service unavailable|clsi/i.test(
          errStr,
        );
      const parsedErrors = isInfraError ? [] : parseCompileErrors(errStr);

      return {
        status: 'error',
        outcome: isInfraError ? 'clsi-unavailable' : 'failure',
        success: false,
        error: errStr,
        logs: errStr,
        errors: parsedErrors,
        diagnostics: isInfraError ? [] : undefined,
        flushedFileIds,
        flushErrors,
      };
    } finally {
      opts.signal?.removeEventListener('abort', forwardAbort);
      if (activeCompileController === controller) {
        activeCompileController = null;
        activeCompileTargetId = null;
      }
    }
  },

  forceSync(projectId: string): Promise<{ synced: string[] }> {
    return pagesService.docs.syncIncremental(projectId, [], true);
  },

  /**
   * Remote forward SyncTeX resolution via Backend Single Source of Truth
   */
  async resolveForwardRemote(
    projectId: string,
    file: string,
    line: number,
    column: number = 0,
    pageId?: string,
    mainFile?: string,
  ): Promise<ForwardSyncResult | null> {
    try {
      const res = await pagesService.synctex.forwardSync({
        spaceId: projectId,
        ...(pageId ? { pageId } : {}),
        file,
        line,
        column,
        ...(mainFile ? { mainFile } : {}),
      });
      return res ?? null;
    } catch (err) {
      logger.debug('[CompilePipeline] Remote forward sync failed', { err });
      return null;
    }
  },

  /**
   * Remote reverse SyncTeX resolution via Backend Single Source of Truth
   */
  async resolveReverseRemote(
    projectId: string,
    page: number,
    x: number,
    y: number,
    pageId?: string,
    mainFile?: string,
  ): Promise<{ sourcePath: string | null; line: number } | null> {
    try {
      const res = await pagesService.synctex.reverseSync({
        spaceId: projectId,
        ...(pageId ? { pageId } : {}),
        page,
        x,
        y,
        ...(mainFile ? { mainFile } : {}),
      });
      if (res && res.line) {
        return { sourcePath: res.file || null, line: res.line };
      }
      return null;
    } catch (err) {
      logger.debug('[CompilePipeline] Remote reverse sync failed', { err });
      return null;
    }
  },
};
