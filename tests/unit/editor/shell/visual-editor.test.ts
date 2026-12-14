import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { useSettingsStore, editorCommandBus } from '@/features/editor/core';
import {
  createCodeMirrorPreset,
  reconfigureVisualMode,
  createVisualModeExtensions,
} from '@/features/editor/shell/surface/codemirror-preset';
import {
  findMatchingBrace,
  latexVisualHeadings,
} from '@/features/editor/core/engine/extensions/latex-visual-headings';
import { latexVisualMath } from '@/features/editor/core/engine/extensions/latex-visual-math';
import { latexVisualCitations } from '@/features/editor/core/engine/extensions/latex-visual-citations';
import { latexVisualFloats } from '@/features/editor/core/engine/extensions/latex-visual-floats';
import { CodeMirrorEngineAdapter } from '@/features/editor/core/engine/adapters/codemirror.adapter';

describe('CodeMirror 6 Visual Mode, Balanced-Brace Parser & Mode Toggle', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    useSettingsStore.setState({ editorMode: 'code' });
  });

  afterEach(() => {
    container.remove();
    vi.clearAllMocks();
  });

  describe('1. Settings Store editorMode & Command Bus Delegation', () => {
    it('toggles between code and visual modes and dispatches visual/citation commands', () => {
      expect(useSettingsStore.getState().editorMode).toBe('code');
      useSettingsStore.getState().toggleEditorMode();
      expect(useSettingsStore.getState().editorMode).toBe('visual');
      useSettingsStore.getState().toggleEditorMode();
      expect(useSettingsStore.getState().editorMode).toBe('code');

      const visualListener = vi.fn();
      const unsubVisual = editorCommandBus.subscribe('editor:visual-command', visualListener);
      editorCommandBus.dispatch({ type: 'editor:visual-command', command: 'heading', level: 2 });
      expect(visualListener).toHaveBeenCalledWith({
        type: 'editor:visual-command',
        command: 'heading',
        level: 2,
      });
      unsubVisual();

      const citeListener = vi.fn();
      const unsubCite = editorCommandBus.subscribe('editor:insert-citation', citeListener);
      editorCommandBus.dispatch({ type: 'editor:insert-citation', bibKey: 'knuth1984' });
      expect(citeListener).toHaveBeenCalledWith({
        type: 'editor:insert-citation',
        bibKey: 'knuth1984',
      });
      unsubCite();
    });
  });

  describe('2. Lossless CM6 Visual Mode Compartment Reconfiguration', () => {
    it('reconfigures visual extensions dynamically without mutating underlying LaTeX source', () => {
      expect(createVisualModeExtensions()).toHaveLength(4);

      const extensions = createCodeMirrorPreset({ enableVisualMode: false });
      const doc =
        '\\section{Theory}\n\\textbf{Bold text} and \\textit{italic text}.\n$$f(x) = x^2$$\\ref{sec:theory}';
      const view = new EditorView({
        state: EditorState.create({ doc, extensions }),
        parent: container,
      });

      reconfigureVisualMode(view, true);
      expect(view.state.doc.toString()).toBe(doc);

      reconfigureVisualMode(view, false);
      expect(view.state.doc.toString()).toBe(doc);

      view.destroy();
    });
  });

  describe('3. Balanced-Brace LaTeX Parser & Visual Headings/Math/Citations', () => {
    it('resolves nested braces, escaped braces, and unclosed braces safely', () => {
      const simple = '\\section{Introduction to Quantum Computing}';
      expect(findMatchingBrace(simple, simple.indexOf('{'))).toBe(simple.length - 1);

      const nested = '\\section{Introduction to \\textbf{Deep} Learning}';
      const openIdx = nested.indexOf('{');
      const closeIdx = findMatchingBrace(nested, openIdx)!;
      expect(nested.slice(openIdx + 1, closeIdx)).toBe('Introduction to \\textbf{Deep} Learning');

      const escaped = '\\section{Analysis of Set \\{1, 2, 3\\} Properties}';
      const escOpen = escaped.indexOf('{');
      expect(escaped.slice(escOpen + 1, findMatchingBrace(escaped, escOpen)!)).toBe(
        'Analysis of Set \\{1, 2, 3\\} Properties',
      );

      expect(findMatchingBrace('\\section{Unclosed', 8)).toBeNull();
    });

    it('mounts visual headings, multi-line equation math, and citation chips without RangeSetBuilder errors', () => {
      const doc = [
        '\\section{Overview of \\textbf{Robust} and \\textit{Stable} Architectures}',
        '\\begin{equation}',
        '  E = mc^2',
        '\\end{equation}',
        'According to \\cite{turing1936} and \\ref{sec:proof}.',
      ].join('\n');

      const view = new EditorView({
        state: EditorState.create({
          doc,
          extensions: [latexVisualHeadings(), latexVisualMath(), latexVisualCitations()],
        }),
        parent: container,
      });

      expect(view.state.doc.toString()).toBe(doc);
      view.destroy();
    });

    it('preserves mounted KaTeX and Table widget DOM nodes across prose edits above them and skips doc.toString when no contentListeners exist', () => {
      const doc = [
        '\\documentclass{article}',
        '\\begin{document}',
        'Intro paragraph.',
        'Inline math $a^2 + b^2 = c^2$ here.',
        '\\begin{tabular}{ll}',
        'Name & Score \\\\',
        'Alice & 100 \\\\',
        '\\end{tabular}',
        '\\end{document}',
      ].join('\n');

      const view = new EditorView({
        state: EditorState.create({
          doc,
          extensions: [latexVisualMath(), latexVisualFloats()],
        }),
        parent: container,
      });

      const mathDomBefore = container.querySelector('.cm-visual-math-inline');
      const tableDomBefore = container.querySelector('.cm-visual-table-card');
      expect(mathDomBefore).not.toBeNull();
      expect(tableDomBefore).not.toBeNull();

      // 1. Pure cursor movement in prose does not rebuild math or table DOM nodes
      const introLine = view.state.doc.line(3);
      view.dispatch({ selection: { anchor: introLine.from + 5 } });
      expect(container.querySelector('.cm-visual-math-inline')).toBe(mathDomBefore);
      expect(container.querySelector('.cm-visual-table-card')).toBe(tableDomBefore);

      // 2. Typing prose above math & table shifts offsets incrementally WITHOUT tearing down widget DOM
      view.dispatch({
        changes: { from: introLine.to, to: introLine.to, insert: ' Extra words.' },
      });
      expect(container.querySelector('.cm-visual-math-inline')).toBe(mathDomBefore);
      expect(container.querySelector('.cm-visual-table-card')).toBe(tableDomBefore);

      // 3. Moving cursor inside math reveals raw LaTeX, and moving back out restores KaTeX widget
      const mathPos = view.state.doc.toString().indexOf('$a^2');
      view.dispatch({ selection: { anchor: mathPos + 2 } });
      expect(container.querySelector('.cm-visual-math-inline')).toBeNull();
      view.dispatch({ selection: { anchor: introLine.from } });
      expect(container.querySelector('.cm-visual-math-inline')).not.toBeNull();

      // 4. CodeMirrorEngineAdapter skips getContent() / doc.toString() when contentListeners.size === 0
      const adapter = new CodeMirrorEngineAdapter(view);
      const getContentSpy = vi.spyOn(adapter, 'getContent');
      adapter.handleViewUpdate({ docChanged: true, selectionSet: false });
      expect(getContentSpy).not.toHaveBeenCalled();

      const unsub = adapter.onContentChange(() => {});
      adapter.handleViewUpdate({ docChanged: true, selectionSet: false }, () => 'shared-snapshot');
      expect(getContentSpy).not.toHaveBeenCalled();
      unsub();

      // E14: visual citation chip safely aborts replace if source changed remotely while popover was open
      const citeView = new EditorView({
        state: EditorState.create({
          doc: 'See \\cite{knuth1984} here.',
          extensions: [latexVisualCitations()],
        }),
        parent: container,
      });
      const chip = container.querySelector('.cm-visual-citation-chip') as HTMLElement | null;
      chip?.click();
      const popApply = document.querySelector('.cm-visual-cite-popover [data-action="apply"]') as HTMLButtonElement | null;
      if (popApply) {
        citeView.dispatch({ changes: { from: 0, to: citeView.state.doc.length, insert: 'Replaced text' } });
        expect(() => popApply.click()).not.toThrow();
        expect(citeView.state.doc.toString()).toBe('Replaced text');
      }
      citeView.destroy();

      view.destroy();
    });
  });
});
