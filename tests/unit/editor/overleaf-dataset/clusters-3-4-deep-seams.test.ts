import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import * as Y from 'yjs';

import {
  LineOffsetsIndex,
  resolveAnchorSlice,
} from '@/features/editor/domain/document/anchor-resolution';
import {
  findUnescapedCommentIndex,
  isEscapedAt,
  readBalancedGroup,
  scanLatexRegions,
  stripLineCommentPreservingLength,
} from '@/features/editor/domain/latex/latex-scanner';
import {
  encodeYjsAnchor,
  resolveSuggestionAnchor,
  resolveSuggestionRange,
  reviewStateField,
  setReviewDataEffect,
} from '@/features/editor/subsystems/review/extensions/state';
import {
  createInlineDiffExtension,
  diffProposalField,
  executeAcceptDiff,
  proposeDiffEffect,
} from '@/features/editor/core/engine/extensions/inline-diff';
import { CodeMirrorEngineAdapter } from '@/features/editor/core/engine/adapters/codemirror.adapter';
import {
  lruDocumentCache,
  registerEditorEngine,
  setActiveEditorEngine,
  unregisterEditorEngine,
  usePageStore,
} from '@/features/editor/core';
import {
  PendingPatchStore,
  aiCoordinator,
  partitionNonOverlappingPatches,
  resolveAnchorInContent,
} from '@/features/editor/subsystems/ai/coordinator/ai.coordinator';
import {
  formatBibtexContent,
  parseBibDocument,
  scanBibNonProseRanges,
} from '@/features/editor/domain/latex/bib-parser';
import { extractLatexWords } from '@/features/editor/subsystems/spelling/model/word-extractor';
import { generateLatexTable, parseLatexTabular } from '@/features/editor/domain/latex/table-matrix';
import { parseHtmlToLatex, prepareAssetInsertion } from '@/features/editor/domain/latex/smart-paste';
import {
  LatexDependencyGraph,
  matchesPathAtSegmentBoundary,
  parseLatexDirectives,
} from '@/features/editor/domain/latex/dependency-graph';
import { runLocalLatexSyntaxLinter } from '@/features/editor/subsystems/diagnostics/model/local-latex-linter';
import { LATEX_ERROR_STRATEGIES, fixLatexError } from '@/features/editor/domain/ai/ai-error-assist';
import { buildXyCutTree, computeBoundingBox, flattenXyCutTree } from '@/features/editor/subsystems/compiler/synctex/xy-cut';

