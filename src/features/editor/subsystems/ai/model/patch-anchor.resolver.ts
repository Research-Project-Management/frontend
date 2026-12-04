/**
 * patch-anchor.resolver.ts
 *
 * Pure text anchor matching, preamble-safe hunk adjustment, overlap filtering,
 * and bidirectional `PendingPatchStore` for AI-generated LaTeX patches.
 */

import type { EditorPatchItem } from '@/features/ai';
import {
  LineOffsetsIndex,
  resolveAnchorSlice,
} from '@/features/editor/domain/document/anchor-resolution';
import {
  computePreambleInsertion,
  isPreambleOnlySnippet,
} from '@/features/editor/domain/latex/latex-preamble-patch';
import type { DiffProposal } from '@/features/editor/domain/types/ports/editor-engine.port';
import {
  getWorkspaceEpoch,
  isWorkspaceEpochCurrent,
} from '@/features/editor/domain/workspace/workspace-epoch';
import type { WorkspaceEpoch } from '@/features/editor/domain/types/mvcc-brands';

export interface ResolvedAnchorRange {
  from: number;
  to: number;
  originalText: string;
  replacementText: string;
}

function normalizeEol(text: string): string {
  return text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
}

export function normalizePatchFileKey(raw?: string | null): string {
  if (!raw) return '';
  return raw.trim().replace(/\\/g, '/').replace(/^\/+/, '');
}

const DOC_CLASS_RE = /\\documentclass(?:\[[^\]]*\])?\{[^}]+\}/;
const PREAMBLE_PKG_LINE_RE =
  /^\s*\\(?:usepackage|RequirePackage|PassOptionsToPackage|usetikzlibrary)(?:\[[^\]]*\])?(?:\{[^}]*\})+\s*(?:%.*)?$/;

function findDocumentClassBounds(content: string): { start: number; afterLine: number } | null {
  const match = DOC_CLASS_RE.exec(content);
  if (!match) return null;
  const endOfMatch = match.index + match[0].length;
  const nextNewline = content.indexOf('\n', endOfMatch);
  return { start: match.index, afterLine: nextNewline === -1 ? content.length : nextNewline + 1 };
}

function formatLineInsertion(content: string, pos: number, lines: string[]): string {
  const needsLeadingNewline = pos > 0 && content[pos - 1] !== '\n';
  return `${needsLeadingNewline ? '\n' : ''}${lines.join('\n')}\n`;
}

interface PendingPatchRecord {
  fileId: string;
  filePath: string;
  proposal: DiffProposal | null;
  patches: EditorPatchItem[];
  autoApply: boolean;
  workspaceEpoch: WorkspaceEpoch;
}

/**
 * Bidirectional store indexing deferred AI diffs & patch queues by BOTH `fileId`
 * and normalized `filePath` so `consumePendingDiffForFile(fileId)` never misses
 * a patch originally deferred by path (or vice-versa).
 */
export class PendingPatchStore {
  private readonly records = new Set<PendingPatchRecord>();
  private readonly byFileId = new Map<string, PendingPatchRecord>();
  private readonly byFilePath = new Map<string, PendingPatchRecord>();

  private findRecord(fileId?: string | null, filePath?: string | null): PendingPatchRecord | null {
    const cleanId = (fileId || '').trim();
    const cleanPath = normalizePatchFileKey(filePath);
    if (cleanId) {
      const hit = this.byFileId.get(cleanId) ?? this.byFilePath.get(normalizePatchFileKey(cleanId));
      if (hit) return hit;
    }
    if (cleanPath) {
      return this.byFilePath.get(cleanPath) ?? this.byFileId.get(cleanPath) ?? null;
    }
    return null;
  }

