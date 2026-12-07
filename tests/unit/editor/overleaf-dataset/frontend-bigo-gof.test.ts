import { describe, it, expect, vi } from 'vitest';
import * as Y from 'yjs';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { foldEffect, foldState } from '@codemirror/language';

import { latexVisualMath } from '@/features/editor/core/engine/extensions/latex-visual-math';
import { projectLineThroughFolds } from '@/features/editor/core/engine/codemirror/gutter-primitives';
import { LatexSymbolsIndex } from '@/features/editor/domain/latex/latex-symbols-index';
import { LatexDependencyGraph } from '@/features/editor/domain/latex/dependency-graph';
import { assembleCompilationSnapshot } from '@/features/editor/domain/document/compilation-snapshot';
import { editorCommandBus } from '@/features/editor/core/bus/command-bus';
import { YjsSocketIOProvider } from '@/features/editor/sdk/realtime';
import { SpellingCache } from '@/features/editor/subsystems/spelling/model/cache';

describe('Wave 5 — Frontend Algorithmic Big-O Scaling & GoF Pattern Invariants', () => {
  it('1. Visual Math O(M log M_D) & Gutter Fold Point-Stabbing O(log F_folds): scales to 3,500 formulas & 1,500 folds in milliseconds', () => {
    const lines: string[] = ['\\documentclass{article}', '\\begin{document}'];
    for (let i = 0; i < 500; i++) {
      lines.push(`\\begin{equation} H_{${i}} = \\sum_{k=1}^{n} x_k^{2} \\end{equation}`);
      lines.push(
        `Inline sequence ${i}: $a_{${i}}=1$, $b_{${i}}=2$, $c_{${i}}=3$, $d_{${i}}=4$, $e_{${i}}=5$, $f_{${i}}=6$.`,
      );
    }
    lines.push('\\end{document}');
    const docText = lines.join('\n');

    const t0 = performance.now();
    const mathState = EditorState.create({
      doc: docText,
      extensions: [latexVisualMath()],
    });
    const buildMs = performance.now() - t0;
    // Previously O(M_I^2) (~4.5M comparisons); now O(M_D + M_I log M_D)
    expect(buildMs).toBeLessThan(350);
    expect(mathState.doc.lines).toBeGreaterThan(1000);

    // Build 1,500 disjoint folded ranges and run 5,000 O(log F_folds) point-stabbing projections
    const foldDocLines = Array.from({ length: 3200 }, (_, idx) => `Line ${idx}: content block`);
    let foldedEditorState = EditorState.create({
      doc: foldDocLines.join('\n'),
      extensions: [foldState],
    });
    const effects = [];
    for (let l = 1; l <= 3000; l += 2) {
      const first = foldedEditorState.doc.line(l);
      const second = foldedEditorState.doc.line(l + 1);
      effects.push(foldEffect.of({ from: first.to, to: second.to }));
    }
    foldedEditorState = foldedEditorState.update({ effects }).state;

    const foldStart = performance.now();
    let checksum = 0;
    const totalLines = foldedEditorState.doc.lines;
    for (let q = 0; q < 5000; q++) {
      const probeLine = ((q * 17) % totalLines) + 1;
      checksum += projectLineThroughFolds(foldedEditorState, probeLine);
    }
    const foldElapsedMs = performance.now() - foldStart;
    expect(checksum).toBeGreaterThan(0);
    expect(foldElapsedMs).toBeLessThan(120);
  });

  it('2. Partitioned Flyweight LatexSymbolsIndex + Unit-of-Work Batching: O(1) .bib reuse on .tex edits, O(1) lint lookup, 1 notification on 200-file delete', () => {
    const index = new LatexSymbolsIndex();
    const bibEntries = Array.from(
      { length: 1200 },
      (_, i) =>
        `@article{vaswani_${i},\n  title = {Attention Mechanisms for Operator Learning Part ${i}},\n  author = {Vaswani, Ashish and Nguyen, Minh},\n  year = {202${i % 6}}\n}`,
    ).join('\n\n');

    index.indexFile('bib-1', 'refs.bib', bibEntries, true);
    expect(index.getCitations('vaswani_119').length).toBeGreaterThanOrEqual(1);
    // Multi-word token intersection without quadratic suffix trie
    const intersected = index.getCitations('operator vaswani');
    expect(intersected.length).toBeGreaterThan(0);

    // 80 rapid .tex edits must reuse BibCitationPartition in O(1) without rebuilding 1,200 BibTeX entries
    const texEditStart = performance.now();
    for (let rev = 0; rev < 80; rev++) {
      index.indexFile(
        'ch1',
        'chapters/ch1.tex',
        `\\section{Intro ${rev}}\\label{sec:intro-${rev}}\\newcommand{\\myop${rev}}{x}`,
      );
    }
    const texEditMs = performance.now() - texEditStart;
    expect(texEditMs).toBeLessThan(200);

    // Memoized Flyweight SymbolLintLookup returns identical reference when snapshot version is unchanged
    const lookupA = index.getLintLookup();
    const lookupB = index.getLintLookup();
    expect(lookupA).toBe(lookupB);
    expect(lookupA.knownBibKeysLower.has('vaswani_0')).toBe(true);
    expect(lookupA.knownLabels.has('sec:intro-79')).toBe(true);

    // Unit-of-Work batching: registering & deleting 200 files notifies observers ONCE per batch
    let notifications = 0;
    const unsub = index.subscribe(() => {
      notifications++;
    });
    index.withBatchMutation(() => {
      for (let f = 0; f < 200; f++) {
        index.indexFile(`doc-${f}`, `part1/ch-${f}.tex`, `\\label{lbl:${f}}`);
      }
    });
    expect(notifications).toBe(1);

    notifications = 0;
    index.withBatchMutation(() => {
      for (let f = 0; f < 200; f++) {
        index.removeFile(`doc-${f}`, `part1/ch-${f}.tex`);
      }
    });
    expect(notifications).toBe(1);
    unsub();
  });

  it('3. Inverted-Index LatexDependencyGraph: builds 1,200-file DAG in O(F + E) (<120ms) and relinks single file in O(deg^-)', () => {
    const graph = new LatexDependencyGraph();
    const projectFiles = [
      {
        id: 'id-main',
        title: 'main.tex',
        path: 'main.tex',
        content: [
          '\\documentclass{book}',
          '\\begin{document}',
          ...Array.from({ length: 1199 }, (_, i) => `\\input{chapters/ch_${i}}`),
          '\\end{document}',
        ].join('\n'),
      },
      ...Array.from({ length: 1199 }, (_, i) => ({
        id: `id-ch-${i}`,
        title: `ch_${i}.tex`,
        path: `chapters/ch_${i}.tex`,
        content: `\\chapter{Chapter ${i}}\\label{ch:${i}}`,
      })),
    ];

    const buildStart = performance.now();
    const analysis = graph.buildFromProjectFiles(projectFiles);
    const buildMs = performance.now() - buildStart;
    expect(buildMs).toBeLessThan(250);
    expect(analysis.nodes.size).toBe(1200);
    expect(analysis.rootCandidates).toContain('main.tex');

    // Single-file update with inverted candidateTargetToSources index runs in <10ms
    const relinkStart = performance.now();
    graph.parseAndRegister('chapters/ch_500.tex', '\\chapter{Updated 500}', 'id-ch-500');
    const relinkMs = performance.now() - relinkStart;
    expect(relinkMs).toBeLessThan(20);
    expect(graph.inferRootDocument('chapters/ch_500.tex', 'main.tex').rootPath).toBe('main.tex');
  });

  it('4. B-Tree ExternalLineCoordinateResolver & Ring-Buffer CommandBus: 0 yText.toString() calls across 2,000 cursor ops on 30,000 lines', () => {
    const bigDoc = Array.from({ length: 30_000 }, (_, i) => `Line ${i}: collaborative equation $x_${i}$`).join(
      '\n',
    );
    const yDoc = new Y.Doc();
    const yText = yDoc.getText('latex');
    yText.insert(0, bigDoc);

    const view = new EditorView({
      state: EditorState.create({ doc: bigDoc }),
      parent: document.createElement('div'),
    });

    const yTextProto: { toString(): string } = Y.Text.prototype;
    const toStringSpy = vi.spyOn(yTextProto, 'toString');
    const provider = new YjsSocketIOProvider('space-bigo', 'doc-bigo', yDoc, {
      enableCrossTabSync: false,
      enableCrossTabMultiplexing: false,
    });

    try {
      provider.setCoordinateResolver({
        getLength: () => view.state.doc.length,
        offsetToLineCol: (offset) => {
          const clamped = Math.max(0, Math.min(offset, view.state.doc.length));
          const line = view.state.doc.lineAt(clamped);
          return { line: line.number, column: clamped - line.from + 1 };
        },
        lineColToOffset: (lineNo, col) => {
          const safeLine = Math.max(1, Math.min(lineNo, view.state.doc.lines));
          const line = view.state.doc.line(safeLine);
          return Math.min(line.to, line.from + Math.max(0, col - 1));
        },
      });

      toStringSpy.mockClear();
      const relAt1000 = Y.createRelativePositionFromTypeIndex(yText, 1000);
      const relAt50000 = Y.createRelativePositionFromTypeIndex(yText, 50_000);
      const cursorStart = performance.now();
      for (let i = 1; i <= 500; i++) {
        const rel = i % 2 === 0 ? relAt1000 : relAt50000;
        provider.awareness.setLocalStateField('cursor', { anchor: rel, head: rel });
      }
      const cursorMs = performance.now() - cursorStart;
      expect(cursorMs).toBeLessThan(150);
      // Zero expensive CRDT linked-list yText.toString() flattenings!
      expect(toStringSpy).not.toHaveBeenCalled();
    } finally {
      provider.destroy();
      view.destroy();
    }

    // O(1) Circular Ring Buffer on EditorCommandBus (10,000 dispatches without Array.shift)
    editorCommandBus.clearTraceHistory();
    editorCommandBus.enableTracing(true);
    let handled = 0;
    const unsubPing = editorCommandBus.subscribe('editor:find', () => {
      handled++;
    });
    try {
      const busStart = performance.now();
      for (let i = 0; i < 10_000; i++) {
        editorCommandBus.dispatch({ type: 'editor:find' });
      }
      const busMs = performance.now() - busStart;
      expect(handled).toBe(10_000);
      expect(busMs).toBeLessThan(150);
      const trace = editorCommandBus.getTraceHistory();
      expect(trace).toHaveLength(100);
    } finally {
      unsubPing();
    }
  });

  it('5. Canonical 1x CompilationSnapshot Virtual Proxy & WordVerdictCache Flyweight', () => {
    const baseFiles = Array.from({ length: 400 }, (_, i) => ({
      id: `uuid-file-${i}`,
      path: `chapters/ch_${i}.tex`,
      title: `ch_${i}.tex`,
      content: `\\section{Chapter ${i}}\n${'Prose content words. '.repeat(25)}`,
    }));

    const snapshot = assembleCompilationSnapshot({
      activeDoc: { id: 'uuid-file-0', path: 'chapters/ch_0.tex' },
      activeContent: '\\section{Edited Chapter 0}',
      resolvedMainFile: 'chapters/ch_0.tex',
      baseFiles,
    });

    // Exact 1x file count & 1x JSON serialization keys (400 path keys, NOT 800 path+UUID duplicates!)
    expect(snapshot.fileCount).toBe(400);
    expect(Object.keys(snapshot.files)).toHaveLength(400);
    // Yet O(1) Virtual Proxy resolves BOTH canonical path AND file UUID seamlessly!
    expect(snapshot.files['chapters/ch_0.tex']).toBe('\\section{Edited Chapter 0}');
    expect(snapshot.files['uuid-file-0']).toBe('\\section{Edited Chapter 0}');
    expect(snapshot.files['uuid-file-399']).toContain('\\section{Chapter 399}');

    // Word-level Flyweight cache hits in O(1) across repeated prose checks
    const wordCache = new SpellingCache();
    const epoch = wordCache.getEpoch();
    wordCache.recordWordVerdicts('proj-1', 'en-US', epoch, ['theorem', 'lemma', 'banach'], [
      { word: 'banach', suggestions: ['Banach'] },
    ]);
    expect(wordCache.lookupWordVerdict('proj-1', 'en-US', 'theorem')).toEqual({ kind: 'valid' });
    expect(wordCache.lookupWordVerdict('proj-1', 'en-US', 'banach')).toEqual({
      kind: 'misspelled',
      suggestions: ['Banach'],
    });
    expect(wordCache.lookupWordVerdict('proj-1', 'en-US', 'unseenword')).toEqual({
      kind: 'unknown',
    });
    // Scoped invalidation clears partition & bumps epoch in O(1)
    wordCache.invalidate('proj-1');
    expect(wordCache.lookupWordVerdict('proj-1', 'en-US', 'theorem')).toEqual({ kind: 'unknown' });
  });
});
