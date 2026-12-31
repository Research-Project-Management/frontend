/**
 * compiler.coordinator.ts — Headless Compiler & SyncTeX Lifecycle Coordinator (Deep Module).
 */
import { synctexMapRegistry } from '@/features/editor/core/store/synctex-map.registry';
import { logger } from '@/shared/lib/logger';
import { CompilePipeline, type CompilerDiagnostic, type CompilerPort } from './pipeline';
import { DEFAULT_COMPILER_ENGINE } from '@/features/editor/domain/types/compiler.types';
import { createFlushFailureReport, executeFlushBarrier } from './flush-barrier';
import { resolveForwardDetail, resolveForward, resolveReverse, type SyncTeXMap } from '../synctex/synctex';
import { lruDocumentCache } from '@/features/editor/domain/document/lru-document-cache';
import {
  diagnosticsCoordinator, type IndexedDiagnosticItem, type FileDiagnosticsSummary,
} from '@/features/editor/core/diagnostics';
import { hasHardSyntaxErrors } from '@/features/editor/subsystems/diagnostics';
import { editorCommandBus } from '@/features/editor/core/bus/command-bus';
import {
  getActiveEditorContent, getActiveEditorEngine, getActivePdfViewer, getAllRegisteredEngines, getEditorEngineForFile,
} from '@/features/editor/core/bus/engine-registry';
import { resolveEditorScopeFromState } from '@/features/editor/core/coordinator/editor-scope';
import { resolveCurrentSessionCapability, usePageStore } from '@/features/editor/core/store/editor.store';
import { useSettingsStore } from '@/features/editor/core/store/settings.store';
import { getIsOnline } from '@/shared/lib/network';
import { useCompileStore } from '@/features/editor/core/store/compile.store';
import { isCompilerFsmRunning } from '@/features/editor/domain/document/compiler-fsm';
import { multiTabBus } from '@/shared/lib/multi-tab';
import type {
  CompileOutcome, CompileReport, CompileStatus, DiagnosticsSummary,
} from '@/features/editor/domain/types/compiler.types';
import { extractDocumentContentString, extractProjectId } from '@/features/editor/domain/types/core.types';
import {
  isCompileNetworkError as isNetworkError, resolveDiagnosticsWithSummary,
} from '../model/compile-diagnostics.mapper';
import {
  createCompilationSnapshot, buildPageStoreFilePaths, normalizeEditorDiagnostics,
  updateDagNodesAndAliases, buildCompileDirtyFilesPayload, handleRemoteCompilationCompleted,
  type CreateSnapshotOptions,
} from './snapshot';
import { resolveCompileTimeoutMs } from '../model/compile-policy';
export { createCompilationSnapshot, buildPageStoreFilePaths, type CreateSnapshotOptions };
export interface CompileOptions {
  forceClean?: boolean;
  draft?: boolean;
  reason?: 'manual' | 'auto' | 'shortcut' | 'manual-button' | 'keyboard-shortcut' | 'auto-compile' | 'external-trigger';
  onThumbnailGenerated?: (dataUrl: string) => void;
}
export interface SyncTeXForwardDetail { page: number; x?: number; y?: number; w?: number; h?: number; }
export interface SyncTeXReverseDetail { sourcePath: string | null; line: number; x?: number; y?: number; w?: number; h?: number; }

export interface CompilerCoordinatorOptions {
  compilerEngine?: CompilerPort;
  getProjectId?: () => string | undefined;
  getMainFile?: () => string | undefined;
  getEngine?: () => string | undefined;
  getTexLiveVersion?: () => string | undefined;
}
interface ScopedCompilationCompletedEvent {
  type: 'EDITOR_COMPILATION_COMPLETED';
  projectId: string;
  pageId?: string;
  pdfUrl: string | null;
  status: 'success' | 'error';
  timestamp: number;
  targetMainFile?: string;
}
const EMPTY_SUMMARY: DiagnosticsSummary = {
  totalErrors: 0, totalWarnings: 0, totalBadboxes: 0, suppressedCascadeCount: 0, truncated: false,
};
function isCompileReason(val: unknown): val is NonNullable<CompileOptions['reason']> {
  return (
    val === 'manual' || val === 'auto' || val === 'shortcut' ||
    val === 'manual-button' || val === 'keyboard-shortcut' ||
    val === 'auto-compile' || val === 'external-trigger'
  );
}

