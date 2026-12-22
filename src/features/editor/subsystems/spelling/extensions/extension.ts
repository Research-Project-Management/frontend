/**
 * subsystems/spelling/extensions/extension.ts
 *
 * CodeMirror 6 live spell-check extension composition root.
 *
 * Complexity & GoF Architecture:
 * - Initial scan populates `SpellingCache`'s Word-Level Flyweight Verdict Cache (`validWords` +
 *   bounded LRU `misspelledMap`).
 * - Keystrokes remap existing decorations via `ChangeSet` in O(log D) and accumulate `[dirtyFrom, dirtyTo]`.
 * - Subsequent 500ms debounce ticks expand `[dirtyFrom, dirtyTo]` to enclosing paragraph /
 *   environment boundaries, extract words ONLY from `[windowFrom, windowTo]` (`O(|\Delta_{\text{para}}|)`),
 *   query the backend API ONLY for unknown word types (`O(U_{\text{unknown}})`), and splice `[windowFrom, windowTo]`.
 */

import type { Extension, Text } from '@codemirror/state';
import { type EditorView, ViewPlugin, type ViewUpdate } from '@codemirror/view';
import { toast } from 'sonner';
import { pagesService } from '@/features/editor/core/sdk';
import type { SpellingReport } from '@/features/editor/core/sdk';
import { resolveEditorScopeFromState } from '@/features/editor/core/coordinator/editor-scope';
import { usePageStore } from '@/features/editor/core/store/editor.store';
import {
  LATEX_MATH_ENVS,
  LATEX_VERBATIM_ENVS,
  scanLatexRegions,
  stripLineComment,
} from '@/features/editor/domain/latex/latex-scanner';
import { extractLatexWords, type ExtractedWord } from '../model/word-extractor';
import { SpellingCache, hashSpellingInput, spellingCache } from '../model/cache';
import {
  type SpellErrorRange,
  setErrorsEffect,
  spliceWindowErrorsEffect,
  unignoreWordEffect,
  clearErrorsEffect,
  spellingStateField,
  spellingTheme,
} from './decorations';
import { createSpellingContextMenu } from './context-menu';

