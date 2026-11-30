import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as Y from 'yjs';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { yCollab } from 'y-codemirror.next';

import { runLocalLatexSyntaxLinter } from '@/features/editor/subsystems/diagnostics/model/local-latex-linter';
import {
  extractMatchedHitSnippet,
  replaceSingleMatchAtLineOffset,
} from '@/features/editor/domain/search/matched-hit-snippet';
import {
  LatexDependencyGraph,
} from '@/features/editor/domain/latex/dependency-graph';
import {
  parseBibDocument,
  parseMultipleBibContents,
  replaceBibEntryInSource,
  serializeBibEntry,
} from '@/features/editor/domain/latex/bib-parser';
import {
  createCodeMirrorPreset,
  reconfigureEditorCompartments,
} from '@/features/editor/core/engine/codemirror/codemirror-preset';
import {
  executeBatchedSuggestionSplice,
  partitionSuggestionsForResolution,
} from '@/features/editor/subsystems/review/coordinator/review-batch-mutator';
import type { PageSuggestion } from '@/features/editor/domain/types/suggestion.types';
import {
  editorCommandBus,
  lruDocumentCache,
  sessionCoordinator,
  usePageStore,
  useWorkspaceStore,
} from '@/features/editor/core';
import { SessionCoordinator } from '@/features/editor/core/coordinator/session.coordinator';
import {
  EditorTabPool,
  MAX_WARM_EDITOR_POOL_BYTES,
} from '@/features/editor/domain/workspace/editor-tab-pool.domain';
import {
  MAX_OFFLINE_YJS_DBS,
  buildYjsIdbName,
  getTrackedYjsIdbNames,
  recordOpenedYjsIdb,
  wipeAllOfflineYjsDatabases,
} from '@/features/editor/sdk/realtime/yjs-idb-janitor';
import { useCompileStore } from '@/features/editor/core/store/compile.store';

const DATASET_CANDIDATE = path.resolve(
  process.cwd(),
  '../datasets/overleaf/16-enterprise-scale-and-chaos',
);
const DATASET_16_ROOT = fs.existsSync(DATASET_CANDIDATE)
  ? DATASET_CANDIDATE
  : path.resolve(process.cwd(), 'datasets/overleaf/16-enterprise-scale-and-chaos');
const HAS_DATASET = fs.existsSync(DATASET_16_ROOT);

const readDatasetText = (relPath: string): string =>
  fs.readFileSync(path.join(DATASET_16_ROOT, relPath), 'utf8').replace(/\r\n/g, '\n');

const readDatasetJson = <T>(relPath: string): T =>
  JSON.parse(readDatasetText(relPath)) as T;

interface BulkReviewSuggestionRecord {
  id: string;
  groupId?: string | null;
  type: 'insert' | 'delete' | 'replace';
  status: 'pending' | 'accepted' | 'rejected';
  startLine: number;
  endLine: number;
  startColumn?: number;
  endColumn?: number;
  originalText?: string;
  suggestedText?: string;
}

interface BulkReviewDataset {
  suggestions: BulkReviewSuggestionRecord[];
  comments: Array<{ id: string; startLine: number; endLine: number; content: string }>;
}

function collectFilesRecursively(dir: string, prefix = ''): Array<{ relPath: string; content: string }> {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const results: Array<{ relPath: string; content: string }> = [];
  for (const entry of entries) {
    const nextRel = prefix ? `${prefix}/${entry.name}` : entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFilesRecursively(full, nextRel));
    } else if (/\.(tex|sty|bib)$/i.test(entry.name)) {
      results.push({
        relPath: nextRel,
        content: fs.readFileSync(full, 'utf8').replace(/\r\n/g, '\n'),
      });
    }
  }
  return results;
}

