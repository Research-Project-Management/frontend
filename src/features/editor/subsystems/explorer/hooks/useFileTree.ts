'use client';

/**
 * useFileTree.ts
 *
 * Dedicated stateful hook for hierarchical file tree computation & folder expansion:
 * - Memoized tree compilation avoiding re-runs during keystrokes
 * - Folder expansion toggle and search filter auto-expansion
 * - Crash-resilient persistence via localStorage per project
 * - expandAll / collapseAll support
 */

import { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import {
  buildFileTree,
  filterFileTree,
  type FileTreeNode,
  type BuildFileTreeParams,
} from '../model/document-tree';
import { useSettingsStore } from '@/features/editor/core/store/settings.store';
import { usePageStore } from '@/features/editor/core/store/editor.store';
import { editorCommandBus } from '@/features/editor/core/bus/command-bus';
import { rewritePathPrefix, normalizeVirtualPath } from '@/features/editor/domain/document/document-naming';
import { EDITOR_STORAGE_KEYS } from '@/features/editor/domain/constants/editor.constants';

export interface UseFileTreeParams extends BuildFileTreeParams {
  fileFilter?: string;
}

const STORAGE_KEY_PREFIX = EDITOR_STORAGE_KEYS.EXPANDED_FOLDERS_PREFIX;

export function isFolderOpen(
  openFolders: ReadonlySet<string>,
  node: { id: string; name: string; fullPath?: string; path?: string },
): boolean {
  const folderKey = normalizeVirtualPath(node.fullPath || node.path || node.name) || node.name;
  return (
    openFolders.has(folderKey) ||
    openFolders.has(`folder:${folderKey}`) ||
    openFolders.has(node.id)
  );
}

function loadExpandedFolders(key: string): Set<string> {
  if (typeof window === 'undefined') {
    return new Set<string>();
  }
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(key);
  } catch (_err) {
    // Ignore storage access errors in restricted browsing contexts
    return new Set<string>();
  }
  if (!raw) {
    return new Set<string>();
  }
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(raw);
  } catch (_err) {
    // Ignore malformed JSON persisted in localStorage
    return new Set<string>();
  }
  return Array.isArray(parsed) ? new Set(parsed) : new Set<string>();
}