function isCompileStatusValue(val: string): val is CompileStatus {
  return (
    val === 'idle' || val === 'compiling' || val === 'queued' ||
    val === 'done' || val === 'error' || val === 'aborted' ||
    val === 'blocked' || val === 'terminated' || val === 'timedout' ||
    val === 'rate-limited' || val === 'clsi-unavailable' || val === 'validation-problems'
  );
}

function revokeBlobUrlIfNeeded(url?: string | null): void {
  if (url?.startsWith('blob:') && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
    URL.revokeObjectURL(url);
  }
}

export class CompilerCoordinator {
  private activeRunId: number | null = null;
  private compileAbortController: AbortController | null = null;
  private pendingCompileOptions: CompileOptions | undefined = undefined;
  private initialized = false;
  private compilerEngine: CompilerPort;
  private readonly options: CompilerCoordinatorOptions;

  private get synctexMap(): SyncTeXMap | null { return synctexMapRegistry.get(); }
  private set synctexMap(map: SyncTeXMap | null) { synctexMapRegistry.set(map); }

  constructor(options: CompilerCoordinatorOptions = {}) {
    this.options = options;
    this.compilerEngine = options.compilerEngine || CompilePipeline;
    this.initCommandSubscriptions();
  }

  private finalizeRun(runId: number, completedController: AbortController): void {
    if (this.compileAbortController === completedController) this.compileAbortController = null;
    if (this.activeRunId === runId) this.activeRunId = null;
    const compileStore = useCompileStore.getState();
    if (!compileStore.compilerFsm.hasPendingRun) return;
    const nextOpts = this.pendingCompileOptions;
    this.pendingCompileOptions = undefined;
    compileStore.dispatchCompileEvent({ type: 'CONSUME_PENDING' });
    queueMicrotask(() => { void this.compile(nextOpts); });
  }

  private abortRun(
    runId: number,
    controller: AbortController,
    mainFile: string,
    opts?: { pdfUrl?: string | null; logText?: string | null; serverTerminated?: boolean },
  ): false {
    revokeBlobUrlIfNeeded(opts?.pdfUrl);
    const compileStore = useCompileStore.getState();
    const stillActiveInFsm = compileStore.compilerFsm.activeRunId === runId;
    compileStore.dispatchCompileEvent({
      type: 'RUN_ABORTED',
      runId,
      mainFile,
      ...(opts?.logText !== undefined ? { logText: opts.logText } : {}),
      ...(opts?.serverTerminated !== undefined ? { serverTerminated: opts.serverTerminated } : {}),
    });
    if (stillActiveInFsm) editorCommandBus.dispatch({ type: 'compiler:finished', success: false, aborted: true });
    this.finalizeRun(runId, controller);
    return false;
  }

  private attachSynctex(
    synctexMap: SyncTeXMap | null | undefined,
    synctexPromise: Promise<SyncTeXMap | null> | undefined,
    signal: AbortSignal,
  ): void {
    this.synctexMap = synctexMap ?? null;
    if (this.synctexMap) editorCommandBus.dispatch({ type: 'synctex:map-updated', map: this.synctexMap });
    synctexPromise
      ?.then((map) => {
        if (map && !signal.aborted) {
          this.synctexMap = map;
          editorCommandBus.dispatch({ type: 'synctex:map-updated', map });
        }
      })
      .catch(() => undefined);
  }