  private ensureRecord(fileId?: string | null, filePath?: string | null): PendingPatchRecord | null {
    const cleanId = (fileId || '').trim();
    const cleanPath = normalizePatchFileKey(filePath);
    if (!cleanId && !cleanPath) return null;

    let rec = this.findRecord(cleanId, cleanPath);
    if (!rec) {
      rec = {
        fileId: cleanId,
        filePath: cleanPath,
        proposal: null,
        patches: [],
        autoApply: false,
        workspaceEpoch: getWorkspaceEpoch(),
      };
      this.records.add(rec);
    } else {
      rec.workspaceEpoch = getWorkspaceEpoch();
      if (cleanId && !rec.fileId) rec.fileId = cleanId;
      if (cleanPath && !rec.filePath) rec.filePath = cleanPath;
    }
    if (rec.fileId) this.byFileId.set(rec.fileId, rec);
    if (rec.filePath) this.byFilePath.set(rec.filePath, rec);
    return rec;
  }

  private deleteRecord(rec: PendingPatchRecord): void {
    this.records.delete(rec);
    if (rec.fileId && this.byFileId.get(rec.fileId) === rec) this.byFileId.delete(rec.fileId);
    if (rec.filePath && this.byFilePath.get(rec.filePath) === rec) this.byFilePath.delete(rec.filePath);
  }

  private pruneIfEmpty(rec: PendingPatchRecord): void {
    if (!rec.proposal && rec.patches.length === 0) this.deleteRecord(rec);
  }

  public setProposal(fileId: string, proposal: DiffProposal, filePath?: string): void {
    const rec = this.ensureRecord(fileId, filePath);
    if (rec) rec.proposal = proposal;
  }

  public setPatches(
    fileId: string,
    filePath: string,
    patches: readonly EditorPatchItem[],
    autoApply: boolean,
    append = false,
  ): void {
    const rec = this.ensureRecord(fileId, filePath);
    if (!rec) return;
    rec.proposal = null;
    rec.patches = append ? [...rec.patches, ...patches] : [...patches];
    rec.autoApply = autoApply;
    this.pruneIfEmpty(rec);
  }

  public getPatches(fileKey: string, filePath?: string): readonly EditorPatchItem[] {
    return this.findRecord(fileKey, filePath)?.patches ?? [];
  }

  public isAutoApply(fileKey: string, filePath?: string): boolean {
    return Boolean(this.findRecord(fileKey, filePath)?.autoApply);
  }

  public consumeProposal(fileId: string, filePath?: string): DiffProposal | null {
    const rec = this.findRecord(fileId, filePath);
    if (!rec?.proposal) return null;
    const proposal = rec.proposal;
    rec.proposal = null;
    this.pruneIfEmpty(rec);
    return proposal;
  }

  public shiftNextPatch(fileId: string, filePath?: string): EditorPatchItem | null {
    const rec = this.findRecord(fileId, filePath);
    if (!rec || rec.patches.length === 0) return null;
    const next = rec.patches.shift() ?? null;
    this.pruneIfEmpty(rec);
    return next;
  }

  public takeAllPatches(fileId?: string, filePath?: string): EditorPatchItem[] {
    const rec = this.findRecord(fileId, filePath);
    if (!rec || rec.patches.length === 0) return [];
    const items = [...rec.patches];
    rec.patches = [];
    rec.autoApply = false;
    this.pruneIfEmpty(rec);
    return items;
  }

  public listAutoApplyEntries(): Array<{ fileId: string; filePath: string; patches: readonly EditorPatchItem[] }> {
    const out: Array<{ fileId: string; filePath: string; patches: readonly EditorPatchItem[] }> = [];
    for (const rec of Array.from(this.records)) {
      if (!isWorkspaceEpochCurrent(rec.workspaceEpoch)) {
        this.deleteRecord(rec);
        continue;
      }
      if (rec.autoApply && rec.patches.length > 0) {
        out.push({ fileId: rec.fileId, filePath: rec.filePath, patches: rec.patches });
      }
    }
    return out;
  }

  public clear(fileId?: string, filePath?: string): void {
    const rec = this.findRecord(fileId, filePath);
    if (rec) this.deleteRecord(rec);
  }
}

