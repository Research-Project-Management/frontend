/**
 * snapshot.ts
 *
 * Atomic compilation snapshot assembly, cached DAG file-node registration (O(1) skip
 * for unchanged files on 500-file projects), diagnostic normalization, and dirty-file payloads.
 */

import {
  getActiveEditorContent,
  getAllRegisteredEngines,
  getEditorEngineForFile,
} from '@/features/editor/core/bus/engine-registry';
import { usePageStore } from '@/features/editor/core/store/editor.store';
import { workspaceCoordinator } from '@/features/editor/core/coordinator/workspace.coordinator';
import { documentFacade } from '@/features/editor/core/coordinator/document.facade';
import { diagnosticsCoordinator } from '@/features/editor/core/diagnostics';
import {
  assembleCompilationSnapshot,
  type ProjectCompilationSnapshot,
  type SnapshotProjectFile,
} from '@/features/editor/domain/document/compilation-snapshot';
import {
  latexDependencyGraph,
  normalizeLatexPath,
} from '@/features/editor/domain/latex/dependency-graph';
import { lruDocumentCache } from '@/features/editor/domain/document/lru-document-cache';
import type { CompileError } from '@/features/editor/domain/types/compiler.types';
import {
  extractDocumentContentString,
  type NodeTreeItem,
  type Page,
  type PageFile,
} from '@/features/editor/domain/types/core.types';
import { pagesService } from '@/features/editor/core/sdk';
import { resolveEditorScopeFromState } from '@/features/editor/core/coordinator/editor-scope';
import { useCompileStore } from '@/features/editor/core/store/compile.store';
import type { MultiTabMessage } from '@/shared/lib/multi-tab';

const EM_EN_DASH_REGEX = /[\u2014\u2013]/g;
const BOX_WARNING_MSG_REGEX = /^(Overfull|Underfull)\s*\\[hv]box/i;
const MAX_DAG_SYNC_CACHE_SIZE = 2000;

interface CachedDagNodeStamp {
  readonly normalizedPath: string;
  readonly length: number;
  readonly contentHash: number;
}

const dagSyncedStampByDocId = new Map<string, CachedDagNodeStamp>();

function fnv1aContentHash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function updateDagNodeIfChanged(fileId: string, filePath: string, content: string): void {
  if (!fileId) return;
  const normPath = normalizeLatexPath(filePath || fileId);
  const contentHash = fnv1aContentHash(content);
  const prevStamp = dagSyncedStampByDocId.get(fileId);
  if (
    prevStamp &&
    prevStamp.normalizedPath === normPath &&
    prevStamp.length === content.length &&
    prevStamp.contentHash === contentHash &&
    latexDependencyGraph.getNode(normPath)?.id === fileId
  ) {
    return;
  }

  latexDependencyGraph.updateFileNode(fileId, filePath || fileId, content);
  if (dagSyncedStampByDocId.size >= MAX_DAG_SYNC_CACHE_SIZE && !dagSyncedStampByDocId.has(fileId)) {
    const oldest = dagSyncedStampByDocId.keys().next().value;
    if (oldest !== undefined) dagSyncedStampByDocId.delete(oldest);
  }
  dagSyncedStampByDocId.set(fileId, {
    normalizedPath: normPath,
    length: content.length,
    contentHash,
  });
}

function sanitizeDash(s?: string): string {
  return s ? s.replace(EM_EN_DASH_REGEX, '-') : '';
}

export function normalizeEditorDiagnostics(
  items: ReadonlyArray<CompileError>,
  excludeBoxWarnings = false,
): CompileError[] {
  return items
    .filter((d) => {
      if (d.severity === 'info' || d.severity === 'badbox') return false;
      if (excludeBoxWarnings && BOX_WARNING_MSG_REGEX.test(d.message || '')) return false;
      return true;
    })
    .map((d) => ({
      line: d.line,
      message: sanitizeDash(d.message),
      context: sanitizeDash(d.context || ''),
      file: d.file,
      severity: d.severity === 'badbox' ? 'info' : d.severity,
      code: d.code,
      suggestion: d.suggestion,
    }));
}

export interface CreateSnapshotOptions {
  rootFileId?: string;
  resolvedMainFile?: string;
  projectFiles?: SnapshotProjectFile[];
  activeContentOverride?: string;
  liveEngineBuffersOverride?: Array<{ fileId: string; filePath: string; content: string }>;
}

