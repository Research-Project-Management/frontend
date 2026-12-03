/**
 * compilation-snapshot.ts
 *
 * In-Memory Consistent Project Compilation Snapshot Domain Model (Pure Domain Layer).
 * Location: `features/editor/domain/document/compilation-snapshot.ts`
 *
 * Architecture & GoF Virtual Proxy:
 * - Stores each file's text strictly ONCE in `canonicalFilesByPath: Record<string, string>`
 *   (`fileCount = Object.keys(canonicalFilesByPath).length = F`) alongside `idToPath`.
 * - Wraps `files` in a lightweight ES `Proxy` so `files[path]` and `files[fileId]` both resolve
 *   in O(1), while `Object.keys`, `Object.entries`, and `JSON.stringify` enumerate ONLY
 *   `canonicalFilesByPath` (1x memory and 1x network payload bytes, zero UUID duplication).
 * - Pure Domain logic: zero dependencies on UI stores, command bus, or coordinators.
 */

import { normalizeLatexPath } from '@/features/editor/domain/latex/dependency-graph';
import { extractDocumentContentString } from '../types/core.types';

export interface ProjectCompilationSnapshot {
  revisionId: string;
  timestamp: number;
  mainFile: string;
  source?: string;
  files: Record<string, string>;
  dirtyFileIds: string[];
  fileCount: number;
}

type SnapshotContentValue =
  | string
  | { source?: string; text?: string; content?: string }
  | null
  | undefined
  | unknown;

export interface SnapshotProjectFile {
  id: string;
  title?: string;
  name?: string;
  path?: string;
  content?: SnapshotContentValue;
}

interface SnapshotLRUModel {
  fileId: string;
  filePath?: string;
  content: string;
  isDirty?: boolean;
}

interface SnapshotDirtyItem {
  fileId: string;
  filePath?: string;
  content: string;
}

interface SnapshotActiveDoc {
  id?: string;
  title?: string | null;
  name?: string | null;
  path?: string | null;
  content?: SnapshotContentValue;
}

export interface AssembleSnapshotParams {
  baseFiles?: SnapshotProjectFile[];
  lruModels?: SnapshotLRUModel[];
  dirtyFiles?: SnapshotDirtyItem[];
  /** Live CodeMirror engine buffers for all mounted panes (primary + secondary split-pane). */
  liveEngineBuffers?: SnapshotDirtyItem[];
  currentPage?: SnapshotActiveDoc | null;
  activeDoc?: SnapshotActiveDoc | null;
  activeContent?: string | null;
  rootFileId?: string;
  resolvedMainFile?: string;
  /** Optional explicit fileId -> path/title map (e.g. from the page store). */
  filePathsById?: Record<string, string>;
}

const hasOwn = (obj: object, key: PropertyKey): boolean =>
  Object.prototype.hasOwnProperty.call(obj, key);

/**
 * GoF Virtual Proxy over `canonicalFilesByPath`: resolves both canonical paths and `fileId`
 * aliases in O(1) while enumerating/serializing (`ownKeys`, `JSON.stringify`, `Object.entries`)
 * strictly the 1x canonical path keys.
 */
function createCanonicalFilesProxy(
  canonicalFilesByPath: Record<string, string>,
  idToPath: Record<string, string>,
): Record<string, string> {
  return new Proxy(canonicalFilesByPath, {
    get(target, prop, receiver) {
      if (typeof prop === 'string') {
        if (hasOwn(target, prop)) return target[prop];
        const mappedPath = idToPath[prop];
        if (mappedPath !== undefined && hasOwn(target, mappedPath)) {
          return target[mappedPath];
        }
      }
      return Reflect.get(target, prop, receiver);
    },
    has(target, prop) {
      if (typeof prop === 'string') {
        if (hasOwn(target, prop)) return true;
        const mappedPath = idToPath[prop];
        if (mappedPath !== undefined && hasOwn(target, mappedPath)) return true;
      }
      return Reflect.has(target, prop);
    },
    set(target, prop, value: string) {
      if (typeof prop === 'string') {
        const mappedPath = idToPath[prop];
        if (mappedPath !== undefined && !hasOwn(target, prop)) {
          target[mappedPath] = value;
          return true;
        }
        target[prop] = value;
        return true;
      }
      return Reflect.set(target, prop, value);
    },
    ownKeys(target) {
      return Reflect.ownKeys(target);
    },
    getOwnPropertyDescriptor(target, prop) {
      return Reflect.getOwnPropertyDescriptor(target, prop);
    },
  });
}

function buildFilePathIndex(params: AssembleSnapshotParams): Map<string, string> {
  const index = new Map<string, string>();
  const add = (id: string | null | undefined, path: string | null | undefined) => {
    if (!id || !path || path === id) return;
    if (!index.has(id)) index.set(id, path);
  };
  if (params.filePathsById) {
    for (const [id, path] of Object.entries(params.filePathsById)) add(id, path);
  }
  for (const file of params.baseFiles ?? []) add(file.id, file.path || file.title || file.name);
  add(params.currentPage?.id, params.currentPage?.path || params.currentPage?.title || params.currentPage?.name);
  add(params.activeDoc?.id, params.activeDoc?.path || params.activeDoc?.title || params.activeDoc?.name);
  return index;
}

function resolveSnapshotFilePath(
  fileId: string | null | undefined,
  explicitPath: string | null | undefined,
  pathIndex: Map<string, string>,
  fallbackPath = 'main.tex',
): string {
  const candidate =
    (explicitPath && explicitPath !== fileId ? explicitPath : null) ||
    (fileId ? pathIndex.get(fileId) : null) ||
    explicitPath ||
    fallbackPath;
  return normalizeLatexPath(candidate);
}