  public setCompilerEngine(engine: CompilerPort): void { this.compilerEngine = engine; }
  public getCompilerEngine(): CompilerPort { return this.compilerEngine; }

  private readonly disposers: Array<() => void> = [];

  private initCommandSubscriptions(): void {
    if ((typeof window === 'undefined' && process.env?.NODE_ENV !== 'test') || this.initialized) return;
    this.initialized = true;

    this.disposers.push(
      editorCommandBus.subscribe('compiler:trigger', (cmd) => {
        void this.compile({
          forceClean: cmd.forceClean ?? cmd.forceSync,
          draft: cmd.draft,
          reason: isCompileReason(cmd.reason) ? cmd.reason : 'shortcut',
        });
      }),
    );

    this.disposers.push(
      editorCommandBus.subscribe('synctex:forward', (cmd) => {
        if (getActivePdfViewer()) return;
        const targetLine = cmd.line ?? getActiveEditorEngine()?.getCursorPosition?.()?.line ?? 1;
        const target = this.resolveForward(targetLine, usePageStore.getState().getActiveDocument()?.title);
        if (target !== null) editorCommandBus.dispatch({ type: 'viewer:goto-page', page: target });
      }),
    );

    this.disposers.push(
      editorCommandBus.subscribe('compiler:progress', (cmd) => {
        if (this.activeRunId === null) return;
        const compileStore = useCompileStore.getState();
        if (cmd.status) {
          const mapped =
            cmd.status === 'failed' ? 'error' : cmd.status === 'success' ? 'done' : cmd.status === 'queued' ? 'compiling' : cmd.status;
          if (isCompileStatusValue(mapped)) {
            compileStore.dispatchCompileEvent({ type: 'REMOTE_PROGRESS', status: mapped });
          }
        }
        if (cmd.logs && cmd.logs.length > 0) {
          const chunk = cmd.logs.join('\n');
          if (cmd.status === 'compiling' || cmd.status === 'queued') {
            compileStore.appendCompileLog(chunk);
          } else if (!compileStore.compileReport?.logText) {
            compileStore.setCompileLog(chunk);
          }
        }
      }),
    );

    this.disposers.push(
      multiTabBus.subscribe((msg) => {
        if (msg.type !== 'EDITOR_COMPILATION_COMPLETED') return;
        handleRemoteCompilationCompleted(msg, () => this.getIsCompiling());
      }),
    );
  }

  public getIsCompiling(): boolean { return this.activeRunId !== null || isCompilerFsmRunning(useCompileStore.getState().compilerFsm); }
  public getSynctexMap(): SyncTeXMap | null { return this.synctexMap; }
  public setSynctexMap(map: SyncTeXMap | null): void { this.synctexMap = map; }
  public getDiagnostics(fileIdOrPath?: string, applyFilter = true): IndexedDiagnosticItem[] {
    return fileIdOrPath ? diagnosticsCoordinator.getDiagnosticsForFile(fileIdOrPath, applyFilter) : diagnosticsCoordinator.getAllDiagnostics(applyFilter);
  }
  public getDiagnosticsCount(severity?: 'error' | 'warning' | 'info', applyFilter = true): number { return diagnosticsCoordinator.getDiagnosticsCount(severity, applyFilter); }
  public getFileSummary(fileIdOrPath: string, applyFilter = true): FileDiagnosticsSummary { return diagnosticsCoordinator.getFileSummary(fileIdOrPath, applyFilter); }