export function useFileTree({
  projectFiles,
  files,
  parentPage,
  projectId,
  parentPageId,
  mainFileId,
  configuredMainFile,
  fileFilter = '',
}: UseFileTreeParams) {
  const storeMainFilePath = usePageStore((s) => s.mainFilePath);
  const mainBibFile = useSettingsStore((s) => s.mainBibFile);

  const storageKey = useMemo(() => {
    const treeKey = parentPageId || parentPage?.id || projectId || 'default';
    return `${STORAGE_KEY_PREFIX}${treeKey}`;
  }, [parentPageId, parentPage?.id, projectId]);

  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(() =>
    loadExpandedFolders(storageKey),
  );
  const prevStorageKeyRef = useRef(storageKey);

  // Re-hydrate when project/page scope changes, and debounce-persist when expandedFolders changes
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    if (prevStorageKeyRef.current !== storageKey) {
      prevStorageKeyRef.current = storageKey;
      setExpandedFolders(loadExpandedFolders(storageKey));
      return undefined;
    }
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(storageKey, JSON.stringify(Array.from(expandedFolders)));
      } catch (_err) {
        // Ignore storage quota or privacy-mode errors
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [storageKey, expandedFolders]);

  // Keep expanded folder paths in sync when a folder is renamed or moved (locally or via remote Socket.IO)
  useEffect(() => {
    return editorCommandBus.subscribe('filetree:updated', (cmd) => {
      const payload = cmd.payload;
      if (!payload || typeof payload !== 'object') return;
      const action = 'action' in payload && typeof payload.action === 'string' ? payload.action : undefined;
      if (action !== 'rename' && action !== 'move') return;

      const oldName = 'oldName' in payload && typeof payload.oldName === 'string' ? payload.oldName : '';
      const newName = 'newName' in payload && typeof payload.newName === 'string' ? payload.newName : '';
      const rawNode = 'node' in payload && payload.node && typeof payload.node === 'object' ? payload.node : null;
      const nodePath = rawNode && 'path' in rawNode && typeof rawNode.path === 'string' ? rawNode.path : '';
      const nodeName = rawNode && 'name' in rawNode && typeof rawNode.name === 'string' ? rawNode.name : '';
      const nodeId = rawNode && 'id' in rawNode && typeof rawNode.id === 'string' ? rawNode.id : '';

      let rawOld = oldName;
      const rawNew = newName || nodePath || nodeName;
      if (!rawOld && nodeId) {
        const matched = projectFiles?.find(
          (pf) => pf.id === nodeId || pf.docId === nodeId,
        );
        rawOld = matched?.path || matched?.filename || '';
      }
      const oldClean = normalizeVirtualPath(rawOld);
      const newClean = normalizeVirtualPath(rawNew);
      if (!oldClean || !newClean || oldClean === newClean) return;
      setExpandedFolders((prev) => {
        let mutated = false;
        const next = new Set<string>();
        for (const key of prev) {
          if (key === oldClean) {
            next.add(newClean);
            mutated = true;
          } else {
            const rewritten = rewritePathPrefix(key, oldClean, newClean);
            if (rewritten !== null) {
              next.add(rewritten);
              mutated = true;
            } else {
              next.add(key);
            }
          }
        }
        return mutated ? next : prev;
      });
    });
  }, [projectFiles]);

  const effectiveConfiguredMainFile = configuredMainFile ?? storeMainFilePath;

  const treeItems = useMemo<FileTreeNode[]>(() => {
    return buildFileTree({
      projectFiles,
      files,
      parentPage,
      projectId,
      parentPageId,
      mainFileId,
      configuredMainFile: effectiveConfiguredMainFile,
      mainBibFile,
    });
  }, [
    projectFiles,
    files,
    parentPage,
    projectId,
    parentPageId,
    mainFileId,
    effectiveConfiguredMainFile,
    mainBibFile,
  ]);

  const displayTree = useMemo<FileTreeNode[]>(() => {
    return filterFileTree(treeItems, fileFilter);
  }, [treeItems, fileFilter]);

  const toggleFolder = useCallback((folderKey: string) => {
    const cleanKey =
      normalizeVirtualPath(
        folderKey.startsWith('folder:')
          ? folderKey.slice('folder:'.length)
          : folderKey,
      ) || folderKey;
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      const syntheticKey = `folder:${cleanKey}`;
      if (next.has(cleanKey) || next.has(folderKey) || next.has(syntheticKey)) {
        next.delete(cleanKey);
        next.delete(folderKey);
        next.delete(syntheticKey);
      } else {
        next.add(cleanKey);
      }
      return next;
    });
  }, []);

  const expandPaths = useCallback((folderPaths: string[]) => {
    if (!folderPaths || folderPaths.length === 0) return;
    setExpandedFolders((prev) => {
      let mutated = false;
      let next: Set<string> | null = null;
      for (const rawPath of folderPaths) {
        if (!rawPath) continue;
        const cleanKey =
          normalizeVirtualPath(
            rawPath.startsWith('folder:')
              ? rawPath.slice('folder:'.length)
              : rawPath,
          ) || rawPath;
        if (
          !prev.has(cleanKey) &&
          !prev.has(rawPath) &&
          !prev.has(`folder:${cleanKey}`)
        ) {
          if (!next) next = new Set(prev);
          next.add(cleanKey);
          mutated = true;
        }
      }
      return mutated && next ? next : prev;
    });
  }, []);

  const isFolderExpanded = useCallback(
    (node: { id: string; name: string; fullPath?: string; path?: string }): boolean => {
      if (fileFilter.trim()) return true;
      return isFolderOpen(expandedFolders, node);
    },
    [fileFilter, expandedFolders],
  );

  return {
    treeItems,
    displayTree,
    toggleFolder,
    expandPaths,
    isFolderExpanded,
  };
}
