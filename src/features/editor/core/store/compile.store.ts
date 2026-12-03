/**
 * compile.store.ts
 *
 * Store for LaTeX compilation lifecycle, per-target artifact isolation (`main.tex` vs
 * `rebuttal.tex` / `supplement.tex`), incremental dirty-file tracking, and diagnostic logs.
 */

import { create } from 'zustand';
import { useMemo } from 'react';
import type {
  CompileStatus, CompilePhase, CompileOutcome, CompileReport, CompileError, ParsedLog, LogEntry,
} from '@/features/editor/domain/types/compiler.types';
import type { CompilerDiagnostic } from '@/features/editor/sdk/pages/types';
import { normalizeLatexPath } from '@/features/editor/domain/latex/dependency-graph';
import { useWorkspaceStore } from '@/features/editor/core/store/workspace.store';
import { useSettingsStore } from '@/features/editor/core/store/settings.store';
import { lruDocumentCache } from '@/features/editor/domain/document/lru-document-cache';
import { diagnosticsToParsedLog, cacheBackendParsedLog } from '@/features/editor/domain/latex/compiler-logs-parser';
import { filterDiagnostics, type WarningFilterOptions } from '@/features/editor/domain/latex/warning-filter';
import {
  compilerFsmTransition, createInitialCompilerFsmContext, deriveCompileStatus,
  type CompilerFsmContext, type CompilerFsmEvent,
} from '@/features/editor/domain/document/compiler-fsm';

const MAX_LOG_LENGTH = 500_000;

export interface TargetCompileArtifact {
  readonly mainFile: string;
  readonly pdfUrl: string | null;
  readonly synctexUrl?: string | null;
  readonly report: CompileReport | null;
  readonly logs: string | null;
  readonly lastCompiledAt: Date | null;
}

function trimCompileLog(rawLog: string | null | undefined): string | null {
  if (!rawLog) return null;
  return rawLog.length > MAX_LOG_LENGTH
    ? '... [truncated previous logs]\n' + rawLog.slice(rawLog.length - MAX_LOG_LENGTH)
    : rawLog;
}

function revokeBlobUrlSafely(url: string | null | undefined): void {
  if (url && url.startsWith('blob:') && typeof URL !== 'undefined') {
    try {
      URL.revokeObjectURL(url);
    } catch (_err) {
      return;
    }
  }
}

function buildStorePatchFromFsm(
  prevFsm: CompilerFsmContext,
  nextFsm: CompilerFsmContext,
  currentState: DocumentCompilerState,
): Partial<DocumentCompilerState> {
  const patch: Partial<DocumentCompilerState> = {
    compilerFsm: nextFsm,
    compilePhase: nextFsm.phase,
    compileOutcome: nextFsm.outcome,
    compileStatus: deriveCompileStatus(nextFsm),
    pendingCompile: nextFsm.hasPendingRun,
  };

  if (nextFsm.report !== prevFsm.report) {
    if (nextFsm.report === null) {
      patch.compileReport = null;
      patch.compileLog = null;
      patch.compileDiagnostics = [];
      patch.parsedLog = null;
      patch.compileErrors = [];
    } else {
      const trimmedLog = trimCompileLog(nextFsm.report.logText);
      const structuredParsedLog = diagnosticsToParsedLog(nextFsm.report.diagnostics);
      if (trimmedLog && nextFsm.report.diagnostics.length > 0) {
        cacheBackendParsedLog(trimmedLog, structuredParsedLog);
      }

      const legacyErrors: CompileError[] = nextFsm.report.diagnostics
        .filter((d) => d.severity !== 'info' && d.severity !== 'badbox')
        .map((d) => ({
          line: d.line,
          message: d.message,
          context: d.context,
          file: d.file,
          severity: d.severity,
          source: d.source,
          highlightCommand: d.highlightCommand,
          code: d.code,
          suggestion: d.suggestion,
        }));

      const normalizedReport: CompileReport = {
        ...nextFsm.report,
        logText: trimmedLog,
      };
      const targetKey = nextFsm.report.mainFile
        ? normalizeLatexPath(nextFsm.report.mainFile)
        : currentState.compiledMainFile;

      patch.compileReport = normalizedReport;
      patch.compileLog = trimmedLog;
      patch.compileDiagnostics = nextFsm.report.diagnostics;
      patch.parsedLog = structuredParsedLog;
      patch.compileErrors = legacyErrors;
      if (nextFsm.report.compiledAt !== null) {
        patch.lastCompiledAt =
          nextFsm.report.compiledAt instanceof Date
            ? nextFsm.report.compiledAt
            : new Date(nextFsm.report.compiledAt);
      }
      if (targetKey) {
        patch.compiledMainFile = targetKey;
        const existingTarget = currentState.artifactsByTarget[targetKey];
        patch.artifactsByTarget = {
          ...currentState.artifactsByTarget,
          [targetKey]: {
            mainFile: targetKey,
            pdfUrl: existingTarget?.pdfUrl ?? currentState.pdfUrl,
            synctexUrl: existingTarget?.synctexUrl ?? null,
            report: normalizedReport,
            logs: trimmedLog,
            lastCompiledAt: patch.lastCompiledAt ?? existingTarget?.lastCompiledAt ?? null,
          },
        };
      }
    }
  }

  return patch;
}