/**
 * Pure function that merges base project files, LRU in-memory buffers, dirty edits,
 * and live editor buffers into a 1x canonical compilation snapshot.
 */
export function assembleCompilationSnapshot(params: AssembleSnapshotParams): ProjectCompilationSnapshot {
  const timestamp = Date.now();
  const canonicalFilesByPath: Record<string, string> = {};
  const idToPath: Record<string, string> = Object.create(null) as Record<string, string>;
  const dirtyFileIdsSet = new Set<string>();
  const pathIndex = buildFilePathIndex(params);

  const putCanonical = (canonicalPath: string, content: string, fileId?: string | null) => {
    canonicalFilesByPath[canonicalPath] = content;
    if (fileId && fileId !== canonicalPath) {
      idToPath[fileId] = canonicalPath;
    }
  };

  // 1. Base project files (skip unloaded null/undefined stubs; preserve legitimately empty "")
  if (params.baseFiles && params.baseFiles.length > 0) {
    for (const file of params.baseFiles) {
      if (file.content === undefined || file.content === null) continue;
      const content = extractDocumentContentString(file.content);
      const path = resolveSnapshotFilePath(file.id, file.path || file.title || file.name, pathIndex);
      putCanonical(path, content, file.id);
    }
  }

  // 2. Current page fallback if baseFiles yielded zero entries
  if (Object.keys(canonicalFilesByPath).length === 0 && params.currentPage) {
    const fallbackPath = resolveSnapshotFilePath(
      params.currentPage.id,
      params.currentPage.path || params.currentPage.title || params.currentPage.name,
      pathIndex,
    );
    const content = extractDocumentContentString(params.currentPage.content);
    putCanonical(fallbackPath, content, params.currentPage.id);
  }

  // 3. Overlay LRU cache models (in-memory buffers for recently edited tabs)
  if (params.lruModels && params.lruModels.length > 0) {
    for (const model of params.lruModels) {
      if (typeof model.content === 'string') {
        const path = resolveSnapshotFilePath(model.fileId, model.filePath, pathIndex);
        putCanonical(path, model.content, model.fileId);
        if (model.isDirty) dirtyFileIdsSet.add(model.fileId);
      }
    }
  }

  // 4. Overlay explicit dirty files
  if (params.dirtyFiles && params.dirtyFiles.length > 0) {
    for (const dirty of params.dirtyFiles) {
      dirtyFileIdsSet.add(dirty.fileId);
      const explicitDirtyPath =
        dirty.filePath && dirty.filePath !== dirty.fileId ? dirty.filePath : null;
      const mappedPath = explicitDirtyPath || pathIndex.get(dirty.fileId) || idToPath[dirty.fileId];
      if (mappedPath) {
        putCanonical(normalizeLatexPath(mappedPath), dirty.content, dirty.fileId);
      } else if (
        params.activeDoc &&
        dirty.fileId === params.activeDoc.id &&
        (params.activeDoc.path || params.activeDoc.title || params.activeDoc.name)
      ) {
        const normPath = resolveSnapshotFilePath(
          params.activeDoc.id,
          params.activeDoc.path || params.activeDoc.title || params.activeDoc.name,
          pathIndex,
        );
        putCanonical(normPath, dirty.content, dirty.fileId);
      }
    }
  }

  // 4b. Overlay mounted CodeMirror engine buffers (primary + secondary split-pane)
  if (params.liveEngineBuffers && params.liveEngineBuffers.length > 0) {
    for (const liveBuf of params.liveEngineBuffers) {
      if (typeof liveBuf.content !== 'string') continue;
      const explicitBufPath =
        liveBuf.filePath && liveBuf.filePath !== liveBuf.fileId ? liveBuf.filePath : null;
      const mappedPath = explicitBufPath || pathIndex.get(liveBuf.fileId) || idToPath[liveBuf.fileId];
      if (mappedPath) {
        putCanonical(normalizeLatexPath(mappedPath), liveBuf.content, liveBuf.fileId);
      } else {
        putCanonical(liveBuf.fileId, liveBuf.content, liveBuf.fileId);
      }
    }
  }

  // 5. Overlay active editor buffer (highest priority — live keystrokes)
  let activeFilePath = 'main.tex';
  if (params.activeDoc) {
    activeFilePath = resolveSnapshotFilePath(
      params.activeDoc.id,
      params.activeDoc.path || params.activeDoc.title || params.activeDoc.name,
      pathIndex,
    );
    const liveText =
      typeof params.activeContent === 'string'
        ? params.activeContent
        : extractDocumentContentString(params.activeDoc.content);
    putCanonical(activeFilePath, liveText, params.activeDoc.id);
  } else if (typeof params.activeContent === 'string') {
    putCanonical(activeFilePath, params.activeContent);
  }

  const mainFile = normalizeLatexPath(params.resolvedMainFile || activeFilePath || 'main.tex');
  const filesProxy = createCanonicalFilesProxy(canonicalFilesByPath, idToPath);
  const source = filesProxy[mainFile] ?? filesProxy[activeFilePath] ?? '';
  const dirtyFileIds = Array.from(dirtyFileIdsSet);
  const fileCount = Object.keys(canonicalFilesByPath).length;
  const revisionId = `snap_${timestamp}_${dirtyFileIds.length}`;

  return {
    revisionId,
    timestamp,
    mainFile,
    source,
    files: filesProxy,
    dirtyFileIds,
    fileCount,
  };
}
