/**
 * diagnostics-gutter.ts
 *
 * Unified CodeMirror 6 Diagnostics Gutter & Push Compiler Bridge powered by `@codemirror/lint`.
 *
 * Uses official `@codemirror/lint` primitives (`linter`, `lintGutter`, `forceLinting`, `Diagnostic`)
 * so both real-time `LaTeX Linter` checks and push-based CLSI Compiler logs share:
 * - A single auto-collapsing gutter column (`0px` width when clean).
 * - Accessible shape-distinct SVG icons (`error` ×, `warning` ⚠, `info` i).
 * - Built-in folded-range rollup (`widgetMarker` on collapsed `\section` / environments).
 * - Instant interactive hover popovers (`.cm-tooltip-lint`) with `Open Log` actions.
 */

import { foldedRanges } from '@codemirror/language';
import {
  forceLinting,
  linter,
  lintGutter,
  type Diagnostic,
} from '@codemirror/lint';
import {
  Facet,
  RangeSetBuilder,
  StateEffect,
  StateField,
  type Extension,
  type Text,
} from '@codemirror/state';
import {
  Decoration,
  EditorView,
  ViewPlugin,
  type DecorationSet,
  type ViewUpdate,
} from '@codemirror/view';
import {
  createFoldAwareMarkerFilter,
  editorCommandBus,
} from '@/features/editor/core';
import type { EditorDiagnosticItem } from '@/features/editor/domain/types/diagnostics.types';
import { diagnosticsCoordinator } from '@/features/editor/core/diagnostics/diagnostics.coordinator';

export interface DiagnosticsGutterOptions {
  filePath?: string;
  enabled?: boolean;
  getDiagnostics?: (filePath: string) => EditorDiagnosticItem[];
}

interface CompilerDiagnosticRange {
  from: number;
  to: number;
  item: EditorDiagnosticItem;
}

export interface CompilerDiagnosticsState {
  decorations: DecorationSet;
  items: CompilerDiagnosticRange[];
}

export const setCompilerDiagnosticsEffect = StateEffect.define<EditorDiagnosticItem[]>();
export const clearCompilerDiagnosticsEffect = StateEffect.define<void>();

type DiagnosticsLookupFn = (filePath: string) => EditorDiagnosticItem[];

interface DiagnosticsGutterBinding {
  readonly filePath: string;
  readonly getDiagnostics: DiagnosticsLookupFn;
}

const DEFAULT_DIAGNOSTICS_LOOKUP: DiagnosticsLookupFn = (fp: string) =>
  diagnosticsCoordinator.getDiagnosticsForFile(fp);

const diagnosticsBindingFacet = Facet.define<
  DiagnosticsGutterBinding,
  DiagnosticsGutterBinding | null
>({
  combine: (values) => values[0] ?? null,
});

const LOCAL_LINTER_SOURCES = new Set([
  'LaTeX Linter',
  'Retraction Watch Guard',
  'Retraction check',
  'linter',
]);

function isCompilerDiagnosticItem(item: EditorDiagnosticItem): boolean {
  return !item.source || !LOCAL_LINTER_SOURCES.has(item.source);
}

function cleanCompilerMessage(raw: string): string {
  return raw
    .replace(/^LaTeX\s+(?:Error|Warning):\s*/i, '')
    .replace(/^(?:Error|Warning)\s+on\s+line\s+\d+:\s*/i, '')
    .trim();
}