class DirtyContentReadThroughMap extends Map<string, string> {
  override get(key: string): string | undefined {
    return lruDocumentCache.isDirty(key) ? lruDocumentCache.getContent(key) : undefined;
  }
  override has(key: string): boolean {
    return lruDocumentCache.isDirty(key);
  }
  override get size(): number {
    return lruDocumentCache.getDirtyFileIds().length;
  }
  override *entries(): MapIterator<[string, string]> {
    for (const model of lruDocumentCache.getDirtyModels()) yield [model.fileId, model.content];
  }
  override *keys(): MapIterator<string> {
    for (const id of lruDocumentCache.getDirtyFileIds()) yield id;
  }
  override *values(): MapIterator<string> {
    for (const model of lruDocumentCache.getDirtyModels()) yield model.content;
  }
  override forEach(
    callbackfn: (value: string, key: string, map: Map<string, string>) => void,
    thisArg?: unknown,
  ): void {
    for (const model of lruDocumentCache.getDirtyModels()) {
      callbackfn.call(thisArg, model.content, model.fileId, this);
    }
  }
  override set(key: string, value: string): this {
    lruDocumentCache.updateContent(key, value, true);
    return this;
  }
  override delete(key: string): boolean {
    const had = lruDocumentCache.isDirty(key);
    if (had) lruDocumentCache.markClean(key);
    return had;
  }
  override clear(): void {
    for (const id of lruDocumentCache.getDirtyFileIds()) {
      lruDocumentCache.markClean(id);
    }
  }
  override [Symbol.iterator](): MapIterator<[string, string]> {
    return this.entries();
  }
}

const SHARED_DIRTY_CONTENT_MAP = new DirtyContentReadThroughMap();

export interface DocumentCompilerState {
  dirtyContentMap: Map<string, string>;
  dirtyFileIds: Set<string>;
  isDirtyFile: (fileId: string) => boolean;
  markDirty: (fileId: string, content: string) => void;
  clearDirty: (fileId: string) => void;
  clearAllDirty: () => void;
  getDirtyFiles: () => Array<{ fileId: string; content: string }>;

  lastSyncedAt: Map<string, number>;
  markSynced: (fileId: string) => void;

  compilerFsm: CompilerFsmContext;
  compileStatus: CompileStatus;
  compilePhase: CompilePhase;
  compileOutcome: CompileOutcome | null;
  compileReport: CompileReport | null;
  compileLog: string | null;
  compileErrors: CompileError[];
  compileDiagnostics: CompilerDiagnostic[];
  parsedLog: ParsedLog | null;
  pdfUrl: string | null;
  compiledMainFile: string | null;
  pinnedMainFile: string | null;
  artifactsByTarget: Record<string, TargetCompileArtifact>;
  lastCompiledAt: Date | null;
  pendingCompile: boolean;
  isViewerPoppedOut: boolean;

  dispatchCompileEvent: (event: CompilerFsmEvent) => CompilerFsmContext;
  setCompileStatus: (status: CompileStatus) => void;
  applyCompileResult: (report: CompileReport) => void;
  setCompileLog: (log: string | null) => void;
  appendCompileLog: (chunk: string) => void;
  setCompileDiagnostics: (diagnostics: CompilerDiagnostic[]) => void;
  setPdfUrl: (url: string | null, targetMainFile?: string | null) => void;
  setPinnedMainFile: (targetMainFile: string | null) => void;
  setTargetArtifact: (targetMainFile: string, patch: Partial<TargetCompileArtifact>) => void;
  activateTargetArtifact: (targetMainFile: string) => boolean;
  setLastCompiledAt: (date: Date | null) => void;
  resetCompiler: () => void;
  setIsViewerPoppedOut: (poppedOut: boolean) => void;
}

