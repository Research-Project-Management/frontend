'use client';

/**
 * usePageActions.ts
 *
 * Page State Mutation Hook:
 * - Content updates
 * - Title updates & project tabs synchronization
 * - Thumbnail updates
 * - Delete, restore, and duplicate page operations
 *
 * Layer 4: Presentation / UI Hooks.
 */

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { pagesService } from '@/features/editor/sdk/pages.service';
import {
  workspaceCoordinator,
  sessionCoordinator,
  usePageStore,
  useWorkspaceStore,
  editorCommandBus,
} from '@/features/editor/core';
import { resolveCurrentSessionCapability } from '@/features/editor/core/store/editor.store';
import { isEffectiveSessionReadOnly } from '@/features/editor/domain/permissions/editing-capability.policy';
import { lruDocumentCache } from '@/features/editor/domain/document/lru-document-cache';
import { updateActiveYjsDocContent } from '@/features/editor/sdk/realtime';
import { pageKeys, invalidateFileTreeQueries } from './document.queries';
import { toast } from 'sonner';

function assertDocumentMutable(): void {
  if (isEffectiveSessionReadOnly(resolveCurrentSessionCapability())) {
    throw new Error('Document is locked');
  }
}

export function usePageActions() {
  const setCurrentPage = usePageStore((s) => s.setCurrentPage);
  const queryClient = useQueryClient();

  const createFileMutation = useMutation({
    mutationFn: async ({
      parentPageId,
      title,
      content,
    }: {
      parentPageId: string;
      title: string;
      content?: string;
      skipInvalidation?: boolean;
      silent?: boolean;
    }) => {
      assertDocumentMutable();
      const spaceId =
        lruDocumentCache.getModel(parentPageId)?.spaceId ??
        usePageStore.getState().currentPage?.spaceId;
      return await pagesService.docs.createChildFile({
        parentPageId,
        title,
        content,
        ...(spaceId ? { spaceId } : {}),
      });
    },
    onSuccess: (newFile, variables) => {
      if (!variables.skipInvalidation) {
        invalidateFileTreeQueries(queryClient, {
          parentPageId: variables.parentPageId,
        });
        editorCommandBus.dispatch({ type: 'filetree:updated', payload: { action: 'create', file: newFile } });
      }
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : 'Failed to create file';
      toast.error(msg, { id: 'create-file-error' });
    },
  });

  const setMainFileMutation = useMutation({
    mutationFn: async (params: string | { pageId: string; fileId: string; spaceId?: string }) => {
      assertDocumentMutable();
      const fileId = typeof params === 'string' ? params : params.fileId;
      const targetId = typeof params === 'string' ? undefined : (params.pageId || params.spaceId);
      return await workspaceCoordinator.setMainFile(fileId, targetId);
    },
    onSuccess: (_, variables) => {
      const targetPageId = typeof variables === 'string' ? variables : variables.pageId;
      invalidateFileTreeQueries(queryClient, {
        parentPageId: targetPageId,
        pageId: targetPageId,
        includeRootDoc: true,
        includeProjects: false,
      });
    },
    onError: () => {
      // Handled by workspaceCoordinator.notificationPort
    },
  });

  const updateContentMutation = useMutation({
    mutationFn: async ({ pageId, content }: { pageId: string; content: string }) => {
      assertDocumentMutable();
      setCurrentPage((prev) => (prev && prev.id === pageId ? { ...prev, content } : prev));
      lruDocumentCache.updateContent(pageId, content, true);
      const updatedYjs = updateActiveYjsDocContent(pageId, content);
      const isYjsActive = updatedYjs || sessionCoordinator.isRealtimeConnected(pageId);
      if (isYjsActive) {
        if (!updatedYjs) {
          editorCommandBus.dispatch({ type: 'editor:set-content', content, fileId: pageId });
        }
        sessionCoordinator.notifyContentChange(pageId, content, { isRealtimeActive: true });
        await sessionCoordinator.flushFile(pageId);
        return { id: pageId, content };
      }
      const model = lruDocumentCache.getModel(pageId);
      const expectedRev = model?.serverRev;
      const spaceId = model?.spaceId ?? usePageStore.getState().currentPage?.spaceId;
      const updateOptions = {
        ...(expectedRev !== undefined ? { expectedRev } : {}),
        ...(spaceId ? { spaceId } : {}),
      };
      const res = await pagesService.docs.updateContent(pageId, content, updateOptions);
      if (res && typeof res === 'object') {
        const r = res as {
          rev?: number;
          updatedAt?: string;
          page?: { rev?: number; updatedAt?: string };
        };
        const nextRev = r.rev ?? r.page?.rev;
        const nextUpdatedAt = r.updatedAt ?? r.page?.updatedAt;
        if (nextRev !== undefined || nextUpdatedAt !== undefined) {
          lruDocumentCache.updateServerVersion(pageId, {
            rev: nextRev,
            updatedAt: nextUpdatedAt,
          });
        }
      }
      lruDocumentCache.markCleanIfUnchanged(pageId, content);
      return res;
    },
    onSuccess: (updated, variables) => {
      void queryClient.invalidateQueries({ queryKey: ['pages', 'detail'] });
      // The Writing catalog renders title/preview metadata from its own
      // scoped list queries. Content saves must invalidate that read model as
      // well, otherwise returning to Pages shows the pre-edit snapshot.
      void queryClient.invalidateQueries({ queryKey: ['pages', 'space'] });
      void queryClient.invalidateQueries({ queryKey: ['pages', 'stars'] });
      void queryClient.invalidateQueries({ queryKey: ['pages', 'pins'] });
    },
    onError: (err: unknown, vars) => {
      const msg = err instanceof Error ? err.message : 'Failed to save document content';
      toast.error(msg, { id: `save-content-${vars.pageId}` });
    },
  });

  const updateThumbnailMutation = useMutation({
    mutationFn: async ({ pageId, dataUrl }: { pageId: string; dataUrl: string }) => {
      assertDocumentMutable();
      return await pagesService.docs.updateThumbnail(pageId, dataUrl);
    },
  });

  const updateTitleMutation = useMutation({
    onMutate: () => {
      const pageStore = usePageStore.getState();
      return {
        prevActiveFilePage: pageStore.activeFilePage,
        prevCurrentPage: pageStore.currentPage,
        prevWorkspaceTitle: pageStore.workspaceTitle,
      };
    },
    mutationFn: async ({ pageId, title }: { pageId: string; title: string; oldTitle?: string }) => {
      assertDocumentMutable();
      const pageStore = usePageStore.getState();
      if (pageStore.activeFilePage?.id === pageId) {
        pageStore.setActiveFilePage({ ...pageStore.activeFilePage, title });
      }
      if (pageStore.currentPage?.id === pageId) {
        setCurrentPage((prev) => (prev && prev.id === pageId ? { ...prev, title } : prev));
      }
      if (
        pageId === pageStore.rootPageId ||
        pageId === pageStore.currentPage?.id
      ) {
        pageStore.setWorkspaceTitle(title);
      }
      return await pagesService.docs.updateTitle(pageId, title);
    },
    onSuccess: (_, variables) => {
      const parentPageId =
        usePageStore.getState().rootPageId ||
        usePageStore.getState().currentPage?.id;
      invalidateFileTreeQueries(queryClient, {
        parentPageId,
        pageId: variables.pageId,
      });

      // Synchronize open tabs across projects
      const tabsState = useWorkspaceStore.getState();
      Object.keys(tabsState.tabsByProject).forEach((projId) => {
        tabsState.updateTabTitle(projId, variables.pageId, variables.title);
      });

      editorCommandBus.dispatch({ type: 'filetree:updated' });
    },
    onError: (err: unknown, variables, context) => {
      const pageStore = usePageStore.getState();
      if (context) {
        if (context.prevActiveFilePage !== undefined) {
          pageStore.setActiveFilePage(context.prevActiveFilePage);
        }
        if (context.prevCurrentPage !== undefined) {
          setCurrentPage(context.prevCurrentPage);
        }
        if (context.prevWorkspaceTitle !== undefined) {
          pageStore.setWorkspaceTitle(context.prevWorkspaceTitle);
        }
      }
      const msg = err instanceof Error ? err.message : 'Failed to rename file';
      toast.error(msg, { id: `rename-file-${variables.pageId}` });
    },
  });

  const deletePageMutation = useMutation({
    mutationFn: async (pageId: string) => {
      assertDocumentMutable();
      const ok = await workspaceCoordinator.deleteFile(pageId);
      if (!ok) {
        throw new Error('Failed to delete file');
      }
      return { success: true };
    },
    onSuccess: () => {
      const parentPageId = usePageStore.getState().rootPageId || usePageStore.getState().currentPage?.id;
      invalidateFileTreeQueries(queryClient, { parentPageId });
    },
    onError: () => {
      // Handled by workspaceCoordinator.notificationPort
    },
  });

  const restorePageMutation = useMutation({
    mutationFn: async (pageId: string) => {
      assertDocumentMutable();
      return await workspaceCoordinator.restoreFile(pageId);
    },
    onSuccess: (_, pageId) => {
      const parentPageId = usePageStore.getState().rootPageId || usePageStore.getState().currentPage?.id;
      invalidateFileTreeQueries(queryClient, { parentPageId, pageId });
    },
    onError: () => {
      // Handled by workspaceCoordinator.notificationPort
    },
  });

  const duplicatePageMutation = useMutation({
    mutationFn: async (pageId: string) => {
      assertDocumentMutable();
      return await pagesService.docs.duplicate(pageId);
    },
    onSuccess: () => {
      const parentPageId = usePageStore.getState().rootPageId || usePageStore.getState().currentPage?.id;
      invalidateFileTreeQueries(queryClient, { parentPageId });
      editorCommandBus.dispatch({ type: 'filetree:updated' });
    },
  });

  return {
    createFile: createFileMutation,
    setMainFile: setMainFileMutation,
    updateContent: updateContentMutation,
    updateThumbnail: updateThumbnailMutation,
    updateTitle: updateTitleMutation,
    deletePage: deletePageMutation,
    restorePage: restorePageMutation,
    duplicatePage: duplicatePageMutation,
  };
}