function resolveDiagnosticSpan(
  doc: Text,
  item: EditorDiagnosticItem,
): { from: number; to: number } {
  const lineNum = Math.max(1, Math.min(item.line || 1, doc.lines));
  const line = doc.line(lineNum);

  if (line.length === 0) {
    return { from: line.from, to: line.from };
  }

  if (item.highlightCommand) {
    const idx = line.text.indexOf(item.highlightCommand);
    if (idx >= 0) {
      const from = line.from + idx;
      const to = Math.min(line.to, from + item.highlightCommand.length);
      if (to > from) {
        return { from, to };
      }
    }
  }

  if (item.column && item.column > 0) {
    const clampedOffset = Math.min(item.column - 1, Math.max(0, line.length - 1));
    const from = line.from + clampedOffset;
    const to = Math.min(line.to, Math.max(from + 1, from + 8));
    if (to > from) {
      return { from, to };
    }
  }

  const leadingWhitespace = line.text.search(/\S/);
  const from =
    leadingWhitespace >= 0
      ? Math.min(line.from + leadingWhitespace, Math.max(line.from, line.to - 1))
      : line.from;
  const to = Math.min(line.to, Math.max(from + 1, from + 60));
  return { from, to };
}

function buildDecorationsFromSortedRanges(sortedRanges: readonly CompilerDiagnosticRange[]): DecorationSet {
  if (sortedRanges.length === 0) {
    return Decoration.none;
  }

  const builder = new RangeSetBuilder<Decoration>();
  for (const entry of sortedRanges) {
    if (entry.to <= entry.from || !entry.item.stale) {
      continue;
    }
    builder.add(
      entry.from,
      entry.to,
      Decoration.mark({
        attributes: {
          class: 'cm-compiler-diag-stale',
        },
      }),
    );
  }

  return builder.finish();
}

const EMPTY_COMPILER_DIAG_STATE: CompilerDiagnosticsState = {
  decorations: Decoration.none,
  items: [],
};

function buildCompilerDiagnosticsState(
  doc: Text,
  rawItems: EditorDiagnosticItem[],
): CompilerDiagnosticsState {
  const compilerItems = rawItems.filter(
    (item) =>
      isCompilerDiagnosticItem(item) &&
      typeof item.line === 'number' &&
      !Number.isNaN(item.line) &&
      item.line >= 1 &&
      item.line <= doc.lines,
  );
  if (compilerItems.length === 0) {
    return EMPTY_COMPILER_DIAG_STATE;
  }

  const items: CompilerDiagnosticRange[] = compilerItems.map((item) => {
    const { from, to } = resolveDiagnosticSpan(doc, item);
    return { from, to, item };
  });
  items.sort((a, b) => a.from - b.from || a.to - b.to);

  return {
    decorations: buildDecorationsFromSortedRanges(items),
    items,
  };
}

function overlapsTouchedRangeBinary(
  touchedRanges: ReadonlyArray<{ fromB: number; toB: number }>,
  lineFrom: number,
  lineTo: number,
): boolean {
  let lo = 0;
  let hi = touchedRanges.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (touchedRanges[mid].fromB <= lineTo) lo = mid + 1;
    else hi = mid;
  }
  return lo > 0 && touchedRanges[lo - 1].toB >= lineFrom;
}