export const useCompileStore = create<DocumentCompilerState>()((set, get) => ({
  dirtyContentMap: SHARED_DIRTY_CONTENT_MAP,
  dirtyFileIds: new Set(),

  isDirtyFile: (fileId) => lruDocumentCache.isDirty(fileId),
  markDirty: (fileId, content) => lruDocumentCache.updateContent(fileId, content, true),
  clearDirty: (fileId) => lruDocumentCache.markClean(fileId),
  clearAllDirty: () => lruDocumentCache.clearAllDirty(),
  getDirtyFiles: () =>
    lruDocumentCache.getDirtyModels().map((m) => ({ fileId: m.fileId, content: m.content })),

  lastSyncedAt: new Map(),
  markSynced(fileId) {
    set((s) => {
      const next = new Map(s.lastSyncedAt);
      next.set(fileId, Date.now());
      return { lastSyncedAt: next };
    });
  },

  compilerFsm: createInitialCompilerFsmContext(),
  compileStatus: 'idle',
  compilePhase: 'idle',
  compileOutcome: null,
  compileReport: null,
  compileLog: null,
  compileErrors: [],
  compileDiagnostics: [],
  parsedLog: null,
  pdfUrl: null,
  compiledMainFile: null,
  pinnedMainFile: null,
  artifactsByTarget: {},
  lastCompiledAt: null,
  pendingCompile: false,
  isViewerPoppedOut: false,

  dispatchCompileEvent(event) {
    const state = get();
    const prevFsm = state.compilerFsm;
    const nextFsm = compilerFsmTransition(prevFsm, event);
    if (nextFsm === prevFsm) return prevFsm;
    set(buildStorePatchFromFsm(prevFsm, nextFsm, state));
    return nextFsm;
  },

  setCompileStatus(status) {
    get().dispatchCompileEvent({ type: 'FORCE_STATUS', status });
  },

  applyCompileResult(report) {
    get().dispatchCompileEvent({ type: 'RUN_SETTLED', report });
  },

  setCompileLog(log) {
    set({ compileLog: trimCompileLog(log) });
  },

  appendCompileLog(chunk) {
    if (!chunk) return;
    const prev = get().compileLog;
    set({ compileLog: trimCompileLog(prev ? `${prev}\n${chunk}` : chunk) });
  },

  setCompileDiagnostics(diagnostics) {
    set({ compileDiagnostics: diagnostics });
  },

  setPdfUrl(url, targetMainFile) {
    const state = get();
    const normTarget = targetMainFile
      ? normalizeLatexPath(targetMainFile)
      : state.compiledMainFile;
    const prevActiveUrl = state.pdfUrl;
    const nextArtifacts = { ...state.artifactsByTarget };

    if (normTarget) {
      const prevTargetEntry = nextArtifacts[normTarget];
      if (
        prevTargetEntry?.pdfUrl &&
        prevTargetEntry.pdfUrl !== url &&
        !Object.entries(nextArtifacts).some(([k, v]) => k !== normTarget && v.pdfUrl === prevTargetEntry.pdfUrl)
      ) {
        revokeBlobUrlSafely(prevTargetEntry.pdfUrl);
      }
      nextArtifacts[normTarget] = {
        mainFile: normTarget,
        pdfUrl: url,
        synctexUrl: prevTargetEntry?.synctexUrl ?? null,
        report: prevTargetEntry?.report ?? state.compileReport,
        logs: prevTargetEntry?.logs ?? state.compileLog,
        lastCompiledAt: prevTargetEntry?.lastCompiledAt ?? state.lastCompiledAt,
      };
    }
    if (
      prevActiveUrl &&
      prevActiveUrl !== url &&
      !Object.values(nextArtifacts).some((a) => a.pdfUrl === prevActiveUrl)
    ) {
      revokeBlobUrlSafely(prevActiveUrl);
    }

    set({
      pdfUrl: url,
      ...(normTarget ? { compiledMainFile: normTarget, artifactsByTarget: nextArtifacts } : {}),
    });
  },

  setPinnedMainFile(targetMainFile) {
    const norm = targetMainFile ? normalizeLatexPath(targetMainFile) : null;
    set({ pinnedMainFile: norm });
  },

  setTargetArtifact(targetMainFile, patch) {
    const norm = normalizeLatexPath(targetMainFile);
    if (!norm) return;
    set((s) => {
      const prev = s.artifactsByTarget[norm];
      if (
        patch.pdfUrl !== undefined &&
        prev?.pdfUrl &&
        prev.pdfUrl !== patch.pdfUrl &&
        prev.pdfUrl !== s.pdfUrl &&
        !Object.entries(s.artifactsByTarget).some(([k, v]) => k !== norm && v.pdfUrl === prev.pdfUrl)
      ) {
        revokeBlobUrlSafely(prev.pdfUrl);
      }
      return {
        artifactsByTarget: {
          ...s.artifactsByTarget,
          [norm]: {
            mainFile: norm,
            pdfUrl: patch.pdfUrl !== undefined ? patch.pdfUrl : (prev?.pdfUrl ?? null),
            synctexUrl: patch.synctexUrl !== undefined ? patch.synctexUrl : (prev?.synctexUrl ?? null),
            report: patch.report !== undefined ? patch.report : (prev?.report ?? null),
            logs: patch.logs !== undefined ? patch.logs : (prev?.logs ?? null),
            lastCompiledAt:
              patch.lastCompiledAt !== undefined ? patch.lastCompiledAt : (prev?.lastCompiledAt ?? null),
          },
        },
      };
    });
  },

  activateTargetArtifact(targetMainFile) {
    const norm = normalizeLatexPath(targetMainFile);
    const cached = get().artifactsByTarget[norm];
    if (!cached) return false;
    set({
      compiledMainFile: norm,
      pdfUrl: cached.pdfUrl,
      compileReport: cached.report,
      compileLog: cached.logs,
      compileDiagnostics: cached.report?.diagnostics ?? [],
      parsedLog: cached.report ? diagnosticsToParsedLog(cached.report.diagnostics) : null,
      lastCompiledAt: cached.lastCompiledAt,
    });
    return true;
  },

  setLastCompiledAt(date) {
    set({ lastCompiledAt: date });
  },

  resetCompiler() {
    const state = get();
    const urlsToRevoke = new Set<string>();
    if (state.pdfUrl) urlsToRevoke.add(state.pdfUrl);
    for (const art of Object.values(state.artifactsByTarget)) {
      if (art.pdfUrl) urlsToRevoke.add(art.pdfUrl);
    }
    for (const u of urlsToRevoke) revokeBlobUrlSafely(u);

    const prevFsm = state.compilerFsm;
    set({
      ...buildStorePatchFromFsm(prevFsm, createInitialCompilerFsmContext(), state),
      compileReport: null,
      compileLog: null,
      compileDiagnostics: [],
      parsedLog: null,
      compileErrors: [],
      compiledMainFile: null,
      pinnedMainFile: null,
      artifactsByTarget: {},
      lastCompiledAt: null,
      lastSyncedAt: new Map(),
      pdfUrl: null,
    });
  },

  setIsViewerPoppedOut(poppedOut) {
    if (get().isViewerPoppedOut !== poppedOut) set({ isViewerPoppedOut: poppedOut });
    if (useWorkspaceStore.getState().isPdfDetached !== poppedOut) {
      useWorkspaceStore.getState().setPdfDetached(poppedOut);
    }
  },
}));

