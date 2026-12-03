/**
 * latex-symbols-index.ts — Project Symbols & Partitioned Flyweight Client (Domain Layer).
 */

import { logger } from '@/shared/lib/logger';
import {
  LatexSymbolsIndexCore,
  type BibEntry, type LabelEntry, type CommandEntry, type EnvironmentEntry,
  type OutlineItem, type OutlineNode, type SectionLevel, type SymbolSnapshot,
} from './latex-symbols-core';
import { LatexSymbolCatalog } from './prefix-trie';
import type { ProjectSymbolsResponseDto } from '@/features/editor/domain/types/symbols.types';
import { latexDependencyGraph } from './dependency-graph';
import { isItemRetracted, getRetractionInfo } from '@/features/library/domain/system-views.policy';

export type {
  BibEntry, LabelEntry, CommandEntry, EnvironmentEntry,
  OutlineItem, OutlineNode, SectionLevel, SymbolSnapshot,
};

export interface SymbolRetractionInfo {
  readonly title?: string;
  readonly reason?: string;
  readonly nature?: string;
  readonly noticeUrl?: string;
}

export interface SymbolLintLookup {
  readonly version: number;
  readonly knownBibKeysLower: ReadonlySet<string>;
  readonly knownLabels: ReadonlySet<string>;
  readonly retractedByLowerKey: ReadonlyMap<string, SymbolRetractionInfo>;
}

interface LibraryCitationInput extends Record<string, unknown> {
  id?: string; citationKey?: string; title?: string;
  year?: string | number; publicationYear?: string | number;
  journal?: string; venue?: string; publicationTitle?: string;
  doi?: string; itemType?: string; type?: string;
  isRetracted?: boolean; retractionStatus?: string; is_retracted?: boolean;
  retractionReason?: string; retractionNature?: string; retractionNoticeUrl?: string;
  authors?: Array<string | { fullName?: string; lastName?: string; firstName?: string }>;
  creators?: Array<{ name?: string; lastName?: string; firstName?: string }>;
}

function isBibAffectingPathOrContent(filePath: string, content?: string): boolean {
  const lower = filePath.toLowerCase();
  return lower.endsWith('.bib') || lower.endsWith('.bbl') || Boolean(content?.includes('\\bibitem'));
}

export class LatexSymbolsIndex {
  private fallbackCore = new LatexSymbolsIndexCore();
  private debounceTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private serverRefreshTimer: ReturnType<typeof setTimeout> | null = null;
  private inFlightServerFetches = new Map<string, Promise<SymbolSnapshot | null>>();
  private hydratedProjectIds = new Set<string>();
  private symbolsFetcher: ((id: string) => Promise<ProjectSymbolsResponseDto | null>) | null = null;
  private changeListeners = new Set<(snapshot: SymbolSnapshot) => void>();
  private libraryCitations: BibEntry[] = [];
  private retractedByDoi = new Map<string, SymbolRetractionInfo>();
  private retractedByKey = new Map<string, SymbolRetractionInfo>();
  private catalog = new LatexSymbolCatalog<BibEntry, LabelEntry, CommandEntry, EnvironmentEntry>();

  private batchDepth = 0;
  private pendingCoreExport = false;
  private pendingBibRebuild = false;
  private pendingTexRebuild = false;
  private pendingNotify = false;
  private extraVersionOffset = 0;
  private cachedRetractedByLowerKey: ReadonlyMap<string, SymbolRetractionInfo> = new Map();
  private cachedLintLookup: SymbolLintLookup | null = null;
  private bibFileIds = new Set<string>();

  private snapshot: SymbolSnapshot = {
    citations: [], labels: [], commands: [], environments: [],
    includeFiles: [], outlineByFile: {}, flatOutlineByFile: {}, version: 0,
  };

  /** GoF Unit-of-Work / Coalesced Observer: coalesces N mutations into <=1 dirty-partition rebuild + <=1 notify. */
  public withBatchMutation<T>(fn: () => T): T {
    this.batchDepth++;
    try {
      return fn();
    } finally {
      if (--this.batchDepth === 0) this.flushPendingMutations(true);
    }
  }

