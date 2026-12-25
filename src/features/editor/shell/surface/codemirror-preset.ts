/**
 * codemirror-preset.ts
 *
 * Core CodeMirror 6 Extension Preset (Engines Layer).
 */

import { type Extension, type StateEffect, Compartment, EditorState, Facet, Prec } from '@codemirror/state';
import {
  EditorView,
  ViewPlugin,
  highlightActiveLineGutter,
  highlightActiveLine,
  rectangularSelection,
  crosshairCursor,
  keymap,
  tooltips,
} from '@codemirror/view';
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
  emacsStyleKeymap,
} from '@codemirror/commands';
import {
  foldKeymap,
  bracketMatching,
} from '@codemirror/language';
import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import { search, searchKeymap, highlightSelectionMatches } from '@codemirror/search';
import { latexLanguage, lineHighlightField, synctexHighlightTheme } from '@/features/editor/core/engine/extensions/latex-language';
import { latexSemanticHighlight } from '@/features/editor/core/engine/extensions/latex-semantic-highlight';
import { createLatexAutocompleteExtension } from '@/features/editor/core/engine/extensions/latex-autocomplete';
import { createLatexSmartPasteExtension } from '@/features/editor/core/engine/extensions/latex-smart-paste';
import {
  createDiagnosticsGutter,
  createLatexLinterExtension,
  createLatexErrorLensExtension,
} from '@/features/editor/subsystems/diagnostics';
import { latexMathHoverTooltip } from '@/features/editor/core/engine/extensions/latex-math-preview';
import { latexCitationHoverTooltip } from '@/features/editor/subsystems/citation';
import { createInlineDiffExtension } from '@/features/editor/core/engine/extensions/inline-diff';
import { createLatexFoldExtension } from '@/features/editor/core/engine/extensions/latex-folding';
import { createSpellingExtension } from '@/features/editor/subsystems/spelling';
import { createSelectionGutterActionsExtension } from '@/features/editor/core/engine/extensions/selection-gutter-actions';
import { getThemeExtension } from '@/features/editor/core/engine/codemirror/editor-themes';
import {
  editorBaseTheme,
  createTypographyExtension,
  createFoldGutter,
  createConfiguredLineNumbers,
  createVisualModeExtensions,
} from '@/features/editor/core/engine/codemirror/codemirror-base-theme';
import { latexFormattingKeymap } from '@/features/editor/core/engine/codemirror/latex-formatting.commands';

export { createVisualModeExtensions };

interface CodeMirrorPresetOptions {
  lineNumbers?: boolean;
  lineWrapping?: boolean;
  readOnly?: boolean;
  bracketMatching?: boolean;
  autoCloseBrackets?: boolean;
  highlightActiveLine?: boolean;
  vimMode?: boolean;
  keybinding?: 'standard' | 'vim' | 'emacs';
  enableMathPreview?: boolean;
  enableCitationHover?: boolean;
  enableAutocomplete?: boolean;
  enableLinter?: boolean;
  enableDiagnosticsGutter?: boolean;
  filePath?: string;
  enableInlineDiff?: boolean;
  enableFolding?: boolean;
  enableErrorLens?: boolean;
  enableSpellCheck?: boolean;
  enableSmartPaste?: boolean;
  projectId?: string;
  spellCheckLanguage?: string;
  editorTheme?: string;
  fontSize?: number;
  fontFamily?: string;
  lineHeight?: number;
  enableVisualMode?: boolean;
  compartments?: EditorCompartmentMap;
}

type VimRuntimeModule = typeof import('@replit/codemirror-vim');

declare global {
  interface Window {
    CodeMirrorVim?: { Vim: VimRuntimeModule['Vim'] };
  }
}

let cachedVimModule: VimRuntimeModule | null = null;
let inflightVimPromise: Promise<VimRuntimeModule | null> | null = null;

