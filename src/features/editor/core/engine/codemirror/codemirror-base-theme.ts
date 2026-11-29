/**
 * codemirror-base-theme.ts
 *
 * Base layout theme, typography theme, fold gutter markers, line number interactions,
 * and visual mode extension bundle for CodeMirror 6.
 */

import { type Extension } from '@codemirror/state';
import { EditorView, lineNumbers } from '@codemirror/view';
import { foldGutter } from '@codemirror/language';
import {
  cloneFoldMarkerDOM,
  handleLineNumberMouseDown,
} from './gutter-primitives';
import { latexVisualHeadings } from '@/features/editor/core/engine/extensions/latex-visual-headings';
import { latexVisualMath } from '@/features/editor/core/engine/extensions/latex-visual-math';
import { latexVisualCitations } from '@/features/editor/core/engine/extensions/latex-visual-citations';
import { latexVisualDocumentShell } from '@/features/editor/core/engine/extensions/latex-visual-document-shell';
import { latexVisualEnvironments } from '@/features/editor/core/engine/extensions/latex-visual-environments';
import { latexVisualFloats } from '@/features/editor/core/engine/extensions/latex-visual-floats';

export const editorBaseTheme = EditorView.theme({
  '&': {
    flex: '1 1 0%',
    minHeight: '0',
    height: '100%',
    backgroundColor: 'var(--editor-bg, var(--canvas, #FCFCFB))',
  },
  '.cm-scroller': {
    flex: '1 1 0%',
    minHeight: '0',
    height: '100%',
    overflowX: 'auto',
    overflowY: 'auto',
    fontFamily: 'inherit',
  },
  '.cm-content': {
    padding: '0 0 32px 0',
    flexGrow: '1',
    minWidth: '0',
    boxSizing: 'border-box',
  },
  '.cm-line': {
    padding: '1px 8px',
    boxSizing: 'border-box',
  },
  '&.cm-editor .cm-activeLine, .cm-activeLine': {
    padding: '1px 8px',
    boxSizing: 'border-box',
  },
  '.cm-gutters': {
    borderRight: '1px solid var(--editor-gutter-border, #CFE3FA)',
    backgroundColor: 'var(--editor-gutter, #EEF6FF)',
    color: 'var(--muted-foreground, #57606a)',
    fontFamily:
      'var(--font-ibm-plex-mono), "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
    userSelect: 'none',
    padding: '0',
  },
  '.cm-gutterElement': {
    display: 'flex !important',
    alignItems: 'flex-start',
    overflow: 'hidden',
    color: 'var(--muted-foreground, #57606a)',
    fontFamily: 'inherit',
    boxSizing: 'border-box',
  },
  '.cm-gutterElement[style*="height: 0px"]': {
    visibility: 'hidden !important',
    overflow: 'hidden !important',
  },
  '.cm-gutter.cm-foldGutter': {
    width: '14px',
    minWidth: '14px',
  },
  '.cm-gutter.cm-foldGutter .cm-gutterElement': {
    justifyContent: 'center',
    padding: '0 2px 0 0',
    width: '14px',
    minWidth: '14px',
    cursor: 'pointer',
  },
  '.cm-gutter.cm-lineNumbers': {
    minWidth: '40px',
  },
  '.cm-lineNumbers .cm-gutterElement': {
    justifyContent: 'flex-end',
    padding: '0 4px 0 8px',
    minWidth: '38px',
    fontVariantNumeric: 'tabular-nums',
    cursor: 'pointer',
  },
  '.cm-fold-marker': {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '14px',
    height: '14px',
    marginTop: 'calc((var(--cm-line-height, 1.54) * 1em - 14px) / 2)',
    borderRadius: '3px',
    color: 'var(--muted-foreground, #57606a)',
  },
  '.cm-fold-marker.cm-fold-open': {
    opacity: '0',
  },
  '.cm-gutters:hover .cm-fold-marker.cm-fold-open': {
    opacity: '0.45',
  },
  '.cm-fold-marker.cm-fold-open:hover': {
    opacity: '1 !important',
    color: 'var(--foreground)',
    backgroundColor: 'var(--muted, rgba(125, 125, 125, 0.2))',
  },
  '.cm-fold-marker.cm-fold-closed': {
    opacity: '1',
    color: 'var(--primary, #0969DA)',
  },
  '.cm-fold-marker.cm-fold-closed:hover': {
    opacity: '1 !important',
    backgroundColor: 'var(--muted, rgba(125, 125, 125, 0.2))',
  },
  '.cm-foldGutter span': {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    lineHeight: '1',
  },
  '.cm-foldPlaceholder': {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    verticalAlign: 'middle',
    height: '1.15em',
    lineHeight: '1',
    padding: '0 4px',
    margin: '0 2px',
    border: '1px solid var(--border, #d0d7de)',
    borderRadius: '3px',
    backgroundColor: 'var(--muted, #f6f8fa)',
    color: 'var(--muted-foreground, #57606a)',
    fontSize: '0.85em',
    cursor: 'pointer',
  },
  '.cm-activeLineGutter': {
    color: 'var(--primary, #0969DA)',
    fontWeight: '600',
  },
  '.cm-panels': {
    backgroundColor: 'var(--background)',
    color: 'var(--foreground)',
  },
  '.cm-panels.cm-panels-top': {
    borderBottom: '1px solid var(--border)',
  },
  '.cm-panels.cm-panels-bottom': {
    borderTop: '1px solid var(--border)',
  },
  '.cm-panel.cm-search': {
    padding: '6px 12px',
    backgroundColor: 'var(--background)',
    color: 'var(--foreground)',
    fontSize: '12px',
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: '6px',
  },
  '.cm-panel.cm-search input': {
    backgroundColor: 'var(--background)',
    color: 'var(--foreground)',
    border: '1px solid var(--border)',
    borderRadius: '4px',
    padding: '2px 8px',
    fontSize: '12px',
    outline: 'none',
  },
  '.cm-panel.cm-search input:focus': {
    borderColor: 'var(--primary, #0969DA)',
  },
  '.cm-panel.cm-search button': {
    backgroundColor: 'var(--muted)',
    color: 'var(--foreground)',
    border: '1px solid var(--border)',
    borderRadius: '4px',
    padding: '2px 8px',
    fontSize: '11px',
    cursor: 'pointer',
    fontWeight: '500',
  },
  '.cm-panel.cm-search button:hover': {
    backgroundColor: 'var(--accent)',
  },
  '.cm-panel.cm-search label': {
    fontSize: '11px',
    color: 'var(--muted-foreground)',
    display: 'inline-flex',
    alignItems: 'center',
    gap: '3px',
    cursor: 'pointer',
  },
  '.cm-searchMatch': {
    backgroundColor: 'color-mix(in srgb, var(--warning) 28%, transparent)',
    borderRadius: '2px',
  },
  '.cm-searchMatch.cm-searchMatch-selected': {
    backgroundColor: 'color-mix(in srgb, var(--warning) 48%, transparent)',
    outline: '1px solid var(--warning)',
  },
  '.cm-selectionMatch': {
    backgroundColor: 'color-mix(in srgb, var(--primary) 10%, transparent)',
    outline: '1px solid color-mix(in srgb, var(--primary) 35%, transparent)',
    borderRadius: '2px',
  },
});