  private markMutated(opts: { exportCore?: boolean; bibDirty?: boolean; texDirty?: boolean; bumpExtraVersion?: boolean }): void {
    if (opts.exportCore) this.pendingCoreExport = true;
    if (opts.bibDirty) this.pendingBibRebuild = true;
    if (opts.texDirty) this.pendingTexRebuild = true;
    if (opts.bumpExtraVersion) this.extraVersionOffset++;
    this.pendingNotify = true;
    if (this.batchDepth === 0) this.flushPendingMutations(true);
  }

  private ensureMaterialized(): void {
    if (this.pendingCoreExport || this.pendingBibRebuild || this.pendingTexRebuild) {
      this.flushPendingMutations(false);
    }
  }

  private applyMaterializedSnapshot(baseSnap: SymbolSnapshot, needBib: boolean, needTex: boolean): void {
    let mergedCitations = needBib ? baseSnap.citations : this.snapshot.citations;
    if (needBib && this.libraryCitations.length > 0) {
      const existingKeys = new Set(baseSnap.citations.map((c) => c.key.toLowerCase()));
      const additions = this.libraryCitations.filter((b) => !existingKeys.has(b.key.toLowerCase()));
      if (additions.length > 0) mergedCitations = [...baseSnap.citations, ...additions];
    }

    this.snapshot = {
      ...baseSnap,
      citations: mergedCitations,
      version: baseSnap.version + this.extraVersionOffset,
    };

    if (needBib) {
      this.catalog.bibPartition.rebuild(this.snapshot.citations);
      this.rebuildRetractedLookupMap();
    }
    if (needTex) {
      this.catalog.texPartition.rebuild(
        this.snapshot.labels || [],
        this.snapshot.commands || [],
        this.snapshot.environments || [],
      );
    }
    this.cachedLintLookup = null;
  }

  private flushPendingMutations(notifyNow: boolean): void {
    const needCore = this.pendingCoreExport;
    const needBib = this.pendingBibRebuild;
    const needTex = this.pendingTexRebuild;
    if (needCore || needBib || needTex) {
      this.pendingCoreExport = false;
      this.pendingBibRebuild = false;
      this.pendingTexRebuild = false;
      const baseSnap = (needCore || needBib) ? this.fallbackCore.exportSnapshot() : this.snapshot;
      this.applyMaterializedSnapshot(baseSnap, needBib, needTex);
    }
    if (notifyNow && this.pendingNotify && this.batchDepth === 0) {
      this.pendingNotify = false;
      this.notifyListeners();
    }
  }

  private rebuildRetractedLookupMap(): void {
    const next = new Map<string, SymbolRetractionInfo>(this.retractedByKey);
    for (const entry of this.snapshot.citations) {
      if (!entry.key) continue;
      const lowerKey = entry.key.toLowerCase();
      if (entry.isRetracted) {
        next.set(lowerKey, {
          title: entry.title, reason: entry.retractionReason,
          nature: entry.retractionNature, noticeUrl: entry.retractionNoticeUrl,
        });
      } else if (entry.doi) {
        const doiHit = this.retractedByDoi.get(this.normalizeDoi(entry.doi));
        if (doiHit) {
          next.set(lowerKey, {
            title: entry.title || doiHit.title, reason: doiHit.reason,
            nature: doiHit.nature, noticeUrl: doiHit.noticeUrl,
          });
        }
      }
    }
    this.cachedRetractedByLowerKey = next;
  }

  public hydrateFromDto(dto: ProjectSymbolsResponseDto | null | undefined, projectId?: string): SymbolSnapshot | null {
    if (!dto || typeof dto !== 'object') return null;
    if (this.serverRefreshTimer) {
      clearTimeout(this.serverRefreshTimer);
      this.serverRefreshTimer = null;
    }
    if (projectId && projectId !== 'default' && projectId !== 'workspace-local') {
      this.hydratedProjectIds.add(projectId);
    }
    if (dto.rootDocPath && !latexDependencyGraph.getServerRootDoc().rootDocPath) {
      latexDependencyGraph.setServerRootDoc(dto.rootDocPath);
    }

    this.bibFileIds.clear();
    for (const c of dto.citations || []) {
      const normFile = (c.file || 'references.bib').replace(/\\/g, '/').replace(/^\/+/, '');
      if (normFile) this.bibFileIds.add(normFile);
    }

    const hydratedSnap = this.fallbackCore.hydrateFromServerDto(dto);
    if (this.batchDepth > 0) {
      this.markMutated({ exportCore: true, bibDirty: true, texDirty: true });
      return hydratedSnap;
    }
    this.applyMaterializedSnapshot(hydratedSnap, true, true);
    this.notifyListeners();
    return this.snapshot;
  }