export function partitionNonOverlappingPatches<T extends { resolved: ResolvedAnchorRange }>(
  candidates: readonly T[],
): { accepted: T[]; rejectedCount: number } {
  if (candidates.length <= 1) {
    return { accepted: [...candidates], rejectedCount: 0 };
  }
  // O(P log P) sweep-line: sort by start offset (tie-break by shorter span),
  // preserving original order for non-overlapping intervals via single pass.
  const sorted = [...candidates].sort(
    (a, b) => a.resolved.from - b.resolved.from || a.resolved.to - b.resolved.to,
  );
  const accepted: T[] = [];
  let rejectedCount = 0;
  let maxAcceptedTo = -Infinity;
  for (const item of sorted) {
    const { from, to } = item.resolved;
    if (from < maxAcceptedTo) {
      rejectedCount += 1;
    } else {
      accepted.push(item);
      if (to > maxAcceptedTo) maxAcceptedTo = to;
    }
  }
  return { accepted, rejectedCount };
}

export interface UnifiedDiffSnippet {
  searchText: string;
  replaceText: string;
}

export function parseUnifiedDiffSnippet(raw: string): UnifiedDiffSnippet | null {
  const normalized = normalizeEol(raw).trim();
  if (!normalized) return null;

  const searchLines: string[] = [];
  const replaceLines: string[] = [];
  let sawDiffMarker = false;

  for (const line of normalized.split('\n')) {
    if (line.startsWith('--- ') || line.startsWith('+++ ') || line.startsWith('@@ ')) continue;
    if (line.startsWith('- ') || line === '-') {
      sawDiffMarker = true;
      searchLines.push(line.slice(line.startsWith('- ') ? 2 : 1));
    } else if (line.startsWith('+ ') || line === '+') {
      sawDiffMarker = true;
      replaceLines.push(line.slice(line.startsWith('+ ') ? 2 : 1));
    } else if (sawDiffMarker && line.startsWith(' ')) {
      const ctx = line.slice(1);
      searchLines.push(ctx);
      replaceLines.push(ctx);
    } else {
      return null;
    }
  }

  return sawDiffMarker
    ? { searchText: searchLines.join('\n').trim(), replaceText: replaceLines.join('\n').trim() }
    : null;
}

export function resolveSafeCursorInsertion(
  content: string,
  cursorOffset: number,
  insertion: string,
): { from: number; to: number; replacementText: string } {
  const safePos = Math.max(0, Math.min(cursorOffset, content.length));
  const lineStart = content.lastIndexOf('\n', Math.max(0, safePos - 1)) + 1;
  const nextNewline = content.indexOf('\n', safePos);
  const lineEnd = nextNewline === -1 ? content.length : nextNewline;
  const currentLine = content.slice(lineStart, lineEnd);

  if (currentLine.trim().length === 0) {
    return { from: lineStart, to: lineEnd, replacementText: insertion };
  }
  const isMidLine = safePos > lineStart && safePos < lineEnd;
  if (insertion.includes('\n') || isMidLine) {
    return {
      from: lineEnd,
      to: lineEnd,
      replacementText: insertion.startsWith('\n') ? insertion : `\n${insertion}`,
    };
  }
  return { from: safePos, to: safePos, replacementText: insertion };
}

