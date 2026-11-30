/**
 * pdf-thumbnail.ts
 *
 * Isolated first-page PDF.js canvas thumbnail renderer for `CompilePipeline`.
 */

import {
  DEFAULT_COMPILER_ENGINE,
} from '@/features/editor/domain/types/compiler.types';
import { lruDocumentCache } from '@/features/editor/domain/document/lru-document-cache';
import type { CompileLatexPayload } from '@/features/editor/sdk/pages.service';

export interface PayloadDirtyItem {
  readonly fileId: string;
  readonly path?: string;
  readonly content: string;
}

export function buildCompileRequestPayload(params: {
  projectId: string;
  pageId?: string;
  mainFile?: string;
  source?: string;
  content?: string;
  files?: Record<string, string>;
  engine?: string;
  texLiveVersion?: string;
  draft?: boolean;
  useCache?: boolean;
  forceClean?: boolean;
  stopOnFirstError?: boolean;
  priority?: 'manual' | 'auto';
  timeoutMs?: number;
  dirtyFiles: readonly PayloadDirtyItem[];
  flushedFileIds: readonly string[];
  flushErrors: ReadonlyArray<{ fileId: string; error: unknown }>;
}): CompileLatexPayload {
  const { projectId, pageId, mainFile, engine, draft, useCache, dirtyFiles, flushedFileIds, flushErrors } = params;
  const isPersistedProject = Boolean(projectId || pageId);

  if (isPersistedProject) {
    const failedFlushIds = new Set(flushErrors.map((e) => e.fileId));
    const flushedSet = new Set(flushedFileIds);
    const overlayFiles: Record<string, string> = {};

    for (const item of dirtyFiles) {
      const stillDirty =
        lruDocumentCache.isDirty(item.fileId) ||
        failedFlushIds.has(item.fileId) ||
        !flushedSet.has(item.fileId);
      if (!stillDirty) continue;
      const resolvedPath = item.path || lruDocumentCache.getModel(item.fileId)?.filePath;
      const latestContent = lruDocumentCache.getContent(item.fileId) ?? item.content;
      overlayFiles[resolvedPath || item.fileId] = latestContent;
    }

    for (const model of lruDocumentCache.getDirtyModels()) {
      const canonicalPath =
        model.filePath && model.filePath !== model.fileId ? model.filePath : undefined;
      if (canonicalPath && !(canonicalPath in overlayFiles)) {
        overlayFiles[canonicalPath] = model.content;
      } else if (!canonicalPath && !(model.fileId in overlayFiles) && Object.keys(overlayFiles).length === 0) {
        overlayFiles[model.fileId] = model.content;
      }
    }

    return {
      spaceId: projectId || pageId || undefined,
      pageId: pageId || undefined,
      mainFile: mainFile || undefined,
      files: Object.keys(overlayFiles).length > 0 ? overlayFiles : undefined,
      engine: engine ?? DEFAULT_COMPILER_ENGINE,
      texLiveVersion: params.texLiveVersion,
      draft: draft ?? false,
      useCache: useCache ?? true,
      forceClean: params.forceClean,
      stopOnFirstError: params.stopOnFirstError,
      ...(params.priority ? { priority: params.priority } : {}),
      responseMode: 'artifact',
      ...(params.timeoutMs ? { timeoutMs: params.timeoutMs } : {}),
    };
  }

  let sourceContent = params.source ?? params.content;
  const rawFilesMap: Record<string, string> = { ...(params.files || {}) };

  for (const item of dirtyFiles) {
    if (!sourceContent && (item.fileId === pageId || item.fileId === mainFile)) {
      sourceContent = item.content;
    }
    const resolvedPath = item.path || lruDocumentCache.getModel(item.fileId)?.filePath;
    if (resolvedPath) {
      rawFilesMap[resolvedPath] = item.content;
    } else if (!(item.fileId in rawFilesMap) && Object.keys(rawFilesMap).length === 0) {
      rawFilesMap[item.fileId] = item.content;
    }
  }

  const filesMap: Record<string, string> = {};
  const rawEntries = Object.entries(rawFilesMap);
  const hasCanonicalPaths = rawEntries.some(([k]) => k.includes('.') || k.includes('/'));
  for (const [key, val] of rawEntries) {
    const isUuidLike =
      !key.includes('.') &&
      !key.includes('/') &&
      (/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(key) ||
        dirtyFiles.some((d) => d.fileId === key && (d.path || lruDocumentCache.getModel(d.fileId)?.filePath)));
    if (hasCanonicalPaths && isUuidLike && key !== mainFile) continue;
    filesMap[key] = val;
  }

  return {
    spaceId: projectId || undefined,
    pageId: pageId || undefined,
    mainFile: mainFile || undefined,
    source: sourceContent || undefined,
    files: Object.keys(filesMap).length > 0 ? filesMap : undefined,
    engine: engine ?? DEFAULT_COMPILER_ENGINE,
    texLiveVersion: params.texLiveVersion,
    draft: draft ?? false,
    useCache: useCache ?? true,
    forceClean: params.forceClean,
    stopOnFirstError: params.stopOnFirstError,
    ...(params.priority ? { priority: params.priority } : {}),
    responseMode: 'inline',
    ...(params.timeoutMs ? { timeoutMs: params.timeoutMs } : {}),
  };
}

export async function generateFirstPageThumbnail(pdfBlob: Blob): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  let loadingOp: ReturnType<(typeof import('react-pdf'))['pdfjs']['getDocument']> | null = null;
  let pdf: import('pdfjs-dist').PDFDocumentProxy | null = null;
  let page: import('pdfjs-dist').PDFPageProxy | null = null;
  let canvas: HTMLCanvasElement | null = null;
  try {
    const { setupPdfWorker } = await import('@/shared/lib/pdfjs-worker');
    setupPdfWorker();
    const { pdfjs } = await import('react-pdf');
    const arrayBuffer = await pdfBlob.arrayBuffer();
    loadingOp = pdfjs.getDocument({
      data: new Uint8Array(arrayBuffer),
    });
    pdf = await loadingOp.promise;
    page = await pdf.getPage(1);
    const viewport = page.getViewport({ scale: 0.6 });
    canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    return dataUrl.split(',')[1] ?? null;
  } catch (_err) {
    return null;
  } finally {
    if (page) {
      try {
        page.cleanup();
      } catch (_err) {
        // Ignore page cleanup error during worker shutdown
      }
    }
    if (pdf) {
      try {
        await pdf.cleanup();
      } catch (_err) {
        // Ignore document cleanup error during worker shutdown
      }
      try {
        await pdf.destroy();
      } catch (_err) {
        // Ignore document destroy error during worker shutdown
      }
    }
    if (loadingOp) {
      try {
        await loadingOp.destroy();
      } catch (_err) {
        // Ignore loading task destroy error during worker shutdown
      }
    }
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
  }
}
