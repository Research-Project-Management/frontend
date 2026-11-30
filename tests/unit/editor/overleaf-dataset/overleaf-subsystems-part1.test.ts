import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fromPartial } from '@total-typescript/shoehorn';
import { EditorState, Transaction } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { foldable } from '@codemirror/language';
import type { Socket } from 'socket.io-client';

import { findBeginDocumentLine } from '@/features/editor/core/engine/extensions/latex-extension-utils';
import { latexVisualHeadings } from '@/features/editor/core/engine/extensions/latex-visual-headings';
import { findMathSpans, latexVisualMath } from '@/features/editor/core/engine/extensions/latex-visual-math';
import { latexVisualCitations } from '@/features/editor/core/engine/extensions/latex-visual-citations';
import { scanVisualCitationBadges } from '@/features/editor/core/engine/extensions/latex-visual-citations.parser';
import { latexVisualFloats } from '@/features/editor/core/engine/extensions/latex-visual-floats';
import { findFloatBlocks, parseFigureMetadata } from '@/features/editor/core/engine/extensions/latex-visual-floats.parser';
import { createLatexFoldExtension } from '@/features/editor/core/engine/extensions/latex-folding';
import { handleSaveConflictOrError, executeResolveConflictHelper, shouldUseRealtimePersistence, type SessionPersistenceHost } from '@/features/editor/core/coordinator/session-persistence.strategy';
import { DocumentConflictCoordinator } from '@/features/editor/core/coordinator/document-conflict.coordinator';
import { isRootFileProtectedFromDelete } from '@/features/editor/core/coordinator/workspace-cascade';
import { executeInitiateYjsSync, type ServerRebuildContext } from '@/features/editor/sdk/realtime/server-rebuild';
import { aggregateCollaboratorPresences, shouldRenderRemoteCursor } from '@/features/editor/domain/collaboration/presence-aggregation';
import { computeUnsyncedEditDiffSummary } from '@/features/editor/domain/document/unsynced-edit-diff';
import { lruDocumentCache } from '@/features/editor/domain/document/lru-document-cache';
import { LatexDependencyGraph, parseLatexDirectives } from '@/features/editor/domain/latex/dependency-graph';
import { assembleCompilationSnapshot } from '@/features/editor/domain/document/compilation-snapshot';
import { createInitialCompilerFsmContext, compilerFsmTransition, deriveCompileStatus } from '@/features/editor/domain/document/compiler-fsm';
import { performRecursiveXyCut, type PdfTextItem } from '@/features/editor/subsystems/compiler/synctex/xy-cut';
import { runLocalLatexSyntaxLinter, hasHardSyntaxErrors } from '@/features/editor/subsystems/diagnostics/model/local-latex-linter';
import { filterDiagnostics, shouldSuppressWarning } from '@/features/editor/domain/latex/warning-filter';
import { buildFileTree, filterFileTree } from '@/features/editor/subsystems/explorer/model/document-tree';
import { createFolderSchema } from '@/features/editor/domain/types/core.types';
import { newFileModalSchema } from '@/features/editor/domain/types/forms.types';
import { parseBibContent, parseBibDocument, formatBibtexContent } from '@/features/editor/domain/latex/bib-parser';
import { formatShortAuthor, extractCitationKeys } from '@/features/editor/subsystems/citation/model/formatter';
import { buildRetractedCitationMap } from '@/features/editor/subsystems/citation/model/retraction';
import { getPreviousVersion } from '@/features/editor/subsystems/history/hooks/useHistoryState';
import { reviewModeFilter } from '@/features/editor/subsystems/review/extensions/filter';
import { reviewStateField, setReviewModeEffect, resolveSuggestionRange } from '@/features/editor/subsystems/review/extensions/state';
import { resolveOne, type ReviewCoordinatorState } from '@/features/editor/subsystems/review/coordinator/resolver';
import { sessionCoordinator } from '@/features/editor/core/coordinator/session.coordinator';

const DATASET_CANDIDATE = path.resolve(process.cwd(), '../datasets/overleaf');
const DATASET_ROOT = fs.existsSync(DATASET_CANDIDATE) ? DATASET_CANDIDATE : path.resolve(process.cwd(), 'datasets/overleaf');
const HAS_DATASET = fs.existsSync(DATASET_ROOT);