function loadVimRuntime(): Promise<VimRuntimeModule | null> {
  if (cachedVimModule) return Promise.resolve(cachedVimModule);
  if (inflightVimPromise) return inflightVimPromise;
  inflightVimPromise = import('@replit/codemirror-vim')
    .then((mod) => {
      cachedVimModule = mod;
      if (typeof window !== 'undefined') {
        window.CodeMirrorVim = { Vim: mod.Vim };
      }
      return mod;
    })
    .catch(() => null)
    .finally(() => {
      inflightVimPromise = null;
    });
  return inflightVimPromise;
}

function buildVimKeybindingExtension(compartments: EditorCompartmentMap): Extension {
  if (cachedVimModule) {
    return cachedVimModule.vim();
  }
  return ViewPlugin.fromClass(
    class {
      private destroyed = false;
      constructor(view: EditorView) {
        void loadVimRuntime().then((mod) => {
          if (this.destroyed || !mod || !view.dom?.isConnected) return;
          queueMicrotask(() => {
            if (this.destroyed || !view.dom?.isConnected) return;
            view.dispatch({
              effects: compartments.keybinding.reconfigure(mod.vim()),
            });
          });
        });
      }
      destroy() {
        this.destroyed = true;
      }
    },
  );
}

/**
 * Isolated Compartments for 0ms Dynamic Reconfiguration.
 * Allows toggling editor features without unmounting EditorView or losing undo history.
 * Use `createEditorCompartments()` for per-instance compartments across split panes.
 */
function createEditorCompartments() {
  return {
    readOnly: new Compartment(),
    lineNumbers: new Compartment(),
    lineWrapping: new Compartment(),
    keybinding: new Compartment(),
    bracketMatching: new Compartment(),
    highlightActiveLine: new Compartment(),
    autocomplete: new Compartment(),
    linter: new Compartment(),
    diagnosticsGutter: new Compartment(),
    mathPreview: new Compartment(),
    citationHover: new Compartment(),
    inlineDiff: new Compartment(),
    folding: new Compartment(),
    errorLens: new Compartment(),
    spellCheck: new Compartment(),
    smartPaste: new Compartment(),
    theme: new Compartment(),
    typography: new Compartment(),
    visualMode: new Compartment(),
  };
}

type EditorCompartmentMap = ReturnType<typeof createEditorCompartments>;

export const editorCompartments: EditorCompartmentMap = createEditorCompartments();

const editorCompartmentsFacet = Facet.define<EditorCompartmentMap, EditorCompartmentMap>({
  combine: (values) => values[0] ?? editorCompartments,
});

function getViewCompartments(view?: EditorView | null): EditorCompartmentMap {
  return view?.state.facet(editorCompartmentsFacet) ?? editorCompartments;
}

function buildReadOnlyExtensions(readOnly: boolean): Extension[] {
  return [EditorState.readOnly.of(readOnly), EditorView.editable.of(!readOnly)];
}

/**
 * Generates an immutable Extension[] array for CodeMirror 6 EditorState creation.
 */
