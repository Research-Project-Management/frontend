/**
 * diagnostics.coordinator.ts
 *
 * Interval-Indexed Diagnostics & Target-Scoped Compiler Errors Coordinator (Coordinators Layer).
 *
 * Capabilities:
 * - Groups and indexes compiler errors, TeX warnings, badboxes, and static linter findings by file.
 * - Scopes `ingestCompilerErrors` replacement per compilation target (`main.tex` vs `rebuttal.tex`)
 *   so compiling a standalone root clears stale diagnostics for that target's files without
 *   wiping unrelated standalone roots' diagnostics.
 * - Sorts diagnostics per file by line and column for O(log K) binary search queries.
 */

import { logger } from '@/shared/lib/logger';
import type { CompileError } from '@/features/editor/domain/types/compiler.types';
import { normalizeLatexPath } from '@/features/editor/domain/latex/dependency-graph';
import { normalizeVirtualPath } from '@/features/editor/domain/document/document-naming';
import { type WarningFilterOptions, filterDiagnostics } from '@/features/editor/domain/latex/warning-filter';
import { useSettingsStore, type DocumentSettingsState } from '@/features/editor/core/store/settings.store';
import { editorCommandBus } from '@/features/editor/core/bus/command-bus';
import {
  type IndexedDiagnosticItem, type FileDiagnosticsSummary, type DiagnosticsTelemetry,
  type DiagnosticsSnapshot, type DiagnosticsChangeSource, EMPTY_DIAGNOSTICS_SUMMARY,
  areSummariesEqual, areDiagnosticsEqual, buildIndexedCompilerErrorItem,
  shiftDiagnosticItemsList, remapDiagnosticItemsWithChangeSet, type ChangeSetLike,
  type TextDocLike, mergeCompilerAndLinterItems, binarySearchDiagnosticsAtLine,
  binarySearchDiagnosticsInRange, summarizeDiagnosticItems,
} from './diagnostics-query-index';

export {
  EMPTY_DIAGNOSTICS_SUMMARY, type IndexedDiagnosticItem, type FileDiagnosticsSummary,
  type DiagnosticsTelemetry, type DiagnosticsSnapshot, type DiagnosticsChangeSource,
};

export class DiagnosticsCoordinator {
  private static readonly MAX_ALIAS_MAP_SIZE = 500;
  private fileIndex = new Map<string, IndexedDiagnosticItem[]>();
  private compilerOwnerByFile = new Map<string, string>();
  private linterIndex = new Map<string, IndexedDiagnosticItem[]>();
  private aliasMap = new Map<string, string>();
  private filterOptions: WarningFilterOptions = {};
  private listeners = new Set<(fileKey?: string, source?: DiagnosticsChangeSource) => void>();
  private combinedFileIndexCache = new Map<string, IndexedDiagnosticItem[]>();
  private fileSummaryCache = new Map<string, FileDiagnosticsSummary>();
  private prevFileSummaryCache = new Map<string, FileDiagnosticsSummary>();
  private folderSummaryCache = new Map<string, FileDiagnosticsSummary>();
  private prevFolderSummaryCache = new Map<string, FileDiagnosticsSummary>();
  private projectSummaryCache = new Map<boolean, FileDiagnosticsSummary>();
  private prevProjectSummaryCache = new Map<boolean, FileDiagnosticsSummary>();
  private canonicalKeyCache = new Map<string, string>();
  private telemetry: DiagnosticsTelemetry = {
    totalIngested: 0,
    linterIngested: 0,
    binarySearchQueries: 0,
    queryHits: 0,
    cacheHits: 0,
  };

  public clear(): void {
    const wasEmpty = this.fileIndex.size === 0 && this.linterIndex.size === 0;
    this.fileIndex.clear();
    this.compilerOwnerByFile.clear();
    this.linterIndex.clear();
    this.aliasMap.clear();
    this.canonicalKeyCache.clear();
    if (!wasEmpty) this.notify(undefined, 'clear');
  }

