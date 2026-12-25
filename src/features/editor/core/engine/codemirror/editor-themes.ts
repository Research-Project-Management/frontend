/**
 * editor-themes.ts
 *
 * Theme definitions and CodeMirror 6 theme extensions for workspace settings.
 * Supports 0ms live reconfiguration across all standard editor themes.
 */

import { EditorView } from '@codemirror/view';
import { type Extension } from '@codemirror/state';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags as t } from '@lezer/highlight';

// ── 1. Auto (Adapts to Workspace CSS Variables + Flux Tokens) ──────────────────
const autoThemeStyle = EditorView.theme({
  '&': {
    color: 'var(--foreground, #212121)',
    backgroundColor: 'var(--editor-bg, var(--canvas, #FCFCFB))',
  },
  '.cm-content': {
    caretColor: 'var(--foreground, #212121)',
  },
  '.cm-cursor, .cm-dropCursor': {
    borderLeftColor: 'var(--foreground, #212121)',
  },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
    backgroundColor: 'var(--editor-selection, #bfdbfe)',
  },
  '.cm-gutters': {
    backgroundColor: 'var(--editor-gutter, #EEF6FF)',
    color: 'var(--muted-foreground, #5A5A5A)',
    borderRight: '1px solid var(--editor-gutter-border, #CFE3FA)',
  },
  '&.cm-editor .cm-activeLine, .cm-activeLine': {
    backgroundColor: 'var(--editor-active-line, #e2f2ff)',
  },
  '&.cm-editor .cm-activeLineGutter, .cm-activeLineGutter': {
    backgroundColor: 'var(--editor-active-line-gutter, #D6EAFF)',
    color: 'var(--foreground, #212121)',
    fontWeight: '600',
  },
  '.cm-latex-env-name, .cm-latex-ref-key': {
    color: 'var(--editor-code-environment-ink, #9A6700)',
  },
  '.cm-latex-math-delim': {
    color: 'var(--editor-code-math-delimiter-ink, #0969DA)',
    fontWeight: '500',
  },
  '.cm-latex-math-body, .cm-latex-math-body *': {
    color: 'var(--editor-code-math-ink, #0550AE)',
  },
});

const autoHighlightStyle = HighlightStyle.define([
  { tag: t.comment, color: 'var(--editor-code-comment-ink, #6E7781)', fontStyle: 'italic' },
  { tag: [t.keyword, t.operatorKeyword, t.macroName, t.tagName, t.standard(t.name)], color: 'var(--editor-code-command-ink, #0969DA)' },
  { tag: [t.string, t.special(t.string)], color: 'var(--editor-code-string-ink, #1A7F37)' },
  { tag: [t.number, t.atom], color: 'var(--editor-code-environment-ink, #9A6700)' },
  { tag: [t.variableName, t.propertyName], color: 'var(--editor-code-math-ink, #0550AE)' },
  { tag: [t.bracket, t.punctuation], color: 'var(--editor-code-punctuation-ink, #57606A)' },
]);

const autoTheme: Extension = [
  autoThemeStyle,
  syntaxHighlighting(autoHighlightStyle),
];

// ── 2. Flux LaTeX Light (Default LaTeX Light) ────────────────────────────────
const latexLightStyle = EditorView.theme({
  '&': {
    color: 'var(--foreground, #212121)',
    backgroundColor: 'var(--editor-bg, var(--canvas, #FCFCFB))',
  },
  '.cm-content': {
    caretColor: 'var(--foreground, #212121)',
  },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
    backgroundColor: 'var(--editor-selection, #c8e1ff)',
  },
  '.cm-gutters': {
    backgroundColor: 'var(--editor-gutter, #EEF6FF)',
    color: 'var(--muted-foreground, #57606a)',
    borderRight: '1px solid var(--editor-gutter-border, #CFE3FA)',
  },
  '&.cm-editor .cm-activeLine, .cm-activeLine': {
    backgroundColor: 'var(--editor-active-line, #e2f2ff)',
  },
  '&.cm-editor .cm-activeLineGutter, .cm-activeLineGutter': {
    backgroundColor: '#D6EAFF',
    color: '#212121',
    fontWeight: '600',
  },
  '.cm-latex-env-name, .cm-latex-ref-key': {
    color: 'var(--editor-code-environment-ink, #9A6700)',
  },
  '.cm-latex-math-delim': {
    color: 'var(--editor-code-math-delimiter-ink, #0969DA)',
    fontWeight: '500',
  },
  '.cm-latex-math-body, .cm-latex-math-body *': {
    color: 'var(--editor-code-math-ink, #0550AE)',
  },
});

