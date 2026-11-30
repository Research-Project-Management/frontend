/**
 * document.facade.ts
 *
 * Centralized Document Facade & Overlay Read Model (Core Workbench Deep Module).
 *
 * Unifies:
 * 1. Live CodeMirror Engine Buffers (`getEditorEngineForFile` / `getActiveEditorEngine`)
 * 2. In-Memory LRU Document Cache (`lruDocumentCache`)
 * 3. Active Page & Workspace Tab State (`usePageStore`, `useWorkspaceStore`)
 * 4. Server Project Files Read Model (`hydrateServerProjectFiles` -> `getOverlayFiles`)
 *
 * Provides a single authoritative API so UI viewlets (SearchTab, OutlineSection,
 * CitationTab, Compiler, Navigation) never need ad-hoc fallback chains.
 */

import {
  getActiveEditorEngine,
  getEditorEngineForFile,
} from '../bus/command-bus';
import { usePageStore } from '../store/editor.store';
import { useWorkspaceStore } from '../store/workspace.store';
import { lruDocumentCache } from '@/features/editor/domain/document/lru-document-cache';
import { latexDependencyGraph } from '@/features/editor/domain/latex/dependency-graph';
import { latexSymbolsIndex } from '@/features/editor/domain/latex/latex-symbols-index';
import {
  extractDocumentContentString,
  type Page,
  type PageFile,
} from '@/features/editor/domain/types/core.types';
import { resolveEditorScope } from './editor-scope';

export interface ProjectFileReadModel {
  id: string;
  title: string;
  path: string;
  content: string;
  isCurrent: boolean;
  isDirty: boolean;
  projectId: string;
}

interface ServerFileEntry {
  id: string;
  title: string;
  path: string;
  content: string;
}

interface BatchMutable {
  withBatchMutation?: <R>(fn: () => R) => R;
  withBatchUpdate?: <R>(fn: () => R) => R;
}

function runWithLatexBatch<T>(fn: () => T): T {
  const sym = latexSymbolsIndex as typeof latexSymbolsIndex & BatchMutable;
  const dag = latexDependencyGraph as typeof latexDependencyGraph & BatchMutable;
  const runSymbols = (): T =>
    typeof sym.withBatchMutation === 'function' ? sym.withBatchMutation(fn) : fn();
  if (typeof dag.withBatchUpdate === 'function') {
    return dag.withBatchUpdate(runSymbols);
  }
  return typeof dag.withBatchMutation === 'function'
    ? dag.withBatchMutation(runSymbols)
    : runSymbols();
}

export class DocumentFacade {
  private readonly serverFilesByProject = new Map<string, ServerFileEntry[]>();
  private readonly serverFileIndexByProject = new Map<string, Map<string, ServerFileEntry>>();
  private workspaceSubUnsubscribe: (() => void) | null = null;

  constructor() {
    this.initUnidirectionalWorkspaceSync();
  }

  /**
   * Unidirectional synchronization: when `useWorkspaceStore` changes the active tab for a project,
   * automatically keeps `lruDocumentCache.activeFileId` aligned.
   */
  public initUnidirectionalWorkspaceSync(): void {
    if (this.workspaceSubUnsubscribe) return;
    this.workspaceSubUnsubscribe = useWorkspaceStore.subscribe(
      (state) => state.activeByProject,
      (activeByProject) => {
        const pageState = usePageStore.getState();
        const projectKey =
          pageState.parentPageId ||
          pageState.projectId ||
          pageState.spaceId ||
          pageState.currentPage?.id ||
          '';
        const nextActiveId = projectKey ? activeByProject[projectKey] : null;
        if (nextActiveId && lruDocumentCache.getActiveFileId() !== nextActiveId) {
          lruDocumentCache.setActiveFileId(nextActiveId);
        }
      },
    );
  }