  public async compile(options?: CompileOptions): Promise<boolean> {
    if (!resolveCurrentSessionCapability().canCompile) return false;
    const pageStore = usePageStore.getState();
    const settingsStore = useSettingsStore.getState();
    const compileStore = useCompileStore.getState();
    const activeDoc = pageStore.getActiveDocument();
    const scope = resolveEditorScopeFromState(pageStore);
    const rootPageId = scope.rootPageId || activeDoc?.id || null;
    if (!rootPageId) return false;

    const fallbackMainFile = pageStore.mainFilePath?.trim() || pageStore.currentPage?.path ||
      pageStore.currentPage?.title || activeDoc?.path || activeDoc?.title || 'main.tex';
    let resolvedMainFile = fallbackMainFile;

    if (!getIsOnline()) {
      compileStore.dispatchCompileEvent({
        type: 'BLOCKED_OFFLINE',
        mainFile: fallbackMainFile,
        logText: 'You are currently offline. Reconnect to compile this document on the server.',
      });
      editorCommandBus.dispatch({ type: 'compiler:finished', success: false, aborted: true });
      return false;
    }

    const isAutoCompileReason = options?.reason === 'auto' || options?.reason === 'auto-compile';
    if (isAutoCompileReason && settingsStore.stopOnValidationError) {
      const activeFilePathOrId = activeDoc?.path || activeDoc?.title || activeDoc?.id || pageStore.getActiveDocumentTitle();
      if (activeFilePathOrId) {
        const linterItems = diagnosticsCoordinator
          .getDiagnosticsForFile(activeFilePathOrId, false)
          .filter((d) => d.source === 'LaTeX Linter' || d.source === 'linter');
        if (hasHardSyntaxErrors(linterItems)) {
          compileStore.dispatchCompileEvent({ type: 'BLOCKED_CODE_CHECK', mainFile: activeFilePathOrId });
          return false;
        }
      }
    }

    if (this.getIsCompiling()) {
      compileStore.dispatchCompileEvent({ type: 'QUEUE_SUPERSEDE' });
      this.pendingCompileOptions = {
        ...this.pendingCompileOptions,
        ...options,
        forceClean: options?.forceClean || this.pendingCompileOptions?.forceClean,
      };
      this.compileAbortController?.abort();
      const cancelTargetId =
        scope.rootPageId || this.options.getProjectId?.() || extractProjectId(activeDoc) || scope.effectiveScopeId || undefined;
      this.compilerEngine.cancelInFlightCompile(cancelTargetId);
      return false;
    }

    const startedFsm = compileStore.dispatchCompileEvent({ type: 'START_FLUSH' });
    if (startedFsm.activeRunId === null) return false;

    const runId = startedFsm.activeRunId;
    this.activeRunId = runId;
    const currentController = new AbortController();
    this.compileAbortController = currentController;

    const effectiveActiveFileId = activeDoc?.id || rootPageId;
    const activeTitle = pageStore.getActiveDocumentTitle();
    const activeEngine = effectiveActiveFileId ? getEditorEngineForFile?.(effectiveActiveFileId) : null;
    const registeredCount = getAllRegisteredEngines?.()?.size ?? 0;
    const fallbackActiveContent =
      registeredCount === 0 && effectiveActiveFileId === activeDoc?.id ? getActiveEditorContent() : null;
    const currentVal =
      activeEngine?.getContent?.() ??
      fallbackActiveContent ??
      (effectiveActiveFileId ? lruDocumentCache.getContent(effectiveActiveFileId) : undefined) ??
      extractDocumentContentString(activeDoc?.content);

    try {
      const barrier = await executeFlushBarrier(effectiveActiveFileId, currentVal);
      if (currentController.signal.aborted || this.activeRunId !== runId) {
        return this.abortRun(runId, currentController, resolvedMainFile);
      }
      if (!barrier.flushSucceeded) {
        compileStore.dispatchCompileEvent({
          type: 'RUN_SETTLED',
          runId,
          report: createFlushFailureReport(barrier.failedFileIds, resolvedMainFile, EMPTY_SUMMARY),
        });
        editorCommandBus.dispatch({ type: 'compiler:finished', success: false, aborted: false });
        this.finalizeRun(runId, currentController);
        return false;
      }

      compileStore.dispatchCompileEvent({ type: 'FLUSH_COMPLETE', runId });
      editorCommandBus.dispatch({ type: 'compiler:started' });

      const explicitOverrideMain = this.options.getMainFile ? this.options.getMainFile() : undefined;
      const preferredMainFile = explicitOverrideMain || pageStore.mainFilePath || undefined;
      const pinnedMainFile = compileStore.pinnedMainFile || explicitOverrideMain || null;

      const dagResult = updateDagNodesAndAliases({
        pageStore,
        effectiveActiveFileId,
        activeDoc,
        activeTitle,
        currentVal: lruDocumentCache.getContent(effectiveActiveFileId) ?? currentVal,
        preferredMainFile,
        pinnedMainFile,
      });
      const { allFilePathsById, rootFileId, scopedFiles, hasCycleWarning, liveEngineBuffers } = dagResult;
      resolvedMainFile = dagResult.resolvedMainFile;
      if (!resolvedMainFile) { compileStore.dispatchCompileEvent({ type: 'RUN_SETTLED', runId, report: createFlushFailureReport([], fallbackMainFile, EMPTY_SUMMARY) }); editorCommandBus.dispatch({ type: 'compiler:finished', success: false, aborted: false }); this.finalizeRun(runId, currentController); return false; }
      if (hasCycleWarning) logger.warn('[CompilerCoordinator] Circular include dependency detected in LaTeX project DAG');
      const effectiveProjectId =
        this.options.getProjectId?.() || scope.spaceId || extractProjectId(activeDoc) || scope.projectId || rootPageId || '';
      const isBibFile = activeTitle.toLowerCase().endsWith('.bib');
      const safeRootFileId = rootFileId || scope.rootPageId || (!isBibFile ? activeDoc?.id : undefined) || scope.projectId;
      const snapshot = createCompilationSnapshot({
        rootFileId: safeRootFileId,
        resolvedMainFile,
        activeContentOverride: lruDocumentCache.getContent(effectiveActiveFileId) ?? currentVal,
        liveEngineBuffersOverride: liveEngineBuffers,
      });
      const res = await this.compilerEngine.compile({
        projectId: effectiveProjectId,
        pageId: rootPageId,
        mainFile: resolvedMainFile,
        source: snapshot.source,
        files: snapshot.files,
        // The document's persisted build configuration is authoritative for a
        // compile. The global settings store is only a fallback for documents
        // that predate persisted compiler metadata. This keeps a document from
        // silently switching engines when a stale UI preference is restored.
        engine:
          this.options.getEngine?.() ||
          pageStore.pageBuildConfig?.compiler ||
          settingsStore.engine ||
          DEFAULT_COMPILER_ENGINE,
        texLiveVersion: this.options.getTexLiveVersion?.() || settingsStore.texLiveVersion,
        draft: options?.draft ?? settingsStore.compileMode === 'draft',
        useCache: options?.forceClean ? false : settingsStore.useCache,
        forceClean: options?.forceClean,
        stopOnFirstError: settingsStore.stopOnFirstError,
        priority: isAutoCompileReason ? 'auto' : 'manual',
        timeoutMs: resolveCompileTimeoutMs({
          mode: options?.draft ? 'draft' : settingsStore.compileMode,
          priority: isAutoCompileReason ? 'auto' : 'manual',
        }),
        dirtyFiles: buildCompileDirtyFilesPayload(
          lruDocumentCache.getDirtyFileIds(), allFilePathsById, snapshot.files, compileStore.dirtyContentMap,
        ),
        signal: currentController.signal,
        onPhaseChange: (phase: string) => {
          if (this.activeRunId === runId && isCompileStatusValue(phase)) {
            compileStore.dispatchCompileEvent({ type: 'REMOTE_PROGRESS', status: phase });
          }
          editorCommandBus.dispatch({ type: 'compiler:progress', status: phase });
        },
        onThumbnailGenerated: (base64: string) => { options?.onThumbnailGenerated?.(`data:image/jpeg;base64,${base64}`); },
      });

      const rawLog = res.logs ?? res.rawLog ?? '';
      if (currentController.signal.aborted || this.activeRunId !== runId) {
        return this.abortRun(runId, currentController, resolvedMainFile, {
          pdfUrl: res.pdfUrl, logText: rawLog || null, serverTerminated: res.outcome === 'terminated',
        });
      }

      if (res.success) {
        compileStore.setPdfUrl(res.pdfUrl ?? null, resolvedMainFile);
        this.attachSynctex(res.synctexMap, res.synctexPromise, currentController.signal);
        const compiledAt =
          res.compiledAt instanceof Date ? res.compiledAt : typeof res.compiledAt === 'number' ? new Date(res.compiledAt) : new Date();
        const { diagnostics: effectiveDiagnostics, summary } = resolveDiagnosticsWithSummary({
          backendDiags: res.diagnostics || [], rawLog, mainFile: resolvedMainFile, backendSummary: res.diagnosticsSummary,
        });
        const report: CompileReport = {
          outcome: res.outcome || 'success', errorMessage: null, diagnostics: effectiveDiagnostics, summary,
          validationIssues: [], logText: rawLog || null, logMeta: res.logMeta ?? null, compiledAt, mainFile: resolvedMainFile,
        };
        compileStore.dispatchCompileEvent({ type: 'RUN_SETTLED', runId, report });
        diagnosticsCoordinator.ingestCompilerErrors(
          normalizeEditorDiagnostics(effectiveDiagnostics, false),
          resolvedMainFile,
          scopedFiles,
        );

        if (res.flushedFileIds && res.flushedFileIds.length > 0) {
          res.flushedFileIds.forEach((fid) => { if (!lruDocumentCache.isDirty(fid)) compileStore.clearDirty(fid); });
        } else if (!res.flushErrors || res.flushErrors.length === 0) {
          for (const fid of Array.from(compileStore.dirtyFileIds)) {
            if (!lruDocumentCache.isDirty(fid)) compileStore.clearDirty(fid);
          }
        }

        editorCommandBus.dispatch({ type: 'compiler:finished', success: true });
        const latestScope = resolveEditorScopeFromState(usePageStore.getState());
        const activeScopeId = this.options.getProjectId?.() || latestScope.effectiveScopeId || effectiveProjectId;
        if (activeScopeId) {
          const completedMsg: ScopedCompilationCompletedEvent = {
            type: 'EDITOR_COMPILATION_COMPLETED',
            projectId: activeScopeId,
            pageId: rootPageId,
            pdfUrl: res.pdfUrl && !res.pdfUrl.startsWith('blob:') ? res.pdfUrl : null,
            status: 'success',
            timestamp: Date.now(),
            targetMainFile: resolvedMainFile,
          };
          multiTabBus.broadcast(completedMsg);
        }
        this.finalizeRun(runId, currentController);
        return true;
      }

      const isAborted =
        res.aborted || res.status === 'aborted' || res.outcome === 'terminated' || currentController.signal.aborted ||
        res.error === 'Compilation superseded' || res.error === 'Compilation stopped';
      if (isAborted) {
        return this.abortRun(runId, currentController, resolvedMainFile, {
          pdfUrl: res.pdfUrl, logText: rawLog || null, serverTerminated: res.outcome === 'terminated',
        });
      }

      if (res.pdfUrl) {
        compileStore.setPdfUrl(res.pdfUrl, resolvedMainFile);
        this.attachSynctex(res.synctexMap, res.synctexPromise, currentController.signal);
      } else {
        // Do not leave a previous build visible as if it belonged to the failed
        // run. A failed run may still return a partial PDF; that case is handled
        // by the branch above and replaces the active artifact.
        compileStore.setPdfUrl(null, resolvedMainFile);
      }

      const failOutcome: CompileOutcome =
        res.outcome || (settingsStore.stopOnFirstError ? 'stopped-on-first-error' : 'failure');
      const isNonCodeOutcome =
        failOutcome === 'validation-problems' || failOutcome === 'clsi-unavailable' || failOutcome === 'rate-limited';
      const { diagnostics: effectiveFailureDiags, summary: failSummary } = isNonCodeOutcome
        ? { diagnostics: [] as CompilerDiagnostic[], summary: res.diagnosticsSummary ?? { ...EMPTY_SUMMARY } }
        : resolveDiagnosticsWithSummary({
            backendDiags: res.diagnostics || [], fallbackErrors: res.errors, rawLog,
            mainFile: resolvedMainFile, backendSummary: res.diagnosticsSummary,
          });

      compileStore.dispatchCompileEvent({
        type: 'RUN_SETTLED',
        runId,
        report: {
          outcome: failOutcome, errorMessage: res.error || 'LaTeX compilation failed.',
          diagnostics: effectiveFailureDiags, summary: failSummary, validationIssues: res.validationIssues ?? [],
          logText: rawLog || null, logMeta: res.logMeta ?? null, compiledAt: null, mainFile: resolvedMainFile,
        },
      });

      if (failOutcome === 'validation-problems') {
        diagnosticsCoordinator.ingestCompilerErrors([], resolvedMainFile, scopedFiles);
      } else if (failOutcome !== 'clsi-unavailable' && failOutcome !== 'rate-limited') {
        diagnosticsCoordinator.ingestCompilerErrors(
          normalizeEditorDiagnostics(effectiveFailureDiags, true),
          resolvedMainFile,
          scopedFiles,
        );
      }

      if (res.flushedFileIds && res.flushedFileIds.length > 0) {
        res.flushedFileIds.forEach((fid) => {
          if (!lruDocumentCache.isDirty(fid)) compileStore.clearDirty(fid);
        });
      }

      editorCommandBus.dispatch({ type: 'compiler:finished', success: false, aborted: false });
      this.finalizeRun(runId, currentController);
      return false;
    } catch (err) {
      if (currentController.signal.aborted || this.activeRunId !== runId) {
        return this.abortRun(runId, currentController, resolvedMainFile);
      }
      if (isNetworkError(err)) {
        this.pendingCompileOptions = undefined;
        compileStore.dispatchCompileEvent({
          type: 'BLOCKED_OFFLINE',
          runId,
          mainFile: resolvedMainFile,
          logText: 'Network connection lost during compilation request. Reconnect and retry.',
        });
        editorCommandBus.dispatch({ type: 'compiler:finished', success: false, aborted: true });
      } else {
        const msg = err instanceof Error ? err.message : String(err);
        compileStore.dispatchCompileEvent({
          type: 'RUN_SETTLED',
          runId,
          report: {
            outcome: 'clsi-unavailable', errorMessage: msg || 'Compilation service unavailable',
            diagnostics: [], summary: { ...EMPTY_SUMMARY }, validationIssues: [],
            logText: msg || null, logMeta: null, compiledAt: null, mainFile: resolvedMainFile,
          },
        });
        editorCommandBus.dispatch({ type: 'compiler:finished', success: false, aborted: false });
      }
      this.finalizeRun(runId, currentController);
      return false;
    } finally {
      if (this.compileAbortController === currentController) this.compileAbortController = null;
      if (this.activeRunId === runId) this.activeRunId = null;
      if (useCompileStore.getState().compilerFsm.activeRunId === runId) {
        useCompileStore.getState().dispatchCompileEvent({ type: 'RUN_ABORTED', runId, mainFile: resolvedMainFile });
      }
    }
  }