export function buildPageStoreFilePaths(pageStore: {
  fileHierarchy?: NodeTreeItem[] | null;
  currentPage?: { id?: string; title?: string; path?: string } | null;
  activeFilePage?: { id?: string; title?: string; path?: string } | null;
}): Record<string, string> {
  const map: Record<string, string> = {};
  const add = (id?: string, path?: string) => {
    if (id && path && path !== id && !map[id]) map[id] = path;
  };
  add(pageStore.activeFilePage?.id, pageStore.activeFilePage?.path || pageStore.activeFilePage?.title);
  add(pageStore.currentPage?.id, pageStore.currentPage?.path || pageStore.currentPage?.title);
  const wsFiles = workspaceCoordinator.getProjectFiles() || [];
  for (const wf of wsFiles) {
    add(wf.id, wf.path || wf.title || wf.name);
  }
  const stack: NodeTreeItem[] = [...(pageStore.fileHierarchy ?? [])];
  while (stack.length > 0) {
    const node = stack.pop()!;
    add(node.id, node.title);
    if (node.children?.length) stack.push(...node.children);
  }
  return map;
}

export function createCompilationSnapshot(
  options: CreateSnapshotOptions = {},
): ProjectCompilationSnapshot {
  const pageStore = usePageStore.getState();
  const compileStore = useCompileStore.getState();

  const activeDoc = pageStore.getActiveDocument();
  const targetFileId = activeDoc?.id || options.rootFileId;

  const wsFiles = workspaceCoordinator.getProjectFiles();
  const baseFiles =
    options.projectFiles ||
    (wsFiles && wsFiles.length > 0 ? wsFiles : documentFacade.getOverlayFiles()) ||
    [];
  const baseFileById = new Map<string, SnapshotProjectFile>();
  for (const f of baseFiles) {
    if (f.id) baseFileById.set(f.id, f);
  }

  const lruModels = lruDocumentCache.getAllModels();
  const dirtyFiles = compileStore.getDirtyFiles();
  const dirtyIdSet = new Set<string>();
  for (const d of dirtyFiles) dirtyIdSet.add(d.fileId);
  const filePathsById = buildPageStoreFilePaths(pageStore);

  const registeredEngines = getAllRegisteredEngines?.();
  const registeredCount = registeredEngines?.size ?? 0;

  let sampledTargetEngineContent: string | undefined = options.activeContentOverride;
  let liveEngineBuffers: Array<{ fileId: string; filePath: string; content: string }>;

  if (options.liveEngineBuffersOverride) {
    liveEngineBuffers = options.liveEngineBuffersOverride;
  } else {
    liveEngineBuffers = [];
    if (registeredEngines && registeredCount > 0) {
      for (const [fId, eng] of registeredEngines.entries()) {
        if (!fId) continue;
        const model = lruDocumentCache.getModel(fId);
        const wsFile = baseFileById.get(fId);
        const wsContentLen = wsFile?.content ? extractDocumentContentString(wsFile.content).length : 0;
        const hasNonEmptyFallback = Boolean(model?.content && model.content.length > 0) || wsContentLen > 0;
        const isDirtyEngine = lruDocumentCache.isDirty(fId) || dirtyIdSet.has(fId);

        let liveContent: string | undefined;
        if (fId === targetFileId && sampledTargetEngineContent !== undefined) {
          liveContent = sampledTargetEngineContent;
        } else if (isDirtyEngine || fId === targetFileId || !hasNonEmptyFallback) {
          const raw = eng?.getContent?.();
          if (typeof raw === 'string') {
            liveContent = raw;
            if (fId === targetFileId) sampledTargetEngineContent = raw;
          }
        } else {
          continue;
        }

        if (typeof liveContent === 'string') {
          if (liveContent.length === 0 && !isDirtyEngine && hasNonEmptyFallback) {
            continue;
          }
          const fPath =
            model?.filePath ||
            wsFile?.path ||
            wsFile?.title ||
            filePathsById[fId] ||
            (fId === activeDoc?.id ? activeDoc?.path || activeDoc?.title : undefined) ||
            fId;
          liveEngineBuffers.push({ fileId: fId, filePath: fPath, content: liveContent });
        }
      }
    }
  }

  if (sampledTargetEngineContent === undefined && targetFileId) {
    const targetEngine = getEditorEngineForFile?.(targetFileId);
    const raw = targetEngine?.getContent?.();
    if (typeof raw === 'string') sampledTargetEngineContent = raw;
  }

  const fallbackActiveContent =
    registeredCount === 0 && targetFileId === activeDoc?.id ? getActiveEditorContent() : null;
  const activeContent =
    sampledTargetEngineContent ??
    fallbackActiveContent ??
    (targetFileId ? lruDocumentCache.getContent(targetFileId) : undefined) ??
    extractDocumentContentString(activeDoc?.content);

  return assembleCompilationSnapshot({
    baseFiles,
    lruModels,
    dirtyFiles,
    liveEngineBuffers,
    currentPage: pageStore.currentPage,
    activeDoc,
    activeContent,
    rootFileId: options.rootFileId,
    resolvedMainFile: options.resolvedMainFile,
    filePathsById,
  });
}