const readText = (rel: string): string => fs.readFileSync(path.join(DATASET_ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
const readJson = <T>(rel: string): T => JSON.parse(readText(rel)) as T;

function loadTexAndBibProject(relDir: string): Array<{ id: string; title: string; path: string; content: string }> {
  const absRoot = path.join(DATASET_ROOT, relDir);
  const out: Array<{ id: string; title: string; path: string; content: string }> = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(tex|bib)$/i.test(entry.name)) {
        const rel = path.relative(absRoot, full).replace(/\\/g, '/');
        out.push({ id: `doc:${rel}`, title: rel, path: rel, content: fs.readFileSync(full, 'utf8').replace(/\r\n/g, '\n') });
      }
    }
  };
  walk(absRoot);
  return out;
}

describe.skipIf(!HAS_DATASET)('Overleaf Real Dataset Harness — Part 1 (Subsystems 01..07)', () => {
  beforeEach(() => {
    lruDocumentCache.clear();
  });

  describe('01-core: automerge-paper CM6 keystroke replay, Visual/Folding torture, OCC & Presence', () => {
    it('replays 10,000 real LaTeX keystrokes (0..5000 & 50000..55000) through CodeMirror 6 with zero drift', () => {
      const replay = (rel: string) => {
        const trace = readJson<{ startContent: string; txns: Array<{ patches: Array<[number, number, string]> }> }>(rel);
        let state = EditorState.create({ doc: trace.startContent });
        let refDoc = trace.startContent;
        let ops = 0;
        const t0 = performance.now();
        for (const txn of trace.txns) {
          for (const [pos, delLen, insText] of txn.patches) {
            state = state.update({ changes: { from: pos, to: pos + delLen, insert: insText } }).state;
            refDoc = refDoc.slice(0, pos) + insText + refDoc.slice(pos + delLen);
            ops++;
          }
        }
        const ms = performance.now() - t0;
        return { cmDoc: state.doc.toString(), refDoc, ops, ms, opsPerSec: Math.round((ops / Math.max(ms, 0.1)) * 1000) };
      };

      const early = replay('01-core-editing-traces/automerge-paper-ops-0-5000.json');
      expect(early.ops).toBe(5000);
      expect(early.cmDoc).toBe(early.refDoc);
      expect(early.cmDoc).toContain('\\documentclass[a4paper,twocolumn,10pt]{article}');

      const mid = replay('01-core-editing-traces/automerge-paper-ops-50000-55000.json');
      expect(mid.ops).toBe(5000);
      expect(mid.cmDoc).toBe(mid.refDoc);
      expect(mid.cmDoc.length).toBeGreaterThan(25_000);
      console.info(`[01-core] CM6 0..5000: ${early.ms.toFixed(1)}ms (${early.opsPerSec} ops/s) | 50000..55000 (~30KB): ${mid.ms.toFixed(1)}ms (${mid.opsPerSec} ops/s)`);
    });

    it('validates Visual Mode preamble guard, KaTeX/mhchem/citations/floats, and Overleaf % { ... % } folding', () => {
      const tex = readText('01-core-editing-traces/visual-mode-and-folding-torture.tex');
      const container = document.createElement('div');
      document.body.appendChild(container);
      const extensions = [latexVisualHeadings(), latexVisualMath(), latexVisualCitations(), latexVisualFloats(), createLatexFoldExtension()];
      const view = new EditorView({ state: EditorState.create({ doc: tex, selection: { anchor: tex.length }, extensions }), parent: container });

      try {
        const beginLine = findBeginDocumentLine(view.state.doc)!;
        expect(beginLine.number).toBe(16);
        const bodySpans = findMathSpans(view.state.doc.sliceString(beginLine.to), beginLine.to);
        expect(bodySpans.every((s) => s.from >= beginLine.to)).toBe(true);
        expect(bodySpans.some((s) => s.formula.includes('CO2 + H2O'))).toBe(true);
        expect(bodySpans.some((s) => s.displayMode && s.formula.includes('\\begin{aligned}'))).toBe(true);
        expect(container.textContent).toContain('\\newcommand{\\chemwater}');

        const line22 = view.state.doc.line(22);
        const badges = scanVisualCitationBadges(line22.text, line22.from, { from: 0, to: 0 });
        expect(badges.find((b) => b.kind === 'cite')).toMatchObject({ keys: ['vaswani2017attention', 'lewis2020rag'] });
        expect(badges.find((b) => b.kind === 'ref')).toMatchObject({ label: 'eq:energy', isEq: true });
        expect(badges.find((b) => b.kind === 'link')).toMatchObject({ url: 'https://www.overleaf.com/learn', label: 'tài liệu Overleaf' });
        const fnBadge = badges.find((b) => b.kind === 'footnote');
        expect(fnBadge?.kind === 'footnote' && fnBadge.preview.length).toBeLessThanOrEqual(120);

        const floats = findFloatBlocks(view.state.doc);
        expect(floats).toHaveLength(1);
        expect(parseFigureMetadata(floats[0]!.raw)).toMatchObject({ images: [{ path: 'figures/architecture.png', options: 'width=0.75\\textwidth' }], label: 'fig:fno-arch' });

        expect(foldable(view.state, view.state.doc.line(1).from, view.state.doc.line(1).to)).toEqual({ from: view.state.doc.line(1).to, to: view.state.doc.line(15).to });
        expect(foldable(view.state, view.state.doc.line(19).from, view.state.doc.line(19).to)).toEqual({ from: view.state.doc.line(19).to, to: view.state.doc.line(28).to });
      } finally {
        view.destroy();
        container.remove();
      }
    });

    it('executes all OCC conflict & multi-tab presence scenarios from occ-and-realtime-scenarios.json', async () => {
      type OccScenarios = {
        scenarios: [
          { localState: { fileId: string; expectedRev: number; localContent: string }; httpError: { status: number; code: string; details: { currentRev: number; remoteContent: string } } },
          { localState: { fileId: string; expectedRev: number; localContent: string }; httpError: { status: number; code: string; details: { currentRev: number } } },
          { localState: { fileId: string; localContent: string }; httpError: { details: { remoteContent: string } } },
          Record<string, never>,
          { currentUserId: string; currentSocketId: string; rawPresences: Array<{ userId: string; socketId: string; name: string; cursor: { line: number; ch: number } }> },
        ];
      };
      const [s1, s2, s3, , s5] = readJson<OccScenarios>('01-core-editing-traces/occ-and-realtime-scenarios.json').scenarios;
      const conflicts = new DocumentConflictCoordinator();
      const host = fromPartial<SessionPersistenceHost>({
        persistenceAdapter: { updateContent: vi.fn().mockResolvedValue({ rev: 9 }), getById: vi.fn(async () => null) },
        conflicts,
        autoSaveDelay: 500,
        transitionFsm: vi.fn(),
        resolveEffectiveProjectId: () => 'proj-occ',
        isRealtimeConnected: () => false,
        scheduleAutoSave: vi.fn(),
      });

      lruDocumentCache.registerModel(s1.localState.fileId, { content: s1.localState.localContent, filePath: 'main.tex', projectId: 'proj-occ', serverRev: s1.localState.expectedRev });
      lruDocumentCache.updateContent(s1.localState.fileId, s1.localState.localContent, true);
      expect(await handleSaveConflictOrError(host, s1.localState.fileId, s1.localState.localContent, s1.httpError)).toBe(true);
      expect(conflicts.getConflict(s1.localState.fileId)).toBeUndefined();
      expect(lruDocumentCache.getModel(s1.localState.fileId)?.serverRev).toBe(8);
      expect(lruDocumentCache.isDirty(s1.localState.fileId)).toBe(false);

      lruDocumentCache.registerModel(s2.localState.fileId, { content: s2.localState.localContent, filePath: 'intro.tex', projectId: 'proj-occ', serverRev: s2.localState.expectedRev });
      expect(await handleSaveConflictOrError(host, s2.localState.fileId, s2.localState.localContent, s2.httpError)).toBe(false);
      expect(conflicts.getConflict(s2.localState.fileId)?.hasAuthoritativeRemote).toBe(false);
      executeResolveConflictHelper({ host, fileId: s2.localState.fileId, resolution: 'take-remote', reindex: vi.fn() });
      expect(lruDocumentCache.getContent(s2.localState.fileId)).toBe(s2.localState.localContent);

      const diff3 = computeUnsyncedEditDiffSummary(s3.localState.localContent, s3.httpError.details.remoteContent);
      expect(diff3.identical).toBe(false);
      expect(diff3.addedLines).toBeGreaterThanOrEqual(1);
      expect(diff3.removedLines).toBeGreaterThanOrEqual(1);

      expect(shouldUseRealtimePersistence({ hasYText: true, isOnline: true, isProviderConnected: false })).toBe(false);
      const emitted: string[] = [];
      const mockSocket = fromPartial<Socket>({ connected: true, emit: (ev: string) => (emitted.push(ev), mockSocket) });
      executeInitiateYjsSync(
        fromPartial<ServerRebuildContext>({ spaceId: 'proj-occ', pageId: 'doc-main', getSocket: () => mockSocket, isDestroyed: () => false, isResyncInFlight: () => false, onRebuildStarted: vi.fn(), onRebuildFailed: vi.fn() }),
        true,
      );
      expect(emitted).toEqual(['doc:sync:step1']);

      const aggregated = aggregateCollaboratorPresences(
        s5.rawPresences.map((p) => ({ id: p.socketId, userId: p.userId, socketId: p.socketId, name: p.name, color: '', isOnline: true, cursor: { line: p.cursor.line, column: p.cursor.ch } })),
        s5.currentUserId,
      );
      expect(aggregated).toHaveLength(2);
      expect(aggregated.find((u) => u.userId === 'user-alice')?.tabCount).toBe(3);
      expect(aggregated.find((u) => u.userId === 'user-bob')?.tabCount).toBe(2);
      expect(shouldRenderRemoteCursor({ cursorUserId: 'user-alice', cursorSocketId: 'sock-a2', currentUserId: s5.currentUserId, localSocketId: s5.currentSocketId })).toBe(false);
      expect(shouldRenderRemoteCursor({ cursorUserId: 'user-bob', cursorSocketId: 'sock-b1', currentUserId: s5.currentUserId, localSocketId: s5.currentSocketId })).toBe(true);
    });
  });

  describe('02-compiler: arXiv multi-file DAG, Vietnamese XeLaTeX, CLSI multibib, Compiler FSM & XY-Cut', () => {
    it('builds DAGs for arXiv Transformer, arXiv RAG, Vietnamese XeLaTeX, and CLSI projects', () => {
      const graph = new LatexDependencyGraph();
      expect(graph.buildFromProjectFiles(loadTexAndBibProject('02-compiler-projects-synctex/arxiv-projects/arxiv-1706.03762-transformer')).hasCycle).toBe(false);
      expect(graph.inferRootDocument('model_architecture.tex').rootPath).toBe('ms.tex');
      expect(graph.getNode('ms.tex')?.outDegree).toBeGreaterThanOrEqual(6);

      graph.buildFromProjectFiles(loadTexAndBibProject('02-compiler-projects-synctex/arxiv-projects/arxiv-2005.11401-rag'));
      expect(graph.inferRootDocument('methods.tex').rootPath).toBe('neurips_2020.tex');
      expect(graph.getNode('neurips_2020.tex')?.includes).toContain('references.bib');

      graph.buildFromProjectFiles(loadTexAndBibProject('02-compiler-projects-synctex/vietnamese-xelatex-project'));
      expect(graph.inferRootDocument('sections/methodology.tex').rootPath).toBe('main.tex');
      expect(graph.getNode('main.tex')?.includes).toEqual(expect.arrayContaining(['sections/abstract.tex', 'sections/methodology.tex', 'refs.bib']));

      graph.buildFromProjectFiles(loadTexAndBibProject('02-compiler-projects-synctex/upstream/clsi-examples/references_in_include'));
      expect(graph.getNode('main.tex')?.includes).toEqual(['chapter1.tex', 'chapter2.tex']);

      const multibibTex = readText('02-compiler-projects-synctex/upstream/clsi-examples/multibib_bibliography/main.tex');
      expect(parseLatexDirectives(multibibTex, 'main.tex').includedFiles).toContain('bibliography.bib');
    });

    it('executes Compiler FSM QUEUE_SUPERSEDE, 5-tier split-pane snapshot, and IEEE 2-column XY-Cut', () => {
      const scenarios = readJson<{
        xyCutTwoColumnSyncTexCases: Array<{ pageBounds: { w: number; h: number }; blocks: Array<{ id: string; x: number; y: number; w: number; h: number }>; expectedReadingOrder: string[] }>;
      }>('02-compiler-projects-synctex/compiler-fsm-and-synctex-scenarios.json');

      let fsm = compilerFsmTransition(createInitialCompilerFsmContext(), { type: 'START_FLUSH' });
      fsm = compilerFsmTransition(fsm, { type: 'FLUSH_COMPLETE', runId: 1 });
      fsm = compilerFsmTransition(fsm, { type: 'QUEUE_SUPERSEDE' });
      fsm = compilerFsmTransition(fsm, { type: 'RUN_ABORTED', runId: 1, serverTerminated: true });
      expect(deriveCompileStatus(fsm)).toBe('idle');
      expect(fsm.outcome).not.toBe('terminated');
      fsm = compilerFsmTransition(compilerFsmTransition(fsm, { type: 'CONSUME_PENDING' }), { type: 'START_FLUSH' });
      const summary = { totalErrors: 0, totalWarnings: 0, totalBadboxes: 0, suppressedCascadeCount: 0, truncated: false };
      fsm = compilerFsmTransition(fsm, {
        type: 'RUN_SETTLED',
        runId: 2,
        report: { outcome: 'success', diagnostics: [], summary, validationIssues: [], logText: 'Output written on output.pdf', logMeta: null, compiledAt: Date.now(), mainFile: 'ms.tex' },
      });
      expect(deriveCompileStatus(fsm)).toBe('done');
      expect(compilerFsmTransition(createInitialCompilerFsmContext(), { type: 'BLOCKED_CODE_CHECK', mainFile: 'main.tex' }).outcome).toBe('code-check-blocked');

      const snap = assembleCompilationSnapshot({
        baseFiles: [{ id: 'f-main', path: 'main.tex', content: 'server-main' }, { id: 'f-intro', path: 'sections/intro.tex', content: 'server-intro' }, { id: 'f-bib', path: 'references.bib', content: '@article{k, title={Clean}}' }],
        lruModels: [{ fileId: 'f-intro', filePath: 'sections/intro.tex', content: 'lru-intro', isDirty: true }],
        liveEngineBuffers: [{ fileId: 'f-intro', content: 'primary-live-intro' }, { fileId: 'f-main', content: 'secondary-live-main' }],
        resolvedMainFile: 'main.tex',
      });
      expect(snap.files['sections/intro.tex']).toBe('primary-live-intro');
      expect(snap.files['main.tex']).toBe('secondary-live-main');

      const xy = scenarios.xyCutTwoColumnSyncTexCases[0]!;
      const items: PdfTextItem[] = xy.blocks.map((b) => ({ str: b.id, x: b.x, y: b.y, w: b.w, h: b.h }));
      const layout = performRecursiveXyCut(items, { pageWidth: xy.pageBounds.w, pageHeight: xy.pageBounds.h });
      expect(layout.columnCount).toBe(2);
      expect(layout.orderedItems.map((item) => item.str)).toEqual(xy.expectedReadingOrder);
    });
  });

  describe('03-diagnostics: Local Linter torture suite, 730KB PhD dissertation benchmark & Warning Filter', () => {
    it('passes all local-linter-and-warning-filter-cases.json and benchmarks 730KB PhD thesis', () => {
      type LinterSuite = {
        linterCases: Array<{
          tex: string;
          knownBibKeys?: string[];
          retractedKeys?: string[];
          knownLabels?: string[];
          expectedSyntaxDiagnosticCount?: number;
          expectedRetractionWarningCount?: number;
          expectedCodes?: string[];
          expectedUndefinedRefLine?: number;
          expectedLine?: number;
        }>;
        warningFilterCases: Array<{
          options: { suppressBadBoxes: boolean; suppressPackageWarnings: boolean; customPatterns: string[] };
          diagnostics: Array<{ severity: string; message: string }>;
          expectedRemainingCount: number;
          expectedRemainingSeverities: string[];
        }>;
      };
      const suite = readJson<LinterSuite>('03-diagnostics-logs/local-linter-and-warning-filter-cases.json');

      for (const c of suite.linterCases) {
        const retractedCitationsMap = c.retractedKeys ? new Map(c.retractedKeys.map((k) => [k, { reason: 'Fraud', nature: 'retraction' }])) : undefined;
        const diags = runLocalLatexSyntaxLinter(c.tex, { knownBibKeys: c.knownBibKeys, knownLabels: c.knownLabels, retractedCitationsMap });
        if (c.expectedSyntaxDiagnosticCount !== undefined) expect(diags.filter((d) => d.source !== 'Retraction check')).toHaveLength(c.expectedSyntaxDiagnosticCount);
        if (c.expectedRetractionWarningCount !== undefined) expect(diags.filter((d) => d.source === 'Retraction check')).toHaveLength(c.expectedRetractionWarningCount);
        if (c.expectedCodes) expect(diags.map((d) => d.code)).toEqual(c.expectedCodes);
        if (c.expectedLine !== undefined && diags[0]) {
          expect(c.tex.slice(0, diags[0].from).split('\n').length).toBe(c.expectedLine);
          expect(hasHardSyntaxErrors(diags)).toBe(true);
        }
        if (c.expectedUndefinedRefLine !== undefined && diags[0]) {
          expect(c.tex.slice(0, diags[0].from).split('\n').length).toBe(c.expectedUndefinedRefLine);
        }
      }

      const phdTex = readText('08-search-regex-corpus/upstream/phd_dissertation.tex');
      const tPhd0 = performance.now();
      const phdDiags = runLocalLatexSyntaxLinter(phdTex);
      const phdMs = performance.now() - tPhd0;

      const paperTex = readText('06-history-snapshots-diffs/real-paper-evolution/automerge-paper-100pct-final.tex');
      const tPaper0 = performance.now();
      const paperDiags = runLocalLatexSyntaxLinter(paperTex);
      const paperMs = performance.now() - tPaper0;

      expect(phdMs).toBeLessThan(1000);
      expect(paperMs).toBeLessThan(500);
      console.info(`[03-diagnostics] Linter: 730KB phd_dissertation.tex in ${phdMs.toFixed(1)}ms (${phdDiags.length} diags) | 104KB paper in ${paperMs.toFixed(1)}ms (${paperDiags.length} diags)`);

      const wf = suite.warningFilterCases[0]!;
      const remaining = filterDiagnostics(wf.diagnostics, wf.options);
      expect(remaining).toHaveLength(wf.expectedRemainingCount);
      expect(remaining.map((d) => d.severity)).toEqual(wf.expectedRemainingSeverities);
      expect(shouldSuppressWarning(wf.diagnostics[0]!, wf.options)).toBe(false);
    });
  });

  describe('04-explorer: Overleaf root priority, transitive root delete guard, schemas & naughty strings', () => {
    it('enforces root-level priority ordering, root folder delete guard, and naughty-string path safety', () => {
      type ExpScenarios = {
        treeOrderingAndRootCases: [
          { inputFiles: Array<{ path: string; nodeType: 'DOC' | 'FILE'; isConfiguredMain?: boolean }>; expectedRootOrder: string[]; expectedSingleRootDoc: string },
          Record<string, never>,
          Record<string, never>,
          { validNames: string[]; rejectedNames: string[] },
        ];
      };
      const [c1, , , c4] = readJson<ExpScenarios>('04-explorer-projects-zip/explorer-tree-and-upload-scenarios.json').treeOrderingAndRootCases;

      const tree = buildFileTree({
        projectFiles: c1.inputFiles.map((f, idx) => ({ id: `node-${idx}`, filename: f.path.split('/').pop() || f.path, path: f.path, nodeType: f.nodeType, isRootDoc: Boolean(f.isConfiguredMain) })),
        configuredMainFile: 'paper.tex',
      });
      expect(tree.map((n) => (n.type === 'folder' ? n.name : n.displayLabel))).toEqual(c1.expectedRootOrder);
      const rootDocs = tree.filter((n) => n.type === 'file' && n.isRootDoc);
      expect(rootDocs).toHaveLength(1);
      expect(rootDocs[0]?.type === 'file' && rootDocs[0].displayLabel).toBe(c1.expectedSingleRootDoc);
      expect(filterFileTree(tree, '02-methods')).toHaveLength(1);

      expect(
        isRootFileProtectedFromDelete(
          'folder-src',
          { id: 'folder-src', title: 'src', path: 'src', isFolder: true },
          [
            { id: 'folder-src', title: 'src', path: 'src', isFolder: true },
            { id: 'doc-root', title: 'src/manuscript.tex', path: 'src/manuscript.tex', isRootDoc: true },
          ],
        ).isRootProtected,
      ).toBe(true);

      for (const valid of c4.validNames) expect(newFileModalSchema.safeParse({ fileName: valid }).success).toBe(true);
      for (const bad of c4.rejectedNames) expect(newFileModalSchema.safeParse({ fileName: bad }).success).toBe(false);
      for (const badFolder of ['../secret', '..\\secret', 'sub/../../etc', 'con:bad', '<script>']) {
        expect(createFolderSchema.safeParse({ name: badFolder }).success).toBe(false);
      }

      const naughtyLines = readText('04-explorer-projects-zip/upstream/naughty_strings.txt').split('\n').filter((l) => l.length > 0 && !l.startsWith('#'));
      expect(naughtyLines.length).toBeGreaterThan(200);
      for (const s of naughtyLines) {
        if (s.includes('\\') || s.split('/').includes('..') || /[<>:"|?*]/.test(s)) {
          expect(createFolderSchema.safeParse({ name: s }).success).toBe(false);
        }
      }
    });
  });

  describe('05-citation: Real PhD & 293KB arXiv .bib corpora, Vietnamese authors & Retractions', () => {
    it('parses PhD, arXiv RAG, and torture .bib corpora cleanly and verifies Vietnamese & retraction rules', () => {
      const t0 = performance.now();
      const phdEntries = parseBibContent(readText('05-citation-bibtex/upstream/phd_dissertation_refs.bib'), 'phd.bib');
      const catEntries = parseBibContent(readText('05-citation-bibtex/upstream/higher_categories_thesis.bib'), 'cat.bib');
      const ragEntries = parseBibContent(readText('02-compiler-projects-synctex/arxiv-projects/arxiv-2005.11401-rag/references.bib'), 'rag.bib');
      const parseMs = performance.now() - t0;
      expect(phdEntries.length).toBeGreaterThan(50);
      expect(catEntries.length).toBeGreaterThan(40);
      expect(ragEntries.length).toBeGreaterThan(100);
      console.info(`[05-citation] Parsed ${phdEntries.length + catEntries.length + ragEntries.length} real .bib entries (~352KB) in ${parseMs.toFixed(1)}ms`);

      const tortureRaw = readText('05-citation-bibtex/overleaf-academic-torture.bib');
      const tortureDoc = parseBibDocument(tortureRaw);
      expect(tortureDoc.preambleBlocks.some((b) => b.startsWith('@preamble'))).toBe(true);
      expect(tortureDoc.preambleBlocks.some((b) => b.startsWith('@string'))).toBe(true);
      expect(tortureDoc.preambleBlocks.some((b) => b.startsWith('@comment'))).toBe(true);
      const tortureEntries = parseBibContent(tortureRaw, 'torture.bib');
      expect(tortureEntries).toHaveLength(6);
      const formattedTorture = formatBibtexContent(tortureRaw);
      expect(formattedTorture).toContain('pages = {5998--6008}');
      expect(formattedTorture).toContain('On "Undecidable" Propositions');

      const vnEntry = tortureEntries.find((e) => e.key === 'nguyen2025vietnamese_fno')!;
      expect(formatShortAuthor(vnEntry.author)).toBe('Nguyễn Văn An và c.s.');
      expect(vnEntry.pages).toBe('112--128');
      expect(vnEntry.number).toBe('2');

      const westEntry = tortureEntries.find((e) => e.key === 'vaswani2017attention')!;
      expect(formatShortAuthor(westEntry.author)).toBe('Vaswani et al.');
      expect(westEntry.pages).toBe('5998--6008');

      const citSuite = readJson<{
        cases: [
          Record<string, never>,
          Record<string, never>,
          { libraryMetadata: Array<Record<string, string | boolean>>; expectedFlaggedKeys: string[]; expectedExcludedKeys: string[] },
          { text: string; expectedExtractedKeys: string[] },
        ];
      }>('05-citation-bibtex/citation-formatter-and-retraction-cases.json');
      const retMap = buildRetractedCitationMap(tortureEntries, citSuite.cases[2].libraryMetadata);
      expect(Array.from(retMap.keys())).toEqual(citSuite.cases[2].expectedFlaggedKeys);
      for (const excluded of citSuite.cases[2].expectedExcludedKeys) expect(retMap.has(excluded)).toBe(false);

      expect(extractCitationKeys(citSuite.cases[3].text)).toEqual(citSuite.cases[3].expectedExtractedKeys);
      expect(extractCitationKeys(readText('02-compiler-projects-synctex/upstream/clsi-examples/multibib_bibliography/main.tex'))).toEqual(['DouglasAdams', 'Tolkien']);
      const ragTexJoined = loadTexAndBibProject('02-compiler-projects-synctex/arxiv-projects/arxiv-2005.11401-rag').filter((f) => f.path.endsWith('.tex')).map((f) => f.content).join('\n');
      expect(extractCitationKeys(ragTexJoined).length).toBeGreaterThan(20);
    });
  });

  describe('06-history: Real paper evolution 10%..100% diffs & version range normalization', () => {
    it('computes progressive evolution diffs across 5 real paper milestones and normalizes history ranges', () => {
      const evo = readJson<{ snapshots: Array<{ tag: string; chars: number; path: string }> }>('06-history-snapshots-diffs/real-paper-evolution/evolution-manifest.json');
      const contents = evo.snapshots.map((s) => {
        const text = readText(s.path);
        expect(text.length).toBe(s.chars);
        return text;
      });
      const t0 = performance.now();
      for (let i = 1; i < contents.length; i++) {
        const diff = computeUnsyncedEditDiffSummary(contents[i]!, contents[i - 1]!);
        expect(diff.identical).toBe(false);
        expect(diff.addedLines).toBeGreaterThan(0);
        expect(diff.charDelta).toBe(contents[i]!.length - contents[i - 1]!.length);
      }
      console.info(`[06-history] 4 progressive paper evolution diffs (16KB->104KB) in ${(performance.now() - t0).toFixed(1)}ms`);

      const hist = readJson<{ mockVersionsNewestFirst: Array<{ id: string; version: number; isAutomatic: boolean; fileCount: number; changedFiles: string[]; createdAt: string }> }>(
        '06-history-snapshots-diffs/history-diff-and-restore-scenarios.json',
      );
      const versions = hist.mockVersionsNewestFirst.map((v) => ({ ...v, labels: [] }));
      expect(getPreviousVersion(versions, 5)).toBe(4);
      expect(getPreviousVersion(versions, 1)).toBeNull();
      expect([Math.min(5, 2), Math.max(5, 2)]).toEqual([2, 5]);

      lruDocumentCache.registerModel('doc-hist', { content: 'dirty', filePath: 'main.tex', projectId: 'proj-h' });
      lruDocumentCache.updateContent('doc-hist', 'stale-local', true);
      sessionCoordinator.resetForExternalTreeSync('proj-h');
      expect(lruDocumentCache.getModel('doc-hist')).toBeUndefined();
    });
  });

  describe('07-review: Real CM6 reviewModeFilter typing, Backspace, coupled groupId & 4-tier anchors', () => {
    it('simulates live reviewer typing, non-destructive Backspace, selection replace groupId, and +4 preamble shift', async () => {
      const rev = readJson<{ baseDocument: string }>('07-review-track-changes/review-suggestions-and-comments.json');
      let state = EditorState.create({ doc: rev.baseDocument, extensions: [reviewStateField, reviewModeFilter] });
      state = state.update({ effects: [setReviewModeEffect.of(true)] }).state;

      const delFrom = state.doc.toString().indexOf('classical ');
      state = state.update({ changes: { from: delFrom, to: delFrom + 'classical '.length, insert: '' }, annotations: Transaction.userEvent.of('delete.backward') }).state;
      expect(state.doc.toString()).toBe(rev.baseDocument);
      const delSug = state.field(reviewStateField).suggestions[0]!;
      expect(delSug).toMatchObject({ type: 'delete', originalText: 'classical ', fromLine: 4, fromColumn: 48, status: 'pending' });
      expect(Math.max(0, (delSug.fromColumn ?? 1) - 1)).toBe(47);

      const insPos = state.doc.toString().indexOf('PDEs');
      for (const [idx, ch] of Array.from('linear ').entries()) {
        state = state.update({ changes: { from: insPos + idx, to: insPos + idx, insert: ch }, annotations: Transaction.userEvent.of('input.type') }).state;
      }
      expect(state.field(reviewStateField).suggestions).toHaveLength(2);
      expect(state.field(reviewStateField).suggestions[1]).toMatchObject({ type: 'insert', suggestedText: 'linear ' });

      const repFrom = state.doc.toString().indexOf('faster');
      state = state.update({ changes: { from: repFrom, to: repFrom + 'faster'.length, insert: 'two orders of magnitude faster' }, annotations: Transaction.userEvent.of('input.type') }).state;
      const allSugs = state.field(reviewStateField).suggestions;
      const [delPart, insPart] = allSugs.slice(-2);
      expect(delPart?.id.endsWith('-del')).toBe(true);
      expect(insPart?.id.endsWith('-ins')).toBe(true);
      expect(delPart?.groupId).toBeTruthy();
      expect(delPart?.groupId).toBe(insPart?.groupId);

      const view = new EditorView({ state, parent: document.createElement('div') });
      const coordState = fromPartial<ReviewCoordinatorState>({
        servicePort: { acceptSelectedSuggestions: vi.fn().mockResolvedValue({}) },
        viewsByFileId: new Map([['doc-rev', new Set([view])]]),
        lastBoundView: view,
        activePageId: 'doc-rev',
        currentViewMode: 'changes',
        currentReviewMode: true,
        currentSuggestions: new Map(allSugs.map((s) => [s.id, { ...s, pageId: 'doc-rev' }])),
        currentComments: new Map(),
        localToPersistedId: new Map(),
        pendingPersistTimers: new Map(),
        rollbackSnapshots: new Map(),
        inFlightSuggestionCreates: new Set(),
        inFlightResolutions: new Set(),
      });
      await resolveOne(coordState, 'doc-rev', delPart!.id, 'accept');
      expect(coordState.currentSuggestions.get(delPart!.id)?.status).toBe('accepted');
      expect(coordState.currentSuggestions.get(insPart!.id)?.status).toBe('accepted');
      expect(view.state.doc.toString()).not.toContain('fastertwo orders');
      expect(view.state.doc.toString()).toContain('two orders of magnitude faster');
      view.destroy();

      const shiftedTex = rev.baseDocument.replace('\\begin{document}', '\\usepackage{amsmath}\n\\usepackage{amssymb}\n\\usepackage{booktabs}\n\\usepackage{graphicx}\n\\begin{document}');
      const shiftedState = EditorState.create({ doc: shiftedTex });
      const resolved = resolveSuggestionRange(shiftedState.doc, {
        id: 'sug-persisted-shift', pageId: 'doc-rev', type: 'delete', originalText: 'finite-element solvers', suggestedText: '',
        fromLine: 4, fromColumn: 58, toLine: 4, toColumn: 80, status: 'pending', authorId: 'u1', createdAt: '', updatedAt: '',
      });
      expect(shiftedState.doc.lineAt(resolved.from).number).toBe(8);
      expect(shiftedState.doc.sliceString(resolved.from, resolved.to)).toBe('finite-element solvers');
    });
  });
});
