'use client';

import { useState, useRef, useCallback, useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { logger } from '@/shared/lib/logger';
import { invalidateFileTreeQueries } from '@/features/editor/core/queries/document.queries';
import { editorCommandBus, resolveEditorScope } from '@/features/editor/core';
import { lruDocumentCache } from '@/features/editor/domain/document/lru-document-cache';
import { navigationCoordinator } from '@/features/editor/core/navigation';
import type { EditorStorageItem as StorageItem } from '@/features/editor/domain/types/storage-item.types';
import { TEX_EXTS, type PendingUploadItem as PendingItem } from '../ui/modals/UploadConflictDialog';
import { pagesService } from '@/features/editor/core/sdk';
import { extractProjectId } from '@/features/editor/domain/types/core.types';
import { normalizeVirtualPath, parseVirtualFolderId } from '@/features/editor/domain/document/document-naming';
import { extractDroppedFileItems } from '../ui/modals/directory-reader';

type CreateFileVars = {
  parentPageId: string;
  title: string;
  content?: string;
  skipInvalidation?: boolean;
  silent?: boolean;
};

type UploadFileVars = {
  file: File;
  projectId: string;
  pageId: string;
  parentId?: string;
  skipInvalidation?: boolean;
  silent?: boolean;
};

type MutationCallbacks = { onSuccess?: () => void; onSettled?: () => void };

export interface UseFileUploadOptions {
  parentPageId: string | null;
  projectId: string;
  parentPage: Parameters<typeof extractProjectId>[0];
  files: Array<{ id: string; title: string }> | undefined;
  projectFiles: StorageItem[] | undefined;
  createFileMutation: {
    mutate: (vars: CreateFileVars, opts?: MutationCallbacks) => void;
    mutateAsync: (vars: CreateFileVars) => Promise<{ id: string }>;
  };
  uploadFile: {
    mutate: (vars: UploadFileVars, opts?: MutationCallbacks) => void;
    mutateAsync: (vars: UploadFileVars) => Promise<unknown>;
  };
  updateContentMutation: {
    mutateAsync: (vars: { pageId: string; content: string }) => Promise<unknown>;
  };
  setSearchParams: (params: Record<string, string>) => void;
}

export function useFileUpload({
  parentPageId,
  projectId,
  parentPage,
  files,
  projectFiles,
  createFileMutation,
  uploadFile,
  updateContentMutation,
  setSearchParams,
}: UseFileUploadOptions) {
  const queryClient = useQueryClient();

  const combinedUploadRef = useRef<HTMLInputElement>(null);
  const folderUploadRef = useRef<HTMLInputElement>(null);
  const targetFolderIdRef = useRef<string | null>(null);
  const dragCounterRef = useRef(0);

  const [uploadingCount, setUploadingCount] = useState(0);
  const [uploadDialogOpen, setUploadDialogOpen] = useState(false);
  const [pendingUploads, setPendingUploads] = useState<PendingItem[]>([]);
  const [isDragging, setIsDragging] = useState(false);

  // Build a set of existing file relative paths for duplicate detection
  const existingNames = useMemo(() => {
    const names = new Set<string>();
    files?.forEach((f) => {
      const clean = normalizeVirtualPath(f.title);
      if (clean) names.add(clean);
    });
    projectFiles?.forEach((f) => {
      if (!f.isFolder) {
        const relPath = normalizeVirtualPath(f.path || f.filename || '');
        if (relPath) names.add(relPath);
      }
    });
    return names;
  }, [files, projectFiles]);

  /** Mark each item as duplicate or not; within-batch duplicates also flagged. */
  const markDuplicates = useCallback(
    (items: { file: File; name: string }[]): PendingItem[] => {
      const seen = new Set<string>();
      return items.map((item) => {
        const cleanName = normalizeVirtualPath(item.name);
        const isDup = existingNames.has(cleanName) || seen.has(cleanName);
        seen.add(cleanName);
        const isZip = cleanName.toLowerCase().endsWith('.zip');
        return {
          ...item,
          conflict: isDup ? 'duplicate' : 'none',
          unpackZip: isZip ? true : undefined,
        };
      });
    },
    [existingNames],
  );

  /** Auto-generate a unique suffix name: file.tex -> file_2.tex, file_3.tex ... */
  const autoSuffix = useCallback(
    (name: string, batchAllocatedNames?: Set<string>): string => {
      const lastSlash = name.lastIndexOf('/');
      const dot = name.lastIndexOf('.');
      const hasExt = dot > lastSlash + 1;
      const base = hasExt ? name.slice(0, dot) : name;
      const ext = hasExt ? name.slice(dot) : '';
      let n = 2;
      let candidate = `${base}_${n}${ext}`;
      while (
        existingNames.has(normalizeVirtualPath(candidate)) ||
        batchAllocatedNames?.has(normalizeVirtualPath(candidate))
      ) {
        n++;
        candidate = `${base}_${n}${ext}`;
      }
      batchAllocatedNames?.add(normalizeVirtualPath(candidate));
      return candidate;
    },
    [existingNames],
  );

  const handleUpload = () => combinedUploadRef.current?.click();
  const handleFolderUpload = () => folderUploadRef.current?.click();

  const handleAddFilesPick = useCallback(
    (items: { file: File; name: string }[]) => {
      setPendingUploads(markDuplicates(items));
      setUploadDialogOpen(true);
    },
    [markDuplicates],
  );

  const handleFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = '';
    const targetFolderId = targetFolderIdRef.current;
    targetFolderIdRef.current = null;
    if (!picked.length) return;
    if (targetFolderId) {
      handleUploadToFolder(picked, targetFolderId);
      return;
    }
    setPendingUploads(markDuplicates(picked.map((f) => ({ file: f, name: f.name }))));
    setUploadDialogOpen(true);
  };

  const handleFolderPicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (!picked.length) return;
    setPendingUploads(
      markDuplicates(
        picked.map((f) => ({
          file: f,
          name: (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name,
        })),
      ),
    );
    setUploadDialogOpen(true);
  };

  const handleDrop = useCallback(
    async (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      dragCounterRef.current = 0;
      setIsDragging(false);
      if (!parentPageId) return;

      const allItems = await extractDroppedFileItems(e.dataTransfer);
      if (allItems.length > 0) {
        setPendingUploads(markDuplicates(allItems));
        setUploadDialogOpen(true);
      }
    },
    [parentPageId, markDuplicates],
  );

  const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragCounterRef.current++;
    if (dragCounterRef.current === 1) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragCounterRef.current--;
    if (dragCounterRef.current === 0) setIsDragging(false);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
  };

  const handleUploadToFolder = (droppedFiles: File[], folderId: string) => {
    if (!parentPageId) return;
      if (droppedFiles.length === 0) {
        targetFolderIdRef.current = folderId;
        combinedUploadRef.current?.click();
        return;
      }

      let resolvedFolderPath = '';
      let resolvedFolderId: string | undefined = folderId;
      const virtualPath = parseVirtualFolderId(folderId);
      if (virtualPath !== null) {
        resolvedFolderPath = virtualPath;
        const matchingFolder = projectFiles?.find(
          (pf) =>
            pf.isFolder &&
            ((pf.path && normalizeVirtualPath(pf.path).toLowerCase() === resolvedFolderPath.toLowerCase()) ||
              pf.filename.toLowerCase() === resolvedFolderPath.toLowerCase()),
        );
        resolvedFolderId = matchingFolder?.id;
      } else {
        const folderItem = projectFiles?.find((pf) => pf.id === folderId);
        if (folderItem) {
          resolvedFolderPath = normalizeVirtualPath(folderItem.path || folderItem.filename || '');
        }
      }

      const checkedItems = markDuplicates(
        droppedFiles.map((file) => ({
          file,
          name: resolvedFolderPath ? `${resolvedFolderPath}/${file.name}` : file.name,
        })),
      );
      if (checkedItems.some((item) => item.conflict === 'duplicate')) {
        setPendingUploads(checkedItems);
        setUploadDialogOpen(true);
        return;
      }

      const scope = resolveEditorScope({
        projectId: extractProjectId(parentPage) || projectId,
        pageId: parentPageId,
      });
      const tabProjectId = scope.spaceId || extractProjectId(parentPage) || projectId || '';
      setUploadingCount((prev) => prev + droppedFiles.length);

      let batchRemaining = droppedFiles.length;
      let folderUploadedCount = 0;
      const settle = () => {
        batchRemaining = Math.max(0, batchRemaining - 1);
        setUploadingCount((prev) => Math.max(0, prev - 1));
        if (batchRemaining === 0 && parentPageId) {
          invalidateFileTreeQueries(queryClient, { parentPageId, includeDeleted: false });
          editorCommandBus.dispatch({ type: 'filetree:updated' });
          if (folderUploadedCount > 0) {
            toast.success(
              folderUploadedCount === 1
                ? 'Uploaded 1 file'
                : `Uploaded ${folderUploadedCount} files`,
              { id: 'workspace-upload' },
            );
          }
        }
      };

      droppedFiles.forEach((file) => {
        const ext = '.' + (file.name.split('.').pop() ?? '').toLowerCase();
        if (TEX_EXTS.has(ext)) {
          const reader = new FileReader();
          reader.onload = () => {
            const fullTitle = resolvedFolderPath ? `${resolvedFolderPath}/${file.name}` : file.name;
            const textContent = typeof reader.result === 'string' ? reader.result : '';
            createFileMutation.mutate(
              { parentPageId, title: fullTitle, content: textContent, skipInvalidation: true, silent: true },
              {
                onSuccess: () => {
                  folderUploadedCount++;
                },
                onSettled: settle,
              },
            );
          };
          reader.onerror = () => {
            logger.error('[useFileUpload] Failed to read dropped TeX file', reader.error);
            toast.error(`Failed to read "${file.name}"`, { id: `read-error-${file.name}` });
            settle();
          };
          reader.readAsText(file);
        } else {
          // Binary asset – pass full relative path so Backend FilestoreRepository.syncFileNode
          // materializes the folder chain atomically via NodePathVo.parse & ensurePrismaFolderChain
          const fileForUpload = resolvedFolderPath
            ? new File([file], `${resolvedFolderPath}/${file.name}`, { type: file.type })
            : file;
          uploadFile.mutate(
            {
              file: fileForUpload,
              projectId: tabProjectId,
              pageId: parentPageId,
              parentId: resolvedFolderId,
              skipInvalidation: true,
              silent: true,
            },
            {
              onSuccess: () => {
                folderUploadedCount++;
              },
              onSettled: settle,
            },
          );
        }
      });
  };

  const handleConfirmUpload = async () => {
    if (!parentPageId || !pendingUploads.length) return;
    if (pendingUploads.some((p) => p.conflict === 'duplicate' && !p.resolution)) return;
    setUploadDialogOpen(false);

    const batchAllocatedNames = new Set<string>();
    const resolved = pendingUploads.map((p) => {
      if (p.conflict === 'duplicate' && p.resolution === 'suffix') {
        return { ...p, name: autoSuffix(p.name, batchAllocatedNames) };
      }
      batchAllocatedNames.add(p.name.replace(/^\/+/, ''));
      return p;
    });

    const uploads = resolved;
    setPendingUploads([]);

    const zipUnpackItems = uploads.filter(
      (p: PendingItem) => p.name.toLowerCase().endsWith('.zip') && p.unpackZip !== false,
    );
    const nonZipUploads = uploads.filter(
      (p: PendingItem) => !p.name.toLowerCase().endsWith('.zip') || p.unpackZip === false,
    );

    const resolvedScope = resolveEditorScope({
      projectId: projectId || extractProjectId(parentPage),
      pageId: parentPageId,
    });
    const effectiveUploadSpaceId = resolvedScope.effectiveScopeId || projectId || parentPageId || '';

    if (zipUnpackItems.length > 0 && parentPageId) {
      void (async () => {
        const targetZipId = effectiveUploadSpaceId || parentPageId;

        for (const zipItem of zipUnpackItems) {
          try {
            toast.loading(`Unpacking ${zipItem.file.name}...`, { id: `zip-${zipItem.name}` });
            const importRes = await pagesService.export.importZip(
              targetZipId,
              zipItem.file,
              { pageId: parentPageId },
            );
            const totalImported =
              (importRes?.totalDocs ?? 0) + (importRes?.totalFiles ?? 0) ||
              importRes?.totalEntries ||
              0;
            toast.success(`Unpacked ${totalImported} files from ${zipItem.file.name}`, {
              id: `zip-${zipItem.name}`,
            });
          } catch (err: unknown) {
            logger.error('[useFileUpload] Failed to unpack zip', err);
            const errMsg = err instanceof Error && err.message ? err.message : 'Unknown error';
            toast.error(`Failed to unpack ${zipItem.file.name}: ${errMsg}`, {
              id: `zip-${zipItem.name}`,
            });
          }
        }
        invalidateFileTreeQueries(queryClient, { parentPageId, includeDeleted: false });
        editorCommandBus.dispatch({ type: 'filetree:updated' });
      })();
    }

    const folderItems = nonZipUploads.filter((p) => p.name.includes('/'));
    const flatItems = nonZipUploads.filter((p) => !p.name.includes('/'));
    const texFlat = flatItems.filter(({ name }) =>
      TEX_EXTS.has('.' + (name.split('.').pop() ?? '').toLowerCase()),
    );
    const assetFlat = flatItems.filter(
      ({ name }) => !TEX_EXTS.has('.' + (name.split('.').pop() ?? '').toLowerCase()),
    );

    const totalFiles = texFlat.length + assetFlat.length + folderItems.length;
    if (totalFiles === 0) return;

    let remaining = totalFiles;
    let uploadedCount = 0;
    setUploadingCount(totalFiles);

    const onFileSettled = () => {
      remaining = Math.max(0, remaining - 1);
      setUploadingCount(remaining);
      if (remaining === 0) {
        if (parentPageId) {
          invalidateFileTreeQueries(queryClient, { parentPageId, includeDeleted: false });
          editorCommandBus.dispatch({ type: 'filetree:updated' });
        }
        if (uploadedCount > 0) {
          toast.success(
            uploadedCount === 1 ? 'Uploaded 1 file' : `Uploaded ${uploadedCount} files`,
            { id: 'workspace-upload' },
          );
        }
      }
    };

    const upsertTexFile = async (
      file: File,
      targetTitle: string,
      conflict?: string,
      resolution?: string,
    ): Promise<{ id: string; title: string; content: string }> => {
      const content = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
        reader.onerror = reject;
        reader.readAsText(file);
      });

      if (conflict === 'duplicate' && resolution === 'overwrite') {
        const cleanTarget = normalizeVirtualPath(targetTitle);
        const existingPage =
          files?.find((f) => normalizeVirtualPath(f.title) === cleanTarget) ||
          projectFiles?.find(
            (pf) =>
              pf.nodeType === 'DOC' &&
              normalizeVirtualPath(pf.path || pf.filename || '') === cleanTarget,
          );
        const existingDocId =
          existingPage && 'docId' in existingPage && existingPage.docId
            ? existingPage.docId
            : existingPage?.id;
        if (existingPage && existingDocId) {
          await updateContentMutation.mutateAsync({
            pageId: existingDocId,
            content,
          });
          lruDocumentCache.updateContent(existingDocId, content, false);
          lruDocumentCache.markClean(existingDocId);
          editorCommandBus.dispatch({
            type: 'editor:set-content',
            fileId: existingDocId,
            content,
          });
          editorCommandBus.dispatch({
            type: 'document:content-updated',
            docId: existingDocId,
            content,
          });
          uploadedCount++;
          return { id: existingDocId, title: cleanTarget, content };
        }
      }

      const created = await createFileMutation.mutateAsync({
        parentPageId,
        title: targetTitle,
        content,
        skipInvalidation: true,
        silent: true,
      });
      uploadedCount++;
      return { id: created.id, title: targetTitle, content };
    };

    if (texFlat.length) {
      const texResults = await Promise.all(
        texFlat.map(async ({ file, name, conflict, resolution }) => {
          try {
            const effectiveTitle = name.trim() || file.name;
            return await upsertTexFile(
              file,
              effectiveTitle,
              conflict,
              resolution,
            );
          } catch (err) {
            logger.error('[useFileUpload] Failed to upload tex', err);
            return null;
          } finally {
            onFileSettled();
          }
        }),
      );
      const lastTexItem = [...texResults].reverse().find(Boolean) ?? null;
      if (lastTexItem) {
        navigationCoordinator.openDocument({
          fileId: lastTexItem.id,
          title: lastTexItem.title,
          content: lastTexItem.content,
        });
        setSearchParams({ file: lastTexItem.id });
      }
    }

    const uploadTargetProjectId = effectiveUploadSpaceId;

    if (assetFlat.length) {
      if (!uploadTargetProjectId) {
        for (let i = 0; i < assetFlat.length; i++) onFileSettled();
      } else {
        await Promise.all(
          assetFlat.map(async ({ file, name }) => {
            try {
              const renamedFile =
                name !== file.name ? new File([file], name, { type: file.type }) : file;
              await uploadFile.mutateAsync({
                file: renamedFile,
                projectId: uploadTargetProjectId,
                pageId: parentPageId,
                skipInvalidation: true,
                silent: true,
              });
              uploadedCount++;
            } catch (err) {
              logger.error('[useFileUpload] Failed to upload asset', err);
            } finally {
              onFileSettled();
            }
          }),
        );
      }
    }

    if (folderItems.length) {
      if (!uploadTargetProjectId) {
        for (let i = 0; i < folderItems.length; i++) onFileSettled();
      } else {
        void (async () => {
          await Promise.all(
            folderItems.map(async ({ file, name, conflict, resolution }) => {
              const cleanRelativePath = name.replace(/^\/+/, '');
              const ext = '.' + (cleanRelativePath.split('.').pop() ?? '').toLowerCase();
              try {
                if (TEX_EXTS.has(ext)) {
                  await upsertTexFile(file, cleanRelativePath, conflict, resolution);
                } else {
                  const fileToUpload =
                    cleanRelativePath !== file.name
                      ? new File([file], cleanRelativePath, { type: file.type })
                      : file;
                  await uploadFile.mutateAsync({
                    file: fileToUpload,
                    projectId: uploadTargetProjectId,
                    pageId: parentPageId,
                    skipInvalidation: true,
                    silent: true,
                  });
                  uploadedCount++;
                }
              } catch (uploadErr) {
                logger.error('[useFileUpload] Failed to upload folder item', uploadErr);
              } finally {
                onFileSettled();
              }
            }),
          );
        })();
      }
    }
  };

  return {
    combinedUploadRef,
    folderUploadRef,
    uploadingCount,
    uploadDialogOpen,
    setUploadDialogOpen,
    pendingUploads,
    setPendingUploads,
    isDragging,
    handleUpload,
    handleFolderUpload,
    handleFilePicked,
    handleFolderPicked,
    handleAddFilesPick,
    handleDrop,
    handleDragEnter,
    handleDragLeave,
    handleDragOver,
    handleConfirmUpload,
    handleUploadToFolder,
  };
}
