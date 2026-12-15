/**
 * useFilesTabController.ts
 *
 * State, queries, mutations, inline create/rename/delete handlers, upload wiring,
 * and flattened virtual-tree computations for FilesTab.
 */

import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { useExplorerFiles } from './useExplorerFiles';
import { useEditorInstance } from '@/features/editor/core/hooks/useEditorInstance';
import {
  createFileSchema,
  createFolderSchema,
  renameItemSchema,
  extractProjectId,
  type AssetInfo,
} from '@/features/editor/domain/types/core.types';
import {
  splitVirtualPath,
  normalizeVirtualPath,
  displayName,
} from '@/features/editor/domain/document/document-naming';
import { syncShallowUrlParams } from '@/features/editor/domain/constants/editor.constants';
import {
  usePageStore,
  useSettingsStore,
  useWorkspaceStore,
  editorCommandBus,
  resolveEditorScopeFromState,
} from '@/features/editor/core';
import { openWorkspaceTabWithSessionCleanup } from '@/features/editor/core/coordinator/workspace-file-index';
import { navigationCoordinator } from '@/features/editor/core/navigation';
import {
  pageQuery,
  filesQuery,
  invalidateFileTreeQueries,
} from '@/features/editor/core/queries/document.queries';
import { usePageActions } from '@/features/editor/core/queries/usePageActions';
import type { EditorFileNode } from '@/features/editor/domain/types/file-node.types';
import { useFileUpload } from './useFileUpload';
import { useFileTree } from './useFileTree';
import { flattenVisibleTree, findAncestorFolderPaths } from '../model/document-tree';
import {
  VALID_MAIN_TEX_EXT_REGEX,
  sanitizeTitle,
  resolveExplorerItemById,
  sortTreeNodes,
  type FileSortBy,
  type FileSortDirection,
} from '../model/explorer-tree.utils';
import { useFileExplorerActions } from './useFileExplorerActions';
import type { AddFilesTab } from '../model/add-files.types';

export type { FileSortBy, FileSortDirection };