  public setFilterOptions(options: WarningFilterOptions): void {
    const prev = this.filterOptions;
    const prevPatterns = prev.customPatterns ?? [];
    const nextPatterns = options.customPatterns ?? [];
    const samePatterns =
      prevPatterns.length === nextPatterns.length &&
      prevPatterns.every((p, idx) => p === nextPatterns[idx]);
    if (
      prev.suppressBadBoxes === options.suppressBadBoxes &&
      prev.suppressFontWarnings === options.suppressFontWarnings &&
      prev.suppressPackageWarnings === options.suppressPackageWarnings &&
      samePatterns
    ) {
      return;
    }
    this.filterOptions = { ...this.filterOptions, ...options };
    this.notify(undefined, 'filter');
  }

  public ingestLinterDiagnostics(
    fileIdOrPath: string,
    diagnostics: Array<Omit<IndexedDiagnosticItem, 'normalizedPath'> & { normalizedPath?: string }>,
  ): void {
    if (!fileIdOrPath) return;
    this.telemetry.linterIngested += diagnostics.length;
    const canonicalKey = this.resolveCanonicalKey(fileIdOrPath);
    const normalized: IndexedDiagnosticItem[] = diagnostics.map((d) => ({
      ...d,
      normalizedPath: d.normalizedPath ?? this.resolveCanonicalKey(d.file || fileIdOrPath),
    }));
    if (areDiagnosticsEqual(this.linterIndex.get(canonicalKey), normalized)) return;
    this.linterIndex.set(canonicalKey, normalized);
    this.notify(canonicalKey, 'linter');
  }

  public clearLinterDiagnostics(fileIdOrPath?: string): void {
    if (fileIdOrPath) {
      const canonicalKey = this.resolveCanonicalKey(fileIdOrPath);
      this.linterIndex.delete(canonicalKey);
      this.notify(canonicalKey, 'linter');
    } else {
      this.linterIndex.clear();
      this.notify(undefined, 'linter');
    }
  }

  public shiftDiagnostics(fileIdOrPath: string, fromLine: number, deltaLines: number): void {
    if (!fileIdOrPath || deltaLines === 0) return;
    const canonicalKey = this.resolveCanonicalKey(fileIdOrPath);
    let changed = false;

    const compShift = shiftDiagnosticItemsList(this.fileIndex.get(canonicalKey), fromLine, deltaLines);
    if (compShift.changed && compShift.shifted) {
      this.fileIndex.set(canonicalKey, compShift.shifted);
      changed = true;
    }
    const linterShift = shiftDiagnosticItemsList(this.linterIndex.get(canonicalKey), fromLine, deltaLines);
    if (linterShift.changed && linterShift.shifted) {
      this.linterIndex.set(canonicalKey, linterShift.shifted);
      changed = true;
    }
    if (changed) this.notify(canonicalKey, 'shift');
  }

  public remapDiagnosticsWithChangeSet(
    fileIdOrPath: string,
    oldDoc: TextDocLike,
    changes: ChangeSetLike,
    newDoc: { lines: number; lineAt(pos: number): { number: number } },
  ): void {
    if (!fileIdOrPath) return;
    const canonicalKey = this.resolveCanonicalKey(fileIdOrPath);
    let changed = false;

    const compRemap = remapDiagnosticItemsWithChangeSet(
      this.fileIndex.get(canonicalKey),
      oldDoc,
      changes,
      newDoc,
      true,
    );
    if (compRemap.changed && compRemap.remapped) {
      this.fileIndex.set(canonicalKey, compRemap.remapped);
      changed = true;
    }
    const linterRemap = remapDiagnosticItemsWithChangeSet(
      this.linterIndex.get(canonicalKey),
      oldDoc,
      changes,
      newDoc,
      false,
    );
    if (linterRemap.changed && linterRemap.remapped) {
      this.linterIndex.set(canonicalKey, linterRemap.remapped);
      changed = true;
    }
    if (changed) this.notify(canonicalKey, 'shift');
  }

  private setBoundedAlias(key: string, canonical: string): void {
    if (this.aliasMap.has(key)) {
      this.aliasMap.delete(key);
    } else if (this.aliasMap.size >= DiagnosticsCoordinator.MAX_ALIAS_MAP_SIZE) {
      const oldest = this.aliasMap.keys().next().value;
      if (oldest !== undefined) this.aliasMap.delete(oldest);
    }
    this.aliasMap.set(key, canonical);
  }

  public registerAlias(canonicalPath: string, alias: string): void {
    if (!canonicalPath || !alias) return;
    const normCanonical = normalizeLatexPath(canonicalPath);
    const normAlias = normalizeLatexPath(alias);
    this.setBoundedAlias(alias, normCanonical);
    this.setBoundedAlias(normAlias, normCanonical);
    this.canonicalKeyCache.clear();
  }