export function updateDagNodesAndAliases(params: {
  pageStore: ReturnType<typeof usePageStore.getState>;
  effectiveActiveFileId: string;
  activeDoc: Page | PageFile | null;
  activeTitle: string;
  currentVal: string;
  preferredMainFile?: string;
  pinnedMainFile?: string | null;
}) {
  const {
    pageStore,
    effectiveActiveFileId,
    activeDoc,
    activeTitle,
    currentVal,
    preferredMainFile,
    pinnedMainFile,
  } = params;

  const allFilePathsById = buildPageStoreFilePaths(pageStore);
  const wsFiles = workspaceCoordinator.getProjectFiles() || [];
  const wsFileById = new Map<string, (typeof wsFiles)[number]>();
  for (const wf of wsFiles) {
    if (wf.id) wsFileById.set(wf.id, wf);
  }
  const compileDirtyIds = useCompileStore.getState().dirtyFileIds;
  const liveEngineBuffers: Array<{ fileId: string; filePath: string; content: string }> = [];

  latexDependencyGraph.withBatchUpdate(() => {
    for (const wf of wsFiles) {
      const wfPath = wf.path || wf.title || wf.name;
      if (!wf.id || !wfPath || (!wfPath.endsWith('.tex') && !wfPath.endsWith('.bib') && wfPath.includes('.'))) {
        continue;
      }
      const wfContent = extractDocumentContentString(wf.content);
      if (wfContent) {
        updateDagNodeIfChanged(wf.id, wfPath, wfContent);
      }
    }

    const allModels = lruDocumentCache.getAllModels();
    for (const m of allModels) {
      updateDagNodeIfChanged(m.fileId, m.filePath || allFilePathsById[m.fileId] || m.fileId, m.content);
    }
    if (activeDoc && activeDoc.content) {
      const cTitle = activeDoc.path || activeDoc.title || 'main.tex';
      const cContent = extractDocumentContentString(activeDoc.content);
      updateDagNodeIfChanged(activeDoc.id, cTitle, cContent);
    }

    const registeredEngines = getAllRegisteredEngines?.();
    if (registeredEngines && registeredEngines.size > 0) {
      for (const [fId, eng] of registeredEngines.entries()) {
        if (!fId) continue;
        const model = lruDocumentCache.getModel(fId);
        const wsFile = wsFileById.get(fId);
        const wsContentLen = wsFile?.content ? extractDocumentContentString(wsFile.content).length : 0;
        const hasNonEmptyFallback = Boolean(model?.content && model.content.length > 0) || wsContentLen > 0;
        const isDirtyEngine = lruDocumentCache.isDirty(fId) || compileDirtyIds.has(fId);

        let liveText: string | undefined;
        if (fId === effectiveActiveFileId) {
          liveText = currentVal;
        } else if (isDirtyEngine || !hasNonEmptyFallback) {
          const raw = eng?.getContent?.();
          if (typeof raw === 'string') liveText = raw;
        } else {
          continue;
        }

        if (typeof liveText === 'string') {
          if (liveText.length === 0 && !isDirtyEngine && hasNonEmptyFallback) {
            continue;
          }
          const fPath =
            model?.filePath ||
            wsFile?.path ||
            wsFile?.title ||
            allFilePathsById[fId] ||
            (fId === effectiveActiveFileId ? activeTitle : fId);
          liveEngineBuffers.push({ fileId: fId, filePath: fPath, content: liveText });
          updateDagNodeIfChanged(fId, fPath, liveText);
        }
      }
    }

    if (effectiveActiveFileId) {
      updateDagNodeIfChanged(effectiveActiveFileId, activeTitle, currentVal);
    }
  });

  const inferred = latexDependencyGraph.inferRootDocument(
    effectiveActiveFileId,
    preferredMainFile,
    {
      pinnedMainFile: Boolean(pinnedMainFile),
      explicitPinnedMainFile: pinnedMainFile ?? null,
    },
  );
  const resolvedMainFile = inferred?.rootPath || '';

  if (activeTitle && effectiveActiveFileId) {
    diagnosticsCoordinator.registerAlias(activeTitle, effectiveActiveFileId);
  }
  if (resolvedMainFile) {
    diagnosticsCoordinator.registerAlias(resolvedMainFile, resolvedMainFile);
  }
  if (resolvedMainFile && inferred?.rootFileId) {
    diagnosticsCoordinator.registerAlias(resolvedMainFile, inferred.rootFileId);
  }
  for (const [fId, fPath] of Object.entries(allFilePathsById)) {
    if (fId && fPath) diagnosticsCoordinator.registerAlias(fPath, fId);
  }
  for (const wf of wsFiles) {
    const wfPath = wf.path || wf.title;
    if (wf.id && wfPath) diagnosticsCoordinator.registerAlias(wfPath, wf.id);
  }

  return {
    allFilePathsById,
    resolvedMainFile,
    rootFileId: inferred?.rootFileId,
    inferredBy: inferred?.inferredBy ?? 'fallback',
    scopedFiles: latexDependencyGraph.getReachableDescendants(resolvedMainFile),
    hasCycleWarning: inferred?.hasCycleWarning ?? false,
    liveEngineBuffers,
  };
}