  /**
   * Resolves the canonical project ID and root page ID from store state and optional route params.
   */
  private resolveProjectContext(params?: {
    projectId?: string | null;
    pageId?: string | null;
  }): { projectId: string; rootPageId: string; activeFileId: string | null } {
    const scope = resolveEditorScope(params);
    const pageState = usePageStore.getState();
    const wsState = useWorkspaceStore.getState();
    const wsActiveId =
      (scope.rootPageId ? wsState.activeByProject[scope.rootPageId] : null) ||
      (scope.effectiveScopeId ? wsState.activeByProject[scope.effectiveScopeId] : null) ||
      null;

    const activeFileId =
      pageState.activeFilePage?.id ||
      pageState.activePageId ||
      wsActiveId ||
      scope.activeFileId;

    return {
      projectId: scope.effectiveScopeId,
      rootPageId: scope.rootPageId,
      activeFileId,
    };
  }

  /**
   * Authoritative content resolution for a specific fileId:
   * Priority:
   * 1. Mounted CodeMirror Engine for `fileId` (`getEditorEngineForFile(fileId)`)
   * 2. In-memory LRU Document Cache (`lruDocumentCache.getModel(fileId)`)
   * 3. `usePageStore` (`activeFilePage` / `currentPage`)
   * 4. Hydrated Server Read Model (`serverFilesByProject`)
   */
  public getDocumentContent(fileId?: string | null): string {
    const { activeFileId, projectId, rootPageId } = this.resolveProjectContext();
    const targetId = fileId || activeFileId;
    if (!targetId) {
      const activeEngine = getActiveEditorEngine();
      return activeEngine?.getContent() ?? '';
    }

    // 1. Per-file mounted CodeMirror instance (handles both primary & secondary split panes)
    const targetEngine = getEditorEngineForFile(targetId);
    if (targetEngine) {
      const liveText = targetEngine.getContent();
      if (typeof liveText === 'string') {
        return liveText;
      }
    }

    // 2. In-Memory LRU Document Cache
    const cachedModel = lruDocumentCache.getModel(targetId);
    if (cachedModel && typeof cachedModel.content === 'string') {
      return cachedModel.content;
    }

    // 3. Page Store fallback
    const pageState = usePageStore.getState();
    if (pageState.activeFilePage?.id === targetId) {
      return extractDocumentContentString(pageState.activeFilePage.content);
    }
    if (pageState.currentPage?.id === targetId) {
      return extractDocumentContentString(pageState.currentPage.content);
    }

    // 4. Server Project Files Read Model (O(1) Map lookup; prioritize active manuscript workspace scope rootPageId before shared projectId)
    for (const key of [rootPageId, projectId]) {
      if (!key) continue;
      const found = this.serverFileIndexByProject.get(key)?.get(targetId);
      if (found) return found.content;
    }

    return '';
  }

  /**
   * Hydrates server project files into the centralized read model, warming non-dirty
   * LRU models and updating the LaTeX DAG & Symbols Index in one place.
   */
  public hydrateServerProjectFiles(
    projectKey: string,
    rawFiles: ReadonlyArray<Page | PageFile | { id: string; title?: string; name?: string; path?: string; content?: unknown }>,
  ): ProjectFileReadModel[] {
    if (!projectKey || !Array.isArray(rawFiles)) return [];

    const normalized: ServerFileEntry[] = [];
    const lookupIndex = new Map<string, ServerFileEntry>();
    const indexPayload: Array<{ fileId: string; filePath: string; content: string }> = [];

    for (const f of rawFiles) {
      if (!f || !f.id) continue;
      const rawRecord = f as {
        id: string;
        title?: string;
        name?: string;
        path?: string;
        content?: unknown;
        rev?: number;
        updatedAt?: string;
        spaceId?: string;
        pageId?: string;
      };
      const title = rawRecord.title || rawRecord.name || rawRecord.path || 'untitled.tex';
      const path = rawRecord.path || title;
      const serverContent = extractDocumentContentString(rawRecord.content);

      const entry: ServerFileEntry = {
        id: rawRecord.id,
        title,
        path,
        content: serverContent,
      };
      normalized.push(entry);
      lookupIndex.set(entry.id, entry);
      if (entry.path && !lookupIndex.has(entry.path)) lookupIndex.set(entry.path, entry);
      if (entry.title && !lookupIndex.has(entry.title)) lookupIndex.set(entry.title, entry);

      // Only update LRU cache if the model is not currently dirty
      const existing = lruDocumentCache.getModel(rawRecord.id);
      if (
        existing &&
        !existing.isDirty &&
        ((serverContent && existing.content !== serverContent) ||
          (typeof rawRecord.rev === 'number' && existing.serverRev !== rawRecord.rev))
      ) {
        lruDocumentCache.registerModel(rawRecord.id, {
          content: serverContent || existing.content,
          filePath: path,
          projectId: projectKey,
          ...(rawRecord.spaceId ? { spaceId: rawRecord.spaceId } : {}),
          ...(rawRecord.pageId ? { pageId: rawRecord.pageId } : {}),
          ...(typeof rawRecord.rev === 'number' ? { serverRev: rawRecord.rev } : {}),
          ...(rawRecord.updatedAt ? { serverUpdatedAt: rawRecord.updatedAt } : {}),
        });
      }

      const effectiveContent = existing?.isDirty ? existing.content : serverContent;
      if (effectiveContent) {
        indexPayload.push({ fileId: rawRecord.id, filePath: path, content: effectiveContent });
      }
    }

    this.serverFilesByProject.set(projectKey, normalized);
    this.serverFileIndexByProject.set(projectKey, lookupIndex);

    if (indexPayload.length > 0) {
      runWithLatexBatch(() => {
        for (const item of indexPayload) {
          latexDependencyGraph.parseAndRegister(item.filePath, item.content, item.fileId);
        }
        latexSymbolsIndex.indexFilesBatch(indexPayload);
      });
    }
    latexSymbolsIndex.refreshFromServer(projectKey, 50);

    return this.getOverlayFiles(projectKey);
  }