  private hasIndexedPrefix(prefix: string): boolean {
    for (const key of this.fileIndex.keys()) if (key.startsWith(prefix)) return true;
    for (const key of this.linterIndex.keys()) if (key.startsWith(prefix)) return true;
    return false;
  }

  public renamePath(oldPath: string, newPath: string): void {
    if (!oldPath || !newPath) return;
    const cleanOld = normalizeVirtualPath(oldPath);
    const cleanNew = normalizeVirtualPath(newPath);
    if (!cleanOld || !cleanNew || cleanOld === cleanNew) return;

    const normOldFile = normalizeLatexPath(oldPath);
    const normNewFile = normalizeLatexPath(newPath);
    const oldPrefix = `${cleanOld}/`;
    const isFolderPrefix = this.hasIndexedPrefix(oldPrefix);

    let migrated = false;
    for (const indexMap of [this.fileIndex, this.linterIndex]) {
      for (const [key, items] of Array.from(indexMap.entries())) {
        let nextKey: string | null = null;
        if (key === cleanOld || (!isFolderPrefix && key === normOldFile)) {
          nextKey =
            key === cleanOld && !cleanOld.includes('.') && !indexMap.has(normOldFile)
              ? cleanNew
              : normNewFile;
        } else if (key.startsWith(oldPrefix)) {
          nextKey = `${cleanNew}/${key.slice(oldPrefix.length)}`;
        }
        if (nextKey && nextKey !== key) {
          indexMap.delete(key);
          if (indexMap === this.fileIndex) {
            const owner = this.compilerOwnerByFile.get(key);
            this.compilerOwnerByFile.delete(key);
            if (owner) {
              this.compilerOwnerByFile.set(
                nextKey,
                owner === normOldFile ? normNewFile : owner,
              );
            }
          }
          const updatedItems = items.map((item) => ({
            ...item,
            file: nextKey,
            normalizedPath: nextKey,
          }));
          const existing = indexMap.get(nextKey);
          indexMap.set(
            nextKey,
            existing
              ? [...existing, ...updatedItems].sort(
                  (a, b) => a.line - b.line || (a.column ?? 0) - (b.column ?? 0),
                )
              : updatedItems,
          );
          this.registerAlias(nextKey, key);
          migrated = true;
        }
      }
    }

    for (const [aliasKey, target] of Array.from(this.aliasMap.entries())) {
      if (target === cleanOld || (!isFolderPrefix && target === normOldFile)) {
        this.aliasMap.set(aliasKey, normNewFile);
      } else if (target.startsWith(oldPrefix)) {
        this.aliasMap.set(aliasKey, `${cleanNew}/${target.slice(oldPrefix.length)}`);
      }
    }

    if (!isFolderPrefix || !migrated) this.registerAlias(newPath, oldPath);

    this.prevFileSummaryCache.clear();
    this.prevFolderSummaryCache.clear();
    this.prevProjectSummaryCache.clear();
    this.notify(normNewFile, 'clear');
  }

  public removePath(targetPath: string): void {
    if (!targetPath) return;
    const cleanTarget = normalizeVirtualPath(targetPath);
    if (!cleanTarget) return;

    const normTargetFile = normalizeLatexPath(targetPath);
    const targetPrefix = `${cleanTarget}/`;
    const isFolderPrefix = this.hasIndexedPrefix(targetPrefix);

    let removed = false;
    for (const indexMap of [this.fileIndex, this.linterIndex]) {
      for (const key of Array.from(indexMap.keys())) {
        const exactMatch = key === cleanTarget || (!isFolderPrefix && key === normTargetFile);
        if (exactMatch || key.startsWith(targetPrefix)) {
          indexMap.delete(key);
          if (indexMap === this.fileIndex) this.compilerOwnerByFile.delete(key);
          removed = true;
        }
      }
    }

    let aliasRemoved = false;
    for (const [aliasKey, target] of Array.from(this.aliasMap.entries())) {
      const aliasMatches =
        aliasKey === targetPath ||
        aliasKey === cleanTarget ||
        (!isFolderPrefix && aliasKey === normTargetFile) ||
        aliasKey.startsWith(targetPrefix);
      const targetMatches =
        target === cleanTarget ||
        (!isFolderPrefix && target === normTargetFile) ||
        target.startsWith(targetPrefix);
      if (aliasMatches || targetMatches) {
        this.aliasMap.delete(aliasKey);
        aliasRemoved = true;
      }
    }

    if (removed || aliasRemoved) {
      this.prevFileSummaryCache.clear();
      this.prevFolderSummaryCache.clear();
      this.prevProjectSummaryCache.clear();
      this.notify(undefined, 'clear');
    }
  }

