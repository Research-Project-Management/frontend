/**
 * latex-language.ts
 *
 * CodeMirror 6 LaTeX language configuration (Engines Layer).
 * Location: `features/editor/engines/extensions/latex-language.ts`
 *
 * Uses @codemirror/legacy-modes/mode/stex for fast, robust LaTeX tokenization.
 * Provides line highlight StateField & visual theme for SyncTeX jumps and compiler error markings.
 */

import { StreamLanguage } from '@codemirror/language';
import { stex } from '@codemirror/legacy-modes/mode/stex';
import { StateField, RangeSet } from '@codemirror/state';
import {
  Decoration,
  type DecorationSet,
  EditorView,
  type GutterMarker,
  gutterLineClass,
} from '@codemirror/view';
import { highlightLineEffect, clearHighlightEffect } from '@/features/editor/core/engine/adapters/codemirror.adapter';
import { getGutterClassMarker } from '@/features/editor/core/engine/codemirror/gutter-primitives';

export const latexLanguage = StreamLanguage.define({
  ...stex,
  languageData: {
    commentTokens: { line: '%' },
  },
});

const synctexGutterMarker = getGutterClassMarker('cm-synctex-gutter-flash');
const errorGutterMarker = getGutterClassMarker('cm-error-gutter-flash');

const synctexLineDecoration = Decoration.line({
  attributes: { class: 'cm-synctex-flash' },
});

const errorLineDecoration = Decoration.line({
  attributes: { class: 'cm-error-line' },
});

interface LineFlashState {
  decorations: DecorationSet;
  gutterMarkers: RangeSet<GutterMarker>;
}

const EMPTY_FLASH_STATE: LineFlashState = {
  decorations: Decoration.none,
  gutterMarkers: RangeSet.empty,
};

const lineFlashStateField = StateField.define<LineFlashState>({
  create() {
    return EMPTY_FLASH_STATE;
  },
  update(state, tr) {
    let decorations = state.decorations.map(tr.changes);
    let gutterMarkers = state.gutterMarkers.map(tr.changes);
    for (const effect of tr.effects) {
      if (effect.is(highlightLineEffect)) {
        const { line, type } = effect.value;
        const totalLines = tr.state.doc.lines;
        if (line >= 1 && line <= totalLines) {
          const lineObj = tr.state.doc.line(line);
          const deco = type === 'synctex' ? synctexLineDecoration : errorLineDecoration;
          const gMarker = type === 'synctex' ? synctexGutterMarker : errorGutterMarker;
          decorations = RangeSet.of([deco.range(lineObj.from)]);
          gutterMarkers = RangeSet.of([gMarker.range(lineObj.from)]);
        }
      } else if (effect.is(clearHighlightEffect)) {
        return EMPTY_FLASH_STATE;
      }
    }
    return { decorations, gutterMarkers };
  },
  provide: (f) => [
    EditorView.decorations.from(f, (s) => s.decorations),
    gutterLineClass.from(f, (s) => s.gutterMarkers),
  ],
});

export const lineHighlightField = lineFlashStateField;

export const synctexHighlightTheme = EditorView.baseTheme({
  '.cm-synctex-flash': {
    position: 'relative',
    animation: 'cm-synctex-pulse 2.2s cubic-bezier(0.16, 1, 0.3, 1) forwards',
    borderRadius: '2px',
  },
  '.cm-error-line': {
    position: 'relative',
    animation: 'cm-error-pulse 1.8s cubic-bezier(0.16, 1, 0.3, 1) forwards',
    borderRadius: '2px',
  },
  '.cm-gutterElement.cm-synctex-gutter-flash': {
    backgroundColor: 'color-mix(in srgb, var(--primary) 22%, transparent)',
    color: 'var(--primary)',
    fontWeight: '600',
  },
  '.cm-gutterElement.cm-error-gutter-flash': {
    backgroundColor: 'color-mix(in srgb, var(--destructive) 20%, transparent)',
    color: 'var(--destructive)',
    fontWeight: '600',
  },
});