  public hasHydratedProject(projectId: string): boolean {
    return Boolean(projectId && this.hydratedProjectIds.has(projectId));
  }

  public setSymbolsFetcher(fetcher: (id: string) => Promise<ProjectSymbolsResponseDto | null>): void {
    this.symbolsFetcher = fetcher;
  }

  public async hydrateFromServer(projectId: string): Promise<SymbolSnapshot | null> {
    if (!projectId || projectId === 'default' || projectId === 'workspace-local' || !this.symbolsFetcher) {
      return null;
    }
    const existing = this.inFlightServerFetches.get(projectId);
    if (existing) return existing;

    const fetchSymbols = this.symbolsFetcher;
    const promise: Promise<SymbolSnapshot | null> = (async () => {
      try {
        const dto = await fetchSymbols(projectId);
        return this.hydrateFromDto(dto, projectId);
      } catch (err) {
        logger.warn('[LatexSymbolsIndex] Failed to hydrate symbols from server, keeping local snapshot', { error: err });
        return null;
      }
    })().finally(() => {
      if (this.inFlightServerFetches.get(projectId) === promise) {
        this.inFlightServerFetches.delete(projectId);
      }
    });
    this.inFlightServerFetches.set(projectId, promise);
    return promise;
  }

  public refreshFromServer(projectId: string, delayMs = 400): void {
    if (!projectId || projectId === 'default' || projectId === 'workspace-local') return;
    if (this.serverRefreshTimer) clearTimeout(this.serverRefreshTimer);
    this.serverRefreshTimer = setTimeout(() => {
      this.serverRefreshTimer = null;
      void this.hydrateFromServer(projectId);
    }, delayMs);
  }

  public indexFile(fileId: string, filePath: string, content: string, immediate = false): void {
    const existingTimer = this.debounceTimers.get(fileId);
    if (existingTimer) {
      clearTimeout(existingTimer);
      this.debounceTimers.delete(fileId);
    }

    const execute = () => {
      const targetPath = filePath || fileId;
      const affectsBib = isBibAffectingPathOrContent(targetPath, content) || this.bibFileIds.has(fileId);
      const isPureBib = targetPath.toLowerCase().endsWith('.bib');
      if (affectsBib) this.bibFileIds.add(fileId);
      this.fallbackCore.indexFile(fileId, filePath, content);
      this.markMutated({ exportCore: true, bibDirty: affectsBib, texDirty: !isPureBib });
    };

    if (immediate || this.batchDepth > 0 || process.env.NODE_ENV === 'test') {
      execute();
    } else {
      this.debounceTimers.set(
        fileId,
        setTimeout(() => { this.debounceTimers.delete(fileId); execute(); }, 250),
      );
    }
  }

  public indexFilesBatch(files: Array<{ fileId: string; filePath: string; content: string }>): void {
    if (!files || files.length === 0) return;
    this.withBatchMutation(() => {
      for (const f of files) this.indexFile(f.fileId, f.filePath, f.content, true);
    });
  }

  public removeFile(fileId: string, filePath?: string): void {
    const timer = this.debounceTimers.get(fileId);
    if (timer) {
      clearTimeout(timer);
      this.debounceTimers.delete(fileId);
    }
    const normPath = filePath?.replace(/\\/g, '/').replace(/^\/+/, '');
    const hadBib =
      this.bibFileIds.delete(fileId) ||
      Boolean(normPath && (this.bibFileIds.delete(normPath) || normPath.toLowerCase().endsWith('.bib')));
    this.fallbackCore.removeFile(fileId, filePath);
    this.markMutated({
      exportCore: true,
      bibDirty: hadBib,
      texDirty: !normPath || !normPath.toLowerCase().endsWith('.bib'),
    });
  }