  private resolveCanonicalKey(fileIdOrPath: string): string {
    const cached = this.canonicalKeyCache.get(fileIdOrPath);
    if (cached !== undefined) return cached;

    if (this.aliasMap.has(fileIdOrPath)) {
      const resolved = this.aliasMap.get(fileIdOrPath)!;
      this.canonicalKeyCache.set(fileIdOrPath, resolved);
      return resolved;
    }
    const norm = normalizeLatexPath(fileIdOrPath);
    if (this.aliasMap.has(norm)) {
      const resolved = this.aliasMap.get(norm)!;
      this.canonicalKeyCache.set(fileIdOrPath, resolved);
      return resolved;
    }
    if (this.fileIndex.has(norm) || this.linterIndex.has(norm)) {
      this.canonicalKeyCache.set(fileIdOrPath, norm);
      return norm;
    }
    for (const key of this.fileIndex.keys()) {
      if (key.endsWith(`/${norm}`) || norm.endsWith(`/${key}`)) {
        this.canonicalKeyCache.set(fileIdOrPath, key);
        return key;
      }
    }
    for (const key of this.linterIndex.keys()) {
      if (key.endsWith(`/${norm}`) || norm.endsWith(`/${key}`)) {
        this.canonicalKeyCache.set(fileIdOrPath, key);
        return key;
      }
    }
    return norm;
  }

  /**
   * Ingests compiler diagnostics scoped to `defaultFile` (and optional `scopedFiles` reachable
   * from that root) so compiling `rebuttal.tex` clears stale errors for `rebuttal.tex` without
   * wiping unrelated standalone roots' diagnostics.
   */
  public ingestCompilerErrors(
    errors: CompileError[],
    defaultFile = 'main.tex',
    scopedFiles?: Iterable<string>,
  ): void {
    const normDefault = normalizeLatexPath(defaultFile);
    const scopedKeys = new Set<string>([normDefault]);
    if (scopedFiles) {
      for (const f of scopedFiles) {
        if (f) scopedKeys.add(this.resolveCanonicalKey(f));
      }
    }

    for (const [existingKey, owner] of Array.from(this.compilerOwnerByFile.entries())) {
      if (owner === normDefault || scopedKeys.has(existingKey)) {
        this.fileIndex.delete(existingKey);
        this.compilerOwnerByFile.delete(existingKey);
      }
    }
    for (const sk of scopedKeys) {
      this.fileIndex.delete(sk);
    }

    this.telemetry.totalIngested += errors.length;
    const touchedKeys = new Set<string>();

    for (let i = 0; i < errors.length; i++) {
      const err = errors[i];
      if (err.severity === 'info' || !err.line || err.line < 1) continue;

      const rawFile = err.file ? err.file.trim() : '';
      const canonicalKey = rawFile ? this.resolveCanonicalKey(rawFile) : normDefault;
      if (!touchedKeys.has(canonicalKey)) {
        this.fileIndex.set(canonicalKey, []);
        touchedKeys.add(canonicalKey);
      }
      this.compilerOwnerByFile.set(canonicalKey, normDefault);
      this.fileIndex.get(canonicalKey)!.push(
        buildIndexedCompilerErrorItem(err, i, canonicalKey, defaultFile),
      );
    }

    for (const key of touchedKeys) {
      this.fileIndex
        .get(key)
        ?.sort((a, b) => a.line - b.line || (a.column ?? 0) - (b.column ?? 0));
    }

    this.notify(undefined, 'compiler');
  }

  public getDiagnosticsForFile(fileIdOrPath: string, applyFilter = true): IndexedDiagnosticItem[] {
    const key = this.resolveCanonicalKey(fileIdOrPath);
    let combined = this.combinedFileIndexCache.get(key);
    if (!combined) {
      combined = mergeCompilerAndLinterItems(
        fileIdOrPath,
        key,
        this.fileIndex.get(key) || [],
        this.linterIndex.get(key) || [],
      );
      this.combinedFileIndexCache.set(key, combined);
    }
    return applyFilter ? filterDiagnostics(combined, this.filterOptions) : combined;
  }