export const compilerDiagnosticsField = StateField.define<CompilerDiagnosticsState>({
  create() {
    return EMPTY_COMPILER_DIAG_STATE;
  },
  update(value, tr) {
    for (const effect of tr.effects) {
      if (effect.is(clearCompilerDiagnosticsEffect)) {
        return value.items.length === 0 ? value : EMPTY_COMPILER_DIAG_STATE;
      }
      if (effect.is(setCompilerDiagnosticsEffect)) {
        return buildCompilerDiagnosticsState(tr.newDoc, effect.value);
      }
    }

    const prevBinding = tr.startState.facet(diagnosticsBindingFacet);
    const nextBinding = tr.state.facet(diagnosticsBindingFacet);
    if (prevBinding?.filePath !== nextBinding?.filePath) {
      if (!nextBinding?.filePath) {
        return value.items.length === 0 ? value : EMPTY_COMPILER_DIAG_STATE;
      }
      return buildCompilerDiagnosticsState(
        tr.newDoc,
        nextBinding.getDiagnostics(nextBinding.filePath),
      );
    }

    if (tr.docChanged && value.items.length > 0) {
      const touchedRanges: Array<{ fromB: number; toB: number }> = [];
      tr.changes.iterChangedRanges((_fromA, _toA, fromB, toB) => {
        touchedRanges.push({ fromB, toB });
      });

      const docLength = tr.newDoc.length;
      let anyChanged = false;
      let touchCursor = 0;
      let prevLineFrom = -1;
      let orderedAfterMapping = true;
      let prevMappedFrom = -1;
      let prevMappedTo = -1;

      const mappedItems: CompilerDiagnosticRange[] = value.items.map((entry) => {
        const { from, to, item } = entry;
        const mappedFrom = Math.max(0, Math.min(docLength, tr.changes.mapPos(from, 1)));
        const mappedToRaw =
          to > from
            ? Math.max(mappedFrom, Math.min(docLength, tr.changes.mapPos(to, -1)))
            : mappedFrom;
        const line = tr.newDoc.lineAt(mappedFrom);
        const mappedTo =
          to > from && mappedToRaw <= mappedFrom && line.length > 0
            ? Math.min(line.to, mappedFrom + 1)
            : mappedToRaw;

        let wasTouched = false;
        if (touchedRanges.length > 0) {
          if (line.from >= prevLineFrom) {
            prevLineFrom = line.from;
            while (touchCursor < touchedRanges.length && touchedRanges[touchCursor].toB < line.from) {
              touchCursor++;
            }
            wasTouched =
              touchCursor < touchedRanges.length &&
              touchedRanges[touchCursor].fromB <= line.to &&
              touchedRanges[touchCursor].toB >= line.from;
          } else {
            wasTouched = overlapsTouchedRangeBinary(touchedRanges, line.from, line.to);
          }
        }

        const nextStale = Boolean(item.stale) || wasTouched;
        if (
          mappedFrom < prevMappedFrom ||
          (mappedFrom === prevMappedFrom && mappedTo < prevMappedTo)
        ) {
          orderedAfterMapping = false;
        }
        prevMappedFrom = mappedFrom;
        prevMappedTo = mappedTo;

        if (
          mappedFrom === from &&
          mappedTo === to &&
          line.number === item.line &&
          Boolean(item.stale) === nextStale
        ) {
          return entry;
        }

        anyChanged = true;
        return {
          from: mappedFrom,
          to: mappedTo,
          item: {
            ...item,
            line: line.number,
            stale: nextStale,
          },
        };
      });

      if (!anyChanged) {
        const mappedDecos = value.decorations.map(tr.changes);
        return mappedDecos === value.decorations
          ? value
          : { decorations: mappedDecos, items: value.items };
      }

      if (!orderedAfterMapping) {
        mappedItems.sort((a, b) => a.from - b.from || a.to - b.to);
      }

      return {
        decorations: buildDecorationsFromSortedRanges(mappedItems),
        items: mappedItems,
      };
    }

    return value;
  },
  provide(field) {
    return EditorView.decorations.from(field, (state) => state.decorations);
  },
});

/**
 * GoF Adapter Pattern: translates a Flux `CompilerDiagnosticRange` push item
 * into `@codemirror/lint`'s `Diagnostic` pull contract + Command Bus `Action`.
 */
function adaptCompilerRangeToLintDiagnostic(entry: CompilerDiagnosticRange): Diagnostic {
  const severity =
    entry.item.severity === 'error'
      ? 'error'
      : entry.item.severity === 'warning'
        ? 'warning'
        : 'info';

  return {
    from: entry.from,
    to: entry.to,
    severity,
    message: cleanCompilerMessage(entry.item.message) || entry.item.message,
    markClass: entry.item.stale ? 'cm-compiler-diag-stale' : undefined,
    actions: [
      {
        name: 'Open Log',
        apply: () => {
          editorCommandBus.dispatch({
            type: 'compiler:open-logs',
            file: entry.item.file,
            line: entry.item.line,
            severity: entry.item.severity,
            message: entry.item.message,
          });
        },
      },
    ],
  };
}