function buildAboveDocClassResult(
  content: string,
  chosen: { from: number; to: number },
  replacement: string,
  docClassBounds: { start: number; afterLine: number },
): ResolvedAnchorRange {
  const matchedSlice = content.slice(chosen.from, chosen.to);
  const afterDocClass = docClassBounds.afterLine;

  if (isPreambleOnlySnippet(replacement) && (chosen.from === chosen.to || DOC_CLASS_RE.test(matchedSlice))) {
    const addedLines = replacement.split('\n').filter((ln) => ln.trim().length > 0);
    return {
      from: afterDocClass,
      to: afterDocClass,
      originalText: '',
      replacementText: formatLineInsertion(content, afterDocClass, addedLines),
    };
  }

  if (matchedSlice.length > 0 && replacement.includes(matchedSlice)) {
    const idx = replacement.indexOf(matchedSlice);
    const delta = `${replacement.slice(0, idx)}\n${replacement.slice(idx + matchedSlice.length)}`.trim();
    if (delta && isPreambleOnlySnippet(delta)) {
      const addedLines = delta.split('\n').filter((ln) => ln.trim().length > 0);
      return {
        from: afterDocClass,
        to: afterDocClass,
        originalText: '',
        replacementText: formatLineInsertion(content, afterDocClass, addedLines),
      };
    }
  }

  if (
    chosen.to <= docClassBounds.start &&
    /\\(?:usepackage|RequirePackage)\b/.test(replacement) &&
    !DOC_CLASS_RE.test(replacement)
  ) {
    const pkgLines: string[] = [];
    const headerLines: string[] = [];
    for (const ln of replacement.split('\n')) {
      if (PREAMBLE_PKG_LINE_RE.test(ln)) pkgLines.push(ln.trim());
      else headerLines.push(ln);
    }
    if (pkgLines.length > 0) {
      const preservedThroughDocClass = content.slice(chosen.to, afterDocClass);
      return {
        from: chosen.from,
        to: afterDocClass,
        originalText: content.slice(chosen.from, afterDocClass),
        replacementText: `${headerLines.join('\n')}${preservedThroughDocClass}${formatLineInsertion(content, afterDocClass, pkgLines)}`,
      };
    }
  }

  return { from: chosen.from, to: chosen.to, originalText: matchedSlice, replacementText: replacement };
}

export function resolveAnchorInContent(
  content: string,
  patch: Pick<EditorPatchItem, 'kind' | 'searchText' | 'replaceText' | 'fromLine' | 'toLine'>,
  precomputedLineIndex?: LineOffsetsIndex,
): ResolvedAnchorRange | null {
  if (typeof content !== 'string') return null;
  const search = normalizeEol(patch.searchText || '');
  const replacement = normalizeEol(patch.replaceText || '');
  const docClassBounds = findDocumentClassBounds(content);

  if (search.length > 0) {
    const resolved = resolveAnchorSlice({
      doc: precomputedLineIndex ?? new LineOffsetsIndex(content),
      expectedOriginal: search,
      allowTrimmedLineFallback: true,
      searchScope: 'document',
      fromLine: patch.fromLine,
      toLine: patch.toLine,
      windowRadiusLines: 5,
    });
    if (resolved.status === 'resolved') {
      const chosen = { from: resolved.slice.from, to: resolved.slice.to };
      if (docClassBounds && chosen.from < docClassBounds.afterLine && !DOC_CLASS_RE.test(replacement)) {
        return buildAboveDocClassResult(content, chosen, replacement, docClassBounds);
      }
      return {
        from: chosen.from,
        to: chosen.to,
        originalText: resolved.slice.matchedText,
        replacementText: replacement,
      };
    }
  }

  if (patch.kind === 'insert_preamble') {
    const addedLines = replacement
      .split('\n')
      .filter((ln) => ln.trim() !== '\\begin{document}' && !DOC_CLASS_RE.test(ln) && ln.trim().length > 0);
    if (addedLines.length === 0) return null;

    const afterDocClass = docClassBounds?.afterLine ?? -1;
    const beginIdx = content.indexOf('\\begin{document}');
    let insertPos = -1;
    if (beginIdx !== -1) {
      const beginLineStart = content.lastIndexOf('\n', beginIdx) + 1;
      insertPos = afterDocClass !== -1 && beginLineStart < afterDocClass ? afterDocClass : beginLineStart;
    } else if (afterDocClass !== -1) {
      insertPos = afterDocClass;
    }
    if (insertPos !== -1) {
      return {
        from: insertPos,
        to: insertPos,
        originalText: '',
        replacementText: formatLineInsertion(content, insertPos, addedLines),
      };
    }
  }

  return null;
}

export type ReplacementProposalResolution =
  | { kind: 'proposal'; proposal: DiffProposal }
  | { kind: 'already_in_preamble' }
  | { kind: 'anchor_changed' }
  | { kind: 'empty' }
  | { kind: 'fallback'; cleanReplacement: string };

