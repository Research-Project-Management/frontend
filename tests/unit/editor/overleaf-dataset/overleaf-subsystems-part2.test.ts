import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { toggleComment } from '@codemirror/commands';
import { latexLanguage } from '@/features/editor/core/engine/extensions/latex-language';

import { buildSearchRegex, useSearchActions } from '@/features/editor/subsystems/search/hooks/useSearchActions';
import { CodeMirrorEngineAdapter } from '@/features/editor/core/engine/adapters/codemirror.adapter';
import { extractLatexWords } from '@/features/editor/subsystems/spelling/model/word-extractor';
import { SpellingCache, hashSpellingInput } from '@/features/editor/subsystems/spelling/model/cache';
import { parseLatexTabular, generateLatexTable, parseDelimitedTextToGrid } from '@/features/editor/domain/latex/table-matrix';
import { parseHtmlToLatex, prepareAssetInsertion } from '@/features/editor/domain/latex/smart-paste';
import { KeybindingCoordinator } from '@/features/editor/subsystems/keybinding/coordinator/keybinding.coordinator';
import { latexFormattingKeymap, wrapFormatting } from '@/features/editor/core/engine/codemirror/latex-formatting.commands';
import { LatexDependencyGraph } from '@/features/editor/domain/latex/dependency-graph';
import { NavigationCoordinator } from '@/features/editor/subsystems/navigation/coordinator/navigation.coordinator';
import { computeDiagnosticStep } from '@/features/editor/subsystems/navigation/coordinator/diagnostic-stepper';
import { computeCloseOtherTabsState, decorateTabWithDirtyGetter } from '@/features/editor/core/store/workspace-tabs-bulk';
import {
  editorCommandBus,
  lruDocumentCache,
  useSettingsStore,
  normalizeSpellCheckLanguage,
  useWorkspaceStore,
  usePageStore,
} from '@/features/editor/core';
import { useCompileStore } from '@/features/editor/core/store/compile.store';
import { SUPPORTED_COMPILER_ENGINES } from '@/features/editor/domain/types/compiler.types';
import { fixLatexError } from '@/features/editor/domain/ai/ai-error-assist';
import { computePreambleInsertion } from '@/features/editor/domain/latex/latex-preamble-patch';
import { resolveAnchorInContent, resolveSafeCursorInsertion } from '@/features/editor/subsystems/ai/model/patch-anchor.resolver';

const DATASET_CANDIDATE = path.resolve(process.cwd(), '../datasets/overleaf');
const DATASET_ROOT = fs.existsSync(DATASET_CANDIDATE) ? DATASET_CANDIDATE : path.resolve(process.cwd(), 'datasets/overleaf');
const HAS_DATASET = fs.existsSync(DATASET_ROOT);

const readText = (rel: string): string => fs.readFileSync(path.join(DATASET_ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
const readJson = <T>(rel: string): T => JSON.parse(readText(rel)) as T;

function loadDirTexFiles(relDir: string): Array<{ id: string; title: string; path: string; content: string }> {
  const absRoot = path.join(DATASET_ROOT, relDir);
  const out: Array<{ id: string; title: string; path: string; content: string }> = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.tex')) {
        const rel = path.relative(absRoot, full).replace(/\\/g, '/');
        out.push({ id: `dag:${rel}`, title: rel, path: rel, content: fs.readFileSync(full, 'utf8').replace(/\r\n/g, '\n') });
      }
    }
  };
  walk(absRoot);
  return out;
}