export function useFilesTabController() {
  const { pageId, projectId: routeProjectId } = useParams<{ pageId?: string; projectId?: string }>();
  const searchParams = useSearchParams();
  const fileParam = searchParams.get('file');
  const setSearchParams = useCallback((newParams: Record<string, string>) => {
    syncShallowUrlParams(newParams);
  }, []);

  const storeCurrentPage = usePageStore((s) => s.currentPage);
  const currentPageTitle = usePageStore((s) => s.currentPage?.title);
  const storeRootPageId = usePageStore(
    (s) => resolveEditorScopeFromState(s, { pageId, projectId: routeProjectId }).rootPageId,
  );
  const storeProjectId = usePageStore(
    (s) => resolveEditorScopeFromState(s, { pageId, projectId: routeProjectId }).projectId,
  );
  const activeFileId = usePageStore((s) => s.activeFilePage?.id);
  const activeFileTitle = usePageStore((s) => s.activeFilePage?.title);
  const setSelectedAsset = usePageStore((s) => s.setSelectedAsset);
  const setMainDocument = usePageStore((s) => s.setMainDocument);
  const configuredMainFile = usePageStore((s) => s.mainFilePath);
  const storeRootDocId = usePageStore((s) => s.rootDocId);
  const openTab = useWorkspaceStore((s) => s.openTab);

  const parentPageId: string | null = pageId || storeRootPageId || null;

  const { data: queriedParentPage } = useQuery({
    ...pageQuery(parentPageId ?? ''),
    enabled: Boolean(parentPageId && !storeCurrentPage),
  });
  const parentPage = queriedParentPage ?? storeCurrentPage;
  const projectId = routeProjectId || extractProjectId(parentPage) || storeProjectId || '';

  const activeTabId = useWorkspaceStore(
    (s) =>
      (parentPageId ? s.activeByProject[parentPageId] : null) ||
      (projectId ? s.activeByProject[projectId] : null) ||
      null,
  );
  const { engine } = useEditorInstance();

  const [isFileTreeOpen, setIsFileTreeOpen] = useState(true);
  const [isAddFilesModalOpen, setIsAddFilesModalOpen] = useState(false);
  const [isDeletedFilesOpen, setIsDeletedFilesOpen] = useState(false);
  const [addFilesTab, setAddFilesTab] = useState<AddFilesTab>('upload');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [fileFilter, setFileFilter] = useState('');
  const [isCreatingFile, setIsCreatingFile] = useState(false);
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);
  const [createParentFolderPath, setCreateParentFolderPath] = useState<string | null>(null);
  const [newFileName, setNewFileName] = useState('');
  const [newFolderName, setNewFolderName] = useState('');
  const [fileToDelete, setFileToDelete] = useState<{
    id: string;
    title: string;
    isFolder?: boolean;
  } | null>(null);

  const rawMainFile =
    parentPage && 'mainFile' in parentPage ? parentPage.mainFile : undefined;
  const mainFileId =
    storeRootDocId ||
    (rawMainFile && typeof rawMainFile === 'object'
      ? rawMainFile.id
      : (rawMainFile ?? null));

  const {
    data: files,
    isLoading,
    isError: isFilesError,
    error: filesError,
  } = useQuery({ ...filesQuery(parentPageId ?? ''), enabled: !!parentPageId });

  const { createFile: createFileMutation, setMainFile: setMainFileMutation, deletePage: deletePageMutation, updateContent: updateContentMutation } = usePageActions();
  const { items: projectFiles, isLoading: projectFilesLoading, uploadFile, createFolder, moveItem } = useExplorerFiles(parentPageId || null, undefined, projectId || null);
  const queryClient = useQueryClient();
  const moveItemMutate = moveItem.mutate;
  const handleMoveItem = useCallback(async (itemId: string, targetFolderId: string | null) => {
    moveItemMutate({ itemId, targetFolderId });
  }, [moveItemMutate]);

  useEffect(() => {
    return editorCommandBus.subscribe('filetree:updated', () => {
      invalidateFileTreeQueries(queryClient, { parentPageId, includeRootDoc: true, includeProjects: false });
    });
  }, [queryClient, parentPageId]);

  const { downloadTex, copyTexCommand, insertAsset, handleRenameSubmit, isRenamePending } =
    useFileExplorerActions({ projectId, parentPageId, engine });

  const uploadState = useFileUpload({
    parentPageId, projectId, parentPage, files, projectFiles,
    createFileMutation, uploadFile, updateContentMutation, setSearchParams,
  });

  const { treeItems, displayTree, toggleFolder, expandPaths, isFolderExpanded } = useFileTree({
    projectFiles, files, parentPage, projectId, parentPageId, mainFileId, configuredMainFile, fileFilter,
  });

  const handleOpenPreview = useCallback(
    (item: EditorFileNode) => {
      const assetTabId = item.id.startsWith('asset:') ? item.id : `asset:${item.id}`;
      const fullAssetPath = normalizeVirtualPath(item.path || item.filename) || item.filename;
      const asset: AssetInfo = { id: item.id, filename: item.filename, url: item.url, mimeType: item.mimeType, size: item.size };
      setSelectedAsset(asset);
      const isPreviewMode = useSettingsStore.getState().previewEditorTabs;
      if (parentPageId) {
        openWorkspaceTabWithSessionCleanup(
          parentPageId,
          { id: assetTabId, title: item.filename, path: fullAssetPath, isDirty: false, isPreview: isPreviewMode, isPinned: !isPreviewMode },
          openTab,
        );
      }
      setSearchParams({ file: assetTabId });
    },
    [parentPageId, openTab, setSearchParams, setSelectedAsset],
  );

  const handleFileClick = useCallback(
    (fileId: string, title: string) => {
      const layoutStore = useWorkspaceStore.getState();
      if (layoutStore.editorSplitMode !== 'none' && layoutStore.activeEditorPane === 'secondary') {
        if (parentPageId) layoutStore.setSecondaryActiveTab(parentPageId, fileId);
        layoutStore.pinTabForFile(fileId);
        layoutStore.setSecondaryFileId(fileId);
        return;
      }

      const isTargetMain =
        fileId === pageId ||
        fileId === parentPageId ||
        fileId === mainFileId ||
        (configuredMainFile &&
          (title.toLowerCase() === configuredMainFile.toLowerCase() ||
            displayName(title).toLowerCase() === configuredMainFile.toLowerCase()));
      const activePageKey = parentPageId || pageId;
      const currentActive =
        (activePageKey ? layoutStore.activeByProject[activePageKey] : null) ?? fileParam;
      if ((isTargetMain && !currentActive) || fileId === currentActive) return;

      navigationCoordinator.openDocument({
        fileId,
        title,
        path: title,
        preview: useSettingsStore.getState().previewEditorTabs,
      });
    },
    [fileParam, pageId, parentPageId, mainFileId, configuredMainFile],
  );

  const handleFileDoubleClick = useCallback(
    (fileId: string, title: string) => {
      const layoutStore = useWorkspaceStore.getState();
      if (layoutStore.editorSplitMode !== 'none' && layoutStore.activeEditorPane === 'secondary') {
        if (parentPageId) layoutStore.setSecondaryActiveTab(parentPageId, fileId);
        layoutStore.pinTabForFile(fileId);
        layoutStore.setSecondaryFileId(fileId);
        return;
      }
      navigationCoordinator.openDocument({ fileId, title, path: title, preview: false });
      if (parentPageId) layoutStore.pinTab(parentPageId, fileId);
    },
    [parentPageId],
  );

  const handleStartCreateFolder = useCallback((initialPrefix = '') => {
    const cleanParent = normalizeVirtualPath(initialPrefix);
    setIsCreatingFile(false);
    setNewFileName('');
    setIsCreatingFolder(true);
    setNewFolderName('');
    setCreateParentFolderPath(cleanParent || null);
  }, []);

  const handleCancelCreate = useCallback(() => {
    setIsCreatingFile(false);
    setNewFileName('');
    setCreateParentFolderPath(null);
  }, []);

  const handleCancelCreateFolder = useCallback(() => {
    setIsCreatingFolder(false);
    setNewFolderName('');
    setCreateParentFolderPath(null);
  }, []);

  const handleStartCreateFile = useCallback((initialPrefix = '') => {
    const cleanParent = normalizeVirtualPath(initialPrefix);
    setIsFileTreeOpen(true);
    setIsCreatingFolder(false);
    setNewFolderName('');
    setCreateParentFolderPath(cleanParent || null);
    setNewFileName('');
    setIsCreatingFile(true);
  }, []);

  const handleOpenFileModal = useCallback(() => {
    handleStartCreateFile('');
  }, [handleStartCreateFile]);

  const handleOpenUploadModal = useCallback(() => {
    setAddFilesTab('upload');
    setIsAddFilesModalOpen(true);
  }, []);

  useEffect(() => {
    return editorCommandBus.subscribe('dialog:open', (cmd) => {
      if (cmd.dialog === 'add-files') {
        setIsFileTreeOpen(true);
        const tab = cmd.payload?.initialTab;
        if (tab === 'upload' || tab === 'upload-folder' || tab === 'url' || tab === 'project') {
          setAddFilesTab(tab);
        } else {
          setAddFilesTab('upload');
        }
        setIsAddFilesModalOpen(true);
      } else if (cmd.dialog === 'deleted-files') {
        setIsFileTreeOpen(true);
        setIsDeletedFilesOpen(true);
      } else if (cmd.dialog === 'new-file') {
        handleStartCreateFile('');
      } else if (cmd.dialog === 'new-folder') {
        setIsFileTreeOpen(true);
        handleStartCreateFolder();
      } else if (cmd.dialog === 'upload-file') {
        setIsFileTreeOpen(true);
        setAddFilesTab('upload');
        setIsAddFilesModalOpen(true);
      }
    });
  }, [handleStartCreateFile, handleStartCreateFolder]);

  const handleCreateFile = useCallback(() => {
    const rawLeaf = normalizeVirtualPath(sanitizeTitle(newFileName));
    const fullTitle =
      createParentFolderPath && rawLeaf && !rawLeaf.startsWith(`${createParentFolderPath}/`)
        ? `${createParentFolderPath}/${rawLeaf}`
        : rawLeaf;
    const parsed = createFileSchema.safeParse({ title: fullTitle });
    if (!parentPageId || !parsed.success) return;
    createFileMutation.mutate(
      { parentPageId, title: parsed.data.title },
      {
        onSuccess: (file: { id: string }) => {
          handleCancelCreate();
          navigationCoordinator.openDocument({
            fileId: file.id,
            title: parsed.data.title,
            content: '',
          });
        },
      },
    );
  }, [newFileName, createParentFolderPath, parentPageId, createFileMutation, handleCancelCreate]);

  const handleCreateFolder = useCallback(() => {
    const rawLeaf = normalizeVirtualPath(newFolderName);
    const fullFolderName =
      createParentFolderPath && rawLeaf && !rawLeaf.startsWith(`${createParentFolderPath}/`)
        ? `${createParentFolderPath}/${rawLeaf}`
        : rawLeaf;
    const parsed = createFolderSchema.safeParse({ name: fullFolderName });
    if (!parentPageId || !parsed.success) return;
    createFolder.mutate(
      { name: parsed.data.name, projectId: projectId || parentPageId, pageId: parentPageId },
      { onSuccess: handleCancelCreateFolder },
    );
  }, [newFolderName, createParentFolderPath, parentPageId, projectId, createFolder, handleCancelCreateFolder]);

  const handleStartRename = useCallback(
    (file: { id: string; title: string; isFolder?: boolean }) => {
      setRenamingId(file.id);
      const { leafName } = splitVirtualPath(file.title);
      setRenameValue(leafName || file.title);
    },
    [],
  );

  const renameStateRef = useRef({
    renameValue,
    files,
    projectFiles,
    parentPage,
    parentPageId,
    mainFileId,
  });
  useEffect(() => {
    renameStateRef.current = {
      renameValue,
      files,
      projectFiles,
      parentPage,
      parentPageId,
      mainFileId,
    };
  }, [renameValue, files, projectFiles, parentPage, parentPageId, mainFileId]);

  const handleCommitRename = useCallback(
    (fileId: string) => {
      const snap = renameStateRef.current;
      const title = sanitizeTitle(snap.renameValue);
      const parsed = renameItemSchema.safeParse({ name: title });
      if (!parsed.success) {
        setRenamingId(null);
        return;
      }
      const existing = resolveExplorerItemById(
        fileId,
        snap.files,
        snap.projectFiles,
        snap.parentPage,
        snap.parentPageId,
        snap.mainFileId,
      );
      void handleRenameSubmit(fileId, parsed.data.name, existing?.title ?? '').finally(() => {
        setRenamingId(null);
      });
    },
    [handleRenameSubmit],
  );

  const handleDelete = useCallback((fileId: string) => {
    const snap = renameStateRef.current;
    const target = resolveExplorerItemById(
      fileId,
      snap.files,
      snap.projectFiles,
      snap.parentPage,
      snap.parentPageId,
      snap.mainFileId,
    );
    setFileToDelete(target ?? { id: fileId, title: 'document.tex' });
  }, []);

  const handleConfirmDelete = useCallback(() => {
    if (!fileToDelete || !parentPageId) return;
    deletePageMutation.mutate(fileToDelete.id, { onSuccess: () => setFileToDelete(null) });
  }, [fileToDelete, parentPageId, deletePageMutation]);

  const handleSetMain = useCallback(
    (fileId: string) => {
      const snap = renameStateRef.current;
      if (!snap.parentPageId) return;
      const targetFile = resolveExplorerItemById(
        fileId,
        snap.files,
        snap.projectFiles,
        snap.parentPage,
        snap.parentPageId,
        snap.mainFileId,
      );
      const effectiveProjectId = projectId || snap.parentPageId;
      if (targetFile) {
        const cleanTitle = normalizeVirtualPath(targetFile.title) || 'main.tex';
        if (!VALID_MAIN_TEX_EXT_REGEX.test(cleanTitle)) return;
        const { mainFilePath: prevMainFilePath, rootDocId: prevRootDocId } =
          usePageStore.getState();
        const matchedNode = snap.projectFiles?.find(
          (pf) => pf.id === fileId || pf.docId === fileId || pf.fileId === fileId,
        );
        const nextRootDocId = matchedNode?.docId || fileId || targetFile.id || prevRootDocId;
        setMainDocument({ rootDocId: nextRootDocId, mainFilePath: cleanTitle });
        setMainFileMutation.mutate(
          { pageId: snap.parentPageId, fileId, projectId: effectiveProjectId },
          {
            onError: () =>
              setMainDocument({ rootDocId: prevRootDocId, mainFilePath: prevMainFilePath }),
          },
        );
        return;
      }
      setMainFileMutation.mutate({ pageId: snap.parentPageId, fileId, projectId: effectiveProjectId });
    },
    [setMainDocument, projectId, setMainFileMutation],
  );

  const effectiveActiveId = activeTabId || activeFileId || fileParam || pageId || null;
  const lastRevealedTargetRef = useRef<string | null>(null);

  useEffect(() => {
    if (!effectiveActiveId || treeItems.length === 0) return;
    if (lastRevealedTargetRef.current === effectiveActiveId) return;
    lastRevealedTargetRef.current = effectiveActiveId;
    const ancestors = findAncestorFolderPaths(treeItems, effectiveActiveId);
    if (ancestors.length > 0) expandPaths(ancestors);
  }, [effectiveActiveId, treeItems, expandPaths]);

  const [sortBy, setSortBy] = useState<FileSortBy>('name');
  const [sortDirection, setSortDirection] = useState<FileSortDirection>('asc');

  const handleSortChange = useCallback(
    (by: FileSortBy) => {
      if (sortBy === by) setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
      else {
        setSortBy(by);
        setSortDirection('asc');
      }
    },
    [sortBy],
  );

  const sortedDisplayTree = useMemo(
    () => sortTreeNodes(displayTree, sortBy, sortDirection),
    [displayTree, sortBy, sortDirection],
  );

  const flattenedTree = useMemo(() => {
    const base = flattenVisibleTree(sortedDisplayTree, isFolderExpanded);
    if ((isCreatingFile || isCreatingFolder) && createParentFolderPath) {
      const parentIdx = base.findIndex(
        (item) =>
          item.node.type === 'folder' &&
          normalizeVirtualPath(item.node.fullPath || item.node.path || item.node.name) ===
            createParentFolderPath,
      );
      if (parentIdx !== -1) {
        const next = [...base];
        next.splice(parentIdx + 1, 0, {
          node: {
            type: 'file',
            id: '__inline_tree_create__',
            title: '__inline_tree_create__',
            displayLabel: '',
            kind: 'tex',
          },
          depth: base[parentIdx].depth + 1,
          inlineCreateKind: isCreatingFile ? 'file' : 'folder',
        });
        return next;
      }
    }
    return base;
  }, [sortedDisplayTree, isFolderExpanded, isCreatingFile, isCreatingFolder, createParentFolderPath]);

  const inlineCreateFlatIndex = useMemo(
    () => flattenedTree.findIndex((item) => item.inlineCreateKind !== undefined),
    [flattenedTree],
  );

  const activeFlatIndex = useMemo(() => {
    if (!effectiveActiveId) return -1;
    const stripped = effectiveActiveId.startsWith('asset:')
      ? effectiveActiveId.slice('asset:'.length)
      : effectiveActiveId;
    return flattenedTree.findIndex(
      (item) =>
        !item.inlineCreateKind &&
        item.node.type === 'file' &&
        (item.node.id === effectiveActiveId ||
          item.node.id === stripped ||
          item.node.fileId === stripped ||
          item.node.docId === stripped ||
          item.node.title === effectiveActiveId ||
          (effectiveActiveId === pageId && Boolean(item.node.isRootDoc))),
    );
  }, [flattenedTree, effectiveActiveId, pageId]);

  const activeOutlineFileName = activeFileTitle
    ? displayName(activeFileTitle)
    : currentPageTitle
      ? displayName(currentPageTitle)
      : null;

  return useMemo(
    () => ({
      pageId, parentPageId, projectId, activeTabId, activeFileId, fileParam,
      configuredMainFile, activeOutlineFileName, isFileTreeOpen, setIsFileTreeOpen,
      isAddFilesModalOpen, setIsAddFilesModalOpen, isDeletedFilesOpen, setIsDeletedFilesOpen,
      addFilesTab, renamingId, setRenamingId,
      renameValue, setRenameValue, fileFilter, setFileFilter, isCreatingFile, setIsCreatingFile,
      isCreatingFolder, setIsCreatingFolder, setCreateParentFolderPath, newFileName, setNewFileName,
      newFolderName, setNewFolderName, fileToDelete, setFileToDelete, isLoading, isFilesError,
      filesError, projectFilesLoading, isCreateFilePending: createFileMutation.isPending,
      isCreateFolderPending: createFolder.isPending, isDeletePending: deletePageMutation.isPending,
      treeItems, displayTree: sortedDisplayTree, sortBy, sortDirection, handleSortChange,
      toggleFolder, expandPaths, isFolderExpanded, flattenedTree, inlineCreateFlatIndex,
      activeFlatIndex, downloadTex, copyTexCommand, insertAsset, isRenamePending, handleMoveItem,
      handleOpenPreview, handleFileClick, handleFileDoubleClick, handleStartCreateFolder,
      handleCancelCreate, handleCancelCreateFolder, handleOpenFileModal, handleOpenUploadModal,
      handleCreateFile, handleCreateFolder, handleStartRename, handleCommitRename, handleDelete,
      handleConfirmDelete, handleSetMain, ...uploadState,
    }),
    [
      pageId, parentPageId, projectId, activeTabId, activeFileId, fileParam,
      configuredMainFile, activeOutlineFileName, isFileTreeOpen, isAddFilesModalOpen,
      isDeletedFilesOpen, addFilesTab,
      renamingId, renameValue, fileFilter, isCreatingFile, isCreatingFolder, newFileName,
      newFolderName, fileToDelete, isLoading, isFilesError, filesError, projectFilesLoading,
      createFileMutation.isPending, createFolder.isPending, deletePageMutation.isPending,
      treeItems, sortedDisplayTree, sortBy, sortDirection, handleSortChange, toggleFolder,
      expandPaths, isFolderExpanded, flattenedTree, inlineCreateFlatIndex, activeFlatIndex,
      downloadTex, copyTexCommand, insertAsset, isRenamePending, handleMoveItem, handleOpenPreview,
      handleFileClick, handleFileDoubleClick, handleStartCreateFolder, handleCancelCreate,
      handleCancelCreateFolder, handleOpenFileModal, handleOpenUploadModal, handleCreateFile,
      handleCreateFolder, handleStartRename, handleCommitRename, handleDelete, handleConfirmDelete,
      handleSetMain, uploadState,
    ],
  );
}