function compilerLintSource(view: EditorView): readonly Diagnostic[] {
  const state = view.state.field(compilerDiagnosticsField, false);
  if (!state || state.items.length === 0) {
    return [];
  }
  return state.items.map(adaptCompilerRangeToLintDiagnostic);
}

const foldAwareLintMarkerFilter = createFoldAwareMarkerFilter();

const compilerLintBridge = linter(compilerLintSource, {
  needsRefresh(update: ViewUpdate) {
    return (
      update.state.field(compilerDiagnosticsField, false) !==
        update.startState.field(compilerDiagnosticsField, false) ||
      foldedRanges(update.state) !== foldedRanges(update.startState)
    );
  },
});

const immediateCompilerSyncPlugin = ViewPlugin.fromClass(
  class {
    constructor(view: EditorView) {
      const initial = view.state.field(compilerDiagnosticsField, false);
      if (initial && initial.items.length > 0) {
        queueMicrotask(() => {
          forceLinting(view);
        });
      }
    }

    update(update: ViewUpdate) {
      const hasCompilerOrFoldChange =
        foldedRanges(update.state) !== foldedRanges(update.startState) ||
        update.state.facet(diagnosticsBindingFacet)?.filePath !==
          update.startState.facet(diagnosticsBindingFacet)?.filePath ||
        update.transactions.some((tr) =>
          tr.effects.some(
            (e) =>
              e.is(setCompilerDiagnosticsEffect) ||
              e.is(clearCompilerDiagnosticsEffect),
          ),
        );
      if (hasCompilerOrFoldChange) {
        queueMicrotask(() => {
          forceLinting(update.view);
        });
      }
    }
  },
);

const gutterDiagnosticClickHandler = EditorView.domEventHandlers({
  click(event, view) {
    const target = event.target instanceof Element ? event.target : null;
    const markerEl = target?.closest('.cm-lint-marker');
    if (!markerEl) return false;

    const state = view.state.field(compilerDiagnosticsField, false);
    if (!state || state.items.length === 0) return false;

    const rect = markerEl.getBoundingClientRect();
    const block = view.lineBlockAtHeight(rect.top + rect.height / 2 - view.documentTop);
    const matching = state.items.filter(
      (entry) => entry.from <= block.to && entry.to >= block.from,
    );
    if (matching.length === 0) return false;

    const topEntry =
      matching.find((m) => m.item.severity === 'error') ??
      matching.find((m) => m.item.severity === 'warning') ??
      matching[0];

    editorCommandBus.dispatch({
      type: 'compiler:open-logs',
      file: topEntry.item.file,
      line: topEntry.item.line,
      severity: topEntry.item.severity,
      message: topEntry.item.message,
    });
    return true;
  },
});

const SVG_ERROR_MASK = `url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><defs><mask id="m"><rect width="16" height="16" fill="white"/><path d="M5.6 5.6l4.8 4.8M10.4 5.6l-4.8 4.8" stroke="black" stroke-width="1.6" stroke-linecap="round"/></mask></defs><circle cx="8" cy="8" r="6.5" fill="black" mask="url(%23m)"/></svg>')`;
const SVG_WARNING_MASK = `url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><defs><mask id="m"><rect width="16" height="16" fill="white"/><path d="M8 6.2v3.6" stroke="black" stroke-width="1.6" stroke-linecap="round"/><circle cx="8" cy="11.9" r="0.9" fill="black"/></mask></defs><path d="M8 1.8L14.8 13.8H1.2L8 1.8Z" fill="black" stroke="black" stroke-width="1.2" stroke-linejoin="round" mask="url(%23m)"/></svg>')`;
const SVG_INFO_MASK = `url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><defs><mask id="m"><rect width="16" height="16" fill="white"/><path d="M8 7.2v4" stroke="black" stroke-width="1.6" stroke-linecap="round"/><circle cx="8" cy="4.8" r="0.9" fill="black"/></mask></defs><circle cx="8" cy="8" r="6.5" fill="black" mask="url(%23m)"/></svg>')`;