export function createCodeMirrorPreset(options: CodeMirrorPresetOptions = {}): Extension[] {
  const {
    readOnly = false,
    lineNumbers: showLineNumbersOption = true,
    lineWrapping = true,
    bracketMatching: enableBracketMatching = true,
    autoCloseBrackets: enableAutoCloseBrackets = true,
    highlightActiveLine: enableHighlightActive = true,
    vimMode = false,
    keybinding = 'standard',
    enableMathPreview = true,
    enableCitationHover = true,
    enableAutocomplete = true,
    enableLinter = true,
    filePath,
    enableDiagnosticsGutter = Boolean(filePath),
    enableInlineDiff = true,
    enableFolding = true,
    enableErrorLens = false,
    enableSpellCheck = true,
    enableSmartPaste = true,
    projectId,
    spellCheckLanguage = 'en_US',
    editorTheme = 'auto',
    fontSize = 14,
    fontFamily,
    lineHeight,
    enableVisualMode = false,
    compartments = createEditorCompartments(),
  } = options;

  const showLineNumbers = showLineNumbersOption ?? true;

  const extensions: Extension[] = [
    editorCompartmentsFacet.of(compartments),
    editorBaseTheme,
    tooltips({
      parent: typeof document !== 'undefined' ? document.body : undefined,
      position: 'fixed',
    }),
    history(),
    EditorState.allowMultipleSelections.of(true),
    search({ top: false }),
    highlightSelectionMatches({ wholeWords: true, minSelectionLength: 2 }),
    createSelectionGutterActionsExtension(),
    rectangularSelection(),
    crosshairCursor(),
    latexLanguage,
    latexSemanticHighlight,
    lineHighlightField,
    synctexHighlightTheme,
    keymap.of([
      ...latexFormattingKeymap,
      indentWithTab,
      ...defaultKeymap,
      ...historyKeymap,
      ...foldKeymap,
      ...searchKeymap,
      ...closeBracketsKeymap,
    ]),
    compartments.readOnly.of(buildReadOnlyExtensions(readOnly)),
    compartments.keybinding.of(
      keybinding === 'vim' || (vimMode && keybinding !== 'emacs')
        ? buildVimKeybindingExtension(compartments)
        : keybinding === 'emacs'
          ? Prec.highest(keymap.of(emacsStyleKeymap))
          : [],
    ),
    compartments.lineNumbers.of(
      showLineNumbers ? [createConfiguredLineNumbers(), highlightActiveLineGutter()] : [],
    ),
    compartments.lineWrapping.of(lineWrapping ? EditorView.lineWrapping : []),
    compartments.bracketMatching.of(
      enableBracketMatching
        ? enableAutoCloseBrackets
          ? [bracketMatching(), closeBrackets()]
          : [bracketMatching()]
        : [],
    ),
    compartments.highlightActiveLine.of(
      enableHighlightActive ? highlightActiveLine() : [],
    ),
    compartments.autocomplete.of(
      enableAutocomplete ? createLatexAutocompleteExtension() : [],
    ),
    compartments.linter.of(
      enableLinter ? createLatexLinterExtension(filePath) : [],
    ),
    compartments.diagnosticsGutter.of(
      enableDiagnosticsGutter
        ? createDiagnosticsGutter({ filePath, enabled: true })
        : [],
    ),
    compartments.mathPreview.of(
      !enableVisualMode && enableMathPreview ? latexMathHoverTooltip : [],
    ),
    compartments.citationHover.of(
      enableCitationHover ? latexCitationHoverTooltip : [],
    ),
    compartments.inlineDiff.of(
      enableInlineDiff ? createInlineDiffExtension() : [],
    ),
    compartments.folding.of(
      enableFolding ? [createFoldGutter(), createLatexFoldExtension()] : [],
    ),
    compartments.errorLens.of(
      enableErrorLens ? createLatexErrorLensExtension() : [],
    ),
    compartments.spellCheck.of(
      enableSpellCheck
        ? createSpellingExtension({ projectId, language: spellCheckLanguage, enabled: true })
        : EditorView.contentAttributes.of({ spellcheck: 'false' }),
    ),
    compartments.smartPaste.of(
      enableSmartPaste ? createLatexSmartPasteExtension({ projectId, enableSmartPaste: true }) : [],
    ),
    compartments.theme.of(getThemeExtension(editorTheme)),
    compartments.typography.of(createTypographyExtension(fontSize, fontFamily, lineHeight)),
    compartments.visualMode.of(
      enableVisualMode ? createVisualModeExtensions() : [],
    ),
  ];

  return extensions;
}

  export function reconfigureVisualMode(
  view: EditorView,
  enabled: boolean,
  compartments: EditorCompartmentMap = getViewCompartments(view),
  showLineNumbers = true,
): void {
  view.dispatch({
    effects: [
      compartments.visualMode.reconfigure(
        enabled ? createVisualModeExtensions() : [],
      ),
      compartments.lineNumbers.reconfigure(
        showLineNumbers
          ? [createConfiguredLineNumbers(), highlightActiveLineGutter()]
          : [],
      ),
      EditorView.scrollIntoView(view.state.selection.main.head, { y: 'center' }),
    ],
  });
}