useWorkspaceStore.subscribe(
  (s) => s.isPdfDetached,
  (isPdfDetached) => {
    if (useCompileStore.getState().isViewerPoppedOut !== isPdfDetached) {
      useCompileStore.setState({ isViewerPoppedOut: isPdfDetached });
    }
  },
);

function syncCompilerDirtyState() {
  const nextDirtyIds = new Set(lruDocumentCache.getDirtyFileIds());
  const currentState = useCompileStore.getState();

  let idsChanged = nextDirtyIds.size !== currentState.dirtyFileIds.size;
  if (!idsChanged) {
    for (const id of nextDirtyIds) {
      if (!currentState.dirtyFileIds.has(id)) {
        idsChanged = true;
        break;
      }
    }
  }

  if (idsChanged || currentState.dirtyContentMap !== SHARED_DIRTY_CONTENT_MAP) {
    useCompileStore.setState({
      dirtyFileIds: nextDirtyIds,
      dirtyContentMap: SHARED_DIRTY_CONTENT_MAP,
    });
  }
}

lruDocumentCache.subscribe(syncCompilerDirtyState);

const TRANSIENT_REF_CITE_WARNING_REGEX =
  /(?:^|Warning:\s*)(?:Reference|Citation)\s+.+undefined\s+on\s+input\s+line/i;

export interface CompileFilterSettings extends WarningFilterOptions {
  stopOnFirstError?: boolean;
  applyFilter?: boolean;
}

