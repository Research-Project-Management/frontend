/**
 * latex-linter.ts
 *
 * Local-First Real-Time LaTeX Linter Extension for CodeMirror 6 (Block 4: Engines Layer).
 * Location: `features/editor/subsystems/diagnostics/extensions/latex-linter.ts`
 *
 * Architecture:
 * - Runs `runLocalLatexSyntaxLinter(...)` synchronously in the browser while typing (0 network calls).
 * - Debounced via CodeMirror 6 `linter(..., { delay: 300 })` with per-view input-hash caching.
 * - Remaps existing diagnostics smoothly via `ChangeSet.mapPos` and marks edited lines `stale: true`.
 */

import { linter, type Diagnostic } from '@codemirror/lint';
import { ViewPlugin, type EditorView, type ViewUpdate } from '@codemirror/view';
import type { Extension } from '@codemirror/state';
import { normalizeLatexPath } from '@/features/editor/domain/latex/dependency-graph';
import { lruDocumentCache } from '@/features/editor/domain/document/lru-document-cache';
import { latexSymbolsIndex } from '@/features/editor/domain/latex/latex-symbols-index';
import { getAllRegisteredEngines, usePageStore } from '@/features/editor/core';
import { diagnosticsCoordinator } from '@/features/editor/core/diagnostics/diagnostics.coordinator';
import {
  type LinterDiagnostic,
} from '../model/latex-linter-core';
import {
  MAX_SYNC_LINT_DOC_CHARS,
  runLocalLatexSyntaxLinter,
} from '../model/local-latex-linter';

function fnv1aMixString(seed: number, str: string): number {
  let h = seed;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h;
}

function hashLinterInputFast(text: string, filePath: string, symbolsVersion: number): string {
  const h = fnv1aMixString(2166136261, text);
  return `${filePath}|${text.length}:${h >>> 0}|v${symbolsVersion}`;
}

interface ViewLinterCacheEntry {
  inputHash: string;
  diagnostics: Diagnostic[];
  docRef?: unknown;
  symbolsVersion?: number;
  fileKey?: string;
}

const viewLinterCache = new WeakMap<EditorView, ViewLinterCacheEntry>();
const viewBoundFileKeyCache = new WeakMap<EditorView, string>();

function resolveFileKeyForView(view: EditorView, explicitFilePath?: string): string {
  const trimmedExplicit = explicitFilePath?.trim();
  if (trimmedExplicit) {
    return trimmedExplicit;
  }

  // O(1) WeakMap fast path before scanning registered engines
  const cachedKey = viewBoundFileKeyCache.get(view);
  if (cachedKey) {
    return cachedKey;
  }

  const registeredEngines = getAllRegisteredEngines();
  for (const [fileId, engine] of registeredEngines.entries()) {
    if (engine.getView?.() === view) {
      const modelPath = lruDocumentCache.getModel(fileId)?.filePath?.trim();
      if (modelPath) {
        viewBoundFileKeyCache.set(view, modelPath);
        return modelPath;
      }
      const pageState = usePageStore.getState();
      if (pageState.activeFilePage?.id === fileId) {
        const activeKey =
          pageState.activeFilePage.path || pageState.activeFilePage.title || fileId;
        viewBoundFileKeyCache.set(view, activeKey);
        return activeKey;
      }
      if (pageState.currentPage?.id === fileId) {
        const rootKey = pageState.currentPage.title || fileId;
        viewBoundFileKeyCache.set(view, rootKey);
        return rootKey;
      }
      viewBoundFileKeyCache.set(view, fileId);
      return fileId;
    }
  }

  // Do NOT cache the transient activeDoc fallback in `viewBoundFileKeyCache`:
  // during `new EditorView(...)`, the engine is not yet registered in `engine-registry`,
  // so caching activeDoc here would permanently poison split-pane / secondary views.
  const activeDoc = usePageStore.getState().getActiveDocument();
  return activeDoc?.path || activeDoc?.title || activeDoc?.id || '';
}