export function buildCompileDirtyFilesPayload(
  dirtyFileIds: string[],
  allFilePathsById: Record<string, string>,
  snapshotFiles: Record<string, string>,
  dirtyContentMap: Map<string, string>,
) {
  return dirtyFileIds.map((id: string) => {
    const resolvedPath =
      allFilePathsById[id] ||
      lruDocumentCache.getModel(id)?.filePath ||
      undefined;
    return {
      fileId: id,
      path: resolvedPath && resolvedPath !== id ? resolvedPath : undefined,
      content:
        lruDocumentCache.getContent(id) ??
        dirtyContentMap.get(id) ??
        (resolvedPath ? snapshotFiles[resolvedPath] : undefined) ??
        snapshotFiles[id] ??
        '',
    };
  });
}

function revokeRemoteBlobSafely(url: string | null): void {
  if (url?.startsWith('blob:') && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
    URL.revokeObjectURL(url);
  }
}

function applyResolvedRemoteArtifact(params: {
  spaceId: string;
  incomingTarget: string | null;
  pdfUrl: string;
  timestamp: number;
}): void {
  const pageState = usePageStore.getState();
  const activeScopeId = resolveEditorScopeFromState(pageState).effectiveScopeId;
  if (!activeScopeId || activeScopeId !== params.spaceId) {
    revokeRemoteBlobSafely(params.pdfUrl);
    return;
  }
  const compileStore = useCompileStore.getState();
  if (params.incomingTarget) {
    compileStore.setTargetArtifact(params.incomingTarget, {
      mainFile: params.incomingTarget,
      pdfUrl: params.pdfUrl,
      lastCompiledAt: new Date(params.timestamp),
    });
  }
  const currentTarget =
    compileStore.compiledMainFile ||
    compileStore.pinnedMainFile ||
    (pageState.mainFilePath ? normalizeLatexPath(pageState.mainFilePath) : null);
  if (!params.incomingTarget || !currentTarget || params.incomingTarget === normalizeLatexPath(currentTarget)) {
    compileStore.setPdfUrl(params.pdfUrl, params.incomingTarget);
    compileStore.dispatchCompileEvent({ type: 'REMOTE_COMPLETED' });
    compileStore.setLastCompiledAt(new Date(params.timestamp));
  }
}

export function handleRemoteCompilationCompleted(
  msg: Extract<MultiTabMessage, { type: 'EDITOR_COMPILATION_COMPLETED' }>,
  getIsCompiling: () => boolean,
): void {
  if (getIsCompiling() || msg.status !== 'success') return;
  const pageState = usePageStore.getState();
  const scope = resolveEditorScopeFromState(pageState);
  if (!scope.effectiveScopeId || scope.effectiveScopeId !== msg.projectId) return;

  const incomingTarget =
    typeof msg.targetMainFile === 'string' && msg.targetMainFile.trim()
      ? normalizeLatexPath(msg.targetMainFile)
      : null;

  if (msg.pdfUrl && !msg.pdfUrl.startsWith('blob:')) {
    applyResolvedRemoteArtifact({
      spaceId: msg.projectId,
      incomingTarget,
      pdfUrl: msg.pdfUrl,
      timestamp: msg.timestamp,
    });
    return;
  }

  const artifactPageId = msg.pageId || scope.rootPageId;
  if (!artifactPageId || typeof pagesService.compiler?.fetchArtifactBlobUrl !== 'function') return;

  void pagesService.compiler
    .fetchArtifactBlobUrl(artifactPageId, 'output.pdf', { isPageScoped: true })
    .then((localBlobUrl) => {
      if (!localBlobUrl) return;
      if (getIsCompiling()) {
        revokeRemoteBlobSafely(localBlobUrl);
        return;
      }
      applyResolvedRemoteArtifact({
        spaceId: msg.projectId,
        incomingTarget,
        pdfUrl: localBlobUrl,
        timestamp: msg.timestamp,
      });
    })
    .catch((_err) => {
      // Remote artifact fetch is best-effort for background tab sync
    });
}