const latexLightHighlight = HighlightStyle.define([
  { tag: t.comment, color: 'var(--editor-code-comment-ink, #6E7781)', fontStyle: 'italic' },
  { tag: [t.keyword, t.operatorKeyword, t.macroName, t.tagName, t.standard(t.name)], color: 'var(--editor-code-command-ink, #0969DA)', fontWeight: '500' },
  { tag: [t.string, t.special(t.string)], color: 'var(--editor-code-string-ink, #1A7F37)' },
  { tag: [t.number, t.atom], color: 'var(--editor-code-environment-ink, #9A6700)' },
  { tag: [t.variableName, t.propertyName], color: 'var(--editor-code-math-ink, #0550AE)' },
  { tag: [t.bracket, t.punctuation], color: 'var(--editor-code-punctuation-ink, #57606A)' },
]);

const latexLightTheme: Extension = [
  latexLightStyle,
  syntaxHighlighting(latexLightHighlight),
];

// ── 3. Flux LaTeX Dark ───────────────────────────────────────────────────────
const latexDarkStyle = EditorView.theme({
  '&': {
    color: 'var(--foreground, #F0F0F0)',
    backgroundColor: 'var(--editor-bg, var(--canvas, #1A1A22))',
  },
  '.cm-content': {
    caretColor: 'var(--foreground, #F0F0F0)',
  },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
    backgroundColor: '#264f78',
  },
  '.cm-gutters': {
    backgroundColor: '#131B2E',
    color: '#8A8A8E',
    borderRight: '1px solid #1E2D4A',
  },
  '&.cm-editor .cm-activeLine, .cm-activeLine': {
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
  },
  '&.cm-editor .cm-activeLineGutter, .cm-activeLineGutter': {
    backgroundColor: 'rgba(56, 189, 248, 0.2)',
    color: '#F0F0F0',
    fontWeight: '600',
  },
  '.cm-latex-env-name, .cm-latex-ref-key': {
    color: 'var(--editor-code-environment-ink, #D29922)',
  },
  '.cm-latex-math-delim': {
    color: 'var(--editor-code-math-delimiter-ink, #58A6FF)',
    fontWeight: '500',
  },
  '.cm-latex-math-body, .cm-latex-math-body *': {
    color: 'var(--editor-code-math-ink, #A5D6FF)',
  },
}, { dark: true });

const latexDarkHighlight = HighlightStyle.define([
  { tag: t.comment, color: 'var(--editor-code-comment-ink, #8A8A8E)', fontStyle: 'italic' },
  { tag: [t.keyword, t.operatorKeyword, t.macroName, t.tagName, t.standard(t.name)], color: 'var(--editor-code-command-ink, #79B8FF)', fontWeight: '500' },
  { tag: [t.string, t.special(t.string)], color: 'var(--editor-code-string-ink, #3FB950)' },
  { tag: [t.number, t.atom], color: 'var(--editor-code-environment-ink, #D29922)' },
  { tag: [t.variableName, t.propertyName], color: 'var(--editor-code-math-ink, #A5D6FF)' },
  { tag: [t.bracket, t.punctuation], color: 'var(--editor-code-punctuation-ink, #8B949E)' },
]);

const latexDarkTheme: Extension = [
  latexDarkStyle,
  syntaxHighlighting(latexDarkHighlight),
];

// ── 4. Dracula ───────────────────────────────────────────────────────────────
const draculaStyle = EditorView.theme({
  '&': {
    color: '#f8f8f2',
    backgroundColor: '#282a36',
  },
  '.cm-content': {
    caretColor: '#f8f8f0',
  },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
    backgroundColor: '#44475a',
  },
  '.cm-gutters': {
    backgroundColor: '#21222c',
    color: '#6272a4',
    borderRight: '1px solid #343746',
  },
  '&.cm-editor .cm-activeLine, .cm-activeLine': {
    backgroundColor: '#44475a66',
  },
  '&.cm-editor .cm-activeLineGutter, .cm-activeLineGutter': {
    backgroundColor: '#44475a88',
    color: '#50fa7b',
  },
}, { dark: true });