export function reconfigureErrorLens(
  view: EditorView,
  enabled: boolean,
  compartments: EditorCompartmentMap = getViewCompartments(view),
): void {
  view.dispatch({
    effects: compartments.errorLens.reconfigure(
      enabled ? createLatexErrorLensExtension() : [],
    ),
  });
}

export interface EditorRuntimeConfig {
  readOnly: boolean;
  lineNumbers: boolean;
  lineWrapping: boolean;
  keybinding: 'standard' | 'vim' | 'emacs';
  spellCheck: boolean;
  spellCheckLanguage?: string;
  spaceId?: string;
  projectId?: string;
  smartPaste?: boolean;
  editorTheme: string;
  fontSize: number;
  fontFamily?: string;
  lineHeight?: number;
  visualMode: boolean;
  errorLensEnabled: boolean;
  autoCloseBrackets?: boolean;
  enableMathPreview?: boolean;
  enableAutocomplete?: boolean;
  enableLinter?: boolean;
  enableDiagnosticsGutter?: boolean;
  filePath?: string;
}

interface CompartmentReconfigStrategy {
  readonly key: keyof EditorCompartmentMap;
  isDirty(prev: EditorRuntimeConfig, next: EditorRuntimeConfig): boolean;
  build(next: EditorRuntimeConfig, compartments: EditorCompartmentMap): Extension;
}

/**
 * GoF Strategy Registry Pattern: declarative table of dynamic compartment strategies.
 * Adding or adjusting a compartment's dirty predicate and builder happens in one place
 * instead of maintaining a sprawling procedural `if/else` cascade.
 */