  public clear(): void {
    this.clearTimers();
    this.libraryCitations = [];
    this.retractedByDoi.clear();
    this.retractedByKey.clear();
    this.hydratedProjectIds.clear();
    this.bibFileIds.clear();
    this.catalog.clear();
    this.cachedRetractedByLowerKey = new Map();
    this.cachedLintLookup = null;
    this.extraVersionOffset = 0;
    this.pendingCoreExport = false;
    this.pendingBibRebuild = false;
    this.pendingTexRebuild = false;
    this.pendingNotify = false;
    this.fallbackCore.clear();
    this.snapshot = this.fallbackCore.exportSnapshot();
    this.notifyListeners();
  }

  private normalizeDoi(doi?: string | null): string {
    return (doi ?? '').trim().toLowerCase().replace(/^https?:\/\/(dx\.)?doi\.org\//, '');
  }

  public getCitations(query = '', limit = 50): BibEntry[] {
    this.ensureMaterialized();
    const q = query.trim();
    return q ? this.catalog.bibPartition.search(q, limit) : this.snapshot.citations;
  }

  public getCitationByKey(key: string): BibEntry | undefined {
    if (!key) return undefined;
    this.ensureMaterialized();
    const cleanKey = key.trim().toLowerCase();
    const entry = this.catalog.bibPartition.byLowerKey.get(cleanKey);
    if (!entry || entry.isRetracted) return entry;

    const hit = this.cachedRetractedByLowerKey.get(cleanKey);
    return hit
      ? { ...entry, isRetracted: true, retractionReason: hit.reason, retractionNature: hit.nature, retractionNoticeUrl: hit.noticeUrl }
      : entry;
  }

  public getRetractedCitationsMap(): Map<string, SymbolRetractionInfo> {
    this.ensureMaterialized();
    const map = new Map<string, SymbolRetractionInfo>();
    for (const entry of this.snapshot.citations) {
      const info = this.cachedRetractedByLowerKey.get(entry.key.toLowerCase());
      if (info) map.set(entry.key, info);
    }
    return map;
  }

  public getLintLookup(): SymbolLintLookup {
    this.ensureMaterialized();
    const ver = this.snapshot.version;
    if (this.cachedLintLookup && this.cachedLintLookup.version === ver) {
      return this.cachedLintLookup;
    }
    this.cachedLintLookup = {
      version: ver,
      knownBibKeysLower: this.catalog.bibPartition.knownBibKeysLower,
      knownLabels: this.catalog.texPartition.knownLabels,
      retractedByLowerKey: this.cachedRetractedByLowerKey,
    };
    return this.cachedLintLookup;
  }

  public setLibraryCitations(items: unknown[]): void {
    if (!Array.isArray(items) || items.length === 0) return;
    const typedItems = items.filter((it): it is LibraryCitationInput => Boolean(it && typeof it === 'object'));
    const newBibs: BibEntry[] = [];

    for (const it of typedItems) {
      if (!it.citationKey && !it.id) continue;
      const authorStr = Array.isArray(it.authors) && it.authors.length > 0
        ? it.authors.map((a) => (typeof a === 'string' ? a : a.fullName || `${a.lastName || ''} ${a.firstName || ''}`.trim())).filter(Boolean).join(' and ')
        : Array.isArray(it.creators) && it.creators.length > 0
          ? it.creators.map((c) => c.name || `${c.lastName || ''} ${c.firstName || ''}`.trim()).filter(Boolean).join(' and ')
          : '';

      const isRetracted = isItemRetracted(it) || Boolean(it.isRetracted || it.retractionStatus === 'retracted' || it.is_retracted);
      let retInfo: ReturnType<typeof getRetractionInfo> | undefined;
      if (isRetracted) {
        retInfo = getRetractionInfo(it);
        const mappedInfo: SymbolRetractionInfo = {
          reason: retInfo.reason, nature: retInfo.nature, noticeUrl: retInfo.noticeUrl, title: it.title,
        };
        if (it.doi) this.retractedByDoi.set(this.normalizeDoi(it.doi), mappedInfo);
        if (it.citationKey) this.retractedByKey.set(it.citationKey.toLowerCase(), mappedInfo);
      }

      newBibs.push({
        key: String(it.citationKey || it.id || ''),
        type: it.itemType || 'article',
        title: it.title || '',
        author: authorStr,
        year: it.year ? String(it.year) : undefined,
        journal: it.journal || it.publicationTitle || undefined,
        doi: it.doi || undefined,
        sourceFile: 'workspace-library',
        isRetracted,
        retractionReason: retInfo?.reason,
        retractionNature: retInfo?.nature,
        retractionNoticeUrl: retInfo?.noticeUrl,
      });
    }

    this.libraryCitations = newBibs;
    this.markMutated({ exportCore: true, bibDirty: true, texDirty: false, bumpExtraVersion: true });
  }

  public getLabels(query = '', limit = 50): LabelEntry[] {
    this.ensureMaterialized();
    const q = query.trim().toLowerCase();
    if (!q) return this.snapshot.labels;
    const hits = this.catalog.labelTrie.findPrefix(q, { limit });
    return hits.length > 0 ? hits : this.snapshot.labels.filter((e) => e.name.toLowerCase().includes(q)).slice(0, limit);
  }

  public getCommands(query = '', limit = 50): CommandEntry[] {
    this.ensureMaterialized();
    const q = query.trim().toLowerCase();
    if (!q) return this.snapshot.commands;
    const hits = this.catalog.commandTrie.findPrefix(q, { limit });
    return hits.length > 0 ? hits : this.snapshot.commands.filter((c) => c.name.toLowerCase().includes(q)).slice(0, limit);
  }

  public getEnvironments(query = '', limit = 50): EnvironmentEntry[] {
    this.ensureMaterialized();
    const envs = this.snapshot.environments || [];
    const q = query.trim().toLowerCase();
    if (!q) return envs;
    const hits = this.catalog.environmentTrie.findPrefix(q, { limit });
    return hits.length > 0 ? hits : envs.filter((e) => e.name.toLowerCase().includes(q)).slice(0, limit);
  }

  public getIncludeFiles(query = ''): string[] {
    this.ensureMaterialized();
    const q = query.toLowerCase();
    return q ? this.snapshot.includeFiles.filter((p) => p.toLowerCase().includes(q)) : this.snapshot.includeFiles;
  }

  public getImageFiles(query = ''): string[] {
    this.ensureMaterialized();
    const images = this.snapshot.imageFiles || [];
    const q = query.toLowerCase();
    return q ? images.filter((p) => p.toLowerCase().includes(q)) : images;
  }

  public getOutline(fileIdOrPath: string): OutlineNode[] {
    this.ensureMaterialized();
    const norm = fileIdOrPath.replace(/\\/g, '/');
    return this.snapshot.outlineByFile[norm] || this.snapshot.outlineByFile[fileIdOrPath] || [];
  }

  public getFlatOutline(fileIdOrPath: string): OutlineItem[] {
    this.ensureMaterialized();
    const norm = fileIdOrPath.replace(/\\/g, '/');
    return this.snapshot.flatOutlineByFile[norm] || this.snapshot.flatOutlineByFile[fileIdOrPath] || [];
  }

  public getProjectOutline(): OutlineNode[] {
    this.ensureMaterialized();
    return this.snapshot.projectOutline || [];
  }

  public getProjectFlatOutline(): OutlineItem[] {
    this.ensureMaterialized();
    return this.snapshot.projectFlatOutline || [];
  }

  public getSnapshot(): SymbolSnapshot {
    this.ensureMaterialized();
    return this.snapshot;
  }

  public subscribe(listener: (snapshot: SymbolSnapshot) => void): () => void {
    this.changeListeners.add(listener);
    return () => { this.changeListeners.delete(listener); };
  }

  private notifyListeners(): void {
    for (const listener of this.changeListeners) {
      try {
        listener(this.snapshot);
      } catch (err) {
        logger.error('[LatexSymbolsIndex] Listener error', err);
      }
    }
  }

  private clearTimers(): void {
    for (const timer of this.debounceTimers.values()) clearTimeout(timer);
    this.debounceTimers.clear();
    if (this.serverRefreshTimer) {
      clearTimeout(this.serverRefreshTimer);
      this.serverRefreshTimer = null;
    }
  }

  public dispose(): void {
    this.clearTimers();
    this.changeListeners.clear();
  }
}

export const latexSymbolsIndex = new LatexSymbolsIndex();