const draculaHighlight = HighlightStyle.define([
  { tag: t.comment, color: '#6272a4', fontStyle: 'italic' },
  { tag: [t.keyword, t.operatorKeyword], color: '#ff79c6', fontWeight: '600' },
  { tag: [t.string, t.special(t.string)], color: '#f1fa8c' },
  { tag: [t.number, t.atom], color: '#bd93f9' },
  { tag: [t.macroName, t.tagName, t.standard(t.name)], color: '#50fa7b', fontWeight: '600' },
  { tag: [t.bracket, t.punctuation], color: '#f8f8f2' },
]);

const draculaTheme: Extension = [
  draculaStyle,
  syntaxHighlighting(draculaHighlight),
];

// ── 5. Monokai ───────────────────────────────────────────────────────────────
const monokaiStyle = EditorView.theme({
  '&': {
    color: '#f8f8f2',
    backgroundColor: '#272822',
  },
  '.cm-content': {
    caretColor: '#f8f8f0',
  },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
    backgroundColor: '#49483e',
  },
  '.cm-gutters': {
    backgroundColor: '#22231e',
    color: '#75715e',
    borderRight: '1px solid #3b3a32',
  },
  '&.cm-editor .cm-activeLine, .cm-activeLine': {
    backgroundColor: '#3e3d32',
  },
  '&.cm-editor .cm-activeLineGutter, .cm-activeLineGutter': {
    backgroundColor: '#49483e',
    color: '#a6e22e',
  },
}, { dark: true });

const monokaiHighlight = HighlightStyle.define([
  { tag: t.comment, color: '#75715e', fontStyle: 'italic' },
  { tag: [t.keyword, t.operatorKeyword], color: '#f92672', fontWeight: '600' },
  { tag: [t.string, t.special(t.string)], color: '#e6db74' },
  { tag: [t.number, t.atom], color: '#ae81ff' },
  { tag: [t.macroName, t.tagName, t.standard(t.name)], color: '#a6e22e', fontWeight: '600' },
  { tag: [t.bracket, t.punctuation], color: '#f8f8f2' },
]);

const monokaiTheme: Extension = [
  monokaiStyle,
  syntaxHighlighting(monokaiHighlight),
];

// ── 6. Solarized Light ───────────────────────────────────────────────────────
const solarizedLightStyle = EditorView.theme({
  '&': {
    color: '#657b83',
    backgroundColor: '#fdf6e3',
  },
  '.cm-content': {
    caretColor: '#586e75',
  },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
    backgroundColor: '#eee8d5',
  },
  '.cm-gutters': {
    backgroundColor: '#eee8d5',
    color: '#586e75',
    borderRight: '1px solid #ddd6c1',
  },
  '&.cm-editor .cm-activeLine, .cm-activeLine': {
    backgroundColor: '#07364210',
  },
  '&.cm-editor .cm-activeLineGutter, .cm-activeLineGutter': {
    backgroundColor: '#07364218',
    color: '#268bd2',
  },
});

const solarizedLightHighlight = HighlightStyle.define([
  { tag: t.comment, color: '#93a1a1', fontStyle: 'italic' },
  { tag: [t.keyword, t.operatorKeyword], color: '#859900', fontWeight: '600' },
  { tag: [t.string, t.special(t.string)], color: '#2aa198' },
  { tag: [t.number, t.atom], color: '#d33682' },
  { tag: [t.macroName, t.tagName, t.standard(t.name)], color: '#268bd2', fontWeight: '600' },
  { tag: [t.bracket, t.punctuation], color: '#657b83' },
]);

const solarizedLightTheme: Extension = [
  solarizedLightStyle,
  syntaxHighlighting(solarizedLightHighlight),
];

// ── 7. Solarized Dark ────────────────────────────────────────────────────────
const solarizedDarkStyle = EditorView.theme({
  '&': {
    color: '#93a1a1',
    backgroundColor: '#002b36',
  },
  '.cm-content': {
    caretColor: '#93a1a1',
  },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
    backgroundColor: '#073642',
  },
  '.cm-gutters': {
    backgroundColor: '#073642',
    color: '#839496',
    borderRight: '1px solid #0d4554',
  },
  '&.cm-editor .cm-activeLine, .cm-activeLine': {
    backgroundColor: '#07364288',
  },
  '&.cm-editor .cm-activeLineGutter, .cm-activeLineGutter': {
    backgroundColor: '#073642cc',
    color: '#2aa198',
  },
}, { dark: true });