function makeProposalResult(
  makeId: () => string,
  from: number,
  to: number,
  originalText: string,
  replacementText: string,
  title: string,
): ReplacementProposalResolution {
  return {
    kind: 'proposal',
    proposal: { id: makeId(), from, to, originalText, replacementText, title, createdAt: Date.now() },
  };
}

export function buildReplacementDiffProposal(params: {
  content: string;
  replacement: string;
  makeId: () => string;
  options?: { line?: number; endLine?: number; title?: string };
  hasEngineProposalSupport: boolean;
  isTargetingActive: boolean;
  fileId: string;
  selectionOffsets?: { from: number; to: number } | null;
  selectedText?: string;
}): ReplacementProposalResolution {
  const {
    content,
    replacement,
    makeId,
    options,
    hasEngineProposalSupport,
    isTargetingActive,
    fileId,
    selectionOffsets,
    selectedText,
  } = params;

  const unifiedDiff = parseUnifiedDiffSnippet(replacement);
  let cleanReplacement = replacement;
  if (unifiedDiff) {
    if (unifiedDiff.searchText) {
      const anchored = resolveAnchorInContent(content, {
        kind: 'replace',
        searchText: unifiedDiff.searchText,
        replaceText: unifiedDiff.replaceText,
        fromLine: options?.line,
        toLine: options?.endLine,
      });
      if (anchored) {
        return makeProposalResult(
          makeId,
          anchored.from,
          anchored.to,
          anchored.originalText,
          anchored.replacementText,
          options?.title || 'Proposed Edit',
        );
      }
      if (!options?.line) return { kind: 'anchor_changed' };
    }
    cleanReplacement = unifiedDiff.replaceText;
    if (!cleanReplacement) return { kind: 'empty' };
  }

  if (isPreambleOnlySnippet(cleanReplacement)) {
    const preamblePatch = computePreambleInsertion(content, cleanReplacement);
    if (preamblePatch) {
      if (!preamblePatch.changed) return { kind: 'already_in_preamble' };
      const defaultTitle =
        preamblePatch.addedLines.length === 1
          ? `Add ${preamblePatch.addedLines[0]} to preamble`
          : `Add ${preamblePatch.addedLines.length} packages to preamble`;
      return makeProposalResult(
        makeId,
        preamblePatch.from,
        preamblePatch.to,
        preamblePatch.originalText,
        preamblePatch.insertText,
        options?.title || defaultTitle,
      );
    }
  }

  if (options?.line !== undefined && options.line > 0) {
    const lineIndex = new LineOffsetsIndex(content);
    const startLine = options.line;
    const endLine = options.endLine && options.endLine >= startLine ? options.endLine : startLine;
    if (startLine <= lineIndex.lines) {
      const from = lineIndex.line(startLine).from;
      const to = lineIndex.line(Math.min(endLine, lineIndex.lines)).to;
      return makeProposalResult(
        makeId,
        from,
        to,
        content.slice(from, to),
        cleanReplacement,
        options?.title || (startLine === endLine ? `Line ${startLine} Edit` : `Lines ${startLine}–${endLine} Edit`),
      );
    }
  }

  if (!hasEngineProposalSupport) {
    if (fileId && !isTargetingActive) {
      return makeProposalResult(makeId, content.length, content.length, '', cleanReplacement, options?.title || 'Proposed Edit');
    }
    return { kind: 'fallback', cleanReplacement };
  }

  if (selectionOffsets && selectionOffsets.to > selectionOffsets.from) {
    return makeProposalResult(
      makeId,
      selectionOffsets.from,
      selectionOffsets.to,
      selectedText ?? content.slice(selectionOffsets.from, selectionOffsets.to),
      cleanReplacement,
      options?.title || 'Replace Selection',
    );
  }

  if (selectionOffsets) {
    const safeInsert = resolveSafeCursorInsertion(content, selectionOffsets.from, cleanReplacement);
    return makeProposalResult(
      makeId,
      safeInsert.from,
      safeInsert.to,
      content.slice(safeInsert.from, safeInsert.to),
      safeInsert.replacementText,
      options?.title || 'Insert Snippet',
    );
  }

  return { kind: 'fallback', cleanReplacement };
}