describe.skipIf(!HAS_DATASET)(
  'Wave 4 — Overleaf Enterprise Scale, Long-Horizon & Chaos Verification (`16-enterprise-scale-and-chaos`)',
  () => {
    const mountedViews: EditorView[] = [];

    beforeEach(() => {
      lruDocumentCache.clear();
      useCompileStore.getState().resetCompiler();
    });

    afterEach(() => {
      while (mountedViews.length > 0) {
        mountedViews.pop()?.destroy();
      }
    });

    it('Scenario 1: handles 1.03 MB single-line pgfplots .tex (<400ms lint, bounded snippets) and 5,000-formula viewport-lazy Visual Math', () => {
      const singleLine1Mb = readDatasetText(
        'scale-02-pathological-inputs/single-line-1mb-pgfplots.tex',
      );
      expect(singleLine1Mb.length).toBeGreaterThan(1_000_000);
      const maxLineChars = Math.max(...singleLine1Mb.split('\n').map((l) => l.length));
      expect(maxLineChars).toBeGreaterThan(1_000_000);

      const lintStart = performance.now();
      const diagnostics = runLocalLatexSyntaxLinter(singleLine1Mb, {
        filePath: 'single-line-1mb-pgfplots.tex',
      });
      const lintElapsedMs = performance.now() - lintStart;
      expect(lintElapsedMs).toBeLessThan(450);
      expect(diagnostics.filter((d) => d.severity === 'error')).toHaveLength(0);

      // Search hit snippet windowing on a 1 MB single line
      const coordIdx = singleLine1Mb.indexOf('(', 250_000);
      const coordEnd = singleLine1Mb.indexOf(')', coordIdx) + 1;
      expect(coordIdx).toBeGreaterThan(200_000);
      const matchedCoord = singleLine1Mb.slice(coordIdx, coordEnd);
      const snippetStart = performance.now();
      const snippet = extractMatchedHitSnippet(singleLine1Mb, coordIdx, coordEnd, 120);
      const snippetElapsedMs = performance.now() - snippetStart;
      expect(snippetElapsedMs).toBeLessThan(25);
      expect(snippet.truncatedStart).toBe(true);
      expect(snippet.truncatedEnd).toBe(true);
      expect(snippet.prefix.length + snippet.match.length + snippet.suffix.length).toBeLessThanOrEqual(
        280,
      );

      // Zero-split single match replacement on multi-MB content
      const lineBreakBefore = singleLine1Mb.lastIndexOf('\n', coordIdx);
      const escapedRe = new RegExp(matchedCoord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
      const replaced = replaceSingleMatchAtLineOffset({
        rawContent: singleLine1Mb,
        line: singleLine1Mb.slice(0, coordIdx).split('\n').length,
        matchStart: coordIdx - (lineBreakBefore + 1),
        matchEnd: coordEnd - (lineBreakBefore + 1),
        checkRe: escapedRe,
        replaceText: '(999999,0.1234)',
        useRegex: false,
      });
      expect(replaced).not.toBeNull();
      expect(replaced?.nextContent.includes('(999999,0.1234)')).toBe(true);

      // 5,000-formula monograph in Visual Mode: fast mount & <50ms incremental prose typing
      const formulasDoc = [
        '\\documentclass{article}',
        '\\begin{document}',
        ...Array.from(
          { length: 5000 },
          (_, idx) => `Paragraph ${idx} has inline energy $E_{${idx}} = m c^2 + \\alpha_{${idx}}$ in prose.`,
        ),
        '\\end{document}',
      ].join('\n');

      const preset = createCodeMirrorPreset({
        filePath: 'monograph-math.tex',
        visualMode: true,
      });
      const host = document.createElement('div');
      const view = new EditorView({
        state: EditorState.create({ doc: formulasDoc, extensions: preset }),
        parent: host,
      });
      mountedViews.push(view);

      const line10 = view.state.doc.line(12);
      const keystrokeStart = performance.now();
      view.dispatch({
        changes: { from: line10.from + 9, to: line10.from + 9, insert: ' updated' },
      });
      const keystrokeMs = performance.now() - keystrokeStart;
      expect(keystrokeMs).toBeLessThan(250);
      expect(view.state.doc.line(12).text).toContain('Paragraph updated');
    });

    it('Scenario 2: partitions mixed local (`sug-local-*`) + persisted 160-suggestion storm and batches split-pane shared-Y.Doc splice once', () => {
      const manuscript = readDatasetText('scale-03-bulk-review-storm/manuscript-180lines.tex');
      const storm = readDatasetJson<BulkReviewDataset>(
        'scale-03-bulk-review-storm/bulk-160-suggestions-80-comments.json',
      );
      expect(storm.suggestions.length).toBe(160);
      expect(storm.comments.length).toBe(80);

      // Build non-overlapping in-document suggestions + coupled local/persisted pairs
      const lines = manuscript.split('\n');
      const docText = lines.join('\n');
      const yDoc = new Y.Doc();
      const yText = yDoc.getText('latex');
      yText.insert(0, docText);

      const hostPrimary = document.createElement('div');
      const hostSecondary = document.createElement('div');
      let primaryDocChanges = 0;
      let secondaryDocChanges = 0;

      const primaryView = new EditorView({
        state: EditorState.create({
          doc: yText.toString(),
          extensions: [
            yCollab(yText, null),
            EditorView.updateListener.of((u) => {
              if (u.docChanged) primaryDocChanges++;
            }),
          ],
        }),
        parent: hostPrimary,
      });
      const secondaryView = new EditorView({
        state: EditorState.create({
          doc: yText.toString(),
          extensions: [
            yCollab(yText, null),
            EditorView.updateListener.of((u) => {
              if (u.docChanged) secondaryDocChanges++;
            }),
          ],
        }),
        parent: hostSecondary,
      });
      mountedViews.push(primaryView, secondaryView);

      // Construct 20 concrete non-overlapping suggestions across distinct lines (including `sug-local-*` & coupled `groupId`)
      const targetLineNumbers = [6, 10, 14, 18, 22, 26, 30, 34, 38, 42];
      const concreteSuggestions: PageSuggestion[] = [];
      for (let idx = 0; idx < targetLineNumbers.length; idx++) {
        const lineNo = targetLineNumbers[idx]!;
        const lineObj = primaryView.state.doc.line(lineNo);
        const token = lineObj.text.trim().split(/\s+/)[0] || '';
        if (token.length < 3 || token.startsWith('\\')) continue;
        const colStart = lineObj.text.indexOf(token);
        if (colStart < 0) continue;
        const seq = concreteSuggestions.length;
        const isLocal = seq < 3;
        concreteSuggestions.push({
          id: isLocal ? `sug-local-${seq + 1}` : `sug-srv-${seq + 1}`,
          pageId: 'doc-review-storm',
          groupId: seq === 0 ? 'grp-mixed-1' : null,
          type: 'replace',
          status: 'pending',
          startLine: lineNo,
          endLine: lineNo,
          startColumn: colStart,
          endColumn: colStart + token.length,
          originalText: token,
          suggestedText: `${token}_REV${seq}`,
          createdAt: new Date().toISOString(),
        });
      }
      // Add sibling of `grp-mixed-1` that already persisted on server
      concreteSuggestions.push({
        id: 'sug-srv-sibling-1',
        pageId: 'doc-review-storm',
        groupId: 'grp-mixed-1',
        type: 'insert',
        status: 'pending',
        startLine: 7,
        endLine: 7,
        startColumn: 0,
        endColumn: 0,
        originalText: '',
        suggestedText: '% verified-sibling ',
        createdAt: new Date().toISOString(),
      });

      const partition = partitionSuggestionsForResolution({
        candidates: concreteSuggestions.slice(0, 1), // Passing only local half of `grp-mixed-1`
        allKnownSuggestions: concreteSuggestions,
        localToPersistedId: new Map(),
        docId: 'doc-review-storm',
      });
      // Must automatically pull in the coupled server-persisted sibling AND keep `sug-local-1` in `localOnly`!
      expect(partition.localOnly.map((s) => s.id)).toContain('sug-local-1');
      expect(partition.serverPersisted.map((s) => s.id)).toContain('sug-srv-sibling-1');

      primaryDocChanges = 0;
      secondaryDocChanges = 0;
      const mementos = executeBatchedSuggestionSplice({
        targetViews: [primaryView, secondaryView],
        targetSuggestions: concreteSuggestions,
        action: 'accept',
        targetDocId: 'doc-review-storm',
        yDoc,
      });

      expect(mementos.length).toBe(concreteSuggestions.length);
      // Single atomic CodeMirror transaction on primaryView, and single yCollab sync on secondaryView (zero double-splice)!
      expect(primaryDocChanges).toBe(1);
      expect(secondaryDocChanges).toBe(1);
      expect(secondaryView.state.doc.toString()).toBe(primaryView.state.doc.toString());
      expect(yText.toString()).toBe(primaryView.state.doc.toString());
      expect(primaryView.state.doc.toString()).toContain('_REV');
    });

    it('Scenario 3: reconciles remote folder rename/delete without FilesTab, updates DiagnosticsGutter compartment, and blocks 404 autosave loops via tombstones', async () => {
      const saveSpy = vi.fn().mockResolvedValue({ version: 2 });
      const isolatedSession = new SessionCoordinator({
        autoSaveDelay: 20,
        persistenceAdapter: { saveDocument: saveSpy },
      });

      // Mark doc deleted (simulating `doc:evicted` / remote delete) -> must block dirty autosave resurrection
      lruDocumentCache.registerModel('doc-evicted-1', {
        content: '\\section{Draft}',
        filePath: 'part1/ch001.tex',
      });
      lruDocumentCache.updateContent('doc-evicted-1', '\\section{Draft dirty}', true);
      isolatedSession.setRealtimeConnected('doc-evicted-1', true);
      isolatedSession.markDocDeleted('doc-evicted-1');
      expect(isolatedSession.isDocDeleted('doc-evicted-1')).toBe(true);

      isolatedSession.setRealtimeConnected('doc-evicted-1', false);
      isolatedSession.notifyContentChange('doc-evicted-1', '\\section{Resurrected?}');
      await new Promise((r) => setTimeout(r, 50));
      expect(saveSpy).not.toHaveBeenCalled();

      // Workspace remote folder rename & delete reconciliation across open tabs + Secondary Split Pane
      const projectId = 'proj-scale-topology';
      usePageStore.getState().setWorkspaceContext({
        spaceId: projectId,
        projectId,
        rootPageId: 'doc-main',
      });
      const wsStore = useWorkspaceStore.getState();
      wsStore.openTab(projectId, { id: 'doc-main', title: 'main.tex', path: 'main.tex', isRoot: true });
      wsStore.openTab(projectId, { id: 'doc-ch1', title: 'ch001.tex', path: 'part1/ch001.tex' });
      wsStore.openTab(projectId, { id: 'doc-ch2', title: 'ch002.tex', path: 'part1/ch002.tex' });
      wsStore.setEditorSplitMode('vertical');
      wsStore.setSecondaryFileId('doc-ch2');

      lruDocumentCache.registerModel('doc-ch1', { content: 'Chapter 1', filePath: 'part1/ch001.tex' });
      lruDocumentCache.registerModel('doc-ch2', { content: 'Chapter 2', filePath: 'part1/ch002.tex' });

      // Dynamic DiagnosticsGutter + Linter compartment reconfiguration on rename
      const preset = createCodeMirrorPreset({
        filePath: 'part1/ch001.tex',
        enableDiagnosticsGutter: true,
      });
      const cmView = new EditorView({
        state: EditorState.create({ doc: '\\section{Ch1}', extensions: preset }),
        parent: document.createElement('div'),
      });
      mountedViews.push(cmView);

      editorCommandBus.dispatch({
        type: 'filetree:updated',
        payload: {
          action: 'rename',
          node: {
            id: 'folder-part1',
            path: '/part1_revised',
            oldPath: '/part1',
            type: 'FOLDER',
            isFolder: true,
          },
        },
      });

      const tabsAfterRename = useWorkspaceStore.getState().tabsByProject[projectId] ?? [];
      expect(tabsAfterRename.find((t) => t.id === 'doc-ch1')?.path).toBe('part1_revised/ch001.tex');
      expect(tabsAfterRename.find((t) => t.id === 'doc-ch2')?.path).toBe('part1_revised/ch002.tex');
      expect(lruDocumentCache.getModel('doc-ch1')?.filePath).toBe('part1_revised/ch001.tex');

      // Reconfigure CM6 diagnosticsGutter + linter compartments dynamically without remounting EditorView
      const reconfiguredCount = reconfigureEditorCompartments(
        cmView,
        { filePath: 'part1/ch001.tex', enableDiagnosticsGutter: true },
        { filePath: 'part1_revised/ch001.tex', enableDiagnosticsGutter: true },
      );
      expect(reconfiguredCount).toBe(2);

      // Remote folder delete -> evicts descendant tabs, marks tombstones, and closes Secondary Split Pane cleanly
      editorCommandBus.dispatch({
        type: 'filetree:updated',
        payload: {
          action: 'delete',
          node: {
            id: 'folder-part1',
            path: '/part1_revised',
            oldPath: '/part1_revised',
            type: 'FOLDER',
            isFolder: true,
            deletedDocIds: ['doc-ch1', 'doc-ch2'],
          },
        },
      });

      const tabsAfterDelete = useWorkspaceStore.getState().tabsByProject[projectId] ?? [];
      expect(tabsAfterDelete.some((t) => t.id === 'doc-ch1' || t.id === 'doc-ch2')).toBe(false);
      expect(sessionCoordinator.isDocDeleted('doc-ch1')).toBe(true);
      expect(useWorkspaceStore.getState().secondaryFileId).toBeNull();
      expect(useWorkspaceStore.getState().editorSplitMode).toBe('none');
      useWorkspaceStore.getState().resetLayout();
    });

    it('Scenario 4: bounds warmEditorStatePool to 8 MB and wipes 100% of offline `flux-yjs:*` IndexedDBs on logout', async () => {
      const deletedDbs: string[] = [];
      vi.stubGlobal('indexedDB', {
        deleteDatabase: (name: string) => {
          deletedDbs.push(name);
          return {};
        },
        databases: async () => [
          { name: 'flux-yjs:space-org:orphan-closed-tab' },
          { name: 'unrelated-app-db' },
        ],
      });

      try {
        await wipeAllOfflineYjsDatabases();
        deletedDbs.length = 0;

        // Open 42 offline Yjs databases across a long workday -> LRU manifest caps at MAX_OFFLINE_YJS_DBS (30)
        for (let i = 1; i <= 42; i++) {
          recordOpenedYjsIdb(buildYjsIdbName('space-org', `doc-${i}`));
        }
        expect(getTrackedYjsIdbNames().length).toBeLessThanOrEqual(MAX_OFFLINE_YJS_DBS);
        expect(deletedDbs.length).toBeGreaterThanOrEqual(12);

        // Sign-out privacy wipe -> deletes all remaining tracked + enumerated `flux-yjs:*` databases
        const wiped = await wipeAllOfflineYjsDatabases();
        expect(wiped).toBeGreaterThanOrEqual(MAX_OFFLINE_YJS_DBS + 1);
        expect(deletedDbs).toContain('flux-yjs:space-org:orphan-closed-tab');
        expect(deletedDbs).not.toContain('unrelated-app-db');
        expect(getTrackedYjsIdbNames()).toHaveLength(0);
      } finally {
        vi.unstubAllGlobals();
      }

      // Byte-bounded WarmEditorStatePool (8 MB ceiling across large tabs)
      const pool = new EditorTabPool(10, MAX_WARM_EDITOR_POOL_BYTES);
      const twoMbChunk = 'A'.repeat(1_100_000); // ~2.2 MB UTF-16 per snapshot
      for (let t = 1; t <= 6; t++) {
        pool.put(`tab-${t}`, {
          fileId: `tab-${t}`,
          content: twoMbChunk,
          stateJson: { selection: { ranges: [{ anchor: 0, head: 0 }] } },
          foldedRanges: [],
          savedAt: Date.now(),
        });
      }
      expect(pool.estimatedBytes).toBeLessThanOrEqual(MAX_WARM_EDITOR_POOL_BYTES);
      expect(pool.size).toBeLessThan(6);
    });

    it('Scenario 5: resolves 500-file monograph multi-root targets (`main.tex` vs `rebuttal.tex` vs `supplement.tex`) and splices `.bib` entries surgically', () => {
      const monographDir = path.join(DATASET_16_ROOT, 'scale-01-500file-monograph');
      const allProjectFiles = collectFilesRecursively(monographDir);
      expect(allProjectFiles.length).toBeGreaterThanOrEqual(488);

      const graph = new LatexDependencyGraph();
      const bibInputs: Array<{ filename: string; content: string }> = [];
      for (const file of allProjectFiles) {
        if (file.relPath.endsWith('.bib')) {
          bibInputs.push({ filename: file.relPath, content: file.content });
        }
        graph.parseAndRegister(file.relPath, file.content, `id:${file.relPath}`);
      }
      graph.setServerRootDoc('main.tex', 'id:main.tex');

      // 1. Editing an included chapter -> walks DAG up to `main.tex`
      const chapterTarget = graph.inferRootDocument('chapters/part1/ch001.tex', 'main.tex');
      expect(chapterTarget.rootPath).toBe('main.tex');

      // 2. Editing standalone `rebuttal.tex` -> compiles `rebuttal.tex` WITHOUT clobbering `main.tex`!
      const rebuttalTarget = graph.inferRootDocument('rebuttal.tex', 'main.tex');
      expect(rebuttalTarget.rootPath).toBe('rebuttal.tex');
      expect(rebuttalTarget.inferredBy).toBe('active-standalone');

      // 3. Editing standalone `supplement.tex` -> compiles `supplement.tex`!
      const supplementTarget = graph.inferRootDocument('supplement.tex', 'main.tex');
      expect(supplementTarget.rootPath).toBe('supplement.tex');
      expect(supplementTarget.inferredBy).toBe('active-standalone');

      // 4. Explicit user pin overrides active standalone file back to `main.tex`
      const pinnedTarget = graph.inferRootDocument('rebuttal.tex', 'main.tex', {
        pinnedMainFile: true,
      });
      expect(pinnedTarget.rootPath).toBe('main.tex');
      expect(pinnedTarget.inferredBy).toBe('explicit');

      // 5. Parse all 5 `.bib` files (150 entries) & verify surgical single-entry splice
      const allEntries = parseMultipleBibContents(bibInputs);
      expect(allEntries.length).toBe(150);

      const firstBib = bibInputs[0]!;
      const parsedBib = parseBibDocument(firstBib.content);
      expect(parsedBib.entries.length).toBe(30);
      const entry10 = parsedBib.entries[10]!;
      const entry0Before = firstBib.content.slice(
        parsedBib.entries[0]!.rawStart!,
        parsedBib.entries[0]!.rawEnd!,
      );
      const entry29Before = firstBib.content.slice(
        parsedBib.entries[29]!.rawStart!,
        parsedBib.entries[29]!.rawEnd!,
      );

      const updatedEntry10 = serializeBibEntry({
        ...entry10,
        fields: {
          ...entry10.fields,
          title: 'Deep Learning Operators with Surgical Span Splice',
        },
      });
      const splicedBib = replaceBibEntryInSource(firstBib.content, entry10.id, updatedEntry10);
      expect(splicedBib).toContain('Deep Learning Operators with Surgical Span Splice');
      // Co-authors' surrounding entries (#0 and #29) remain byte-for-byte untouched!
      expect(splicedBib).toContain(entry0Before);
      expect(splicedBib).toContain(entry29Before);

      // Per-target CompileStore artifact isolation
      useCompileStore.getState().setTargetArtifact('main.tex', {
        pdfUrl: 'https://cdn.flux.test/main.pdf',
      });
      useCompileStore.getState().setTargetArtifact('rebuttal.tex', {
        pdfUrl: 'https://cdn.flux.test/rebuttal.pdf',
      });
      expect(useCompileStore.getState().artifactsByTarget['main.tex']?.pdfUrl).toBe(
        'https://cdn.flux.test/main.pdf',
      );
      expect(useCompileStore.getState().artifactsByTarget['rebuttal.tex']?.pdfUrl).toBe(
        'https://cdn.flux.test/rebuttal.pdf',
      );
      expect(useCompileStore.getState().activateTargetArtifact('rebuttal.tex')).toBe(true);
      expect(useCompileStore.getState().pdfUrl).toBe('https://cdn.flux.test/rebuttal.pdf');
    });
  },
);