describe('Clusters 3 & 4 Deep Modules — Anchor Resolution Chain & Shared O(N) LaTeX Lexer Kernel', () => {
  let container: HTMLDivElement;
  const mountedViews: EditorView[] = [];

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    lruDocumentCache.clear();
    usePageStore.getState().resetPageState();
  });

  afterEach(() => {
    while (mountedViews.length > 0) {
      mountedViews.pop()?.destroy();
    }
    container.remove();
    setActiveEditorEngine(null);
  });

  describe('Cluster 3: Unified Anchor Resolution, Review State, Inline Diff & PendingPatchStore', () => {
    it('resolves O(log N) LineOffsetsIndex, branded VerifiedAnchorSlice, and rejects stale/deleted suggestions as orphaned', () => {
      const text = [
        '\\documentclass{article}',
        '\\usepackage{amsmath}',
        '\\begin{document}',
        'Finite-element solvers require fine meshes.',
        '\\end{document}',
      ].join('\n');
      const idx = new LineOffsetsIndex(text);
      expect(idx.lines).toBe(5);
      expect(idx.lineNumberAt(text.indexOf('Finite-element'))).toBe(4);
      expect(idx.line(4).text).toBe('Finite-element solvers require fine meshes.');

      // 1. Stale rawFrom..rawTo does NOT short-circuit past text verification when preamble grew
      const shiftedState = EditorState.create({
        doc: text.replace('\\usepackage{amsmath}', '\\usepackage{amsmath}\n\\usepackage{booktabs}\n\\usepackage{graphicx}'),
      });
      const verified = resolveSuggestionAnchor(shiftedState.doc, {
        id: 'sug-stale-offset',
        pageId: 'p1',
        type: 'delete',
        originalText: 'Finite-element solvers',
        suggestedText: '',
        fromIndex: 5,
        toIndex: 27,
        fromLine: 4,
        fromColumn: 1,
        toLine: 4,
        toColumn: 23,
        status: 'pending',
        author: { id: 'u1', name: 'Alice' },
        createdAt: '',
        updatedAt: '',
      });
      expect(verified.status).toBe('resolved');
      if (verified.status === 'resolved') {
        expect(verified.slice.matchedText).toBe('Finite-element solvers');
        expect(shiftedState.doc.lineAt(verified.slice.from).number).toBe(6);
      }

      // 2. When collaborator deletes target text completely, returns orphaned / collapsed range (never from + fallbackLen!)
      const deletedDoc = EditorState.create({
        doc: '\\documentclass{article}\n\\begin{document}\n\\section{Completely Rewritten}\n\\end{document}',
      });
      const orphanedSug = {
        id: 'sug-deleted-by-collab',
        pageId: 'p1',
        type: 'delete' as const,
        originalText: 'Finite-element solvers',
        suggestedText: '',
        fromLine: 3,
        fromColumn: 1,
        toLine: 3,
        toColumn: 23,
        status: 'pending' as const,
        author: { id: 'u1', name: 'Alice' },
        createdAt: '',
        updatedAt: '',
      };
      expect(resolveSuggestionAnchor(deletedDoc.doc, orphanedSug)).toMatchObject({ status: 'orphaned' });
      const collapsedRange = resolveSuggestionRange(deletedDoc.doc, orphanedSug);
      expect(collapsedRange.from).toBe(collapsedRange.to);

      // 3. Yjs relative anchor also verifies text content and normalizes RawSuggestion / RawComment cleanly
      const yDoc = new Y.Doc();
      const yText = yDoc.getText('codemirror');
      yText.insert(0, 'Hello collaborative world');
      const aStart = encodeYjsAnchor(yText, 6)!;
      const aEnd = encodeYjsAnchor(yText, 19)!;
      yText.delete(6, 13);
      yText.insert(6, 'rewritten');
      const yCmState = EditorState.create({ doc: yText.toString(), extensions: [reviewStateField] });
      expect(
        resolveSuggestionAnchor(
          yCmState.doc,
          {
            id: 'sug-yjs-overwritten',
            pageId: 'p1',
            type: 'replace',
            originalText: 'collaborative',
            suggestedText: 'realtime',
            anchorStart: aStart,
            anchorEnd: aEnd,
            status: 'pending',
            author: { id: 'u1', name: 'Alice' },
            createdAt: '',
            updatedAt: '',
          },
          yDoc,
        ).status,
      ).toBe('orphaned');

      const hydrated = yCmState.update({
        effects: setReviewDataEffect.of({
          changes: [{ id: 'raw-1', type: 'delete', text: 'world', fromLine: 1, toLine: 1 }],
          comments: [{ id: 'cmt-1', content: 'Check wording', fromIndex: 0, resolved: true }],
        }),
      }).state.field(reviewStateField);
      expect(hydrated.suggestions[0]?.originalText).toBe('world');
      expect(hydrated.comments[0]?.status).toBe('resolved');

      // 4. Already-applied detection in AnchorResolutionResult
      const alreadyRes = resolveAnchorSlice({
        doc: 'Updated theorem statement.',
        expectedOriginal: 'Draft theorem statement.',
        expectedSuggested: 'Updated theorem statement.',
        searchScope: 'document',
      });
      expect(alreadyRes.status).toBe('already_applied');
    });

    it('guards pure insertions, preserves verbatim indentation, and auto-invalidates remote overlaps in inline-diff', () => {
      const doc = [
        '\\documentclass{article}',
        '\\begin{document}',
        'Anchor line before insert.',
        '\\begin{lstlisting}',
        '    return value;',
        '\\end{lstlisting}',
        '\\end{document}',
      ].join('\n');

      const view = new EditorView({
        state: EditorState.create({ doc, extensions: [createInlineDiffExtension()] }),
        parent: container,
      });
      mountedViews.push(view);

      // 1. Pure insertion survives unrelated edits on line 1, but auto-invalidates when insertion line changes
      const line3 = view.state.doc.line(3);
      view.dispatch({
        effects: proposeDiffEffect.of({
          id: 'ins-pure',
          from: line3.to,
          to: line3.to,
          originalText: '',
          replacementText: '\nInserted sentence.',
          createdAt: Date.now(),
        }),
      });
      expect(view.state.field(diffProposalField).proposal).not.toBeNull();

      view.dispatch({ changes: { from: 0, to: 0, insert: '% Top comment\n' } });
      expect(view.state.field(diffProposalField).proposal).not.toBeNull();

      const shiftedLine4 = view.state.doc.line(4);
      view.dispatch({
        changes: { from: shiftedLine4.from, to: shiftedLine4.from + 6, insert: 'Edited' },
      });
      expect(view.state.field(diffProposalField).proposal).toBeNull();

      // 2. Verbatim indentation change (4 spaces -> 2 spaces) is NOT masked by normalizeTrim
      const codeLine = view.state.doc.line(6);
      expect(codeLine.text).toBe('    return value;');
      view.dispatch({
        effects: proposeDiffEffect.of({
          id: 'verb-indent',
          from: codeLine.from,
          to: codeLine.to,
          originalText: '  return value;',
          replacementText: '    return value + 1;',
          createdAt: Date.now(),
        }),
      });
      expect(executeAcceptDiff(view, 'verb-indent')).toBe(false);
      expect(view.state.doc.line(6).text).toBe('    return value;');

      // 3. Remote mutation inside [from, to] auto-invalidates proposal in diffProposalField.update
      const activeCodeLine = view.state.doc.line(6);
      view.dispatch({
        effects: proposeDiffEffect.of({
          id: 'remote-overlap',
          from: activeCodeLine.from,
          to: activeCodeLine.to,
          originalText: activeCodeLine.text,
          replacementText: '    return 0;',
          createdAt: Date.now(),
        }),
      });
      expect(view.state.field(diffProposalField).proposal?.id).toBe('remote-overlap');
      view.dispatch({
        changes: { from: activeCodeLine.from + 4, to: activeCodeLine.from + 10, insert: 'yield' },
      });
      expect(view.state.field(diffProposalField).proposal).toBeNull();
    });

    it('resolves path-deferred patches by fileId, filters overlapping batch ranges, and protects mixed replacements above \\documentclass', () => {
      // 1. Bidirectional PendingPatchStore: queued by filePath, consumed by fileId
      const store = new PendingPatchStore();
      store.setPatches('', '/sections/methods.tex', [
        {
          id: 'p-path-only',
          filePath: 'sections/methods.tex',
          kind: 'replace',
          title: 'Update heading',
          searchText: '\\section{Method}',
          replaceText: '\\section{Methodology}',
          fromLine: 1,
          toLine: 1,
        },
      ], false);
      expect(store.shiftNextPatch('doc-methods-uuid', 'sections/methods.tex')?.id).toBe('p-path-only');

      lruDocumentCache.registerModel('doc-ch2', {
        filePath: 'chapters/ch2.tex',
        content: '\\section{Draft}\nBody.',
      });
      aiCoordinator.proposePatch({
        id: 'p-deferred-by-path',
        filePath: 'chapters/ch2.tex',
        kind: 'replace',
        title: 'Polish heading',
        searchText: '\\section{Draft}',
        replaceText: '\\section{Final Chapter}',
        fromLine: 1,
        toLine: 1,
      });
      const consumed = aiCoordinator.consumePendingDiffForFile('doc-ch2', '\\section{Draft}\nBody.');
      expect(consumed?.replacementText).toBe('\\section{Final Chapter}');

      // 2. Overlapping batch hunks filtered without throwing CM6 RangeError: Overlapping ranges
      const batchDoc = 'Alpha line one\nBeta line two\nGamma line three';
      const batchView = new EditorView({
        state: EditorState.create({ doc: batchDoc, extensions: [createInlineDiffExtension()] }),
        parent: container,
      });
      mountedViews.push(batchView);
      const adapter = new CodeMirrorEngineAdapter(batchView);
      registerEditorEngine('doc-batch', adapter);
      usePageStore.getState().setActiveDocId('doc-batch');

      const batchOutcome = aiCoordinator.applyAllPatches([
        {
          id: 'b-1',
          fileId: 'doc-batch',
          filePath: 'main.tex',
          kind: 'replace',
          title: 'Span 1..2',
          searchText: 'Alpha line one\nBeta line two',
          replaceText: 'Merged top lines',
          fromLine: 1,
          toLine: 2,
        },
        {
          id: 'b-overlap',
          fileId: 'doc-batch',
          filePath: 'main.tex',
          kind: 'replace',
          title: 'Overlapping line 2',
          searchText: 'Beta line two',
          replaceText: 'Conflicting edit',
          fromLine: 2,
          toLine: 2,
        },
      ]);
      unregisterEditorEngine('doc-batch', adapter);

      expect(batchOutcome).toEqual({ applied: 1, failed: 1 });
      expect(batchView.state.doc.toString()).toBe('Merged top lines\nGamma line three');
      expect(
        partitionNonOverlappingPatches([
          { resolved: { from: 10, to: 25, originalText: 'a', replacementText: 'b' } },
          { resolved: { from: 15, to: 15, originalText: '', replacementText: 'c' } },
        ]).rejectedCount,
      ).toBe(1);

      // 3. Mixed replacement above \documentclass preserves header edit AND places \usepackage after \documentclass
      const headerDoc = '% Author: Old\n\\documentclass{article}\n\\begin{document}\nHi\n\\end{document}';
      const mixed = resolveAnchorInContent(headerDoc, {
        kind: 'replace',
        searchText: '% Author: Old',
        replaceText: '% Author: New\n\\usepackage{booktabs}',
        fromLine: 1,
        toLine: 1,
      })!;
      const patchedHeaderDoc =
        headerDoc.slice(0, mixed.from) + mixed.replacementText + headerDoc.slice(mixed.to);
      expect(patchedHeaderDoc).toContain('% Author: New');
      expect(patchedHeaderDoc).not.toContain('% Author: Old');
      expect(patchedHeaderDoc.indexOf('\\usepackage{booktabs}')).toBeGreaterThan(
        patchedHeaderDoc.indexOf('\\documentclass{article}'),
      );
    });
  });

  describe('Cluster 4: Shared O(N) LaTeX Lexer Kernel & All Downstream Consumers', () => {
    it('scans verbatim/comments/math in one chronological pass and handles trailing backslash quotes in BibTeX', () => {
      expect(isEscapedAt('a\\%', 2)).toBe(true);
      expect(isEscapedAt('a\\\\%', 3)).toBe(false);
      expect(findUnescapedCommentIndex('50\\% real % comment')).toBe(10);
      expect(stripLineCommentPreservingLength('ab % cd')).toHaveLength(7);
      expect(readBalancedGroup('"foo\\\\"', 0)?.inner).toBe('foo\\\\');

      // \verb|100%| followed by math and prose on the same line: % inside \verb NEVER eats closing |
      const trickyLatex = 'Rate \\verb|100%| with $x_1$ and mispeledword.\n\\begin{lstlisting}\n% code comment with $unclosed\n\\end{lstlisting}\nVisibleprose.';
      const regions = scanLatexRegions(trickyLatex);
      expect(regions.some((r) => r.mode === 'verbatim' && r.name === 'verb')).toBe(true);
      const words = extractLatexWords(trickyLatex).map((w) => w.word);
      expect(words).toContain('Rate');
      expect(words).toContain('mispeledword');
      expect(words).toContain('Visibleprose');
      expect(words).not.toContain('code');
      expect(words).not.toContain('unclosed');

      // BibTeX "foo\\" trailing even backslashes + AST quote/pages normalization
      const bibWithTrailingSlash = [
        '@article{slash2026,',
        '  author = "Smith, Alex\\\\",',
        '  title = " Robust {PDE} Solvers ",',
        '  pages = {{100}–{120}},',
        '  year = 2026',
        '}',
        '@article{second2026, title = {Second Entry Kept}, year = {2026}}',
      ].join('\n');
      const parsedBib = parseBibDocument(bibWithTrailingSlash);
      expect(parsedBib.entries).toHaveLength(2);
      expect(parsedBib.entries[0]?.fields.pages).toBe('{100}--{120}');
      expect(formatBibtexContent(bibWithTrailingSlash)).toContain('pages         = {{100}--{120}}'.replace(/\s+/g, ' '));
      expect(scanBibNonProseRanges(bibWithTrailingSlash).length).toBeGreaterThan(2);
    });

    it('parses p{3cm}/m{...}/b{...} & nested pmatrix cells, escapes HTML <code>, and guards DAG/linter/AI/XY-Cut', () => {
      // 1. p{3cm} -> 'l' (not 'c' from 'cm'!) and nested \begin{pmatrix} 1 & 2 \\ 3 & 4 \end{pmatrix}
      const complexTable = [
        '\\begin{tabular}{p{3cm} m{2cm} *{2}{r}}',
        '\\toprule',
        'Desc & Matrix & A & B \\\\',
        '\\midrule',
        'Block & $\\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}$ & 10 & 20 \\\\',
        '\\bottomrule',
        '\\end{tabular}',
      ].join('\n');
      const grid = parseLatexTabular(complexTable)!;
      expect(grid.alignments).toEqual(['l', 'l', 'r', 'r']);
      expect(grid.data[0]).toEqual([
        'Block',
        '$\\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}$',
        '10',
        '20',
      ]);
      expect(generateLatexTable({ ...grid, wrapInTableEnv: false })).toContain(
        '$\\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}$',
      );

      // 2. HTML <code> escaping & prepareAssetInsertion with commented-out graphicx
      const htmlCode = '<p>Run <code>user_id &amp; 100% $HOME</code> now.</p>';
      expect(parseHtmlToLatex(htmlCode)).toContain('\\texttt{user\\_id \\& 100\\% \\$HOME}');
      const commentedPkgDoc = '\\documentclass{article}\n% \\usepackage{graphicx}\n\\begin{document}\nHi\n\\end{document}';
      const assetRes = prepareAssetInsertion('plot.png', commentedPkgDoc);
      expect(assetRes.newDocSource).toContain('\n\\usepackage{graphicx}\n');

      // 3. DAG segment boundary & verbatim \input ignore
      expect(matchesPathAtSegmentBoundary('chapters/ba.tex', 'a.tex')).toBe(false);
      expect(matchesPathAtSegmentBoundary('chapters/a.tex', 'a.tex')).toBe(true);
      const dag = new LatexDependencyGraph();
      dag.updateFileNode('id-ba', 'chapters/ba.tex', 'text');
      expect(dag.getNode('a.tex')).toBeUndefined();
      expect(
        parseLatexDirectives('\\begin{verbatim}\n\\input{ghost.tex}\n\\end{verbatim}', 'main.tex').includedFiles,
      ).toEqual([]);

      // 4. Local linter: $ inside \[...\], multi-line \newcommand, and syntax error after \end{verbatim}
      const cleanMathAndMacro = [
        '\\documentclass{article}',
        '\\newcommand{\\bitem}[1]{%',
        '  \\begin{itemize}',
        '  \\item #1',
        '}',
        '\\begin{document}',
        '\\[ f(x) = \\text{cost is $5} \\]',
        '\\end{document}',
      ].join('\n');
      expect(runLocalLatexSyntaxLinter(cleanMathAndMacro)).toEqual([]);

      const trailingAfterVerbatim = [
        '\\begin{document}',
        '\\begin{verbatim}',
        'raw {',
        '\\end{verbatim} }',
        '\\end{document}',
      ].join('\n');
      const trailingDiags = runLocalLatexSyntaxLinter(trailingAfterVerbatim);
      expect(trailingDiags.map((d) => d.code)).toEqual(['UNBALANCED_BRACES']);

      // 5. Declarative AI Error Strategy Registry + windowStartLine + pure preamble fix + discriminated XY-Cut
      expect(LATEX_ERROR_STRATEGIES.length).toBeGreaterThanOrEqual(8);
      const pkgFix = fixLatexError({
        errorMessage: 'Undefined control sequence. \\includegraphics',
        errorLine: 5,
        fullCode: '\\documentclass{article}\n\\title{Demo}\n\\begin{document}\n\n\\includegraphics{a.png}\n\\end{document}',
      });
      expect(pkgFix.originalSnippet).toBe('');
      expect(pkgFix.patchKind).toBe('insert_preamble');
      expect(pkgFix.startLine).toBe(2);

      const winFix = fixLatexError({
        errorMessage: 'Misplaced alignment tab character &.',
        errorLine: 50,
        windowStartLine: 45,
        surroundingCode: ['l45', 'l46', 'l47', 'l48', 'l49', 'R&D 20% gain', 'l51'].join('\n'),
      });
      expect(winFix.fixedSnippet).toBe('R\\&D 20\\% gain');

      const xyItems = [
        { str: 'Left', x: 40, y: 100, w: 120, h: 12 },
        { str: 'Right', x: 320, y: 100, w: 120, h: 12 },
      ];
      const tree = buildXyCutTree(xyItems, computeBoundingBox(xyItems), {
        pageWidth: 595,
        pageHeight: 842,
        minColumnGutter: 20,
        minLineGap: 3,
        minParagraphGap: 6,
        maxRecursionDepth: 10,
      });
      expect(tree.kind).toBe('vertical');
      expect(flattenXyCutTree(tree).map((i) => i.str)).toEqual(['Left', 'Right']);
    });
  });
});
