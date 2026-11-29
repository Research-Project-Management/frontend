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
import { diagnosticsCoordinator } from '../coordinator/diagnostics.coordinator';
import {
  type LinterDiagnostic,
  type LinterOptions,
} from '../model/latex-linter-core';
import { runLocalLatexSyntaxLinter } from '../model/local-latex-linter';

function hashLinterInput(text: string, options: LinterOptions = {}): string {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const bibSig = options.knownBibKeys?.length
    ? `${options.knownBibKeys.length}:${options.knownBibKeys.join(',')}`
    : '0';
  const labelSig = options.knownLabels?.length
    ? `${options.knownLabels.length}:${options.knownLabels.join(',')}`
    : '0';
  const retractedSize =
    options.retractedCitationsMap instanceof Map
      ? options.retractedCitationsMap.size
      : options.retractedCitationsMap
        ? Object.keys(options.retractedCitationsMap).length
        : 0;
  return `${options.projectId ?? ''}|${options.docId ?? ''}|${options.filePath ?? 'main.tex'}|${text.length}:${h >>> 0}|${bibSig}|${labelSig}|${retractedSize}`;
}

interface ViewLinterCacheEntry {
  inputHash: string;
  diagnostics: Diagnostic[];
}

const viewLinterCache = new WeakMap<EditorView, ViewLinterCacheEntry>();
const viewBoundFileKeyCache = new WeakMap<EditorView, string>();

function resolveFileKeyForView(view: EditorView, explicitFilePath?: string): string {
  const trimmedExplicit = explicitFilePath?.trim();
  if (trimmedExplicit) {
    return trimmedExplicit;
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

  const cachedKey = viewBoundFileKeyCache.get(view);
  if (cachedKey) {
    return cachedKey;
  }

  const activeDoc = usePageStore.getState().getActiveDocument();
  const fallbackKey = activeDoc?.path || activeDoc?.title || activeDoc?.id || '';
  if (fallbackKey) {
    viewBoundFileKeyCache.set(view, fallbackKey);
  }
  return fallbackKey;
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
    const text = view.state.doc.toString();
    const fileKey = resolveFileKeyForView(view, boundFilePath) || 'main.tex';

    const knownCitations = latexSymbolsIndex.getCitations();
    const knownBibKeys = knownCitations.length > 0 ? knownCitations.map((c: { key: string }) => c.key) : [];
    const knownLabels = latexSymbolsIndex.getLabels().map((l: { name: string }) => l.name);
    const retractedCitationsMap = latexSymbolsIndex.getRetractedCitationsMap();

    const inputHash = hashLinterInput(text, {
      filePath: fileKey,
      knownBibKeys,
      knownLabels,
      retractedCitationsMap,
    });

    const cachedForView = viewLinterCache.get(view);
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
      knownBibKeys,
      knownLabels,
      retractedCitationsMap,
    });

    instanceLastInputHash = inputHash;
    instanceLastDiagnostics = results;
    viewLinterCache.set(view, {
      inputHash,
      diagnostics: results,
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