function createLatexLinterPlugin(boundFilePath?: string) {
  return ViewPlugin.fromClass(
    class {
      constructor(view: EditorView) {
        resolveFileKeyForView(view, boundFilePath);
      }

      update(update: ViewUpdate) {
        if (!update.docChanged) {
          return;
        }

        const fileKey = resolveFileKeyForView(update.view, boundFilePath);
        if (!fileKey) {
          return;
        }

        const startDoc = update.startState.doc;
        const changes = update.changes;
        const endDoc = update.state.doc;

        queueMicrotask(() => {
          diagnosticsCoordinator.remapDiagnosticsWithChangeSet(
            fileKey,
            startDoc,
            changes,
            endDoc,
          );
        });
      }
    },
  );
}

function createLatexLinterSource(
  boundFilePath?: string,
): (view: EditorView) => LinterDiagnostic[] {
  let instanceLastInputHash: string | null = null;
  let instanceLastDiagnostics: LinterDiagnostic[] = [];

  return (view: EditorView): LinterDiagnostic[] => {
    const fileKey = resolveFileKeyForView(view, boundFilePath) || 'main.tex';
    if (view.state.doc.length > MAX_SYNC_LINT_DOC_CHARS) {
      if (fileKey) {
        diagnosticsCoordinator.clearLinterDiagnostics(fileKey);
      }
      return [];
    }
    const lintLookup = latexSymbolsIndex.getLintLookup();
    const cachedForView = viewLinterCache.get(view);
    // O(1) fast-path: CM6 `Text` is immutable; identical reference + symbols version + fileKey
    // skips both `doc.toString()` (O(|D|)) and FNV-1a hashing (O(|D|)).
    if (
      cachedForView &&
      cachedForView.docRef === view.state.doc &&
      cachedForView.symbolsVersion === lintLookup.version &&
      cachedForView.fileKey === fileKey
    ) {
      return cachedForView.diagnostics as LinterDiagnostic[];
    }

    const text = view.state.doc.toString();
    const inputHash = hashLinterInputFast(text, fileKey, lintLookup.version);

    if (cachedForView && cachedForView.inputHash === inputHash) {
      return cachedForView.diagnostics as LinterDiagnostic[];
    }
    if (
      !cachedForView &&
      instanceLastInputHash !== null &&
      inputHash === instanceLastInputHash
    ) {
      return instanceLastDiagnostics;
    }

    const results = runLocalLatexSyntaxLinter(text, {
      filePath: fileKey,
      knownBibKeysLower: lintLookup.knownBibKeysLower,
      knownLabelsSet: lintLookup.knownLabels,
      retractedByLowerKey: lintLookup.retractedByLowerKey,
    });

    instanceLastInputHash = inputHash;
    instanceLastDiagnostics = results;
    viewLinterCache.set(view, {
      inputHash,
      diagnostics: results,
      docRef: view.state.doc,
      symbolsVersion: lintLookup.version,
      fileKey,
    });

    // Sync linter results into diagnosticsCoordinator so Gutter, Lens, and Coordinator Guards have unified state
    if (fileKey) {
      const doc = view.state.doc;
      const normalizedPath = normalizeLatexPath(fileKey);
      diagnosticsCoordinator.ingestLinterDiagnostics(
        fileKey,
        results.map((item, idx) => {
          const line = doc.lineAt(Math.max(0, Math.min(item.from, doc.length)));
          return {
            id: `lint-${idx}-${line.number}`,
            file: fileKey,
            normalizedPath,
            line: line.number,
            column: item.from - line.from + 1,
            message: item.message,
            code: item.code,
            severity: item.severity === 'error' ? 'error' : 'warning',
            source: 'LaTeX Linter',
          };
        }),
      );
    }

    return results;
  };
}

/**
 * Creates the CodeMirror 6 Linter Extension for LaTeX with ChangeSet remapping
 */
export function createLatexLinterExtension(filePath?: string): Extension {
  return [
    createLatexLinterPlugin(filePath),
    linter(createLatexLinterSource(filePath), {
      delay: 300,
    }),
  ];
}