const MAX_WORDS_PER_CHECK = 5000;
const PARA_EXPAND_MAX_LINES = 80;
const ENV_LOOKBACK_MAX_LINES = 200;
const ENV_TAG_RE = /\\(begin|end)\s*\{([^}]+)\}/g;
const BIB_OPEN_RE = /^\s*@[a-zA-Z]+\s*[{(]/;

export function normalizeSpellLanguage(language?: string | null): string {
  const trimmed = language?.trim();
  if (!trimmed) return 'en-US';
  return trimmed.replace(/_/g, '-');
}

export interface SpellingExtensionOptions {
  projectId?: string;
  language?: string;
  enabled?: boolean;
  cache?: SpellingCache;
  getProjectId?: () => string;
  checkWords?: (projectId: string, words: string[], language: string) => Promise<SpellingReport>;
  learnWord?: (projectId: string, word: string) => Promise<unknown>;
}

function defaultGetSpaceId(explicitSpaceId?: string): string {
  const pageState = usePageStore.getState();
  const scope = resolveEditorScopeFromState(pageState);
  const explicit = explicitSpaceId?.trim();

  // EditorPane keeps the root page id in `projectId` for collaboration even
  // in Personal Space. Spelling is space-scoped, so never send that page id
  // to the project-guarded endpoint when the active editor scope is personal.
  if (scope.spaceKind === 'personal' && explicit &&
      (pageState.rootPageId === explicit || pageState.activeDocId === explicit)) {
    return scope.spaceId;
  }
  if (explicit) return explicit;
  return scope.spaceId || (scope.rootPageId ? scope.routeSpaceParam : '');
}

/**
 * Expands `[dirtyFrom, dirtyTo]` to enclosing blank-line paragraph & environment boundaries
 * using B-tree `doc.iterLines` so window extraction never slices inside verbatim/math/BibTeX.
 */
function expandDirtyParagraphWindow(
  doc: Text,
  dirtyFrom: number,
  dirtyTo: number,
): { readonly windowFrom: number; readonly windowTo: number } {
  const docLen = doc.length;
  const safeFrom = Math.max(0, Math.min(dirtyFrom, docLen));
  const safeTo = Math.max(safeFrom, Math.min(dirtyTo, docLen));
  const hitStartLine = doc.lineAt(safeFrom).number;
  const hitEndLine = doc.lineAt(safeTo).number;

  // 1. Expand upward & downward to nearest blank lines within `PARA_EXPAND_MAX_LINES`
  const upMinLine = Math.max(1, hitStartLine - PARA_EXPAND_MAX_LINES);
  const upLines: string[] = [];
  const upIter = doc.iterLines(upMinLine, hitStartLine + 1);
  while (!upIter.next().done) upLines.push(upIter.value);
  let paraStartLine = hitStartLine;
  for (let i = upLines.length - 1; i >= 0; i--) {
    const lineNum = upMinLine + i;
    if (lineNum < hitStartLine && upLines[i].trim().length === 0) break;
    paraStartLine = lineNum;
  }

  const downMaxLine = Math.min(doc.lines, hitEndLine + PARA_EXPAND_MAX_LINES);
  const downIter = doc.iterLines(hitEndLine, downMaxLine + 1);
  let paraEndLine = hitEndLine;
  let curLine = hitEndLine;
  while (!downIter.next().done) {
    if (curLine > hitEndLine && downIter.value.trim().length === 0) break;
    paraEndLine = curLine;
    curLine++;
  }

  // 2. Snap `paraStartLine` backward if inside an open math/verbatim environment or `@entry{`
  if (paraStartLine > 1) {
    const lookbackStart = Math.max(1, paraStartLine - ENV_LOOKBACK_MAX_LINES);
    const lbIter = doc.iterLines(lookbackStart, paraStartLine);
    type OpenBlock =
      | { kind: 'none' }
      | { kind: 'bib'; startLine: number; depth: number }
      | { kind: 'bracketMath'; startLine: number }
      | { kind: 'env'; name: string; startLine: number };
    let block: OpenBlock = { kind: 'none' };
    let lNum = lookbackStart;

    while (!lbIter.next().done) {
      const raw = lbIter.value;
      const clean = raw.includes('%') ? stripLineComment(raw) : raw;
      if (block.kind === 'none' && BIB_OPEN_RE.test(clean)) {
        block = { kind: 'bib', startLine: lNum, depth: 0 };
      }
      if (block.kind === 'bib') {
        let nextDepth: number = block.depth;
        for (let k = 0; k < clean.length; k++) {
          const ch = clean[k];
          if (ch === '\\') { k++; continue; }
          if (ch === '{' || ch === '(') nextDepth++;
          else if (ch === '}' || ch === ')') nextDepth = Math.max(0, nextDepth - 1);
        }
        if (nextDepth === 0 && !BIB_OPEN_RE.test(clean)) {
          block = { kind: 'none' };
        } else {
          block = { kind: 'bib', startLine: block.startLine, depth: nextDepth };
        }
      }
      if (block.kind !== 'bib' && clean.includes('\\')) {
        if (block.kind === 'none' && clean.includes('\\[') && !clean.includes('\\]')) {
          block = { kind: 'bracketMath', startLine: lNum };
        } else if (block.kind === 'bracketMath' && clean.includes('\\]')) {
          block = { kind: 'none' };
        }
        ENV_TAG_RE.lastIndex = 0;
        let m: RegExpExecArray | null;
        while ((m = ENV_TAG_RE.exec(clean)) !== null) {
          const env = m[2].trim();
          if (!LATEX_VERBATIM_ENVS.has(env) && !LATEX_MATH_ENVS.has(env)) continue;
          if (m[1] === 'begin' && block.kind === 'none') {
            block = { kind: 'env', name: env, startLine: lNum };
          } else if (m[1] === 'end' && block.kind === 'env' && block.name === env) {
            block = { kind: 'none' };
          }
        }
      }
      lNum++;
    }
    if (block.kind !== 'none' && block.startLine < paraStartLine) {
      paraStartLine = block.startLine;
    }
  }

  const windowFrom = doc.line(paraStartLine).from;
  let windowTo = doc.line(paraEndLine).to;

  // 3. If the window ends inside an unclosed verbatim/math region, extend forward to its close
  const probeRegions = scanLatexRegions(doc.sliceString(windowFrom, windowTo));
  if (probeRegions.length > 0 && probeRegions[probeRegions.length - 1].unclosed && paraEndLine < doc.lines) {
    const extLine = Math.min(doc.lines, paraEndLine + ENV_LOOKBACK_MAX_LINES);
    windowTo = doc.line(extLine).to;
  }

  return { windowFrom, windowTo };
}

async function resolveWordErrorRangesWithFlyweight(params: {
  tokens: readonly ExtractedWord[];
  offset: number;
  docLength: number;
  targetProjectId: string;
  language: string;
  requestEpoch: number;
  cache: SpellingCache;
  checkWords: (projectId: string, words: string[], language: string) => Promise<SpellingReport>;
}): Promise<SpellErrorRange[] | null> {
  const { tokens, offset, docLength, targetProjectId, language, requestEpoch, cache, checkWords } = params;
  if (tokens.length === 0) return [];

  const suggestionsByWord = new Map<string, string[]>();
  const unknownSet = new Set<string>();

  for (const token of tokens) {
    if (suggestionsByWord.has(token.word) || unknownSet.has(token.word)) continue;
    const verdict = cache.lookupWordVerdict(targetProjectId, language, token.word);
    if (verdict.kind === 'misspelled') {
      suggestionsByWord.set(token.word, verdict.suggestions);
    } else if (verdict.kind === 'unknown' && unknownSet.size < MAX_WORDS_PER_CHECK) {
      unknownSet.add(token.word);
    }
  }

  if (unknownSet.size > 0) {
    const unknownWords = Array.from(unknownSet);
    const batchKey = hashSpellingInput(targetProjectId, language, unknownWords.join('\u0001'));
    const fetchedMap = await cache.checkUnknownBatchSingleflight(batchKey, async () => {
      const report = await checkWords(targetProjectId, unknownWords, language);
      if (!report || !Array.isArray(report.errors)) return null;
      return cache.recordWordVerdicts(
        targetProjectId,
        language,
        requestEpoch,
        unknownWords,
        report.errors,
      );
    });
    if (!fetchedMap) return null;
    for (const [w, sugs] of fetchedMap) {
      suggestionsByWord.set(w, sugs);
    }
  }

  if (suggestionsByWord.size === 0) return [];

  const ranges: SpellErrorRange[] = [];
  for (const token of tokens) {
    const suggestions = suggestionsByWord.get(token.word);
    if (suggestions === undefined) continue;
    const from = Math.max(0, Math.min(docLength, offset + token.from));
    const to = Math.max(from, Math.min(docLength, offset + token.to));
    if (from < to) {
      ranges.push({ from, to, word: token.word, suggestions });
    }
  }
  return ranges;
}

function createSpellingPlugin(config: {
  language: string;
  cache: SpellingCache;
  getProjectId: () => string;
  checkWords: (projectId: string, words: string[], language: string) => Promise<SpellingReport>;
}) {
  const { language, cache, getProjectId, checkWords } = config;

  return ViewPlugin.fromClass(
    class {
      private debounceTimer: ReturnType<typeof setTimeout> | null = null;
      private completedFullScanEpoch: number | null = null;
      private completedProjectId: string | null = null;
      private dirtyFrom: number | null = null;
      private dirtyTo: number | null = null;
      private isDestroyed = false;
      private readonly unsubscribeCache: () => void;

      constructor(readonly view: EditorView) {
        this.unsubscribeCache = cache.subscribe((removedWord?: string) => {
          if (this.isDestroyed) return;
          if (removedWord) {
            this.view.dispatch({ effects: unignoreWordEffect.of(removedWord) });
          }
          this.completedFullScanEpoch = null;
          this.dirtyFrom = null;
          this.dirtyTo = null;
          this.scheduleCheck(this.view, 50);
        });

        this.scheduleCheck(view, 600);
      }

      update(update: ViewUpdate) {
        if (!update.docChanged) return;
        if (this.dirtyFrom !== null && this.dirtyTo !== null) {
          this.dirtyFrom = update.changes.mapPos(this.dirtyFrom, -1);
          this.dirtyTo = update.changes.mapPos(this.dirtyTo, 1);
        }
        update.changes.iterChangedRanges((_fromA, _toA, fromB, toB) => {
          this.dirtyFrom = this.dirtyFrom === null ? fromB : Math.min(this.dirtyFrom, fromB);
          this.dirtyTo = this.dirtyTo === null ? toB : Math.max(this.dirtyTo, toB);
        });
        this.scheduleCheck(update.view, 500);
      }

      destroy() {
        this.isDestroyed = true;
        this.unsubscribeCache();
        if (this.debounceTimer) clearTimeout(this.debounceTimer);
      }

      private scheduleCheck(view: EditorView, delayMs: number) {
        if (this.debounceTimer) clearTimeout(this.debounceTimer);
        this.debounceTimer = setTimeout(() => {
          void this.runCheck(view);
        }, delayMs);
      }

      private async runCheck(view: EditorView) {
        if (this.isDestroyed) return;
        const docAtStart = view.state.doc;
        if (docAtStart.length === 0) {
          this.dirtyFrom = null;
          this.dirtyTo = null;
          view.dispatch({ effects: clearErrorsEffect.of() });
          return;
        }

        const targetProjectId = getProjectId();
        if (!targetProjectId) return;
        const requestEpoch = cache.getEpoch();

        const canRunIncremental =
          this.completedFullScanEpoch === requestEpoch &&
          this.completedProjectId === targetProjectId &&
          this.dirtyFrom !== null &&
          this.dirtyTo !== null;

        if (canRunIncremental) {
          const { windowFrom, windowTo } = expandDirtyParagraphWindow(
            docAtStart,
            this.dirtyFrom!,
            this.dirtyTo!,
          );
          if (windowTo - windowFrom < docAtStart.length * 0.65 || docAtStart.length <= 4_096) {
            const windowSlice = docAtStart.sliceString(windowFrom, windowTo);
            const windowTokens = extractLatexWords(windowSlice);
            let windowErrors: SpellErrorRange[] | null = null;
            try {
              windowErrors = await resolveWordErrorRangesWithFlyweight({
                tokens: windowTokens,
                offset: windowFrom,
                docLength: docAtStart.length,
                targetProjectId,
                language,
                requestEpoch,
                cache,
                checkWords,
              });
            } catch (_err) {
              return;
            }
            if (
              !windowErrors ||
              this.isDestroyed ||
              cache.getEpoch() !== requestEpoch ||
              view.state.doc !== docAtStart
            ) {
              return;
            }
            this.dirtyFrom = null;
            this.dirtyTo = null;
            view.dispatch({
              effects: spliceWindowErrorsEffect.of({
                windowFrom,
                windowTo,
                errors: windowErrors,
              }),
            });
            return;
          }
        }

        // Full-document scan (initial hydration or dictionary epoch reset)
        const fullText = docAtStart.toString();
        if (!fullText.trim()) {
          this.completedFullScanEpoch = requestEpoch;
          this.completedProjectId = targetProjectId;
          this.dirtyFrom = null;
          this.dirtyTo = null;
          view.dispatch({ effects: clearErrorsEffect.of() });
          return;
        }

        const cacheKey = hashSpellingInput(targetProjectId, language, fullText);
        const cachedRanges = cache.get(cacheKey);
        if (cachedRanges) {
          this.completedFullScanEpoch = requestEpoch;
          this.completedProjectId = targetProjectId;
          this.dirtyFrom = null;
          this.dirtyTo = null;
          view.dispatch({
            effects:
              cachedRanges.length > 0 ? setErrorsEffect.of(cachedRanges) : clearErrorsEffect.of(),
          });
          return;
        }

        let rawRanges: SpellErrorRange[] | null = null;
        try {
          rawRanges = await cache.getOrCompute(cacheKey, requestEpoch, () =>
            resolveWordErrorRangesWithFlyweight({
              tokens: extractLatexWords(fullText),
              offset: 0,
              docLength: fullText.length,
              targetProjectId,
              language,
              requestEpoch,
              cache,
              checkWords,
            }),
          );
        } catch (_err) {
          return;
        }

        if (
          !rawRanges ||
          this.isDestroyed ||
          cache.getEpoch() !== requestEpoch ||
          view.state.doc !== docAtStart
        ) {
          return;
        }

        this.completedFullScanEpoch = requestEpoch;
        this.completedProjectId = targetProjectId;
        this.dirtyFrom = null;
        this.dirtyTo = null;
        view.dispatch({
          effects: rawRanges.length > 0 ? setErrorsEffect.of(rawRanges) : clearErrorsEffect.of(),
        });
      }
    },
  );
}

export function createSpellingExtension(options: SpellingExtensionOptions = {}): Extension[] {
  if (options.enabled === false) return [];

  const language = normalizeSpellLanguage(options.language);
  const cache = options.cache ?? spellingCache;
  const getProjectId = options.getProjectId ?? (() => defaultGetSpaceId(options.projectId));
  const checkWords =
    options.checkWords ??
    ((projId, words, lang) =>
      pagesService.spelling.check(projId, {
        words,
        language: normalizeSpellLanguage(lang),
      }));
  const learnWord =
    options.learnWord ?? ((projId, word) => pagesService.spelling.learnWord(projId, word));

  const handleLearnWord = async (word: string) => {
    const activeProjectId = getProjectId();
    if (!activeProjectId) return;
    const dictLabel = activeProjectId === 'personal' ? 'personal dictionary' : 'project dictionary';
    try {
      await learnWord(activeProjectId, word);
      cache.invalidate(undefined, activeProjectId);
      toast.success(`Added "${word}" to ${dictLabel}`, { id: `spell-dict-${word}` });
    } catch (_err) {
      cache.invalidate(word, activeProjectId);
      toast.error(`Failed to save "${word}" to ${dictLabel}`, { id: `spell-dict-${word}` });
    }
  };

  return [
    spellingStateField,
    spellingTheme,
    createSpellingContextMenu(handleLearnWord, getProjectId),
    createSpellingPlugin({ language, cache, getProjectId, checkWords }),
  ];
}