  public async forceSync(projectId?: string): Promise<{ synced: string[] }> {
    if (!resolveCurrentSessionCapability().canCompile) return { synced: [] };
    const scope = resolveEditorScopeFromState(usePageStore.getState());
    const targetId = projectId || this.options.getProjectId?.() || scope.spaceId || scope.projectId || scope.rootPageId;
    if (!targetId) return { synced: [] };

    const compileStore = useCompileStore.getState();
    compileStore.dispatchCompileEvent({ type: 'SYNC_START' });
    try {
      const res = this.compilerEngine.forceSync ? await this.compilerEngine.forceSync(targetId) : await CompilePipeline.forceSync(targetId);
      compileStore.dispatchCompileEvent({ type: 'SYNC_END' });
      await this.compile();
      return res;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      compileStore.dispatchCompileEvent({ type: 'SYNC_FAILED', errorMessage: msg || 'Sync failed before compilation.' });
      throw err;
    }
  }

  public stop(): void {
    const pageStore = usePageStore.getState();
    const compileStore = useCompileStore.getState();
    const activeDoc = pageStore.getActiveDocument();
    const scope = resolveEditorScopeFromState(pageStore);
    const targetCancelId =
      scope.rootPageId || this.options.getProjectId?.() || extractProjectId(activeDoc) || scope.effectiveScopeId || undefined;
    const mainFile = activeDoc?.path || activeDoc?.title || pageStore.getActiveDocumentTitle() || 'main.tex';

    const wasRunning = this.getIsCompiling();
    this.pendingCompileOptions = undefined;
    this.compileAbortController?.abort();
    this.compileAbortController = null;
    this.activeRunId = null;

    if (targetCancelId) this.compilerEngine.cancelInFlightCompile(targetCancelId);
    compileStore.dispatchCompileEvent({ type: 'USER_STOP', mainFile });
    if (wasRunning) editorCommandBus.dispatch({ type: 'compiler:finished', success: false, aborted: true });
  }