  public findDiagnosticsAtLine(fileIdOrPath: string, targetLine: number): IndexedDiagnosticItem[] {
    this.telemetry.binarySearchQueries++;
    const result = binarySearchDiagnosticsAtLine(this.getDiagnosticsForFile(fileIdOrPath), targetLine);
    if (result.length > 0) this.telemetry.queryHits++;
    return result;
  }

  public findDiagnosticsInRange(
    fileIdOrPath: string,
    fromLine: number,
    toLine: number,
  ): IndexedDiagnosticItem[] {
    this.telemetry.binarySearchQueries++;
    const result = binarySearchDiagnosticsInRange(
      this.getDiagnosticsForFile(fileIdOrPath),
      fromLine,
      toLine,
    );
    if (result.length > 0) this.telemetry.queryHits++;
    return result;
  }

  public getFileSummary(fileIdOrPath: string, applyFilter = true): FileDiagnosticsSummary {
    const canonicalKey = this.resolveCanonicalKey(fileIdOrPath);
    const cacheKey = `${canonicalKey}:${applyFilter}`;
    const cached = this.fileSummaryCache.get(cacheKey);
    if (cached) {
      this.telemetry.cacheHits++;
      return cached;
    }

    const nextSummary = summarizeDiagnosticItems(this.getDiagnosticsForFile(canonicalKey, applyFilter));
    if (nextSummary.total === 0) {
      this.fileSummaryCache.set(cacheKey, EMPTY_DIAGNOSTICS_SUMMARY);
      return EMPTY_DIAGNOSTICS_SUMMARY;
    }
    const prevSummary = this.prevFileSummaryCache.get(cacheKey);
    const summary = areSummariesEqual(prevSummary, nextSummary) ? prevSummary! : nextSummary;
    this.fileSummaryCache.set(cacheKey, summary);
    this.prevFileSummaryCache.set(cacheKey, summary);
    return summary;
  }

  private aggregateKeysSummary(
    keys: Iterable<string>,
    applyFilter: boolean,
  ): FileDiagnosticsSummary {
    let errorCount = 0;
    let warningCount = 0;
    let infoCount = 0;
    let total = 0;
    for (const key of keys) {
      const s = this.getFileSummary(key, applyFilter);
      errorCount += s.errorCount;
      warningCount += s.warningCount;
      infoCount += s.infoCount;
      total += s.total;
    }
    return total === 0
      ? EMPTY_DIAGNOSTICS_SUMMARY
      : { errorCount, warningCount, infoCount, total, totalCount: total };
  }