describe.skipIf(!HAS_DATASET)('Overleaf Real Dataset Harness — Part 2 (Subsystems 08..14)', () => {
  beforeEach(() => {
    lruDocumentCache.clear();
    usePageStore.getState().resetPageState();
  });

  describe('08-search: Full-thesis 730KB/710KB search benchmarks, $1 literal safety & stale match abort', () => {
    it('benchmarks buildSearchRegex across 730KB & 710KB theses and passes all search/replace edge cases', () => {
      const phdTex = readText('08-search-regex-corpus/upstream/phd_dissertation.tex');
      const catTex = readText('08-search-regex-corpus/upstream/higher_categories_thesis.tex');

      const t0 = performance.now();
      const secRe = buildSearchRegex('\\section', { useRegex: false, wholeWord: true, caseSensitive: true })!;
      const phdSecMatches = Array.from(phdTex.matchAll(secRe));
      const catCiteRe = buildSearchRegex('\\\\cite[a-zA-Z]*\\{[^}]+\\}', { useRegex: true, wholeWord: false, caseSensitive: true })!;
      const catCiteMatches = Array.from(catTex.matchAll(catCiteRe));
      const capRe = buildSearchRegex('the', { useRegex: false, wholeWord: true, caseSensitive: false })!;
      const capped500: number[] = [];
      let m: RegExpExecArray | null;
      while ((m = capRe.exec(phdTex)) !== null) {
        capped500.push(m.index);
        if (capped500.length >= 500) break;
      }
      const searchMs = performance.now() - t0;

      expect(phdSecMatches.length).toBeGreaterThan(5);
      expect(catCiteMatches.length).toBeGreaterThan(20);
      expect(capped500).toHaveLength(500);
      console.info(
        `[08-search] Scanned 730KB phd_dissertation (${phdSecMatches.length} \\section) + 710KB higher_categories (${catCiteMatches.length} \\cite) + 500-cap in ${searchMs.toFixed(1)}ms`,
      );

      type SearchBench = {
        cases: [
          { query: string; options: { wholeWord: boolean; caseSensitive: boolean; useRegex: boolean }; sampleText: string; expectedMatchLines: number[] },
          { query: string; replaceWith: string; options: { useRegex: boolean; caseSensitive: boolean }; inputLine: string; expectedOutputLine: string },
          { query: string; replaceWith: string; options: { useRegex: boolean; caseSensitive: boolean }; inputLine: string; expectedOutputLine: string },
          { id: string },
        ];
      };
      const [c1, c2, c3] = readJson<SearchBench>('08-search-regex-corpus/latex-search-replace-benchmarks.json').cases;

      const re1 = buildSearchRegex(c1.query, c1.options)!;
      const matchedLines = c1.sampleText
        .split('\n')
        .map((line, idx) => ({ line, num: idx + 1 }))
        .filter(({ line }) => ((re1.lastIndex = 0), re1.test(line)))
        .map((x) => x.num);
      expect(matchedLines).toEqual(c1.expectedMatchLines);

      const view = new EditorView({ state: EditorState.create({ doc: c2.inputLine }), parent: document.createElement('div') });
      const engine = new CodeMirrorEngineAdapter(view);
      const qc = new QueryClient();
      const wrapper = ({ children }: { children: React.ReactNode }) => React.createElement(QueryClientProvider, { client: qc }, children);

      const { result, rerender } = renderHook(
        (props: { query: string; replaceText: string; useRegex: boolean }) =>
          useSearchActions({
            engine,
            effectiveQuery: props.query,
            replaceText: props.replaceText,
            useRegex: props.useRegex,
            wholeWord: false,
            caseSensitive: true,
            rootProjectId: 'proj-search',
            rootPageId: 'page-search',
            activeFileId: 'doc-search',
          }),
        { initialProps: { query: c2.query, replaceText: c2.replaceWith, useRegex: false }, wrapper },
      );

      act(() => result.current.handleReplaceAllCurrentFile());
      expect(engine.getContent()).toBe(c2.expectedOutputLine);

      engine.setContent(c3.inputLine);
      rerender({ query: c3.query, replaceText: c3.replaceWith, useRegex: true });
      act(() => result.current.handleReplaceAllCurrentFile());
      expect(engine.getContent()).toBe(c3.expectedOutputLine);

      const origLine = 'The NORM_X bound holds.';
      const staleStart = origLine.indexOf('NORM_X');
      engine.setContent(`12345${origLine}`);
      rerender({ query: 'NORM_X', replaceText: 'REPLACED', useRegex: false });
      act(() => result.current.handleReplaceSingleMatch('doc-search', 1, staleStart, staleStart + 'NORM_X'.length, 'main.tex'));
      expect(engine.getContent()).toBe(`12345${origLine}`);
      view.destroy();
    });
  });

  describe('09-spelling: 6-stage LaTeX/.bib masking, 730KB thesis benchmark & 1.15MB Overleaf wordlist cache', () => {
    it('verifies exact 1:1 offsets, .bib prose-only filtering, 730KB extraction speed, and epoch cache invalidation', async () => {
      const truth = readJson<{ corpusFile: string; mustExtractWords: string[]; mustMaskAndNeverExtract: string[] }>(
        '09-spelling-academic-dict/spelling-masking-ground-truth.json',
      );

      const corpusTex = readText(truth.corpusFile);
      const extracted = extractLatexWords(corpusTex);
      const wordSet = new Set(extracted.map((w) => w.word));
      for (const w of extracted) expect(corpusTex.slice(w.from, w.to)).toBe(w.word);
      for (const mustHave of truth.mustExtractWords) expect(wordSet.has(mustHave)).toBe(true);
      for (const forbidden of truth.mustMaskAndNeverExtract) expect(wordSet.has(forbidden)).toBe(false);

      const tortureBib = readText('05-citation-bibtex/overleaf-academic-torture.bib');
      const bibWords = extractLatexWords(tortureBib);
      const bibWordSet = new Set(bibWords.map((w) => w.word));
      for (const w of bibWords) expect(tortureBib.slice(w.from, w.to)).toBe(w.word);
      expect(bibWordSet.has('Attention')).toBe(true);
      expect(bibWordSet.has('FlashAttention')).toBe(true);
      expect(bibWordSet.has('Undecidable')).toBe(true);
      for (const maskedBibMeta of ['Ashish', 'Polosukhin', 'Gödel', 'Dasenbrock', 'preambleBlocks']) {
        expect(bibWordSet.has(maskedBibMeta)).toBe(false);
      }

      const phdTex = readText('08-search-regex-corpus/upstream/phd_dissertation.tex');
      const t0 = performance.now();
      const phdWords = extractLatexWords(phdTex);
      const phdSpellMs = performance.now() - t0;
      expect(phdWords.length).toBeGreaterThan(20_000);
      expect(phdSpellMs).toBeLessThan(500);
      expect(phdTex.slice(phdWords[0]!.from, phdWords[0]!.to)).toBe(phdWords[0]!.word);
      expect(phdTex.slice(phdWords[phdWords.length - 1]!.from, phdWords[phdWords.length - 1]!.to)).toBe(phdWords[phdWords.length - 1]!.word);

      const stressWordsRaw = readText('09-spelling-academic-dict/upstream/overleaf-stress-words.txt');
      const tHash0 = performance.now();
      const h1 = hashSpellingInput('proj-1', 'en-US', stressWordsRaw);
      const h2 = hashSpellingInput('proj-1', 'en-US', `${stressWordsRaw}!`);
      const hashMs = performance.now() - tHash0;
      expect(h1).not.toBe(h2);
      console.info(`[09-spelling] Extracted ${phdWords.length} words from 730KB thesis in ${phdSpellMs.toFixed(1)}ms | Hashed 1.15MB wordlist x2 in ${hashMs.toFixed(1)}ms`);

      const cache = new SpellingCache();
      const reqEpoch = cache.getEpoch();
      let resolveSlow!: (v: Array<{ from: number; to: number; word: string; suggestions: string[] }>) => void;
      const inFlight = cache.getOrCompute('proj-1|en-US|sample', reqEpoch, () => new Promise((r) => { resolveSlow = r; }));
      cache.invalidate('quantizaton', 'proj-1');
      expect(cache.getEpoch()).toBe(reqEpoch + 1);
      resolveSlow([{ from: 0, to: 11, word: 'quantizaton', suggestions: ['quantization'] }]);
      await inFlight;
      expect(cache.get('proj-1|en-US|sample')).toBeUndefined();
    });
  });

  describe('10-insert: Table round-trip, RFC-4180 CSV, Word/Docs HTML \\u200B paste & SVG/PNG assets', () => {
    it('executes booktabs multicolumn round-trip, no-orphan-label guard, CSV/HTML paste, and asset package injection', () => {
      type InsertSuite = {
        tableRoundTripCases: [
          { rawLatex: string; expectedParsed: { style: string; cols: number; merges: Array<{ row: number; col: number; colSpan: number }>; mathCellPreservedUnescaped: string; escapedPercentPreserved: string; inlineCommentStripped: string } },
          { gridInput: { caption: string; label: string; wrapInTableEnv: boolean } },
        ];
        delimitedPasteCases: [{ clipboardText: string; expectedCols: number; expectedRow1Col1: string }];
        assetInsertionCases: [{ svgFile: string; pngFile: string; expectedSvgCommand: string; expectedPngCommand: string }];
      };
      const suite = readJson<InsertSuite>('10-insert-visual-macros/table-figure-and-smart-paste-cases.json');

      const [tCase1, tCase2] = suite.tableRoundTripCases;
      const parsed = parseLatexTabular(tCase1.rawLatex)!;
      expect(parsed.style).toBe(tCase1.expectedParsed.style);
      expect(parsed.cols).toBe(tCase1.expectedParsed.cols);
      expect(parsed.merges).toEqual(tCase1.expectedParsed.merges);
      expect(parsed.data[0]![1]).toBe(tCase1.expectedParsed.mathCellPreservedUnescaped);
      const regenerated = generateLatexTable(parsed);
      expect(regenerated).toContain(tCase1.expectedParsed.mathCellPreservedUnescaped);
      expect(regenerated).toContain(tCase1.expectedParsed.escapedPercentPreserved);

      const withInlineRowBreakComment = tCase1.rawLatex.replace('\\% baseline comment \\\\', '\\\\% baseline comment');
      const regenCommentStripped = generateLatexTable(parseLatexTabular(withInlineRowBreakComment)!);
      expect(regenCommentStripped).toContain(tCase1.expectedParsed.escapedPercentPreserved);
      expect(regenCommentStripped).not.toContain(tCase1.expectedParsed.inlineCommentStripped);

      const noCaptionLatex = generateLatexTable({
        rows: 1,
        cols: 2,
        headers: ['A', 'B'],
        data: [['1', '2']],
        alignments: ['c', 'c'],
        style: 'booktabs',
        caption: tCase2.gridInput.caption,
        label: tCase2.gridInput.label,
        wrapInTableEnv: tCase2.gridInput.wrapInTableEnv,
      });
      expect(noCaptionLatex).not.toContain('\\label');

      const csvInline = parseDelimitedTextToGrid(suite.delimitedPasteCases[0].clipboardText);
      expect(csvInline.cols).toBe(suite.delimitedPasteCases[0].expectedCols);
      expect(csvInline.data[0]![1]).toBe(suite.delimitedPasteCases[0].expectedRow1Col1);

      const csvBench = parseDelimitedTextToGrid(readText('10-insert-visual-macros/sample-benchmark-results.csv'));
      expect(csvBench.cols).toBe(5);
      expect(csvBench.rows).toBe(3);
      expect(csvBench.headers[2]).toBe('Runtime (ms, A100)');
      expect(csvBench.data[2]![4]).toBe('Conservation-constrained, 100% pass');

      const pastedHtml = readText('10-insert-visual-macros/google-docs-word-paste-sample.html');
      expect(pastedHtml).toContain('\u200B');
      const htmlLatex = parseHtmlToLatex(pastedHtml);
      expect(htmlLatex).not.toContain('\u200B');
      expect(htmlLatex).toContain('\\multicolumn{2}{c}{Accuracy (\\%)}');
      expect(htmlLatex).toContain('\\textbf{Ablation A}');
      expect(htmlLatex).toContain('\\textit{Ablation B}');
      expect(htmlLatex).toContain('\\textbf{bold}');
      expect(htmlLatex).toContain('\\textit{italic}');

      const assetCase = suite.assetInsertionCases[0];
      const baseDoc = '\\documentclass{article}\n\\begin{document}\nBody\n\\end{document}';
      const svgRes = prepareAssetInsertion(assetCase.svgFile, baseDoc);
      expect(svgRes.snippet).toContain(assetCase.expectedSvgCommand);
      expect(svgRes.newDocSource).toBeUndefined();
      const pngRes = prepareAssetInsertion(assetCase.pngFile, baseDoc);
      expect(pngRes.snippet).toContain(assetCase.expectedPngCommand);
      expect(pngRes.newDocSource).toContain('\\usepackage{graphicx}');
    });
  });

  describe('11-keybinding: Focus-sensitive chords, Mod-u \\underline, % toggle & Vietnamese IME guard', () => {
    it('verifies KeybindingCoordinator focus passthrough, LaTeX formatting keymap, and isComposing IME safety', () => {
      const matrix = readJson<{ shortcutCases: Array<{ chord: string }> }>('11-keybinding-shortcuts/keybinding-matrix-and-conflicts.json');
      expect(matrix.shortcutCases.length).toBe(10);

      const container = document.createElement('div');
      document.body.appendChild(container);
      const outsideBtn = document.createElement('button');
      container.appendChild(outsideBtn);

      const view = new EditorView({ state: EditorState.create({ doc: 'Important theorem\nSecond line', extensions: [latexLanguage] }), parent: container });
      const cleanup = new KeybindingCoordinator().init();
      const busEvents: string[] = [];
      const unsubTrigger = editorCommandBus.subscribe('compiler:trigger', () => busEvents.push('compile'));
      const unsubDialog = editorCommandBus.subscribe('dialog:open', (e) => busEvents.push(`dialog:${e.dialog}`));
      const unsubNextErr = editorCommandBus.subscribe('navigation:next-error', () => busEvents.push('next-error'));

      try {
        view.dispatch({ selection: { anchor: 0, head: 9 } });
        expect(wrapFormatting(view, '\\textbf{', '}')).toBe(true);
        expect(view.state.doc.line(1).text).toBe('\\textbf{Important} theorem');

        const modU = latexFormattingKeymap.find((k) => k.key === 'Mod-u')!;
        view.dispatch({ selection: { anchor: 19, head: 26 } });
        expect(modU.run!(view)).toBe(true);
        expect(view.state.doc.line(1).text).toBe('\\textbf{Important} \\underline{theorem}');
        expect(toggleComment(view)).toBe(true);
        expect(view.state.doc.line(1).text.startsWith('%')).toBe(true);

        view.contentDOM.focus();
        const sidebarBefore = useWorkspaceStore.getState().sidebarLeftOpen;
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', ctrlKey: true, bubbles: true }));
        window.dispatchEvent(new KeyboardEvent('keydown', { key: '/', ctrlKey: true, bubbles: true }));
        expect(useWorkspaceStore.getState().sidebarLeftOpen).toBe(sidebarBefore);
        expect(busEvents).not.toContain('dialog:shortcuts');

        outsideBtn.focus();
        window.dispatchEvent(new KeyboardEvent('keydown', { key: '/', ctrlKey: true, bubbles: true }));
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true }));
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F8', bubbles: true }));
        expect(busEvents).toEqual(['dialog:shortcuts', 'compile', 'next-error']);

        busEvents.length = 0;
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, isComposing: true, bubbles: true }));
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F8', isComposing: true, bubbles: true }));
        expect(busEvents).toHaveLength(0);
      } finally {
        unsubTrigger();
        unsubDialog();
        unsubNextErr();
        cleanup();
        view.destroy();
        container.remove();
      }
    });
  });

  describe('12-navigation: DAG preamble -150 penalty, subimport, subfiles, cycle guard, F8 & tab protection', () => {
    it('resolves dag-edge-cases-project, pendingLineJump, secondary pane reuse, F8 fallback & dirty/root tab guard', () => {
      const navData = readJson<{ projectDir: string }>('12-navigation-outline-dag/navigation-and-dag-scenarios.json');
      const graph = new LatexDependencyGraph();
      const analysis = graph.buildFromProjectFiles(loadDirTexFiles(navData.projectDir));

      expect(graph.inferRootDocument().rootPath).toBe('main.tex');
      expect(analysis.rootCandidates).toContain('main.tex');
      expect(analysis.rootCandidates).not.toContain('preamble.tex');
      expect(graph.getNode('main.tex')?.includes).toContain('chapters/nested/part_a.tex');
      expect(graph.getNode('chapters/nested/part_a.tex')?.includes).toContain('chapters/nested/local_helper.tex');

      expect(graph.inferRootDocument('sections/standalone_sec.tex')).toMatchObject({ rootPath: 'main.tex', inferredBy: 'subfile-parent', hasCycleWarning: true });
      expect(graph.inferRootDocument('sections/standalone_sec.tex', null, { subfileStandalone: true })).toMatchObject({ rootPath: 'sections/standalone_sec.tex', inferredBy: 'subfile' });
      expect(analysis.hasCycle).toBe(true);
      expect(analysis.cycles.some((c) => c.includes('cycle_a.tex') && c.includes('cycle_b.tex'))).toBe(true);

      const nav = new NavigationCoordinator();
      const jumpedLines: number[] = [];
      const unsubJump = editorCommandBus.subscribe('editor:jump-to-line', (cmd) => jumpedLines.push(cmd.line));
      nav.openDocument({ fileId: 'dag:chapters/shared_lemma.tex', title: 'chapters/shared_lemma.tex', line: 3 });
      expect(nav.getPendingLineJump()?.line).toBe(3);
      nav.notifyDocumentReady('dag:chapters/shared_lemma.tex', 'chapters/shared_lemma.tex');
      expect(nav.getPendingLineJump()).toBeNull();
      expect(jumpedLines).toContain(3);

      useWorkspaceStore.setState({ editorSplitMode: 'vertical', secondaryFileId: 'dag:chapters/ch1.tex', activeEditorPane: 'primary' });
      nav.jumpToLine({ fileId: 'dag:chapters/ch1.tex', filePath: 'chapters/ch1.tex', line: 2 });
      expect(useWorkspaceStore.getState().activeEditorPane).toBe('secondary');
      unsubJump();

      lruDocumentCache.registerModel('tab-dirty', { content: 'unsaved', filePath: 'chapters/ch1.tex', projectId: 'p1' });
      lruDocumentCache.updateContent('tab-dirty', 'unsaved-edit', true);
      const bulkRes = computeCloseOtherTabsState(
        {
          tabsByProject: {
            p1: [
              decorateTabWithDirtyGetter({ id: 'tab-root', title: 'main.tex', isRoot: true }),
              decorateTabWithDirtyGetter({ id: 'tab-dirty', title: 'chapters/ch1.tex' }),
              decorateTabWithDirtyGetter({ id: 'tab-keep', title: 'chapters/shared_lemma.tex' }),
              decorateTabWithDirtyGetter({ id: 'tab-clean', title: 'preamble.tex' }),
            ],
          },
          activeByProject: { p1: 'tab-keep' },
          secondaryActiveByProject: {},
          editorSplitMode: 'none',
          secondaryFileId: null,
        },
        'p1',
        'tab-keep',
      );
      expect(bulkRes.evictedIds).toEqual(['tab-clean']);
      expect(bulkRes.patch?.tabsByProject?.p1?.map((t) => t.id)).toEqual(['tab-root', 'tab-dirty', 'tab-keep']);

      useCompileStore.setState({ compileErrors: [{ file: 'chapters/ch1.tex', line: 4, severity: 'warning', message: 'Overfull \\hbox' }] });
      expect(computeDiagnosticStep({ direction: 1, severity: 'error', lastDiagnosticLine: null, lastDiagnosticFile: null })?.target).toMatchObject({ file: 'chapters/ch1.tex', line: 4 });
    });
  });

  describe('13-settings: Persisted state migration, en_US -> en-US normalization & valid engines', () => {
    it('normalizes legacy locale codes, auto bib target, and validates persisted settings migration', () => {
      type PersistedPayload = { spellCheckLanguage?: string; errorLensEnabled?: boolean; mainBibFile?: string; engine?: string };
      const settingsData = readJson<{
        persistedStateMigrations: Array<{
          rawLocalStoragePayload: { version: number; state: PersistedPayload };
          expectedNormalized: { spellCheckLanguage: string; effectiveBibTarget: string; supportedEngines: string[] };
        }>;
      }>('13-settings-persistence/settings-profiles-and-git-scenarios.json');

      const mig = settingsData.persistedStateMigrations[0]!;
      expect(normalizeSpellCheckLanguage('en_US')).toBe('en-US');
      expect(normalizeSpellCheckLanguage('vi_VN')).toBe('vi-VN');
      expect(SUPPORTED_COMPILER_ENGINES).toEqual(mig.expectedNormalized.supportedEngines);

      const persistOpts = useSettingsStore.persist.getOptions();
      const migrated = persistOpts.migrate!(mig.rawLocalStoragePayload.state, mig.rawLocalStoragePayload.version) as PersistedPayload;
      expect(migrated.spellCheckLanguage).toBe(mig.expectedNormalized.spellCheckLanguage);
      expect(migrated.errorLensEnabled).toBe(false);
      const effectiveBib = migrated.mainBibFile === 'auto' ? 'references.bib' : String(migrated.mainBibFile);
      expect(effectiveBib).toBe(mig.expectedNormalized.effectiveBibTarget);
    });
  });

  describe('14-ai: LaTeX error repair pairs, ambiguous anchor disambiguation & preamble safety', () => {
    it('repairs all 5 real LaTeX errors and passes all 4 anchor & preamble safety stress cases', () => {
      type AiBench = {
        repairPairs: Array<{
          id: string;
          errorMessage: string;
          errorLine: number;
          brokenTex: string;
          expectedMinimalPatch: { kind: 'insert_preamble' | 'replace'; snippet?: string; searchText?: string; replaceText?: string };
        }>;
        anchorResolutionStressCases: [
          { docLines: string[]; patch: { searchText: string; replaceText: string; fromLine: number }; expectedResolvedLine: number },
          { docLines: string[]; patch: { searchText: string; replaceText: string; fromLine: number }; expectedResolvedRange: null },
          { doc: string; incomingPackages: string[]; expectedInsertedPackages: string[]; expectedInsertedAfter: string },
          { lineText: string; cursorCol: number; insertSnippet: string },
        ];
      };
      const bench = readJson<AiBench>('14-ai-manuscript-bench/ai-latex-error-repair-bench.json');

      for (const pair of bench.repairPairs) {
        const fix = fixLatexError({ errorMessage: pair.errorMessage, errorLine: pair.errorLine, fullCode: pair.brokenTex });
        if (pair.expectedMinimalPatch.kind === 'insert_preamble') {
          expect(fix.fixedSnippet).toBe(pair.expectedMinimalPatch.snippet);
          const patched = computePreambleInsertion(pair.brokenTex, fix.fixedSnippet)!;
          expect(patched.changed).toBe(true);
          expect(patched.updated.split('\n')[0]).toBe(pair.brokenTex.split('\n')[0]);
          expect(patched.updated).toContain(pair.brokenTex.split('\n')[1]!);
        } else {
          expect(fix.originalSnippet).toBe(pair.expectedMinimalPatch.searchText);
          expect(fix.fixedSnippet).toBe(pair.expectedMinimalPatch.replaceText);
          expect(
            resolveAnchorInContent(pair.brokenTex, {
              kind: 'replace',
              searchText: fix.originalSnippet,
              replaceText: fix.fixedSnippet,
              fromLine: fix.startLine,
              toLine: fix.endLine,
            }),
          ).not.toBeNull();
        }
      }

      const [a1, a2, a3, a4] = bench.anchorResolutionStressCases;
      const doc1 = a1.docLines.join('\n');
      const res1 = resolveAnchorInContent(doc1, { kind: 'replace', ...a1.patch, toLine: a1.patch.fromLine })!;
      expect(doc1.slice(0, res1.from).split('\n').length).toBe(a1.expectedResolvedLine);

      expect(resolveAnchorInContent(a2.docLines.join('\n'), { kind: 'replace', ...a2.patch, toLine: a2.patch.fromLine })).toBeNull();

      const prePatch = computePreambleInsertion(a3.doc, a3.incomingPackages.join('\n'))!;
      expect(prePatch.addedLines).toEqual(a3.expectedInsertedPackages);
      expect(prePatch.skippedLines).toEqual(['\\usepackage{amsmath}']);
      expect(prePatch.updated.lastIndexOf('\\usepackage{booktabs}')).toBeGreaterThan(prePatch.updated.indexOf(a3.expectedInsertedAfter));

      expect(resolveSafeCursorInsertion(a4.lineText, a4.cursorCol, a4.insertSnippet)).toEqual({
        from: a4.lineText.length,
        to: a4.lineText.length,
        replacementText: `\n${a4.insertSnippet}`,
      });
    });
  });
});