  public resolveForwardDetail(line: number, activeTitle?: string, maxPages?: number, synctexMapOverride?: SyncTeXMap | null): SyncTeXForwardDetail | null {
    return resolveForwardDetail(line, synctexMapOverride !== undefined ? synctexMapOverride : this.synctexMap, activeTitle, maxPages);
  }
  public resolveForward(line: number, activeTitle?: string, maxPages?: number, synctexMapOverride?: SyncTeXMap | null): number | null {
    return resolveForward(line, synctexMapOverride !== undefined ? synctexMapOverride : this.synctexMap, activeTitle, maxPages);
  }
  public resolveReverse(clickFraction: number, pageNum: number, ptX?: number, ptY?: number, synctexMapOverride?: SyncTeXMap | null, pageHeightPt?: number): SyncTeXReverseDetail | null {
    return resolveReverse(clickFraction, pageNum, synctexMapOverride !== undefined ? synctexMapOverride : this.synctexMap, ptX, ptY, pageHeightPt);
  }
  public async resolveReverseRemote(projectId: string, pageNum: number, x: number, y: number, pageId?: string, mainFile?: string): Promise<{ sourcePath: string | null; line: number } | null> {
    return this.compilerEngine.resolveReverseRemote
      ? this.compilerEngine.resolveReverseRemote(projectId, pageNum, x, y, pageId, mainFile)
      : CompilePipeline.resolveReverseRemote(projectId, pageNum, x, y, pageId, mainFile);
  }
  public async resolveForwardRemote(projectId: string, file: string, line: number, column: number = 0, pageId?: string, mainFile?: string) {
    return this.compilerEngine.resolveForwardRemote
      ? this.compilerEngine.resolveForwardRemote(projectId, file, line, column, pageId, mainFile)
      : CompilePipeline.resolveForwardRemote(projectId, file, line, column, pageId, mainFile);
  }
  public dispose(): void {
    while (this.disposers.length > 0) {
      this.disposers.pop()?.();
    }
    this.initialized = false;
    this.stop();
    this.synctexMap = null;
    this.pendingCompileOptions = undefined;
  }
}

export const compilerCoordinator = new CompilerCoordinator();