  public getFolderSummary(folderNameOrPath: string, applyFilter = true): FileDiagnosticsSummary {
    const rawFolder = normalizeVirtualPath(folderNameOrPath.trim().replace(/^["']|["']$/g, ''));
    if (!rawFolder) return this.getProjectSummary(applyFilter);

    const cacheKey = `${rawFolder}:${applyFilter}`;
    const cached = this.folderSummaryCache.get(cacheKey);
    if (cached) return cached;

    const prefix = `${rawFolder}/`;
    const matchingKeys = new Set<string>();
    for (const key of this.fileIndex.keys()) {
      if (key === rawFolder || key.startsWith(prefix)) matchingKeys.add(key);
    }
    for (const key of this.linterIndex.keys()) {
      if (key === rawFolder || key.startsWith(prefix)) matchingKeys.add(key);
    }

    const nextSummary = this.aggregateKeysSummary(matchingKeys, applyFilter);
    if (nextSummary.total === 0) {
      this.folderSummaryCache.set(cacheKey, EMPTY_DIAGNOSTICS_SUMMARY);
      return EMPTY_DIAGNOSTICS_SUMMARY;
    }
    const prevSummary = this.prevFolderSummaryCache.get(cacheKey);
    const summary = areSummariesEqual(prevSummary, nextSummary) ? prevSummary! : nextSummary;
    this.folderSummaryCache.set(cacheKey, summary);
    this.prevFolderSummaryCache.set(cacheKey, summary);
    return summary;
  }

  public getProjectSummary(applyFilter = true): FileDiagnosticsSummary {
    const cached = this.projectSummaryCache.get(applyFilter);
    if (cached) {
      this.telemetry.cacheHits++;
      return cached;
    }

    const allKeys = new Set([...this.fileIndex.keys(), ...this.linterIndex.keys()]);
    const nextSummary = this.aggregateKeysSummary(allKeys, applyFilter);
    if (nextSummary.total === 0) {
      this.projectSummaryCache.set(applyFilter, EMPTY_DIAGNOSTICS_SUMMARY);
      return EMPTY_DIAGNOSTICS_SUMMARY;
    }
    const prevSummary = this.prevProjectSummaryCache.get(applyFilter);
    const summary = areSummariesEqual(prevSummary, nextSummary) ? prevSummary! : nextSummary;
    this.projectSummaryCache.set(applyFilter, summary);
    this.prevProjectSummaryCache.set(applyFilter, summary);
    return summary;
  }

  public getAllDiagnostics(applyFilter = true): IndexedDiagnosticItem[] {
    const allKeys = new Set([...this.fileIndex.keys(), ...this.linterIndex.keys()]);
    const all: IndexedDiagnosticItem[] = [];
    for (const key of allKeys) all.push(...this.getDiagnosticsForFile(key, applyFilter));
    return all.sort((a, b) => {
      const fileCompare = (a.file || a.normalizedPath || '').localeCompare(
        b.file || b.normalizedPath || '',
      );
      if (fileCompare !== 0) return fileCompare;
      return a.line - b.line || (a.column ?? 0) - (b.column ?? 0);
    });
  }

  public getDiagnosticsCount(severity?: 'error' | 'warning' | 'info', applyFilter = true): number {
    const summary = this.getProjectSummary(applyFilter);
    if (!severity) return summary.total;
    switch (severity) {
      case 'error':
        return summary.errorCount;
      case 'warning':
        return summary.warningCount;
      case 'info':
      default:
        return summary.infoCount;
    }
  }

  public subscribe(callback: (fileKey?: string, source?: DiagnosticsChangeSource) => void): () => void {
    this.listeners.add(callback);
    return () => { this.listeners.delete(callback); };
  }

  public getTelemetry(): DiagnosticsTelemetry { return { ...this.telemetry }; }

  public resetTelemetry(): void {
    this.telemetry = { totalIngested: 0, linterIngested: 0, binarySearchQueries: 0, queryHits: 0, cacheHits: 0 };
  }

  public getSnapshot(): DiagnosticsSnapshot {
    const allKeys = new Set([...this.fileIndex.keys(), ...this.linterIndex.keys()]);
    let total = 0;
    for (const key of allKeys) total += (this.fileIndex.get(key)?.length || 0) + (this.linterIndex.get(key)?.length || 0);
    return { fileCount: allKeys.size, totalDiagnostics: total, summary: this.getProjectSummary(false) };
  }

  private notify(fileKey?: string, source?: DiagnosticsChangeSource): void {
    this.canonicalKeyCache.clear();
    this.combinedFileIndexCache.clear();
    this.fileSummaryCache.clear();
    this.folderSummaryCache.clear();
    this.projectSummaryCache.clear();
    for (const listener of this.listeners) {
      try { listener(fileKey, source); } catch (err) { logger.error('[DiagnosticsCoordinator] Listener error', err); }
    }
  }
}

export const diagnosticsCoordinator = new DiagnosticsCoordinator();

const syncFilterOptions = (s: DocumentSettingsState) =>
  diagnosticsCoordinator.setFilterOptions({
    suppressBadBoxes: s.suppressBadBoxes,
    suppressFontWarnings: s.suppressFontWarnings,
    suppressPackageWarnings: s.suppressPackageWarnings,
    customPatterns: s.customSuppressedWarnings,
  });

syncFilterOptions(useSettingsStore.getState());
useSettingsStore.subscribe(syncFilterOptions);

editorCommandBus.subscribe('diagnostics:clear', () => diagnosticsCoordinator.clear());
editorCommandBus.subscribe('diagnostics:rename-path', (cmd) => diagnosticsCoordinator.renamePath(cmd.oldPath, cmd.newPath));
editorCommandBus.subscribe('diagnostics:remove-path', (cmd) => diagnosticsCoordinator.removePath(cmd.filePath));