const FONT_STACK_MAP: Record<string, string> = {
  opendyslexic: 'OpenDyslexic, OpenDyslexicMono',
  fira: 'Fira Code',
  jetbrains: 'JetBrains Mono',
  'source-code': 'Source Code Pro',
  consolas: 'Consolas',
  courier: 'Courier New',
  inconsolata: 'Inconsolata',
};

export function createTypographyExtension(
  fontSize: number = 13,
  fontFamily?: string,
  lineHeight?: number,
): Extension {
  const customFont = fontFamily ? (FONT_STACK_MAP[fontFamily] ?? fontFamily) : undefined;
  const fallbackStack =
    'var(--font-ibm-plex-mono), "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

  const fontStack =
    customFont && customFont.trim().length > 0 && customFont !== 'default'
      ? `${customFont.includes(',') ? customFont : `"${customFont}"`}, ${fallbackStack}`
      : fallbackStack;

  const effectiveLineHeight = lineHeight ? `${lineHeight}` : '1.54';

  return EditorView.theme({
    '&': {
      fontSize: `${fontSize}px`,
      '--cm-line-height': effectiveLineHeight,
    },
    '.cm-scroller': {
      fontFamily: fontStack,
    },
    '.cm-content, .cm-gutters, .cm-gutter, .cm-gutterElement': {
      fontSize: `${fontSize}px`,
      lineHeight: effectiveLineHeight,
      fontFamily: fontStack,
    },
    '.cm-line': {
      lineHeight: effectiveLineHeight,
      fontFamily: fontStack,
    },
  });
}

export function createFoldGutter(): Extension {
  return foldGutter({
    markerDOM: (open) => cloneFoldMarkerDOM(open),
  });
}

/**
 * Creates configured lineNumbers extension delegating pointer lifecycle
 * to `handleLineNumberMouseDown` (GoF State Pattern: Click, Shift+Click & Drag-Select).
 */
export function createConfiguredLineNumbers(): Extension {
  return lineNumbers({
    domEventHandlers: {
      mousedown(view, line, event) {
        return handleLineNumberMouseDown(view, line.from, event);
      },
    },
  });
}

export const visualModeTheme = EditorView.theme({
  '&': {
    backgroundColor: 'var(--canvas)',
    color: 'var(--foreground)',
  },
  '.cm-scroller': {
    backgroundColor: 'var(--canvas)',
  },
  '.cm-gutters': {
    backgroundColor: 'var(--panel)',
    color: 'var(--muted-foreground)',
    borderRight: '1px solid var(--border)',
  },
  '&.cm-editor .cm-activeLineGutter, .cm-activeLineGutter': {
    backgroundColor: 'transparent',
    color: 'var(--foreground)',
  },
  '.cm-fold-marker': {
    marginTop: 'calc((1.68em - 14px) / 2)',
  },
  '&.cm-editor .cm-activeLine, .cm-activeLine': {
    backgroundColor: 'transparent',
  },
  '.cm-content': {
    fontFamily: 'var(--font-serif), Georgia, Cambria, "Times New Roman", Times, serif',
    fontSize: '15px',
    fontWeight: '400',
    lineHeight: '1.68',
    color: 'var(--foreground)',
    backgroundColor: 'var(--canvas)',
    maxWidth: '740px',
    minHeight: '100%',
    margin: '0 auto',
    padding: '0 36px 64px 36px',
  },
  '.cm-line': {
    fontFamily: 'var(--font-serif), Georgia, Cambria, "Times New Roman", Times, serif',
  },
});

export function createVisualModeExtensions(): Extension[] {
  return [
    EditorView.editorAttributes.of({ class: 'cm-visual-mode-root' }),
    visualModeTheme,
    [
      latexVisualDocumentShell(),
      latexVisualHeadings(),
      latexVisualEnvironments(),
      latexVisualFloats(),
    ],
    latexVisualMath(),
    latexVisualCitations(),
  ];
}