const solarizedDarkHighlight = HighlightStyle.define([
  { tag: t.comment, color: '#839496', fontStyle: 'italic' },
  { tag: [t.keyword, t.operatorKeyword], color: '#859900', fontWeight: '600' },
  { tag: [t.string, t.special(t.string)], color: '#2aa198' },
  { tag: [t.number, t.atom], color: '#d33682' },
  { tag: [t.macroName, t.tagName, t.standard(t.name)], color: '#268bd2', fontWeight: '600' },
  { tag: [t.bracket, t.punctuation], color: '#93a1a1' },
]);

const solarizedDarkTheme: Extension = [
  solarizedDarkStyle,
  syntaxHighlighting(solarizedDarkHighlight),
];

// ── 8. GitHub Light ──────────────────────────────────────────────────────────
const githubLightStyle = EditorView.theme({
  '&': {
    color: '#24292f',
    backgroundColor: '#FCFCFB',
  },
  '.cm-content': {
    caretColor: '#0969da',
  },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
    backgroundColor: '#b6e3ff',
  },
  '.cm-gutters': {
    backgroundColor: '#f6f8fa',
    color: '#57606a',
    borderRight: '1px solid #d0d7de',
  },
  '&.cm-editor .cm-activeLine, .cm-activeLine': {
    backgroundColor: '#eaeef280',
  },
  '&.cm-editor .cm-activeLineGutter, .cm-activeLineGutter': {
    backgroundColor: '#eaeef2',
    color: '#24292f',
    fontWeight: '600',
  },
});

const githubLightHighlight = HighlightStyle.define([
  { tag: t.comment, color: '#57606a', fontStyle: 'italic' },
  { tag: [t.keyword, t.operatorKeyword], color: '#cf222e', fontWeight: '600' },
  { tag: [t.string, t.special(t.string)], color: '#116329' },
  { tag: [t.number, t.atom], color: '#0550ae' },
  { tag: [t.macroName, t.tagName, t.standard(t.name)], color: '#0550ae', fontWeight: '600' },
  { tag: [t.bracket, t.punctuation], color: '#24292f' },
]);

const githubLightTheme: Extension = [
  githubLightStyle,
  syntaxHighlighting(githubLightHighlight),
];

// ── 9. GitHub Dark ───────────────────────────────────────────────────────────
const githubDarkStyle = EditorView.theme({
  '&': {
    color: '#c9d1d9',
    backgroundColor: '#0d1117',
  },
  '.cm-content': {
    caretColor: '#58a6ff',
  },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
    backgroundColor: '#3b5070',
  },
  '.cm-gutters': {
    backgroundColor: '#161b22',
    color: '#6e7681',
    borderRight: '1px solid #21262d',
  },
  '&.cm-editor .cm-activeLine, .cm-activeLine': {
    backgroundColor: '#161b22',
  },
  '&.cm-editor .cm-activeLineGutter, .cm-activeLineGutter': {
    backgroundColor: '#1f242c',
    color: '#58a6ff',
  },
}, { dark: true });

const githubDarkHighlight = HighlightStyle.define([
  { tag: t.comment, color: '#8b949e', fontStyle: 'italic' },
  { tag: [t.keyword, t.operatorKeyword], color: '#ff7b72', fontWeight: '600' },
  { tag: [t.string, t.special(t.string)], color: '#a5d6ff' },
  { tag: [t.number, t.atom], color: '#79c0ff' },
  { tag: [t.macroName, t.tagName, t.standard(t.name)], color: '#d2a8ff', fontWeight: '600' },
  { tag: [t.bracket, t.punctuation], color: '#c9d1d9' },
]);

const githubDarkTheme: Extension = [
  githubDarkStyle,
  syntaxHighlighting(githubDarkHighlight),
];

/**
 * Registry Lookup Map of CodeMirror 6 Theme Extensions.
 * Eliminates multi-branch switch statements and enables O(1) theme resolution.
 */
const THEME_EXTENSION_REGISTRY: Readonly<Record<string, Extension>> = {
  auto: autoTheme,
  'latex-light': latexLightTheme,
  light: latexLightTheme,
  'latex-dark': latexDarkTheme,
  dark: latexDarkTheme,
  dracula: draculaTheme,
  monokai: monokaiTheme,
  'solarized-light': solarizedLightTheme,
  'solarized-dark': solarizedDarkTheme,
  'github-light': githubLightTheme,
  'github-dark': githubDarkTheme,
};

/**
 * Resolves a CodeMirror 6 Extension corresponding to a user theme setting.
 */
export function getThemeExtension(themeId: string): Extension {
  return THEME_EXTENSION_REGISTRY[themeId] ?? autoTheme;
}