const COMPARTMENT_RECONFIG_STRATEGIES: readonly CompartmentReconfigStrategy[] = [
  {
    key: 'readOnly',
    isDirty: (prev, next) => prev.readOnly !== next.readOnly,
    build: (next) => buildReadOnlyExtensions(next.readOnly),
  },
  {
    key: 'visualMode',
    isDirty: (prev, next) => prev.visualMode !== next.visualMode,
    build: (next) => (next.visualMode ? createVisualModeExtensions() : []),
  },
  {
    key: 'lineNumbers',
    isDirty: (prev, next) => prev.lineNumbers !== next.lineNumbers,
    build: (next) =>
      next.lineNumbers
        ? [createConfiguredLineNumbers(), highlightActiveLineGutter()]
        : [],
  },
  {
    key: 'lineWrapping',
    isDirty: (prev, next) => prev.lineWrapping !== next.lineWrapping,
    build: (next) => (next.lineWrapping ? EditorView.lineWrapping : []),
  },
  {
    key: 'keybinding',
    isDirty: (prev, next) => prev.keybinding !== next.keybinding,
    build: (next, compartments) =>
      next.keybinding === 'vim'
        ? buildVimKeybindingExtension(compartments)
        : next.keybinding === 'emacs'
          ? Prec.highest(keymap.of(emacsStyleKeymap))
          : [],
  },
  {
    key: 'spellCheck',
    isDirty: (prev, next) =>
      prev.spellCheck !== next.spellCheck ||
      prev.spellCheckLanguage !== next.spellCheckLanguage ||
      prev.projectId !== next.projectId,
    build: (next) =>
      next.spellCheck
        ? createSpellingExtension({
            projectId: next.projectId,
            language: next.spellCheckLanguage,
            enabled: true,
          })
        : EditorView.contentAttributes.of({ spellcheck: 'false' }),
  },
  {
    key: 'theme',
    isDirty: (prev, next) => prev.editorTheme !== next.editorTheme,
    build: (next) => getThemeExtension(next.editorTheme),
  },
  {
    key: 'typography',
    isDirty: (prev, next) =>
      prev.fontSize !== next.fontSize ||
      prev.fontFamily !== next.fontFamily ||
      prev.lineHeight !== next.lineHeight,
    build: (next) =>
      createTypographyExtension(next.fontSize, next.fontFamily, next.lineHeight),
  },
  {
    key: 'errorLens',
    isDirty: (prev, next) => prev.errorLensEnabled !== next.errorLensEnabled,
    build: (next) => (next.errorLensEnabled ? createLatexErrorLensExtension() : []),
  },
  {
    key: 'bracketMatching',
    isDirty: (prev, next) =>
      (prev.autoCloseBrackets ?? true) !== (next.autoCloseBrackets ?? true),
    build: (next) =>
      (next.autoCloseBrackets ?? true)
        ? [bracketMatching(), closeBrackets()]
        : [bracketMatching()],
  },
  {
    key: 'mathPreview',
    isDirty: (prev, next) =>
      (!prev.visualMode && (prev.enableMathPreview ?? true)) !==
      (!next.visualMode && (next.enableMathPreview ?? true)),
    build: (next) =>
      !next.visualMode && (next.enableMathPreview ?? true)
        ? latexMathHoverTooltip
        : [],
  },
  {
    key: 'autocomplete',
    isDirty: (prev, next) =>
      (prev.enableAutocomplete ?? true) !== (next.enableAutocomplete ?? true),
    build: (next) =>
      (next.enableAutocomplete ?? true) ? createLatexAutocompleteExtension() : [],
  },
  {
    key: 'linter',
    isDirty: (prev, next) =>
      (prev.enableLinter ?? true) !== (next.enableLinter ?? true) ||
      ((next.enableLinter ?? true) && prev.filePath !== next.filePath),
    build: (next) => ((next.enableLinter ?? true) ? createLatexLinterExtension(next.filePath) : []),
  },
  {
    key: 'diagnosticsGutter',
    isDirty: (prev, next) => {
      const prevEnabled = prev.enableDiagnosticsGutter ?? Boolean(prev.filePath);
      const nextEnabled = next.enableDiagnosticsGutter ?? Boolean(next.filePath);
      return (
        prevEnabled !== nextEnabled ||
        (nextEnabled && prev.filePath !== next.filePath)
      );
    },
    build: (next) =>
      (next.enableDiagnosticsGutter ?? Boolean(next.filePath))
        ? createDiagnosticsGutter({ filePath: next.filePath, enabled: true })
        : [],
  },
  {
    key: 'smartPaste',
    isDirty: (prev, next) =>
      (prev.smartPaste ?? true) !== (next.smartPaste ?? true) ||
      prev.spaceId !== next.spaceId ||
      (next.smartPaste !== undefined && prev.projectId !== next.projectId),
    build: (next) =>
      (next.smartPaste ?? true)
        ? createLatexSmartPasteExtension({
            spaceId: next.spaceId,
            projectId: next.projectId,
            enableSmartPaste: true,
          })
        : [],
  },
];

function computeCompartmentReconfigEffects(
  prev: EditorRuntimeConfig,
  next: EditorRuntimeConfig,
  compartments: EditorCompartmentMap = editorCompartments,
): StateEffect<unknown>[] {
  const effects: StateEffect<unknown>[] = [];
  for (const strategy of COMPARTMENT_RECONFIG_STRATEGIES) {
    if (strategy.isDirty(prev, next)) {
      effects.push(
        compartments[strategy.key].reconfigure(strategy.build(next, compartments)),
      );
    }
  }
  return effects;
}

export function reconfigureEditorCompartments(
  view: EditorView,
  prev: EditorRuntimeConfig,
  next: EditorRuntimeConfig,
  additionalEffects: StateEffect<unknown>[] = [],
  compartments: EditorCompartmentMap = getViewCompartments(view),
): number {
  const effects = [
    ...computeCompartmentReconfigEffects(prev, next, compartments),
    ...additionalEffects,
  ];
  if (effects.length === 0) {
    return 0;
  }
  view.dispatch({ effects });
  return effects.length;
}