const unifiedLintGutterTheme = EditorView.theme({
  '.cm-gutter.cm-gutter-lint': { width: 'auto', minWidth: '0' },
  '.cm-gutter.cm-gutter-lint .cm-gutterElement': { display: 'flex', padding: '0 3px 0 1px', alignItems: 'center', justifyContent: 'center' },
  '.cm-lint-marker': {
    display: 'block', width: '13px', height: '13px', cursor: 'pointer',
    maskRepeat: 'no-repeat', maskPosition: 'center', maskSize: '13px 13px',
    WebkitMaskRepeat: 'no-repeat', WebkitMaskPosition: 'center', WebkitMaskSize: '13px 13px',
  },
  '.cm-lint-marker-error': {
    content: 'none', backgroundColor: 'var(--destructive, #CF222E)', maskImage: SVG_ERROR_MASK, WebkitMaskImage: SVG_ERROR_MASK,
  },
  '.cm-lint-marker-warning': {
    content: 'none', backgroundColor: 'var(--warning, #9A6700)', maskImage: SVG_WARNING_MASK, WebkitMaskImage: SVG_WARNING_MASK,
  },
  '.cm-lint-marker-info': {
    content: 'none', backgroundColor: 'var(--primary, #0969DA)', maskImage: SVG_INFO_MASK, WebkitMaskImage: SVG_INFO_MASK,
  },
  '.cm-compiler-diag-stale': { opacity: '0.55' },
  '.cm-tooltip.cm-tooltip-lint': {
    backgroundColor: 'var(--popover)', color: 'var(--popover-foreground)', border: '1px solid var(--border)',
    borderRadius: '6px', boxShadow: 'var(--shadow-overlay)', fontFamily: 'var(--font-sans, system-ui, sans-serif)',
    fontSize: '12px', lineHeight: '1.45', maxWidth: '380px', overflow: 'hidden',
  },
  '.cm-diagnostic': { padding: '8px 10px', borderLeftWidth: '2px', borderLeftStyle: 'solid', borderLeftColor: 'var(--border)' },
  '.cm-diagnostic-error': { borderLeftColor: 'var(--destructive)' },
  '.cm-diagnostic-warning': { borderLeftColor: 'var(--warning)' },
  '.cm-diagnostic-info': { borderLeftColor: 'var(--primary)' },
  '.cm-diagnosticText': { display: 'block' },
  '.cm-diagnosticAction': {
    display: 'inline-flex', alignItems: 'center', backgroundColor: 'var(--background)', color: 'var(--foreground)',
    border: '1px solid var(--border)', borderRadius: '4px', padding: '2px 8px', fontSize: '11px',
    fontWeight: '500', marginLeft: '0', marginTop: '6px', cursor: 'pointer',
  },
  '.cm-diagnosticAction:hover': { backgroundColor: 'var(--muted)' },
  '.cm-diagnosticSource': { display: 'none' },
});

export function createDiagnosticsGutter(options: DiagnosticsGutterOptions = {}): Extension {
  const {
    filePath,
    enabled = true,
    getDiagnostics = DEFAULT_DIAGNOSTICS_LOOKUP,
  } = options;

  if (!enabled || !filePath) {
    return [];
  }

  return [
    diagnosticsBindingFacet.of({ filePath, getDiagnostics }),
    compilerDiagnosticsField.init((state) =>
      buildCompilerDiagnosticsState(state.doc, getDiagnostics(filePath)),
    ),
    compilerLintBridge,
    immediateCompilerSyncPlugin,
    lintGutter({
      hoverTime: 160,
      markerFilter: foldAwareLintMarkerFilter,
    }),
    gutterDiagnosticClickHandler,
    unifiedLintGutterTheme,
  ];
}