  /**
   * Returns the unified list of project files with live overlay content from
   * CodeMirror engines and `lruDocumentCache` merged on top of server files.
   */
  public getOverlayFiles(
    projectKey?: string | null,
    fallbackServerFiles?: ReadonlyArray<{ id: string; title?: string; name?: string; path?: string; content?: unknown }>,
  ): ProjectFileReadModel[] {
    const { projectId, rootPageId, activeFileId } = this.resolveProjectContext({
      projectId: projectKey,
    });
    const effectiveKey = projectKey || rootPageId || projectId;

    const baseList =
      (fallbackServerFiles && fallbackServerFiles.length > 0
        ? fallbackServerFiles.map((f) => ({
            id: f.id,
            title: f.title || f.name || f.path || 'untitled.tex',
            path: f.path || f.title || f.name || 'untitled.tex',
            content: extractDocumentContentString(f.content),
          }))
        : (projectKey ? this.serverFilesByProject.get(projectKey) : undefined) ??
          (rootPageId ? this.serverFilesByProject.get(rootPageId) : undefined) ??
          (projectId ? this.serverFilesByProject.get(projectId) : undefined)) ?? [];

    if (baseList.length === 0) {
      const pageState = usePageStore.getState();
      const fallbackDoc = pageState.activeFilePage || pageState.currentPage;
      const fallbackId = fallbackDoc?.id || activeFileId || 'main';
      const fallbackTitle = fallbackDoc?.title || 'main.tex';
      const cached = lruDocumentCache.getModel(fallbackId);
      return [
        {
          id: fallbackId,
          title: fallbackTitle,
          path: fallbackTitle,
          content: this.getDocumentContent(fallbackId),
          isCurrent: true,
          isDirty: Boolean(cached?.isDirty),
          projectId: effectiveKey || '',
        },
      ];
    }

    return baseList.map((file) => {
      const isCurrent = file.id === activeFileId;
      const cached = lruDocumentCache.getModel(file.id);
      const fileEngine = getEditorEngineForFile(file.id);
      const liveContent =
        fileEngine?.getContent() ??
        cached?.content ??
        file.content;

      return {
        id: file.id,
        title: file.title,
        path: file.path,
        content: typeof liveContent === 'string' ? liveContent : file.content,
        isCurrent,
        isDirty: Boolean(cached?.isDirty),
        projectId: effectiveKey || '',
      };
    });
  }

  public clearProjectCache(projectKey?: string): void {
    if (projectKey) {
      this.serverFilesByProject.delete(projectKey);
      this.serverFileIndexByProject.delete(projectKey);
    } else {
      this.serverFilesByProject.clear();
      this.serverFileIndexByProject.clear();
    }
  }
}

export const documentFacade = new DocumentFacade();