export interface FilteredCompileDiagnosticsResult {
  errors: LogEntry[];
  warnings: LogEntry[];
  badBoxes: LogEntry[];
  allWarnings: LogEntry[];
  allBadBoxes: LogEntry[];
  suppressedCount: number;
  totalVisible: number;
}

const EMPTY_FILTERED_DIAGNOSTICS: FilteredCompileDiagnosticsResult = {
  errors: [],
  warnings: [],
  badBoxes: [],
  allWarnings: [],
  allBadBoxes: [],
  suppressedCount: 0,
  totalVisible: 0,
};

const parsedDiagnosticsCache = new WeakMap<readonly CompilerDiagnostic[], ParsedLog>();

function getCachedParsedDiagnostics(diagnostics: readonly CompilerDiagnostic[]): ParsedLog {
  const cached = parsedDiagnosticsCache.get(diagnostics);
  if (cached) return cached;
  const parsed = diagnosticsToParsedLog(diagnostics as CompilerDiagnostic[]);
  parsedDiagnosticsCache.set(diagnostics, parsed);
  return parsed;
}

export function selectFilteredCompileDiagnostics(
  report: CompileReport | null | undefined,
  filterSettings: CompileFilterSettings = {},
  fallbackParsedLog?: ParsedLog | null,
): FilteredCompileDiagnosticsResult {
  const baseParsed: ParsedLog | null =
    report && report.diagnostics.length > 0
      ? getCachedParsedDiagnostics(report.diagnostics)
      : fallbackParsedLog ?? null;

  if (!baseParsed) return EMPTY_FILTERED_DIAGNOSTICS;

  const errors = baseParsed.errors;
  const nonTransientWarnings =
    filterSettings.stopOnFirstError && errors.length > 0
      ? baseParsed.warnings.filter(
          (w) => !TRANSIENT_REF_CITE_WARNING_REGEX.test(w.message || ''),
        )
      : baseParsed.warnings;

  const filterOpts: WarningFilterOptions = {
    suppressBadBoxes: filterSettings.suppressBadBoxes,
    suppressFontWarnings: filterSettings.suppressFontWarnings,
    suppressPackageWarnings: filterSettings.suppressPackageWarnings,
    customPatterns: filterSettings.customPatterns,
  };

  const applyFilter = filterSettings.applyFilter !== false;
  const filteredWarnings = filterDiagnostics(nonTransientWarnings, filterOpts);
  const filteredBadBoxes = filterDiagnostics(baseParsed.badBoxes, filterOpts);
  const suppressedCount =
    nonTransientWarnings.length -
    filteredWarnings.length +
    (baseParsed.badBoxes.length - filteredBadBoxes.length);

  const warnings = applyFilter ? filteredWarnings : nonTransientWarnings;
  const badBoxes = applyFilter ? filteredBadBoxes : baseParsed.badBoxes;

  return {
    errors,
    warnings,
    badBoxes,
    allWarnings: nonTransientWarnings,
    allBadBoxes: baseParsed.badBoxes,
    suppressedCount,
    totalVisible: errors.length + warnings.length + badBoxes.length,
  };
}

export function useFilteredCompileDiagnostics(
  fallbackParsedLog?: ParsedLog | null,
  applyFilter = true,
): FilteredCompileDiagnosticsResult {
  const compileReport = useCompileStore((s) => s.compileReport);
  const parsedLog = useCompileStore((s) => s.parsedLog);
  const suppressBadBoxes = useSettingsStore((s) => s.suppressBadBoxes);
  const suppressFontWarnings = useSettingsStore((s) => s.suppressFontWarnings);
  const suppressPackageWarnings = useSettingsStore((s) => s.suppressPackageWarnings);
  const customPatterns = useSettingsStore((s) => s.customSuppressedWarnings);
  const stopOnFirstError = useSettingsStore((s) => s.stopOnFirstError);

  return useMemo(
    () =>
      selectFilteredCompileDiagnostics(
        compileReport,
        { suppressBadBoxes, suppressFontWarnings, suppressPackageWarnings, customPatterns, stopOnFirstError, applyFilter },
        fallbackParsedLog ?? parsedLog,
      ),
    [compileReport, parsedLog, fallbackParsedLog, suppressBadBoxes, suppressFontWarnings, suppressPackageWarnings, customPatterns, stopOnFirstError, applyFilter],
  );
}

export type { CompileStatus, CompilePhase, CompileOutcome, CompileReport, CompileError };
